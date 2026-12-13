import { Firestore } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { PlaidClient } from "../shared/plaid-client";
import { createPlaidApiSecretProvider } from "../shared/secret-manager-plaid-credential";
import { createFirestoreLinkCompletionStore } from "./firestore-link-completion-store";
import { createSecretManagerPlaidTokenStore } from "./secret-manager-plaid-token-store";
import type { LinkCompletionDependencies } from "./link-completion";

export function createLinkTaskDependencies(
  environment: NodeJS.ProcessEnv = process.env,
): LinkCompletionDependencies {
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

  return {
    projectId,
    linkSecretPrefix,
    ...createFirestoreLinkCompletionStore(firestore, itemSecrets.itemSecretResourceName),
    ...itemSecrets,
    exchangePublicToken: (publicToken) => plaid.exchangePublicToken(publicToken),
    getAccountSnapshot: (accessToken) => plaid.getAccountSnapshot(accessToken),
    now: Date.now,
  };
}

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value) throw new Error(`Missing required environment setting: ${name}.`);
  return value;
}
