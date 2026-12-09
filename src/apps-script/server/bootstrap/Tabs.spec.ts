import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const applyInitialTabOrder = serverGlobals.applyInitialTabOrder_ as (
  definition: { tabOrder: string[] },
  plan: { fresh: boolean; sheets: Record<string, { activate: () => void }> },
  spreadsheet: {
    moveActiveSheet: (index: number) => void;
    setActiveSheet: (sheet: object) => void;
  },
) => void;
const installTabVisibility = serverGlobals.installTabVisibility_ as (
  definition: { tabs: Array<{ id: string; hidden?: boolean }> },
  plan: { sheets: Record<string, { hideSheet: () => void }> },
) => void;
const ensureTab = serverGlobals.ensureTab_ as (
  tab: {
    id: string;
    name: string;
    initialDataRows: number;
    columns: Array<{ id: string; header: string }>;
  },
  plan: {
    sheets: Record<string, ReturnType<typeof makeSheet> | null>;
    createdTabs: string[];
    fresh: boolean;
  },
  spreadsheet: { insertSheet: (name: string) => ReturnType<typeof makeSheet> },
) => ReturnType<typeof makeSheet>;

function makeSheet(initialRows: number, columns: number) {
  let rows = initialRows;
  const headerRange = { setValues: vi.fn(), setValue: vi.fn() };
  return {
    getMaxRows: () => rows,
    getMaxColumns: () => columns,
    getLastColumn: () => columns,
    insertRowsAfter: vi.fn((_after: number, count: number) => {
      rows += count;
    }),
    deleteRows: vi.fn((_start: number, count: number) => {
      rows -= count;
    }),
    insertColumnsAfter: vi.fn(),
    deleteColumns: vi.fn(),
    getRange: () => headerRange,
  };
}

describe("bootstrap Tabs operation", () => {
  it("uses the configured initial row count when creating a tab", () => {
    const sheet = makeSheet(1000, 1);
    const plan = { sheets: { accounts: null }, createdTabs: [], fresh: false };
    const spreadsheet = { insertSheet: vi.fn(() => sheet) };

    ensureTab(
      {
        id: "accounts",
        name: "Accounts",
        initialDataRows: 50,
        columns: [{ id: "name", header: "Name" }],
      },
      plan,
      spreadsheet,
    );

    expect(sheet.deleteRows).toHaveBeenCalledWith(52, 949);
    expect(sheet.getMaxRows()).toBe(51);
  });

  it("does not resize an existing tab to its configured initial row count", () => {
    const sheet = makeSheet(20, 1);
    const plan = { sheets: { accounts: sheet }, createdTabs: [], fresh: false };

    ensureTab(
      {
        id: "accounts",
        name: "Accounts",
        initialDataRows: 50,
        columns: [{ id: "name", header: "Name" }],
      },
      plan,
      { insertSheet: vi.fn() },
    );

    expect(sheet.getMaxRows()).toBe(20);
    expect(sheet.insertRowsAfter).not.toHaveBeenCalled();
    expect(sheet.deleteRows).not.toHaveBeenCalled();
  });

  it("applies configured tab order only to a fresh workbook", () => {
    const first = { activate: vi.fn() };
    const second = { activate: vi.fn() };
    const spreadsheet = { moveActiveSheet: vi.fn(), setActiveSheet: vi.fn() };

    applyInitialTabOrder(
      { tabOrder: ["transactions", "categories"] },
      { fresh: true, sheets: { transactions: first, categories: second } },
      spreadsheet,
    );

    expect(first.activate).toHaveBeenCalledOnce();
    expect(second.activate).toHaveBeenCalledOnce();
    expect(spreadsheet.moveActiveSheet.mock.calls).toEqual([[1], [2]]);
    expect(spreadsheet.setActiveSheet).toHaveBeenCalledWith(first);
  });

  it("hides tabs configured as hidden", () => {
    const tabLayout = { hideSheet: vi.fn() };
    const transactions = { hideSheet: vi.fn() };

    installTabVisibility(
      { tabs: [{ id: "tab-layout", hidden: true }, { id: "transactions" }] },
      { sheets: { "tab-layout": tabLayout, transactions } },
    );

    expect(tabLayout.hideSheet).toHaveBeenCalledOnce();
    expect(transactions.hideSheet).not.toHaveBeenCalled();
  });
});
