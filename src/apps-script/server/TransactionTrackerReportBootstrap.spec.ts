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
      'COLUMN_REF("categories","category")',
      'COLUMN_REF("categories","group")',
    );

    expect(value).toContain("state,'Calc:Transaction Tracker'!$B$2");
    expect(value).toContain('mask,MAP(dates,LAMBDA(date,N(AND(date<>"",');
    expect(value).toContain('IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to))');
    expect(value).toContain("FILTER(source,mask)");
    expect(value).toContain(
      'HSTACK("","Select criteria to see transactions.","","","","","","","")',
    );
    expect(value).toContain('HSTACK("","No matching transactions.","","","","","","","")');
    expect(value).toContain("ARRAYFORMULA(ROW(dates))");
    expect(value).toContain(
      'categoryNames,COLUMN_REF("categories","category"),groups,COLUMN_REF("categories","group")',
    );
    expect(value.split('COLUMN_REF("categories","category")')).toHaveLength(2);
    expect(value.split('COLUMN_REF("categories","group")')).toHaveLength(2);
    expect(value).not.toContain("rowNumbers");
    expect(value).toContain("SORT");
    expect(value).toContain("LOWER");
    expect(value).not.toContain("IFERROR");
    expect(value).not.toContain("IFNA");
    expect(value).toContain("matches,SUM(mask)");
    expect(value.match(/\(/g)?.length).toBe(value.match(/\)/g)?.length);
  });

  it("builds helper state and date formulas from the visible criteria", () => {
    const helperFormulas = globals.transactionTrackerHelperFormulas_ as () => string[];
    const formulas = helperFormulas();
    expect(formulas[0]).toContain('IF(\'Transaction Tracker\'!B2="","none"');
    expect(formulas[0]).toContain('"missing-custom-dates"');
    expect(formulas[0]).toContain('"reversed-custom-dates"');
    expect(formulas[0]).toContain('"ready"');
    expect(formulas[1]).toBe("=TODAY()");
    expect(formulas[2]).toContain("EDATE");
    expect(formulas[2]).toContain("EOMONTH");
    expect(formulas[3]).toContain("EOMONTH");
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
    const helperWrites: Array<[string, unknown[], ...unknown[]]> = [];
    const helperRange = (...address: unknown[]) => {
      const record = (method: string, ...values: unknown[]) => {
        helperWrites.push([method, address, ...values]);
        return helperRange(...address);
      };
      return {
        setValues: (values: unknown) => record("setValues", values),
        setFormula: (formula: string) => record("setFormula", formula),
        setFontFamily: (font: string) => record("setFontFamily", font),
        setFontSize: (size: number) => record("setFontSize", size),
        setFontColor: (color: string) => record("setFontColor", color),
        setVerticalAlignment: (alignment: string) => record("setVerticalAlignment", alignment),
        setHorizontalAlignment: (alignment: string) => record("setHorizontalAlignment", alignment),
        setBackground: (color: string) => record("setBackground", color),
        setFontWeight: (weight: string) => record("setFontWeight", weight),
        setWrap: (wrap: boolean) => record("setWrap", wrap),
      };
    };
    const helperSheet = {
      getRange: (...address: unknown[]) => helperRange(...address),
      getMaxRows: () => 5,
      getMaxColumns: () => 2,
      hideSheet: () => operations.push(["hideSheet"]),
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
        reports: [
          {
            id: "transaction-tracker",
            columns: 9,
            internalSheets: [{ id: "calc-transaction-tracker" }],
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
        createdTabs: ["transaction-tracker", "calc-transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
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
    for (const labelCell of ["A2", "C2", "E2", "G2"]) {
      expect(writes).toContainEqual(["setBackground", [labelCell], "#164E63"]);
      expect(writes).toContainEqual(["setFontSize", [labelCell], 11]);
      expect(writes).toContainEqual(["setVerticalAlignment", [labelCell], "middle"]);
      expect(writes).toContainEqual(["setFontColor", [labelCell], "#FFFFFF"]);
      expect(writes).toContainEqual(["setFontWeight", [labelCell], "bold"]);
    }
    for (const inputCell of ["B2", "D2", "F2", "H2"]) {
      expect(writes).toContainEqual(["setBackground", [inputCell], "#DCFCE7"]);
    }
    expect(writes).not.toContainEqual(["setBackground", ["B2:D2"], expect.any(String)]);
    expect(writes).not.toContainEqual(["setBackground", ["F2:H2"], expect.any(String)]);
    expect(operations).toContainEqual(["setFrozenRows", 4]);
    expect(operations).toContainEqual(["insertRowsAfter", 1004, 500]);
    const definition = JSON.parse(
      readFileSync(
        new URL("./config/reports/transaction-tracker-definition.json", import.meta.url),
        "utf8",
      ),
    ) as { rows: number };
    expect(definition.rows).toBe(1004);
    expect(helperWrites).toContainEqual([
      "setValues",
      ["A1:B5"],
      [
        ["Calculation", "Value"],
        ["Criteria state", ""],
        ["Today", ""],
        ["Effective From", ""],
        ["Effective To", ""],
      ],
    ]);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B2"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B3"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B4"),
    ).toBe(true);
    expect(
      helperWrites.some(([method, address]) => method === "setFormula" && address[0] === "B5"),
    ).toBe(true);
    expect(helperWrites).toContainEqual(["setFontFamily", [1, 1, 5, 2], "Overpass"]);
    expect(helperWrites).toContainEqual(["setFontSize", [1, 1, 5, 2], 10]);
    expect(helperWrites).toContainEqual(["setFontColor", [1, 1, 5, 2], "#1F2937"]);
    expect(helperWrites).toContainEqual(["setBackground", ["A1:B1"], "#164E63"]);
    expect(helperWrites).toContainEqual(["setFontSize", ["A1:B1"], 11]);
    expect(helperWrites).toContainEqual(["setVerticalAlignment", ["A1:B1"], "middle"]);
    expect(helperWrites).toContainEqual(["setHorizontalAlignment", ["A1:B1"], "left"]);
    expect(helperWrites).toContainEqual(["setFontColor", ["A1:B1"], "#FFFFFF"]);
    expect(helperWrites).toContainEqual(["setFontWeight", ["A1:B1"], "bold"]);
    expect(helperWrites).toContainEqual(["setWrap", ["A1:B1"], true]);

    helperWrites.length = 0;
    install(
      {
        reports: [
          {
            id: "transaction-tracker",
            columns: 9,
            internalSheets: [{ id: "calc-transaction-tracker" }],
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
        createdTabs: ["transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
        },
      },
    );
    expect(helperWrites).toEqual([]);

    writes.length = 0;
    helperWrites.length = 0;
    install(
      {
        reports: [
          {
            id: "transaction-tracker",
            columns: 9,
            internalSheets: [{ id: "calc-transaction-tracker" }],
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
        createdTabs: ["calc-transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
        },
      },
    );
    expect(writes).toEqual([]);
    expect(helperWrites.length).toBeGreaterThan(0);
  });
});
