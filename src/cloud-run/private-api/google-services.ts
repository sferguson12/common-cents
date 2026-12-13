import { Firestore } from "@google-cloud/firestore";
import { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { createPlaidApiSecretProvider } from "../shared/secret-manager-plaid-credential";
import { PlaidClient } from "../shared/plaid-client";
import { createFirestoreLinkSessionStore } from "./firestore-link-session-store";
import { createFirestorePlaidItemStore } from "./firestore-plaid-item-store";
import { createPrivateApiRuntime as createPrivateApiService } from "./link-session-service";

export function createPrivateApiRuntime(environment: NodeJS.ProcessEnv = process.env) {
  const projectId = requiredEnvironmentValue(environment, "GOOGLE_CLOUD_PROJECT");
  const apiBaseUrl = requiredEnvironmentValue(environment, "PLAID_API_BASE_URL");
  const clientId = requiredEnvironmentValue(environment, "PLAID_CLIENT_ID");
  const secretResource = requiredEnvironmentValue(environment, "PLAID_API_SECRET_RESOURCE");
  const webhookUrl = requiredEnvironmentValue(environment, "PLAID_WEBHOOK_URL");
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

  return createPrivateApiService({
    sessions: createFirestoreLinkSessionStore(firestore),
    items: createFirestorePlaidItemStore(firestore),
    createHostedLinkToken: (url) => plaid.createHostedLinkToken(url),
    webhookUrl,
    now: Date.now,
  });
}

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (!value) throw new Error(`Missing required environment setting: ${name}.`);
  return value;
}
