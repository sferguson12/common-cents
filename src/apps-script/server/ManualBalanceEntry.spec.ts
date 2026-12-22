import { describe, expect, it, vi } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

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
type ManagedTypeRow = { type: string; managed: boolean };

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
  const accountsTab = {};
  const accountTypesTab = {};
  const managedTypes = [
    { type: "Checking", managed: true },
    { type: "Savings", managed: true },
    { type: "Unmanaged Asset", managed: false },
    { type: "Paycheck", managed: false },
  ];
  const readTabColumns = vi.fn(
    (_tab: object, _columns: string[]): Array<AccountRow | ManagedTypeRow> => rows,
  );
  readTabColumns.mockImplementation((tab: object) =>
    tab === accountTypesTab ? managedTypes : rows,
  );
  const resolveTabLayout = vi.fn(() => ({
    accounts: accountsTab,
    "account-types": accountTypesTab,
  }));
  const recordBalanceHistory = vi.fn(
    (_input: Record<string, string | number>, _submittedAt: Date): BalanceResult => ({
      status: "created",
      message: "Balance recorded.",
      id: "balance-id",
    }),
  );
  const isFiniteNumber = vi.fn(
    (value: unknown) => typeof value === "number" && Number.isFinite(value),
  );
  const formatDate = vi.fn((_date: Date, timezone: string, pattern: string) => {
    expect(timezone).toBe("America/New_York");
    expect(pattern).toBe("yyyy-MM-dd");
    return "2026-12-15";
  });
  const spreadsheet = { getSpreadsheetTimeZone: () => "America/New_York" };
  const htmlOutput = {
    setWidth: vi.fn().mockReturnThis(),
    setHeight: vi.fn().mockReturnThis(),
  };
  const template = { today: "", evaluate: vi.fn(() => htmlOutput) };
  const createTemplateFromFile = vi.fn(() => template);
  const showModalDialog = vi.fn();
  const showDialogOrInitializationRequired = vi.fn();
  const hasSpreadsheetInitializationRecord = vi.fn(() => true);
  const context = loadAppsScriptGlobals(
    {
      Date,
      SpreadsheetApp: {
        getActiveSpreadsheet: () => spreadsheet,
        getUi: () => ({ showModalDialog }),
      },
      HtmlService: { createTemplateFromFile },
      Utilities: { formatDate },
      readTabColumns_: readTabColumns,
      resolveTabLayout_: resolveTabLayout,
      recordBalanceHistory_: recordBalanceHistory,
      isFiniteNumber_: isFiniteNumber,
      showDialogOrInitializationRequired_: showDialogOrInitializationRequired,
      hasSpreadsheetInitializationRecord_: hasSpreadsheetInitializationRecord,
    },
    ["ManagedAccountTypes.ts", "ManualBalanceEntry.ts"],
  );
  return {
    context,
    readTabColumns,
    resolveTabLayout,
    recordBalanceHistory,
    isFiniteNumber,
    formatDate,
    template,
    htmlOutput,
    createTemplateFromFile,
    showModalDialog,
    showDialogOrInitializationRequired,
    hasSpreadsheetInitializationRecord,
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
  it("omits Payor accounts from balance entry options", () => {
    const payor: AccountRow = {
      accountId: "payor-id",
      name: "Employer Paycheck",
      accountNumber: "",
      institution: "Employer",
      type: "Paycheck",
      class: "Payor",
      closedDate: "",
      source: "Manual",
      visibility: "Show",
    };
    const { context } = makeEnvironment([...accountRows, payor]);
    const getOptions = context.getManualBalanceEntryOptions as () => AccountOptions;
    const options = getOptions();
    expect(options.accounts.some(({ accountId }) => accountId === "payor-id")).toBe(false);
  });

  it("uses the Managed flag rather than Class for balance-entry eligibility", () => {
    const unmanagedAsset: AccountRow = {
      accountId: "unmanaged-id",
      name: "Unmanaged Asset",
      accountNumber: "",
      institution: "Bank",
      type: "Unmanaged Asset",
      class: "Asset",
      closedDate: "",
      source: "Manual",
      visibility: "Show",
    };
    const { context } = makeEnvironment([...accountRows, unmanagedAsset]);
    const options = context.getManualBalanceEntryOptions as () => AccountOptions;
    expect(options().accounts.some(({ accountId }) => accountId === "unmanaged-id")).toBe(false);
  });

  it("sets the workbook-local date and maximum before showing the dialog", () => {
    const {
      context,
      template,
      htmlOutput,
      createTemplateFromFile,
      showModalDialog,
      showDialogOrInitializationRequired,
    } = makeEnvironment(accountRows);
    const showDialog = context.showManualBalanceDialog as () => void;

    showDialog();

    expect(createTemplateFromFile).toHaveBeenCalledWith("ManualBalanceUpdateDialog");
    expect(template.today).toBe("2026-12-15");
    expect(htmlOutput.setWidth).toHaveBeenCalledWith(420);
    expect(htmlOutput.setHeight).toHaveBeenCalledWith(620);
    expect(showModalDialog).toHaveBeenCalledWith(htmlOutput, "Update Balance");
    expect(showDialogOrInitializationRequired).not.toHaveBeenCalled();
  });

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
    expect(readTabColumns).toHaveBeenCalledTimes(2);
    expect(formatDate).toHaveBeenCalledOnce();
  });

  it("passes the selected account, entered date, and signed balance to the history writer", () => {
    const { context, recordBalanceHistory, formatDate, isFiniteNumber } =
      makeEnvironment(accountRows);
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
    expect(isFiniteNumber).toHaveBeenCalledWith(-42.5);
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
