import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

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

  it("styles the report and calculation sheet for inspection", () => {
    const fontFamilies: string[] = [];
    const fontColors: string[] = [];
    const fontColorWrites: Array<{ range: unknown[]; color: string }> = [];
    const backgrounds: string[] = [];
    const fontWeights: string[] = [];
    const fontSizeWrites: Array<{ range: unknown[]; size: number }> = [];
    const verticalAlignmentWrites: Array<{ range: unknown[]; alignment: string }> = [];
    const horizontalAlignmentWrites: Array<{ range: unknown[]; alignment: string }> = [];
    const formulaWrites: string[] = [];
    let currentReportRange: unknown[] = [];
    let wrappedRanges = 0;
    const reportRange = {
      setValue: () => reportRange,
      setFormula: (formula: string) => {
        formulaWrites.push(formula);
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
    expect(formulaWrites.length).toBeGreaterThan(0);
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
    expect(reportRanges).toContainEqual([7, 1, 106, 4]);
    expect(reportRanges).toContainEqual([7, 6, 106, 4]);
    expect(fontWeights).toContain("bold");
    expect(wrappedRanges).toBe(2);
  });


});
