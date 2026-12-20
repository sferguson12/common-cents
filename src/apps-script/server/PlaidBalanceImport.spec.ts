import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it, vi } from "vitest";
import { HttpStatus } from "../../cloud-run/shared/http-status.js";

function loadImporter(
  fetch: (
    method: string,
    path: string,
    body?: unknown,
  ) => { getResponseCode: () => number; getContentText: () => string },
  overrides: {
    flush?: () => void;
    initialized?: boolean;
    writeStatus?: "created" | "uncertain" | "failed";
  } = {},
) {
  const accountRows = [
    {
      accountId: "common-1",
      source: "Plaid",
      sourceConnectionId: "item-1",
      sourceAccountId: "plaid-1",
    },
    {
      accountId: "common-2",
      source: "Plaid",
      sourceConnectionId: "item-1",
      sourceAccountId: "plaid-2",
    },
  ];
  const recordBalanceHistory_ = vi.fn(
    (_input: { accountId: string; balance: number; retrievedAt: Date }, _submittedAt: Date) => ({
      status: "created",
      message: "Balance recorded.",
      id: "id",
    }),
  );
  const recordPlaidBalanceHistoryBatch_ = vi.fn(
    (
      _entries: Array<{ accountId: string; balance: number; retrievedAt: Date }>,
      _submittedAt: Date,
    ) => ({ status: overrides.writeStatus ?? "created", message: "Balances recorded.", id: "2" }),
  );
  const SpreadsheetApp = {
    getActiveSpreadsheet: () => ({}),
    flush: vi.fn(overrides.flush),
    getUi: () => ({ alert: vi.fn() }),
  };
  const showDialogOrInitializationRequired_ = vi.fn();
  const context = createContext({
    HttpStatus,
    Date,
    SpreadsheetApp,
    plaidTransactionApiFetch_: fetch,
    resolveTabLayout_: () => ({ accounts: {} }),
    readTabColumns_: () => accountRows,
    readPlaidAccountMappings_: () => [
      { itemId: "item-1", plaidAccountId: "plaid-1", accountId: "common-1" },
      { itemId: "item-1", plaidAccountId: "plaid-2", accountId: "common-2" },
    ],
    recordBalanceHistory_,
    recordPlaidBalanceHistoryBatch_,
    hasSpreadsheetInitializationRecord_: () => overrides.initialized ?? true,
    showDialogOrInitializationRequired_,
  });
  const source = readFileSync(new URL("./PlaidBalanceImport.ts", import.meta.url), "utf8");
  runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context);
  return {
    run: context.importPlaidBalances as () => { status: string; message: string },
    importAccount: context.importPlaidAccountBalances as (
      itemId: string,
      accountId: string,
    ) => { status: string; importedCount?: number },
    recordBalanceHistory_,
    recordPlaidBalanceHistoryBatch_,
    SpreadsheetApp,
    showDialogOrInitializationRequired_,
  };
}

describe("Plaid balance import", () => {
  it("imports and acknowledges only the requested mapped Item/account balances", () => {
    const batches = [
      {
        batchId: "wanted",
        itemId: "item-1",
        accountId: "plaid-1",
        syncedAt: "2026-12-02T12:00:00.000Z",
        balance: 20,
        isoCurrencyCode: "USD",
        unofficialCurrencyCode: null,
      },
      {
        batchId: "other-account",
        itemId: "item-1",
        accountId: "plaid-2",
        syncedAt: "2026-12-02T12:00:00.000Z",
        balance: 30,
        isoCurrencyCode: "USD",
        unofficialCurrencyCode: null,
      },
      {
        batchId: "other-item",
        itemId: "item-2",
        accountId: "plaid-1",
        syncedAt: "2026-12-02T12:00:00.000Z",
        balance: 40,
        isoCurrencyCode: "USD",
        unofficialCurrencyCode: null,
      },
    ];
    const calls: Array<{ path: string; body?: unknown }> = [];
    const context = loadImporter((method, path, body) => {
      calls.push({ path, body });
      return {
        getResponseCode: () => HttpStatus.Ok,
        getContentText: () => (path.endsWith("batches") ? JSON.stringify({ batches }) : "{}"),
      };
    });

    const result = context.importAccount("item-1", "plaid-1");

    expect(result).toMatchObject({ status: "imported", importedCount: 1 });
    expect(
      context.recordPlaidBalanceHistoryBatch_.mock.calls[0][0].map((entry) => entry.accountId),
    ).toEqual(["common-1"]);
    expect(calls[calls.length - 1]).toEqual({
      path: "/plaid/balances/acknowledge",
      body: { batchIds: ["wanted"] },
    });
  });

  it("imports every mapped USD current balance, keeps unsupported and unmapped batches staged, then acknowledges written IDs", () => {
    const batches = [
      {
        batchId: "new",
        itemId: "item-1",
        accountId: "plaid-1",
        syncedAt: "2026-12-02T12:00:00.000Z",
        balance: 20,
        isoCurrencyCode: "USD",
        unofficialCurrencyCode: null,
      },
      {
        batchId: "older",
        itemId: "item-1",
        accountId: "plaid-1",
        syncedAt: "2026-12-01T12:00:00.000Z",
        balance: 10,
        isoCurrencyCode: "USD",
        unofficialCurrencyCode: null,
      },
      {
        batchId: "eur",
        itemId: "item-1",
        accountId: "plaid-2",
        syncedAt: "2026-12-01T12:00:00.000Z",
        balance: 30,
        isoCurrencyCode: "EUR",
        unofficialCurrencyCode: null,
      },
      {
        batchId: "unmapped",
        itemId: "item-x",
        accountId: "plaid-x",
        syncedAt: "2026-12-01T12:00:00.000Z",
        balance: 40,
        isoCurrencyCode: "USD",
        unofficialCurrencyCode: null,
      },
    ];
    const calls: Array<{ method: string; path: string; body?: unknown }> = [];
    const context = loadImporter((method, path, body) => {
      calls.push({ method, path, body });
      return {
        getResponseCode: () => HttpStatus.Ok,
        getContentText: () =>
          path.endsWith("batches")
            ? JSON.stringify({ batches })
            : JSON.stringify({ status: "imported" }),
      };
    });
    const result = context.run();
    expect(result.status).toBe("imported");
    expect(context.recordPlaidBalanceHistoryBatch_).toHaveBeenCalledTimes(1);
    expect(
      context.recordPlaidBalanceHistoryBatch_.mock.calls[0][0].map((entry) => [
        entry.accountId,
        entry.balance,
        entry.retrievedAt.toISOString(),
      ]),
    ).toEqual([
      ["common-1", 20, "2026-12-02T12:00:00.000Z"],
      ["common-1", 10, "2026-12-01T12:00:00.000Z"],
    ]);
    expect(calls[1]).toEqual({
      method: "POST",
      path: "/plaid/balances/acknowledge",
      body: { batchIds: ["new", "older"] },
    });
    expect(context.SpreadsheetApp.flush).toHaveBeenCalledOnce();
  });

  it("captures the run timestamp before fetching batches and uses it for Date Added", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00.000Z"));
    let runStart = 0;
    const context = loadImporter((_method, path) => {
      if (path.endsWith("batches")) {
        runStart = Date.now();
        vi.setSystemTime(new Date("2026-12-03T12:10:00.000Z"));
        return {
          getResponseCode: () => HttpStatus.Ok,
          getContentText: () =>
            JSON.stringify({
              batches: [
                {
                  batchId: "b",
                  itemId: "item-1",
                  accountId: "plaid-1",
                  syncedAt: "2026-12-02T12:00:00.000Z",
                  balance: 20,
                  isoCurrencyCode: "USD",
                  unofficialCurrencyCode: null,
                },
              ],
            }),
        };
      }
      return { getResponseCode: () => HttpStatus.Ok, getContentText: () => "{}" };
    });
    context.run();
    expect(context.recordPlaidBalanceHistoryBatch_.mock.calls[0][1].getTime()).toBe(runStart);
    vi.useRealTimers();
  });

  it("reports an acknowledgment transport failure after rows have been written", () => {
    const batches = [
      {
        batchId: "b",
        itemId: "item-1",
        accountId: "plaid-1",
        syncedAt: "2026-12-02T12:00:00.000Z",
        balance: 20,
        isoCurrencyCode: "USD",
        unofficialCurrencyCode: null,
      },
    ];
    const context = loadImporter((_method, path) => {
      if (path.endsWith("batches"))
        return {
          getResponseCode: () => HttpStatus.Ok,
          getContentText: () => JSON.stringify({ batches }),
        };
      throw new Error("transport lost");
    });
    const result = context.run();
    expect(result.status).toBe("failed");
    expect(result.message).toContain("rows were written");
    expect(result.message).toContain("could not be confirmed");
  });

  it("reports an uncertain sheet write and leaves the batch unacknowledged", () => {
    const calls: string[] = [];
    const context = loadImporter(
      (_method, path) => {
        calls.push(path);
        return {
          getResponseCode: () => HttpStatus.Ok,
          getContentText: () =>
            JSON.stringify({
              batches: [
                {
                  batchId: "b",
                  itemId: "item-1",
                  accountId: "plaid-1",
                  syncedAt: "2026-12-02T12:00:00.000Z",
                  balance: 20,
                  isoCurrencyCode: "USD",
                  unofficialCurrencyCode: null,
                },
              ],
            }),
        };
      },
      { writeStatus: "uncertain" },
    );
    const result = context.run();
    expect(result.message).toContain("may have completed");
    expect(calls).toEqual(["/plaid/balances/batches"]);
  });

  it("reports flush uncertainty after rows are written and leaves the batch unacknowledged", () => {
    const calls: string[] = [];
    const context = loadImporter(
      (_method, path) => {
        calls.push(path);
        return {
          getResponseCode: () => HttpStatus.Ok,
          getContentText: () =>
            JSON.stringify({
              batches: [
                {
                  batchId: "b",
                  itemId: "item-1",
                  accountId: "plaid-1",
                  syncedAt: "2026-12-02T12:00:00.000Z",
                  balance: 20,
                  isoCurrencyCode: "USD",
                  unofficialCurrencyCode: null,
                },
              ],
            }),
        };
      },
      {
        flush: () => {
          throw new Error("flush failure");
        },
      },
    );
    const result = context.run();
    expect(result.message).toContain("rows were written");
    expect(result.message).toContain("flush failed");
    expect(calls).toEqual(["/plaid/balances/batches"]);
  });

  it("surfaces initialization guidance before calling the balance API", () => {
    const calls: string[] = [];
    const context = loadImporter(
      (_method, path) => {
        calls.push(path);
        return {
          getResponseCode: () => HttpStatus.Ok,
          getContentText: () => JSON.stringify({ batches: [] }),
        };
      },
      { initialized: false },
    );
    context.run();
    expect(calls).toEqual([]);
    expect(context.showDialogOrInitializationRequired_).toHaveBeenCalledWith(
      "InitializationRequired",
      "Initialize spreadsheet first",
      380,
      150,
    );
  });
});
