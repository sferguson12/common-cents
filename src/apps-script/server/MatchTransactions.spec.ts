import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it } from "vitest";

type Cell = string | number | boolean | Date;
type Range = {
  getValues: () => Cell[][];
  getFormulas: () => string[][];
  setValues: (values: Cell[][]) => Range;
  setValue: (value: Cell) => Range;
};
type Sheet = {
  values: Cell[][];
  formulas: string[][];
  getLastRow: () => number;
  getLastColumn: () => number;
  getMaxColumns: () => number;
  getRange: (row: number, column: number, rows?: number, columns?: number) => Range;
  deleteRow: (row: number) => void;
};
type Pair = {
  manualTransactionId: string;
  counterpartTransactionId: string;
  manualDate: string;
  counterpartDate: string;
  manualDescription: string;
  counterpartDescription: string;
  account: string;
  amount: number;
  counterpartSource: string;
  checkNumber: string;
  fullDescription: string;
};
type Decision = {
  manualTransactionId: string;
  counterpartTransactionId: string;
  decision: "approve" | "reject";
};
type SearchResult = {
  status: string;
  startDate: string;
  endDate: string;
  pairs: Pair[];
};

const transactionColumns = [
  "date",
  "description",
  "amount",
  "account",
  "accountId",
  "transactionId",
  "source",
  "sourceTransactionId",
  "institution",
  "checkNumber",
  "fullDescription",
  "metadata",
  "accountNumber",
  "month",
  "week",
  "dateAdded",
];

let failWriteNumber = -1;
let writeNumber = 0;

function makeSheet(columnCount: number, initialRows: number): Sheet {
  const values = Array.from({ length: initialRows }, () => Array<Cell>(columnCount).fill(""));
  const formulas = Array.from({ length: initialRows }, () => Array<string>(columnCount).fill(""));
  return {
    values,
    formulas,
    getLastRow: () => values.length,
    getLastColumn: () => columnCount,
    getMaxColumns: () => columnCount,
    getRange(row, column, rows = 1, columns = 1) {
      return {
        getValues: () =>
          Array.from({ length: rows }, (_, r) =>
            Array.from({ length: columns }, (_, c) => values[row - 1 + r][column - 1 + c]),
          ),
        getFormulas: () =>
          Array.from({ length: rows }, (_, r) =>
            Array.from({ length: columns }, (_, c) => formulas[row - 1 + r][column - 1 + c]),
          ),
        setValues(data) {
          writeNumber += 1;
          if (writeNumber === failWriteNumber) throw new Error("Spreadsheet write failed.");
          data.forEach((line, r) =>
            line.forEach((value, c) => {
              values[row - 1 + r][column - 1 + c] = value;
              formulas[row - 1 + r][column - 1 + c] = "";
            }),
          );
          return this;
        },
        setValue(value) {
          writeNumber += 1;
          if (writeNumber === failWriteNumber) throw new Error("Spreadsheet write failed.");
          values[row - 1][column - 1] = value;
          formulas[row - 1][column - 1] = "";
          return this;
        },
      };
    },
    deleteRow(row) {
      values.splice(row - 1, 1);
      formulas.splice(row - 1, 1);
    },
  };
}

function makeEnvironment() {
  failWriteNumber = -1;
  writeNumber = 0;
  const transactions = makeSheet(35, 1);
  const settings = makeSheet(7, 2);
  const layout = makeSheet(7, 30);
  transactions.values[0][0] = "Date";
  settings.values[0][0] = "Setting";
  const maps = [
    ...transactionColumns.map((id, index) => [
      "transactions",
      "Transactions",
      id,
      id,
      index * 2 + 1,
    ]),
    ["settings", "Settings", "setting", "Setting", 2],
    ["settings", "Settings", "value", "Value", 5],
  ];
  maps.forEach((map, index) => (layout.values[index + 1] = map as Cell[]));
  settings.values[1][1] = "Matching Date Range";
  settings.values[1][4] = 30;
  const sheets: Record<string, Sheet> = {
    Transactions: transactions,
    Settings: settings,
    "Tab Layout": layout,
  };
  const flushes: number[] = [];
  let timezoneReads = 0;
  const globals = createContext({
    Date,
    Utilities: {
      formatDate: (date: Date, _timezone: string, _format: string) =>
        date.toISOString().slice(0, 10),
      parseDate: (value: string) => new Date(`${value}T00:00:00.000Z`),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) => sheets[name] ?? null,
        getSpreadsheetTimeZone: () => {
          timezoneReads += 1;
          return "UTC";
        },
      }),
      flush: () => flushes.push(1),
    },
  });
  for (const file of [
    "shared/SpreadsheetValues.ts",
    "shared/TabLayout.ts",
    "shared/Settings.ts",
    "MatchTransactions.ts",
  ]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, globals);
  }
  function row(data: Record<string, Cell>, extra: Record<number, Cell> = {}) {
    const values = Array<Cell>(35).fill("");
    const formulas = Array<string>(35).fill("");
    for (const [id, value] of Object.entries(data)) {
      values[transactionColumns.indexOf(id) * 2] = value;
    }
    for (const [column, value] of Object.entries(extra)) values[Number(column) - 1] = value;
    transactions.values.push(values);
    transactions.formulas.push(formulas);
  }
  return {
    transactions,
    settings,
    globals,
    row,
    flushes,
    timezoneReads: () => timezoneReads,
    failAfterWrites: (count: number) => {
      failWriteNumber = writeNumber + count;
    },
  };
}

function transaction(overrides: Record<string, Cell> = {}): Record<string, Cell> {
  return {
    date: new Date("2026-06-10T00:00:00.000Z"),
    description: "Bill",
    amount: -25,
    account: "Checking",
    accountId: "account-1",
    transactionId: "manual-1",
    source: "Manual",
    sourceTransactionId: "",
    institution: "",
    checkNumber: "",
    fullDescription: "Bill details",
    metadata: JSON.stringify({ flaggedForMatching: true, unrelated: "keep" }),
    ...overrides,
  };
}

describe("transaction matching", () => {
  it("counts flagged manual rows, searches the global date range, and applies an approval", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(transaction({ date: new Date("2026-04-10T00:00:00.000Z"), transactionId: "outside" }));
    app.row(
      transaction({
        transactionId: "wrong-account",
        source: "CSV",
        metadata: "",
        accountId: "account-2",
      }),
    );
    app.row(
      transaction({ transactionId: "wrong-amount", source: "Plaid", metadata: "", amount: -24 }),
    );
    app.row(transaction({ transactionId: "manual-counterpart", source: "Manual", metadata: "{}" }));
    app.row(
      transaction({
        date: new Date("2026-06-12T00:00:00.000Z"),
        description: "Posted charge",
        amount: -25,
        transactionId: "csv-1",
        source: "CSV",
        sourceTransactionId: "",
        institution: "Bank",
        checkNumber: "0004",
        fullDescription: "Original merchant details",
        metadata: "",
      }),
    );
    const getDays = app.globals.getMatchingDateRange as () => number;
    const getCount = app.globals.getUnmatchedTransactionCount as () => number;
    const search = app.globals.searchTransactionMatches as (days: number) => {
      status: string;
      startDate: string;
      endDate: string;
      pairs: Pair[];
    };
    const apply = app.globals.applyTransactionMatchDecisions as (
      start: string,
      end: string,
      decisions: Decision[],
    ) => { status: string };

    expect(getDays()).toBe(30);
    expect(getCount()).toBe(2);
    expect(app.timezoneReads()).toBe(1);
    const result = search(200);
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toMatchObject({
      counterpartTransactionId: "csv-1",
      checkNumber: "0004",
    });
    expect(app.flushes).toHaveLength(1);
    const applied = apply(result.startDate, result.endDate, [
      {
        manualTransactionId: "manual-1",
        counterpartTransactionId: "csv-1",
        decision: "approve",
      },
    ]);
    expect(applied).toMatchObject({ status: "applied", message: "Transaction decisions applied." });
    expect(app.transactions.values.map((row) => row[10])).not.toContain("csv-1");
    const retained = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(retained[12]).toBe("CSV");
    expect(retained[0]).toEqual(new Date("2026-06-10T00:00:00.000Z"));
    expect(JSON.parse(String(retained[22]))).toEqual({ unrelated: "keep" });
  });

  it("remembers rejected internal transaction IDs and excludes them on later searches", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(
      transaction({
        transactionId: "csv-blank-external-id",
        source: "CSV",
        sourceTransactionId: "",
        metadata: "",
      }),
    );
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (
      start: string,
      end: string,
      decisions: Decision[],
    ) => { status: string };
    const firstSearch = search(200);
    expect(firstSearch.pairs).toHaveLength(1);
    expect(
      apply(firstSearch.startDate, firstSearch.endDate, [
        {
          manualTransactionId: "manual-1",
          counterpartTransactionId: "csv-blank-external-id",
          decision: "reject",
        },
      ]),
    ).toMatchObject({ status: "applied" });
    expect(JSON.parse(String(app.transactions.values[1][22]))).toEqual({
      flaggedForMatching: true,
      unrelated: "keep",
      rejectedTransactionIds: ["csv-blank-external-id"],
    });
    expect(search(200).pairs).toHaveLength(0);
  });

  it("updates the kept row and deletes its counterpart including unmapped content", () => {
    const app = makeEnvironment();
    app.row(transaction(), { 33: "kept owner value" });
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }), {
      33: "counterpart owner value",
    });
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (
      start: string,
      end: string,
      decisions: Decision[],
    ) => { status: string; message: string };
    const result = search(200);
    expect(
      apply(result.startDate, result.endDate, [
        {
          manualTransactionId: "manual-1",
          counterpartTransactionId: "csv-1",
          decision: "approve",
        },
      ]),
    ).toMatchObject({ status: "applied" });
    expect(app.transactions.values.map((row) => row[10])).toContain("manual-1");
    expect(app.transactions.values.map((row) => row[10])).not.toContain("csv-1");
    const kept = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(kept[32]).toBe("kept owner value");
  });

  it("allows deletion when the counterpart has values in mapped but unrequested transaction columns", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(
      transaction({
        transactionId: "csv-1",
        source: "CSV",
        metadata: "",
        accountNumber: "1234",
        month: new Date("2026-06-01T00:00:00.000Z"),
        week: new Date("2026-06-07T00:00:00.000Z"),
        dateAdded: new Date("2026-06-12T00:00:00.000Z"),
      }),
    );
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (
      start: string,
      end: string,
      decisions: Decision[],
    ) => { status: string; message: string };
    const result = search(200);

    expect(
      apply(result.startDate, result.endDate, [
        {
          manualTransactionId: "manual-1",
          counterpartTransactionId: "csv-1",
          decision: "approve",
        },
      ]),
    ).toMatchObject({ status: "applied" });
  });

  it("reports a partial result when a spreadsheet write fails after the apply starts", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (
      start: string,
      end: string,
      decisions: Decision[],
    ) => { status: string; message: string };
    const result = search(200);
    app.failAfterWrites(2);

    expect(
      apply(result.startDate, result.endDate, [
        {
          manualTransactionId: "manual-1",
          counterpartTransactionId: "csv-1",
          decision: "approve",
        },
      ]),
    ).toMatchObject({
      status: "partial",
      message: expect.stringContaining("Some changes may have been applied"),
    });
  });

  it("lets one candidate be approved and another rejected for the same manual row", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(
      transaction({
        transactionId: "csv-approve",
        source: "CSV",
        metadata: "",
        checkNumber: "0012",
      }),
    );
    app.row(
      transaction({
        transactionId: "csv-reject",
        source: "CSV",
        metadata: "",
        checkNumber: "0013",
      }),
    );
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (
      start: string,
      end: string,
      decisions: Decision[],
    ) => { status: string };
    const result = search(200);

    expect(result.pairs).toHaveLength(2);
    expect(
      apply(result.startDate, result.endDate, [
        {
          manualTransactionId: "manual-1",
          counterpartTransactionId: "csv-approve",
          decision: "approve",
        },
        {
          manualTransactionId: "manual-1",
          counterpartTransactionId: "csv-reject",
          decision: "reject",
        },
      ]),
    ).toMatchObject({ status: "applied" });
    expect(app.transactions.values.map((row) => row[10])).toContain("csv-reject");
    expect(app.transactions.values.map((row) => row[10])).not.toContain("csv-approve");
    const retained = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(retained[12]).toBe("CSV");
    expect(JSON.parse(String(retained[22]))).toEqual({ unrelated: "keep" });
  });
});
