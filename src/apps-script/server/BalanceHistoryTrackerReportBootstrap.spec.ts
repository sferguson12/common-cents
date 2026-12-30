import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Balance History Tracker report bootstrap", () => {
  it("installs the Balances-style report banner, controls, and results in their new rows", () => {
    const writes: string[] = [];
    const formulaWrites: string[] = [];
    const validations: string[][] = [];
    const widths: Array<[number, number]> = [];
    const operations: string[] = [];
    const rangeFor = (address: string) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setValue") writes.push(`${address}:${args[0]}`);
              if (property === "setFormula") formulaWrites.push(address);
              if (property === "setDataValidation") operations.push(`validation:${address}`);
              if (property === "requireValueInList") validations.push(args[0] as string[]);
              return rangeFor(address);
            },
        },
      );
    const sheet = {
      getMaxRows: () => 5007,
      getMaxColumns: () => 6,
      getRange: (address: string | number) => rangeFor(String(address)),
      insertRowsAfter: (after: number, count: number) => operations.push(`rows:${after}:${count}`),
      setColumnWidth: (column: number, width: number) => widths.push([column, width]),
      setFrozenRows: () => undefined,
      setFrozenColumns: () => undefined,
      setHiddenGridlines: () => undefined,
      setRowHeight: () => undefined,
      autoResizeRows: () => undefined,
      insertImage: (...args: unknown[]) => {
        operations.push(`image:${args.slice(1).join(":")}`);
        const image = {
          setWidth: (width: number) => {
            operations.push(`imageWidth:${width}`);
            return image;
          },
          setHeight: (height: number) => {
            operations.push(`imageHeight:${height}`);
            return image;
          },
          setAltTextTitle: () => image,
          setAltTextDescription: () => image,
        };
        return image;
      },
    };
    const sourceSheet = { ...sheet, getMaxRows: () => 6000 };
    const builder = {
      requireValueInRange: () => builder,
      requireValueInList: (values: string[]) => {
        validations.push(values);
        return builder;
      },
      requireDate: () => builder,
      setAllowInvalid: () => builder,
      build: () => ({}),
    };
    const scriptGlobals = loadAppsScriptGlobals(
      {
        literalValue_: (value: string) => value,
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          newDataValidation: () => builder,
        },
        Utilities: { base64Decode: () => new Uint8Array([1]), newBlob: () => ({}) },
      },
      [
        "bootstrap/Presentation.ts",
        "ReportDateRangeFormulas.ts",
        "ReportLogo.ts",
        "BalanceHistoryTrackerReportBootstrap.ts",
      ],
    );
    const install = scriptGlobals.installBalanceHistoryTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    scriptGlobals.LOGO_PNG_BASE64 = "cG5n";
    install(
      {
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "balance-history-tracker",
            columns: [
              {
                id: "date",
                header: "Date",
                widthPixels: 111,
                horizontalAlignment: "left",
                numberFormat: "m/d/yyyy",
              },
              { id: "account", header: "Account", widthPixels: 200 },
              { id: "institution", header: "Institution", widthPixels: 150 },
              { id: "class", header: "Class", widthPixels: 100 },
              { id: "type", header: "Type", widthPixels: 100 },
              {
                id: "balance",
                header: "Balance",
                widthPixels: 160,
                horizontalAlignment: "right",
                numberFormat: "$#,##0.00;-$#,##0.00",
              },
            ],
            headerRow: 12,
            dataRows: { start: 13 },
            presentation: {
              frozenHeaderRows: 12,
              frozenColumns: 0,
              hiddenGridlines: true,
              banding: { range: "A12:F", header: true },
              rowHeights: [
                { rows: [1], heightPixels: 24 },
                { rows: [2], heightPixels: 42 },
                { rows: [3, 11], heightPixels: 10 },
                { rows: [4, 5, 6, 7, 12], heightPixels: 30 },
                { rows: [9], heightPixels: 24 },
                { rows: [10], heightPixels: 32 },
              ],
              rangeStyles: [
                { ranges: ["A1:F2"], background: "accentBackground", verticalAlignment: "middle" },
                {
                  ranges: ["A12:F12"],
                  background: "headerBackground",
                  verticalAlignment: "middle",
                },
                { ranges: ["A9:F10"], background: "secondaryAccentBackground" },
              ],
            },
            internalSheets: [
              {
                id: "calc-balance-history-tracker",
                columns: Array.from({ length: 8 }, (_, index) => ({
                  id: `column-${index + 1}`,
                  header: [
                    "Calculation",
                    "Value",
                    undefined,
                    "Class",
                    "Type",
                    "Institution",
                    "Account",
                    "Account ID",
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
        },
      },
      {
        createdTabs: ["balance-history-tracker", "calc-balance-history-tracker"],
        sheets: {
          "balance-history-tracker": sheet,
          "balance-history": sourceSheet,
          "calc-balance-history-tracker": sheet,
        },
      },
    );
    expect(writes).toContain("A2:Balance History Tracker");
    expect(writes).toContain("A4:Time range");
    expect(writes).toContain("C4:From");
    expect(writes).toContain("E4:To");
    expect(writes).toContain("A5:Account");
    expect(writes).toContain("C5:Class");
    expect(writes).toContain("E5:Type");
    expect(writes).toContain("A6:Institution");
    expect(writes).toContain("A7:Frequency");
    expect(writes).toContain("1:Class");
    expect(writes).toContain("1:Type");
    expect(writes).toContain("1:Institution");
    expect(writes).toContain("1:Account");
    expect(writes).toContain("1:Account ID");
    expect(formulaWrites).toContain("A1");
    expect(formulaWrites).toContain("A8");
    expect(formulaWrites).toContain("A9");
    expect(formulaWrites).toContain("A10");
    expect(formulaWrites).toContain("A13");
    expect(writes).toContain("F9:Average Balance");
    expect(writes).toContain("B7:Daily");
    expect(validations).toContainEqual(["Daily", "Weekly", "Monthly", "Quarterly", "Annually"]);
    expect(operations).toContain("validation:B4");
    expect(operations).toContain("validation:D4");
    expect(operations).toContain("validation:F4");
    expect(operations).toContain("validation:B7");
    expect(operations).toContain("rows:5007:1004");
    expect(operations).toContain("image:6:1:102:9");
    expect(operations).toContain("imageWidth:48");
    expect(operations).toContain("imageHeight:48");
    expect(widths).toContainEqual([1, 111]);
  });

  it("keeps the criteria and result headings visible and sizes the result grid", () => {
    const alignments: string[] = [];
    const colors: string[] = [];
    const rowOperations: string[] = [];
    const backgrounds: string[] = [];
    const rangeFor = (address: string) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setVerticalAlignment") alignments.push(`${address}:${args[0]}`);
              if (property === "setBackground") backgrounds.push(`${address}:${args[0]}`);
              if (property === "setBackground" || property === "setFontColor") {
                colors.push(`${address}:${String(property)}:${args[0]}`);
              }
              if (property === "applyRowBanding") return rangeFor(address);
              return rangeFor(address);
            },
        },
      );
    const sheet = {
      getMaxRows: () => 5007,
      getMaxColumns: () => 6,
      getRange: (address: string | number) => rangeFor(String(address)),
      insertRowsAfter: () => undefined,
      setColumnWidth: () => undefined,
      setFrozenRows: (rows: number) => rowOperations.push(`freeze:${rows}`),
      setFrozenColumns: () => undefined,
      setHiddenGridlines: () => undefined,
      setRowHeight: (row: number, height: number) => rowOperations.push(`height:${row}:${height}`),
      autoResizeRows: (startRow: number, numRows: number) =>
        rowOperations.push(`auto:${startRow}:${numRows}`),
      insertImage: () => {
        const image = {
          setWidth: () => image,
          setHeight: () => image,
          setAltTextTitle: () => image,
          setAltTextDescription: () => image,
        };
        return image;
      },
    };
    const builder = {
      requireValueInList: () => builder,
      requireValueInRange: () => builder,
      requireDate: () => builder,
      setAllowInvalid: () => builder,
      build: () => ({}),
    };
    const scriptGlobals = loadAppsScriptGlobals(
      {
        literalValue_: (value: string) => value,
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          newDataValidation: () => builder,
        },
        Utilities: { base64Decode: () => new Uint8Array([1]), newBlob: () => ({}) },
      },
      [
        "bootstrap/Presentation.ts",
        "ReportDateRangeFormulas.ts",
        "ReportLogo.ts",
        "BalanceHistoryTrackerReportBootstrap.ts",
      ],
    );
    const install = scriptGlobals.installBalanceHistoryTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    scriptGlobals.LOGO_PNG_BASE64 = "cG5n";
    install(
      {
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "balance-history-tracker",
            columns: Array.from({ length: 6 }, (_, index) => ({
              id: ["date", "account", "institution", "class", "type", "balance"][index],
              header: ["Date", "Account", "Institution", "Class", "Type", "Balance"][index],
              widthPixels: 100,
              ...(index === 0 ? { numberFormat: "m/d/yyyy" } : {}),
            })),
            headerRow: 12,
            dataRows: { start: 13 },
            presentation: {
              frozenHeaderRows: 12,
              frozenColumns: 0,
              hiddenGridlines: true,
              banding: { range: "A12:F", header: true },
              rowHeights: [
                { rows: [1], heightPixels: 24 },
                { rows: [2], heightPixels: 42 },
                { rows: [3, 11], heightPixels: 10 },
                { rows: [4, 5, 6, 7, 12], heightPixels: 30 },
                { rows: [9], heightPixels: 24 },
                { rows: [10], heightPixels: 32 },
              ],
              rangeStyles: [
                { ranges: ["A1:F2"], background: "accentBackground", verticalAlignment: "middle" },
                {
                  ranges: ["A12:F12"],
                  background: "headerBackground",
                  verticalAlignment: "middle",
                },
                { ranges: ["A9:F10"], background: "secondaryAccentBackground" },
              ],
            },
            internalSheets: [
              {
                id: "calc-balance-history-tracker",
                columns: Array.from({ length: 8 }, (_, index) => ({
                  id: `column-${index + 1}`,
                  header: [
                    "Calculation",
                    "Value",
                    undefined,
                    "Class",
                    "Type",
                    "Institution",
                    "Account",
                    "Account ID",
                  ][index],
                  widthPixels: 100,
                })),
                headerRow: 1,
                presentation: {
                  frozenHeaderRows: 0,
                  frozenColumns: 0,
                  hiddenGridlines: true,
                  rangeStyles: [{ ranges: ["A1:B1", "D1:H1"], background: "headerBackground" }],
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
          secondaryAccentBackground: "#1F7A45",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
          rowColors: ["#FFFFFF", "#F1F5F9"],
        },
      },
      {
        createdTabs: ["balance-history-tracker", "calc-balance-history-tracker"],
        sheets: {
          "balance-history-tracker": sheet,
          "balance-history": sheet,
          "calc-balance-history-tracker": sheet,
        },
      },
    );
    expect(alignments).toContain("A1:F2:middle");
    expect(alignments).toContain("A4:F7:middle");
    expect(alignments).toContain("A12:F12:middle");
    expect(backgrounds).toContain("A1:F2:#166534");
    expect(backgrounds).toContain("A12:F12:#164E63");
    expect(backgrounds).toContain("A9:F10:#1F7A45");
    expect(rowOperations).toContain("auto:8:1");
    expect(rowOperations).not.toContain("height:8:30");
    expect(rowOperations).toContain("freeze:12");
  });
});
