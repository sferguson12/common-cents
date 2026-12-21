import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAppsScriptGlobals } from "./shared/testing/testHarness";

function formulaFunctionArgumentCount(formula: string, callStart: number): number {
  const open = formula.indexOf("(", callStart);
  let depth = 0;
  let insideString = false;
  let commas = 0;
  for (let index = open; index < formula.length; index += 1) {
    const character = formula[index];
    if (character === '"') {
      insideString = !insideString;
    } else if (!insideString && character === "(") {
      depth += 1;
    } else if (!insideString && character === ")") {
      depth -= 1;
      if (depth === 0) return commas + 1;
    } else if (!insideString && depth === 1 && character === ",") {
      commas += 1;
    }
  }
  throw new Error("Formula call is not closed.");
}

describe("Transaction Tracker report bootstrap", () => {
  const globals = loadAppsScriptGlobals({}, [
    "ReportDateRangeFormulas.ts",
    "TransactionTrackerReportBootstrap.ts",
  ]);

  it("builds all criteria and mapped transaction report formula", () => {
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
      accountIds: string,
      selectedGroup: string,
      selectedCategory: string,
      selectedInstitution: string,
      selectedAccountId: string,
      selectedAccount: string,
      selectedTag: string,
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
      "accountIds",
      "selectedGroup",
      "selectedCategory",
      "selectedInstitution",
      "selectedAccountId",
      "selectedAccount",
      "selectedTag",
    );

    expect(value).toContain("state,'Calc:Transaction Tracker'!$B$2");
    expect(value).toContain('IF(state="reversed-amount-bounds"');
    expect(value).toContain("Lower amount must be less than or equal to upper amount.");
    expect(value).toContain(
      "mask,MAP(dates,desc,note,amount,storedCategory,inst,accountIds,tag,LAMBDA(date,description,noteValue,amountValue,category,institution,accountId,tagValue",
    );
    expect(value).toContain('SUBSTITUTE(LOWER(description),LOWER($B$4),"")');
    expect(value).toContain('SUBSTITUTE(LOWER(noteValue),LOWER($D$4),"")');
    const normalizedTagExpression = 'LOWER(REGEXREPLACE(","&tagValue&",",", *,",","))';
    expect(value.split(normalizedTagExpression)).toHaveLength(3);
    expect(value).toContain('","&LOWER(selectedTag)&","');
    expect(value).not.toContain("$E$4");
    expect(value).toContain("LEN(noteValue)>0");
    expect(value).toContain("IF(ISNUMBER($B$5),amountValue>=$B$5,TRUE)");
    expect(value).toContain("IF(ISNUMBER($D$5),amountValue<=$D$5,TRUE)");
    expect(value).toContain('IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to))');
    expect(value).toContain("FILTER(source,mask)");
    expect(value).toContain(
      'IF(selectedAccount="",TRUE,AND(selectedAccountId<>"",accountId=selectedAccountId))',
    );
    expect(value).toContain(
      'SUMPRODUCT((categoryNames<>"")*(ARRAYFORMULA(LOWER(groups))=LOWER(selectedGroup)))=0',
    );
    expect(value).toContain(
      'AND(category<>"",SUMPRODUCT(ARRAYFORMULA(LOWER(groupCategories))=LOWER(category))>0)',
    );
    expect(value).toContain(
      '(categoryNames<>"")*(ARRAYFORMULA(LOWER(groups))=LOWER(selectedGroup))',
    );
    expect(value).toContain('XLOOKUP(LOWER(value),ARRAYFORMULA(LOWER(categoryNames)),groups,"",0)');
    expect(value).toContain(
      "XLOOKUP(LOWER(value),ARRAYFORMULA(LOWER(categoryNames)),categoryNames,value,0)",
    );
    expect(value).toContain('>0)),IF(selectedCategory="",TRUE');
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
    for (const formula of [formulas[0], formulas[2], formulas[3]]) {
      expect(formula.match(/\(/g)?.length).toBe(formula.match(/\)/g)?.length);
    }
    expect(formulaFunctionArgumentCount(formulas[0], formulas[0].indexOf("=IF"))).toBe(3);
    expect(formulaFunctionArgumentCount(formulas[2], formulas[2].indexOf("=IF"))).toBe(3);
    expect(formulaFunctionArgumentCount(formulas[3], formulas[3].indexOf("=IF"))).toBe(3);
    expect(formulas[0]).toContain("IF('Transaction Tracker'!B2=\"Custom\"");
    expect(formulas[0]).toContain('"missing-custom-dates"');
    expect(formulas[0]).toContain('"reversed-custom-dates"');
    expect(formulas[0]).toContain('"reversed-amount-bounds"');
    expect(formulas[0]).toContain("'Transaction Tracker'!H5=\"\"");
    expect(formulas[0]).toContain("'Transaction Tracker'!B5>'Transaction Tracker'!D5");
    expect(formulas[0]).toContain("LEN('Transaction Tracker'!B4)=0");
    expect(formulas[0]).toContain("LEN('Transaction Tracker'!D4)=0");
    expect(formulas[0]).toContain("ISNUMBER('Transaction Tracker'!B5)");
    expect(formulas[0]).toContain("ISNUMBER('Transaction Tracker'!D5)");
    expect(formulas[0]).toContain('"ready"');
    expect(formulas[1]).toBe("=TODAY()");
    expect(formulas[2]).toContain("EDATE");
    expect(formulas[2]).toContain("EOMONTH");
    expect(formulas[3]).toContain("EOMONTH");
    const optionFormulas = globals.transactionTrackerOptionFormulas_ as () => string[];
    const options = optionFormulas();
    expect(options[2]).toContain('COLUMN_REF("transactions","institution")');
    expect(options[3]).toContain('COLUMN_REF("transactions","accountId")');
    expect(options[3]).not.toContain('COLUMN_REF("accounts"');
    expect(options[3]).toContain("Account ID");
    expect(options[4]).toContain('COLUMN_REF("transactions","tags")');
    expect(options[4]).toContain("REGEXREPLACE");
    expect(options[4]).toContain("TOCOL");
    expect(options[4]).toContain('REGEXREPLACE(cells,",",",x")');
    expect(options[4]).toContain('REGEXREPLACE(tokens,"^x","")');
    expect(options[4]).toContain('nonemptyCount,COUNTIF(trimmed,"<>")');
    expect(options[4].indexOf("nonemptyCount,COUNTIF")).toBeLessThan(
      options[4].indexOf("nonblank,FILTER"),
    );
    expect(options[0]).toContain('COUNTIFS(category,"<>",group,"<>")=0');
    expect(options[3]).toContain('IF(name="",bank,IF(bank="",name,name&" — "&bank))');
    expect(options[0]).toContain("UNIQUE(ARRAYFORMULA(LOWER(values)))");
    expect(options[0]).toContain('XLOOKUP(value,ARRAYFORMULA(LOWER(values)),values,"",0)');
    expect(options[0]).toContain('VSTACK("Group",');
    expect(options[2]).toContain("UNIQUE(ARRAYFORMULA(LOWER(values)))");
    expect(options[2]).toContain('XLOOKUP(value,ARRAYFORMULA(LOWER(values)),values,"",0)');
  });

  it("places summary, filters and results below the title and provisions 5000 result rows", () => {
    const operations: Array<[string, ...unknown[]]> = [];
    const writes: Array<[string, unknown[], ...unknown[]]> = [];
    const banding = {
      setHeaderRowColor: (color: string) => {
        operations.push(["setHeaderRowColor", color]);
        return banding;
      },
      setFirstRowColor: (color: string) => {
        operations.push(["setFirstRowColor", color]);
        return banding;
      },
      setSecondRowColor: (color: string) => {
        operations.push(["setSecondRowColor", color]);
        return banding;
      },
    };
    const makeRange = (address: unknown[]) => {
      const write = (method: string, ...values: unknown[]) => {
        writes.push([method, address, ...values]);
      };
      const range = {
        address,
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
        setHorizontalAlignment: (alignment: string) => {
          write("setHorizontalAlignment", alignment);
          return range;
        },
        setFontWeight: (weight: string) => {
          write("setFontWeight", weight);
          return range;
        },
        setWrap: (wrap: boolean) => {
          write("setWrap", wrap);
          return range;
        },
        merge: () => {
          operations.push(["merge", address]);
          return range;
        },
        applyRowBanding: (...args: unknown[]) => {
          operations.push(["applyRowBanding", address, ...args]);
          return banding;
        },
      };
      return range;
    };
    const reportRanges: unknown[][] = [];
    const conditionalRules: Array<Record<string, unknown>> = [];
    const reportSheet = {
      getRange: (...args: unknown[]) => {
        reportRanges.push(args);
        return makeRange(args);
      },
      getMaxRows: () => 5005,
      insertRowsAfter: (...args: unknown[]) => operations.push(["insertRowsAfter", ...args]),
      setColumnWidth: () => undefined,
      setRowHeight: (row: number, height: number) => operations.push(["setRowHeight", row, height]),
      setFrozenRows: (rows: number) => operations.push(["setFrozenRows", rows]),
      setHiddenGridlines: (hidden: boolean) => operations.push(["setHiddenGridlines", hidden]),
      setConditionalFormatRules: (rules: unknown[]) =>
        operations.push(["setConditionalFormatRules", rules]),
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
      getMaxRows: () => 251,
      getMaxColumns: () => 9,
      insertRowsAfter: (...args: number[]) => operations.push(["insertRowsAfter", ...args]),
      hideSheet: () => operations.push(["hideSheet"]),
    };
    const scriptGlobals = loadAppsScriptGlobals(
      {
        SpreadsheetApp: {
          BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
          newConditionalFormatRule: () => {
            const rule: Record<string, unknown> = {};
            const builder = {
              whenNumberGreaterThan: (value: number) => {
                rule.condition = ["greaterThan", value];
                return builder;
              },
              whenNumberLessThan: (value: number) => {
                rule.condition = ["lessThan", value];
                return builder;
              },
              setFontColor: (color: string) => {
                rule.fontColor = color;
                return builder;
              },
              setRanges: (ranges: unknown[]) => {
                rule.ranges = ranges;
                return builder;
              },
              build: () => {
                conditionalRules.push(rule);
                return rule;
              },
            };
            return builder;
          },
          newDataValidation: () => ({
            requireValueInList: () => validation,
            requireValueInRange: () => validation,
            requireDate: () => validation,
            requireCheckbox: () => validation,
            requireFormulaSatisfied: () => validation,
          }),
        },
      },
      ["ReportDateRangeFormulas.ts", "TransactionTrackerReportBootstrap.ts"],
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
          transactionColors: {
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
          },
        },
      },
      {
        createdTabs: ["transaction-tracker", "calc-transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
          categories: { getMaxRows: () => 401 },
        },
      },
    );

    expect(writes).toContainEqual([
      "setValues",
      ["A9:I9"],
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
    expect(writes).toContainEqual(["setFormula", ["A10"], expect.any(String)]);
    expect(writes).toContainEqual([
      "setFormula",
      ["A7"],
      expect.stringContaining("'Calc:Transaction Tracker'!$B$2"),
    ]);
    expect(writes).toContainEqual([
      "setFormula",
      ["A8"],
      expect.stringContaining('IF(\'Calc:Transaction Tracker\'!$B$2="ready",""'),
    ]);
    expect(writes).toContainEqual(["setFormula", ["G8"], expect.stringContaining("SUM(G10:G)")]);
    expect(writes).toContainEqual(["setValue", ["A3"], "Group"]);
    expect(writes).toContainEqual(["setValue", ["A4"], "Description"]);
    expect(writes).toContainEqual(["setValue", ["C4"], "Note"]);
    expect(writes).toContainEqual(["setValue", ["G4"], "Has Note"]);
    expect(writes).toContainEqual(["setValue", ["A5"], "Amount >="]);
    expect(writes).toContainEqual(["setValue", ["C5"], "Amount <="]);
    expect(writes).toContainEqual(["setValue", ["G5"], "Tag"]);
    expect(operations).toContainEqual(["merge", ["H5:I5"]]);
    expect(writes).toContainEqual(["setValue", ["H4"], false]);
    expect(writes).toContainEqual(["setNumberFormat", ["B4"], "@"]);
    expect(writes).toContainEqual(["setNumberFormat", ["D4:F4"], "@"]);
    for (const cell of ["B5", "D5"]) {
      expect(writes).toContainEqual(["setNumberFormat", [cell], "$#,##0.00;-$#,##0.00"]);
    }
    expect(writes).toContainEqual(["setBackground", ["A7:I8"], "#164E63"]);
    expect(conditionalRules).toEqual([
      {
        condition: ["greaterThan", 0],
        fontColor: "#15803D",
        ranges: [expect.objectContaining({ address: ["G10:G"] })],
      },
      {
        condition: ["lessThan", 0],
        fontColor: "#DC2626",
        ranges: [expect.objectContaining({ address: ["G10:G"] })],
      },
    ]);
    expect(reportRanges).toContainEqual(["G10:G"]);
    expect(writes).not.toContainEqual(["setHorizontalAlignment", ["G7"], "right"]);
    expect(writes).toContainEqual(["setHorizontalAlignment", ["G8"], "right"]);
    expect(writes).toContainEqual(["setVerticalAlignment", ["A1:I5"], "middle"]);
    for (const labelCell of ["A2", "C2", "E2", "G2", "A3", "C3", "E3", "G3"]) {
      expect(writes).toContainEqual(["setBackground", [labelCell], "#164E63"]);
      expect(writes).toContainEqual(["setFontSize", [labelCell], 11]);
      expect(writes).toContainEqual(["setVerticalAlignment", [labelCell], "middle"]);
      expect(writes).toContainEqual(["setFontColor", [labelCell], "#FFFFFF"]);
      expect(writes).toContainEqual(["setFontWeight", [labelCell], "bold"]);
    }
    for (const inputCell of ["B2", "D2", "F2", "H2", "B3", "D3", "F3", "H3:I3"]) {
      expect(writes).toContainEqual(["setBackground", [inputCell], "#DCFCE7"]);
    }
    for (const inputCell of ["B4", "D4:F4", "H4", "B5", "D5"]) {
      expect(writes).toContainEqual(["setBackground", [inputCell], "#DCFCE7"]);
    }
    for (const labelCell of ["A4", "C4", "G4", "A5", "C5"]) {
      expect(writes).toContainEqual(["setFontWeight", [labelCell], "bold"]);
    }
    expect(writes).not.toContainEqual(["setBackground", ["B2:D2"], expect.any(String)]);
    expect(writes).not.toContainEqual(["setBackground", ["F2:H2"], expect.any(String)]);
    expect(operations).toContainEqual(["setFrozenRows", 9]);
    expect(operations).toContainEqual(["setHiddenGridlines", false]);
    expect(operations).toContainEqual(["insertRowsAfter", 5005, 4]);
    expect(operations).toContainEqual(["applyRowBanding", ["A9:I"], "LIGHT_GREY", true, false]);
    expect(operations).toContainEqual(["setHeaderRowColor", "#164E63"]);
    expect(operations).toContainEqual(["setFirstRowColor", "#FFFFFF"]);
    expect(operations).toContainEqual(["setSecondRowColor", "#F1F5F9"]);
    expect(operations).toContainEqual(["insertRowsAfter", 251, 150]);
    expect(operations).toContainEqual(["merge", ["H3:I3"]]);
    expect(operations).not.toContainEqual(["merge", ["B4:C4"]]);
    expect(operations).toContainEqual(["merge", ["D4:F4"]]);
    for (const row of [1, 2, 3, 4, 5]) {
      expect(operations).toContainEqual(["setRowHeight", row, 30]);
    }
    for (const cell of ["B3", "D3", "F3", "H3:I3", "H5:I5"]) {
      expect(writes).toContainEqual(["setDataValidation", [cell]]);
    }
    const definition = JSON.parse(
      readFileSync(
        new URL("./config/reports/transaction-tracker-definition.json", import.meta.url),
        "utf8",
      ),
    ) as { rows: number };
    expect(definition.rows).toBe(5009);
    expect(helperWrites).toContainEqual([
      "setValues",
      ["A1:B6"],
      [
        ["Calculation", "Value"],
        ["Criteria state", ""],
        ["Today", ""],
        ["Effective From", ""],
        ["Effective To", ""],
        ["Selected Account ID", ""],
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
    expect(helperWrites).toContainEqual([
      "setFormula",
      ["B6"],
      '=IF(\'Transaction Tracker\'!H3="","",XLOOKUP(\'Transaction Tracker\'!H3,G2:G,H2:H,"",0))',
    ]);
    expect(helperWrites).toContainEqual(["setFontFamily", [1, 1, 251, 9], "Overpass"]);
    expect(helperWrites).toContainEqual(["setFontSize", [1, 1, 251, 9], 10]);
    expect(helperWrites).toContainEqual(["setFontColor", [1, 1, 251, 9], "#1F2937"]);
    expect(helperWrites).toContainEqual(["setBackground", ["A1:B1"], "#164E63"]);
    expect(helperWrites).toContainEqual(["setBackground", ["D1:I1"], "#164E63"]);
    expect(helperWrites).toContainEqual(["setFontSize", ["A1:B1"], 11]);
    expect(helperWrites).toContainEqual(["setFontSize", ["D1:I1"], 11]);
    expect(helperWrites).toContainEqual(["setVerticalAlignment", ["D1:I1"], "middle"]);
    expect(helperWrites).toContainEqual(["setHorizontalAlignment", ["D1:I1"], "left"]);
    expect(helperWrites).toContainEqual(["setVerticalAlignment", ["A1:B1"], "middle"]);
    expect(helperWrites).toContainEqual(["setHorizontalAlignment", ["A1:B1"], "left"]);
    expect(helperWrites).toContainEqual(["setFontColor", ["A1:B1"], "#FFFFFF"]);
    expect(helperWrites).toContainEqual(["setFontColor", ["D1:I1"], "#FFFFFF"]);
    expect(helperWrites).toContainEqual(["setFontWeight", ["D1:I1"], "bold"]);
    expect(helperWrites).toContainEqual(["setWrap", ["D1:I1"], true]);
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
          transactionColors: {
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
          },
        },
      },
      {
        createdTabs: ["transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
          categories: { getMaxRows: () => 401 },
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
          transactionColors: {
            positiveAmountText: "#15803D",
            negativeAmountText: "#DC2626",
          },
        },
      },
      {
        createdTabs: ["calc-transaction-tracker"],
        sheets: {
          "transaction-tracker": reportSheet,
          "calc-transaction-tracker": helperSheet,
          transactions: { getMaxRows: () => 1501 },
          categories: { getMaxRows: () => 401 },
        },
      },
    );
    expect(writes).toEqual([]);
    expect(helperWrites.length).toBeGreaterThan(0);
  });
});
