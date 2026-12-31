import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Transaction Tracker report bootstrap", () => {
  it("installs the Balances-styled report layout, preserves its criteria and provisions results", () => {
    const headers = [
      "Date",
      "Description",
      "Group",
      "Category",
      "Institution",
      "Account",
      "Amount",
      "Tags",
      "Note",
    ];
    const operations: Array<[string, ...unknown[]]> = [];
    const writes: Array<[string, unknown[], ...unknown[]]> = [];
    const banding = {
      setHeaderRowColor: (color: string) => {
        operations.push(["setHeaderRowColor", color]);
        return banding;
      },
      setFirstRowColor: (color: string) => {
        operations.push(["setFirstRowColor", color]);
        return banding;
      },
      setSecondRowColor: (color: string) => {
        operations.push(["setSecondRowColor", color]);
        return banding;
      },
    };
    const makeRange = (address: unknown[]) => {
      const write = (method: string, ...values: unknown[]) => {
        writes.push([method, address, ...values]);
      };
      const range = {
        address,
        setValue: (value: unknown) => {
          write("setValue", value);
          return range;
        },
        setValues: (values: unknown) => {
          write("setValues", values);
          return range;
        },
        setFormula: (formula: string) => {
          write("setFormula", formula);
          return range;
        },
        setDataValidation: () => {
          write("setDataValidation");
          return range;
        },
        setNumberFormat: (format: string) => {
          write("setNumberFormat", format);
          return range;
        },
        setBackground: (color: string) => {
          write("setBackground", color);
          return range;
        },
        setFontFamily: (font: string) => {
          write("setFontFamily", font);
          return range;
        },
        setFontSize: (size: number) => {
          write("setFontSize", size);
          return range;
        },
        setFontColor: (color: string) => {
          write("setFontColor", color);
          return range;
        },
        setVerticalAlignment: (alignment: string) => {
          write("setVerticalAlignment", alignment);
          return range;
        },
        setHorizontalAlignment: (alignment: string) => {
          write("setHorizontalAlignment", alignment);
          return range;
        },
        setFontWeight: (weight: string) => {
          write("setFontWeight", weight);
          return range;
        },
        setWrap: (wrap: boolean) => {
          write("setWrap", wrap);
          return range;
        },
        setFontStyle: (fontStyle: string) => {
          write("setFontStyle", fontStyle);
          return range;
        },
        setBorder: (...args: unknown[]) => {
          write("setBorder", ...args);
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
    const reportRanges: unknown[][] = [];
    const conditionalRules: Array<Record<string, unknown>> = [];
    const reportSheet = {
      getRange: (...args: unknown[]) => {
        reportRanges.push(args);
        return makeRange(args);
      },
      getMaxRows: () => 5005,
      insertRowsAfter: (...args: unknown[]) => operations.push(["insertRowsAfter", ...args]),
      setColumnWidth: () => undefined,
      setRowHeight: (row: number, height: number) => operations.push(["setRowHeight", row, height]),
      setFrozenRows: (rows: number) => operations.push(["setFrozenRows", rows]),
      setFrozenColumns: (columns: number) => operations.push(["setFrozenColumns", columns]),
      setHiddenGridlines: (hidden: boolean) => operations.push(["setHiddenGridlines", hidden]),
      insertImage: (...args: unknown[]) => {
        operations.push(["insertImage", ...args]);
        const image = {
          setWidth: (width: number) => {
            operations.push(["setImageWidth", width]);
            return image;
          },
          setHeight: (height: number) => {
            operations.push(["setImageHeight", height]);
            return image;
          },
          setAltTextTitle: (title: string) => {
            operations.push(["setImageTitle", title]);
            return image;
          },
          setAltTextDescription: (description: string) => {
            operations.push(["setImageDescription", description]);
            return image;
          },
        };
        return image;
      },
      setConditionalFormatRules: (rules: unknown[]) =>
        operations.push(["setConditionalFormatRules", rules]),
      autoResizeRows: (...args: number[]) => operations.push(["autoResizeRows", ...args]),
    };
    const helperWrites: Array<[string, unknown[], ...unknown[]]> = [];
    const helperRange = (...address: unknown[]) => {
      const record = (method: string, ...values: unknown[]) => {
        helperWrites.push([method, address, ...values]);
        return helperRange(...address);
      };
      return {
        setValue: (value: unknown) => record("setValue", value),
        setValues: (values: unknown) => record("setValues", values),
        setFormula: (formula: string) => record("setFormula", formula),
        setFontFamily: (font: string) => record("setFontFamily", font),
        setFontSize: (size: number) => record("setFontSize", size),
        setFontColor: (color: string) => record("setFontColor", color),
        setVerticalAlignment: (alignment: string) => record("setVerticalAlignment", alignment),
        setHorizontalAlignment: (alignment: string) => record("setHorizontalAlignment", alignment),
        setBackground: (color: string) => record("setBackground", color),
        setFontWeight: (weight: string) => record("setFontWeight", weight),
        setWrap: (wrap: boolean) => record("setWrap", wrap),
      };
    };
    const helperSheet = {
      getRange: (...address: unknown[]) => helperRange(...address),
      getMaxRows: () => 251,
      getMaxColumns: () => 9,
      insertRowsAfter: (...args: number[]) => operations.push(["insertRowsAfter", ...args]),
      hideSheet: () => operations.push(["hideSheet"]),
      setFrozenRows: (rows: number) => helperWrites.push(["setFrozenRows", [], rows]),
      setFrozenColumns: (columns: number) => helperWrites.push(["setFrozenColumns", [], columns]),
      setHiddenGridlines: (hidden: boolean) =>
        helperWrites.push(["setHiddenGridlines", [], hidden]),
      setColumnWidth: (column: number, width: number) =>
        helperWrites.push(["setColumnWidth", [], column, width]),
    };
    const scriptGlobals = loadAppsScriptGlobals(
      {
        literalValue_: (value: string) => value,
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          BorderStyle: { SOLID_THICK: "SOLID_THICK" },
          newConditionalFormatRule: () => {
            const rule: Record<string, unknown> = {};
            const builder = {
              whenNumberGreaterThan: (value: number) => {
                rule.condition = ["greaterThan", value];
                return builder;
              },
              whenNumberLessThan: (value: number) => {
                rule.condition = ["lessThan", value];
                return builder;
              },
              whenFormulaSatisfied: (formula: string) => {
                rule.condition = ["formula", formula];
                return builder;
              },
              setFontColor: (color: string) => {
                rule.fontColor = color;
                return builder;
              },
              setItalic: (italic: boolean) => {
                rule.italic = italic;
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
          newDataValidation: () => ({
            requireValueInList: () => validation,
            requireValueInRange: () => validation,
            requireDate: () => validation,
            requireCheckbox: () => validation,
            requireFormulaSatisfied: () => validation,
          }),
        },
        Utilities: {
          base64Decode: () => new Uint8Array([1]),
          newBlob: () => ({}),
        },
      },
      [
        "ReportDateRangeFormulas.ts",
        "bootstrap/Presentation.ts",
        "ReportLogo.ts",
        "TransactionTrackerReportBootstrap.ts",
      ],
    );
    scriptGlobals.LOGO_PNG_BASE64 = "cG5n";
    const validation = {
      setAllowInvalid: () => validation,
      build: () => ({}),
    };
    const install = scriptGlobals.installTransactionTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    install(
      {
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "transaction-tracker",
            columns: Array.from({ length: 9 }, (_, index) => ({
              id: index === 0 ? "date" : `column${index + 1}`,
              header: headers[index],
              widthPixels: 100,
              ...(index === 0 ? { numberFormat: "m/d/yyyy" } : {}),
            })),
            headerRow: 12,
            dataRows: { start: 13 },
            presentation: {
              frozenHeaderRows: 0,
              frozenColumns: 0,
              hiddenGridlines: true,
              banding: { range: "A12:I", header: true },
              rangeStyles: [
                {
                  ranges: ["A1:I2"],
                  background: "accentBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                  verticalAlignment: "middle",
                  bottomBorder: "accentBorderColor",
                },
                {
                  ranges: ["A12:I12"],
                  background: "headerBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                  verticalAlignment: "middle",
                  bottomBorder: "accentBorderColor",
                },
                {
                  ranges: ["A9:I10"],
                  background: "secondaryAccentBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                },
                { ranges: ["A9:F10"], horizontalAlignment: "center" },
                {
                  ranges: ["G10"],
                  horizontalAlignment: "right",
                  numberFormat: "$#,##0.00;-$#,##0.00",
                  fontSize: 14,
                },
                {
                  ranges: [
                    "A4",
                    "C4",
                    "E4",
                    "G4",
                    "A5",
                    "C5",
                    "E5",
                    "G5",
                    "A6",
                    "C6",
                    "G6",
                    "A7",
                    "C7",
                    "G7",
                  ],
                  background: "headerBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                  verticalAlignment: "middle",
                },
                {
                  ranges: [
                    "B4",
                    "D4",
                    "F4",
                    "H4",
                    "B5",
                    "D5",
                    "F5",
                    "H5:I5",
                    "B6",
                    "D6:F6",
                    "H6",
                    "B7",
                    "D7",
                    "H7:I7",
                  ],
                  background: "#DCFCE7",
                },
              ],
              rowHeights: [
                { rows: [1], heightPixels: 24 },
                { rows: [2], heightPixels: 42 },
                { rows: [3, 11], heightPixels: 10 },
                { rows: [4, 5, 6, 7, 12], heightPixels: 30 },
                { rows: [8, 9], heightPixels: 24 },
                { rows: [10], heightPixels: 32 },
              ],
            },
            internalSheets: [
              {
                id: "calc-transaction-tracker",
                columns: Array.from({ length: 9 }, (_, index) => ({
                  id: index === 0 ? "date" : `column-${index + 1}`,
                  header: [
                    "Calculation",
                    "Value",
                    undefined,
                    "Group",
                    "Category",
                    "Institution",
                    "Account",
                    "Account ID",
                    "Tag",
                  ][index],
                  widthPixels: 100,
                })),
                headerRow: 1,
                presentation: {
                  frozenHeaderRows: 0,
                  frozenColumns: 0,
                  hiddenGridlines: true,
                  rangeStyles: [
                    {
                      ranges: ["A1:B1", "D1:I1"],
                      background: "headerBackground",
                      verticalAlignment: "middle",
                      horizontalAlignment: "left",
                      fontWeight: "bold",
                      wrap: true,
                    },
                  ],
                },
              },
            ],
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
          accentBorderColor: "#D9AA47",
          secondaryAccentBackground: "#1F7A45",
          transactionColors: {
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
          },
        },
      },
      {
        createdTabs: ["transaction-tracker", "calc-transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
          categories: { getMaxRows: () => 401 },
        },
      },
    );

    headers.forEach((header, index) =>
      expect(writes).toContainEqual(["setValue", [12, index + 1], header]),
    );
    expect(writes).toContainEqual(["setFormula", ["A13"], expect.any(String)]);
    expect(writes).toContainEqual([
      "setFormula",
      ["A1"],
      expect.stringContaining('COLUMN_REF("settings","setting")'),
    ]);
    expect(writes).toContainEqual(["setValue", ["A2"], "Transaction Tracker"]);
    expect(operations).toContainEqual(["insertImage", {}, 9, 1, 192, 9]);
    expect(operations).toContainEqual(["setImageWidth", 48]);
    expect(operations).toContainEqual(["setImageHeight", 48]);
    expect(operations).toContainEqual(["setImageTitle", "Common Cents logo"]);
    expect(operations).toContainEqual(["merge", ["A8:I8"]]);
    expect(writes).toContainEqual(["setFontStyle", ["A8:I8"], "italic"]);
    expect(operations).not.toContainEqual(["autoResizeRows", 9, 1]);
    expect(writes).toContainEqual([
      "setFormula",
      ["A9"],
      expect.stringContaining("'Calc:Transaction Tracker'!$B$2"),
    ]);
    expect(writes).toContainEqual([
      "setFormula",
      ["A10"],
      expect.stringContaining('IF(\'Calc:Transaction Tracker\'!$B$2="ready",""'),
    ]);
    expect(writes).toContainEqual(["setFormula", ["G10"], expect.stringContaining("SUM(G13:G)")]);
    expect(writes).toContainEqual(["setValue", ["A5"], "Group"]);
    expect(writes).toContainEqual(["setVerticalAlignment", ["A4:I7"], "middle"]);
    expect(writes).toContainEqual(["setValue", ["A6"], "Description"]);
    expect(writes).toContainEqual(["setValue", ["C6"], "Note"]);
    expect(writes).toContainEqual(["setValue", ["G6"], "Has Note"]);
    expect(writes).toContainEqual(["setValue", ["A7"], "Amount >="]);
    expect(writes).toContainEqual(["setValue", ["C7"], "Amount <="]);
    expect(writes).toContainEqual(["setValue", ["G7"], "Tag"]);
    expect(operations).toContainEqual(["merge", ["H7:I7"]]);
    expect(writes).toContainEqual(["setValue", ["H6"], false]);
    expect(writes).toContainEqual(["setNumberFormat", ["B6"], "@"]);
    expect(writes).toContainEqual(["setNumberFormat", ["D6:F6"], "@"]);
    for (const cell of ["B7", "D7"]) {
      expect(writes).toContainEqual(["setNumberFormat", [cell], "$#,##0.00;-$#,##0.00"]);
    }
    expect(writes).toContainEqual(["setBackground", ["A9:I10"], "#1F7A45"]);
    expect(conditionalRules).toEqual([
      {
        condition: ["greaterThan", 0],
        fontColor: "#15803D",
        ranges: [expect.objectContaining({ address: ["G13:G"] })],
      },
      {
        condition: ["lessThan", 0],
        fontColor: "#DC2626",
        ranges: [expect.objectContaining({ address: ["G13:G"] })],
      },
      {
        condition: ["formula", '=AND($A13="",$B13<>"")'],
        fontColor: "#6B7280",
        italic: true,
        ranges: [expect.objectContaining({ address: ["B13"] })],
      },
    ]);
    expect(reportRanges).toContainEqual(["G13:G"]);
    expect(writes).toContainEqual(["setHorizontalAlignment", ["G10"], "right"]);
    for (const range of ["A1:I2", "A12:I12", "A4", "C4", "A6", "D7"]) {
      expect(writes).toContainEqual(["setBackground", [range], expect.any(String)]);
    }
    expect(writes).toContainEqual(["setBackground", ["H7:I7"], "#DCFCE7"]);
    expect(operations).toContainEqual(["setFrozenRows", 0]);
    expect(operations).toContainEqual(["setFrozenRows", 12]);
    expect(operations).toContainEqual(["setFrozenColumns", 0]);
    expect(operations).toContainEqual(["setHiddenGridlines", true]);
    expect(operations).toContainEqual(["insertRowsAfter", 5005, 7]);
    expect(operations).toContainEqual(["applyRowBanding", ["A12:I"], "LIGHT_GREY", true, false]);
    expect(operations).toContainEqual(["setHeaderRowColor", "#164E63"]);
    expect(operations).toContainEqual(["setFirstRowColor", "#FFFFFF"]);
    expect(operations).toContainEqual(["setSecondRowColor", "#F1F5F9"]);
    expect(operations).toContainEqual(["insertRowsAfter", 251, 150]);
    expect(operations).toContainEqual(["merge", ["H5:I5"]]);
    expect(operations).not.toContainEqual(["merge", ["B6:C6"]]);
    expect(operations).toContainEqual(["merge", ["D6:F6"]]);
    expect(operations).toContainEqual(["setRowHeight", 1, 24]);
    expect(operations).toContainEqual(["setRowHeight", 2, 42]);
    for (const cell of ["B5", "D5", "F5", "H5:I5", "H7:I7"]) {
      expect(writes).toContainEqual(["setDataValidation", [cell]]);
    }
    expect(helperWrites).toContainEqual(["setValue", [1, 1], "Calculation"]);
    expect(helperWrites).toContainEqual(["setValue", [1, 2], "Value"]);
    for (const [index, header] of [
      "Group",
      "Category",
      "Institution",
      "Account",
      "Account ID",
      "Tag",
    ].entries()) {
      expect(helperWrites).toContainEqual(["setValue", [1, index + 4], header]);
    }
    for (const cell of ["D2", "E2", "F2", "G2", "I2"])
      expect(helperWrites).toContainEqual(["setFormula", [cell], expect.any(String)]);
    expect(
      helperWrites.some(
        ([method, address]) =>
          method === "setFormula" &&
          typeof address[0] === "string" &&
          /^[DEFGI]1$/.test(address[0]),
      ),
    ).toBe(false);
    expect(helperWrites).toContainEqual([
      "setValues",
      ["A2:B6"],
      [
        ["Criteria state", ""],
        ["Today", ""],
        ["Effective From", ""],
        ["Effective To", ""],
        ["Selected Account ID", ""],
      ],
    ]);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B2"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B3"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B4"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B5"),
    ).toBe(true);
    const fromBoundary = helperWrites.find(
      ([method, address]) => method === "setFormula" && address[0] === "B4",
    )?.[2];
    const toBoundary = helperWrites.find(
      ([method, address]) => method === "setFormula" && address[0] === "B5",
    )?.[2];
    expect(fromBoundary).toContain("'Transaction Tracker'!$B$4");
    expect(toBoundary).toContain("'Transaction Tracker'!$B$4");
    expect(fromBoundary).toContain("'Transaction Tracker'!$D$4");
    expect(toBoundary).toContain("'Transaction Tracker'!$F$4");
    expect(helperWrites).toContainEqual([
      "setFormula",
      ["B6"],
      expect.stringContaining("'Transaction Tracker'!H5"),
    ]);
    expect(helperWrites).toContainEqual(["setFontFamily", [1, 1, 251, 9], "Overpass"]);
    expect(helperWrites).toContainEqual(["setFontSize", [1, 1, 251, 9], 10]);
    expect(helperWrites).toContainEqual(["setFontColor", [1, 1, 251, 9], "#1F2937"]);
    expect(helperWrites).toContainEqual(["setBackground", ["A1:B1"], "#164E63"]);
    expect(helperWrites).toContainEqual(["setBackground", ["D1:I1"], "#164E63"]);
    expect(helperWrites).toContainEqual(["setVerticalAlignment", ["D1:I1"], "middle"]);
    expect(helperWrites).toContainEqual(["setWrap", ["D1:I1"], true]);

    helperWrites.length = 0;
    install(
      {
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "transaction-tracker",
            columns: Array.from({ length: 9 }, (_, index) => ({
              id: index === 0 ? "date" : `column-${index + 1}`,
              header: headers[index],
              widthPixels: 100,
              ...(index === 0 ? { numberFormat: "m/d/yyyy" } : {}),
            })),
            headerRow: 9,
            dataRows: { start: 10 },
            presentation: {
              frozenHeaderRows: 9,
              frozenColumns: 0,
              hiddenGridlines: false,
              rangeStyles: [],
            },
            internalSheets: [{ id: "calc-transaction-tracker" }],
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
          transactionColors: {
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
          },
        },
      },
      {
        createdTabs: ["transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
          categories: { getMaxRows: () => 401 },
        },
      },
    );
    expect(helperWrites).toEqual([]);

    writes.length = 0;
    helperWrites.length = 0;
    install(
      {
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "transaction-tracker",
            columns: Array.from({ length: 9 }, (_, index) => ({
              id: index === 0 ? "date" : `report-${index}`,
              header: headers[index],
              widthPixels: 100,
              ...(index === 0 ? { numberFormat: "m/d/yyyy" } : {}),
            })),
            headerRow: 9,
            dataRows: { start: 10 },
            presentation: { frozenHeaderRows: 9, frozenColumns: 0, hiddenGridlines: false },
            internalSheets: [
              {
                id: "calc-transaction-tracker",
                columns: Array.from({ length: 9 }, (_, index) => ({
                  id: `column-${index + 1}`,
                  header: [
                    "Calculation",
                    "Value",
                    undefined,
                    "Group",
                    "Category",
                    "Institution",
                    "Account",
                    "Account ID",
                    "Tag",
                  ][index],
                  widthPixels: 100,
                })),
                headerRow: 1,
                presentation: {
                  frozenHeaderRows: 0,
                  frozenColumns: 0,
                  hiddenGridlines: true,
                  rangeStyles: [],
                },
              },
            ],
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
          transactionColors: {
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
          },
        },
      },
      {
        createdTabs: ["calc-transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
          categories: { getMaxRows: () => 401 },
        },
      },
    );
    expect(writes).toEqual([]);
    expect(helperWrites.length).toBeGreaterThan(0);
  });
});
