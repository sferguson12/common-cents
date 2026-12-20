import { describe, expect, it, vi } from "vitest";
import { HttpStatus } from "../shared/http-status.js";
import { handleTransactionSyncTask, type TransactionSyncDependencies } from "./transaction-sync";

function dependencies(
  overrides: Partial<TransactionSyncDependencies> = {},
): TransactionSyncDependencies {
  return {
    loadItem: vi.fn(async () => ({ accessToken: "token", cursor: null, available: true })),
    fetchPage: vi.fn(async () => ({
      added: [],
      modified: [],
      nextCursor: "cursor-1",
      hasMore: false,
      historyStatus: "complete" as const,
      balances: [],
    })),
    stageAndAdvance: vi.fn(async () => undefined),
    recordSyncError: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe("transaction sync task", () => {
  it("fetches every page from the saved cursor and stages only posted additions and modifications", async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce({
        added: [
          { accountId: "a", pending: false, id: "x" },
          { accountId: "a", pending: true, id: "p" },
        ],
        modified: [],
        nextCursor: "page-1",
        hasMore: true,
        historyStatus: "loading" as const,
        balances: [
          {
            accountId: "a",
            currentBalance: 100,
            availableBalance: 80,
            isoCurrencyCode: "USD",
            unofficialCurrencyCode: null,
          },
        ],
      })
      .mockResolvedValueOnce({
        added: [],
        modified: [{ accountId: "b", pending: false, id: "y" }],
        nextCursor: "page-2",
        hasMore: false,
        historyStatus: "complete" as const,
        balances: [
          {
            accountId: "b",
            currentBalance: 50,
            availableBalance: null,
            isoCurrencyCode: "USD",
            unofficialCurrencyCode: null,
          },
        ],
      });
    const deps = dependencies({ fetchPage });

    const response = await handleTransactionSyncTask({ itemId: "item-1" }, deps);

    expect(response.statusCode).toBe(HttpStatus.NoContent);
    expect(fetchPage).toHaveBeenNthCalledWith(1, "token", null);
    expect(fetchPage).toHaveBeenNthCalledWith(2, "token", "page-1");
    expect(deps.stageAndAdvance).toHaveBeenCalledWith(
      "item-1",
      null,
      "page-2",
      "complete",
      [
        {
          accountId: "a",
          changes: [{ kind: "added", transaction: { accountId: "a", pending: false, id: "x" } }],
        },
        {
          accountId: "b",
          changes: [{ kind: "modified", transaction: { accountId: "b", pending: false, id: "y" } }],
        },
      ],
      [
        {
          accountId: "a",
          currentBalance: 100,
          availableBalance: 80,
          isoCurrencyCode: "USD",
          unofficialCurrencyCode: null,
        },
        {
          accountId: "b",
          currentBalance: 50,
          availableBalance: null,
          isoCurrencyCode: "USD",
          unofficialCurrencyCode: null,
        },
      ],
      expect.any(Date),
    );
  });

  it("does not stage or advance the cursor when fetching fails", async () => {
    const deps = dependencies({
      fetchPage: vi.fn(async () => {
        throw new Error("failure");
      }),
    });

    const response = await handleTransactionSyncTask({ itemId: "item-1" }, deps);

    expect(response.statusCode).toBe(HttpStatus.ServiceUnavailable);
    expect(deps.stageAndAdvance).not.toHaveBeenCalled();
    expect(deps.recordSyncError).toHaveBeenCalledWith("item-1", "retryable");
  });

  it("records a Plaid login-required status and finishes without retrying", async () => {
    const deps = dependencies({
      fetchPage: vi.fn(async () => {
        throw Object.assign(new Error("login"), { plaidErrorCode: "ITEM_LOGIN_REQUIRED" });
      }),
    });
    const response = await handleTransactionSyncTask({ itemId: "item-1" }, deps);
    expect(response.statusCode).toBe(HttpStatus.NoContent);
    expect(deps.recordSyncError).toHaveBeenCalledWith("item-1", "item_login_required");
    expect(deps.stageAndAdvance).not.toHaveBeenCalled();
  });
});
