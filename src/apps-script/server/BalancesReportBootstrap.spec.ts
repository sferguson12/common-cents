import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

const conditionalRuleBuilder = {
  whenFormulaSatisfied: () => conditionalRuleBuilder,
  whenNumberGreaterThan: () => conditionalRuleBuilder,
  setBackground: (value: string) => {
    conditionalBackgrounds.push(value);
    return conditionalRuleBuilder;
  },
  setFontColor: (value: string) => {
    conditionalFontColors.push(value);
    return conditionalRuleBuilder;
  },
  setBold: (value: boolean) => {
    conditionalBoldValues.push(value);
    return conditionalRuleBuilder;
  },
  setRanges: () => conditionalRuleBuilder,
  build: () => ({}),
};
const conditionalBoldValues: boolean[] = [];
const conditionalBackgrounds: string[] = [];
const conditionalFontColors: string[] = [];

describe("Balances report bootstrap formulas", () => {
  const globals = loadAppsScriptGlobals(
    {
      literalValue_: (value: string) => value,
      SpreadsheetApp: {
        BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
        newConditionalFormatRule: () => conditionalRuleBuilder,
      },
    },
    ["bootstrap/Presentation.ts", "BalancesReportBootstrap.ts"],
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
      setHeaderRowColor: (color: string) => {
        bandingColors.push(color);
        return bandingRange;
      },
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
      setFrozenColumns: () => undefined,
      setRowHeight: () => undefined,
      setHiddenGridlines: (value: boolean) => hiddenGridlines.push(value),
      hideColumns: (column: number) => columnVisibilityWrites.push(["hide", column]),
      showColumns: (column: number) => columnVisibilityWrites.push(["show", column]),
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
      getMaxColumns: () => 10,
      setFrozenRows: () => undefined,
      setFrozenColumns: () => undefined,
      setRowHeight: () => undefined,
      setHiddenGridlines: () => undefined,
      setConditionalFormatRules: () => undefined,
      hideSheet: () => undefined,
    };
    const reportRanges: unknown[][] = [];
    const calculationRanges: unknown[][] = [];
    const frozenRows: number[] = [];
    const hiddenGridlines: boolean[] = [];
    const columnVisibilityWrites: Array<["hide" | "show", number]> = [];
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
        reports: Array<{
          id: string;
          rows: number;
          columns: Array<Record<string, unknown>>;
          hiddenColumns?: string[];
          dataRows: { start: number };
          presentation: Record<string, unknown>;
          internalSheets: Array<{
            id: string;
            rows: number;
            columns: Array<Record<string, unknown>>;
            hiddenColumns?: string[];
            headerRow: number;
            presentation: Record<string, unknown>;
          }>;
        }>;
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
        reports: [
          {
            id: "balances",
            rows: 112,
            columns: Array.from({ length: 9 }, (_, index) => ({
              id: `report-${index}`,
              widthPixels: 100,
            })),
            hiddenColumns: ["report-8"],
            dataRows: { start: 7 },
            presentation: {
              frozenHeaderRows: 0,
              frozenColumns: 0,
              hiddenGridlines: true,
              headerBackground: "#0F766E",
              headerTextColor: "#E0F2FE",
              banding: { range: "A8:I", header: false },
              rangeStyles: [
                {
                  ranges: ["A1:I2"],
                  background: "accentBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                  verticalAlignment: "middle",
                },
                {
                  ranges: ["A4:D5", "F4:I5"],
                  background: "headerBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                  verticalAlignment: "middle",
                },
                { ranges: ["H1:I1", "C4:D4", "H4:I4"], horizontalAlignment: "center" },
              ],
            },
            internalSheets: [
              {
                id: "calc-balances",
                rows: 51,
                headerRow: 1,
                columns: Array.from({ length: 11 }, (_, index) => ({
                  id: `helper-${index}`,
                  ...(index < 7
                    ? { header: `Header ${index}` }
                    : index > 8
                      ? { header: `Header ${index}` }
                      : {}),
                })),
                hiddenColumns: ["helper-10"],
                presentation: {
                  frozenHeaderRows: 0,
                  frozenColumns: 0,
                  hiddenGridlines: true,
                  rangeStyles: [
                    {
                      ranges: ["A1:G1", "I1:J1"],
                      background: "headerBackground",
                      fontColor: "headerTextColor",
                      fontSize: 11,
                      fontWeight: "bold",
                      verticalAlignment: "middle",
                      wrap: true,
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
      {
        createdTabs: ["balances", "calc-balances"],
        sheets: { balances: reportSheet, "calc-balances": calculationSheet },
      },
    );

    expect(reportRanges).toContainEqual(["A4:D5"]);
    expect(reportRanges).toContainEqual(["F4:I5"]);
    expect(bandingCalls).toContainEqual({
      range: ["A8:I"],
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
    expect(columnVisibilityWrites).toContainEqual(["hide", 9]);
    expect(columnVisibilityWrites).toContainEqual(["hide", 11]);
    expect(calculationRanges).toContainEqual([1, 1, 1, 7]);
    expect(calculationRanges).toContainEqual([1, 10, 1, 2]);
    expect(conditionalRules).toHaveLength(1);
    expect(conditionalBackgrounds).toContain("#0F766E");
    expect(conditionalFontColors).toContain("#E0F2FE");
    expect(conditionalBoldValues).toEqual([true, true]);
    expect(fontFamilies).toEqual(["Overpass", "Overpass"]);
    expect(fontColors).toContain("#FDFDFD");
    expect(fontColorWrites).toContainEqual({ range: ["A1:I2"], color: "#E0F2FE" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["H1:I1"], alignment: "center" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["C4:D4"], alignment: "center" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["H4:I4"], alignment: "center" });
    expect(backgrounds).toContain("#0F766E");
    expect(backgrounds).toContain("#14532D");
    expect(reportRanges).toContainEqual(["B7:B"]);
    expect(reportRanges).toContainEqual(["G7:G"]);
    expect(reportRanges).toContainEqual([7, 1, 106, 4]);
    expect(reportRanges).toContainEqual([7, 6, 106, 4]);
    expect(fontWeights).toContain("bold");
    expect(wrappedRanges).toBe(4);
  });

  it("installs the calculation sheet when only its helper sheet is newly created", () => {
    const formulaWrites: Array<[string, string]> = [];
    const range = {
      setFormula: (formula: string) => {
        const address = currentAddress;
        formulaWrites.push([address, formula]);
        return range;
      },
      setFontFamily: () => range,
      setFontSize: () => range,
      setFontColor: () => range,
      setValues: () => range,
      setHorizontalAlignment: () => range,
      setVerticalAlignment: () => range,
      setFontWeight: () => range,
      setBackground: () => range,
      setWrap: () => range,
    };
    let currentAddress = "";
    const helperSheet = {
      getRange: (address: string) => {
        currentAddress = address;
        return range;
      },
      getMaxRows: () => 51,
      getMaxColumns: () => 10,
      setFrozenRows: () => undefined,
      setFrozenColumns: () => undefined,
      setHiddenGridlines: () => undefined,
      setColumnWidth: () => undefined,
    };
    const install = globals.installBalancesReport_ as (
      definition: Record<string, unknown>,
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
          frozenHeaderRows: 0,
          frozenColumns: 0,
        },
        reports: [
          {
            id: "balances",
            internalSheets: [
              {
                id: "calc-balances",
                rows: 51,
                columns: [],
                presentation: {},
              },
            ],
          },
        ],
      },
      { createdTabs: ["calc-balances"], sheets: { "calc-balances": helperSheet } },
    );
    expect(formulaWrites.map(([cell]) => cell)).toEqual(["I2", "A2"]);
    expect(formulaWrites[1]?.[1]).toContain("$I$2:$I,$J$2:$J");
  });
});
