import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

function formulaFunctionArgumentCount(formula: string, callStart: number): number {
  const open = formula.indexOf("(", callStart);
  let depth = 0;
  let insideString = false;
  let commas = 0;
  for (let index = open; index < formula.length; index += 1) {
    const character = formula[index];
    if (character === '"') insideString = !insideString;
    else if (!insideString && character === "(") depth += 1;
    else if (!insideString && character === ")") {
      depth -= 1;
      if (depth === 0) return commas + 1;
    } else if (!insideString && depth === 1 && character === ",") commas += 1;
  }
  throw new Error("Formula call is not closed.");
}

describe("Balance History Tracker report formula", () => {
  const globals = loadAppsScriptGlobals({}, [
    "ReportDateRangeFormulas.ts",
    "BalanceHistoryTrackerReportBootstrap.ts",
  ]);

  it("uses mapped history fields and chooses the latest entry per account and day", () => {
    const formula = globals.balanceHistoryTrackerFormula_ as (...ranges: string[]) => string;
    const value = formula(
      "date",
      "account",
      "institution",
      "class",
      "type",
      "balance",
      "id",
      "time",
    );
    expect(value).toContain("dates,date,account,account,institution,institution");
    expect(value).toContain("FILTER(source,mask)");
    expect(value).toContain("keep,MAP(positions");
    expect(value).toContain("INDEX(sorted,MAX(1,position-1),7)");
    expect(value).not.toContain("SORTN");
    expect(value).toContain("ROW(dates)");
    expect(value).toContain("'Calc:Balance History Tracker'!$B$2");
    expect(value).toContain("SORT(matched,1,TRUE,7,TRUE,8,FALSE,9,TRUE)");
    expect(value).toContain("keep,MAP(positions,LAMBDA(position");
    expect(value).toContain(")),matches,SUM(mask),IF(matches=0");
    expect(formulaFunctionArgumentCount(value, value.indexOf("MAP(dates"))).toBe(6);
    let depth = 0;
    let inString = false;
    for (const character of value) {
      if (character === '"') inString = !inString;
      else if (!inString && character === "(") depth += 1;
      else if (!inString && character === ")") depth -= 1;
    }
    expect(depth).toBe(0);
  });

  it("uses shared parameterized date boundary formulas", () => {
    const build = globals.reportDateBoundaryFormulas_ as (...args: string[]) => string[];
    const formulas = build("Balance History Tracker", "$B$2", "$B$3", "$B$4", "$B$5");
    expect(formulas[0]).toContain("Last 12 months");
    expect(formulas[0]).toContain("$B$4");
    expect(formulas[1]).toContain("$B$5");
    const choices = globals.reportTimeRangeChoices_ as () => string[];
    expect(choices()).toEqual([
      "Last 12 months",
      "Last month",
      "Last quarter",
      "Last year",
      "This month",
      "This quarter",
      "This year",
      "Custom",
      "All dates",
    ]);
  });

  it("applies selected report filters before choosing the latest daily balance", () => {
    const formula = globals.balanceHistoryTrackerFormula_ as (...ranges: string[]) => string;
    const value = formula(
      "date",
      "account",
      "institution",
      "class",
      "type",
      "balance",
      "id",
      "time",
    );
    expect(value).toContain("'Balance History Tracker'!$B$3");
    expect(value).toContain("'Balance History Tracker'!$D$3");
    expect(value).toContain("'Balance History Tracker'!$F$3");
    expect(value).toContain("'Balance History Tracker'!$B$4");
    expect(value).toContain("LOWER(cls)=LOWER(selectedClass)");
    expect(value).toContain("SORT(matched,1,TRUE,7,TRUE,8,FALSE,9,TRUE)");
  });

  it("installs the specified filter and frequency rows", () => {
    const writes: string[] = [];
    const rangeFor = (address: string) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setValue") writes.push(`${address}:${args[0]}`);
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
      requireValueInList: () => builder,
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
  });

  it("uses literal equality to recover the first spelling of wildcard choices", () => {
    const formulas = globals.balanceHistoryTrackerChoiceFormulas_ as () => [string, string][];
    const classChoices = formulas().find(([range]) => range === "D2")?.[1] ?? "";
    expect(classChoices).toContain("FILTER(values,ARRAYFORMULA(LOWER(values))=key)");
    expect(classChoices).not.toContain("MATCH(key,LOWER(values),0)");
    expect(classChoices).toContain("UNIQUE(ARRAYFORMULA(LOWER(values)))");
    expect(classChoices).toContain("ARRAYFORMULA(LOWER(values))=key");
  });

  it("vertically centers the title, criteria, and table header rows", () => {
    const alignments: string[] = [];
    const colors: string[] = [];
    const rowOperations: string[] = [];
    const rangeFor = (address: string) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setVerticalAlignment") alignments.push(`${address}:${args[0]}`);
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
    expect(alignments).not.toContain("A4:F4:middle");
    expect(alignments).not.toContain("A5:F6:middle");
    expect(colors).toContain("A7:F8:setBackground:#164E63");
    expect(colors).toContain("A7:F8:setFontColor:#FFFFFF");
    expect(rowOperations).toContain("auto:6:1");
    expect(rowOperations).not.toContain("height:6:30");
  });
});
