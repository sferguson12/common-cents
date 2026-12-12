import { describe, expect, it, vi } from "vitest";
import { PlaidClient, type PlaidClientOptions } from "./plaid-client";
import { PlaidExchangeRejectedError } from "./plaid-errors";

function makeClient(fetcher: typeof fetch): PlaidClient {
  const options: PlaidClientOptions = {
    apiBaseUrl: "https://sandbox.plaid.com",
    clientId: "plaid-client-id",
    getApiSecret: async () => "plaid-api-secret",
    fetcher,
  };
  return new PlaidClient(options);
}

describe("Plaid client", () => {
  it("creates a Hosted Link token with one Item, US English Transactions, and the configured webhook", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            link_token: "link-token",
            hosted_link_url: "https://secure.plaid.com/hl/link-session",
            expiration: "2026-12-12T00:00:00Z",
          }),
          { status: 200 },
        ),
    );
    const client = makeClient(fetcher);

    const result = await client.createHostedLinkToken("https://example.run.app/plaid/webhook");

    expect(result).toEqual({
      linkToken: "link-token",
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      expiresAtMs: Date.parse("2026-12-12T00:00:00Z"),
    });
    const requestBody = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(requestBody).toMatchObject({
      client_id: "plaid-client-id",
      secret: "plaid-api-secret",
      client_name: "Common Cents",
      user: { client_user_id: "common-cents-installation" },
      country_codes: ["US"],
      language: "en",
      products: ["transactions"],
      transactions: { days_requested: 90 },
      webhook: "https://example.run.app/plaid/webhook",
      hosted_link: {},
      enable_multi_item_link: false,
    });
  });

  it("exchanges a public token and returns only the Item ID and access token", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            item_id: "item-123",
            access_token: "access-token",
          }),
          { status: 200 },
        ),
    );

    const result = await makeClient(fetcher).exchangePublicToken("public-token");

    expect(result).toEqual({ itemId: "item-123", accessToken: "access-token" });
    expect(fetcher).toHaveBeenCalledWith(
      "https://sandbox.plaid.com/item/public_token/exchange",
      expect.objectContaining({ method: "POST" }),
    );
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toMatchObject({
      public_token: "public-token",
    });
  });

  it("returns the verification key selected by key ID", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            key: {
              alg: "ES256",
              crv: "P-256",
              kid: "key-123",
              kty: "EC",
              use: "sig",
              x: "x",
              y: "y",
              expired_at: 1_798_000_000,
            },
          }),
          { status: 200 },
        ),
    );

    await expect(makeClient(fetcher).getWebhookVerificationKey("key-123")).resolves.toMatchObject({
      kid: "key-123",
      alg: "ES256",
      expiredAtMs: 1_798_000_000_000,
    });
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toMatchObject({ key_id: "key-123" });
  });

  it("accepts a nullable expiration on the returned JWK", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            key: {
              alg: "ES256",
              crv: "P-256",
              kid: "key-123",
              kty: "EC",
              use: "sig",
              x: "x",
              y: "y",
              expired_at: null,
            },
          }),
          { status: 200 },
        ),
    );

    await expect(makeClient(fetcher).getWebhookVerificationKey("key-123")).resolves.toMatchObject({
      expiredAtMs: null,
    });
  });

  it("does not expose provider error response bodies", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ error_message: "secret details" }), { status: 400 }),
    );

    await expect(makeClient(fetcher).exchangePublicToken("public-token")).rejects.toThrow(
      "Plaid rejected the public token.",
    );
  });

  it("treats Plaid rate limits as temporary exchange failures", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("", { status: 429 }));

    await expect(
      makeClient(fetcher).exchangePublicToken("public-token"),
    ).rejects.not.toBeInstanceOf(PlaidExchangeRejectedError);
  });
});
