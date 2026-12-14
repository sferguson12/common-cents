import { describe, expect, it, vi } from "vitest";
import {
  handlePlaidWebhookRequest,
  type PlaidLinkEvent,
  type WebhookDependencies,
} from "./webhook";

function makeDependencies(overrides: Partial<WebhookDependencies> = {}): WebhookDependencies {
  return {
    verifyRequest: vi.fn(async () => true),
    processLinkEvent: vi.fn(async () => undefined),
    enqueueTransactionSync: vi.fn(async () => undefined),
    ...overrides,
  };
}

function body(value: object): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(value));
}

describe("Plaid webhook request", () => {
  it("verifies the signed raw request before processing a successful Link completion", async () => {
    const event: PlaidLinkEvent = {
      kind: "session_finished",
      linkToken: "link-token-value",
      linkSessionId: "session-123",
      status: "success",
      publicTokens: ["public-token-value"],
    };
    const dependencies = makeDependencies();
    const rawBody = body({
      webhook_type: "LINK",
      webhook_code: "SESSION_FINISHED",
      link_token: event.linkToken,
      link_session_id: event.linkSessionId,
      status: event.status,
      public_tokens: event.publicTokens,
    });

    const response = await handlePlaidWebhookRequest(
      { rawBody, verificationHeader: "signed-token" },
      dependencies,
    );

    expect(response.statusCode).toBe(200);
    expect(dependencies.verifyRequest).toHaveBeenCalledWith(rawBody, "signed-token");
    expect(dependencies.processLinkEvent).toHaveBeenCalledWith(event);
  });

  it("does not process a request with an invalid signature", async () => {
    const dependencies = makeDependencies({ verifyRequest: vi.fn(async () => false) });

    const response = await handlePlaidWebhookRequest(
      {
        rawBody: body({ webhook_type: "LINK", webhook_code: "SESSION_FINISHED" }),
        verificationHeader: "invalid",
      },
      dependencies,
    );

    expect(response.statusCode).toBe(400);
    expect(dependencies.processLinkEvent).not.toHaveBeenCalled();
  });

  it("passes a malformed successful token list to session handling as invalid completion", async () => {
    const dependencies = makeDependencies();

    await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "LINK",
          webhook_code: "SESSION_FINISHED",
          link_token: "link-token-value",
          link_session_id: "session-123",
          status: "success",
          public_tokens: ["first", "second"],
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );

    expect(dependencies.processLinkEvent).toHaveBeenCalledWith({
      kind: "session_finished",
      linkToken: "link-token-value",
      linkSessionId: "session-123",
      status: "success",
      publicTokens: null,
    });
  });

  it("queues a transaction sync webhook without checking its environment", async () => {
    const dependencies = makeDependencies();

    const response = await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "TRANSACTIONS",
          webhook_code: "SYNC_UPDATES_AVAILABLE",
          environment: "production",
          item_id: "item-123",
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );

    expect(response.statusCode).toBe(200);
    expect(dependencies.processLinkEvent).not.toHaveBeenCalled();
    expect(dependencies.enqueueTransactionSync).toHaveBeenCalledWith("item-123");
  });

  it("rejects malformed transaction sync notifications", async () => {
    const dependencies = makeDependencies();

    const response = await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "TRANSACTIONS",
          webhook_code: "SYNC_UPDATES_AVAILABLE",
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );

    expect(response.statusCode).toBe(400);
    expect(dependencies.enqueueTransactionSync).not.toHaveBeenCalled();
  });

  it("acknowledges unrelated Plaid webhooks without session processing", async () => {
    const dependencies = makeDependencies();

    const response = await handlePlaidWebhookRequest(
      {
        rawBody: body({ webhook_type: "ITEM", webhook_code: "ERROR" }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );

    expect(response.statusCode).toBe(200);
    expect(dependencies.processLinkEvent).not.toHaveBeenCalled();
    expect(dependencies.enqueueTransactionSync).not.toHaveBeenCalled();
  });

  it("reads EXIT errors and timestamps from Plaid event metadata", async () => {
    const dependencies = makeDependencies();

    await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "LINK",
          webhook_code: "EVENTS",
          link_token: "link-token-value",
          link_session_id: "session-123",
          events: [
            {
              event_name: "EXIT",
              timestamp: "2026-12-12T01:02:03Z",
              event_metadata: { error_code: "INVALID_CREDENTIALS" },
            },
          ],
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );

    expect(dependencies.processLinkEvent).toHaveBeenCalledWith({
      kind: "events",
      linkToken: "link-token-value",
      linkSessionId: "session-123",
      events: [
        {
          name: "EXIT",
          timestampMs: Date.parse("2026-12-12T01:02:03Z"),
          errorCode: "INVALID_CREDENTIALS",
        },
      ],
    });
  });

  it("returns a retryable fixed error when verification or required work fails", async () => {
    const dependencies = makeDependencies({
      verifyRequest: vi.fn(async () => {
        throw new Error("sensitive provider response");
      }),
    });

    const response = await handlePlaidWebhookRequest(
      {
        rawBody: body({ webhook_type: "LINK", webhook_code: "SESSION_FINISHED" }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );

    expect(response.statusCode).toBe(503);
    expect(response.body).not.toContain("sensitive provider response");
  });
});
