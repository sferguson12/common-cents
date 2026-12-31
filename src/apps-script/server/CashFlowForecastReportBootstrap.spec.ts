import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("single-sheet Cash Flow Forecast bootstrap", () => {
  const globals = loadAppsScriptGlobals({}, [
    "bootstrap/Presentation.ts",
    "ReportLogo.ts",
    "CashFlowForecastReportBootstrap.ts",
  ]);

  it("installs the report controls, formatting, and configured forecast chart", () => {
    const operations: Array<[string, unknown[], ...unknown[]]> = [];
    const chartOperations: Array<[string, ...unknown[]]> = [];
    const validations: Array<[string, ...unknown[]]> = [];
    const conditionalRules: Array<Record<string, unknown>> = [];
    const images: Array<[unknown, number, number, number, number]> = [];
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
      getMaxRows: () => 120,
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
      insertImage: (
        blob: unknown,
        column: number,
        row: number,
        xOffset: number,
        yOffset: number,
      ) => {
        images.push([blob, column, row, xOffset, yOffset]);
        const image = {
          setWidth: (width: number) => {
            operations.push(["setImageWidth", [], width]);
            return image;
          },
          setHeight: (height: number) => {
            operations.push(["setImageHeight", [], height]);
            return image;
          },
          setAltTextTitle: (title: string) => {
            operations.push(["setImageAltTitle", [], title]);
            return image;
          },
          setAltTextDescription: (description: string) => {
            operations.push(["setImageAltDescription", [], description]);
            return image;
          },
        };
        return image;
      },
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
        Utilities: {
          base64Decode: (encoded: string) => encoded,
          newBlob: (bytes: unknown, contentType: string, name: string) => ({
            bytes,
            contentType,
            name,
          }),
        },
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
      [
        "bootstrap/Presentation.ts",
        "bootstrap/Tabs.ts",
        "ReportLogo.ts",
        "CashFlowForecastReportBootstrap.ts",
      ],
    );
    const install = globals.installCashFlowForecastReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    globals.LOGO_PNG_BASE64 = "cG5n";

    install(
      {
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "cash-flow-forecast",
            rows: 101,
            headerRow: 10,
            dataRows: { start: 11, end: 101 },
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
              banding: { range: "A11:F101", header: false },
              rangeStyles: [
                {
                  ranges: ["A1:N2"],
                  background: "accentBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                },
                {
                  ranges: ["A4:F4", "A10:F10"],
                  background: "headerBackground",
                  fontColor: "headerTextColor",
                  fontWeight: "bold",
                  wrap: true,
                },
                { ranges: ["B5:C6", "B7"], background: "#DCFCE7" },
                { ranges: ["B7"], horizontalAlignment: "left" },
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

    expect(operations).toContainEqual(["setValue", [10, 1], "Date"]);
    expect(operations).toContainEqual(["setValue", [10, 6], "Total"]);
    expect(operations).toContainEqual([
      "setValues",
      ["A5:A7"],
      [["Spending Account"], ["Savings Account"], ["Forecast Days"]],
    ]);
    expect(operations).toContainEqual(["merge", ["B4:C4"]]);
    expect(operations).toContainEqual(["merge", ["B5:C5"]]);
    expect(operations).toContainEqual(["merge", ["B6:C6"]]);
    expect(operations).toContainEqual(["merge", ["A8:F8"]]);
    expect(operations).not.toContainEqual(["setValue", [10, 15], expect.anything()]);
    expect(operations).not.toContainEqual(["setValue", [10, 16], expect.anything()]);
    expect(operations).toContainEqual(["setBackground", [10, 1, 1, 6], "#164E63"]);
    expect(operations).not.toContainEqual(["setBackground", [10, 1, 1, 16], "#164E63"]);
    expect(operations).not.toContainEqual(["setHeaderRowColor", [], "#164E63"]);
    expect(operations).toContainEqual([
      "setFormula",
      ["A11"],
      expect.stringContaining("SEQUENCE("),
    ]);
    expect(operations).toContainEqual([
      "setFormula",
      ["D5"],
      expect.stringContaining('XLOOKUP(B5,$O$2:$O,$P$2:$P,""'),
    ]);
    expect(operations).toContainEqual([
      "setFormula",
      ["A8"],
      expect.stringContaining("forecastDays,B7"),
    ]);
    expect(operations).toContainEqual([
      "setFormula",
      ["B11"],
      expect.stringContaining("dates,$A$11:$A$101"),
    ]);
    expect(operations).toContainEqual(["setDataValidation", ["B5"], { validation: true }]);
    expect(operations).toContainEqual(["setDataValidation", ["B6"], { validation: true }]);
    expect(operations).toContainEqual(["setDataValidation", ["B7"], { validation: true }]);
    expect(operations).toContainEqual(["setVerticalAlignment", ["A4:C7"], "middle"]);
    expect(validations).toContainEqual([
      "requireValueInRange",
      expect.objectContaining({ address: ["O2:O"] }),
      true,
    ]);
    expect(validations).toContainEqual([
      "requireFormulaSatisfied",
      "=AND(ISNUMBER(B7),B7=INT(B7),B7>=1,B7<=90)",
    ]);
    expect(operations).toContainEqual([
      "applyRowBanding",
      ["A11:F101"],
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
          expect.objectContaining({ address: ["C11:C101"] }),
          expect.objectContaining({ address: ["E11:E101"] }),
        ],
      },
    ]);
    expect(chartOperations).toContainEqual(["addRange", ["A10:A101"]]);
    expect(chartOperations).toContainEqual(["addRange", ["C10:C101"]]);
    expect(chartOperations).toContainEqual(["setNumHeaders", 1]);
    expect(chartOperations).toContainEqual(["setMergeStrategy", "MERGE_COLUMNS"]);
    expect(chartOperations).toContainEqual(["setPosition", 4, 8, 0, 0]);
    expect(chartOperations).toContainEqual(["setOption", "width", 700]);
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
    expect(images).toEqual([
      [
        { bytes: "cG5n", contentType: "image/png", name: "common-cents-logo-small.png" },
        14,
        1,
        42,
        9,
      ],
    ]);
    expect(operations).toContainEqual(["setImageWidth", [], 48]);
    expect(operations).toContainEqual(["setImageHeight", [], 48]);
    expect(operations).toContainEqual(["setImageAltTitle", [], "Common Cents logo"]);
  });

  it("writes the editable application name and forecast title without a header date", () => {
    const install = globals.installCashFlowForecastHeader_ as (
      sheet: { getRange: (address: string) => Record<string, unknown> },
      logoPath: string,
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
      insertImage: () => ({
        setWidth: () => ({
          setHeight: () => ({
            setAltTextTitle: () => ({ setAltTextDescription: () => undefined }),
          }),
        }),
      }),
    };

    globals.LOGO_PNG_BASE64 = "cG5n";
    globals.Utilities = {
      base64Decode: (encoded: string) => encoded,
      newBlob: (bytes: unknown) => bytes,
    };
    install(sheet, "assets/images/common-cents-logo-small.png");

    expect(operations).toContainEqual([
      "setFormula",
      "A1",
      [
        '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
      ],
    ]);
    expect(operations).toContainEqual(["setValue", "A2", ["Cash Flow Forecast"]]);
    expect(operations).toContainEqual(["merge", "A1:N1", []]);
    expect(operations).toContainEqual(["merge", "A2:N2", []]);
    expect(operations).not.toContainEqual(["setFormula", "F1", ["=TODAY()"]]);
  });
});
