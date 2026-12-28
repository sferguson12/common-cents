import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAppsScriptContext } from "./shared/testing/testHarness";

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
  readCalls: RangeRead[];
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
type ManualRowRecord = { transactionId: string; row: number; metadata: string };
type CounterpartRowRecord = {
  transactionId: string;
  row: number;
  source: string;
  sourceTransactionId: string;
  checkNumber: string;
  fullDescription: string;
  statementDate: string;
};
type RangeRead = { row: number; column: number; rows: number; columns: number };
type Decision = {
  manualTransactionId: string;
  counterpartTransactionId: string;
  decision: "approve" | "reject";
};
type Offer = { manualTransactionId: string; counterpartTransactionId: string };
type SearchResult = {
  status: string;
  startDate: string;
  endDate: string;
  pairs: Pair[];
  manualRows: ManualRowRecord[];
  counterpartRows: CounterpartRowRecord[];
};
type ApplyRequest = {
  offers: Offer[];
  manualRows: ManualRowRecord[];
  counterpartRows: CounterpartRowRecord[];
  decisions: Decision[];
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
  "statementDate",
];

let failWriteNumber = -1;
let writeNumber = 0;

function makeSheet(columnCount: number, initialRows: number): Sheet {
  const values = Array.from({ length: initialRows }, () => Array<Cell>(columnCount).fill(""));
  const formulas = Array.from({ length: initialRows }, () => Array<string>(columnCount).fill(""));
  return {
    values,
    formulas,
    readCalls: [],
    getLastRow: () => values.length,
    getLastColumn: () => columnCount,
    getMaxColumns: () => columnCount,
    getRange(row, column, rows = 1, columns = 1) {
      return {
        getValues: () => {
          this.readCalls.push({ row, column, rows, columns });
          return Array.from({ length: rows }, (_, r) =>
            Array.from({ length: columns }, (_, c) => values[row - 1 + r][column - 1 + c]),
          );
        },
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
  const globals = createAppsScriptContext(
    {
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
    },
    [
      "shared/TextValidation.ts",
      "shared/SpreadsheetValues.ts",
      "shared/TabLayout.ts",
      "shared/Settings.ts",
      "MatchTransactions.ts",
    ],
  );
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
    statementDate: "",
    metadata: JSON.stringify({ flaggedForMatching: true, unrelated: "keep" }),
    ...overrides,
  };
}

function makeApplyRequest(result: SearchResult, decisions: Decision[]): ApplyRequest {
  return {
    offers: result.pairs.map(({ manualTransactionId, counterpartTransactionId }) => ({
      manualTransactionId,
      counterpartTransactionId,
    })),
    manualRows: result.manualRows,
    counterpartRows: result.counterpartRows,
    decisions,
  };
}

describe("transaction matching", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-27T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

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
        statementDate: 46185,
        metadata: "",
      }),
    );
    const getDays = app.globals.getMatchingDateRange as () => number;
    const getCount = app.globals.getUnmatchedTransactionCount as () => number;
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
      message: string;
    };

    expect(getDays()).toBe(30);
    expect(getCount()).toBe(2);
    expect(app.timezoneReads()).toBe(1);
    app.transactions.readCalls.length = 0;
    const result = search(200);
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]).toMatchObject({
      counterpartTransactionId: "csv-1",
      checkNumber: "0004",
    });
    expect(result.manualRows).toEqual([
      {
        transactionId: "manual-1",
        row: 2,
        metadata: JSON.stringify({ flaggedForMatching: true, unrelated: "keep" }),
      },
    ]);
    expect(result.counterpartRows).toEqual([
      {
        transactionId: "csv-1",
        row: 7,
        source: "CSV",
        sourceTransactionId: "",
        checkNumber: "0004",
        fullDescription: "Original merchant details",
        statementDate: "2026-06-12",
      },
    ]);
    expect(app.transactions.readCalls).toHaveLength(23);
    expect(app.transactions.readCalls.filter((call) => call.column === 1)).toEqual([
      { row: 2, column: 1, rows: 6, columns: 1 },
    ]);
    expect(
      app.transactions.readCalls
        .filter((call) => call.column !== 1)
        .every(
          (call) => (call.row === 2 && call.rows === 1) || (call.row === 4 && call.rows === 4),
        ),
    ).toBe(true);
    expect(app.flushes).toHaveLength(1);
    app.transactions.readCalls.length = 0;
    const applied = apply(
      makeApplyRequest(result, [
        {
          manualTransactionId: "manual-1",
          counterpartTransactionId: "csv-1",
          decision: "approve",
        },
      ]),
    );
    expect(applied).toMatchObject({ status: "applied", message: "Transaction decisions applied." });
    expect(app.transactions.readCalls).toHaveLength(0);
    expect(app.transactions.values.map((row) => row[10])).not.toContain("csv-1");
    const retained = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(retained[12]).toBe("CSV");
    expect(retained[14]).toBe("");
    expect(retained[18]).toBe("0004");
    expect(retained[20]).toBe("Original merchant details");
    expect(retained[0]).toEqual(new Date("2026-06-10T00:00:00.000Z"));
    expect(retained[32]).toBe(46185);
    expect(JSON.parse(String(retained[22]))).toEqual({ unrelated: "keep" });
  });

  it("falls back to empty metadata when a stored value is blank", () => {
    const app = makeEnvironment();
    app.row(transaction({ metadata: "" }));
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));

    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    expect(search(200).pairs).toEqual([]);
  });

  it("skips nonfinite matching amounts even when both amounts are equal", () => {
    const app = makeEnvironment();
    app.row(transaction({ amount: Infinity }));
    app.row(
      transaction({ transactionId: "csv-infinite", source: "CSV", metadata: "", amount: Infinity }),
    );

    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    expect(search(200).pairs).toEqual([]);
  });

  it("rejects empty or nonstring review transaction IDs before writing", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
    };
    const result = search(200);
    const decisions = [
      {
        manualTransactionId: "manual-1",
        counterpartTransactionId: "csv-1",
        decision: "approve" as const,
      },
    ];
    const invalidReviews: ApplyRequest[] = [];
    const invalidIds = ["", 42];
    const corruptReview = (
      change: (review: ApplyRequest, invalidId: string | number) => void,
      invalidId: string | number,
    ) => {
      const review = makeApplyRequest(result, decisions);
      change(review, invalidId);
      invalidReviews.push(review);
    };
    for (const invalidId of invalidIds) {
      corruptReview((review, value) => {
        review.manualRows[0] = {
          ...review.manualRows[0],
          transactionId: value as unknown as string,
        };
      }, invalidId);
      corruptReview((review, value) => {
        review.counterpartRows[0] = {
          ...review.counterpartRows[0],
          transactionId: value as unknown as string,
        };
      }, invalidId);
      corruptReview((review, value) => {
        review.offers[0] = {
          ...review.offers[0],
          manualTransactionId: value as unknown as string,
        };
      }, invalidId);
      corruptReview((review, value) => {
        review.offers[0] = {
          ...review.offers[0],
          counterpartTransactionId: value as unknown as string,
        };
      }, invalidId);
      corruptReview((review, value) => {
        review.decisions[0] = {
          ...review.decisions[0],
          counterpartTransactionId: value as unknown as string,
        };
      }, invalidId);
      corruptReview((review, value) => {
        review.decisions[0] = {
          ...review.decisions[0],
          manualTransactionId: value as unknown as string,
        };
      }, invalidId);
    }
    const before = JSON.stringify(app.transactions.values);

    for (const review of invalidReviews) expect(apply(review)).toMatchObject({ status: "failed" });

    expect(JSON.stringify(app.transactions.values)).toBe(before);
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
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
    };
    const firstSearch = search(200);
    expect(firstSearch.pairs).toHaveLength(1);
    expect(
      apply(
        makeApplyRequest(firstSearch, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-blank-external-id",
            decision: "reject",
          },
        ]),
      ),
    ).toMatchObject({ status: "applied" });
    expect(JSON.parse(String(app.transactions.values[1][22]))).toEqual({
      flaggedForMatching: true,
      unrelated: "keep",
      rejectedTransactionIds: ["csv-blank-external-id"],
    });
    expect(search(200).pairs).toHaveLength(0);
  });

  it("approves a match when optional counterpart text fields are blank", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(
      transaction({
        transactionId: "csv-blank-fields",
        source: "CSV",
        sourceTransactionId: "",
        checkNumber: "",
        fullDescription: "",
        metadata: "",
      }),
    );
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
    };
    const result = search(200);

    expect(result.counterpartRows[0]).toMatchObject({
      sourceTransactionId: "",
      checkNumber: "",
      fullDescription: "",
      statementDate: "",
    });
    expect(
      apply(
        makeApplyRequest(result, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-blank-fields",
            decision: "approve",
          },
        ]),
      ),
    ).toMatchObject({ status: "applied" });
    const retained = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(retained[14]).toBe("");
    expect(retained[18]).toBe("");
    expect(retained[20]).toBe("");
  });

  it("keeps the imported statement date when matching reconciled duplicates", () => {
    const app = makeEnvironment();
    app.row(transaction({ statementDate: 46184 }));
    app.row(
      transaction({
        transactionId: "csv-1",
        source: "CSV",
        metadata: "",
        statementDate: 46185,
      }),
    );
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
    };
    const result = search(200);

    expect(result.counterpartRows[0].statementDate).toBe("2026-06-12");
    expect(
      apply(
        makeApplyRequest(result, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-1",
            decision: "approve",
          },
        ]),
      ),
    ).toMatchObject({ status: "applied" });
    const retained = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(retained[32]).toBe(46185);
  });

  it("clears the manual statement date when its imported counterpart is unreconciled", () => {
    const app = makeEnvironment();
    app.row(transaction({ statementDate: 46184 }));
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
    };
    const result = search(200);
    expect(
      apply(
        makeApplyRequest(result, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-1",
            decision: "approve",
          },
        ]),
      ),
    ).toMatchObject({ status: "applied" });
    const retained = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(retained[32]).toBe("");
  });

  it("rejects an invalid imported statement date before writing match changes", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
    };
    const result = search(200);
    result.counterpartRows[0].statementDate = "not-a-date";
    const before = JSON.stringify(app.transactions.values);

    expect(
      apply(
        makeApplyRequest(result, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-1",
            decision: "approve",
          },
        ]),
      ),
    ).toMatchObject({ status: "failed" });
    expect(JSON.stringify(app.transactions.values)).toBe(before);
  });

  it("batches required field reads per contiguous in-window row range", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(
      transaction({
        date: new Date("2020-01-01T00:00:00.000Z"),
        transactionId: "outside-window",
        source: "CSV",
        metadata: "",
      }),
    );
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    app.transactions.readCalls.length = 0;

    const result = search(200);

    expect(result.pairs).toHaveLength(1);
    expect(app.transactions.readCalls).toHaveLength(23);
    expect(app.transactions.readCalls.filter((call) => call.column === 1)).toEqual([
      { row: 2, column: 1, rows: 3, columns: 1 },
    ]);
    const detailReads = app.transactions.readCalls.filter((call) => call.column !== 1);
    expect(detailReads).toHaveLength(22);
    expect(detailReads.every((call) => call.rows === 1 && [2, 4].includes(call.row))).toBe(true);
  });

  it("skips detail reads when no transaction dates are in the search window", () => {
    const app = makeEnvironment();
    app.row(
      transaction({
        date: new Date("2000-01-01T00:00:00.000Z"),
        source: "CSV",
        metadata: "",
      }),
    );
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    app.transactions.readCalls.length = 0;

    const result = search(0);

    expect(result.pairs).toEqual([]);
    expect(result.manualRows).toEqual([]);
    expect(result.counterpartRows).toEqual([]);
    expect(app.transactions.readCalls).toEqual([{ row: 2, column: 1, rows: 1, columns: 1 }]);
  });

  it("updates the kept row and deletes its counterpart including unmapped content", () => {
    const app = makeEnvironment();
    app.row(transaction(), { 35: "kept owner value" });
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }), {
      35: "counterpart owner value",
    });
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
      message: string;
    };
    const result = search(200);
    expect(
      apply(
        makeApplyRequest(result, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-1",
            decision: "approve",
          },
        ]),
      ),
    ).toMatchObject({ status: "applied" });
    expect(app.transactions.values.map((row) => row[10])).toContain("manual-1");
    expect(app.transactions.values.map((row) => row[10])).not.toContain("csv-1");
    const kept = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(kept[34]).toBe("kept owner value");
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
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
      message: string;
    };
    const result = search(200);

    expect(
      apply(
        makeApplyRequest(result, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-1",
            decision: "approve",
          },
        ]),
      ),
    ).toMatchObject({ status: "applied" });
  });

  it("reports a partial result when a spreadsheet write fails after the apply starts", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
      message: string;
    };
    const result = search(200);
    app.failAfterWrites(2);

    expect(
      apply(
        makeApplyRequest(result, [
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-1",
            decision: "approve",
          },
        ]),
      ),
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
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
    };
    const result = search(200);

    expect(result.pairs).toHaveLength(2);
    expect(
      apply(
        makeApplyRequest(result, [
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
      ),
    ).toMatchObject({ status: "applied" });
    expect(app.transactions.values.map((row) => row[10])).toContain("csv-reject");
    expect(app.transactions.values.map((row) => row[10])).not.toContain("csv-approve");
    const retained = app.transactions.values.find((row) => row[10] === "manual-1")!;
    expect(retained[12]).toBe("CSV");
    expect(JSON.parse(String(retained[22]))).toEqual({ unrelated: "keep" });
  });

  it("rejects incomplete or incompatible review decisions before writing", () => {
    const app = makeEnvironment();
    app.row(transaction());
    app.row(transaction({ transactionId: "csv-1", source: "CSV", metadata: "" }));
    app.row(transaction({ transactionId: "csv-2", source: "Plaid", metadata: "" }));
    const search = app.globals.searchTransactionMatches as (days: number) => SearchResult;
    const apply = app.globals.applyTransactionMatchDecisions as (review: ApplyRequest) => {
      status: string;
      message: string;
    };
    const result = search(200);
    expect(result.pairs).toHaveLength(2);
    const before = JSON.stringify(app.transactions.values);
    const oneDecision = {
      manualTransactionId: "manual-1",
      counterpartTransactionId: "csv-1",
      decision: "reject" as const,
    };

    expect(apply(makeApplyRequest(result, []))).toMatchObject({
      status: "failed",
      message: expect.stringContaining("decision"),
    });
    expect(apply(makeApplyRequest(result, [oneDecision, oneDecision]))).toMatchObject({
      status: "failed",
      message: expect.stringContaining("decision"),
    });
    expect(
      apply(
        makeApplyRequest(result, [
          oneDecision,
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "unknown",
            decision: "reject",
          },
        ]),
      ),
    ).toMatchObject({ status: "failed" });
    expect(
      apply(
        makeApplyRequest(result, [
          { ...oneDecision, decision: "approve" },
          {
            manualTransactionId: "manual-1",
            counterpartTransactionId: "csv-2",
            decision: "approve",
          },
        ]),
      ),
    ).toMatchObject({ status: "failed", message: expect.stringContaining("Approvals") });
    expect(JSON.stringify(app.transactions.values)).toBe(before);
  });
});
