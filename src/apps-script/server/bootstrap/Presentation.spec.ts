import { describe, expect, it, vi } from "vitest";
import { makeSpreadsheetBootstrapEngineEnvironment } from "../shared/testing/testHarness";

const { serverGlobals } = makeSpreadsheetBootstrapEngineEnvironment();
const installPresentation = serverGlobals.installPresentation_ as (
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
      rowColors: [string, string];
      frozenHeaderRows: number;
      frozenColumns: number;
      bandedRows: boolean;
      tabColors: Record<string, string>;
      transactionColors: {
        futureDatedText: string;
        positiveAmountText: string;
        negativeAmountText: string;
        missingCategoryBackground: string;
      };
      transactionConditionalFormattingRows: number;
    };
    tabs: Array<{
      id: string;
      initialDataRows: number;
      columns: Array<{
        id?: string;
        header?: string;
        numberFormat?: string;
        horizontalAlignment: string;
        widthPixels: number;
      }>;
      presentation?: object;
    }>;
  },
  plan: {
    createdTabs: string[];
    addedColumns: Record<string, Array<{ id: string; number: number }>>;
    sheets: Record<string, object>;
  },
) => void;
const installSheetPresentation = serverGlobals.installSheetPresentation_ as (
  sheet: {
    getRange: (...args: unknown[]) => {
      setFontFamily: (value: string) => unknown;
      setFontSize: (value: number) => unknown;
      setFontColor: (value: string) => unknown;
      setNumberFormat: (value: string) => unknown;
      setHorizontalAlignment: (value: string) => unknown;
      setValue?: (value: string) => unknown;
      setValues: (values: string[][]) => unknown;
    };
    setColumnWidth: (column: number, width: number) => void;
    setFrozenRows: (rows: number) => void;
    setFrozenColumns: (columns: number) => void;
    setHiddenGridlines: (hidden: boolean) => void;
    hideColumns: (column: number) => void;
    showColumns: (column: number) => void;
  },
  columns: Array<{
    id?: string;
    header?: string;
    widthPixels: number;
    numberFormat?: string;
    horizontalAlignment?: string;
  }>,
  presentation: {
    fontFamily: string;
    fontSize: number;
    textColor: string;
    frozenHeaderRows: number;
    frozenColumns: number;
    hiddenGridlines: boolean;
  },
  grid: {
    rows: number;
    headerRow?: number;
    dataRows?: { start: number; end?: number };
    hiddenColumns?: string[];
  },
) => void;

describe("bootstrap Presentation operation", () => {
  it("resolves palette references and rejects unsupported color strings", () => {
    const resolveColor = serverGlobals.resolvePresentationColor_ as (
      color: string,
      presentation: {
        headerBackground: string;
        accentBackground: string;
        secondaryAccentBackground: string;
        secondaryHeaderBackground: string;
        accentBorderColor: string;
        headerTextColor: string;
        textColor: string;
      },
    ) => string;
    const presentation = {
      headerBackground: "#164E63",
      accentBackground: "#166534",
      secondaryAccentBackground: "#1F7A45",
      secondaryHeaderBackground: "#D9E8EC",
      accentBorderColor: "#D9AA47",
      headerTextColor: "#FFFFFF",
      textColor: "#1F2937",
    };

    expect(resolveColor("headerBackground", presentation)).toBe("#164E63");
    expect(resolveColor("secondaryAccentBackground", presentation)).toBe("#1F7A45");
    expect(resolveColor("secondaryHeaderBackground", presentation)).toBe("#D9E8EC");
    expect(resolveColor("accentBorderColor", presentation)).toBe("#D9AA47");
    expect(resolveColor("#AABBCC", presentation)).toBe("#AABBCC");
    expect(() => resolveColor("red", presentation)).toThrow("Unsupported presentation color");
  });

  it("applies a configured thick solid bottom border to report ranges", () => {
    const range = {
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setBackground: vi.fn(() => range),
      setNumberFormat: vi.fn(() => range),
      setHorizontalAlignment: vi.fn(() => range),
      setVerticalAlignment: vi.fn(() => range),
      setFontWeight: vi.fn(() => range),
      setWrap: vi.fn(() => range),
      setValue: vi.fn(() => range),
      setValues: vi.fn(() => range),
      setBorder: vi.fn(() => range),
    };
    const sheet = {
      getRange: vi.fn(() => range),
      setColumnWidth: vi.fn(),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setHiddenGridlines: vi.fn(),
      hideColumns: vi.fn(),
      showColumns: vi.fn(),
    };
    serverGlobals.SpreadsheetApp = { BorderStyle: { SOLID_THICK: "SOLID_THICK" } };

    installSheetPresentation(
      sheet,
      [],
      {
        fontFamily: "Overpass",
        fontSize: 10,
        textColor: "#1F2937",
        frozenHeaderRows: 0,
        frozenColumns: 0,
        hiddenGridlines: true,
        accentBorderColor: "#D9AA47",
        rangeStyles: [{ ranges: ["A1:I2"], bottomBorder: "accentBorderColor" }],
      } as never,
      { rows: 2 },
    );

    expect(sheet.getRange).toHaveBeenCalledWith("A1:I2");
    expect(range.setBorder).toHaveBeenCalledWith(
      null,
      null,
      true,
      null,
      null,
      null,
      "#D9AA47",
      "SOLID_THICK",
    );
  });

  it("shares initial headings and column presentation for a report with offset rows", () => {
    const range = {
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setBackground: vi.fn(() => range),
      setNumberFormat: vi.fn(() => range),
      setHorizontalAlignment: vi.fn(() => range),
      setVerticalAlignment: vi.fn(() => range),
      setFontWeight: vi.fn(() => range),
      setWrap: vi.fn(() => range),
      setValue: vi.fn(() => range),
      setValues: vi.fn(() => range),
    };
    const sheet = {
      getRange: vi.fn(() => range),
      setColumnWidth: vi.fn(),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setHiddenGridlines: vi.fn(),
      hideColumns: vi.fn(),
      showColumns: vi.fn(),
    };
    installSheetPresentation(
      sheet,
      [
        { header: "Date", widthPixels: 100, numberFormat: "m/d/yyyy", horizontalAlignment: "left" },
        { widthPixels: 150 },
      ],
      {
        fontFamily: "Overpass",
        fontSize: 10,
        textColor: "#1F2937",
        frozenHeaderRows: 9,
        frozenColumns: 0,
        hiddenGridlines: false,
      },
      { rows: 100, headerRow: 9, dataRows: { start: 10, end: 100 } },
    );

    expect(sheet.getRange).toHaveBeenCalledWith(9, 1, 1, 1);
    expect(sheet.getRange).toHaveBeenCalledWith(9, 1);
    expect(range.setValue).toHaveBeenCalledWith("Date");
    expect(sheet.getRange).not.toHaveBeenCalledWith(9, 2);
    expect(sheet.getRange).toHaveBeenCalledWith(10, 1, 91, 1);
    expect(range.setNumberFormat).toHaveBeenCalledWith("m/d/yyyy");
    expect(sheet.setColumnWidth).toHaveBeenCalledWith(1, 100);
    expect(sheet.setColumnWidth).toHaveBeenCalledWith(2, 150);
  });

  it("styles only contiguous columns that declare headers", () => {
    const range = {
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setBackground: vi.fn(() => range),
      setNumberFormat: vi.fn(() => range),
      setHorizontalAlignment: vi.fn(() => range),
      setVerticalAlignment: vi.fn(() => range),
      setFontWeight: vi.fn(() => range),
      setWrap: vi.fn(() => range),
      setValue: vi.fn(() => range),
      setValues: vi.fn(() => range),
    };
    const sheet = {
      getRange: vi.fn(() => range),
      setColumnWidth: vi.fn(),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setHiddenGridlines: vi.fn(),
      hideColumns: vi.fn(),
      showColumns: vi.fn(),
    };

    installSheetPresentation(
      sheet,
      [
        { header: "Calculation", widthPixels: 100 },
        { header: "Value", widthPixels: 100 },
        { widthPixels: 24 },
        { header: "Class", widthPixels: 100 },
      ],
      {
        fontFamily: "Overpass",
        fontSize: 10,
        textColor: "#1F2937",
        frozenHeaderRows: 0,
        frozenColumns: 0,
        hiddenGridlines: true,
      },
      { rows: 20, headerRow: 1 },
    );

    expect(sheet.getRange).toHaveBeenCalledWith(1, 1, 1, 2);
    expect(sheet.getRange).toHaveBeenCalledWith(1, 4, 1, 1);
    expect(sheet.getRange).not.toHaveBeenCalledWith(1, 1, 1, 4);
  });

  it("applies column defaults before range overrides and honors report visibility without table banding", () => {
    const operations: string[] = [];
    const range = {
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setBackground: vi.fn(() => range),
      setNumberFormat: vi.fn((value: string) => {
        operations.push(`format:${value}`);
        return range;
      }),
      setHorizontalAlignment: vi.fn((value: string) => {
        operations.push(`align:${value}`);
        return range;
      }),
      setVerticalAlignment: vi.fn(() => range),
      setFontWeight: vi.fn(() => range),
      setWrap: vi.fn(() => range),
      setValues: vi.fn(() => range),
      applyRowBanding: vi.fn(() => range),
      setHeaderRowColor: vi.fn(() => range),
      setFirstRowColor: vi.fn(() => range),
      setSecondRowColor: vi.fn(() => range),
    };
    const sheet = {
      getRange: vi.fn(() => range),
      setColumnWidth: vi.fn(),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setHiddenGridlines: vi.fn(),
      hideColumns: vi.fn(),
      showColumns: vi.fn(),
    };

    installSheetPresentation(
      sheet,
      [{ id: "result", widthPixels: 100, numberFormat: "default", horizontalAlignment: "left" }],
      {
        fontFamily: "Overpass",
        fontSize: 10,
        textColor: "#1F2937",
        frozenHeaderRows: 0,
        frozenColumns: 0,
        hiddenGridlines: true,
        bandedRows: true,
        banding: undefined,
        rangeStyles: [{ ranges: ["A1"], numberFormat: "override", horizontalAlignment: "right" }],
      } as never,
      { rows: 20, dataRows: { start: 2 }, hiddenColumns: ["result"] },
    );

    expect(operations).toEqual(["format:default", "align:left", "format:override", "align:right"]);
    expect(range.applyRowBanding).not.toHaveBeenCalled();
    expect(sheet.hideColumns).toHaveBeenCalledWith(1);
  });

  it("does not apply header background to the first row of a headerless banding range", () => {
    const range = {
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setNumberFormat: vi.fn(() => range),
      setHorizontalAlignment: vi.fn(() => range),
      setValues: vi.fn(() => range),
      applyRowBanding: vi.fn(() => range),
      setHeaderRowColor: vi.fn(() => range),
      setFirstRowColor: vi.fn(() => range),
      setSecondRowColor: vi.fn(() => range),
    };
    const sheet = {
      getRange: vi.fn(() => range),
      setColumnWidth: vi.fn(),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setHiddenGridlines: vi.fn(),
      hideColumns: vi.fn(),
      showColumns: vi.fn(),
    };
    serverGlobals.SpreadsheetApp = { BandingTheme: { LIGHT_GREY: "LIGHT_GREY" } };

    installSheetPresentation(
      sheet,
      [{ id: "account", widthPixels: 100 }],
      {
        fontFamily: "Overpass",
        fontSize: 10,
        textColor: "#1F2937",
        frozenHeaderRows: 0,
        frozenColumns: 0,
        hiddenGridlines: true,
        banding: { range: "A8:I", header: false },
        rowColors: ["#FFFFFF", "#F1F5F9"],
        headerBackground: "#164E63",
      } as never,
      { rows: 20 },
    );

    expect(range.setHeaderRowColor).not.toHaveBeenCalled();
    expect(range.setFirstRowColor).toHaveBeenCalledWith("#FFFFFF");
    expect(range.setSecondRowColor).toHaveBeenCalledWith("#F1F5F9");
  });

  it("applies the configured initial presentation to a new tab", () => {
    const range = {
      setHorizontalAlignment: vi.fn(() => range),
      setVerticalAlignment: vi.fn(() => range),
      setFontWeight: vi.fn(() => range),
      setWrap: vi.fn(() => range),
      setValue: vi.fn(() => range),
      setValues: vi.fn(() => range),
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setBackground: vi.fn(() => range),
    };
    const sheet = {
      getMaxRows: () => 4,
      getRange: vi.fn(() => range),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setColumnWidth: vi.fn(),
    };
    serverGlobals.SpreadsheetApp = {};

    installPresentation(
      {
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#166534",
          secondaryAccentBackground: "#1F7A45",
          secondaryHeaderBackground: "#D9E8EC",
          accentBorderColor: "#D9AA47",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
          rowColors: ["#FFFFFF", "#F1F5F9"],
          frozenHeaderRows: 1,
          frozenColumns: 0,
          bandedRows: false,
          tabColors: {
            report: "#166534",
            activity: "#2563EB",
            reference: "#B45309",
            configuration: "#64748B",
            internal: "#9CA3AF",
          },
          transactionColors: {
            futureDatedText: "#94A3B8",
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
            missingCategoryBackground: "#F4CCCC",
          },
          transactionConditionalFormattingRows: 100,
        },
        tabs: [
          {
            id: "settings",
            initialDataRows: 3,
            columns: [{ header: "Setting", horizontalAlignment: "left", widthPixels: 140 }],
            presentation: { frozenColumns: 2 },
          },
        ],
      },
      { createdTabs: ["settings"], addedColumns: {}, sheets: { settings: sheet } },
    );

    expect(sheet.setFrozenRows).toHaveBeenCalledWith(1);
    expect(sheet.setFrozenColumns).toHaveBeenCalledWith(2);
    expect(sheet.setColumnWidth).toHaveBeenCalledWith(1, 140);
    expect(range.setFontFamily).toHaveBeenCalledWith("Overpass");
    expect(range.setFontSize).toHaveBeenCalledWith(11);
    expect(range.setVerticalAlignment).toHaveBeenCalledWith("middle");
  });

  it("installs transaction formatting rules in precedence order", () => {
    const rules: Array<Record<string, unknown>> = [];
    const sheet = {
      getMaxRows: () => 100,
      getMaxColumns: () => 21,
      getRange: vi.fn((...args: unknown[]) => ({ a1Notation: args[0] })),
      setFrozenRows: vi.fn(),
      setFrozenColumns: vi.fn(),
      setColumnWidth: vi.fn(),
      setConditionalFormatRules: vi.fn(),
    };
    serverGlobals.SpreadsheetApp = {
      newConditionalFormatRule: () => {
        const rule: Record<string, unknown> = {};
        const builder = {
          whenFormulaSatisfied: (formula: string) => {
            rule.formula = formula;
            return builder;
          },
          setItalic: (italic: boolean) => {
            rule.italic = italic;
            return builder;
          },
          setFontColor: (color: string) => {
            rule.fontColor = color;
            return builder;
          },
          setBackground: (color: string) => {
            rule.background = color;
            return builder;
          },
          setRanges: (appliedRanges: unknown[]) => {
            rule.ranges = appliedRanges;
            return builder;
          },
          build: () => {
            rules.push(rule);
            return rule;
          },
        };
        return builder;
      },
    };
    serverGlobals.resolveColumnNumber_ = (
      _tab: unknown,
      _sheet: unknown,
      _layout: unknown,
      id: string,
    ) =>
      ({
        date: 1,
        description: 2,
        note: 3,
        category: 4,
        amount: 5,
        tags: 6,
        account: 7,
        accountNumber: 8,
        accountId: 9,
        transactionId: 10,
        source: 11,
        sourceTransactionId: 12,
        institution: 13,
        month: 14,
        week: 15,
        checkNumber: 16,
        fullDescription: 17,
        statementDate: 18,
        transferId: 19,
        dateAdded: 20,
        metadata: 21,
      })[id];
    serverGlobals.columnNumberToLetters_ = (number: number) => String.fromCharCode(64 + number);

    installPresentation(
      {
        presentation: {
          fontFamily: "Overpass",
          fontSize: 10,
          textColor: "#1F2937",
          accentBackground: "#166534",
          secondaryAccentBackground: "#1F7A45",
          secondaryHeaderBackground: "#D9E8EC",
          accentBorderColor: "#D9AA47",
          headerBackground: "#164E63",
          headerTextColor: "#FFFFFF",
          rowColors: ["#FFFFFF", "#F1F5F9"],
          frozenHeaderRows: 1,
          frozenColumns: 0,
          bandedRows: false,
          tabColors: {
            report: "#166534",
            activity: "#2563EB",
            reference: "#B45309",
            configuration: "#64748B",
            internal: "#9CA3AF",
          },
          transactionColors: {
            futureDatedText: "#94A3B8",
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
            missingCategoryBackground: "#F4CCCC",
          },
          transactionConditionalFormattingRows: 100,
        },
        tabs: [
          {
            id: "transactions",
            initialDataRows: 99,
            columns: Array.from(
              [
                "date",
                "description",
                "note",
                "category",
                "amount",
                "tags",
                "account",
                "accountNumber",
                "accountId",
                "transactionId",
                "source",
                "sourceTransactionId",
                "institution",
                "month",
                "week",
                "checkNumber",
                "fullDescription",
                "statementDate",
                "transferId",
                "dateAdded",
                "metadata",
              ],
              (id) => ({ id, header: id, horizontalAlignment: "left", widthPixels: 100 }),
            ),
          },
        ],
      },
      {
        createdTabs: [],
        addedColumns: {},
        sheets: { transactions: sheet },
      },
    );

    expect(sheet.setConditionalFormatRules).toHaveBeenCalledOnce();
    expect(
      rules.map(({ italic, fontColor, background }) => [italic, fontColor, background]),
    ).toEqual([
      [true, undefined, undefined],
      [undefined, "#94A3B8", undefined],
      [undefined, "#15803D", undefined],
      [undefined, "#DC2626", undefined],
      [undefined, undefined, "#F4CCCC"],
    ]);
    expect(rules.map(({ ranges: appliedRanges }) => appliedRanges)).toEqual([
      [{ a1Notation: "B2:B101" }],
      [{ a1Notation: "A2:U101" }],
      [{ a1Notation: "E2:E" }],
      [{ a1Notation: "E2:E" }],
      [{ a1Notation: "D2:D" }],
    ]);
  });
});
