import { afterEach, describe, expect, it, vi } from "vitest";
import { PlaidClient, type PlaidClientOptions } from "./plaid-client";
import { PlaidExchangeRejectedError } from "./plaid-errors";
import { HttpStatus } from "./http-status.js";

function makeClient(fetcher: typeof fetch): PlaidClient {
  const options: PlaidClientOptions = {
    apiBaseUrl: "https://sandbox.plaid.com",
    clientId: "plaid-client-id",
    getApiSecret: async () => "plaid-api-secret",
    fetcher,
  };
  return new PlaidClient(options);
}

function requestBody(fetcher: ReturnType<typeof vi.fn<typeof fetch>>, index = 0) {
  return JSON.parse(String(fetcher.mock.calls[index][1]?.body));
}

function requestHeaders(fetcher: ReturnType<typeof vi.fn<typeof fetch>>, index = 0): Headers {
  return new Headers(fetcher.mock.calls[index][1]?.headers);
}

function plaidErrorResponse(status: number): Response {
  return new Response(
    JSON.stringify({
      error_type: "ITEM_ERROR",
      error_code: "INVALID_PUBLIC_TOKEN",
      error_message: "Invalid public token",
      display_message: null,
      request_id: "request-123",
    }),
    { status, headers: { "Content-Type": "application/json" } },
  );
}

afterEach(() => vi.restoreAllMocks());

describe("Plaid SDK adapter", () => {
  it("creates a Hosted Link token with one Item, US English Transactions, and the configured webhook", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        link_token: "link-token",
        hosted_link_url: "https://secure.plaid.com/hl/link-session",
        expiration: "2026-12-12T00:00:00Z",
        request_id: "request-123",
      }),
    );
    const client = makeClient(fetcher);

    const result = await client.createHostedLinkToken("https://example.run.app/plaid/webhook");

    expect(result).toEqual({
      linkToken: "link-token",
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      expiresAtMs: Date.parse("2026-12-12T00:00:00Z"),
    });
    expect(fetcher.mock.calls[0][0]).toBe("https://sandbox.plaid.com/link/token/create");
    expect(requestHeaders(fetcher).get("PLAID-CLIENT-ID")).toBe("plaid-client-id");
    expect(requestHeaders(fetcher).get("PLAID-SECRET")).toBe("plaid-api-secret");
    expect(requestBody(fetcher)).toMatchObject({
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
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({ item_id: "item-123", access_token: "access-token", request_id: "req" }),
    );

    const result = await makeClient(fetcher).exchangePublicToken("public-token");

    expect(result).toEqual({ itemId: "item-123", accessToken: "access-token" });
    expect(fetcher.mock.calls[0][0]).toBe("https://sandbox.plaid.com/item/public_token/exchange");
    expect(requestBody(fetcher)).toEqual({ public_token: "public-token" });
  });

  it("captures institution metadata and account identity fields from one accounts request", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        item: {
          item_id: "item-123",
          institution_id: "ins-123",
          institution_name: "First Platypus Bank",
        },
        accounts: [
          {
            account_id: "account-123",
            name: "Plaid Checking",
            official_name: "Plaid Gold Standard Checking",
            mask: "0000",
            type: "depository",
            subtype: "checking",
            balances: { current: 10, available: 5 },
          },
        ],
        request_id: "req-123",
      }),
    );

    const result = await makeClient(fetcher).getAccountSnapshot("access-token");

    expect(fetcher.mock.calls[0][0]).toBe("https://sandbox.plaid.com/accounts/get");
    expect(requestBody(fetcher)).toEqual({ access_token: "access-token" });
    expect(result).toEqual({
      itemId: "item-123",
      institutionId: "ins-123",
      institutionName: "First Platypus Bank",
      accounts: [
        {
          accountId: "account-123",
          name: "Plaid Checking",
          officialName: "Plaid Gold Standard Checking",
          mask: "0000",
          type: "depository",
          subtype: "checking",
        },
      ],
    });
  });

  it("fetches a transaction sync page with original descriptions and cursor", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        added: [
          {
            account_id: "account-1",
            transaction_id: "txn-1",
            pending: false,
            date: "2026-12-01",
            amount: 12,
            iso_currency_code: "USD",
            unofficial_currency_code: null,
            name: "Store",
            merchant_name: "Store LLC",
            original_description: "STORE 123",
            payment_meta: { check_number: null },
          },
        ],
        modified: [],
        removed: [],
        next_cursor: "next",
        has_more: false,
        transactions_update_status: "HISTORICAL_UPDATE_COMPLETE",
        accounts: [],
        request_id: "req",
      }),
    );

    const page = await makeClient(fetcher).syncTransactions("token", "cursor-1");

    expect(fetcher.mock.calls[0][0]).toBe("https://sandbox.plaid.com/transactions/sync");
    expect(requestBody(fetcher)).toEqual({
      access_token: "token",
      cursor: "cursor-1",
      options: { include_original_description: true },
    });
    expect(page.added[0]).toMatchObject({
      accountId: "account-1",
      transactionId: "txn-1",
      originalDescription: "STORE 123",
    });
  });

  it("returns Plaid's typed webhook verification key for the requested key ID", async () => {
    const key = {
      alg: "ES256",
      crv: "P-256",
      kid: "key-123",
      kty: "EC",
      use: "sig",
      x: "x-coordinate",
      y: "y-coordinate",
      created_at: 1_798_000_000,
      expired_at: 1_798_100_000,
    };
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({ key, request_id: "req" }));

    await expect(makeClient(fetcher).getWebhookVerificationKey("key-123")).resolves.toEqual(key);
    expect(fetcher.mock.calls[0][0]).toBe("https://sandbox.plaid.com/webhook_verification_key/get");
    expect(requestBody(fetcher)).toEqual({ key_id: "key-123" });
  });

  it("returns null when Plaid says a webhook verification key is unknown", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => plaidErrorResponse(HttpStatus.BadRequest));

    await expect(makeClient(fetcher).getWebhookVerificationKey("missing-key")).resolves.toBeNull();
  });

  it("maps a definitive public-token rejection to the fixed application error", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => plaidErrorResponse(HttpStatus.BadRequest));
    const error = makeClient(fetcher).exchangePublicToken("public-token");

    await expect(error).rejects.toBeInstanceOf(PlaidExchangeRejectedError);
    await expect(error).rejects.toThrow("Plaid rejected the public token.");
  });

  it("keeps rate limits as retryable provider failures", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => plaidErrorResponse(HttpStatus.TooManyRequests));

    await expect(
      makeClient(fetcher).exchangePublicToken("public-token"),
    ).rejects.not.toBeInstanceOf(PlaidExchangeRejectedError);
  });
});
