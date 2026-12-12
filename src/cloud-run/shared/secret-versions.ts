type SecretVersionMetadata = { name?: unknown; state?: unknown };

export type SecretVersionMetadataClient = {
  getSecretVersion: (input: {
    name: string;
  }) => Promise<readonly [SecretVersionMetadata, ...unknown[]]>;
};

export type SecretVersionPayloadClient = {
  accessSecretVersion: (input: {
    name: string;
  }) => Promise<
    readonly [{ payload?: { data?: Uint8Array | string | null } | null }, ...unknown[]]
  >;
};

export async function accessSecretPayload(
  versionName: string,
  client: SecretVersionPayloadClient,
): Promise<string> {
  const [version] = await client.accessSecretVersion({ name: versionName });
  const payload = version.payload?.data;
  if (!payload || payload.length === 0) throw new Error("The expected secret version is empty.");
  return Buffer.from(payload).toString("utf8");
}

export async function getEnabledSecretVersionName(
  secretName: string,
  client: SecretVersionMetadataClient,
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
