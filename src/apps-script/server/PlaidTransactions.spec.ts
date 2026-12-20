import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";
import { HttpStatus } from "../../cloud-run/shared/http-status.js";
import { transactionColumnCount } from "./shared/testing/transactionSchema";

const transactionFields = [
  "date",
  "description",
  "note",
  "category",
  "amount",
  "tags",
  "account",
  "accountNumber",
  "accountId",
  "transactionId",
  "source",
  "sourceTransactionId",
  "institution",
  "month",
  "week",
  "checkNumber",
  "fullDescription",
  "statementDate",
  "transferId",
  "dateAdded",
  "metadata",
];

const transactionColumns = Object.fromEntries(
  transactionFields.map((field, index) => [field, index + 1]),
);

const changes = [
  {
    kind: "added" as const,
    changeId: "change-added",
    transactionId: "plaid-id",
    postedDate: "2026-12-01",
    plaidAmount: 25,
    isoCurrencyCode: "USD",
    unofficialCurrencyCode: null,
    name: "Plaid name",
    merchantName: "Merchant",
    originalDescription: "Original",
    checkNumber: "42",
  },
  {
    kind: "modified" as const,
    changeId: "change-modified",
    transactionId: "plaid-id",
    postedDate: "2026-12-01",
    plaidAmount: 25,
    isoCurrencyCode: "USD",
    unofficialCurrencyCode: null,
    name: "Plaid name revised",
    merchantName: "Merchant revised",
    originalDescription: "Original revised",
    checkNumber: "42",
  },
];

function loadPlaidFunctions(globals: Record<string, unknown>) {
  const context = createContext(globals);
  for (const file of [
    "shared/HttpStatus.ts",
    "shared/TextValidation.ts",
    "shared/SpreadsheetValues.ts",
    "shared/TabLayout.ts",
    "shared/TransactionRows.ts",
    "CsvImport.ts",
    "PlaidBalanceImport.ts",
    "PlaidTransactions.ts",
  ]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    runInContext(transformSync(source, { loader: "ts" }).code, context, { filename: file });
  }
  return context;
}

function createMappedSheetEnvironment(
  accountValues = [
    "mapped-account",
    "Checking",
    "Bank",
    "Plaid",
    "item-id",
    "plaid-account-id",
    "1234",
  ],
) {
  const accountsFields = [
    "accountId",
    "name",
    "institution",
    "source",
    "sourceConnectionId",
    "sourceAccountId",
    "accountNumber",
  ];
  const existingMetadata = JSON.stringify({
    plaidChangeKind: "added",
    plaidChangeId: "old-change",
  });
  const existingValues = Array(transactionColumnCount).fill("");
  existingValues[transactionColumns.date - 1] = 46355;
  existingValues[transactionColumns.description - 1] = "Existing transaction";
  existingValues[transactionColumns.transactionId - 1] = "existing-internal-id";
  existingValues[transactionColumns.source - 1] = "Plaid";
  existingValues[transactionColumns.sourceTransactionId - 1] = "plaid-id";
  existingValues[transactionColumns.metadata - 1] = existingMetadata;
  const sheets: Record<
    string,
    {
      values: unknown[][];
      getRange: Function;
      getLastRow: Function;
      getMaxColumns: Function;
      insertRowsBefore: Function;
      insertRowsAfter: Function;
    }
  > = {};

  const makeSheet = (name: string, rows: unknown[][], maxColumns: number) => {
    const sheet = {
      values: rows,
      getRange(row: number, column: number, rowCount = 1, columnCount = 1) {
        return {
          getValues: () =>
            Array.from({ length: rowCount }, (_, rowIndex) =>
              Array.from(
                { length: columnCount },
                (_, columnIndex) =>
                  sheet.values[row - 1 + rowIndex]?.[column - 1 + columnIndex] ?? "",
              ),
            ),
          setValues: (values: unknown[][]) => {
            values.forEach((valuesRow, rowIndex) => {
              valuesRow.forEach((value, columnIndex) => {
                sheet.values[row - 1 + rowIndex][column - 1 + columnIndex] = value;
              });
            });
          },
          copyFormatToRange: () => {},
          getDataValidations: () => [Array(columnCount).fill(null)],
          setDataValidations: () => {},
        };
      },
      getLastRow: () =>
        sheet.values.reduce(
          (last, row, index) => (row.some((value) => value !== "") ? index + 1 : last),
          0,
        ),
      getMaxColumns: () => maxColumns,
      insertRowsBefore: (row: number, count: number) => {
        sheet.values.splice(
          row - 1,
          0,
          ...Array.from({ length: count }, () => Array(maxColumns).fill("")),
        );
      },
      insertRowsAfter: (row: number, count: number) => {
        sheet.values.splice(
          row,
          0,
          ...Array.from({ length: count }, () => Array(maxColumns).fill("")),
        );
      },
    };
    sheets[name] = sheet;
    return sheet;
  };

  const layoutRows: unknown[][] = [["Tab", "Tab Name", "Column", "Header", "Column Index"]];
  transactionFields.forEach((field, index) =>
    layoutRows.push(["transactions", "Transactions", field, field, index + 1]),
  );
  accountsFields.forEach((field, index) =>
    layoutRows.push(["accounts", "Accounts", field, field, index + 1]),
  );
  const transactions = makeSheet(
    "Transactions",
    [Array(transactionColumnCount).fill("header"), existingValues],
    transactionColumnCount,
  );
  makeSheet("Accounts", [Array(7).fill("header"), accountValues], 7);
  makeSheet("Tab Layout", layoutRows, 5);
  const spreadsheet = {
    getSheetByName: (name: string) => sheets[name] ?? null,
    getSpreadsheetTimeZone: () => "Etc/UTC",
  };

  return { transactions, existingMetadata, spreadsheet };
}

function testGlobals(
  spreadsheet: ReturnType<typeof createMappedSheetEnvironment>["spreadsheet"],
  fetch: (
    url: string,
    options: { method?: string; payload?: string },
  ) => { getResponseCode: () => number; getContentText: () => string },
  nextUuid: () => string,
) {
  return {
    Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet, flush: () => {} },
    Utilities: {
      getUuid: nextUuid,
      formatDate: (date: Date) => date.toISOString().slice(0, 10),
    },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: () => "https://private-api.test" }),
    },
    PRIVATE_API_ORIGIN_PROPERTY: "PRIVATE_API_ORIGIN",
    plaidOwnerIdentityToken_: () => "test-token",
    plaidPrivateApiOrigin_: () => "https://private-api.test",
    recordPlaidBalanceHistoryBatch_: () => ({ status: "created", message: "ok", id: "balance-id" }),
    ScriptApp: { getIdentityToken: () => "test-token" },
    UrlFetchApp: { fetch },
  };
}

describe("Plaid transaction row mapping", () => {
  it.each(changes)("creates a $kind Plaid row with blank Metadata", (change) => {
    const context = loadPlaidFunctions({
      Date,
      SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSpreadsheetTimeZone: () => "Etc/UTC" }) },
      Utilities: {
        getUuid: () => "internal-id",
        formatDate: (date: Date) => date.toISOString().slice(0, 10),
      },
      literalValue_: (value: string) => value,
    });
    const result = context.createPlaidTransactionRow_(
      { getSpreadsheetTimeZone: () => "Etc/UTC" },
      { columns: transactionColumns, sheet: { getMaxColumns: () => transactionColumnCount } },
      { accountId: "mapped-account", name: "Checking", institution: "Bank", accountNumber: "1234" },
      change,
    ) as unknown[];
    expect(result[transactionColumns.amount - 1]).toBe(-25);
    expect(result[transactionColumns.transactionId - 1]).toBe("internal-id");
    expect(result[transactionColumns.source - 1]).toBe("Plaid");
    expect(result[transactionColumns.sourceTransactionId - 1]).toBe("plaid-id");
    expect(result[transactionColumns.description - 1]).toBe(change.merchantName);
    expect(result[transactionColumns.fullDescription - 1]).toBe(change.originalDescription);
    expect(result[transactionColumns.metadata - 1]).toBe("");
  });
});

describe("Plaid transaction batch import", () => {
  it("lists only mapped accounts in the single-batch import options", () => {
    const fixture = createMappedSheetEnvironment();
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          if (url.endsWith("/plaid/items"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({ items: [{ itemId: "item-id", institutionName: "Bank" }] }),
            };
          if (url.endsWith("/plaid/transactions/batches"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({
                  batches: [
                    {
                      batchId: "mapped-batch",
                      accountId: "plaid-account-id",
                      syncedAt: "2026-12-01T00:00:00Z",
                    },
                    {
                      batchId: "unmapped-batch",
                      accountId: "unmapped-account-id",
                      syncedAt: "2026-12-02T00:00:00Z",
                    },
                  ],
                }),
            };
          if (url.endsWith("/plaid/items/accounts"))
            throw new Error("Single-batch options should not load unmapped labels");
          return { getResponseCode: () => HttpStatus.Ok, getContentText: () => "{}" };
        },
        () => "uuid",
      ),
    );

    const result = (
      context.getPlaidTransactionImportOptions as () => {
        batches: Array<{ batchId: string; accountLabel: string; mapped: boolean }>;
      }
    )();

    expect(result.batches).toEqual([
      expect.objectContaining({
        batchId: "mapped-batch",
        accountLabel: "Checking — Bank",
        mapped: true,
      }),
    ]);
  });

  it("imports scoped balances before transaction writes and preserves transaction success on balance failure", () => {
    const fixture = createMappedSheetEnvironment();
    const requests: string[] = [];
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          requests.push(url);
          if (url.endsWith("/transactions/staged"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({ accountId: "plaid-account-id", batchId: "batch-id", changes }),
            };
          if (url.endsWith("/balances/batches"))
            return {
              getResponseCode: () => HttpStatus.ServiceUnavailable,
              getContentText: () => "{}",
            };
          return { getResponseCode: () => HttpStatus.Ok, getContentText: () => "{}" };
        },
        () => "uuid",
      ),
    );

    const result = (
      context.importPlaidTransactionBatch as (
        itemId: string,
        batchId: string,
      ) => { status: string; balances: { status: string } }
    )("item-id", "batch-id");

    expect(result.status).toBe("imported");
    expect(result.balances.status).toBe("failed");
    expect(requests.indexOf("https://private-api.test/plaid/balances/batches")).toBeLessThan(
      requests.indexOf("https://private-api.test/plaid/transactions/acknowledge"),
    );
    expect(fixture.transactions.values).toHaveLength(4);
  });

  it("lists mapped accounts with transaction or balance batches, including balance-only accounts", () => {
    const fixture = createMappedSheetEnvironment();
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          if (url.endsWith("/plaid/items"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({ items: [{ itemId: "item-id", institutionName: "Bank" }] }),
            };
          if (url.endsWith("/plaid/transactions/batches"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({
                  batches: [
                    {
                      batchId: "tx-batch",
                      accountId: "plaid-account-id",
                      syncedAt: "2026-12-01T00:00:00Z",
                    },
                  ],
                }),
            };
          if (url.endsWith("/plaid/balances/batches"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({
                  batches: [
                    {
                      batchId: "bal-tx",
                      itemId: "item-id",
                      accountId: "plaid-account-id",
                      syncedAt: "2026-12-01T00:00:00Z",
                      balance: 20,
                      isoCurrencyCode: "USD",
                      unofficialCurrencyCode: null,
                    },
                    {
                      batchId: "bal-only",
                      itemId: "item-id",
                      accountId: "plaid-account-only",
                      syncedAt: "2026-12-01T00:00:00Z",
                      balance: 30,
                      isoCurrencyCode: "USD",
                      unofficialCurrencyCode: null,
                    },
                  ],
                }),
            };
          if (url.endsWith("/plaid/items/accounts"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({
                  accounts: [{ accountId: "plaid-account-only", name: "Savings", mask: "9876" }],
                }),
            };
          return { getResponseCode: () => HttpStatus.NotFound, getContentText: () => "{}" };
        },
        () => "uuid",
      ),
    );

    const result = (
      context.getPlaidTransactionImportAllOptions as () => {
        accounts: Array<{
          accountId: string;
          transactionBatches: Array<{ batchId: string }>;
          pendingBalanceCount: number;
        }>;
      }
    )();

    expect(
      result.accounts.map(({ accountId, transactionBatches, pendingBalanceCount }) => [
        accountId,
        transactionBatches.map(({ batchId }) => batchId),
        pendingBalanceCount,
      ]),
    ).toEqual([
      ["plaid-account-id", ["tx-batch"], 1],
      ["plaid-account-only", [], 1],
    ]);
  });

  it("falls back to account IDs when Plaid labels are unavailable", () => {
    const fixture = createMappedSheetEnvironment();
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          if (url.endsWith("/plaid/items"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({ items: [{ itemId: "item-id", institutionName: "Bank" }] }),
            };
          if (url.endsWith("/plaid/transactions/batches"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () =>
                JSON.stringify({
                  batches: [
                    {
                      batchId: "tx",
                      accountId: "plaid-unmapped",
                      syncedAt: "2026-12-01T00:00:00Z",
                    },
                  ],
                }),
            };
          if (url.endsWith("/plaid/balances/batches"))
            return {
              getResponseCode: () => HttpStatus.Ok,
              getContentText: () => JSON.stringify({ batches: [] }),
            };
          if (url.endsWith("/plaid/items/accounts")) throw new Error("labels unavailable");
          return { getResponseCode: () => HttpStatus.Ok, getContentText: () => "{}" };
        },
        () => "uuid",
      ),
    );

    const result = (
      context.getPlaidTransactionImportAllOptions as () => {
        accounts: Array<{ accountLabel: string; mapped: boolean }>;
      }
    )();

    expect(result.accounts).toEqual([
      expect.objectContaining({ accountLabel: "Unmapped account plaid-unmapped", mapped: false }),
    ]);
  });

  it("inserts additions and modifications with blank Metadata and preserves existing row Metadata", () => {
    const fixture = createMappedSheetEnvironment();
    const stagedBatch = {
      accountId: "plaid-account-id",
      batchId: "batch-id",
      changes,
    };
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => ({
          getResponseCode: () => HttpStatus.Ok,
          getContentText: () =>
            url.endsWith("/staged") ? JSON.stringify(stagedBatch) : JSON.stringify({}),
        }),
        (() => {
          let next = 0;
          return () => `new-internal-${++next}`;
        })(),
      ),
    );

    const result = context.importPlaidTransactionBatch("item-id", "batch-id");

    expect(result.status, result.message).toBe("imported");
    expect(result.transactionCount).toBe(changes.length);
    expect(fixture.transactions.values).toHaveLength(4);
    const importedRows = fixture.transactions.values.slice(1, 3);
    expect(importedRows).toHaveLength(2);
    expect(importedRows.map((row) => row[transactionColumns.transactionId - 1])).toEqual([
      "new-internal-1",
      "new-internal-2",
    ]);
    expect(importedRows.map((row) => row[transactionColumns.sourceTransactionId - 1])).toEqual([
      "plaid-id",
      "plaid-id",
    ]);
    expect(importedRows.map((row) => row[transactionColumns.description - 1])).toEqual([
      "Merchant",
      "Merchant revised",
    ]);
    expect(importedRows.map((row) => row[transactionColumns.amount - 1])).toEqual([-25, -25]);
    expect(importedRows.map((row) => row[transactionColumns.metadata - 1])).toEqual(["", ""]);
    expect(fixture.transactions.values[3][transactionColumns.description - 1]).toBe(
      "Existing transaction",
    );
    expect(fixture.transactions.values[3][transactionColumns.transactionId - 1]).toBe(
      "existing-internal-id",
    );
    expect(fixture.transactions.values[3][transactionColumns.sourceTransactionId - 1]).toBe(
      "plaid-id",
    );
    expect(fixture.transactions.values[3][transactionColumns.metadata - 1]).toBe(
      fixture.existingMetadata,
    );
  });

  it.each([
    ["item/id", "batch-id"],
    ["item-id", "batch/id"],
  ])("rejects slash-containing batch lookup IDs before requesting %s / %s", (itemId, batchId) => {
    const fixture = createMappedSheetEnvironment();
    const requests: string[] = [];
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          requests.push(url);
          return { getResponseCode: () => HttpStatus.Ok, getContentText: () => "{}" };
        },
        () => "new-id",
      ),
    );
    const before = JSON.stringify(fixture.transactions.values);

    const result = context.importPlaidTransactionBatch(itemId, batchId) as { status: string };

    expect(result.status).toBe("failed");
    expect(requests).toEqual([]);
    expect(JSON.stringify(fixture.transactions.values)).toBe(before);
  });

  it("sends whitespace-only item IDs to lookup and leaves the sheet untouched when missing", () => {
    const fixture = createMappedSheetEnvironment();
    const requests: Array<{ url: string; payload?: string }> = [];
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url, options) => {
          requests.push({ url, payload: options.payload });
          return { getResponseCode: () => HttpStatus.NotFound, getContentText: () => "{}" };
        },
        () => "new-id",
      ),
    );
    const before = JSON.stringify(fixture.transactions.values);

    const result = context.importPlaidTransactionBatch(" ", "batch-id") as {
      status: string;
    };

    expect(result.status).toBe("skipped");
    expect(requests).toEqual([
      {
        url: "https://private-api.test/plaid/transactions/staged",
        payload: '{"itemId":" ","batchId":"batch-id"}',
      },
    ]);
    expect(JSON.stringify(fixture.transactions.values)).toBe(before);
  });

  it("matches whitespace-only saved provider IDs exactly before import", () => {
    const fixture = createMappedSheetEnvironment([
      "mapped-account",
      "Checking",
      "Bank",
      "Plaid",
      " ",
      " ",
      "1234",
    ]);
    let stagedAccountId = " ";
    const requests: string[] = [];
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          requests.push(url);
          return {
            getResponseCode: () => HttpStatus.Ok,
            getContentText: () =>
              JSON.stringify({ accountId: stagedAccountId, batchId: "batch-id", changes }),
          };
        },
        () => "new-id",
      ),
    );
    const review = context.getPlaidTransactionBatchReview as (
      itemId: string,
      batchId: string,
    ) => { mapped: boolean };
    const importBatch = context.importPlaidTransactionBatch as (
      itemId: string,
      batchId: string,
    ) => { status: string };

    expect(review(" ", "batch-id").mapped).toBe(true);
    expect(review("other-item", "batch-id").mapped).toBe(false);
    stagedAccountId = "plaid-account-id";
    expect(review(" ", "batch-id").mapped).toBe(false);
    const before = JSON.stringify(fixture.transactions.values);

    expect(importBatch(" ", "batch-id").status).toBe("skipped");
    expect(JSON.stringify(fixture.transactions.values)).toBe(before);
    expect(requests).toEqual([
      "https://private-api.test/plaid/transactions/staged",
      "https://private-api.test/plaid/transactions/staged",
      "https://private-api.test/plaid/transactions/staged",
      "https://private-api.test/plaid/transactions/staged",
    ]);
  });

  it("rejects numeric-string amounts before sheet writes or acknowledgment", () => {
    const fixture = createMappedSheetEnvironment();
    const stagedBatch = {
      accountId: "plaid-account-id",
      batchId: "batch-id",
      changes: [{ ...changes[0], plaidAmount: "25" }],
    };
    const requests: string[] = [];
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          requests.push(url);
          return {
            getResponseCode: () => HttpStatus.Ok,
            getContentText: () => JSON.stringify(stagedBatch),
          };
        },
        () => "new-id",
      ),
    );
    const before = JSON.stringify(fixture.transactions.values);

    const result = context.importPlaidTransactionBatch("item-id", "batch-id") as {
      status: string;
    };

    expect(result.status).toBe("skipped");
    expect(JSON.stringify(fixture.transactions.values)).toBe(before);
    expect(requests).toEqual(["https://private-api.test/plaid/transactions/staged"]);
  });

  it("tells the owner to review Transactions after a write failure", () => {
    const fixture = createMappedSheetEnvironment();
    const stagedBatch = { accountId: "plaid-account-id", batchId: "batch-id", changes };
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => ({
          getResponseCode: () => HttpStatus.Ok,
          getContentText: () =>
            url.endsWith("/staged") ? JSON.stringify(stagedBatch) : JSON.stringify({}),
        }),
        () => "new-id",
      ),
    );
    const getRange = fixture.transactions.getRange.bind(fixture.transactions);
    fixture.transactions.getRange = (...args: Parameters<typeof fixture.transactions.getRange>) => {
      const range = getRange(...args);
      return {
        ...range,
        setValues: () => {
          throw new Error("Sheet write failed.");
        },
      };
    };

    const result = context.importPlaidTransactionBatch("item-id", "batch-id");

    expect(result).toMatchObject({
      status: "failed",
      message: expect.stringContaining(
        "Review Transactions and refresh the waiting list before retrying.",
      ),
    });
  });

  it("reports an acknowledgment request failure after writes with review guidance", () => {
    const fixture = createMappedSheetEnvironment();
    const stagedBatch = { accountId: "plaid-account-id", batchId: "batch-id", changes };
    const context = loadPlaidFunctions(
      testGlobals(
        fixture.spreadsheet,
        (url) => {
          if (url.endsWith("/acknowledge")) throw new Error("Network failure.");
          return {
            getResponseCode: () => HttpStatus.Ok,
            getContentText: () =>
              url.endsWith("/staged") ? JSON.stringify(stagedBatch) : JSON.stringify({}),
          };
        },
        () => "new-id",
      ),
    );

    const result = context.importPlaidTransactionBatch("item-id", "batch-id");

    expect(result).toMatchObject({
      status: "failed",
      message: expect.stringContaining(
        "Transactions were written, but the batch acknowledgment failed.",
      ),
    });
    expect(result.message).toContain("Review Transactions and refresh the waiting list");
  });
});
