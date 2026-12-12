import { PlaidExchangeRejectedError } from "./plaid-errors";
import type { PlaidVerificationKey } from "./plaid-types";

export type PlaidClientOptions = {
  apiBaseUrl: string;
  clientId: string;
  getApiSecret: () => Promise<string>;
  fetcher: typeof fetch;
};

export type HostedLinkToken = {
  linkToken: string;
  hostedLinkUrl: string;
  expiresAtMs: number;
};

export type ExchangedPlaidItem = { itemId: string; accessToken: string };

export class PlaidApiError extends Error {
  constructor(readonly statusCode: number) {
    super(`Plaid request failed with HTTP ${statusCode}.`);
  }
}

export class PlaidClient {
  constructor(private readonly options: PlaidClientOptions) {}

  async createHostedLinkToken(webhookUrl: string): Promise<HostedLinkToken> {
    const response = await this.post("/link/token/create", {
      client_name: "Common Cents",
      user: { client_user_id: "common-cents-installation" },
      country_codes: ["US"],
      language: "en",
      products: ["transactions"],
      transactions: { days_requested: 90 },
      webhook: webhookUrl,
      hosted_link: {},
      enable_multi_item_link: false,
    });
    if (
      typeof response.link_token !== "string" ||
      typeof response.hosted_link_url !== "string" ||
      typeof response.expiration !== "string"
    ) {
      throw new Error("Plaid returned an invalid Link session response.");
    }
    const expiresAtMs = Date.parse(response.expiration);
    if (!Number.isFinite(expiresAtMs)) throw new Error("Plaid returned an invalid Link expiry.");
    return {
      linkToken: response.link_token,
      hostedLinkUrl: response.hosted_link_url,
      expiresAtMs,
    };
  }

  async exchangePublicToken(publicToken: string): Promise<ExchangedPlaidItem> {
    let response: Record<string, unknown>;
    try {
      response = await this.post("/item/public_token/exchange", { public_token: publicToken });
    } catch (error) {
      if (
        error instanceof PlaidApiError &&
        error.statusCode >= 400 &&
        error.statusCode < 500 &&
        error.statusCode !== 408 &&
        error.statusCode !== 429
      ) {
        throw new PlaidExchangeRejectedError("Plaid rejected the public token.");
      }
      throw error;
    }
    if (typeof response.item_id !== "string" || typeof response.access_token !== "string") {
      throw new Error("Plaid returned an invalid Item exchange response.");
    }
    return { itemId: response.item_id, accessToken: response.access_token };
  }

  async getWebhookVerificationKey(keyId: string): Promise<PlaidVerificationKey | null> {
    let response: Record<string, unknown>;
    try {
      response = await this.post("/webhook_verification_key/get", { key_id: keyId });
    } catch (error) {
      if (error instanceof PlaidApiError && error.statusCode === 400) return null;
      throw error;
    }

    const key = response.key;
    if (key === null || typeof key !== "object" || Array.isArray(key)) {
      throw new Error("Plaid returned an invalid webhook verification key.");
    }
    const value = key as Record<string, unknown>;
    const expiredAt = value.expired_at;
    if (
      value.alg !== "ES256" ||
      value.crv !== "P-256" ||
      value.kid !== keyId ||
      value.kty !== "EC" ||
      value.use !== "sig" ||
      typeof value.x !== "string" ||
      typeof value.y !== "string" ||
      (expiredAt !== null &&
        (typeof expiredAt !== "number" || !Number.isSafeInteger(expiredAt) || expiredAt < 0))
    ) {
      throw new Error("Plaid returned an invalid webhook verification key.");
    }
    const expiredAtMs = expiredAt === null ? null : expiredAt * 1000;
    return {
      alg: "ES256",
      crv: "P-256",
      kid: keyId,
      kty: "EC",
      use: "sig",
      x: value.x,
      y: value.y,
      expiredAtMs,
    };
  }

  private async post(path: string, values: object): Promise<Record<string, unknown>> {
    const secret = await this.options.getApiSecret();
    const response = await this.options.fetcher(`${this.options.apiBaseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: this.options.clientId, secret, ...values }),
    });
    if (!response.ok) throw new PlaidApiError(response.status);
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new Error("Plaid returned an invalid response.");
    }
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("Plaid returned an invalid response.");
    }
    return body as Record<string, unknown>;
  }
}
