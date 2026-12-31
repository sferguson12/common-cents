import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Net Worth Tracker report bootstrap", () => {
  it("installs the selected date and period controls, visible report formulas, and a three-series chart", () => {
    const operations: Array<[string, unknown[], ...unknown[]]> = [];
    const chartOperations: Array<[string, ...unknown[]]> = [];
    const validations: string[][] = [];
    const imageInsertions: Array<number[]> = [];
    const banding = {
      setHeaderRowColor: () => banding,
      setFirstRowColor: () => banding,
      setSecondRowColor: () => banding,
    };
    const makeRange = (address: unknown[]) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setValue") operations.push(["setValue", address, args[0]]);
              if (property === "setValues") operations.push(["setValues", address, args[0]]);
              if (property === "setFormula") operations.push(["setFormula", address, args[0]]);
              if (property === "setNumberFormat")
                operations.push(["setNumberFormat", address, args[0]]);
              if (property === "setDataValidation") operations.push(["setDataValidation", address]);
              if (property === "setVerticalAlignment")
                operations.push(["setVerticalAlignment", address, args[0]]);
              if (property === "setHorizontalAlignment")
                operations.push(["setHorizontalAlignment", address, args[0]]);
              if (property === "applyRowBanding") return banding;
              return makeRange(address);
            },
        },
      );
    const chartBuilder = {
      addRange: (range: { address: unknown[] }) => {
        chartOperations.push(["addRange", range.address]);
        return chartBuilder;
      },
      setNumHeaders: (headers: number) => {
        chartOperations.push(["setNumHeaders", headers]);
        return chartBuilder;
      },
      setHiddenDimensionStrategy: () => chartBuilder,
      setPosition: (...position: number[]) => {
        chartOperations.push(["setPosition", ...position]);
        return chartBuilder;
      },
      setOption: (option: string, value: unknown) => {
        chartOperations.push(["setOption", option, value]);
        return chartBuilder;
      },
      asLineChart: () => chartBuilder,
      build: () => ({ chart: true }),
    };
    const sheet = {
      getRange: (...address: unknown[]) => makeRange(address),
      getMaxRows: () => 100,
      getMaxColumns: () => 16,
      insertRowsAfter: () => undefined,
      insertColumnsAfter: () => undefined,
      setColumnWidth: () => undefined,
      hideColumns: () => undefined,
      showColumns: () => undefined,
      setFrozenRows: () => undefined,
      setFrozenColumns: () => undefined,
      setHiddenGridlines: () => undefined,
      setRowHeight: () => undefined,
      setConditionalFormatRules: (rules: unknown[]) =>
        operations.push(["setConditionalFormatRules", [], rules]),
      insertChart: () => operations.push(["insertChart", []]),
      newChart: () => chartBuilder,
      insertImage: (
        _blob: unknown,
        column: number,
        row: number,
        offsetX: number,
        offsetY: number,
      ) => {
        imageInsertions.push([column, row, offsetX, offsetY]);
        return {
          setWidth: () => ({
            setHeight: () => ({
              setAltTextTitle: () => ({ setAltTextDescription: () => undefined }),
            }),
          }),
        };
      },
    };
    const validationBuilder = {
      requireValueInList: (values: string[]) => {
        validations.push(values);
        return validationBuilder;
      },
      requireDate: () => validationBuilder,
      setAllowInvalid: () => validationBuilder,
      build: () => ({}),
    };
    const globals = loadAppsScriptGlobals(
      {
        SpreadsheetApp: {
          newDataValidation: () => validationBuilder,
          newConditionalFormatRule: () => {
            const builder = {
              whenNumberLessThan: () => builder,
              whenFormulaSatisfied: () => builder,
              setBackground: () => builder,
              setFontColor: () => builder,
              setBold: () => builder,
              setRanges: () => builder,
              build: () => ({}),
            };
            return builder;
          },
        },
        Charts: { ChartHiddenDimensionStrategy: { SHOW_BOTH: "SHOW_BOTH" } },
        Utilities: { base64Decode: () => new Uint8Array([1]), newBlob: () => ({}) },
      },
      [
        "bootstrap/Tabs.ts",
        "bootstrap/Presentation.ts",
        "ReportLogo.ts",
        "NetWorthTrackerReportBootstrap.ts",
      ],
    );
    globals.LOGO_PNG_BASE64 = "cG5n";
    const install = globals.installNetWorthTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    install(
      {
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "net-worth-tracker",
            name: "Net Worth Tracker",
            rows: 30,
            columns: Array.from({ length: 14 }, (_, index) => ({
              id: `column-${index + 1}`,
              widthPixels: index === 0 ? 260 : index === 13 ? 1 : 120,
            })),
            headerRow: 25,
            dataRows: { start: 28 },
            presentation: { frozenHeaderRows: 5, frozenColumns: 0, hiddenGridlines: true },
            internalSheets: [
              {
                id: "calc-net-worth-tracker",
                columns: Array.from({ length: 16 }, (_, index) => ({
                  id: `column-${index + 1}`,
                  widthPixels: 100,
                })),
                headerRow: 1,
                presentation: { frozenHeaderRows: 0, frozenColumns: 0, hiddenGridlines: true },
              },
            ],
          },
        ],
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#166534",
          secondaryAccentBackground: "#1F7A45",
          secondaryHeaderBackground: "#D9E8EC",
          accentBorderColor: "#D9AA47",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
          rowColors: ["#FFFFFF", "#F1F5F9"],
          tabColors: { report: "#166534", internal: "#9CA3AF", activity: "#2563EB" },
          transactionColors: { negativeAmountText: "#DC2626" },
        },
      },
      {
        createdTabs: ["net-worth-tracker", "calc-net-worth-tracker"],
        sheets: {
          "net-worth-tracker": sheet,
          "calc-net-worth-tracker": sheet,
          accounts: sheet,
          "balance-history": sheet,
        },
      },
    );

    expect(
      operations.some(([operation, address]) => operation === "setValue" && address[0] === "B4"),
    ).toBe(true);
    expect(operations).toContainEqual(["setValue", ["D4"], "Month"]);
    expect(operations).toContainEqual(["setHorizontalAlignment", ["B4"], "left"]);
    expect(operations).toContainEqual(["setVerticalAlignment", ["A4:D4"], "middle"]);
    expect(validations).toContainEqual(["Week", "Month", "Quarter", "Year"]);
    expect(operations).toContainEqual(["setFormula", ["A28"], expect.any(String)]);
    expect(operations).toContainEqual(["setFormula", ["H4"], expect.any(String)]);
    expect(
      operations.some(([operation, address]) => operation === "setFormula" && address[0] === "A5"),
    ).toBe(false);
    expect(operations).toContainEqual(["setFormula", ["G2"], expect.any(String)]);
    expect(operations).toContainEqual(["setValue", ["A25"], "Period Ending"]);
    expect(operations).toContainEqual(["setFormula", ["B25"], expect.any(String)]);
    expect(operations).toContainEqual(["setFormula", ["B26"], expect.any(String)]);
    expect(operations).toContainEqual(["setFormula", ["B27"], expect.any(String)]);
    expect(operations).toContainEqual(["setFormula", ["J2"], expect.any(String)]);
    expect(imageInsertions).toEqual([[13, 1, 66, 9]]);
    expect(operations).toContainEqual(["setNumberFormat", ["D2:D13"], "m/d/yyyy"]);
    expect(operations).toContainEqual(["setNumberFormat", ["J2:J13"], "m/d/yy"]);
    expect(chartOperations.filter(([operation]) => operation === "addRange")).toHaveLength(1);
    expect(chartOperations).toContainEqual(["setNumHeaders", 1]);
    expect(chartOperations).toContainEqual(["setPosition", 8, 1, 0, 0]);
    expect(chartOperations).toContainEqual(["setOption", "width", 1700]);
    expect(chartOperations).toContainEqual(["setOption", "height", 340]);
    expect(chartOperations).toContainEqual(["setOption", "pointSize", 0]);
    expect(chartOperations).toContainEqual(["setOption", "lineWidth", 3]);
    expect(
      operations.filter(([operation]) => operation === "setConditionalFormatRules"),
    ).toHaveLength(1);
    expect(operations).toContainEqual(["insertChart", []]);
  });
});
