import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("single-sheet Cash Flow Forecast bootstrap", () => {
  const globals = loadAppsScriptGlobals({}, [
    "bootstrap/Presentation.ts",
    "CashFlowForecastReportBootstrap.ts",
  ]);

  it("installs the report controls, formatting, and configured forecast chart", () => {
    const operations: Array<[string, unknown[], ...unknown[]]> = [];
    const chartOperations: Array<[string, ...unknown[]]> = [];
    const validations: Array<[string, ...unknown[]]> = [];
    const conditionalRules: Array<Record<string, unknown>> = [];
    const banding = {
      setHeaderRowColor: (color: string) => {
        operations.push(["setHeaderRowColor", [], color]);
        return banding;
      },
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
        setVerticalAlignment: (alignment: string) => {
          operations.push(["setVerticalAlignment", address, alignment]);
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
      setFrozenRows: (rows: number) => operations.push(["setFrozenRows", [], rows]),
      setFrozenColumns: (columns: number) => operations.push(["setFrozenColumns", [], columns]),
      setRowHeight: (row: number, height: number) =>
        operations.push(["setRowHeight", [], row, height]),
      setConditionalFormatRules: (rules: unknown[]) =>
        operations.push(["setConditionalFormatRules", [], rules]),
      insertChart: (chart: unknown) => operations.push(["insertChart", [], chart]),
      newChart: () => chartBuilder,
      hideColumns: (start: number, count?: number) =>
        operations.push(["hideColumns", [], start, count]),
      showColumns: (start: number, count?: number) =>
        operations.push(["showColumns", [], start, count]),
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
        literalValue_: (value: string) => value,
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
      ["bootstrap/Presentation.ts", "bootstrap/Tabs.ts", "CashFlowForecastReportBootstrap.ts"],
    );
    const install = globals.installCashFlowForecastReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;

    install(
      {
        reports: [
          {
            id: "cash-flow-forecast",
            rows: 100,
            headerRow: 9,
            dataRows: { start: 10, end: 100 },
            hiddenColumns: ["hidden8", "hidden9"],
            columns: [
              { id: "date", header: "Date", widthPixels: 125, numberFormat: "m/d/yyyy" },
              {
                id: "spend",
                header: "Spending Activity",
                widthPixels: 100,
                numberFormat: "$#,##0.00;-$#,##0.00;;@",
              },
              {
                id: "spendBal",
                header: "Spending Balance",
                widthPixels: 100,
                numberFormat: "$#,##0.00;-$#,##0.00",
              },
              {
                id: "save",
                header: "Savings Activity",
                widthPixels: 100,
                numberFormat: "$#,##0.00;-$#,##0.00;;@",
              },
              {
                id: "saveBal",
                header: "Savings Balance",
                widthPixels: 100,
                numberFormat: "$#,##0.00;-$#,##0.00",
              },
              {
                id: "total",
                header: "Total",
                widthPixels: 100,
                numberFormat: "$#,##0.00;-$#,##0.00",
              },
              ...Array.from({ length: 10 }, (_, index) => ({
                id: `hidden${index}`,
                widthPixels: index === 0 ? 24 : 100,
              })),
            ],
            presentation: {
              frozenHeaderRows: 0,
              frozenColumns: 0,
              hiddenGridlines: true,
              fontFamily: "Forecast Font",
              banding: { range: "A10:F100", header: false },
              rangeStyles: [
                {
                  ranges: ["A1:F1"],
                  background: "accentBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                },
                {
                  ranges: ["A3:F3", "A9:F9"],
                  background: "headerBackground",
                  fontColor: "headerTextColor",
                  fontWeight: "bold",
                  wrap: true,
                },
                { ranges: ["B4:C5", "B6"], background: "#DCFCE7" },
                { ranges: ["B6"], horizontalAlignment: "left" },
                { ranges: ["F1"], numberFormat: "m/d/yyyy", horizontalAlignment: "right" },
              ],
            },
          },
        ],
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

    expect(operations).toContainEqual(["setValue", [9, 1], "Date"]);
    expect(operations).toContainEqual(["setValue", [9, 6], "Total"]);
    expect(operations).not.toContainEqual(["setValue", [9, 15], expect.anything()]);
    expect(operations).not.toContainEqual(["setValue", [9, 16], expect.anything()]);
    expect(operations).toContainEqual(["setBackground", [9, 1, 1, 6], "#164E63"]);
    expect(operations).not.toContainEqual(["setBackground", [9, 1, 1, 16], "#164E63"]);
    expect(operations).not.toContainEqual(["setHeaderRowColor", [], "#164E63"]);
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
      { fontName: "Forecast Font" },
    ]);
    expect(chartOperations).toContainEqual(["setOption", "hAxis", { format: "M/d/yyyy" }]);
    expect(chartOperations).toContainEqual([
      "setOption",
      "hAxis.textStyle.fontName",
      "Forecast Font",
    ]);
    expect(chartOperations).toContainEqual(["setOption", "vAxis", { format: "$#,##0" }]);
    expect(chartOperations).toContainEqual([
      "setOption",
      "vAxis.textStyle.fontName",
      "Forecast Font",
    ]);
    expect(chartOperations).toContainEqual(["setOption", "fontName", "Forecast Font"]);
    expect(chartOperations).toContainEqual(["asLineChart"]);
    expect(chartOperations).toContainEqual(["setOption", "series", { 0: { color: "#2563EB" } }]);
    expect(operations).toContainEqual(["hideColumns", [], 15, undefined]);
    expect(operations).toContainEqual(["hideColumns", [], 16, undefined]);
  });

  it("writes and merges the uppercase title and current date", () => {
    const install = globals.installCashFlowForecastHeader_ as (sheet: {
      getRange: (address: string) => Record<string, unknown>;
    }) => void;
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

    install(sheet);

    expect(operations).toContainEqual(["setValue", "A1", ["CASH FLOW FORECAST"]]);
    expect(operations).toContainEqual(["merge", "A1:E1", []]);
    expect(operations).toContainEqual(["setFormula", "F1", ["=TODAY()"]]);
    expect(operations).not.toContainEqual(["setFormula", "A2", ["=TODAY()"]]);
    expect(operations).not.toContainEqual(["merge", "A2:F2", []]);
  });
});
