import { Firestore } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { CloudTasksClient } from "@google-cloud/tasks";
import { PlaidClient } from "../shared/plaid-client";
import { createPlaidApiSecretProvider } from "../shared/secret-manager-plaid-credential";
import { createCloudTasksTransactionSyncEnqueuer } from "../shared/transaction-sync-queue";
import { createFirestoreLinkCompletionStore } from "./firestore-link-completion-store";
import { createFirestoreTransactionBatchStore } from "../shared/transaction-batches";
import type { TransactionSyncDependencies } from "./transaction-sync";
import { createSecretManagerPlaidTokenStore } from "./secret-manager-plaid-token-store";
import type { LinkCompletionDependencies } from "./link-completion";

export function createLinkTaskDependencies(
  environment: NodeJS.ProcessEnv = process.env,
): LinkCompletionDependencies & { transactionSync: TransactionSyncDependencies } {
  const projectId = requiredEnvironmentValue(environment, "GOOGLE_CLOUD_PROJECT");
  const apiBaseUrl = requiredEnvironmentValue(environment, "PLAID_API_BASE_URL");
  const clientId = requiredEnvironmentValue(environment, "PLAID_CLIENT_ID");
  const secretResource = requiredEnvironmentValue(environment, "PLAID_API_SECRET_RESOURCE");
  const linkSecretPrefix = environment.LINK_SECRET_PREFIX ?? "plaid-sandbox-link-";
  const itemSecretPrefix = environment.ITEM_SECRET_PREFIX ?? "plaid-sandbox-item-";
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
  const itemSecrets = createSecretManagerPlaidTokenStore(
    projectId,
    itemSecretPrefix,
    secretManager,
  );
  const transactionEnqueuer = createCloudTasksTransactionSyncEnqueuer(
    requiredEnvironmentValue(environment, "TRANSACTION_SYNC_QUEUE"),
    null,
    requiredEnvironmentValue(environment, "TASK_CALLER_SERVICE_ACCOUNT"),
    cloudTasks,
  );
  const transactionBatches = createFirestoreTransactionBatchStore(firestore);

  return {
    projectId,
    linkSecretPrefix,
    ...createFirestoreLinkCompletionStore(firestore, itemSecrets.itemSecretResourceName),
    ...itemSecrets,
    enqueueInitialTransactionSync: async (itemId, taskUrl) => {
      await transactionEnqueuer.enqueueInitial(itemId, taskUrl);
    },
    exchangePublicToken: (publicToken) => plaid.exchangePublicToken(publicToken),
    getAccountSnapshot: (accessToken) => plaid.getAccountSnapshot(accessToken),
    now: Date.now,
    transactionSync: {
      loadItem: async (itemId) => {
        const item = await transactionBatches.loadItem(itemId);
        if (item === null || !item.available) return null;
        const accessToken = await itemSecrets.readItemAccessToken(itemId);
        if (accessToken === null) throw new Error("Plaid Item token is unavailable.");
        return { accessToken, cursor: item.cursor, available: item.available };
      },
      fetchPage: (accessToken, cursor) => plaid.syncTransactions(accessToken, cursor),
      stageAndAdvance: transactionBatches.stageAndAdvance,
      recordSyncError: transactionBatches.recordSyncError,
    },
  };
}

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value) throw new Error(`Missing required environment setting: ${name}.`);
  return value;
}
