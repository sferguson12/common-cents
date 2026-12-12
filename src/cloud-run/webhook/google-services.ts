import { createHash } from "node:crypto";
import { Firestore } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { CloudTasksClient } from "@google-cloud/tasks";
import { PlaidClient } from "../shared/plaid-client";
import {
  toLinkSessionRecord,
  toLinkSessionFirestoreUpdate,
  type LinkSessionDocument,
} from "../shared/link-session";
import { accessSecretPayload, getEnabledSecretVersionName } from "../shared/secret-versions";
import { handleVerifiedLinkEvent, transitionLinkSession } from "./plaid-event-handler";
import { verifyPlaidWebhookSignature } from "./plaid-webhook-verification";
import type { PlaidLinkEvent } from "./webhook";

export type WebhookRuntime = {
  verifyRequest: (rawBody: Uint8Array, verificationHeader: string) => Promise<boolean>;
  processLinkEvent: (event: PlaidLinkEvent) => Promise<void>;
};

export function createWebhookRuntime(environment: NodeJS.ProcessEnv = process.env): WebhookRuntime {
  const projectId = requiredEnvironmentValue(environment, "GOOGLE_CLOUD_PROJECT");
  const apiBaseUrl = requiredEnvironmentValue(environment, "PLAID_API_BASE_URL");
  const clientId = requiredEnvironmentValue(environment, "PLAID_CLIENT_ID");
  const secretResource = requiredEnvironmentValue(environment, "PLAID_API_SECRET_RESOURCE");
  const linkSecretPrefix = environment.LINK_SECRET_PREFIX ?? "plaid-sandbox-link-";
  const databaseId = environment.FIRESTORE_DATABASE_ID ?? "(default)";
  const firestore = new Firestore({ projectId, databaseId });
  const secretManager = new SecretManagerServiceClient();
  const cloudTasks = new CloudTasksClient();
  const plaid = new PlaidClient({
    apiBaseUrl,
    clientId,
    getApiSecret: () => accessSecretPayload(`${secretResource}/versions/latest`, secretManager),
    fetcher: fetch,
  });
  const sessions = firestore.collection("linkSessions");
  const resourceName = (secretId: string): string => `projects/${projectId}/secrets/${secretId}`;

  return {
    verifyRequest: (rawBody, verificationHeader) =>
      verifyPlaidWebhookSignature(rawBody, verificationHeader, {
        getKey: (keyId) => plaid.getWebhookVerificationKey(keyId),
        now: Date.now,
      }),
    processLinkEvent: async (event) => {
      await handleVerifiedLinkEvent(event, {
        now: Date.now,
        transition: async (sessionRef, linkEvent, now) =>
          firestore.runTransaction(async (transaction) => {
            const reference = sessions.doc(sessionRef);
            const snapshot = await transaction.get(reference);
            if (!snapshot.exists) return { kind: "done" as const };
            const previous = toLinkSessionRecord(snapshot.data() as LinkSessionDocument);
            const next = transitionLinkSession(previous, linkEvent, now);
            if (next.session !== previous) {
              transaction.update(reference, toLinkSessionFirestoreUpdate(next.session, now));
            }
            return next.dispatch === null
              ? { kind: "done" as const }
              : {
                  kind: "dispatch" as const,
                  plaidSessionId: next.dispatch.plaidSessionId,
                  publicToken: next.dispatch.publicToken,
                };
          }),
        dispatch: (sessionRef, plaidSessionId, publicToken) =>
          dispatchLinkCompletion({
            sessionRef,
            plaidSessionId,
            publicToken,
            expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
            linkSecretPrefix,
            taskQueueName: requiredEnvironmentValue(environment, "LINK_COMPLETION_QUEUE"),
            taskUrl: requiredEnvironmentValue(environment, "LINK_TASK_URL"),
            taskCaller: requiredEnvironmentValue(environment, "TASK_CALLER_SERVICE_ACCOUNT"),
            secretManager,
            cloudTasks,
            resourceName,
          }),
      });
    },
  };
}

async function dispatchLinkCompletion(input: {
  sessionRef: string;
  plaidSessionId: string;
  publicToken: string;
  expiresAtMs: number;
  linkSecretPrefix: string;
  taskQueueName: string;
  taskUrl: string;
  taskCaller: string;
  secretManager: SecretManagerServiceClient;
  cloudTasks: CloudTasksClient;
  resourceName: (secretId: string) => string;
}): Promise<void> {
  const temporarySecretName = input.resourceName(
    `${input.linkSecretPrefix}${input.plaidSessionId}`,
  );
  await ensureSecret(temporarySecretName, input.secretManager, input.expiresAtMs);
  if ((await getEnabledSecretVersionName(temporarySecretName, input.secretManager)) === null) {
    await input.secretManager.addSecretVersion({
      parent: temporarySecretName,
      payload: { data: Buffer.from(input.publicToken, "utf8") },
    });
  }

  const taskId = `plaid-link-${createHash("sha256").update(input.plaidSessionId).digest("hex")}`;
  const taskName = `${input.taskQueueName}/tasks/${taskId}`;
  const taskUrlOrigin = new URL(input.taskUrl).origin;
  try {
    await input.cloudTasks.createTask({
      parent: input.taskQueueName,
      task: {
        name: taskName,
        httpRequest: {
          httpMethod: "POST",
          url: input.taskUrl,
          headers: { "Content-Type": "application/json" },
          body: Buffer.from(
            JSON.stringify({ sessionRef: input.sessionRef, temporarySecretName }),
            "utf8",
          ),
          oidcToken: { serviceAccountEmail: input.taskCaller, audience: taskUrlOrigin },
        },
      },
    });
  } catch (error) {
    if (!isAlreadyExists(error)) throw error;
  }
}

async function ensureSecret(
  secretName: string,
  secretManager: SecretManagerServiceClient,
  expiresAtMs: number,
): Promise<void> {
  const separator = secretName.lastIndexOf("/secrets/");
  if (separator < 0) throw new Error("Invalid Secret Manager resource name.");
  const parent = secretName.slice(0, separator);
  const secretId = secretName.slice(separator + 9);
  const wholeSeconds = Math.floor(expiresAtMs / 1000);
  const expireTime = {
    seconds: wholeSeconds,
    nanos: Math.floor((expiresAtMs - wholeSeconds * 1000) * 1_000_000),
  };
  try {
    await secretManager.createSecret({
      parent,
      secretId,
      secret: { replication: { automatic: {} }, expireTime },
    });
  } catch (error) {
    if (!isAlreadyExists(error)) throw error;
  }
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 6;
}

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value) throw new Error(`Missing required environment setting: ${name}.`);
  return value;
}
