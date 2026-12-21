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
      "month",
      "quarter",
      "year",
      "week",
    );
    expect(value).toContain("dates,date,account,account,institution,institution");
    expect(value).toContain("FILTER(source,mask)");
    expect(value).toContain("keep,MAP(positions");
    expect(value).not.toContain("SORTN");
    expect(value).toContain("ROW(dates)");
    expect(value).toContain("'Calc:Balance History Tracker'!$B$2");
    expect(value).toContain("'Balance History Tracker'!$B$5");
    expect(value).toContain("SORT(matched,7,TRUE,1,FALSE,8,FALSE,9,TRUE)");
    expect(value).toContain(
      'periodIndex,SWITCH(frequency,"Daily",1,"Weekly",13,"Monthly",10,"Quarterly",11,"Annually",12)',
    );
    expect(value).toContain("INDEX(sorted,position,periodIndex)");
    expect(value).toContain("INDEX(sorted,MAX(1,position-1),periodIndex)");
    expect(value).not.toContain("accountPeriod");
    expect(value).not.toContain("DATE(YEAR(date)");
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

  it("keeps every LET call to a name/value pair list followed by a result", () => {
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
      "month",
      "quarter",
      "year",
      "week",
    );
    const letCalls = [...value.matchAll(/\bLET\(/g)];
    expect(letCalls.length).toBeGreaterThan(0);
    for (const call of letCalls) {
      expect(
        formulaFunctionArgumentCount(value, call.index ?? 0) % 2,
        value.slice(call.index ?? 0, (call.index ?? 0) + 220),
      ).toBe(1);
    }
    const mapCalls = [...value.matchAll(/\bMAP\(/g)];
    expect(mapCalls.map((call) => formulaFunctionArgumentCount(value, call.index ?? 0))).toEqual([
      6, 2,
    ]);
  });

  it("requires a frequency selection before the report is ready", () => {
    const formulas = globals.balanceHistoryTrackerHelperFormulas_ as () => string[];
    expect(formulas()[0]).toContain('\'Balance History Tracker\'!B5="","missing-frequency"');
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
      "month",
      "quarter",
      "year",
      "week",
    );
    expect(value).toContain("frequency,'Balance History Tracker'!$B$5");
    expect(value).not.toContain('frequency,IF(\'Balance History Tracker\'!$B$5="","Daily"');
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
      "month",
      "quarter",
      "year",
      "week",
    );
    expect(value).toContain("'Balance History Tracker'!$B$3");
    expect(value).toContain("'Balance History Tracker'!$D$3");
    expect(value).toContain("'Balance History Tracker'!$F$3");
    expect(value).toContain("'Balance History Tracker'!$B$4");
    expect(value).toContain("LOWER(cls)=LOWER(selectedClass)");
    expect(value).toContain("SORT(matched,7,TRUE,1,FALSE,8,FALSE,9,TRUE)");
    expect(value).toContain("frequency,'Balance History Tracker'!$B$5");
    expect(value).toContain(
      "HSTACK(dates,account,institution,class,type,balance,accountId,time,ARRAYFORMULA(ROW(dates)),month,quarter,year,week)",
    );
  });

  it("installs the specified filter and frequency rows", () => {
    const writes: string[] = [];
    const validations: string[][] = [];
    const formulas: Record<string, string> = {};
    const rangeFor = (address: string) =>
      new Proxy(
        {},
        {
          get:
            (_target, property) =>
            (...args: unknown[]) => {
              if (property === "setValue") writes.push(`${address}:${args[0]}`);
              if (property === "setFormula") formulas[address] = args[0] as string;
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
    expect(formulas.A6).not.toContain("For Custom");
    expect(formulas.A6).not.toContain("Add rows at the bottom");
    expect(formulas.A6).not.toContain("Matching balance entries are shown below.");
    expect(formulas.A6).toContain('IF(COUNT(A10:A)=0,"No matching balance entries.","")');
    expect(formulas.A10).toContain('COLUMN_REF("balance-history","week")');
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
