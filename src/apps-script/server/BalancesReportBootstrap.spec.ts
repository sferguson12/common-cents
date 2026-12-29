import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

const conditionalRuleBuilder = {
  whenFormulaSatisfied: (formula: string) => {
    conditionalFormulas.push(formula);
    return conditionalRuleBuilder;
  },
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
const conditionalFormulas: string[] = [];

describe("Balances report bootstrap formulas", () => {
  const globals = loadAppsScriptGlobals(
    {
      literalValue_: (value: string) => value,
      SpreadsheetApp: {
        BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
        newConditionalFormatRule: () => conditionalRuleBuilder,
      },
    },
    ["bootstrap/Presentation.ts", "ReportLogo.ts", "BalancesReportBootstrap.ts"],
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
    const formulaWrites: Array<{ range: unknown[]; formula: string }> = [];
    const valueWrites: Array<{ range: unknown[]; value: string }> = [];
    const mergeRanges: unknown[][] = [];
    const borderWrites: unknown[][] = [];
    const imageBlobs: unknown[] = [];
    const imagePositions: number[][] = [];
    const utilityBlobs: Array<{ bytes: unknown; mimeType: string; name: string }> = [];
    const imageWidths: number[] = [];
    const imageHeights: number[] = [];
    const imageAltText: string[] = [];
    const logoImage = {
      setWidth: (width: number) => {
        imageWidths.push(width);
        return logoImage;
      },
      setHeight: (height: number) => {
        imageHeights.push(height);
        return logoImage;
      },
      setAltTextTitle: (text: string) => {
        imageAltText.push(text);
        return logoImage;
      },
      setAltTextDescription: (text: string) => {
        imageAltText.push(text);
        return logoImage;
      },
    };
    let currentReportRange: unknown[] = [];
    let wrappedRanges = 0;
    const reportRange = {
      setValue: (value: string) => {
        valueWrites.push({ range: currentReportRange, value });
        return reportRange;
      },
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
      setBorder: (...args: unknown[]) => {
        borderWrites.push(args);
        return reportRange;
      },
      merge: () => {
        mergeRanges.push(currentReportRange);
        return reportRange;
      },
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
      getMaxRows: () => 115,
      getMaxColumns: () => 9,
      setColumnWidth: () => undefined,
      setFrozenRows: (value: number) => frozenRows.push(value),
      setFrozenColumns: () => undefined,
      setRowHeight: () => undefined,
      setHiddenGridlines: (value: boolean) => hiddenGridlines.push(value),
      hideColumns: (column: number) => columnVisibilityWrites.push(["hide", column]),
      showColumns: (column: number) => columnVisibilityWrites.push(["show", column]),
      setConditionalFormatRules: (rules: unknown[]) => conditionalRules.push(rules),
      insertImage: (blob: unknown, ...position: number[]) => {
        imageBlobs.push(blob);
        imagePositions.push(position);
        return logoImage;
      },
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
          secondaryAccentBackground: string;
          secondaryHeaderBackground: string;
          accentBorderColor: string;
          headerBackground: string;
          headerTextColor: string;
          rowColors: string[];
        };
        logoPath: string;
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

    globals.LOGO_PNG_BASE64 = "cG5n";
    globals.Utilities = {
      base64Decode: (encoded: string) => [encoded],
      newBlob: (bytes: unknown, mimeType: string, name: string) => {
        const blob = { bytes, mimeType, name };
        utilityBlobs.push(blob);
        return blob;
      },
    };
    globals.SpreadsheetApp = {
      BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
      BorderStyle: { SOLID_THICK: "SOLID_THICK" },
      newConditionalFormatRule: () => conditionalRuleBuilder,
    };

    install(
      {
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#14532D",
          secondaryAccentBackground: "#1F7A45",
          secondaryHeaderBackground: "#D9E8EC",
          accentBorderColor: "#D9AA47",
          headerBackground: "#164E63",
          headerTextColor: "#FDFDFD",
          rowColors: ["#FFFFFF", "#F1F5F9"],
        },
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "balances",
            rows: 115,
            columns: Array.from({ length: 9 }, (_, index) => ({
              id: `report-${index}`,
              widthPixels: 100,
            })),
            hiddenColumns: ["report-8"],
            dataRows: { start: 10 },
            presentation: {
              frozenHeaderRows: 0,
              frozenColumns: 0,
              hiddenGridlines: true,
              headerBackground: "#164E63",
              headerTextColor: "#FDFDFD",
              banding: { range: "A11:I", header: false },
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
                  ranges: ["A1"],
                  fontSize: 10,
                  fontWeight: "bold",
                },
                { ranges: ["A2"], fontSize: 24, fontWeight: "bold" },
                {
                  ranges: ["A4:I5"],
                  background: "secondaryAccentBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                  verticalAlignment: "middle",
                },
                {
                  ranges: ["A7:D8", "F7:I8"],
                  background: "headerBackground",
                  fontColor: "headerTextColor",
                  fontSize: 11,
                  fontWeight: "bold",
                  verticalAlignment: "middle",
                  bottomBorder: "accentBorderColor",
                },
                { ranges: ["A4"], fontSize: 18 },
                { ranges: ["H5:I5"], fontSize: 14 },
                { ranges: ["H4:I4", "C7:D7", "H7:I7"], horizontalAlignment: "center" },
                { ranges: ["B8:B", "G8:G"], horizontalAlignment: "right" },
                {
                  ranges: ["H5:I5", "C8:D8", "H8:I8", "C10:D", "H10:I"],
                  numberFormat: "$#,##0;-$#,##0",
                },
                {
                  ranges: ["B10:B", "G10:G"],
                  numberFormat: '[<1]"today";[=1]0" day ago";0" days ago"',
                },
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

    expect(reportRanges).toContainEqual(["A4:I5"]);
    expect(reportRanges).toContainEqual(["A7:D8"]);
    expect(reportRanges).toContainEqual(["F7:I8"]);
    expect(bandingCalls).toContainEqual({
      range: ["A11:I"],
      args: ["LIGHT_GREY", false, false],
    });
    expect(bandingColors).toEqual(["#FFFFFF", "#F1F5F9"]);
    expect(reportRanges).toContainEqual(["A10"]);
    expect(reportRanges).toContainEqual(["F10"]);
    expect(formulaWrites).toContainEqual({
      range: ["A1"],
      formula:
        '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
    });
    expect(formulaWrites).toContainEqual({ range: ["H5"], formula: "=C$8-H$8" });
    expect(formulaWrites).toContainEqual({ range: ["I5"], formula: "=D$8-I$8" });
    expect(formulaWrites).toContainEqual({
      range: ["C8"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!F2:F)",
    });
    expect(formulaWrites).toContainEqual({
      range: ["D8"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!G2:G)",
    });
    expect(formulaWrites).toContainEqual({
      range: ["H8"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!F2:F)",
    });
    expect(formulaWrites).toContainEqual({
      range: ["I8"],
      formula: "=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!G2:G)",
    });
    expect(formulaWrites.find(({ range }) => range[0] === "A10")?.formula).toContain("Asset");
    expect(formulaWrites.find(({ range }) => range[0] === "F10")?.formula).toContain("Liability");
    expect(valueWrites).toContainEqual({ range: ["A2"], value: "Account Balances" });
    expect(mergeRanges).toEqual([["A1:I1"], ["A2:I2"], ["A4:G5"]]);
    expect(imageBlobs).toEqual([
      { bytes: ["cG5n"], mimeType: "image/png", name: "common-cents-logo-small.png" },
    ]);
    expect(utilityBlobs).toEqual(imageBlobs);
    expect(imagePositions).toEqual([[9, 1, 72, 9]]);
    expect(imageWidths).toEqual([48]);
    expect(imageHeights).toEqual([48]);
    expect(imageAltText).toEqual(["Common Cents logo", "Common Cents logo"]);
    expect(borderWrites).toContainEqual([
      null,
      null,
      true,
      null,
      null,
      null,
      "#D9AA47",
      "SOLID_THICK",
    ]);
    expect(frozenRows).toEqual([0]);
    expect(hiddenGridlines).toEqual([true]);
    expect(columnVisibilityWrites).toContainEqual(["hide", 9]);
    expect(columnVisibilityWrites).toContainEqual(["hide", 11]);
    expect(calculationRanges).toContainEqual([1, 1, 1, 7]);
    expect(calculationRanges).toContainEqual([1, 10, 1, 2]);
    expect(conditionalRules).toHaveLength(1);
    expect(conditionalBackgrounds).toContain("#D9E8EC");
    expect(conditionalFontColors).toContain("#164E63");
    expect(conditionalFormulas).toContain('=AND($A10<>"",$B10="Updated")');
    expect(conditionalFormulas).toContain('=AND($F10<>"",$G10="Updated")');
    expect(conditionalBoldValues).toEqual([true, true]);
    expect(fontFamilies).toEqual(["Overpass", "Overpass"]);
    expect(fontColors).toContain("#FDFDFD");
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["H4:I4"], alignment: "center" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["C7:D7"], alignment: "center" });
    expect(horizontalAlignmentWrites).toContainEqual({ range: ["H4:I4"], alignment: "center" });
    expect(backgrounds).toContain("#164E63");
    expect(backgrounds).toContain("#14532D");
    expect(reportRanges).toContainEqual(["B10:B"]);
    expect(reportRanges).toContainEqual(["G10:G"]);
    expect(reportRanges).toContainEqual([10, 1, 106, 4]);
    expect(reportRanges).toContainEqual([10, 6, 106, 4]);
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
        logoPath: "assets/images/common-cents-logo-small.png",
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
