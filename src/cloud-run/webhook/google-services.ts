import { Firestore } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { CloudTasksClient } from "@google-cloud/tasks";
import { PlaidClient } from "../shared/plaid-client";
import { createPlaidApiSecretProvider } from "../shared/secret-manager-plaid-credential";
import { handleVerifiedLinkEvent } from "./plaid-event-handler";
import { createCloudTasksLinkCompletionQueue } from "./cloud-tasks-link-completion-queue";
import { createCloudTasksTransactionSyncEnqueuer } from "../shared/transaction-sync-queue";
import { createFirestoreLinkEventStore } from "./firestore-link-event-store";
import { createFirestoreWebhookEventStore } from "./firestore-webhook-event-store";
import { verifyPlaidWebhookSignature } from "./plaid-webhook-verification";
import { createLinkTokenSecretStore } from "./secret-manager-link-token-store";
import type { PlaidLinkEvent } from "./webhook";
import type { WebhookEventRecord } from "./webhook";

export type WebhookRuntime = {
  verifyRequest: (rawBody: Uint8Array, verificationHeader: string) => Promise<boolean>;
  processLinkEvent: (event: PlaidLinkEvent) => Promise<string | null>;
  enqueueTransactionSync: (itemId: string) => Promise<string | null>;
  recordEvent: (record: WebhookEventRecord) => Promise<void>;
  now: () => number;
};

export function createWebhookRuntime(environment: NodeJS.ProcessEnv = process.env): WebhookRuntime {
  const projectId = requiredEnvironmentValue(environment, "GOOGLE_CLOUD_PROJECT");
  const apiBaseUrl = requiredEnvironmentValue(environment, "PLAID_API_BASE_URL");
  const clientId = requiredEnvironmentValue(environment, "PLAID_CLIENT_ID");
  const secretResource = requiredEnvironmentValue(environment, "PLAID_API_SECRET_RESOURCE");
  const linkSecretPrefix = environment.LINK_SECRET_PREFIX ?? "plaid-sandbox-link-";
  const firestore = new Firestore({
    projectId,
    databaseId: environment.FIRESTORE_DATABASE_ID ?? "(default)",
  });
  const secretManager = new SecretManagerServiceClient();
  const cloudTasks = new CloudTasksClient();
  const plaid = new PlaidClient({
    apiBaseUrl,
    clientId,
    getApiSecret: createPlaidApiSecretProvider(secretResource, secretManager),
    fetcher: fetch,
  });
  const linkEvents = createFirestoreLinkEventStore(firestore);
  const webhookEvents = createFirestoreWebhookEventStore(firestore);
  const tokenSecrets = createLinkTokenSecretStore(projectId, linkSecretPrefix, secretManager);
  const completionQueue = createCloudTasksLinkCompletionQueue(
    requiredEnvironmentValue(environment, "LINK_COMPLETION_QUEUE"),
    requiredEnvironmentValue(environment, "LINK_TASK_URL"),
    requiredEnvironmentValue(environment, "TASK_CALLER_SERVICE_ACCOUNT"),
    cloudTasks,
  );
  const transactionSyncEnqueuer = createCloudTasksTransactionSyncEnqueuer(
    requiredEnvironmentValue(environment, "TRANSACTION_SYNC_QUEUE"),
    requiredEnvironmentValue(environment, "TRANSACTION_SYNC_TASK_URL"),
    requiredEnvironmentValue(environment, "TASK_CALLER_SERVICE_ACCOUNT"),
    cloudTasks,
  );
  return {
    verifyRequest: (rawBody, verificationHeader) =>
      verifyPlaidWebhookSignature(rawBody, verificationHeader, {
        getKey: (keyId) => plaid.getWebhookVerificationKey(keyId),
        now: Date.now,
      }),
    processLinkEvent: (event) =>
      handleVerifiedLinkEvent(event, {
        now: Date.now,
        transition: linkEvents.transition,
        dispatch: async (sessionRef, plaidSessionId, publicToken) => {
          const temporarySecretName = await tokenSecrets.savePublicToken(
            plaidSessionId,
            publicToken,
            Date.now() + 24 * 60 * 60 * 1000,
          );
          return completionQueue.enqueue({ sessionRef, plaidSessionId, temporarySecretName });
        },
      }),
    enqueueTransactionSync: (itemId) => transactionSyncEnqueuer.enqueueUpdate(itemId),
    recordEvent: (record) => webhookEvents.create(record),
    now: Date.now,
  };
}

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value) throw new Error(`Missing required environment setting: ${name}.`);
  return value;
}
