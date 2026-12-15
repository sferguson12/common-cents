import { existsSync, readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it, vi } from "vitest";

type AccountRow = {
  accountId: string;
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  class: string;
  closedDate: string | number | Date;
  source: string;
  visibility: string;
};

type AccountOptions = {
  today: string;
  accounts: Array<{
    accountId: string;
    label: string;
    name: string;
    accountNumber: string;
    institution: string;
    class: string;
    type: string;
  }>;
};

type BalanceResult = { status: "created" | "failed" | "uncertain"; message: string; id?: string };

function makeEnvironment(rows: AccountRow[]) {
  const readTabColumns = vi.fn((_tab: object, _columns: string[]) => rows);
  const resolveTabLayout = vi.fn(() => ({ accounts: {} }));
  const recordBalanceHistory = vi.fn(
    (_input: Record<string, string | number>, _submittedAt: Date): BalanceResult => ({
      status: "created",
      message: "Balance recorded.",
      id: "balance-id",
    }),
  );
  const formatDate = vi.fn((_date: Date, timezone: string, pattern: string) => {
    expect(timezone).toBe("America/New_York");
    expect(pattern).toBe("yyyy-MM-dd");
    return "2026-12-15";
  });
  const spreadsheet = { getSpreadsheetTimeZone: () => "America/New_York" };
  const context = createContext({
    Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
    Utilities: { formatDate },
    readTabColumns_: readTabColumns,
    resolveTabLayout_: resolveTabLayout,
    recordBalanceHistory_: recordBalanceHistory,
  });
  const sourceFile = new URL("./ManualBalanceEntry.ts", import.meta.url);
  const source = existsSync(sourceFile) ? readFileSync(sourceFile, "utf8") : "";
  runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context, {
    filename: "ManualBalanceEntry.ts",
  });
  return {
    context,
    readTabColumns,
    resolveTabLayout,
    recordBalanceHistory,
    formatDate,
  };
}

const accountRows: AccountRow[] = [
  {
    accountId: "hidden-id",
    name: "Hidden",
    accountNumber: "0001",
    institution: "Bank",
    type: "Checking",
    class: "Asset",
    closedDate: "",
    source: "Manual",
    visibility: "Hide",
  },
  {
    accountId: "plaid-id",
    name: "Plaid Account",
    accountNumber: "0002",
    institution: "Bank",
    type: "Checking",
    class: "Asset",
    closedDate: "",
    source: "Plaid",
    visibility: "Show",
  },
  {
    accountId: "institution-only-id",
    name: "Institution Only",
    accountNumber: "",
    institution: "Local Bank",
    type: "Savings",
    class: "Asset",
    closedDate: "",
    source: "Manual",
    visibility: "Show",
  },
  {
    accountId: "number-only-id",
    name: "Number Only",
    accountNumber: "0099",
    institution: "",
    type: "Savings",
    class: "Asset",
    closedDate: "",
    source: "CSV",
    visibility: "Show",
  },
  {
    accountId: "csv-id",
    name: "Savings",
    accountNumber: "0042",
    institution: "Community Credit Union",
    type: "Savings",
    class: "Asset",
    closedDate: "",
    source: "CSV",
    visibility: "Show",
  },
  {
    accountId: "closed-id",
    name: "Closed Checking",
    accountNumber: "",
    institution: "",
    type: "Checking",
    class: "Asset",
    closedDate: 46000,
    source: "Manual",
    visibility: "Show",
  },
];

describe("ManualBalanceEntry", () => {
  it("loads visible Manual and CSV accounts ordered by name with their display fields", () => {
    const { context, readTabColumns, resolveTabLayout, formatDate } = makeEnvironment(accountRows);
    const getOptions = context.getManualBalanceEntryOptions as () => AccountOptions;

    const result = getOptions();

    expect(result.today).toBe("2026-12-15");
    expect(result.accounts.map(({ accountId }) => accountId)).toEqual([
      "closed-id",
      "institution-only-id",
      "number-only-id",
      "csv-id",
    ]);
    expect(result.accounts[0]).toMatchObject({
      label: "Closed Checking",
      name: "Closed Checking",
      accountNumber: "",
      institution: "",
      class: "Asset",
      type: "Checking",
    });
    expect(result.accounts[1]).toMatchObject({
      accountId: "institution-only-id",
      label: "Institution Only - Local Bank",
    });
    expect(result.accounts[2]).toMatchObject({
      accountId: "number-only-id",
      label: "Number Only (0099)",
    });
    expect(result.accounts[3]).toMatchObject({
      label: "Savings (0042) - Community Credit Union",
      name: "Savings",
      accountNumber: "0042",
      institution: "Community Credit Union",
      class: "Asset",
      type: "Savings",
    });
    expect(resolveTabLayout).toHaveBeenCalledOnce();
    expect(readTabColumns).toHaveBeenCalledOnce();
    expect(formatDate).toHaveBeenCalledOnce();
  });

  it("passes the selected account, entered date, and signed balance to the history writer", () => {
    const { context, recordBalanceHistory, formatDate } = makeEnvironment(accountRows);
    const createEntry = context.createManualBalanceEntry as (data: {
      accountId: string;
      date: string;
      balance: string;
    }) => BalanceResult;

    const result = createEntry({ accountId: "csv-id", date: "2026-12-10", balance: "-42.50" });

    expect(result).toEqual({
      status: "created",
      message: "Balance recorded.",
      id: "balance-id",
      today: "2026-12-15",
    });
    expect(recordBalanceHistory).toHaveBeenCalledWith(
      {
        kind: "manual",
        accountId: "csv-id",
        date: "2026-12-10",
        balance: -42.5,
      },
      expect.any(Date),
    );
    const submittedAt = recordBalanceHistory.mock.calls[0][1];
    expect(formatDate).toHaveBeenCalledWith(submittedAt, "America/New_York", "yyyy-MM-dd");
    expect(formatDate).toHaveBeenCalledTimes(2);
  });

  it.each([
    { accountId: "csv-id", date: "2026-02-30", balance: "10", message: "valid calendar date" },
    { accountId: "csv-id", date: "2026-12-16", balance: "10", message: "future" },
    { accountId: "csv-id", date: "2026-12-10", balance: "12abc", message: "balance" },
    { accountId: "csv-id", date: "2026-12-10", balance: "", message: "balance" },
    { accountId: "", date: "2026-12-10", balance: "10", message: "account" },
  ])("rejects invalid $message before calling the history writer", (input) => {
    const { context, recordBalanceHistory } = makeEnvironment(accountRows);
    const createEntry = context.createManualBalanceEntry as (data: typeof input) => BalanceResult;

    expect(createEntry(input)).toMatchObject({ status: "failed" });
    expect(recordBalanceHistory).not.toHaveBeenCalled();
  });

  it("returns an uncertain result from the history writer unchanged", () => {
    const { context, recordBalanceHistory } = makeEnvironment(accountRows);
    recordBalanceHistory.mockReturnValue({
      status: "uncertain",
      message: "Check Balance History.",
    });
    const createEntry = context.createManualBalanceEntry as (data: {
      accountId: string;
      date: string;
      balance: string;
    }) => BalanceResult;

    expect(createEntry({ accountId: "csv-id", date: "2026-12-15", balance: "0" })).toEqual({
      status: "uncertain",
      message: "Check Balance History.",
    });
  });
});
