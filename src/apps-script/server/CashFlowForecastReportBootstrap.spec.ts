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

  it("installs the report controls, formatting, and configured forecast chart", () => {
    const operations: Array<[string, unknown[], ...unknown[]]> = [];
    const chartOperations: Array<[string, ...unknown[]]> = [];
    const validations: Array<[string, ...unknown[]]> = [];
    const conditionalRules: Array<Record<string, unknown>> = [];
    const banding = {
      setFirstRowColor: (color: string) => {
        operations.push(["setFirstRowColor", [], color]);
        return banding;
      },
      setSecondRowColor: (color: string) => {
        operations.push(["setSecondRowColor", [], color]);
        return banding;
      },
    };
    const makeRange = (address: unknown[]) => {
      const range = {
        address,
        setValue: (value: unknown) => {
          operations.push(["setValue", address, value]);
          return range;
        },
        setValues: (values: unknown) => {
          operations.push(["setValues", address, values]);
          return range;
        },
        setFormula: (formula: string) => {
          operations.push(["setFormula", address, formula]);
          return range;
        },
        setNumberFormat: (format: string) => {
          operations.push(["setNumberFormat", address, format]);
          return range;
        },
        setDataValidation: (validation: unknown) => {
          operations.push(["setDataValidation", address, validation]);
          return range;
        },
        setBackground: (color: string) => {
          operations.push(["setBackground", address, color]);
          return range;
        },
        setFontFamily: (font: string) => {
          operations.push(["setFontFamily", address, font]);
          return range;
        },
        setFontSize: (size: number) => {
          operations.push(["setFontSize", address, size]);
          return range;
        },
        setFontColor: (color: string) => {
          operations.push(["setFontColor", address, color]);
          return range;
        },
        setFontWeight: (weight: string) => {
          operations.push(["setFontWeight", address, weight]);
          return range;
        },
        setWrap: (wrap: boolean) => {
          operations.push(["setWrap", address, wrap]);
          return range;
        },
        setHorizontalAlignment: (alignment: string) => {
          operations.push(["setHorizontalAlignment", address, alignment]);
          return range;
        },
        merge: () => {
          operations.push(["merge", address]);
          return range;
        },
        applyRowBanding: (...args: unknown[]) => {
          operations.push(["applyRowBanding", address, ...args]);
          return banding;
        },
      };
      return range;
    };
    const chartBuilder = {
      addRange: (range: { address: unknown[] }) => {
        chartOperations.push(["addRange", range.address]);
        return chartBuilder;
      },
      setNumHeaders: (headers: number) => {
        chartOperations.push(["setNumHeaders", headers]);
        return chartBuilder;
      },
      setMergeStrategy: (strategy: unknown) => {
        chartOperations.push(["setMergeStrategy", strategy]);
        return chartBuilder;
      },
      setPosition: (...position: number[]) => {
        chartOperations.push(["setPosition", ...position]);
        return chartBuilder;
      },
      setOption: (option: string, value: unknown) => {
        chartOperations.push(["setOption", option, value]);
        return chartBuilder;
      },
      asLineChart: () => {
        chartOperations.push(["asLineChart"]);
        return chartBuilder;
      },
      build: () => {
        chartOperations.push(["build"]);
        return { chart: true };
      },
    };
    const sheet = {
      getRange: (...address: unknown[]) => makeRange(address),
      getMaxRows: () => 100,
      getMaxColumns: () => 16,
      setColumnWidth: (column: number, width: number) =>
        operations.push(["setColumnWidth", [], column, width]),
      setHiddenGridlines: (hidden: boolean) => operations.push(["setHiddenGridlines", [], hidden]),
      setConditionalFormatRules: (rules: unknown[]) =>
        operations.push(["setConditionalFormatRules", [], rules]),
      insertChart: (chart: unknown) => operations.push(["insertChart", [], chart]),
      newChart: () => chartBuilder,
      hideColumns: (start: number, count: number) =>
        operations.push(["hideColumns", [], start, count]),
    };
    const validation = {
      requireValueInRange: (range: unknown, showDropdown: boolean) => {
        validations.push(["requireValueInRange", range, showDropdown]);
        return validation;
      },
      requireFormulaSatisfied: (formula: string) => {
        validations.push(["requireFormulaSatisfied", formula]);
        return validation;
      },
      setAllowInvalid: (allow: boolean) => {
        validations.push(["setAllowInvalid", allow]);
        return validation;
      },
      build: () => ({ validation: true }),
    };
    const globals = loadAppsScriptGlobals(
      {
        Charts: { ChartMergeStrategy: { MERGE_COLUMNS: "MERGE_COLUMNS" } },
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          newDataValidation: () => validation,
          newConditionalFormatRule: () => {
            const rule: Record<string, unknown> = {};
            const builder = {
              whenNumberLessThan: (value: number) => {
                rule.condition = ["lessThan", value];
                return builder;
              },
              setFontColor: (color: string) => {
                rule.fontColor = color;
                return builder;
              },
              setRanges: (ranges: unknown[]) => {
                rule.ranges = ranges;
                return builder;
              },
              build: () => {
                conditionalRules.push(rule);
                return rule;
              },
            };
            return builder;
          },
        },
      },
      ["bootstrap/Tabs.ts", "CashFlowForecastReportBootstrap.ts"],
    );
    const install = globals.installCashFlowForecastReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;

    install(
      {
        reports: [{ id: "cash-flow-forecast", rows: 100, columns: 16 }],
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#166534",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
          rowColors: ["#FFFFFF", "#F1F5F9"],
          tabColors: { activity: "#2563EB" },
          transactionColors: { negativeAmountText: "#DC2626" },
        },
      },
      {
        createdTabs: ["cash-flow-forecast"],
        sheets: { "cash-flow-forecast": sheet, accounts: { getMaxRows: () => 100 } },
      },
    );

    expect(operations).toContainEqual([
      "setValues",
      ["A9:F9"],
      [
        [
          "Date",
          "Spending Activity",
          "Spending Balance",
          "Savings Activity",
          "Savings Balance",
          "Total",
        ],
      ],
    ]);
    expect(operations).toContainEqual([
      "setFormula",
      ["A10"],
      expect.stringContaining("SEQUENCE("),
    ]);
    expect(operations).toContainEqual(["setDataValidation", ["B4"], { validation: true }]);
    expect(operations).toContainEqual(["setDataValidation", ["B5"], { validation: true }]);
    expect(operations).toContainEqual(["setDataValidation", ["B6"], { validation: true }]);
    expect(validations).toContainEqual([
      "requireValueInRange",
      expect.objectContaining({ address: ["O2:O"] }),
      true,
    ]);
    expect(validations).toContainEqual([
      "requireFormulaSatisfied",
      "=AND(ISNUMBER(B6),B6=INT(B6),B6>=1,B6<=90)",
    ]);
    expect(operations).toContainEqual([
      "applyRowBanding",
      ["A10:F100"],
      "LIGHT_GREY",
      false,
      false,
    ]);
    expect(operations).toContainEqual(["setFirstRowColor", [], "#FFFFFF"]);
    expect(operations).toContainEqual(["setSecondRowColor", [], "#F1F5F9"]);
    expect(conditionalRules).toEqual([
      {
        condition: ["lessThan", 0],
        fontColor: "#DC2626",
        ranges: [
          expect.objectContaining({ address: ["C10:C100"] }),
          expect.objectContaining({ address: ["E10:E100"] }),
        ],
      },
    ]);
    expect(chartOperations).toContainEqual(["addRange", ["A9:A100"]]);
    expect(chartOperations).toContainEqual(["addRange", ["C9:C100"]]);
    expect(chartOperations).toContainEqual(["setNumHeaders", 1]);
    expect(chartOperations).toContainEqual(["setMergeStrategy", "MERGE_COLUMNS"]);
    expect(chartOperations).toContainEqual(["setPosition", 2, 8, 0, 0]);
    expect(chartOperations).toContainEqual(["setOption", "title", "Spending Account Forecast"]);
    expect(chartOperations).toContainEqual([
      "setOption",
      "titleTextStyle",
      { fontName: "Overpass" },
    ]);
    expect(chartOperations).toContainEqual(["setOption", "hAxis", { format: "M/d/yyyy" }]);
    expect(chartOperations).toContainEqual(["setOption", "hAxis.textStyle.fontName", "Overpass"]);
    expect(chartOperations).toContainEqual(["setOption", "vAxis", { format: "$#,##0" }]);
    expect(chartOperations).toContainEqual(["setOption", "vAxis.textStyle.fontName", "Overpass"]);
    expect(chartOperations).toContainEqual(["setOption", "fontName", "Overpass"]);
    expect(chartOperations).toContainEqual(["asLineChart"]);
    expect(chartOperations).toContainEqual(["setOption", "series", { 0: { color: "#2563EB" } }]);
    expect(operations).toContainEqual(["hideColumns", [], 15, 2]);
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
