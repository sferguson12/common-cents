import type { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { getEnabledSecretVersionName } from "../shared/secret-versions";

export type LinkTokenSecretStore = {
  savePublicToken: (
    plaidSessionId: string,
    publicToken: string,
    expiresAtMs: number,
  ) => Promise<string>;
};

export function createLinkTokenSecretStore(
  projectId: string,
  secretPrefix: string,
  client: SecretManagerServiceClient,
): LinkTokenSecretStore {
  return {
    savePublicToken: async (plaidSessionId, publicToken, expiresAtMs) => {
      const secretName = `projects/${projectId}/secrets/${secretPrefix}${plaidSessionId}`;
      await ensureSecret(secretName, expiresAtMs, client);
      if ((await getEnabledSecretVersionName(secretName, client)) === null) {
        await client.addSecretVersion({
          parent: secretName,
          payload: { data: Buffer.from(publicToken, "utf8") },
        });
      }
      return secretName;
    },
  };
}

async function ensureSecret(
  secretName: string,
  expiresAtMs: number,
  client: SecretManagerServiceClient,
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
    await client.createSecret({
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
