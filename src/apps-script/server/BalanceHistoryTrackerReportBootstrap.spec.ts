import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Balance History Tracker report bootstrap", () => {
  const globals = loadAppsScriptGlobals({}, [
    "ReportDateRangeFormulas.ts",
    "BalanceHistoryTrackerReportBootstrap.ts",
  ]);

  it("installs the specified filter and frequency rows", () => {
    const writes: string[] = [];
    const validations: string[][] = [];
    const rangeFor = (address: string) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setValue") writes.push(`${address}:${args[0]}`);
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
      setColumnWidth: () => undefined,
      setFrozenRows: () => undefined,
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
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          newDataValidation: () => builder,
        },
      },
      ["ReportDateRangeFormulas.ts", "BalanceHistoryTrackerReportBootstrap.ts"],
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
            columns: 6,
            internalSheets: [{ id: "calc-balance-history-tracker" }],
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
    expect(writes).toContain("B5:Daily");
    expect(validations).toContainEqual(["Daily", "Weekly", "Monthly", "Quarterly", "Annually"]);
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
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          newDataValidation: () => builder,
        },
      },
      ["ReportDateRangeFormulas.ts", "BalanceHistoryTrackerReportBootstrap.ts"],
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
            columns: 6,
            internalSheets: [{ id: "calc-balance-history-tracker" }],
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
    expect(alignments).toContain("A1:F5:middle");
    expect(alignments).toContain("A9:F9:middle");
    expect(backgrounds).toContain("A1:B1:#164E63");
    expect(backgrounds).toContain("D1:H1:#164E63");
    expect(alignments).not.toContain("A4:F4:middle");
    expect(alignments).not.toContain("A5:F6:middle");
    expect(colors).toContain("A7:F8:setBackground:#164E63");
    expect(colors).toContain("A7:F8:setFontColor:#FFFFFF");
    expect(rowOperations).toContain("auto:6:1");
    expect(rowOperations).not.toContain("height:6:30");
  });
});
