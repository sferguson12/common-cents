import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

const source = readFileSync(new URL("./BalancesReportBootstrap.ts", import.meta.url), "utf8");

const conditionalRuleBuilder = {
  whenFormulaSatisfied: () => conditionalRuleBuilder,
  whenNumberGreaterThan: () => conditionalRuleBuilder,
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
    {
      SpreadsheetApp: {
        BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
        newConditionalFormatRule: () => conditionalRuleBuilder,
      },
    },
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
    expect(formulas[0]).toContain("XLOOKUP(id,$J$2:$J,$K$2:$K,0)");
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
    expect(formulas[1]).toContain("IF(updated=TODAY(),0,TODAY()-updated)");
    expect(formulas[1]).not.toContain('" days ago"');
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
    const fontColorWrites: Array<{ range: unknown[]; color: string }> = [];
    const backgrounds: string[] = [];
    const fontWeights: string[] = [];
    const fontSizeWrites: Array<{ range: unknown[]; size: number }> = [];
    const verticalAlignmentWrites: Array<{ range: unknown[]; alignment: string }> = [];
    const horizontalAlignmentWrites: Array<{ range: unknown[]; alignment: string }> = [];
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
        fontColorWrites.push({ range: currentReportRange, color: value });
        return reportRange;
      },
      setFontFamily: (value: string) => {
        fontFamilies.push(value);
        return reportRange;
      },
      setFontSize: (size: number) => {
        fontSizeWrites.push({ range: currentReportRange, size });
        return reportRange;
      },
      setHorizontalAlignment: (alignment: string) => {
        horizontalAlignmentWrites.push({ range: currentReportRange, alignment });
        return reportRange;
      },
      setVerticalAlignment: (alignment: string) => {
        verticalAlignmentWrites.push({ range: currentReportRange, alignment });
        return reportRange;
      },
      setWrap: () => {
        wrappedRanges += 1;
        return reportRange;
      },
      setValues: () => reportRange,
      applyRowBanding: (...args: unknown[]) => {
        bandingCalls.push({ range: currentReportRange, args });
        return bandingRange;
      },
    };
    const bandingRange = {
      setFirstRowColor: (color: string) => {
        bandingColors.push(color);
        return bandingRange;
      },
      setSecondRowColor: (color: string) => {
        bandingColors.push(color);
        return bandingRange;
      },
    };
    const bandingCalls: Array<{ range: unknown[]; args: unknown[] }> = [];
    const bandingColors: string[] = [];
    const reportSheet = {
      getRange: (...args: unknown[]) => {
        reportRanges.push(args);
        currentReportRange = args;
        return reportRange;
      },
      getMaxRows: () => 112,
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
        currentReportRange = args;
        return reportRange;
      },
      getMaxRows: () => 51,
      getMaxColumns: () => 11,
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
          accentBackground: string;
          headerBackground: string;
          headerTextColor: string;
          rowColors: string[];
        };
        reports: Array<{ id: string; columns: number; internalSheets: Array<{ id: string }> }>;
      },
      plan: { createdTabs: string[]; sheets: Record<string, object> },
    ) => void;

    install(
      {
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#14532D",
          headerBackground: "#164E63",
          headerTextColor: "#FDFDFD",
          rowColors: ["#FFFFFF", "#F1F5F9"],
        },
        reports: [{ id: "balances", columns: 9, internalSheets: [{ id: "calc-balances" }] }],
      },
      {
        createdTabs: ["balances"],
        sheets: { balances: reportSheet, "calc-balances": calculationSheet },
      },
    );

    expect(reportRanges).toContainEqual(["A4:D5"]);
    expect(reportRanges).toContainEqual(["F4:I5"]);
    expect(bandingCalls).toContainEqual({
      range: [8, 1, 105, 9],
      args: ["LIGHT_GREY", false, false],
    });
    expect(bandingColors).toEqual(["#FFFFFF", "#F1F5F9"]);
    expect(reportRanges).not.toContainEqual(["A3:D3"]);
    expect(reportRanges).not.toContainEqual(["F3:I3"]);
    expect(reportRanges).not.toContainEqual(["A3:I3"]);
    expect(reportRanges).toContainEqual(["A7"]);
    expect(reportRanges).toContainEqual(["F7"]);
    expect(formulaWrites).toContainEqual({ range: ["H2"], formula: "=C$5-H$5" });
    expect(formulaWrites).toContainEqual({ range: ["I2"], formula: "=D$5-I$5" });
    expect(formulaWrites).toContainEqual({
      range: ["C5"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!F2:F)",
    });
    expect(formulaWrites).toContainEqual({
      range: ["D5"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!G2:G)",
    });
    expect(formulaWrites).toContainEqual({
      range: ["H5"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!F2:F)",
    });
    expect(formulaWrites).toContainEqual({
      range: ["I5"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!G2:G)",
    });
    expect(formulaWrites).not.toContainEqual({ range: ["C1"], formula: "=C3-H3" });
    expect(frozenRows).toEqual([0]);
    expect(hiddenGridlines).toEqual([true]);
    expect(calculationRanges).toContainEqual([1, 1, 51, 11]);
    expect(conditionalRules).toHaveLength(1);
    expect(conditionalBoldValues).toEqual([true, true]);
    expect(fontFamilies).toEqual(["Overpass", "Overpass"]);
    expect(fontColors).toContain("#FDFDFD");
    expect(fontColorWrites).toContainEqual({ range: ["A1:I2"], color: "#FDFDFD" });
    expect(fontSizeWrites).toContainEqual({ range: ["A1:I2"], size: 11 });
    expect(fontSizeWrites).toContainEqual({ range: ["A4:D5"], size: 11 });
    expect(fontSizeWrites).toContainEqual({ range: ["F4:I5"], size: 11 });
    expect(fontSizeWrites).toContainEqual({ range: ["A1:G1"], size: 11 });
    expect(fontSizeWrites).toContainEqual({ range: ["J1:K1"], size: 11 });
    expect(verticalAlignmentWrites).toContainEqual({ range: ["A1:I2"], alignment: "middle" });
    expect(verticalAlignmentWrites).toContainEqual({ range: ["A4:D5"], alignment: "middle" });
    expect(verticalAlignmentWrites).toContainEqual({ range: ["F4:I5"], alignment: "middle" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["H1:I1"], alignment: "center" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["C4:D4"], alignment: "center" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["H4:I4"], alignment: "center" });
    expect(verticalAlignmentWrites).toContainEqual({ range: ["A1:G1"], alignment: "middle" });
    expect(verticalAlignmentWrites).toContainEqual({ range: ["J1:K1"], alignment: "middle" });
    expect(backgrounds).toContain("#164E63");
    expect(backgrounds).toContain("#14532D");
    expect(reportRanges).toContainEqual(["B7:B"]);
    expect(reportRanges).toContainEqual(["G7:G"]);
    expect(source).toContain('=AND($A7<>"",$B7="Updated")');
    expect(source).toContain('=AND($F7<>"",$G7="Updated")');
    expect(reportRanges).toContainEqual([7, 1, 106, 4]);
    expect(reportRanges).toContainEqual([7, 6, 106, 4]);
    expect(source).toContain(".whenNumberGreaterThan(5)");
    expect(source).toContain('[<1]"today";[=1]0" day ago";0" days ago"');
    expect(fontWeights).toContain("bold");
    expect(wrappedRanges).toBe(2);
  });

  it("passes mapped transaction and account columns directly for per-account aggregation", () => {
    const formulaBuilder = globals.balancesTransactionAdjustmentFormula_ as (
      ...args: string[]
    ) => string;
    expect(
      formulaBuilder(
        "txIds",
        "txSources",
        "amounts",
        "metadata",
        "accountIds",
        "accountSources",
        "visibility",
      ),
    ).toBe(
      "=BALANCE_ADJUSTMENTS(txIds,txSources,amounts,metadata,accountIds,accountSources,visibility)",
    );
  });
});
