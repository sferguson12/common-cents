import type { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { accessSecretPayload } from "./secret-versions";

export function createPlaidApiSecretProvider(
  secretResource: string,
  client: SecretManagerServiceClient,
): () => Promise<string> {
  return () => accessSecretPayload(`${secretResource}/versions/latest`, client);
}
