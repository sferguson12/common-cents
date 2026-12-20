import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Transaction Tracker report bootstrap", () => {
  const globals = loadAppsScriptGlobals({}, ["TransactionTrackerReportBootstrap.ts"]);

  it("builds the date criteria and mapped transaction report formula", () => {
    const formula = globals.transactionTrackerFormula_ as (
      dates: string,
      descriptions: string,
      notes: string,
      categories: string,
      amounts: string,
      tags: string,
      accounts: string,
      institutions: string,
      categoryNames: string,
      groups: string,
      rowNumbers: string,
    ) => string;
    const value = formula(
      "dates",
      "descriptions",
      "notes",
      "categories",
      "amounts",
      "tags",
      "accounts",
      "institutions",
      "categoryNames",
      "groups",
      "rowNumbers",
    );

    expect(value).toContain("Select criteria to see transactions.");
    expect(value).toContain("Enter both custom dates.");
    expect(value).toContain("No matching transactions.");
    expect(value).toContain("EDATE");
    expect(value).toContain("EOMONTH(today,-1-MOD(MONTH(today)-1,3))");
    expect(value).toContain('IF(period="All dates",1,(dates>=start)*(dates<=finish))');
    expect(value).toContain("SORT");
    expect(value).toContain("LOWER");
    expect(value).not.toContain("IFERROR");
    expect(value).not.toContain("IFNA");
    expect(value).toContain("COUNTIFS");
    expect(value.match(/\(/g)?.length).toBe(value.match(/\)/g)?.length);
  });

  it("places the result header and output at row 4 and below", () => {
    const operations: Array<[string, ...unknown[]]> = [];
    const writes: Array<[string, unknown[], ...unknown[]]> = [];
    const makeRange = (address: unknown[]) => {
      const write = (method: string, ...values: unknown[]) => {
        writes.push([method, address, ...values]);
      };
      const range = {
        setValue: (value: unknown) => {
          write("setValue", value);
          return range;
        },
        setValues: (values: unknown) => {
          write("setValues", values);
          return range;
        },
        setFormula: (formula: string) => {
          write("setFormula", formula);
          return range;
        },
        setDataValidation: () => {
          write("setDataValidation");
          return range;
        },
        setNumberFormat: (format: string) => {
          write("setNumberFormat", format);
          return range;
        },
        setBackground: (color: string) => {
          write("setBackground", color);
          return range;
        },
        setFontFamily: (font: string) => {
          write("setFontFamily", font);
          return range;
        },
        setFontSize: (size: number) => {
          write("setFontSize", size);
          return range;
        },
        setFontColor: (color: string) => {
          write("setFontColor", color);
          return range;
        },
        setVerticalAlignment: (alignment: string) => {
          write("setVerticalAlignment", alignment);
          return range;
        },
        setFontWeight: (weight: string) => {
          write("setFontWeight", weight);
          return range;
        },
      };
      return range;
    };
    const reportRanges: unknown[][] = [];
    const reportSheet = {
      getRange: (...args: unknown[]) => {
        reportRanges.push(args);
        return makeRange(args);
      },
      getMaxRows: () => 1004,
      insertRowsAfter: (...args: unknown[]) => operations.push(["insertRowsAfter", ...args]),
      setColumnWidth: () => undefined,
      setFrozenRows: (rows: number) => operations.push(["setFrozenRows", rows]),
      setHiddenGridlines: () => undefined,
    };
    const scriptGlobals = loadAppsScriptGlobals(
      {
        SpreadsheetApp: {
          newDataValidation: () => ({
            requireValueInList: () => validation,
            requireDate: () => validation,
          }),
        },
      },
      ["TransactionTrackerReportBootstrap.ts"],
    );
    const validation = {
      setAllowInvalid: () => validation,
      build: () => ({}),
    };
    const install = scriptGlobals.installTransactionTrackerReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    install(
      {
        reports: [{ id: "transaction-tracker", columns: 9 }],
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
        createdTabs: ["transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          transactions: { getMaxRows: () => 1501 },
        },
      },
    );

    expect(writes).toContainEqual([
      "setValues",
      ["A4:I4"],
      [
        [
          "Date",
          "Description",
          "Group",
          "Category",
          "Institution",
          "Account",
          "Amount",
          "Tags",
          "Note",
        ],
      ],
    ]);
    expect(writes).toContainEqual(["setFormula", ["A5"], expect.any(String)]);
    expect(writes).toContainEqual(["setBackground", ["A4:I4"], "#164E63"]);
    expect(operations).toContainEqual(["setFrozenRows", 4]);
    expect(operations).toContainEqual(["insertRowsAfter", 1004, 500]);
    const definition = JSON.parse(
      readFileSync(
        new URL("./config/reports/transaction-tracker-definition.json", import.meta.url),
        "utf8",
      ),
    ) as { rows: number };
    expect(definition.rows).toBe(1004);
  });
});
