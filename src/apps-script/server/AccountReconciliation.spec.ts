import { describe, expect, it, vi } from "vitest";
import { createAppsScriptContext } from "./shared/testing/testHarness";

function load(rows: {
  accounts: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  history: Record<string, unknown>[];
}) {
  const accountsTab = { id: "accounts", columns: {}, sheet: {} };
  const accountTypesTab = { id: "account-types", columns: {}, sheet: {} };
  const transactionDateWrite = vi.fn();
  const transactionsTab = {
    id: "transactions",
    columns: { statementDate: 9 },
    sheet: {
      getRange: vi.fn(() => ({ getA1Notation: () => "T2" })),
      getRangeList: vi.fn(() => ({ setValue: transactionDateWrite })),
    },
  };
  const historyTab = {
    id: "reconciliation-history",
    columns: {
      statementDate: 1,
      account: 2,
      accountNumber: 3,
      accountId: 4,
      institution: 5,
      class: 6,
      openingBalanceDate: 7,
      openingBalance: 8,
      closingBalance: 9,
      dateAdded: 10,
    },
    sheet: {
      getLastRow: () => rows.history.length + 1,
      getMaxRows: () => 1000,
      getRange: vi.fn(() => ({
        getValues: () => rows.history.map((item) => [item.statementDate]),
        setValue: vi.fn(),
        copyFormatToRange: vi.fn(),
      })),
      insertRowsBefore: vi.fn(),
      insertRowsAfter: vi.fn(),
    },
  };
  const readTabColumns = vi.fn((tab: { id: string }) =>
    tab.id === "account-types"
      ? [
          { type: "Checking", managed: true },
          { type: "Unmanaged Asset", managed: false },
          { type: "Paycheck", managed: false },
        ]
      : rows[
          tab.id === "reconciliation-history" ? "history" : (tab.id as "accounts" | "transactions")
        ],
  );
  const spreadsheet = { getSpreadsheetTimeZone: () => "America/New_York" };
  const context = createAppsScriptContext(
    {
      Date,
      SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
      Utilities: { formatDate: () => "2026-12-17" },
      resolveTabLayout_: vi.fn(() => ({
        accounts: accountsTab,
        "account-types": accountTypesTab,
        transactions: transactionsTab,
        "reconciliation-history": historyTab,
      })),
      readTabColumns_: readTabColumns,
      literalValue_: (value: string) => value,
    },
    ["ManagedAccountTypes.ts", "AccountReconciliation.ts"],
  );
  return { context, readTabColumns, transactionsTab, historyTab, transactionDateWrite };
}

const account = {
  accountId: "a1",
  name: "Checking",
  accountNumber: "0001",
  institution: "Bank",
  class: "Asset",
  type: "Checking",
  visibility: "Show",
  openingBalanceDate: 46000,
  openingBalance: 100,
};

describe("AccountReconciliation", () => {
  it("excludes Payor accounts from options and rejects direct preparation", () => {
    const payor = { ...account, accountId: "p1", type: "Paycheck", class: "Payor" };
    const { context } = load({ accounts: [account, payor], transactions: [], history: [] });
    const options = (
      context as { getReconciliationOptions: () => { accounts: Array<{ accountId: string }> } }
    ).getReconciliationOptions();
    expect(options.accounts.map(({ accountId }) => accountId)).toEqual(["a1"]);
    expect(() =>
      (context as { prepareReconciliation: (statement: object) => unknown }).prepareReconciliation({
        accountId: "p1",
        statementDate: "2026-12-10",
        closingBalance: "100",
      }),
    ).toThrow("Only managed accounts can be reconciled.");
  });

  it("rejects confirmation for a Payor account before writing history or transactions", () => {
    const payor = { ...account, type: "Paycheck", class: "Payor" };
    const { context, transactionsTab, transactionDateWrite, historyTab } = load({
      accounts: [payor],
      transactions: [],
      history: [],
    });
    const result = (
      context as { confirmReconciliation: (data: object) => { status: string } }
    ).confirmReconciliation({
      statement: {
        accountId: "a1",
        statementDate: "2026-12-10",
        closingBalance: "100",
      },
      includedTransactionIds: [],
    });
    expect(result.status).toBe("failed");
    expect(transactionDateWrite).not.toHaveBeenCalled();
    expect(historyTab.sheet.insertRowsBefore).not.toHaveBeenCalled();
    expect(historyTab.sheet.insertRowsAfter).not.toHaveBeenCalled();
    expect(transactionsTab.sheet.getRangeList).not.toHaveBeenCalled();
  });
  it("uses Managed rather than Class to determine reconciliation eligibility", () => {
    const unmanaged = { ...account, accountId: "a2", type: "Unmanaged Asset" };
    const { context } = load({ accounts: [account, unmanaged], transactions: [], history: [] });
    const options = (
      context as { getReconciliationOptions: () => { accounts: Array<{ accountId: string }> } }
    ).getReconciliationOptions();
    expect(options.accounts.map(({ accountId }) => accountId)).toEqual(["a1"]);
  });
  it("prepares only unreconciled account transactions after the opening date through statement close", () => {
    const rows = {
      accounts: [account],
      transactions: [
        {
          accountId: "a1",
          transactionId: "t1",
          date: 46001,
          amount: 2.5,
          statementDate: "",
          description: "Coffee",
          source: "CSV",
          checkNumber: "",
        },
        {
          accountId: "a1",
          transactionId: "old",
          date: 46000,
          amount: 99,
          statementDate: "",
          description: "Old",
          source: "CSV",
          checkNumber: "",
        },
        {
          accountId: "a1",
          transactionId: "future",
          date: 47000,
          amount: 99,
          statementDate: "",
          description: "Future",
          source: "CSV",
          checkNumber: "",
        },
        {
          accountId: "a1",
          transactionId: "done",
          date: 46001,
          amount: 99,
          statementDate: 46002,
          description: "Done",
          source: "CSV",
          checkNumber: "",
        },
      ],
      history: [],
    };
    const { context } = load(rows);
    const result = (
      context as { prepareReconciliation: (statement: object) => Record<string, unknown> }
    ).prepareReconciliation({
      accountId: "a1",
      statementDate: "2025-12-10",
      closingBalance: "102.50",
    });
    expect(result.openingBalanceCents).toBe(10000);
    expect(result.transactions).toEqual([
      {
        transactionId: "t1",
        date: "2025-12-10",
        description: "Coffee",
        source: "CSV",
        checkNumber: "",
        amountCents: 250,
      },
    ]);
  });

  it("sorts eligible transactions by date while preserving ledger order on the same date", () => {
    const rows = {
      accounts: [account],
      transactions: [
        {
          accountId: "a1",
          transactionId: "later",
          date: 46003,
          amount: 1,
          statementDate: "",
          description: "Later",
          source: "CSV",
          checkNumber: "",
        },
        {
          accountId: "a1",
          transactionId: "same-first",
          date: 46002,
          amount: 1,
          statementDate: "",
          description: "First",
          source: "CSV",
          checkNumber: "",
        },
        {
          accountId: "a1",
          transactionId: "same-second",
          date: 46002,
          amount: 1,
          statementDate: "",
          description: "Second",
          source: "CSV",
          checkNumber: "",
        },
      ],
      history: [],
    };
    const { context } = load(rows);
    const result = (
      context as {
        prepareReconciliation: (statement: object) => {
          transactions: Array<{ transactionId: string }>;
        };
      }
    ).prepareReconciliation({
      accountId: "a1",
      statementDate: "2025-12-12",
      closingBalance: "103.00",
    });
    expect(result.transactions.map((transaction) => transaction.transactionId)).toEqual([
      "same-first",
      "same-second",
      "later",
    ]);
  });

  it("rejects an invalid date before reading or writing account data", () => {
    const { context } = load({ accounts: [account], transactions: [], history: [] });
    expect(() =>
      (context as { prepareReconciliation: (statement: object) => unknown }).prepareReconciliation({
        accountId: "a1",
        statementDate: "2026-02-30",
        closingBalance: "100.00",
      }),
    ).toThrow();
  });

  it("records a statement with no activity when the unchanged balance matches", () => {
    const { context, historyTab } = load({ accounts: [account], transactions: [], history: [] });
    const result = (
      context as { confirmReconciliation: (data: object) => Record<string, unknown> }
    ).confirmReconciliation({
      statement: { accountId: "a1", statementDate: "2025-12-10", closingBalance: "100.00" },
      includedTransactionIds: [],
    });
    expect(result).toEqual({
      status: "reconciled",
      statementDate: "2025-12-10",
      transactionCount: 0,
    });
    expect(historyTab.sheet.insertRowsBefore).toHaveBeenCalledWith(2, 1);
  });

  it("marks only the selected transaction after independently recomputing its balance", () => {
    const transaction = {
      accountId: "a1",
      transactionId: "t1",
      date: 46001,
      amount: 2.5,
      statementDate: "",
      description: "Coffee",
      source: "CSV",
      checkNumber: "",
    };
    const { context, transactionDateWrite } = load({
      accounts: [account],
      transactions: [transaction],
      history: [],
    });
    const result = (
      context as { confirmReconciliation: (data: object) => Record<string, unknown> }
    ).confirmReconciliation({
      statement: { accountId: "a1", statementDate: "2025-12-10", closingBalance: "102.50" },
      includedTransactionIds: ["t1"],
    });
    expect(result).toEqual({
      status: "reconciled",
      statementDate: "2025-12-10",
      transactionCount: 1,
    });
    expect(transactionDateWrite).toHaveBeenCalledWith(46001);
  });
});
