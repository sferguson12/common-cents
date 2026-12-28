import { describe, expect, it } from "vitest";
import { createAppsScriptContext } from "./shared/testing/testHarness";

type Cell = string | number | boolean;
type Read = { row: number; column: number; rows: number; columns: number };
type Write = { row: number; column: number; values: Cell[][] };

function makeSheet(initial: Cell[][]) {
  const values = initial.map((row) => [...row]);
  const reads: Read[] = [];
  const writes: Write[] = [];
  let writeCount = 0;
  let failWriteNumber = -1;
  let failReads = false;
  return {
    values,
    reads,
    writes,
    setFailWriteNumber: (value: number) => (failWriteNumber = value),
    setFailReads: (value: boolean) => (failReads = value),
    getLastRow: () => values.length,
    getRange(row: number, column: number, rows = 1, columns = 1) {
      return {
        getValues: () => {
          reads.push({ row, column, rows, columns });
          if (failReads) throw new Error("Spreadsheet read failed.");
          return Array.from({ length: rows }, (_, rowIndex) =>
            Array.from(
              { length: columns },
              (_, columnIndex) => values[row - 1 + rowIndex]?.[column - 1 + columnIndex] ?? "",
            ),
          );
        },
        setValues: (next: Cell[][]) => {
          writeCount += 1;
          writes.push({ row, column, values: next.map((line) => [...line]) });
          if (writeCount === failWriteNumber) throw new Error("Spreadsheet write failed.");
          next.forEach((line, rowIndex) =>
            line.forEach((value, columnIndex) => {
              values[row - 1 + rowIndex][column - 1 + columnIndex] = value;
            }),
          );
          return this;
        },
      };
    },
  };
}

function makeEnvironment() {
  const transactions = makeSheet([
    ["Description", "Category", "Amount", "Account ID", "Institution", "Note"],
    ["Market 42", "", -12.5, "account-1", "Example Bank", "keep"],
    ["Market refund", "", 12.5, "account-1", "Example Bank", "keep"],
    ["Market already categorized", "Housing", -8, "account-1", "Example Bank", "keep"],
    ["Market other account", "", -2, "account-2", "Other Bank", "keep"],
    ["Market lower boundary", "", 0.01, "account-2", "Other Bank", "keep"],
    ["Market upper boundary", "", -0.01, "account-1", "Example Bank", "keep"],
    ["Unrelated", "", -1, "account-1", "Example Bank", "keep"],
  ]);
  const rules = makeSheet([
    [
      "Description",
      "Match Type",
      "Category",
      "Account",
      "Institution",
      "Min Amount",
      "Max Amount",
      "Description Override",
      "Account ID",
    ],
    [
      "Market",
      "",
      "Groceries",
      "Everyday — Example Bank",
      "",
      "",
      -0.01,
      "Neighborhood Market",
      "account-1",
    ],
    ["Market", "Contains", "Other Income", "", "", 0.01, "", "", ""],
  ]);
  const accounts = makeSheet([
    ["Sorted Account", "Sorted Account ID", "Sorted Institution"],
    ["Everyday — Example Bank", "account-1", "Example Bank"],
    ["Other — Other Bank", "account-2", "Other Bank"],
  ]);
  const layout = makeSheet([["Tab ID", "Tab Name", "Column ID", "Header", "Position"]]);
  const entries: Array<[string, string, string, number]> = [
    ["transactions", "Transactions", "description", 1],
    ["transactions", "Transactions", "category", 2],
    ["transactions", "Transactions", "amount", 3],
    ["transactions", "Transactions", "accountId", 4],
    ["transactions", "Transactions", "institution", 5],
    ["categorization-rules", "Categorization Rules", "description", 1],
    ["categorization-rules", "Categorization Rules", "matchType", 2],
    ["categorization-rules", "Categorization Rules", "category", 3],
    ["categorization-rules", "Categorization Rules", "account", 4],
    ["categorization-rules", "Categorization Rules", "institution", 5],
    ["categorization-rules", "Categorization Rules", "minAmount", 6],
    ["categorization-rules", "Categorization Rules", "maxAmount", 7],
    ["categorization-rules", "Categorization Rules", "descriptionOverride", 8],
    ["categorization-rules", "Categorization Rules", "accountId", 9],
    ["accounts", "Accounts", "sortedAccount", 1],
    ["accounts", "Accounts", "sortedAccountId", 2],
    ["accounts", "Accounts", "sortedInstitution", 3],
  ];
  entries.forEach(([tabId, tabName, columnId, position]) =>
    layout.values.push([tabId, tabName, columnId, columnId, position]),
  );
  const sheets = new Map([
    ["Transactions", transactions],
    ["Categorization Rules", rules],
    ["Accounts", accounts],
    ["Tab Layout", layout],
  ]);
  const flushes: number[] = [];
  const globals = createAppsScriptContext(
    {
      SpreadsheetApp: {
        getActiveSpreadsheet: () => ({
          getSheetByName: (name: string) => sheets.get(name) ?? null,
        }),
        flush: () => flushes.push(1),
      },
    },
    [
      "shared/TextValidation.ts",
      "shared/SpreadsheetValues.ts",
      "shared/TabLayout.ts",
      "CategorizeTransactions.ts",
    ],
  );
  return { transactions, rules, accounts, globals, flushes };
}

describe("manual transaction categorization", () => {
  it("applies the first matching rule to only uncategorized rows in the scan window", () => {
    const app = makeEnvironment();
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      status: string;
      scannedRows: number;
      categorizedTransactions: number;
      descriptionsReplaced: number;
      message: string;
    };

    const result = categorize(6);

    expect(result).toMatchObject({
      status: "completed",
      scannedRows: 6,
      categorizedTransactions: 4,
      descriptionsReplaced: 2,
    });
    expect(app.transactions.values[1]).toEqual([
      "Neighborhood Market",
      "Groceries",
      -12.5,
      "account-1",
      "Example Bank",
      "keep",
    ]);
    expect(app.transactions.values[2][1]).toBe("Other Income");
    expect(app.transactions.values[3][1]).toBe("Housing");
    expect(app.transactions.values[4][1]).toBe("");
    expect(app.transactions.values[5][1]).toBe("Other Income");
    expect(app.transactions.values[6][1]).toBe("Groceries");
    expect(app.transactions.values[7][1]).toBe("");
    expect(
      app.transactions.writes.map(({ row, column, values }) => [row, column, values.length]),
    ).toEqual([
      [2, 1, 1],
      [7, 1, 1],
      [2, 2, 2],
      [6, 2, 2],
    ]);
    expect(app.flushes).toHaveLength(1);
    expect(app.accounts.reads).toHaveLength(0);
  });

  it("stops when a selected account has no usable computed ID", () => {
    for (const accountId of ["", "#N/A"]) {
      const app = makeEnvironment();
      app.rules.values[1][8] = accountId;
      const categorize = app.globals.categorizeTransactions as (rows: number) => {
        status: string;
        message: string;
      };

      const result = categorize(100);

      expect(result).toMatchObject({
        status: "failed",
        message: "Rule row 2: Account could not be resolved to an ID.",
      });
      expect(app.transactions.reads).toHaveLength(0);
      expect(app.transactions.writes).toHaveLength(0);
      expect(app.accounts.reads).toHaveLength(0);
    }
  });

  it("rejects an invalid row count before reading spreadsheet data", () => {
    const app = makeEnvironment();
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      status: string;
      message: string;
    };

    const result = categorize(1.5);

    expect(result).toMatchObject({
      status: "failed",
      message: "Rows to scan must be a positive whole number.",
    });
    expect(app.rules.reads).toHaveLength(0);
    expect(app.transactions.reads).toHaveLength(0);
    expect(app.transactions.writes).toHaveLength(0);
  });

  it("stops on an incomplete rule before reading or writing transaction rows", () => {
    const app = makeEnvironment();
    app.rules.values[2][2] = "";
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      status: string;
      message: string;
    };

    const result = categorize(100);

    expect(result).toMatchObject({
      status: "failed",
      message: "Rule row 3: Category is required.",
    });
    expect(app.transactions.reads).toHaveLength(0);
    expect(app.transactions.writes).toHaveLength(0);
    expect(app.flushes).toHaveLength(0);
  });

  it("applies each literal description match type", () => {
    const app = makeEnvironment();
    app.rules.values.splice(1);
    app.rules.values.push(
      ["Market", "Contains", "Groceries", "", "", "", "", ""],
      ["Starts", "Starts With", "Housing", "", "", "", "", ""],
      ["Ends", "Ends With", "Utilities", "", "", "", "", ""],
      ["A*B", "Exact Match", "Shopping", "", "", "", "", ""],
    );
    app.transactions.values.splice(1);
    app.transactions.values.push(
      ["the Market stalls", "", -1, "account-1", "Example Bank", ""],
      ["Starts here", "", -1, "account-1", "Example Bank", ""],
      ["some Ends", "", -1, "account-1", "Example Bank", ""],
      ["A*B", "", -1, "account-1", "Example Bank", ""],
    );
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      categorizedTransactions: number;
    };

    const result = categorize(4);

    expect(result.categorizedTransactions).toBe(4);
    expect(app.transactions.values.slice(1).map((row) => row[1])).toEqual([
      "Groceries",
      "Housing",
      "Utilities",
      "Shopping",
    ]);
  });

  it("rejects an inverted amount range before scanning transactions", () => {
    const app = makeEnvironment();
    app.rules.values[1][5] = 1;
    app.rules.values[1][6] = -1;
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      status: string;
      message: string;
    };

    const result = categorize(100);

    expect(result).toMatchObject({
      status: "failed",
      message: "Rule row 2: Min Amount must not exceed Max Amount.",
    });
    expect(app.transactions.reads).toHaveLength(0);
    expect(app.transactions.writes).toHaveLength(0);
  });

  it("reports a read failure before any transaction writes", () => {
    const app = makeEnvironment();
    app.transactions.setFailReads(true);
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      status: string;
      message: string;
    };

    const result = categorize(100);

    expect(result).toMatchObject({
      status: "failed",
      message: "Could not categorize transactions.",
    });
    expect(app.transactions.writes).toHaveLength(0);
    expect(app.flushes).toHaveLength(0);
  });

  it("reports row ranges when a write fails after another write succeeded", () => {
    const app = makeEnvironment();
    app.transactions.setFailWriteNumber(2);
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      status: string;
      message: string;
    };

    const result = categorize(6);

    expect(result).toMatchObject({
      status: "partial",
      message:
        "Some changes may have been applied. Review Transactions rows 2, 7 before continuing.",
    });
    expect(app.transactions.writes).toHaveLength(2);
    expect(app.transactions.values[1][0]).toBe("Neighborhood Market");
    expect(app.transactions.values[6][0]).toBe("Market upper boundary");
    expect(app.transactions.values[1][1]).toBe("");
    expect(app.flushes).toHaveLength(0);
  });

  it("distinguishes empty rules from a scan with no matches and performs no writes", () => {
    const emptyRules = makeEnvironment();
    emptyRules.rules.values.splice(1);
    const categorizeEmpty = emptyRules.globals.categorizeTransactions as (rows: number) => {
      status: string;
      message: string;
    };
    expect(categorizeEmpty(100).message).toBe("No categorization rules are configured.");
    expect(emptyRules.transactions.reads).toHaveLength(0);
    expect(emptyRules.transactions.writes).toHaveLength(0);

    const noMatches = makeEnvironment();
    noMatches.rules.values[1][0] = "Never matching text";
    noMatches.rules.values[2][0] = "Never matching text";
    const categorizeNoMatches = noMatches.globals.categorizeTransactions as (rows: number) => {
      message: string;
    };
    expect(categorizeNoMatches(2).message).toBe(
      "Scanned 2 rows. No uncategorized transactions matched a rule.",
    );
    expect(noMatches.transactions.writes).toHaveLength(0);
    expect(noMatches.flushes).toHaveLength(0);
  });

  it("treats allocated but empty rule rows as an empty rules sheet", () => {
    const app = makeEnvironment();
    app.rules.values[1] = Array<Cell>(9).fill("");
    app.rules.values[2] = Array<Cell>(9).fill("");
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      message: string;
    };

    const result = categorize(100);

    expect(result.message).toBe("No categorization rules are configured.");
    expect(app.transactions.reads).toHaveLength(0);
    expect(app.transactions.writes).toHaveLength(0);
  });

  it("ignores formula errors in the computed ID column of a blank rule", () => {
    const app = makeEnvironment();
    app.rules.values.splice(1);
    app.rules.values.push(["", "", "", "", "", "", "", "", "#N/A"]);
    const categorize = app.globals.categorizeTransactions as (rows: number) => {
      status: string;
      message: string;
    };

    const result = categorize(100);

    expect(result).toMatchObject({
      status: "completed",
      message: "No categorization rules are configured.",
    });
    expect(app.transactions.reads).toHaveLength(0);
    expect(app.transactions.writes).toHaveLength(0);
  });
});
