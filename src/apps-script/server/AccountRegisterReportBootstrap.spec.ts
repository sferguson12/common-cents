import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

describe("Account Register report bootstrap", () => {
  it("installs the report controls, account selector, status, and result calculation", () => {
    const operations: Array<[string, string, unknown[]]> = [];
    const validations: Array<{ range?: string; values?: string[] }> = [];
    const makeRange = (address: string) => {
      const range: Record<string, unknown> = { address };
      for (const method of [
        "setValue",
        "setValues",
        "setFormula",
        "setDataValidation",
        "setNumberFormat",
        "setHorizontalAlignment",
        "setVerticalAlignment",
        "setFontFamily",
        "setFontSize",
        "setFontColor",
        "setFontWeight",
        "setBackground",
        "setWrap",
        "setBorder",
        "merge",
        "applyRowBanding",
      ]) {
        range[method] = (...args: unknown[]) => {
          operations.push([method, address, args]);
          return range;
        };
      }
      return range;
    };
    const makeSheet = (lastColumn = 6) => ({
      getMaxRows: () => 5007,
      getMaxColumns: () => lastColumn,
      getLastColumn: () => lastColumn,
      getLastRow: () => 1,
      getRange: (...args: Array<string | number>) => makeRange(args.join(":")),
      setColumnWidth: (column: number, width: number) =>
        operations.push(["setColumnWidth", String(column), [width]]),
      setFrozenRows: (rows: number) => operations.push(["setFrozenRows", "", [rows]]),
      setFrozenColumns: (columns: number) => operations.push(["setFrozenColumns", "", [columns]]),
      setHiddenGridlines: (hidden: boolean) =>
        operations.push(["setHiddenGridlines", "", [hidden]]),
      setRowHeight: (row: number, height: number) =>
        operations.push(["setRowHeight", String(row), [height]]),
      insertRowsAfter: (after: number, count: number) =>
        operations.push(["insertRowsAfter", String(after), [count]]),
      setConditionalFormatRules: (rules: unknown[]) =>
        operations.push(["setConditionalFormatRules", "", rules]),
      insertImage: (_blob: unknown, ...args: number[]) => {
        operations.push(["insertImage", "", args]);
        const image = {
          setWidth: () => image,
          setHeight: () => image,
          setAltTextTitle: () => image,
          setAltTextDescription: () => image,
        };
        return image;
      },
    });
    const accountHeaders = Array<string>(21).fill("");
    accountHeaders[0] = "Account ID";
    accountHeaders[6] = "Class";
    accountHeaders[18] = "Sorted Account";
    accountHeaders[19] = "Sorted Account ID";
    const accounts = {
      ...makeSheet(21),
      getRange: (...args: Array<string | number>) => {
        const range = makeRange(args.join(":")) as typeof makeRange extends (
          ...args: never[]
        ) => infer R
          ? R & { getValues: () => string[][] }
          : never;
        return Object.assign(range, {
          getValues: () => [accountHeaders],
        });
      },
    };
    const validationBuilder = {
      requireValueInRange: (range: { address: string }) => {
        validations.push({ range: range.address });
        return validationBuilder;
      },
      requireValueInList: (values: string[]) => {
        validations.push({ values });
        return validationBuilder;
      },
      requireDate: () => validationBuilder,
      setAllowInvalid: () => validationBuilder,
      build: () => ({ validation: true }),
    };
    const makeRule = () => {
      const builder = {
        whenNumberGreaterThan: () => builder,
        whenNumberLessThan: () => builder,
        setFontColor: () => builder,
        setRanges: () => builder,
        build: () => ({ rule: true }),
      };
      return builder;
    };
    const globals = loadAppsScriptGlobals(
      {
        literalValue_: (value: string) => value,
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          BorderStyle: { SOLID_THICK: "SOLID_THICK" },
          newDataValidation: () => validationBuilder,
          newConditionalFormatRule: makeRule,
        },
        Utilities: { base64Decode: () => new Uint8Array([1]), newBlob: () => ({}) },
      },
      [
        "bootstrap/BootstrapTypes.ts",
        "bootstrap/Tabs.ts",
        "bootstrap/TabLayout.ts",
        "shared/TabLayout.ts",
        "bootstrap/Presentation.ts",
        "ReportDateRangeFormulas.ts",
        "ReportLogo.ts",
        "AccountRegisterReportBootstrap.ts",
      ],
    );
    globals.LOGO_PNG_BASE64 = "cG5n";
    const install = globals.installAccountRegisterReport_ as (
      definition: Record<string, unknown>,
      plan: Record<string, unknown>,
    ) => void;
    const accountsColumns = accountHeaders.map((header, index) => ({
      id: `column-${index + 1}`,
      header,
    }));
    accountsColumns[0] = { id: "accountId", header: "Account ID" };
    accountsColumns[6] = { id: "class", header: "Class" };
    accountsColumns[18] = { id: "sortedAccount", header: "Sorted Account" };
    accountsColumns[19] = { id: "sortedAccountId", header: "Sorted Account ID" };
    install(
      {
        tabs: [{ id: "accounts", columns: accountsColumns }],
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
          transactionColors: { positiveAmountText: "#15803D", negativeAmountText: "#DC2626" },
        },
        logoPath: "assets/images/common-cents-logo-small.png",
        reports: [
          {
            id: "account-register",
            columns: [
              { id: "date", header: "Date", widthPixels: 100, numberFormat: "m/d/yyyy" },
              { id: "description", header: "Description", widthPixels: 300 },
              { id: "description-spacer", widthPixels: 110 },
              { id: "category", header: "Category", widthPixels: 150 },
              {
                id: "amount",
                header: "Amount",
                widthPixels: 110,
                numberFormat: "$#,##0.00;-$#,##0.00",
              },
              {
                id: "account-balance",
                header: "Account Balance",
                widthPixels: 160,
                numberFormat: "$#,##0.00;-$#,##0.00",
              },
            ],
            headerRow: 7,
            dataRows: { start: 8 },
            internalSheets: [
              {
                id: "calc-account-register",
                columns: [{ id: "calculation" }, { id: "value" }],
                headerRow: 1,
                presentation: { frozenHeaderRows: 0, frozenColumns: 0, hiddenGridlines: true },
              },
            ],
            presentation: { frozenHeaderRows: 7, frozenColumns: 0, hiddenGridlines: true },
          },
        ],
      },
      {
        createdTabs: ["account-register", "calc-account-register"],
        sheets: {
          accounts,
          "account-register": makeSheet(),
          "calc-account-register": makeSheet(2),
          transactions: makeSheet(),
          "tab-layout": { getLastRow: () => 1 },
        },
      },
    );

    expect(operations).toContainEqual(["setValue", "A4", ["Time range"]]);
    expect(operations).toContainEqual(["setValue", "A5", ["Account"]]);
    expect(operations).toContainEqual(["setColumnWidth", "3", [110]]);
    expect(operations).toContainEqual(["setValue", "C5", ["Date order"]]);
    expect(operations).toContainEqual(["setValue", "D5", ["Newest first"]]);
    expect(operations).toContainEqual(["setVerticalAlignment", "A4:F5", ["middle"]]);
    expect(
      operations.some(([method, address]) => method === "setDataValidation" && address === "D5"),
    ).toBe(true);
    expect(operations).toContainEqual(["merge", "A6:F6", []]);
    expect(
      operations.some(([method, address]) => method === "setValues" && address === "A2:B12"),
    ).toBe(true);
    expect(validations).toContainEqual({
      values: [
        "Last 12 months",
        "Last month",
        "Last quarter",
        "Last year",
        "This month",
        "This quarter",
        "This year",
        "Custom",
        "All dates",
      ],
    });
    expect(validations).toContainEqual({ values: ["Newest first", "Oldest first"] });
    expect(validations).toContainEqual({ range: "S2:S" });
    expect(
      operations.some(([method, address]) => method === "setFormula" && address === "A8"),
    ).toBe(true);
    expect(
      operations.some(([method, address]) => method === "setFormula" && address === "A6"),
    ).toBe(true);
    expect(
      operations.some(([method, address]) => method === "setFormula" && address === "B12"),
    ).toBe(true);
    expect(operations.some(([method]) => method === "setConditionalFormatRules")).toBe(true);
  });
});
