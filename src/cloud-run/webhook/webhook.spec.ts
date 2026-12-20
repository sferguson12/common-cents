import { describe, expect, it, vi } from "vitest";
import { HttpStatus } from "../shared/http-status.js";
import {
  handlePlaidWebhookRequest,
  type PlaidLinkEvent,
  type WebhookDependencies,
} from "./webhook";

function makeDependencies(overrides: Partial<WebhookDependencies> = {}): WebhookDependencies {
  return {
    verifyRequest: vi.fn(async () => true),
    processLinkEvent: vi.fn(async () => null),
    enqueueTransactionSync: vi.fn(async () => null),
    recordEvent: vi.fn(async () => undefined),
    now: () => Date.parse("2026-12-17T12:00:00Z"),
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

    expect(response.statusCode).toBe(HttpStatus.Ok);
    expect(dependencies.verifyRequest).toHaveBeenCalledWith(rawBody, "signed-token");
    expect(dependencies.processLinkEvent).toHaveBeenCalledWith(event);
    expect(dependencies.recordEvent).toHaveBeenCalledWith({
      webhookType: "LINK",
      webhookCode: "SESSION_FINISHED",
      itemId: null,
      linkSessionId: "session-123",
      status: "received",
      receivedAt: expect.anything(),
      expiresAt: expect.anything(),
      taskName: null,
    });
    const record = vi.mocked(dependencies.recordEvent).mock.calls[0][0];
    expect(record.receivedAt.toMillis()).toBe(Date.parse("2026-12-17T12:00:00Z"));
    expect(record.expiresAt.toMillis() - record.receivedAt.toMillis()).toBe(72 * 60 * 60 * 1000);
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

    expect(response.statusCode).toBe(HttpStatus.BadRequest);
    expect(dependencies.processLinkEvent).not.toHaveBeenCalled();
    expect(dependencies.recordEvent).not.toHaveBeenCalled();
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

    expect(response.statusCode).toBe(HttpStatus.Ok);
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

    expect(response.statusCode).toBe(HttpStatus.BadRequest);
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

    expect(response.statusCode).toBe(HttpStatus.Ok);
    expect(dependencies.processLinkEvent).not.toHaveBeenCalled();
    expect(dependencies.enqueueTransactionSync).not.toHaveBeenCalled();
    expect(dependencies.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        webhookType: "ITEM",
        webhookCode: "ERROR",
        status: "received",
        taskName: null,
      }),
    );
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

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(response.body).not.toContain("sensitive provider response");
    expect(dependencies.recordEvent).not.toHaveBeenCalled();
  });

  it("records verified malformed deliveries without their payload", async () => {
    const dependencies = makeDependencies();
    await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "LINK",
          webhook_code: "SESSION_FINISHED",
          link_token: "secret",
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );
    expect(dependencies.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        webhookType: "LINK",
        webhookCode: "SESSION_FINISHED",
        linkSessionId: null,
        status: "received",
        taskName: null,
      }),
    );
  });

  it("records verified JSON that cannot be parsed as invalid", async () => {
    const dependencies = makeDependencies();
    await handlePlaidWebhookRequest(
      { rawBody: new TextEncoder().encode("{"), verificationHeader: "signed-token" },
      dependencies,
    );
    expect(dependencies.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        webhookType: null,
        webhookCode: null,
        itemId: null,
        linkSessionId: null,
        status: "received",
        taskName: null,
      }),
    );
  });

  it("records task names returned by transaction processing", async () => {
    const dependencies = makeDependencies({
      enqueueTransactionSync: vi.fn(async () => "queue/tasks/task-123"),
    });
    await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "TRANSACTIONS",
          webhook_code: "SYNC_UPDATES_AVAILABLE",
          item_id: "sensitive-item-id",
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );
    expect(dependencies.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        webhookType: "TRANSACTIONS",
        webhookCode: "SYNC_UPDATES_AVAILABLE",
        itemId: "sensitive-item-id",
        status: "queued",
        taskName: "queue/tasks/task-123",
      }),
    );
  });

  it("copies only allowed top-level diagnostic strings from ignored deliveries", async () => {
    const dependencies = makeDependencies();
    await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "TRANSACTIONS",
          webhook_code: "DEFAULT_UPDATE",
          item_id: "item_123-abc",
          link_session_id: "bad/session",
          access_token: "secret-token",
          transactions: [{ amount: 42 }],
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );

    const record = vi.mocked(dependencies.recordEvent).mock.calls[0][0];
    expect(record).toMatchObject({
      webhookType: "TRANSACTIONS",
      webhookCode: "DEFAULT_UPDATE",
      itemId: "item_123-abc",
      linkSessionId: null,
      status: "received",
      taskName: null,
    });
    expect(Object.keys(record).sort()).toEqual([
      "expiresAt",
      "itemId",
      "linkSessionId",
      "receivedAt",
      "status",
      "taskName",
      "webhookCode",
      "webhookType",
    ]);
    expect(JSON.stringify(record)).not.toContain("secret-token");
  });

  it("preserves the handler response when the awaited debug write fails", async () => {
    const dependencies = makeDependencies({
      recordEvent: vi.fn(async () => {
        throw new Error("Firestore unavailable");
      }),
    });
    const response = await handlePlaidWebhookRequest(
      {
        rawBody: body({ webhook_type: "ITEM", webhook_code: "ERROR" }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );
    expect(response.statusCode).toBe(HttpStatus.Ok);
  });

  it("records a verified processing failure as received without a task name", async () => {
    const dependencies = makeDependencies({
      enqueueTransactionSync: vi.fn(async () => {
        throw new Error("queue unavailable");
      }),
    });
    const response = await handlePlaidWebhookRequest(
      {
        rawBody: body({
          webhook_type: "TRANSACTIONS",
          webhook_code: "SYNC_UPDATES_AVAILABLE",
          item_id: "item_123",
        }),
        verificationHeader: "signed-token",
      },
      dependencies,
    );
    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(dependencies.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({ status: "received", taskName: null }),
    );
  });
});
