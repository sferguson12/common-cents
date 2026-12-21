import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Balance History Tracker report bootstrap", () => {
  it("installs the specified filter and frequency rows", () => {
    const writes: string[] = [];
    const formulaWrites: string[] = [];
    const validations: string[][] = [];
    const widths: Array<[number, number]> = [];
    const rangeFor = (address: string) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setValue") writes.push(`${address}:${args[0]}`);
              if (property === "setFormula") formulaWrites.push(address);
              if (property === "requireValueInList") validations.push(args[0] as string[]);
              return rangeFor(address);
            },
        },
      );
    const sheet = {
      getMaxRows: () => 5007,
      getMaxColumns: () => 6,
      getRange: (address: string | number) => rangeFor(String(address)),
      insertRowsAfter: () => undefined,
      setColumnWidth: (column: number, width: number) => widths.push([column, width]),
      setFrozenRows: () => undefined,
      setFrozenColumns: () => undefined,
      setHiddenGridlines: () => undefined,
      setRowHeight: () => undefined,
      autoResizeRows: () => undefined,
    };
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
      },
      [
        "bootstrap/Presentation.ts",
        "ReportDateRangeFormulas.ts",
        "BalanceHistoryTrackerReportBootstrap.ts",
      ],
    );
    const install = scriptGlobals.installBalanceHistoryTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    install(
      {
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
            headerRow: 9,
            dataRows: { start: 10 },
            presentation: {
              frozenHeaderRows: 9,
              frozenColumns: 0,
              hiddenGridlines: false,
              banding: { range: "A9:F", header: true },
              rowHeights: [{ rows: [1, 2, 3, 4, 5, 7, 8, 9], heightPixels: 30 }],
              rangeStyles: [
                { ranges: ["A1:F1"], background: "accentBackground", verticalAlignment: "middle" },
                { ranges: ["A9:F9"], background: "headerBackground", verticalAlignment: "middle" },
                { ranges: ["A7:F8"], background: "headerBackground" },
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
          "balance-history": sheet,
          "calc-balance-history-tracker": sheet,
        },
      },
    );
    expect(writes).toContain("A3:Account");
    expect(writes).toContain("C3:Class");
    expect(writes).toContain("E3:Type");
    expect(writes).toContain("A4:Institution");
    expect(writes).toContain("A5:Frequency");
    expect(writes).toContain("1:Class");
    expect(writes).toContain("1:Type");
    expect(writes).toContain("1:Institution");
    expect(writes).toContain("1:Account");
    expect(writes).toContain("1:Account ID");
    expect(formulaWrites).not.toContain("D1");
    expect(formulaWrites).not.toContain("E1");
    expect(formulaWrites).not.toContain("F1");
    expect(formulaWrites).not.toContain("G1");
    expect(formulaWrites).not.toContain("H1");
    expect(writes).toContain("B5:Daily");
    expect(validations).toContainEqual(["Daily", "Weekly", "Monthly", "Quarterly", "Annually"]);
    expect(widths).toContainEqual([1, 111]);
  });

  it("vertically centers the title, criteria, and table header rows", () => {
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
      setFrozenRows: () => undefined,
      setFrozenColumns: () => undefined,
      setHiddenGridlines: () => undefined,
      setRowHeight: (row: number, height: number) => rowOperations.push(`height:${row}:${height}`),
      autoResizeRows: (startRow: number, numRows: number) =>
        rowOperations.push(`auto:${startRow}:${numRows}`),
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
      },
      [
        "bootstrap/Presentation.ts",
        "ReportDateRangeFormulas.ts",
        "BalanceHistoryTrackerReportBootstrap.ts",
      ],
    );
    const install = scriptGlobals.installBalanceHistoryTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    install(
      {
        reports: [
          {
            id: "balance-history-tracker",
            columns: Array.from({ length: 6 }, (_, index) => ({
              id: ["date", "account", "institution", "class", "type", "balance"][index],
              header: ["Date", "Account", "Institution", "Class", "Type", "Balance"][index],
              widthPixels: 100,
              ...(index === 0 ? { numberFormat: "m/d/yyyy" } : {}),
            })),
            headerRow: 9,
            dataRows: { start: 10 },
            presentation: {
              frozenHeaderRows: 9,
              frozenColumns: 0,
              hiddenGridlines: false,
              banding: { range: "A9:F", header: true },
              rowHeights: [{ rows: [1, 2, 3, 4, 5, 7, 8, 9], heightPixels: 30 }],
              rangeStyles: [
                { ranges: ["A1:F1"], background: "accentBackground", verticalAlignment: "middle" },
                { ranges: ["A9:F9"], background: "headerBackground", verticalAlignment: "middle" },
                { ranges: ["A7:F8"], background: "headerBackground" },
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
    expect(alignments).toContain("A1:F1:middle");
    expect(alignments).toContain("A9:F9:middle");
    expect(backgrounds).toContain("A1:F1:#166534");
    expect(backgrounds).toContain("A9:F9:#164E63");
    expect(backgrounds).toContain("A7:F8:#164E63");
    expect(backgrounds).toContain("A1:B1:#164E63");
    expect(backgrounds).toContain("D1:H1:#164E63");
    expect(rowOperations).toContain("auto:6:1");
    expect(rowOperations).not.toContain("height:6:30");
  });
});
