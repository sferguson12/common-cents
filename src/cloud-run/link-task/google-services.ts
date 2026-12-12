import { createHash } from "node:crypto";
import { Firestore, Timestamp } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { PlaidClient } from "../shared/plaid-client";
import {
  toLinkSessionRecord,
  type LinkFailureReason,
  type LinkSessionDocument,
  type LinkTaskSession,
} from "../shared/link-session";
import { accessSecretPayload, getEnabledSecretVersionName } from "../shared/secret-versions";
import type { LinkCompletionDependencies } from "./link-completion";

type ItemDocument = {
  itemId: string;
  environment: "sandbox";
  secretName: string;
  createdAt: Timestamp;
};

export function createLinkTaskDependencies(
  environment: NodeJS.ProcessEnv = process.env,
): LinkCompletionDependencies {
  const projectId = requiredEnvironmentValue(environment, "GOOGLE_CLOUD_PROJECT");
  const apiBaseUrl = requiredEnvironmentValue(environment, "PLAID_API_BASE_URL");
  const clientId = requiredEnvironmentValue(environment, "PLAID_CLIENT_ID");
  const secretResource = requiredEnvironmentValue(environment, "PLAID_API_SECRET_RESOURCE");
  const linkSecretPrefix = environment.LINK_SECRET_PREFIX ?? "plaid-sandbox-link-";
  const itemSecretPrefix = environment.ITEM_SECRET_PREFIX ?? "plaid-sandbox-item-";
  const databaseId = environment.FIRESTORE_DATABASE_ID ?? "(default)";
  const firestore = new Firestore({ projectId, databaseId });
  const secretManager = new SecretManagerServiceClient();
  const plaid = new PlaidClient({
    apiBaseUrl,
    clientId,
    getApiSecret: () => accessSecretPayload(`${secretResource}/versions/latest`, secretManager),
    fetcher: fetch,
  });
  const sessions = firestore.collection("linkSessions");
  const items = firestore.collection("items");
  const resourceName = (secretId: string): string => `projects/${projectId}/secrets/${secretId}`;
  const itemSecretName = (itemId: string): string =>
    resourceName(`${itemSecretPrefix}${createHash("sha256").update(itemId).digest("hex")}`);

  return {
    projectId,
    linkSecretPrefix,
    getSession: async (sessionRef) => {
      const snapshot = await sessions.doc(sessionRef).get();
      if (!snapshot.exists) return null;
      const record = toLinkSessionRecord(snapshot.data() as LinkSessionDocument);
      const session: LinkTaskSession = {
        status: record.status,
        plaidSessionId: record.plaidSessionId,
        itemId: record.itemId,
        expiresAtMs: record.expiresAtMs,
      };
      return session;
    },
    hasEnabledItemVersion: async (itemId) =>
      (await getEnabledSecretVersionName(itemSecretName(itemId), secretManager)) !== null,
    readTemporaryToken: async (secretName) => readSecretVersion(secretName, secretManager),
    exchangePublicToken: (publicToken) => plaid.exchangePublicToken(publicToken),
    itemSecretResourceName: itemSecretName,
    getItemRecordSecretName: async (itemId) => {
      const snapshot = await items.doc(itemId).get();
      return snapshot.exists ? (snapshot.data() as ItemDocument).secretName : null;
    },
    checkpointItemId: async (sessionRef, itemId) => {
      await sessions.doc(sessionRef).update({ itemId, updatedAt: Timestamp.now() });
    },
    writeItemAccessToken: async (itemId, accessToken) => {
      const secretName = itemSecretName(itemId);
      await ensureSecret(secretName, secretManager);
      await secretManager.addSecretVersion({
        parent: secretName,
        payload: { data: Buffer.from(accessToken, "utf8") },
      });
    },
    completeSession: async (sessionRef, itemId) => {
      const secretName = itemSecretName(itemId);
      const sessionReference = sessions.doc(sessionRef);
      const itemReference = items.doc(itemId);
      return firestore.runTransaction(async (transaction) => {
        const sessionSnapshot = await transaction.get(sessionReference);
        const itemSnapshot = await transaction.get(itemReference);
        if (!sessionSnapshot.exists) return "conflict";
        const session = toLinkSessionRecord(sessionSnapshot.data() as LinkSessionDocument);
        if (session.status === "succeeded") return "completed";
        if (session.status !== "processing") return "conflict";
        if (
          itemSnapshot.exists &&
          (itemSnapshot.data() as ItemDocument).secretName !== secretName
        ) {
          return "conflict";
        }
        const now = Timestamp.now();
        if (!itemSnapshot.exists) {
          const item: ItemDocument = {
            itemId,
            environment: "sandbox",
            secretName,
            createdAt: now,
          };
          transaction.create(itemReference, item);
        }
        transaction.update(sessionReference, { status: "succeeded", updatedAt: now, itemId });
        return "completed";
      });
    },
    markFailure: async (sessionRef, reason: LinkFailureReason) => {
      const reference = sessions.doc(sessionRef);
      await firestore.runTransaction(async (transaction) => {
        const snapshot = await transaction.get(reference);
        if (!snapshot.exists) return;
        const session = toLinkSessionRecord(snapshot.data() as LinkSessionDocument);
        if (session.status !== "processing") return;
        transaction.update(reference, {
          status: "failed",
          failureReason: reason,
          updatedAt: Timestamp.now(),
        });
      });
    },
    deleteTemporarySecret: async (secretName) => {
      try {
        await secretManager.deleteSecret({ name: secretName });
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    },
    now: Date.now,
  };
}

async function ensureSecret(
  secretName: string,
  secretManager: SecretManagerServiceClient,
): Promise<void> {
  const separator = secretName.lastIndexOf("/secrets/");
  if (separator < 0) throw new Error("Invalid Secret Manager resource name.");
  try {
    await secretManager.createSecret({
      parent: secretName.slice(0, separator),
      secretId: secretName.slice(separator + 9),
      secret: { replication: { automatic: {} } },
    });
  } catch (error) {
    if (!isAlreadyExists(error)) throw error;
  }
}

async function readSecretVersion(secretName: string, secretManager: SecretManagerServiceClient) {
  const versionName = secretName.endsWith("/versions/latest")
    ? secretName
    : `${secretName}/versions/latest`;
  return accessSecretPayload(versionName, secretManager);
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 6;
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 5;
}

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value) throw new Error(`Missing required environment setting: ${name}.`);
  return value;
}
