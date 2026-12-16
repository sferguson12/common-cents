import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

const conditionalRuleBuilder = {
  whenFormulaSatisfied: () => conditionalRuleBuilder,
  setBackground: () => conditionalRuleBuilder,
  setFontColor: () => conditionalRuleBuilder,
  setBold: (value: boolean) => {
    conditionalBoldValues.push(value);
    return conditionalRuleBuilder;
  },
  setRanges: () => conditionalRuleBuilder,
  build: () => ({}),
};
const conditionalBoldValues: boolean[] = [];

describe("Balances report bootstrap formulas", () => {
  const globals = loadAppsScriptGlobals(
    { SpreadsheetApp: { newConditionalFormatRule: () => conditionalRuleBuilder } },
    ["BalancesReportBootstrap.ts"],
  );

  it("builds error-visible account and panel formulas with balanced syntax", () => {
    const makeAccountFormula = globals.balancesAccountCalculationFormula_ as (
      ...args: string[]
    ) => string;
    const makePanelFormula = globals.groupedBalancePanelFormula_ as (
      data: string,
      className: "Asset" | "Liability",
    ) => string;
    const formulas = [
      makeAccountFormula(
        "accounts",
        "names",
        "classes",
        "groups",
        "visibility",
        "sources",
        "historyIds",
        "dates",
        "balances",
      ),
      makePanelFormula("'Calc:Balances'!A2:G", "Asset"),
    ];
    for (const formula of formulas) {
      expect(formula.startsWith("=")).toBe(true);
      expect(formula).not.toContain("IFERROR");
      expect(formula.match(/\(/g)?.length).toBe(formula.match(/\)/g)?.length);
    }
    expect(formulas[0]).toContain("XLOOKUP(id,$M$2:$M,$N$2:$N,0)");
    expect(formulas[0]).not.toContain("IFNA(VLOOKUP");
    expect(formulas[0]).toContain(
      'MAP(accounts,visibility,LAMBDA(id,shown,IF(AND(id<>"",shown="Show",COUNTIF(historyIds,id)>0),1,0)))',
    );
    expect(formulas[0]).not.toContain("COUNTIF(historyIds,accounts)");
    expect(formulas[1]).toContain("SUMPRODUCT(--ISERROR('Calc:Balances'!A2:G))>0");
    expect(formulas[1]).not.toContain("SUM(N(ISERROR(");
    expect(formulas[1]).toContain("SUM(FILTER(CHOOSECOLS(rows,3),CHOOSECOLS(rows,5)=g))");
    expect(formulas[1]).not.toContain("SUMIF(CHOOSECOLS(rows");
    expect(formulas[1]).toContain('MAP(groups,LAMBDA(g,"Updated"))');
    expect(formulas[1]).toContain('IF(updated=TODAY(),"today"');
    expect(formulas[1]).toContain('" day ago"');
    expect(formulas[1]).toContain('" days ago"');
    expect(formulas[1]).toContain("spacerRows");
    expect(formulas[1]).toContain('g&CHAR(1)&"1"&CHAR(1)&account');
    expect(formulas[1]).toContain("SORT(VSTACK(groupRows,accountRows,spacerRows),6,TRUE)");
    expect(formulas[0]).toContain("SUM(eligible)=0");
    expect(formulas[1]).not.toContain("REDUCE(");
    expect(formulas[1]).toContain("SORT(VSTACK(");
  });

  it("styles the report and calculation sheet for inspection", () => {
    const fontFamilies: string[] = [];
    const fontColors: string[] = [];
    const backgrounds: string[] = [];
    const fontWeights: string[] = [];
    const formulaWrites: Array<{ range: unknown[]; formula: string }> = [];
    let currentReportRange: unknown[] = [];
    let wrappedRanges = 0;
    const reportRange = {
      setValue: () => reportRange,
      setFormula: (formula: string) => {
        formulaWrites.push({ range: currentReportRange, formula });
        return reportRange;
      },
      setNumberFormat: () => reportRange,
      setBackground: (value: string) => {
        backgrounds.push(value);
        return reportRange;
      },
      setFontWeight: (value: string) => {
        fontWeights.push(value);
        return reportRange;
      },
      setFontColor: (value: string) => {
        fontColors.push(value);
        return reportRange;
      },
      setFontFamily: (value: string) => {
        fontFamilies.push(value);
        return reportRange;
      },
      setFontSize: () => reportRange,
      setHorizontalAlignment: () => reportRange,
      setWrap: () => {
        wrappedRanges += 1;
        return reportRange;
      },
      setValues: () => reportRange,
    };
    const reportSheet = {
      getRange: (...args: unknown[]) => {
        reportRanges.push(args);
        currentReportRange = args;
        return reportRange;
      },
      getMaxRows: () => 110,
      getMaxColumns: () => 9,
      setColumnWidth: () => undefined,
      setFrozenRows: (value: number) => frozenRows.push(value),
      setHiddenGridlines: (value: boolean) => hiddenGridlines.push(value),
      setConditionalFormatRules: (rules: unknown[]) => conditionalRules.push(rules),
    };
    const calculationSheet = {
      ...reportSheet,
      getRange: (...args: unknown[]) => {
        calculationRanges.push(args);
        return reportRange;
      },
      getMaxRows: () => 1000,
      getMaxColumns: () => 14,
      setFrozenRows: () => undefined,
      setHiddenGridlines: () => undefined,
      setConditionalFormatRules: () => undefined,
      hideSheet: () => undefined,
    };
    const reportRanges: unknown[][] = [];
    const calculationRanges: unknown[][] = [];
    const frozenRows: number[] = [];
    const hiddenGridlines: boolean[] = [];
    const conditionalRules: unknown[][] = [];
    const install = globals.installBalancesReport_ as (
      definition: {
        presentation: {
          fontFamily: string;
          fontSize: number;
          textColor: string;
          headerBackground: string;
          headerTextColor: string;
        };
        reports: Array<{ id: string; internalSheets: Array<{ id: string }> }>;
      },
      plan: { createdTabs: string[]; sheets: Record<string, object> },
    ) => void;

    install(
      {
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
        },
        reports: [{ id: "balances", internalSheets: [{ id: "calc-balances" }] }],
      },
      {
        createdTabs: ["balances"],
        sheets: { balances: reportSheet, "calc-balances": calculationSheet },
      },
    );

    expect(reportRanges).not.toContainEqual(["A4:D4"]);
    expect(reportRanges).not.toContainEqual(["F4:I4"]);
    expect(reportRanges).toContainEqual(["A3:D3"]);
    expect(reportRanges).toContainEqual(["F3:I3"]);
    expect(reportRanges).not.toContainEqual(["A3:I3"]);
    expect(reportRanges).toContainEqual(["A5"]);
    expect(reportRanges).toContainEqual(["F5"]);
    expect(formulaWrites).toContainEqual({ range: ["H1"], formula: "=C3-H3" });
    expect(formulaWrites).toContainEqual({ range: ["I1"], formula: "=D3-I3" });
    expect(formulaWrites).not.toContainEqual({ range: ["C1"], formula: "=C3-H3" });
    expect(frozenRows).toEqual([0]);
    expect(hiddenGridlines).toEqual([true]);
    expect(calculationRanges).toContainEqual([1, 1, 1000, 14]);
    expect(conditionalRules).toHaveLength(1);
    expect(conditionalBoldValues).toEqual([true, true]);
    expect(fontFamilies).toEqual(["Overpass", "Overpass"]);
    expect(fontColors).toContain("#FFFFFF");
    expect(backgrounds).toContain("#164E63");
    expect(backgrounds).toContain("#166534");
    expect(fontWeights).toContain("bold");
    expect(wrappedRanges).toBe(3);
  });

  it("calls the custom function with a direct helper range reference", () => {
    const formulaBuilder = globals.balancesTransactionAdjustmentFormula_ as () => string;
    expect(formulaBuilder()).toBe("=BALANCE_ADJUSTMENTS(J2:L)");
  });

  it("spills relevant Manual Plaid rows into the directly referenced helper range", () => {
    const formulaBuilder = globals.balancesTransactionRowsFormula_ as (...args: string[]) => string;
    const formula = formulaBuilder(
      "txIds",
      "amounts",
      "metadata",
      "txSources",
      "accountIds",
      "accountSources",
      "visibility",
    );

    expect(formula).toContain('txSources="Manual"');
    expect(formula).toContain('accountSources="Plaid"');
    expect(formula).toContain("VSTACK");
    expect(formula).not.toContain("BALANCE_ADJUSTMENTS");
    expect(formula).not.toMatch(/(?:1000|10000|100000)/);
    expect(formula.match(/\(/g)?.length).toBe(formula.match(/\)/g)?.length);
  });
});
