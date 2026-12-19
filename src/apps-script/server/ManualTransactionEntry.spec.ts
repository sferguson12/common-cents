import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";
import { describe, expect, it, vi } from "vitest";

type TestSheet = {
  name: string;
  values: Array<Array<string | number | Date>>;
  formulas: string[][];
  notes: string[][];
  getName: () => string;
  getLastRow: () => number;
  getLastColumn: () => number;
  getMaxRows: () => number;
  getMaxColumns: () => number;
  getRange: (row: number, column: number, rows?: number, columns?: number) => TestRange;
  insertRowsBefore: (row: number, howMany?: number) => void;
  insertRowsAfter: (row: number, howMany?: number) => void;
};

type TestRange = {
  row: number;
  column: number;
  rows: number;
  columns: number;
  getValues: () => Array<Array<string | number | Date>>;
  getFormulas: () => string[][];
  getNotes: () => string[][];
  setValues: (values: Array<Array<string | number | Date>>) => TestRange;
  getDataValidations: () => Array<Array<unknown>>;
  setDataValidations: (values: Array<Array<unknown>>) => TestRange;
  copyFormatToRange: (
    sheet: TestSheet,
    column: number,
    columnEnd: number,
    row: number,
    rowEnd: number,
  ) => void;
};

type ManualTransactionInput = {
  type: "Withdrawal" | "Deposit" | "Transfer";
  date: string;
  amount: string;
  accountId: string;
  category: string;
  destinationAccountId: string;
  destinationCategory: string;
  description: string;
  note: string;
  tags: string;
  checkNumber: string;
  flaggedForMatching: boolean;
};

type EntryOptions = {
  today: string;
  accounts: Array<{ id: string; label: string }>;
  categories: string[];
};

type SaveResult = { status: "created" | "failed"; message: string; inserted: number };
type TransactionAccount = { id: string; name: string; accountNumber: string; institution: string };

const accountColumns = [
  "accountId",
  "institution",
  "name",
  "accountNumber",
  "visibility",
  "source",
];
const categoryColumns = ["visibility", "category", "type"];
const transactionColumns = [
  "description",
  "date",
  "amount",
  "accountId",
  "account",
  "institution",
  "category",
  "note",
  "tags",
  "checkNumber",
  "accountNumber",
  "transactionId",
  "transferId",
  "source",
  "sourceTransactionId",
  "fullDescription",
  "month",
  "week",
  "dateAdded",
  "statementDate",
  "metadata",
];

const headerFor = (id: string): string =>
  id.replace(/[A-Z]/g, (letter) => ` ${letter}`).replace(/^./, (letter) => letter.toUpperCase());

function makeSheet(name: string, rows: number, columns: number): TestSheet {
  let rowCount = rows;
  const sheet: TestSheet = {
    name,
    values: Array.from({ length: rows }, () => Array<string | number | Date>(columns).fill("")),
    formulas: Array.from({ length: rows }, () => Array<string>(columns).fill("")),
    notes: Array.from({ length: rows }, () => Array<string>(columns).fill("")),
    getName: () => name,
    getLastRow() {
      for (let row = rowCount - 1; row >= 0; row -= 1) {
        if (sheet.values[row].some((value) => value !== "") || sheet.formulas[row].some(Boolean)) {
          return row + 1;
        }
      }
      return 0;
    },
    getLastColumn() {
      for (let column = columns - 1; column >= 0; column -= 1) {
        if (
          sheet.values.some((row) => row[column] !== "") ||
          sheet.formulas.some((row) => Boolean(row[column]))
        ) {
          return column + 1;
        }
      }
      return 0;
    },
    getMaxRows: () => rowCount,
    getMaxColumns: () => columns,
    getRange(row, column, height = 1, width = 1) {
      return {
        row,
        column,
        rows: height,
        columns: width,
        getValues: () =>
          Array.from({ length: height }, (_, rowIndex) =>
            Array.from(
              { length: width },
              (_, columnIndex) => sheet.values[row - 1 + rowIndex][column - 1 + columnIndex],
            ),
          ),
        getFormulas: () =>
          Array.from({ length: height }, (_, rowIndex) =>
            Array.from(
              { length: width },
              (_, columnIndex) => sheet.formulas[row - 1 + rowIndex][column - 1 + columnIndex],
            ),
          ),
        getNotes: () =>
          Array.from({ length: height }, (_, rowIndex) =>
            Array.from(
              { length: width },
              (_, columnIndex) => sheet.notes[row - 1 + rowIndex][column - 1 + columnIndex],
            ),
          ),
        getDataValidations: () => Array.from({ length: height }, () => Array(width).fill(null)),
        setDataValidations() {
          return this;
        },
        copyFormatToRange() {},
        setValues(values) {
          values.forEach((valuesRow, rowIndex) =>
            valuesRow.forEach((value, columnIndex) => {
              const targetRow = row - 1 + rowIndex;
              const targetColumn = column - 1 + columnIndex;
              sheet.values[targetRow][targetColumn] =
                typeof value === "string" && value.startsWith("'=") ? value.slice(1) : value;
              sheet.formulas[targetRow][targetColumn] = "";
            }),
          );
          return this;
        },
      };
    },
    insertRowsBefore(row, howMany = 1) {
      for (let index = 0; index < howMany; index += 1) {
        const newRow = () => Array<string | number | Date>(columns).fill("");
        sheet.values.splice(row - 1, 0, newRow());
        sheet.formulas.splice(row - 1, 0, Array<string>(columns).fill(""));
        sheet.notes.splice(row - 1, 0, Array<string>(columns).fill(""));
      }
      rowCount += howMany;
    },
    insertRowsAfter(row, howMany = 1) {
      sheet.insertRowsBefore(row + 1, howMany);
    },
  };
  return sheet;
}

function makeEnvironment(transactionDataRows = 5): {
  accounts: TestSheet;
  categories: TestSheet;
  transactions: TestSheet;
  getOptions: () => EntryOptions;
  save: (input: ManualTransactionInput) => SaveResult;
  createRows: (
    input: ManualTransactionInput,
    account: TransactionAccount,
    destinationAccount: TransactionAccount | null,
    date: Date,
    dateAdded: Date,
  ) => unknown[];
} {
  const accounts = makeSheet("Account Registry", 6, 10);
  const categories = makeSheet("Category Registry", 6, 8);
  const transactions = makeSheet("Transaction Log", transactionDataRows + 1, 50);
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
  const tabMaps = [
    { id: "accounts", name: accounts.name, columns: accountColumns, sheet: accounts },
    { id: "categories", name: categories.name, columns: categoryColumns, sheet: categories },
    {
      id: "transactions",
      name: transactions.name,
      columns: transactionColumns,
      sheet: transactions,
    },
  ];
  let layoutRow = 1;
  for (const tab of tabMaps) {
    tab.columns.forEach((id, index) => {
      const position = tab.id === "transactions" ? index * 2 + 1 : tab.columns.length - index;
      const columns = Math.max(tab.sheet.getMaxColumns(), position);
      for (const row of tab.sheet.values) while (row.length < columns) row.push("");
      for (const row of tab.sheet.formulas) while (row.length < columns) row.push("");
      for (const row of tab.sheet.notes) while (row.length < columns) row.push("");
      tab.sheet.values[0][position - 1] = headerFor(id);
      layout.values[layoutRow] = [tab.id, tab.name, id, headerFor(id), position, "A", ""];
      layoutRow += 1;
    });
  }
  const sheets: Record<string, TestSheet> = {
    [accounts.name]: accounts,
    [categories.name]: categories,
    [transactions.name]: transactions,
    "Tab Layout": layout,
  };
  let uuidIndex = 0;
  const uuids = ["transaction-1", "transaction-2", "transfer-1", "transaction-3"];
  const context = createContext({
    Date,
    Utilities: {
      getUuid: () => uuids[uuidIndex++] ?? `generated-${uuidIndex}`,
      formatDate: (date: Date) => date.toISOString().slice(0, 10),
      parseDate: (value: string) => new Date(`${value}T00:00:00.000Z`),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) => sheets[name] ?? null,
        getSpreadsheetTimeZone: () => "UTC",
      }),
    },
  });
  const sourceDirectory = new URL("./", import.meta.url);
  for (const file of [
    "shared/TextValidation.ts",
    "shared/SpreadsheetValues.ts",
    "shared/TabLayout.ts",
    "shared/TransactionRows.ts",
    "ManualTransactionEntry.ts",
  ]) {
    const source = readFileSync(new URL(file, sourceDirectory), "utf8");
    runInContext(transformSync(source, { loader: "ts", target: "es2020" }).code, context, {
      filename: file,
    });
  }

  return {
    accounts,
    categories,
    transactions,
    getOptions: context.getManualTransactionEntryOptions as () => EntryOptions,
    save: context.createManualTransaction as (input: ManualTransactionInput) => SaveResult,
    createRows: context.createManualTransactionRows_ as (
      input: ManualTransactionInput,
      account: TransactionAccount,
      destinationAccount: TransactionAccount | null,
      date: Date,
      dateAdded: Date,
    ) => unknown[],
  };
}

function column(sheet: TestSheet, id: string): number {
  return sheet.values[0].indexOf(headerFor(id)) + 1;
}

function setById(sheet: TestSheet, row: number, id: string, value: string | number | Date): void {
  sheet.values[row - 1][column(sheet, id) - 1] = value;
}

function getById(sheet: TestSheet, row: number, id: string): string | number | Date {
  return sheet.values[row - 1][column(sheet, id) - 1];
}

function dateValue(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function input(overrides: Partial<ManualTransactionInput> = {}): ManualTransactionInput {
  return {
    type: "Withdrawal",
    date: "2026-10-21",
    amount: "25.50",
    accountId: "checking-id",
    category: "Groceries",
    destinationAccountId: "",
    destinationCategory: "",
    description: "  Weekly shop  ",
    note: "Market",
    tags: "Food",
    checkNumber: "0007",
    flaggedForMatching: false,
    ...overrides,
  };
}

describe("manual transaction entry", () => {
  it("loads only visible accounts and categories with the workbook's current date", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "institution", "Bank");
    setById(app.accounts, 2, "visibility", "Show");
    setById(app.accounts, 3, "accountId", "hidden-id");
    setById(app.accounts, 3, "name", "Hidden");
    setById(app.accounts, 3, "visibility", "Hide");
    setById(app.accounts, 4, "accountId", "numeric-name-id");
    setById(app.accounts, 4, "name", 2026);
    setById(app.accounts, 4, "visibility", "Show");
    setById(app.categories, 2, "category", "Groceries");
    setById(app.categories, 2, "visibility", "Show");
    setById(app.categories, 3, "category", "Private");
    setById(app.categories, 3, "visibility", "Hide");
    setById(app.categories, 4, "category", 2026);
    setById(app.categories, 4, "visibility", "Show");
    setById(app.categories, 5, "category", "Savings");
    setById(app.categories, 5, "visibility", "Show");
    const accountRange = vi.spyOn(app.accounts, "getRange");
    const categoryRange = vi.spyOn(app.categories, "getRange");

    expect(app.getOptions()).toEqual({
      today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      accounts: [
        { id: "numeric-name-id", label: "2026" },
        { id: "checking-id", label: "Checking — Bank" },
      ],
      categories: ["2026", "Groceries", "Savings"],
    });
    expect(accountRange.mock.calls.map(([, , rows]) => rows)).toEqual([3, 3, 3, 3]);
    expect(categoryRange.mock.calls.map(([, , rows]) => rows)).toEqual([4, 4]);
  });

  it("writes a withdrawal with derived dates, account snapshots, and literal text", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "accountNumber", "1234");
    setById(app.accounts, 2, "institution", "Bank");
    setById(app.accounts, 2, "visibility", "Show");
    const result = app.save(input({ description: '=IMPORTDATA("private")' }));

    expect(result).toMatchObject({ status: "created", inserted: 1 });
    expect(getById(app.transactions, 2, "amount")).toBe(-25.5);
    expect(getById(app.transactions, 2, "account")).toBe("Checking");
    expect(getById(app.transactions, 2, "accountId")).toBe("checking-id");
    expect(getById(app.transactions, 2, "institution")).toBe("Bank");
    expect(getById(app.transactions, 2, "accountNumber")).toBe("1234");
    expect(getById(app.transactions, 2, "source")).toBe("Manual");
    expect(getById(app.transactions, 2, "description")).toBe('=IMPORTDATA("private")');
    expect(app.transactions.formulas[1][column(app.transactions, "description") - 1]).toBe("");
    expect(getById(app.transactions, 2, "fullDescription")).toBe('=IMPORTDATA("private")');
    expect(getById(app.transactions, 2, "checkNumber")).toBe("0007");
    expect(getById(app.transactions, 2, "transactionId")).toBe("transaction-1");
    expect(getById(app.transactions, 2, "date")).toBeInstanceOf(Date);
    expect(getById(app.transactions, 2, "month")).toBeInstanceOf(Date);
    expect(getById(app.transactions, 2, "week")).toBeInstanceOf(Date);
    expect(getById(app.transactions, 2, "dateAdded")).toBeInstanceOf(Date);
    expect(getById(app.transactions, 2, "metadata")).toBe("");
  });

  it("stores the checked matching flag in Metadata for each transfer leg", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");
    setById(app.accounts, 3, "accountId", "savings-id");
    setById(app.accounts, 3, "name", "Savings");
    setById(app.accounts, 3, "visibility", "Show");

    const result = app.save(
      input({
        type: "Transfer",
        destinationAccountId: "savings-id",
        destinationCategory: "Savings",
        flaggedForMatching: true,
      }),
    );

    expect(result).toMatchObject({ status: "created", inserted: 2 });
    expect(JSON.parse(String(getById(app.transactions, 2, "metadata")))).toEqual({
      flaggedForMatching: true,
    });
    expect(JSON.parse(String(getById(app.transactions, 3, "metadata")))).toEqual({
      flaggedForMatching: true,
    });
  });

  it("places a deposit before same-date rows and keeps a transfer pair together", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "accountNumber", "1234");
    setById(app.accounts, 2, "institution", "Bank");
    setById(app.accounts, 2, "visibility", "Show");
    setById(app.accounts, 3, "accountId", "savings-id");
    setById(app.accounts, 3, "name", "Savings");
    setById(app.accounts, 3, "accountNumber", "5678");
    setById(app.accounts, 3, "institution", "Bank");
    setById(app.accounts, 3, "visibility", "Show");
    setById(app.transactions, 2, "date", dateValue("2026-10-21"));
    setById(app.transactions, 2, "description", "Existing same-date row");
    setById(app.transactions, 2, "transactionId", "existing-id");
    app.transactions.values[1][1] = "Owner-managed field";

    const result = app.save(
      input({
        type: "Transfer",
        amount: "100",
        destinationAccountId: "savings-id",
        destinationCategory: "Savings",
      }),
    );

    expect(result).toMatchObject({ status: "created", inserted: 2 });
    expect(getById(app.transactions, 2, "accountId")).toBe("savings-id");
    expect(getById(app.transactions, 3, "accountId")).toBe("checking-id");
    expect(getById(app.transactions, 2, "accountNumber")).toBe("5678");
    expect(getById(app.transactions, 3, "accountNumber")).toBe("1234");
    expect(getById(app.transactions, 2, "amount")).toBe(100);
    expect(getById(app.transactions, 3, "amount")).toBe(-100);
    expect(getById(app.transactions, 2, "category")).toBe("Savings");
    expect(getById(app.transactions, 3, "category")).toBe("Groceries");
    expect(getById(app.transactions, 2, "transferId")).toBe("transfer-1");
    expect(getById(app.transactions, 3, "transferId")).toBe("transfer-1");
    expect(getById(app.transactions, 2, "transactionId")).toBe("transaction-1");
    expect(getById(app.transactions, 3, "transactionId")).toBe("transaction-2");
    expect(
      app.transactions.values
        .slice(0, 5)
        .map((row) => row[column(app.transactions, "description") - 1]),
    ).toEqual(["Description", "Weekly shop", "Weekly shop", "Existing same-date row", ""]);
    expect(app.transactions.values[3][1]).toBe("Owner-managed field");
  });

  it("uses text dates for row placement and skips blank date cells", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");
    setById(app.transactions, 2, "date", "2026-10-23");
    setById(app.transactions, 2, "description", "Later text date");
    setById(app.transactions, 3, "description", "Blank date");
    setById(app.transactions, 4, "date", dateValue("2026-10-20"));
    setById(app.transactions, 4, "description", "Earlier date");

    const result = app.save(input({ type: "Deposit", date: "2026-10-21" }));

    expect(result).toMatchObject({ status: "created", inserted: 1 });
    expect(getById(app.transactions, 2, "description")).toBe("Later text date");
    expect(getById(app.transactions, 3, "description")).toBe("Blank date");
    expect(getById(app.transactions, 4, "transactionId")).toBe("transaction-1");
    expect(getById(app.transactions, 5, "description")).toBe("Earlier date");
  });

  it("rejects transfer row creation without a destination account", () => {
    const app = makeEnvironment();
    const account = {
      id: "checking-id",
      name: "Checking",
      accountNumber: "1234",
      institution: "Bank",
    };
    const date = new Date("2026-10-21T00:00:00.000Z");

    expect(() => app.createRows(input({ type: "Transfer" }), account, null, date, date)).toThrow(
      "Select a destination account.",
    );
  });

  it("requires a category for transactions and a destination category for transfers", () => {
    const app = makeEnvironment();
    expect(app.save(input({ category: "" }))).toMatchObject({ status: "failed", inserted: 0 });
    expect(
      app.save(
        input({ type: "Transfer", destinationAccountId: "savings-id", destinationCategory: "" }),
      ),
    ).toMatchObject({ status: "failed", inserted: 0 });
  });

  it("inserts a newer date at the top and an older date after existing rows", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");
    setById(app.transactions, 2, "date", dateValue("2026-10-23"));
    setById(app.transactions, 2, "description", "Newer existing");
    setById(app.transactions, 2, "transactionId", "newer-existing");
    setById(app.transactions, 3, "date", dateValue("2026-10-20"));
    setById(app.transactions, 3, "description", "Older existing");
    setById(app.transactions, 3, "transactionId", "older-existing");

    app.save(input({ type: "Deposit", date: "2026-10-24", amount: "7.25" }));

    expect(getById(app.transactions, 2, "transactionId")).toBe("transaction-1");
    expect(getById(app.transactions, 3, "transactionId")).toBe("newer-existing");

    app.save(input({ type: "Deposit", date: "2026-10-19", amount: "3" }));

    expect(getById(app.transactions, 4, "transactionId")).toBe("older-existing");
    expect(getById(app.transactions, 5, "transactionId")).toBe("transaction-2");
  });

  it("reads dates in chunks and stops after finding the insertion row", () => {
    const app = makeEnvironment(50);
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");
    for (let row = 2; row <= 41; row += 1) {
      setById(app.transactions, row, "date", dateValue("2026-10-20"));
      setById(app.transactions, row, "description", `Existing ${row}`);
    }
    const getRange = vi.spyOn(app.transactions, "getRange");

    app.save(input({ type: "Deposit", date: "2026-10-21" }));

    const dateColumn = column(app.transactions, "date");
    const dateReads = getRange.mock.calls.filter(
      ([, readColumn, height, width]) =>
        readColumn === dateColumn && height !== undefined && height > 1 && width === 1,
    );
    expect(dateReads).toHaveLength(1);
    expect(dateReads[0]).toEqual([2, dateColumn, 25, 1]);
  });

  it("rejects invalid amount, type, and same-account transfers without writing", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");

    expect(app.save(input({ amount: "-5" }))).toMatchObject({ status: "failed", inserted: 0 });
    expect(app.save(input({ amount: "0" }))).toMatchObject({ status: "failed", inserted: 0 });
    expect(app.save(input({ amount: "not-a-number" }))).toMatchObject({
      status: "failed",
      inserted: 0,
    });
    expect(app.save(input({ amount: "1e309" }))).toMatchObject({ status: "failed", inserted: 0 });
    expect(
      app.save(input({ type: "Transfer", destinationAccountId: "checking-id" })),
    ).toMatchObject({
      status: "failed",
      inserted: 0,
    });
    expect(app.transactions.getLastRow()).toBe(1);
  });

  it("uses the date produced by Utilities.parseDate", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");

    const result = app.save(input({ date: "2026-02-30" }));

    expect(result).toMatchObject({ status: "created", inserted: 1 });
    expect((getById(app.transactions, 2, "date") as Date).toISOString()).toBe(
      "2026-03-02T00:00:00.000Z",
    );
  });

  it("accepts a leading decimal point as a dollar amount", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");

    app.save(input({ amount: ".50" }));

    expect(getById(app.transactions, 2, "amount")).toBe(-0.5);
  });

  it("writes the parsed amount as a number", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");

    app.save(input({ amount: "1.001" }));

    expect(getById(app.transactions, 2, "amount")).toBe(-1.001);
  });

  it("inserts new rows without overwriting existing row data or notes", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");
    setById(app.transactions, 2, "date", dateValue("2026-10-21"));
    setById(app.transactions, 2, "description", "Existing");
    app.transactions.notes[2][25] = "Owner note";

    const result = app.save(input());

    expect(result).toMatchObject({ status: "created", inserted: 1 });
    expect(getById(app.transactions, 2, "description")).toBe("Weekly shop");
    expect(getById(app.transactions, 3, "description")).toBe("Existing");
    expect(app.transactions.notes[3][25]).toBe("Owner note");
  });

  it("adds rows when the transaction grid has no blank rows", () => {
    const app = makeEnvironment();
    setById(app.accounts, 2, "accountId", "checking-id");
    setById(app.accounts, 2, "name", "Checking");
    setById(app.accounts, 2, "visibility", "Show");
    for (let row = 2; row <= 6; row += 1) {
      setById(app.transactions, row, "date", dateValue("2026-10-21"));
      setById(app.transactions, row, "description", `Existing ${row}`);
    }

    const result = app.save(input());

    expect(result).toMatchObject({ status: "created", inserted: 1 });
    expect(app.transactions.getMaxRows()).toBe(7);
    expect(getById(app.transactions, 2, "description")).toBe("Weekly shop");
    expect(getById(app.transactions, 3, "description")).toBe("Existing 2");
  });
});

describe("manual transaction menu", () => {
  it("adds the transaction dialog to the Common Cents menu", async () => {
    vi.resetModules();
    const menu = { addItem: vi.fn(() => menu), addToUi: vi.fn() };
    const createMenu = vi.fn(() => menu);
    const onOpenSource = readFileSync(
      new URL("./SpreadsheetBootstrap.ts", import.meta.url),
      "utf8",
    );
    const globals = createContext({ SpreadsheetApp: { getUi: () => ({ createMenu }) } });
    runInContext(transformSync(onOpenSource, { loader: "ts", target: "es2020" }).code, globals);
    (globals as { onOpen: () => void }).onOpen();

    expect(menu.addItem).toHaveBeenCalledWith("Add Transaction…", "showManualTransactionDialog");
    expect(menu.addItem).toHaveBeenCalledWith(
      "Match Transactions…",
      "showTransactionMatchingDialog",
    );
  });
});
