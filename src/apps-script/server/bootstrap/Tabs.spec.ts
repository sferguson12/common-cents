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
    tabColorGroup?: "report" | "activity" | "reference" | "configuration" | "internal";
    columns: Array<{ id: string; header: string }>;
  },
  plan: {
    sheets: Record<string, ReturnType<typeof makeSheet> | null>;
    createdTabs: string[];
    fresh: boolean;
  },
  spreadsheet: {
    getSheetByName: (name: string) => ReturnType<typeof makeSheet> | null;
    insertSheet: (name: string) => ReturnType<typeof makeSheet>;
  },
  tabColors: Record<"report" | "activity" | "reference" | "configuration" | "internal", string>,
) => ReturnType<typeof makeSheet>;
const ensureReportSheets = serverGlobals.ensureReportSheets_ as (
  report: {
    id: string;
    name: string;
    rows: number;
    columns: Array<{ id: string; header?: string; widthPixels: number }>;
    tabColorGroup?: "report" | "activity" | "reference" | "configuration" | "internal";
    internalSheets: Array<{
      id: string;
      name: string;
      rows: number;
      columns: Array<{ id: string; header?: string; widthPixels: number }>;
      tabColorGroup?: "report" | "activity" | "reference" | "configuration" | "internal";
    }>;
  },
  plan: {
    sheets: Record<string, ReturnType<typeof makeSheet> | null>;
    createdTabs: string[];
  },
  spreadsheet: {
    getSheetByName: (name: string) => ReturnType<typeof makeSheet> | null;
    insertSheet: (name: string) => ReturnType<typeof makeSheet>;
  },
  tabColors: Record<"report" | "activity" | "reference" | "configuration" | "internal", string>,
) => void;
const tabColors = {
  report: "#166534",
  activity: "#2563EB",
  reference: "#B45309",
  configuration: "#64748B",
  internal: "#9CA3AF",
};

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
    getRange: vi.fn(() => headerRange),
    hideSheet: vi.fn(),
    setTabColor: vi.fn(),
  };
}

describe("bootstrap Tabs operation", () => {
  it("creates report and hidden calculation sheet without table columns or mappings", () => {
    const report = makeSheet(1, 26);
    const calculation = makeSheet(1, 26);
    const plan = { sheets: { balances: null, "calc-balances": null }, createdTabs: [] };
    const spreadsheet = {
      getSheetByName: vi.fn(() => null),
      insertSheet: vi.fn((name: string) => (name === "Balances" ? report : calculation)),
    };

    ensureReportSheets(
      {
        id: "balances",
        name: "Balances",
        rows: 100,
        columns: Array.from({ length: 9 }, (_, index) => ({
          id: `col-${index}`,
          widthPixels: 100,
        })),
        tabColorGroup: "report",
        internalSheets: [
          {
            id: "calc-balances",
            name: "Calc:Balances",
            rows: 51,
            columns: Array.from({ length: 11 }, (_, index) => ({
              id: `calc-${index}`,
              widthPixels: 100,
            })),
            tabColorGroup: "internal",
          },
        ],
      },
      plan,
      spreadsheet,
      tabColors,
    );

    expect(spreadsheet.insertSheet.mock.calls).toEqual([["Balances"], ["Calc:Balances"]]);
    expect(plan.createdTabs).toEqual(["balances", "calc-balances"]);
    expect(plan.sheets.balances).toBe(report);
    expect(plan.sheets["calc-balances"]).toBe(calculation);
    expect(report.deleteColumns).toHaveBeenCalledWith(10, 17);
    expect(calculation.deleteColumns).toHaveBeenCalledWith(12, 15);
    expect(calculation.hideSheet).toHaveBeenCalledOnce();
    expect(report.setTabColor).toHaveBeenCalledWith("#166534");
    expect(calculation.setTabColor).toHaveBeenCalledWith("#9CA3AF");
  });

  it("leaves an existing report sheet unchanged", () => {
    const report = makeSheet(110, 12);
    const plan = { sheets: { balances: report }, createdTabs: [] };

    ensureReportSheets(
      {
        id: "balances",
        name: "Balances",
        rows: 110,
        columns: Array.from({ length: 9 }, (_, index) => ({
          id: `col-${index}`,
          widthPixels: 100,
        })),
        internalSheets: [],
      },
      plan,
      { getSheetByName: vi.fn(() => null), insertSheet: vi.fn() },
      tabColors,
    );

    expect(report.deleteColumns).not.toHaveBeenCalled();
    expect(report.insertColumnsAfter).not.toHaveBeenCalled();
    expect(report.getRange).not.toHaveBeenCalled();
  });

  it("reuses named report sheets when bootstrap state has been cleared", () => {
    const report = makeSheet(110, 12);
    const calculation = makeSheet(1000, 15);
    const plan = { sheets: { balances: null, "calc-balances": null }, createdTabs: [] };
    const spreadsheet = {
      getSheetByName: vi.fn((name: string) =>
        name === "Balances" ? report : name === "Calc:Balances" ? calculation : null,
      ),
      insertSheet: vi.fn(),
    };

    ensureReportSheets(
      {
        id: "balances",
        name: "Balances",
        rows: 110,
        columns: Array.from({ length: 9 }, (_, index) => ({
          id: `col-${index}`,
          widthPixels: 100,
        })),
        internalSheets: [
          {
            id: "calc-balances",
            name: "Calc:Balances",
            rows: 51,
            columns: Array.from({ length: 11 }, (_, index) => ({
              id: `calc-${index}`,
              widthPixels: 100,
            })),
          },
        ],
      },
      plan,
      spreadsheet,
      tabColors,
    );

    expect(spreadsheet.getSheetByName.mock.calls).toEqual([["Balances"], ["Calc:Balances"]]);
    expect(spreadsheet.insertSheet).not.toHaveBeenCalled();
    expect(plan.createdTabs).toEqual([]);
    expect(plan.sheets).toEqual({ balances: report, "calc-balances": calculation });
    expect(report.deleteColumns).not.toHaveBeenCalled();
    expect(report.getRange).not.toHaveBeenCalled();
    expect(calculation.deleteColumns).not.toHaveBeenCalled();
    expect(calculation.getRange).not.toHaveBeenCalled();
    expect(calculation.hideSheet).not.toHaveBeenCalled();
  });

  it("uses the configured initial row count when creating a tab", () => {
    const sheet = makeSheet(1000, 1);
    const plan = { sheets: { accounts: null }, createdTabs: [], fresh: false };
    const spreadsheet = { getSheetByName: vi.fn(() => null), insertSheet: vi.fn(() => sheet) };

    ensureTab(
      {
        id: "accounts",
        name: "Accounts",
        initialDataRows: 50,
        tabColorGroup: "reference",
        columns: [{ id: "name", header: "Name" }],
      },
      plan,
      spreadsheet,
      tabColors,
    );

    expect(sheet.deleteRows).toHaveBeenCalledWith(52, 949);
    expect(sheet.getMaxRows()).toBe(51);
    expect(sheet.setTabColor).toHaveBeenCalledWith("#B45309");
  });

  it("reuses a named table sheet when bootstrap state has been cleared", () => {
    const sheet = makeSheet(51, 1);
    const plan = { sheets: { accounts: null }, createdTabs: [], fresh: true };
    const spreadsheet = {
      getSheetByName: vi.fn((name: string) => (name === "Accounts" ? sheet : null)),
      insertSheet: vi.fn(),
    };

    const result = ensureTab(
      {
        id: "accounts",
        name: "Accounts",
        initialDataRows: 50,
        columns: [{ id: "name", header: "Name" }],
      },
      plan,
      spreadsheet,
      tabColors,
    );

    expect(result).toBe(sheet);
    expect(spreadsheet.getSheetByName).toHaveBeenCalledWith("Accounts");
    expect(spreadsheet.insertSheet).not.toHaveBeenCalled();
    expect(plan.createdTabs).toEqual([]);
    expect(sheet.getRange).not.toHaveBeenCalled();
    expect(sheet.insertRowsAfter).not.toHaveBeenCalled();
    expect(sheet.insertColumnsAfter).not.toHaveBeenCalled();
  });

  it("does not rewrite headers when it finds Tab Layout by name", () => {
    const sheet = makeSheet(501, 8);
    const plan = { sheets: { "tab-layout": null }, createdTabs: [], fresh: true };
    const spreadsheet = {
      getSheetByName: vi.fn((name: string) => (name === "Tab Layout" ? sheet : null)),
      insertSheet: vi.fn(),
    };

    const result = ensureTab(
      {
        id: "tab-layout",
        name: "Tab Layout",
        initialDataRows: 500,
        columns: Array.from({ length: 8 }, (_, index) => ({
          id: `column-${index}`,
          header: `Header ${index}`,
        })),
      },
      plan,
      spreadsheet,
      tabColors,
    );

    expect(result).toBe(sheet);
    expect(plan.sheets["tab-layout"]).toBe(sheet);
    expect(spreadsheet.insertSheet).not.toHaveBeenCalled();
    expect(sheet.getRange).not.toHaveBeenCalled();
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
      { getSheetByName: vi.fn(() => null), insertSheet: vi.fn() },
      tabColors,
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
