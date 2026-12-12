import { createHash } from "node:crypto";
import { Firestore, Timestamp } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { PlaidClient } from "../shared/plaid-client";
import {
  toLinkSessionRecord,
  toStoredLinkSession,
  type LinkSessionDocument,
  type StoredLinkSession,
} from "../shared/link-session";
import { accessSecretPayload } from "../shared/secret-versions";

export type PrivateApiRuntime = {
  createSession: () => Promise<{ hostedLinkUrl: string; sessionRef: string }>;
  getSession: (sessionRef: string) => Promise<StoredLinkSession | null>;
  now: () => number;
};

export function createPrivateApiRuntime(
  environment: NodeJS.ProcessEnv = process.env,
): PrivateApiRuntime {
  const projectId = requiredEnvironmentValue(environment, "GOOGLE_CLOUD_PROJECT");
  const apiBaseUrl = requiredEnvironmentValue(environment, "PLAID_API_BASE_URL");
  const clientId = requiredEnvironmentValue(environment, "PLAID_CLIENT_ID");
  const secretResource = requiredEnvironmentValue(environment, "PLAID_API_SECRET_RESOURCE");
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

  return {
    createSession: async () => {
      const link = await plaid.createHostedLinkToken(
        requiredEnvironmentValue(environment, "PLAID_WEBHOOK_URL"),
      );
      const sessionRef = createHash("sha256").update(link.linkToken).digest("hex");
      const now = Timestamp.now();
      const document: LinkSessionDocument = {
        sessionRef,
        status: "waiting_for_link",
        createdAt: now,
        updatedAt: now,
        plaidExpiresAt: Timestamp.fromMillis(link.expiresAtMs),
        expiresAt: Timestamp.fromMillis(link.expiresAtMs + 24 * 60 * 60 * 1000),
        plaidSessionId: null,
        firstSuccessAt: null,
        itemId: null,
        failureReason: null,
        cancellationSource: null,
      };
      await sessions.doc(sessionRef).create(document);
      return { hostedLinkUrl: link.hostedLinkUrl, sessionRef };
    },
    getSession: async (sessionRef) => {
      const snapshot = await sessions.doc(sessionRef).get();
      if (!snapshot.exists) return null;
      return toStoredLinkSession(toLinkSessionRecord(snapshot.data() as LinkSessionDocument));
    },
    now: Date.now,
  };
}

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value) throw new Error(`Missing required environment setting: ${name}.`);
  return value;
}
