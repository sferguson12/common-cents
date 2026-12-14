import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";

describe("Plaid transaction row mapping", () => {
  it("creates a separate Plaid ledger row with the full revised amount and change metadata", () => {
    const context = createContext({
      Date,
      SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSpreadsheetTimeZone: () => "Etc/UTC" }) },
      Utilities: {
        getUuid: () => "internal-id",
        formatDate: (date: Date) => date.toISOString().slice(0, 10),
      },
      literalValue_: (value: string) => value,
    });
    for (const file of ["CsvImport.ts", "PlaidTransactions.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      runInContext(transformSync(source, { loader: "ts" }).code, context);
    }
    const columns = Object.fromEntries(
      [
        "date",
        "description",
        "note",
        "category",
        "amount",
        "tags",
        "hours",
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
      ].map((field, index) => [field, index + 1]),
    );
    const tab = { columns, sheet: { getMaxColumns: () => 22 } };
    const result = context.createPlaidTransactionRow_(
      { getSpreadsheetTimeZone: () => "Etc/UTC" },
      tab,
      { accountId: "mapped-account", name: "Checking", institution: "Bank", accountNumber: "1234" },
      {
        kind: "modified",
        changeId: "change-1",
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
    ) as unknown[];
    expect(result[columns.amount - 1]).toBe(-25);
    expect(result[columns.transactionId - 1]).toBe("internal-id");
    expect(result[columns.sourceTransactionId - 1]).toBe("plaid-id");
    expect(result[columns.description - 1]).toBe("Merchant");
    expect(result[columns.metadata - 1]).toBe(
      JSON.stringify({ plaidChangeKind: "modified", plaidChangeId: "change-1" }),
    );
  });
});
