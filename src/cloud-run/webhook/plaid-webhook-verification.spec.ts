import { createHash, generateKeyPairSync, sign } from "node:crypto";
import type { Plaid } from "plaid";
import { describe, expect, it, vi } from "vitest";
import { verifyPlaidWebhookSignature } from "./plaid-webhook-verification";

const now = 1_800_000_000_000;
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const jwk = publicKey.export({ format: "jwk" });
const key: Plaid.JwkPublicKey = {
  alg: "ES256",
  crv: "P-256",
  kid: "key-123",
  kty: "EC",
  use: "sig",
  x: jwk.x as string,
  y: jwk.y as string,
  created_at: Math.floor(now / 1000) - 100,
  expired_at: null,
};

function token(rawBody: Uint8Array, issuedAtMs = now - 60_000): string {
  const encode = (value: object): string =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "ES256", kid: key.kid, typ: "JWT" });
  const payload = encode({
    iat: Math.floor(issuedAtMs / 1000),
    request_body_sha256: createHash("sha256").update(rawBody).digest("hex"),
  });
  const signingInput = `${header}.${payload}`;
  const signature = sign("sha256", Buffer.from(signingInput), {
    key: privateKey,
    dsaEncoding: "ieee-p1363",
  }).toString("base64url");
  return `${signingInput}.${signature}`;
}

describe("Plaid webhook signature verification", () => {
  it("accepts a current ES256 signature over the exact raw request body", async () => {
    const rawBody = Buffer.from('{"webhook_type":"LINK"}');
    const getKey = vi.fn(async () => key);

    await expect(
      verifyPlaidWebhookSignature(rawBody, token(rawBody), { getKey, now: () => now }),
    ).resolves.toBe(true);
    expect(getKey).toHaveBeenCalledWith("key-123");
  });

  it("rejects a body that differs from the signed digest", async () => {
    const signedBody = Buffer.from('{"webhook_type":"LINK"}');
    const changedBody = Buffer.from('{"webhook_type":"ITEM"}');

    await expect(
      verifyPlaidWebhookSignature(changedBody, token(signedBody), {
        getKey: vi.fn(async () => key),
        now: () => now,
      }),
    ).resolves.toBe(false);
  });

  it("rejects a token older than Plaid's five-minute window", async () => {
    const rawBody = Buffer.from("{}");
    const getKey = vi.fn(async () => key);

    await expect(
      verifyPlaidWebhookSignature(rawBody, token(rawBody, now - 301_000), {
        getKey,
        now: () => now,
      }),
    ).resolves.toBe(false);
    expect(getKey).not.toHaveBeenCalled();
  });

  it("rejects an expired key and malformed signature", async () => {
    const rawBody = Buffer.from("{}");
    const expiredKey = { ...key, expired_at: Math.floor(now / 1000) - 1 };

    await expect(
      verifyPlaidWebhookSignature(rawBody, token(rawBody), {
        getKey: vi.fn(async () => expiredKey),
        now: () => now,
      }),
    ).resolves.toBe(false);
    await expect(
      verifyPlaidWebhookSignature(rawBody, "not.a.jwt", {
        getKey: vi.fn(async () => key),
        now: () => now,
      }),
    ).resolves.toBe(false);
  });
});
