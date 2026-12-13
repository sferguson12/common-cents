import type { SecretManagerServiceClient } from "@google-cloud/secret-manager";

export async function accessSecretPayload(
  versionName: string,
  client: SecretManagerServiceClient,
): Promise<string> {
  const [version] = await client.accessSecretVersion({ name: versionName });
  const payload = version.payload?.data;
  if (!payload || payload.length === 0) throw new Error("The expected secret version is empty.");
  return Buffer.from(payload).toString("utf8");
}

export async function getEnabledSecretVersionName(
  secretName: string,
  client: SecretManagerServiceClient,
): Promise<string | null> {
  try {
    const [version] = await client.getSecretVersion({ name: `${secretName}/versions/latest` });
    return version.state === "ENABLED" && typeof version.name === "string" ? version.name : null;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 5;
}
