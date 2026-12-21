import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { afterEach, describe, expect, it, vi } from "vitest";

type Cell = string | number | Date;

type TestSheet = {
  name: string;
  values: Cell[][];
  formulas: string[][];
  rowCount: number;
  insertBeforeCalls: number[];
  copiedFormats: Array<[number, number]>;
  getLastRow: () => number;
  getMaxRows: () => number;
  getRange: (row: number, column: number, rows?: number, columns?: number) => TestRange;
  insertRowsBefore: (row: number, howMany?: number) => void;
  insertRowsAfter: (row: number, howMany?: number) => void;
};

type TestRange = {
  getValues: () => Cell[][];
  getFormulas: () => string[][];
  getValue: () => Cell;
  getFormula: () => string;
  setValue: (value: Cell) => TestRange;
  setValues: (values: Cell[][]) => TestRange;
  copyFormatToRange: (
    sheet: TestSheet,
    startColumn: number,
    endColumn: number,
    startRow: number,
    endRow: number,
  ) => void;
};

type BalanceResult = { status: "created" | "failed" | "uncertain"; message: string; id?: string };
type BalanceInput =
  | { kind: "manual"; accountId: string; balance: number; date: string }
  | { kind: "plaid"; accountId: string; balance: number; retrievedAt: Date };

const balanceColumns = [
  "date",
  "time",
  "account",
  "accountNumber",
  "accountId",
  "balanceId",
  "institution",
  "balance",
  "type",
  "class",
  "accountStatus",
  "month",
  "week",
  "quarter",
  "year",
  "dateAdded",
];
const accountColumns = [
  "name",
  "accountNumber",
  "accountId",
  "institution",
  "type",
  "class",
  "closedDate",
  "source",
  "visibility",
];

function makeSheet(name: string, rows: number, columns: number): TestSheet {
  const sheet: TestSheet = {
    name,
    values: Array.from({ length: rows }, () => Array<Cell>(columns).fill("")),
    formulas: Array.from({ length: rows }, () => Array<string>(columns).fill("")),
    rowCount: rows,
    insertBeforeCalls: [],
    copiedFormats: [],
    getLastRow() {
      for (let row = sheet.rowCount - 1; row >= 0; row -= 1) {
        if (sheet.values[row].some((value) => value !== "") || sheet.formulas[row].some(Boolean)) {
          return row + 1;
        }
      }
      return 0;
    },
    getMaxRows: () => sheet.rowCount,
    getRange(row, column, rowCount = 1, columnCount = 1) {
      return {
        getValues: () =>
          Array.from({ length: rowCount }, (_, rowIndex) =>
            Array.from(
              { length: columnCount },
              (_, columnIndex) =>
                sheet.values[row - 1 + rowIndex]?.[column - 1 + columnIndex] ?? "",
            ),
          ),
        getFormulas: () =>
          Array.from({ length: rowCount }, (_, rowIndex) =>
            Array.from(
              { length: columnCount },
              (_, columnIndex) =>
                sheet.formulas[row - 1 + rowIndex]?.[column - 1 + columnIndex] ?? "",
            ),
          ),
        getValue: () => sheet.values[row - 1]?.[column - 1] ?? "",
        getFormula: () => sheet.formulas[row - 1]?.[column - 1] ?? "",
        setValue(value) {
          sheet.values[row - 1][column - 1] =
            typeof value === "string" && value.startsWith("'=") ? value.slice(1) : value;
          sheet.formulas[row - 1][column - 1] = "";
          return this;
        },
        setValues(values) {
          values.forEach((valuesRow, rowIndex) =>
            valuesRow.forEach((value, columnIndex) => {
              sheet.values[row - 1 + rowIndex][column - 1 + columnIndex] =
                typeof value === "string" && value.startsWith("'=") ? value.slice(1) : value;
              sheet.formulas[row - 1 + rowIndex][column - 1 + columnIndex] = "";
            }),
          );
          return this;
        },
        copyFormatToRange(_target, startColumn, endColumn, startRow, endRow) {
          for (let row = startRow; row <= endRow; row += 1) {
            for (let column = startColumn; column <= endColumn; column += 1) {
              sheet.copiedFormats.push([row, column]);
            }
          }
        },
      };
    },
    insertRowsBefore(row, howMany = 1) {
      sheet.insertBeforeCalls.push(row);
      for (let index = 0; index < howMany; index += 1) {
        sheet.values.splice(row - 1, 0, Array<Cell>(columns).fill(""));
        sheet.formulas.splice(row - 1, 0, Array<string>(columns).fill(""));
      }
      sheet.rowCount += howMany;
    },
    insertRowsAfter(row, howMany = 1) {
      sheet.insertRowsBefore(row + 1, howMany);
    },
  };
  return sheet;
}

function makeEnvironment(timezone = "UTC") {
  const accounts = makeSheet("Accounts", 10, 9);
  const history = makeSheet("Balance History", 4, 16);
  const layout = makeSheet("Tab Layout", 40, 7);
  layout.values[0] = [
    "Tab",
    "Tab Name",
    "Column",
    "Header",
    "Column Index",
    "Column Letter",
    "Reference",
  ];
  const mapped = [
    { id: "accounts", sheet: accounts, columns: accountColumns },
    { id: "balance-history", sheet: history, columns: balanceColumns },
  ];
  let layoutRow = 1;
  for (const tab of mapped) {
    tab.columns.forEach((id, index) => {
      const position = index + 1;
      tab.sheet.values[0][position - 1] = id;
      layout.values[layoutRow] = [tab.id, tab.sheet.name, id, id, position, "A", ""];
      layoutRow += 1;
    });
  }
  accounts.values[1] = [
    "Main Checking",
    "=00123",
    "account-1",
    "Bank",
    "Checking",
    "Asset",
    "",
    "Manual",
    "Show",
  ];
  accounts.values[2] = [
    "Closed Card",
    "4444",
    "account-2",
    "Card Co",
    "Credit",
    "Liability",
    46000,
    "CSV",
    "Show",
  ];
  history.values[0] = [...balanceColumns, "Owner note", "Extra"];
  const sheets: Record<string, TestSheet> = {
    Accounts: accounts,
    "Balance History": history,
    "Tab Layout": layout,
  };
  const uuid = vi.fn(() => "balance-id");
  const formatDate = (date: Date, _timezone: string, pattern: string): string => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const part = (type: string) => parts.find((value) => value.type === type)?.value ?? "00";
    if (pattern === "yyyy-MM-dd") return `${part("year")}-${part("month")}-${part("day")}`;
    if (pattern === "HH:mm:ss.SSS")
      return `${part("hour")}:${part("minute")}:${part("second")}.${String(date.getUTCMilliseconds()).padStart(3, "0")}`;
    throw new Error(`Unexpected format: ${pattern}`);
  };
  const spreadsheet = {
    getSheetByName: (name: string) => sheets[name] ?? null,
    getSpreadsheetTimeZone: () => timezone,
  };
  const context = createContext({
    Date,
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet },
    Utilities: { getUuid: uuid, formatDate },
  });
  const sourceDirectory = new URL("./", import.meta.url);
  for (const file of ["shared/SpreadsheetValues.ts", "shared/TabLayout.ts", "BalanceHistory.ts"]) {
    const source = readFileSync(new URL(file, sourceDirectory), "utf8");
    runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context, {
      filename: file,
    });
  }
  return {
    accounts,
    history,
    record: context.recordBalanceHistory_ as (input: BalanceInput) => BalanceResult,
    recordBatch: context.recordPlaidBalanceHistoryBatch_ as (
      entries: Array<{ accountId: string; balance: number; retrievedAt: Date }>,
      submittedAt: Date,
    ) => BalanceResult,
    uuid,
  };
}

function valueAt(sheet: TestSheet, row: number, id: string): Cell {
  return sheet.values[row - 1][balanceColumns.indexOf(id)];
}

describe("Balance History", () => {
  it("inserts a sorted Plaid balance batch while preserving existing adjacent cells", () => {
    const { history, recordBatch } = makeEnvironment();
    history.values[1][14] = "owner data";
    const result = recordBatch(
      [
        { accountId: "account-1", balance: 10, retrievedAt: new Date("2026-12-01T09:00:00.000Z") },
        { accountId: "account-1", balance: 20, retrievedAt: new Date("2026-12-02T09:00:00.000Z") },
      ],
      new Date("2026-12-03T12:00:00.000Z"),
    );
    expect(result.status).toBe("created");
    expect(valueAt(history, 2, "balance")).toBe(20);
    expect(valueAt(history, 3, "balance")).toBe(10);
    expect(valueAt(history, 2, "dateAdded")).toBe(46359);
    expect(history.values[3][14]).toBe("owner data");
  });

  it("orders repeated local times by UTC sync time during a daylight saving fallback", () => {
    const { history, recordBatch } = makeEnvironment("America/New_York");
    recordBatch(
      [
        { accountId: "account-1", balance: 45, retrievedAt: new Date("2026-11-01T05:45:00.000Z") },
        { accountId: "account-1", balance: 30, retrievedAt: new Date("2026-11-01T06:30:00.000Z") },
      ],
      new Date("2026-11-02T12:00:00.000Z"),
    );
    expect(valueAt(history, 2, "balance")).toBe(45);
    expect(valueAt(history, 3, "balance")).toBe(30);
    expect(valueAt(history, 2, "time")).toBeGreaterThan(valueAt(history, 3, "time") as number);
  });

  afterEach(() => vi.useRealTimers());

  it("defines the balance history tab columns and hidden calendar period fields", () => {
    const workbook = JSON.parse(
      readFileSync(new URL("config/workbook-definition.json", import.meta.url), "utf8"),
    );
    const definition = JSON.parse(
      readFileSync(new URL("config/tabs/balance-history-definition.json", import.meta.url), "utf8"),
    );
    expect(workbook.tabOrder).toContain("balance-history");
    expect(workbook.tabDefinitions).toContain("balance-history");
    expect(definition.tab.initialDataRows).toBe(1000);
    expect(definition.tab.columns.map((column: { id: string }) => column.id)).toEqual(
      balanceColumns,
    );
    expect(definition.tab.hiddenColumns).toEqual(["month", "week", "quarter", "year"]);
    expect(
      definition.tab.columns.some((column: { id: string }) => column.id.startsWith("source")),
    ).toBe(false);
    expect(
      definition.tab.columns.map((column: { widthPixels: number }) => column.widthPixels),
    ).toEqual([100, 100, 200, 100, 150, 150, 150, 100, 150, 100, 120, 100, 100, 100, 100, 100]);
    expect(
      definition.tab.columns.find((column: { id: string }) => column.id === "time")
        ?.horizontalAlignment,
    ).toBe("left");
    expect(
      definition.tab.columns
        .filter((column: { id: string }) =>
          [
            "account",
            "accountNumber",
            "accountId",
            "balanceId",
            "institution",
            "type",
            "class",
            "accountStatus",
          ].includes(column.id),
        )
        .every((column: { numberFormat?: string }) => column.numberFormat === "@"),
    ).toBe(true);
  });

  it("inserts manual and Plaid snapshots newest first and preserves the account snapshot", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T01:02:03.000Z"));
    const { accounts, history, record, uuid } = makeEnvironment();
    accounts.formulas[1][5] = '=XLOOKUP("Checking")';
    history.values[1][14] = "owner data";

    const older = record({
      kind: "plaid",
      accountId: "account-1",
      balance: 0,
      retrievedAt: new Date("2026-11-30T23:58:00.000Z"),
    });
    const newer = record({
      kind: "manual",
      accountId: "account-2",
      balance: -42.5,
      date: "2026-12-01",
    });

    expect(older.status).toBe("created");
    expect(newer.status).toBe("created");
    expect(history.insertBeforeCalls).toEqual([2, 2]);
    expect(history.rowCount).toBe(6);
    expect(valueAt(history, 2, "account")).toBe("Closed Card");
    expect(valueAt(history, 2, "accountStatus")).toBe("Closed");
    expect(valueAt(history, 2, "balance")).toBe(-42.5);
    expect(valueAt(history, 2, "date")).toBe(46357);
    expect(valueAt(history, 2, "time")).toBe(0);
    expect(valueAt(history, 2, "dateAdded")).toBe(46357);
    expect(valueAt(history, 2, "month")).toBe(46357);
    expect(valueAt(history, 2, "week")).toBe(46355);
    expect(valueAt(history, 2, "quarter")).toBe(46296);
    expect(valueAt(history, 2, "year")).toBe(46023);
    expect(valueAt(history, 3, "accountNumber")).toBe("=00123");
    expect(valueAt(history, 3, "class")).toBe("Asset");
    expect(valueAt(history, 3, "accountStatus")).toBe("Active");
    expect(valueAt(history, 3, "balance")).toBe(0);
    expect(valueAt(history, 3, "date")).toBe(46356);
    expect(valueAt(history, 3, "time")).toBeCloseTo((23 * 3600 + 58 * 60) / 86400);
    expect(valueAt(history, 3, "dateAdded")).toBe(46357);
    expect(valueAt(history, 3, "month")).toBe(46327);
    expect(valueAt(history, 3, "week")).toBe(46355);
    expect(valueAt(history, 3, "quarter")).toBe(46296);
    expect(valueAt(history, 3, "year")).toBe(46023);
    expect(history.values[3][14]).toBe("owner data");
    expect(uuid).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it("places equal timestamps before matching rows and inserts even where a blank row exists", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T10:00:00.000Z"));
    const { history, record } = makeEnvironment();
    const timestamp = new Date("2026-12-01T09:00:00.000Z");
    record({ kind: "plaid", accountId: "account-1", balance: 10, retrievedAt: timestamp });
    record({ kind: "plaid", accountId: "account-1", balance: 20, retrievedAt: timestamp });

    expect(history.insertBeforeCalls).toEqual([2, 2]);
    expect(history.rowCount).toBe(6);
    expect(valueAt(history, 2, "balance")).toBe(20);
    expect(valueAt(history, 3, "balance")).toBe(10);
    vi.useRealTimers();
  });

  it("orders Plaid balances by fractional-second retrieval times", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T10:01:00.000Z"));
    const { history, record } = makeEnvironment();
    record({
      kind: "plaid",
      accountId: "account-1",
      balance: 90,
      retrievedAt: new Date("2026-12-01T10:00:00.900Z"),
    });
    record({
      kind: "plaid",
      accountId: "account-1",
      balance: 10,
      retrievedAt: new Date("2026-12-01T10:00:00.100Z"),
    });

    expect(history.insertBeforeCalls).toEqual([2, 3]);
    expect(valueAt(history, 2, "balance")).toBe(90);
    expect(valueAt(history, 3, "balance")).toBe(10);
    expect(valueAt(history, 2, "time")).toBeGreaterThan(valueAt(history, 3, "time") as number);
    vi.useRealTimers();
  });

  it("places a delayed Plaid balance after balances retrieved more recently", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T10:00:00.000Z"));
    const { history, record } = makeEnvironment();
    record({ kind: "manual", accountId: "account-1", balance: 80, date: "2026-12-02" });
    record({
      kind: "plaid",
      accountId: "account-1",
      balance: 70,
      retrievedAt: new Date("2026-11-30T23:58:00.000Z"),
    });

    expect(history.insertBeforeCalls).toEqual([2, 3]);
    expect(valueAt(history, 2, "balance")).toBe(80);
    expect(valueAt(history, 3, "balance")).toBe(70);
    expect(valueAt(history, 3, "dateAdded")).toBe(46358);
    vi.useRealTimers();
  });

  it("uses the entered manual date, midnight time, and submission date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T16:20:00.000Z"));
    const { history, record } = makeEnvironment();

    const result = record({
      kind: "manual",
      accountId: "account-1",
      balance: 123.45,
      date: "2026-12-10",
    });

    expect(result.status).toBe("created");
    expect(valueAt(history, 2, "date")).toBe(46366);
    expect(valueAt(history, 2, "time")).toBe(0);
    expect(valueAt(history, 2, "dateAdded")).toBe(46371);
    expect(valueAt(history, 2, "month")).toBe(46357);
    expect(valueAt(history, 2, "week")).toBe(46362);
    expect(valueAt(history, 2, "quarter")).toBe(46296);
    expect(valueAt(history, 2, "year")).toBe(46023);
    vi.useRealTimers();
  });

  it("derives quarter and year starts from the recorded date across year boundaries", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T12:00:00.000Z"));
    const { history, recordBatch } = makeEnvironment();

    recordBatch(
      [
        {
          accountId: "account-1",
          balance: 50,
          retrievedAt: new Date("2027-01-01T00:15:00.000Z"),
        },
      ],
      new Date("2027-01-02T12:00:00.000Z"),
    );

    expect(valueAt(history, 2, "date")).toBe(46388);
    expect(valueAt(history, 2, "month")).toBe(46388);
    expect(valueAt(history, 2, "week")).toBe(46383);
    expect(valueAt(history, 2, "quarter")).toBe(46388);
    expect(valueAt(history, 2, "year")).toBe(46388);
    vi.useRealTimers();
  });

  it("inserts a manual entry according to its entered date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-15T16:20:00.000Z"));
    const { history, record } = makeEnvironment();
    record({
      kind: "plaid",
      accountId: "account-1",
      balance: 110,
      retrievedAt: new Date("2026-12-11T12:00:00.000Z"),
    });
    record({
      kind: "plaid",
      accountId: "account-1",
      balance: 90,
      retrievedAt: new Date("2026-12-09T12:00:00.000Z"),
    });

    record({
      kind: "manual",
      accountId: "account-1",
      balance: 100,
      date: "2026-12-10",
    });

    expect(history.insertBeforeCalls).toEqual([2, 3, 3]);
    expect(valueAt(history, 2, "balance")).toBe(110);
    expect(valueAt(history, 3, "balance")).toBe(100);
    expect(valueAt(history, 3, "date")).toBe(46366);
    expect(valueAt(history, 3, "time")).toBe(0);
    expect(valueAt(history, 3, "dateAdded")).toBe(46371);
    expect(valueAt(history, 4, "balance")).toBe(90);
    vi.useRealTimers();
  });

  it("does not record a manual balance for a hidden or Plaid account", () => {
    const { accounts, history, record, uuid } = makeEnvironment();
    accounts.values[1][7] = "Plaid";

    expect(
      record({ kind: "manual", accountId: "account-1", balance: 10, date: "2026-12-01" }),
    ).toMatchObject({ status: "failed", message: expect.stringContaining("Manual or CSV") });
    accounts.values[1][7] = "Manual";
    accounts.values[1][8] = "Hide";
    expect(
      record({ kind: "manual", accountId: "account-1", balance: 10, date: "2026-12-01" }),
    ).toMatchObject({ status: "failed", message: expect.stringContaining("visible") });
    expect(history.insertBeforeCalls).toEqual([]);
    expect(uuid).not.toHaveBeenCalled();
  });

  it("does not insert a row for an unknown account or unusable amount", () => {
    const { history, record, uuid } = makeEnvironment();

    expect(
      record({ kind: "manual", accountId: "missing", balance: 10, date: "2026-12-01" }).status,
    ).toBe("failed");
    expect(
      record({
        kind: "manual",
        accountId: "account-1",
        balance: Number.NaN,
        date: "2026-12-01",
      }).status,
    ).toBe("failed");
    expect(history.insertBeforeCalls).toEqual([]);
    expect(history.rowCount).toBe(4);
    expect(uuid).not.toHaveBeenCalled();
  });

  it("reports uncertain writes after row insertion begins", () => {
    const { history, record } = makeEnvironment();
    history.insertRowsBefore = () => {
      throw new Error("Sheets write failed");
    };

    expect(
      record({ kind: "manual", accountId: "account-1", balance: 10, date: "2026-12-01" }),
    ).toMatchObject({
      status: "uncertain",
      message: expect.stringContaining("may have completed"),
    });
  });
});
