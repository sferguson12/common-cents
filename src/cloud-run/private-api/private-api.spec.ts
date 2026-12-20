import { describe, expect, it, vi } from "vitest";
import { HttpStatus } from "../shared/http-status.js";
import { handlePrivateApiRequest } from "./private-api";
import type { PrivateApiRuntime } from "./link-session-service";

const session = {
  status: "waiting_for_link" as const,
  plaidExpiresAtMs: 2_000,
  expiresAtMs: 3_000,
  firstSuccessAtMs: null,
  failureReason: null,
};

function makeDependencies(overrides: Partial<PrivateApiRuntime> = {}): PrivateApiRuntime {
  return {
    createSession: vi.fn(async () => ({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "a".repeat(64),
    })),
    getSession: vi.fn(async () => session),
    listItems: vi.fn(async () => []),
    getItemAccounts: vi.fn(async () => []),
    listTransactionBatches: vi.fn(async () => ({
      historyStatus: "complete" as const,
      syncError: null,
      batches: [],
    })),
    getStagedTransactionBatch: vi.fn(async () => null),
    acknowledgeTransactionBatch: vi.fn(async () => null),
    listBalanceBatches: vi.fn(async () => ({ batches: [] })),
    acknowledgeBalanceBatches: vi.fn(async () => ({ status: "imported" as const })),
    now: () => 1_000,
    ...overrides,
  };
}

describe("private Plaid session API", () => {
  it("lists all staged balances and acknowledges the exact imported set", async () => {
    const dependencies = makeDependencies({
      listBalanceBatches: vi.fn(async () => ({
        batches: [
          {
            batchId: "b1",
            itemId: "i1",
            accountId: "a1",
            syncedAt: "2026-12-01T00:00:00.000Z",
            balance: 25,
            isoCurrencyCode: "USD",
            unofficialCurrencyCode: null,
          },
        ],
      })),
    });
    const listed = await handlePrivateApiRequest(
      { method: "GET", path: "/plaid/balances/batches", body: "" },
      dependencies,
    );
    const acknowledged = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/balances/acknowledge",
        body: JSON.stringify({ batchIds: ["b1"] }),
      },
      dependencies,
    );
    expect(listed.statusCode).toBe(HttpStatus.Ok);
    expect(JSON.parse(listed.body).batches).toHaveLength(1);
    expect(acknowledged.statusCode).toBe(HttpStatus.Ok);
    expect(dependencies.acknowledgeBalanceBatches).toHaveBeenCalledWith(["b1"]);
  });

  it("returns 409 integrity error for an acknowledgment with missing state", async () => {
    const dependencies = makeDependencies({
      acknowledgeBalanceBatches: vi.fn(async () => {
        throw Object.assign(new Error("integrity"), {
          name: "BalanceAcknowledgmentIntegrityError",
        });
      }),
    });
    const response = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/balances/acknowledge",
        body: JSON.stringify({ batchIds: ["b1"] }),
      },
      dependencies,
    );
    expect(response.statusCode).toBe(HttpStatus.Conflict);
    expect(JSON.parse(response.body)).toEqual({ error: "balance_acknowledgment_integrity_error" });
  });

  it("returns 500 for an unexpected acknowledgment error and 503 for a temporary storage error", async () => {
    const unexpected = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/balances/acknowledge",
        body: JSON.stringify({ batchIds: ["b1"] }),
      },
      makeDependencies({
        acknowledgeBalanceBatches: vi.fn(async () => {
          throw new Error("unexpected");
        }),
      }),
    );
    const temporary = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/balances/acknowledge",
        body: JSON.stringify({ batchIds: ["b1"] }),
      },
      makeDependencies({
        acknowledgeBalanceBatches: vi.fn(async () => {
          throw Object.assign(new Error("temporary"), { code: 14 });
        }),
      }),
    );
    expect(unexpected.statusCode).toBe(HttpStatus.InternalServerError);
    expect(temporary.statusCode).toBe(HttpStatus.ServiceUnavailable);
  });

  it("lists ready transaction batches for one Item", async () => {
    const dependencies = makeDependencies();
    const response = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/transactions/batches",
        body: JSON.stringify({ itemId: "item-1" }),
      },
      dependencies,
    );
    expect(response.statusCode).toBe(HttpStatus.Ok);
    expect(JSON.parse(response.body)).toEqual({
      historyStatus: "complete",
      syncError: null,
      batches: [],
    });
  });

  it("loads a staged batch and acknowledges its full import", async () => {
    const dependencies = makeDependencies({
      getStagedTransactionBatch: vi.fn(async () => ({
        batchId: "batch-1",
        accountId: "account-1",
        changes: [],
      })),
      acknowledgeTransactionBatch: vi.fn(async () => ({
        status: "imported" as const,
        importedAt: "2026-12-01T00:00:00.000Z",
        expiresAt: "2026-12-04T00:00:00.000Z",
      })),
    });
    const staged = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/transactions/staged",
        body: JSON.stringify({ itemId: "item-1", batchId: "batch-1" }),
      },
      dependencies,
    );
    const acknowledged = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/transactions/acknowledge",
        body: JSON.stringify({ itemId: "item-1", batchId: "batch-1" }),
      },
      dependencies,
    );
    expect(staged.statusCode).toBe(HttpStatus.Ok);
    expect(acknowledged.statusCode).toBe(HttpStatus.Ok);
    expect(JSON.parse(acknowledged.body)).toEqual({
      status: "imported",
      importedAt: "2026-12-01T00:00:00.000Z",
      expiresAt: "2026-12-04T00:00:00.000Z",
    });
  });
  it("returns saved Items and account snapshots", async () => {
    const dependencies = makeDependencies({
      listItems: vi.fn(async () => [
        {
          itemId: "item-123",
          institutionName: "First Platypus Bank",
        },
      ]),
      getItemAccounts: vi.fn(async () => [
        {
          accountId: "account-123",
          name: "Plaid Checking",
          officialName: "Plaid Gold Standard Checking",
          mask: "0000",
          type: "depository",
          subtype: "checking",
        },
      ]),
    });

    const items = await handlePrivateApiRequest(
      { method: "GET", path: "/plaid/items", body: "" },
      dependencies,
    );
    const accounts = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/items/accounts",
        body: JSON.stringify({ itemId: "item-123" }),
      },
      dependencies,
    );

    expect(items.statusCode).toBe(HttpStatus.Ok);
    expect(JSON.parse(items.body)).toEqual({
      items: [
        {
          itemId: "item-123",
          institutionName: "First Platypus Bank",
        },
      ],
    });
    expect(accounts.statusCode).toBe(HttpStatus.Ok);
    expect(JSON.parse(accounts.body)).toEqual({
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
    expect(dependencies.getItemAccounts).toHaveBeenCalledWith("item-123");
  });

  it("rejects an Item ID that is not one Firestore document ID", async () => {
    const dependencies = makeDependencies();

    const response = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/items/accounts",
        body: JSON.stringify({ itemId: "parent/child" }),
      },
      dependencies,
    );

    expect(response.statusCode).toBe(HttpStatus.BadRequest);
    expect(dependencies.getItemAccounts).not.toHaveBeenCalled();
  });

  it("creates a session without accepting user data and returns only its URL and reference", async () => {
    const dependencies = makeDependencies();

    const response = await handlePrivateApiRequest(
      { method: "POST", path: "/plaid/link-sessions", body: "" },
      dependencies,
    );

    expect(response.statusCode).toBe(HttpStatus.Ok);
    expect(response.headers["Cache-Control"]).toBe("no-store");
    expect(JSON.parse(response.body)).toEqual({
      hostedLinkUrl: "https://secure.plaid.com/hl/link-session",
      sessionRef: "a".repeat(64),
    });
    expect(dependencies.createSession).toHaveBeenCalledOnce();
  });

  it("returns the safe status for a retained session", async () => {
    const dependencies = makeDependencies();

    const response = await handlePrivateApiRequest(
      { method: "GET", path: `/plaid/link-sessions/${"a".repeat(64)}`, body: "" },
      dependencies,
    );

    expect(response.statusCode).toBe(HttpStatus.Ok);
    expect(JSON.parse(response.body)).toEqual({ status: "waiting_for_link" });
    expect(dependencies.getSession).toHaveBeenCalledWith("a".repeat(64));
  });

  it("includes the fixed reason on a failed status", async () => {
    const dependencies = makeDependencies({
      getSession: vi.fn(async () => ({
        ...session,
        status: "failed" as const,
        failureReason: "link_error" as const,
      })),
    });

    const response = await handlePrivateApiRequest(
      { method: "GET", path: `/plaid/link-sessions/${"a".repeat(64)}`, body: "" },
      dependencies,
    );

    expect(JSON.parse(response.body)).toEqual({ status: "failed", reason: "link_error" });
  });

  it("returns unconfirmed when a waiting session reaches Plaid expiry", async () => {
    const dependencies = makeDependencies({ now: () => 2_000 });

    const response = await handlePrivateApiRequest(
      { method: "GET", path: `/plaid/link-sessions/${"a".repeat(64)}`, body: "" },
      dependencies,
    );

    expect(JSON.parse(response.body)).toEqual({ status: "unconfirmed" });
  });

  it("returns unconfirmed after processing has lasted 30 minutes", async () => {
    const dependencies = makeDependencies({
      now: () => 1_800_200,
      getSession: vi.fn(async () => ({
        ...session,
        expiresAtMs: 2_000_000,
        status: "processing" as const,
        firstSuccessAtMs: 200,
      })),
    });

    const response = await handlePrivateApiRequest(
      { method: "GET", path: `/plaid/link-sessions/${"a".repeat(64)}`, body: "" },
      dependencies,
    );

    expect(JSON.parse(response.body)).toEqual({ status: "unconfirmed" });
  });

  it("returns 404 for a missing retained session and 400 for a malformed reference", async () => {
    const dependencies = makeDependencies({ getSession: vi.fn(async () => null) });

    const missing = await handlePrivateApiRequest(
      { method: "GET", path: `/plaid/link-sessions/${"b".repeat(64)}`, body: "" },
      dependencies,
    );
    const malformed = await handlePrivateApiRequest(
      { method: "GET", path: "/plaid/link-sessions/not-a-reference", body: "" },
      dependencies,
    );

    expect(missing.statusCode).toBe(HttpStatus.NotFound);
    expect(malformed.statusCode).toBe(HttpStatus.BadRequest);
  });

  it("returns fixed non-cacheable service errors", async () => {
    const dependencies = makeDependencies({
      createSession: vi.fn(async () => {
        throw new Error("sensitive provider response");
      }),
    });

    const response = await handlePrivateApiRequest(
      { method: "POST", path: "/plaid/link-sessions", body: "" },
      dependencies,
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(response.headers["Cache-Control"]).toBe("no-store");
    expect(response.body).not.toContain("sensitive provider response");
  });

  it("returns a generic service error when the Firestore Item list read fails", async () => {
    const dependencies = makeDependencies({
      listItems: vi.fn(async () => {
        throw Object.assign(new Error("private Firestore details"), { code: 7 });
      }),
    });

    const response = await handlePrivateApiRequest(
      { method: "GET", path: "/plaid/items", body: "" },
      dependencies,
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(JSON.parse(response.body)).toEqual({ error: "service_unavailable" });
  });

  it("returns a generic service error when the Firestore account read fails", async () => {
    const dependencies = makeDependencies({
      getItemAccounts: vi.fn(async () => {
        throw Object.assign(new Error("private account details"), { code: 7 });
      }),
    });

    const response = await handlePrivateApiRequest(
      {
        method: "POST",
        path: "/plaid/items/accounts",
        body: JSON.stringify({ itemId: "item-123" }),
      },
      dependencies,
    );

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(JSON.parse(response.body)).toEqual({ error: "service_unavailable" });
  });
});
