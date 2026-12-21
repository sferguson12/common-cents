import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("single-sheet Cash Flow Forecast formulas", () => {
  const globals = loadAppsScriptGlobals({}, ["CashFlowForecastReportBootstrap.ts"]);

  it("calculates past unmatched amounts by selected account before today", () => {
    const formula = globals.cashFlowForecastPastFormula_ as () => string;
    const value = formula();

    expect(value).toContain('COLUMN_REF("transactions","accountId")');
    expect(value).toContain("AWAITING_MATCHING(");
    expect(value).toContain("dates<TODAY()");
    expect(value).toContain("SUMPRODUCT(");
    expect(value).toContain("MAP(B4:B5");
    expect(value).toContain("dates<TODAY()");
    expect(value).not.toContain("Calc:Cash Flow Forecast");
    expect(value).not.toContain("reconcile");
  });

  it("looks up the selected account's latest reported balance by account ID", () => {
    const formula = globals.cashFlowForecastCurrentBalanceFormula_ as (cell: string) => string;
    const value = formula("B4");

    expect(value).toContain('XLOOKUP(B4,$O$2:$O,$P$2:$P,"")');
    expect(value).toContain('COLUMN_REF("balance-history","accountId")');
    expect(value).toContain('COLUMN_REF("balance-history","balance")');
    expect(value).not.toContain("Calc:Cash Flow Forecast");
  });

  it("uses valid LET names in the row 7 input-status formula", () => {
    const formula = globals.cashFlowForecastReadinessFormula_ as () => string;
    const value = formula();

    expect(value).toContain("LET(spendingAccountId,");
    expect(value).toContain("savingsAccountId,");
    expect(value).toContain('XLOOKUP(B4,$O$2:$O,$P$2:$P,"")');
    expect(value).toContain('XLOOKUP(B5,$O$2:$O,$P$2:$P,"")');
    expect(value).toContain("forecastDays,B6");
    expect(value).not.toContain("id1,");
    expect(value).not.toContain("id2,");
  });

  it("generates dates from today through the selected forecast horizon", () => {
    const formula = globals.cashFlowForecastDateFormula_ as () => string;

    expect(formula()).toContain("SEQUENCE($B$6+1,1,TODAY(),1)");
  });

  it("uses per-day unmatched account activity and cumulative balances", () => {
    const activity = globals.cashFlowForecastActivityFormula_ as (selectionCell: string) => string;
    const balance = globals.cashFlowForecastBalanceFormula_ as (
      startCell: string,
      activityColumn: string,
    ) => string;

    expect(activity("B4")).toContain("AWAITING_MATCHING(");
    expect(activity("B4")).toContain("MAP(");
    expect(activity("B4")).toContain("transactionDates=d");
    expect(balance("F4", "B")).toContain("SCAN(F4,B10:B100");
  });

  it("closes all formula calls in the per-day activity formula", () => {
    const activity = globals.cashFlowForecastActivityFormula_ as (selectionCell: string) => string;
    const formula = activity("B5");

    expect(formula.match(/\(/g)?.length).toBe(formula.match(/\)/g)?.length);
  });

  it("adds spending and savings balances for each row", () => {
    const formula = globals.cashFlowForecastTotalFormula_ as () => string;

    expect(formula()).toContain("MAP(C10:C100,E10:E100");
    expect(formula()).toContain("spending+savings");
  });

  it("defines a report with no calculation sheet", () => {
    const configRoot = new URL("./config/reports/", import.meta.url);
    const report = JSON.parse(
      readFileSync(new URL("cash-flow-forecast-definition.json", configRoot), "utf8"),
    ) as { internalSheets: unknown[]; columns: number; rows: number };

    expect(report.internalSheets).toEqual([]);
    expect(report.columns).toBe(16);
    expect(report.rows).toBe(100);
  });

  it("places the uppercase title and current date on one header bar", () => {
    const install = globals.installCashFlowForecastHeader_ as (
      sheet: { getRange: (address: string) => Record<string, unknown> },
      presentation: { accentBackground: string; headerTextColor: string },
    ) => void;
    const operations: Array<[string, string, unknown[]]> = [];
    const sheet = {
      getRange: (address: string) => {
        const range: Record<string, unknown> = {
          breakApart: (...args: unknown[]) => {
            operations.push(["breakApart", address, args]);
            return range;
          },
          merge: (...args: unknown[]) => {
            operations.push(["merge", address, args]);
            return range;
          },
          setBackground: (...args: unknown[]) => {
            operations.push(["setBackground", address, args]);
            return range;
          },
          setFontColor: (...args: unknown[]) => {
            operations.push(["setFontColor", address, args]);
            return range;
          },
          setFontSize: (...args: unknown[]) => {
            operations.push(["setFontSize", address, args]);
            return range;
          },
          setFontWeight: (...args: unknown[]) => {
            operations.push(["setFontWeight", address, args]);
            return range;
          },
          setFormula: (...args: unknown[]) => {
            operations.push(["setFormula", address, args]);
            return range;
          },
          setHorizontalAlignment: (...args: unknown[]) => {
            operations.push(["setHorizontalAlignment", address, args]);
            return range;
          },
          setNumberFormat: (...args: unknown[]) => {
            operations.push(["setNumberFormat", address, args]);
            return range;
          },
          setValue: (...args: unknown[]) => {
            operations.push(["setValue", address, args]);
            return range;
          },
        };
        return range;
      },
    };

    install(sheet, { accentBackground: "#166534", headerTextColor: "#FFFFFF" });

    expect(operations).toContainEqual(["setValue", "A1", ["CASH FLOW FORECAST"]]);
    expect(operations).toContainEqual(["merge", "A1:E1", []]);
    expect(operations).toContainEqual(["setFormula", "F1", ["=TODAY()"]]);
    expect(operations).toContainEqual(["setNumberFormat", "F1", ["m/d/yyyy"]]);
    expect(operations).toContainEqual(["setHorizontalAlignment", "F1", ["right"]]);
    expect(operations).toContainEqual(["setHorizontalAlignment", "A1:E1", ["left"]]);
    expect(operations).toContainEqual(["setBackground", "A1:F1", ["#166534"]]);
    expect(operations).toContainEqual(["setFontColor", "A1:F1", ["#FFFFFF"]]);
    expect(operations).toContainEqual(["setFontSize", "A1:F1", [11]]);
    expect(operations).not.toContainEqual(["setFormula", "A2", ["=TODAY()"]]);
    expect(operations).not.toContainEqual(["merge", "A2:F2", []]);
  });
});
