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

describe("bootstrap Presentation operation", () => {
  it("applies the configured initial presentation to a new tab", () => {
    const range = {
      setHorizontalAlignment: vi.fn(() => range),
      setVerticalAlignment: vi.fn(() => range),
      setFontFamily: vi.fn(() => range),
      setFontSize: vi.fn(() => range),
      setFontColor: vi.fn(() => range),
      setFontWeight: vi.fn(() => range),
      setBackground: vi.fn(() => range),
      setWrap: vi.fn(() => range),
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
            columns: [{ horizontalAlignment: "left", widthPixels: 140 }],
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
    expect(rules.map(({ formula }) => formula)).toEqual([
      '=AND($K2="Manual",REGEXMATCH($U2,"""flaggedForMatching""\\s*:\\s*true"))',
      "=$A2>TODAY()",
      "=$E2>0",
      "=$E2<0",
      '=AND($J2<>"",$D2="")',
    ]);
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
