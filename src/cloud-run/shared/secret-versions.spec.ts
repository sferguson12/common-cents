import { describe, expect, it, vi } from "vitest";
import type { SecretManagerServiceClient } from "@google-cloud/secret-manager";
import { accessSecretPayload, getEnabledSecretVersionName } from "./secret-versions";

function asSecretManagerClient(client: object): SecretManagerServiceClient {
  return client as SecretManagerServiceClient;
}

describe("Secret Manager version metadata lookup", () => {
  it("gets the latest version metadata without listing versions", async () => {
    const client = {
      getSecretVersion: vi.fn(
        async () =>
          [{ name: "projects/example/secrets/item/versions/7", state: "ENABLED" }] as const,
      ),
    };

    await expect(
      getEnabledSecretVersionName("projects/example/secrets/item", asSecretManagerClient(client)),
    ).resolves.toBe("projects/example/secrets/item/versions/7");
    expect(client.getSecretVersion).toHaveBeenCalledWith({
      name: "projects/example/secrets/item/versions/latest",
    });
  });

  it("does not treat disabled or missing latest versions as enabled", async () => {
    const disabled = {
      getSecretVersion: vi.fn(
        async () =>
          [{ name: "projects/example/secrets/item/versions/7", state: "DISABLED" }] as const,
      ),
    };
    const missing = {
      getSecretVersion: vi.fn(async () => {
        throw Object.assign(new Error("missing"), { code: 5 });
      }),
    };

    await expect(
      getEnabledSecretVersionName("projects/example/secrets/item", asSecretManagerClient(disabled)),
    ).resolves.toBeNull();
    await expect(
      getEnabledSecretVersionName("projects/example/secrets/item", asSecretManagerClient(missing)),
    ).resolves.toBeNull();
  });

  it("propagates metadata service uncertainty", async () => {
    const client = {
      getSecretVersion: vi.fn(async () => {
        throw Object.assign(new Error("service unavailable"), { code: 14 });
      }),
    };

    await expect(
      getEnabledSecretVersionName("projects/example/secrets/item", asSecretManagerClient(client)),
    ).rejects.toThrow("service unavailable");
  });

  it("accesses the static API secret through the configured latest alias without metadata lookup", async () => {
    const client = {
      getSecretVersion: vi.fn(
        async () =>
          [{ name: "projects/example/secrets/api/versions/4", state: "ENABLED" }] as const,
      ),
      accessSecretVersion: vi.fn(
        async () => [{ payload: { data: Buffer.from("plaid-api-key") } }] as const,
      ),
    };

    await expect(
      accessSecretPayload(
        "projects/example/secrets/api/versions/latest",
        asSecretManagerClient(client),
      ),
    ).resolves.toBe("plaid-api-key");
    expect(client.accessSecretVersion).toHaveBeenCalledWith({
      name: "projects/example/secrets/api/versions/latest",
    });
    expect(client.getSecretVersion).not.toHaveBeenCalled();
  });
});
