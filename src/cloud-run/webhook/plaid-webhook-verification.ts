import { createHash, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import type { PlaidVerificationKey } from "../shared/plaid-types";

export type { PlaidVerificationKey } from "../shared/plaid-types";

export type PlaidWebhookVerificationDependencies = {
  getKey: (keyId: string) => Promise<PlaidVerificationKey | null>;
  now: () => number;
};

const maximumAgeMs = 5 * 60 * 1000;

export async function verifyPlaidWebhookSignature(
  rawBody: Uint8Array,
  token: string,
  dependencies: PlaidWebhookVerificationDependencies,
): Promise<boolean> {
  const segments = token.split(".");
  if (segments.length !== 3) return false;

  const [encodedHeader, encodedPayload, encodedSignature] = segments;
  const header = parseJsonSegment(encodedHeader);
  const payload = parseJsonSegment(encodedPayload);
  if (!isObject(header) || !isObject(payload)) return false;
  if (header.alg !== "ES256" || typeof header.kid !== "string" || header.kid.length === 0) {
    return false;
  }
  if (
    typeof payload.iat !== "number" ||
    !Number.isInteger(payload.iat) ||
    typeof payload.request_body_sha256 !== "string" ||
    !/^[0-9a-f]{64}$/i.test(payload.request_body_sha256)
  ) {
    return false;
  }

  const now = dependencies.now();
  const age = now - payload.iat * 1000;
  if (age < 0 || age > maximumAgeMs) return false;

  const key = await dependencies.getKey(header.kid);
  if (key === null) return false;
  if (
    key.kid !== header.kid ||
    key.alg !== "ES256" ||
    key.crv !== "P-256" ||
    key.kty !== "EC" ||
    key.use !== "sig" ||
    key.x.length === 0 ||
    key.y.length === 0 ||
    (key.expiredAtMs !== null && key.expiredAtMs <= now)
  ) {
    return false;
  }

  const signature = Buffer.from(encodedSignature, "base64url");
  if (signature.length !== 64) return false;
  const publicKey = createPublicKey({
    key: { kty: key.kty, crv: key.crv, x: key.x, y: key.y },
    format: "jwk",
  });
  const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`);
  if (!verify("sha256", signingInput, { key: publicKey, dsaEncoding: "ieee-p1363" }, signature)) {
    return false;
  }

  const actualDigest = createHash("sha256").update(rawBody).digest();
  const expectedDigest = Buffer.from(payload.request_body_sha256, "hex");
  return timingSafeEqual(actualDigest, expectedDigest);
}

function parseJsonSegment(segment: string): unknown {
  try {
    return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
