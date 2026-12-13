import { createHash } from "node:crypto";
import type { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { accessSecretPayload, getEnabledSecretVersionName } from "../shared/secret-versions";
import type { LinkCompletionDependencies } from "./link-completion";

type SecretDependencies = Pick<
  LinkCompletionDependencies,
  | "readItemAccessToken"
  | "readTemporaryToken"
  | "itemSecretResourceName"
  | "writeItemAccessToken"
  | "deleteTemporarySecret"
>;

export function createSecretManagerPlaidTokenStore(
  projectId: string,
  itemSecretPrefix: string,
  client: SecretManagerServiceClient,
): SecretDependencies {
  const resourceName = (secretId: string): string => `projects/${projectId}/secrets/${secretId}`;
  const itemSecretResourceName = (itemId: string): string =>
    resourceName(`${itemSecretPrefix}${createHash("sha256").update(itemId).digest("hex")}`);

  return {
    readItemAccessToken: async (itemId) => {
      const versionName = await getEnabledSecretVersionName(itemSecretResourceName(itemId), client);
      return versionName === null ? null : accessSecretPayload(versionName, client);
    },
    readTemporaryToken: async (secretName) => {
      const versionName = secretName.endsWith("/versions/latest")
        ? secretName
        : `${secretName}/versions/latest`;
      return accessSecretPayload(versionName, client);
    },
    itemSecretResourceName,
    writeItemAccessToken: async (itemId, accessToken) => {
      const secretName = itemSecretResourceName(itemId);
      await ensureSecret(secretName, client);
      await client.addSecretVersion({
        parent: secretName,
        payload: { data: Buffer.from(accessToken, "utf8") },
      });
    },
    deleteTemporarySecret: async (secretName) => {
      try {
        await client.deleteSecret({ name: secretName });
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    },
  };
}

async function ensureSecret(secretName: string, client: SecretManagerServiceClient): Promise<void> {
  const separator = secretName.lastIndexOf("/secrets/");
  if (separator < 0) throw new Error("Invalid Secret Manager resource name.");
  try {
    await client.createSecret({
      parent: secretName.slice(0, separator),
      secretId: secretName.slice(separator + 9),
      secret: { replication: { automatic: {} } },
    });
  } catch (error) {
    if (!isAlreadyExists(error)) throw error;
  }
}

function isAlreadyExists(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 6;
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 5;
}
