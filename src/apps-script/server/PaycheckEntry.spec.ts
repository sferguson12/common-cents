import { describe, expect, it } from "vitest";
import { createAppsScriptContext } from "./shared/testing/testHarness";

type Value = string | number | boolean | Date;
type Sheet = {
  values: Value[][];
  readCount: number;
  getName: () => string;
  getLastRow: () => number;
  getLastColumn: () => number;
  getRange: (
    row: number,
    column: number,
    rows?: number,
    columns?: number,
  ) => {
    getValues: () => Value[][];
    setValues: (values: Value[][]) => void;
    getDataValidations: () => unknown[][];
    setDataValidations: (values: unknown[][]) => void;
    copyFormatToRange: () => void;
  };
  insertRowsBefore: (row: number, count?: number) => void;
  insertRowsAfter: (row: number, count?: number) => void;
};

function makeSheet(name: string, initial: Value[][]): Sheet {
  const values = initial;
  let readCount = 0;
  const sheet: Sheet = {
    values,
    get readCount() {
      return readCount;
    },
    getName: () => name,
    getLastRow: () => values.length,
    getLastColumn: () => Math.max(0, ...values.map((row) => row.length)),
    getRange(row, column, rows = 1, columns = 1) {
      return {
        getValues: () => {
          readCount += 1;
          return Array.from({ length: rows }, (_, r) =>
            Array.from({ length: columns }, (_, c) => values[row - 1 + r]?.[column - 1 + c] ?? ""),
          );
        },
        setValues: (matrix) =>
          matrix.forEach((line, r) =>
            line.forEach((value, c) => {
              values[row - 1 + r][column - 1 + c] = value;
            }),
          ),
        getDataValidations: () => Array.from({ length: rows }, () => Array(columns).fill(null)),
        setDataValidations: () => undefined,
        copyFormatToRange: () => undefined,
      };
    },
    insertRowsBefore(row, count = 1) {
      for (let i = 0; i < count; i += 1)
        values.splice(row - 1, 0, Array(this.getLastColumn()).fill(""));
    },
    insertRowsAfter(row, count = 1) {
      for (let i = 0; i < count; i += 1)
        values.splice(row, 0, Array(this.getLastColumn()).fill(""));
    },
  };
  return sheet;
}

function setup(flush: () => void = () => undefined, failInsert = false) {
  const accounts = makeSheet("Account Registry", [
    ["Account ID", "Name", "Institution", "Account #", "Type", "Visibility"],
    ["pay-1", "Paycheck", "Employer", "001", "Paycheck", "Show"],
    ["hidden", "Hidden", "Employer", "", "Paycheck", "Hide"],
    ["bank", "Checking", "Bank", "", "Checking", "Show"],
  ]);
  const paycheckSetup = makeSheet("Paycheck Setup", [
    ["Account ID", "Line Item", "Type", "Value", "Required", "Visibility", "Category", "Tags"],
    ["pay-1", "Pay Date", "", "Date", true, "Show", "", ""],
    ["pay-1", "Gross Pay", "Income", "Currency", true, "Show", "Income", ""],
    ["pay-1", "Net Pay", "Deduction", "Currency", false, "Show", "Net", ""],
    ["pay-1", "Tax", "Deduction", "Currency", false, "Show", "Tax", ""],
    ["pay-1", "Pay Period", "", "Number", false, "Show", "", ""],
    ["pay-1", "Period Start", "", "Date", false, "Show", "", ""],
    ["pay-1", "Private", "Invalid Type", "Unsupported", true, "Hide", "", ""],
  ]);
  const transactionIds = [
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
  ];
  const transactions = makeSheet("Transactions", [transactionIds]);
  if (failInsert)
    transactions.insertRowsAfter = () => {
      throw new Error("insert failed");
    };
  const layoutRows: Value[][] = [
    ["Tab", "Tab Name", "Column", "Header", "Column Index", "Column Letter", "Reference"],
  ];
  for (const [tabId, tabName, ids] of [
    [
      "accounts",
      "Account Registry",
      ["accountId", "name", "institution", "accountNumber", "type", "visibility"],
    ],
    [
      "paycheck-setup",
      "Paycheck Setup",
      ["accountId", "lineItem", "type", "value", "required", "visibility", "category", "tags"],
    ],
    ["transactions", "Transactions", transactionIds],
  ] as [string, string, string[]][])
    ids.forEach((id, index) => layoutRows.push([tabId, tabName, id, id, index + 1, "A", ""]));
  const layout = makeSheet("Tab Layout", layoutRows);
  const sheets: Record<string, Sheet> = {
    "Account Registry": accounts,
    "Paycheck Setup": paycheckSetup,
    Transactions: transactions,
    "Tab Layout": layout,
  };
  let uuid = 0;
  const context = createAppsScriptContext(
    {
      Date,
      Utilities: {
        getUuid: () => `transaction-${++uuid}`,
        formatDate: (date: Date) => date.toISOString().slice(0, 10),
        parseDate: (value: string) => new Date(`${value}T00:00:00.000Z`),
      },
      SpreadsheetApp: {
        getActiveSpreadsheet: () => ({
          getSheetByName: (name: string) => sheets[name] ?? null,
          getSpreadsheetTimeZone: () => "UTC",
        }),
        flush,
      },
    },
    [
      "shared/TextValidation.ts",
      "shared/SpreadsheetValues.ts",
      "shared/TabLayout.ts",
      "shared/ManualTransactionRows.ts",
      "shared/TransactionRows.ts",
      "PaycheckEntry.ts",
    ],
  );
  return { context, transactions, paycheckSetup, accounts };
}

describe("PaycheckEntry", () => {
  it("lists shown Paycheck accounts and returns shown setup fields in sheet order", () => {
    const { context } = setup();
    expect((context.getPaycheckEntryOptions as () => unknown)()).toEqual({
      accounts: [{ id: "pay-1", label: "Paycheck — Employer" }],
    });
    expect((context.getPaycheckSetup as (id: string) => unknown)("pay-1")).toEqual([
      { setupRow: 2, lineItem: "Pay Date", type: "", valueType: "Date", required: true },
      { setupRow: 3, lineItem: "Gross Pay", type: "Income", valueType: "Currency", required: true },
      {
        setupRow: 4,
        lineItem: "Net Pay",
        type: "Deduction",
        valueType: "Currency",
        required: false,
      },
      { setupRow: 5, lineItem: "Tax", type: "Deduction", valueType: "Currency", required: false },
      { setupRow: 6, lineItem: "Pay Period", type: "", valueType: "Number", required: false },
      { setupRow: 7, lineItem: "Period Start", type: "", valueType: "Date", required: false },
    ]);
  });

  it("writes a zero-sum group in setup order and puts date metadata on Gross Pay", () => {
    const { context, transactions } = setup();
    const result = (context.createPaycheck as (input: unknown) => unknown)({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "$1,000.00" },
        { setupRow: 5, value: "100" },
        { setupRow: 6, value: "24" },
        { setupRow: 7, value: "2026-11-16" },
      ],
    });
    expect(result).toEqual({ status: "created", message: "Paycheck added.", inserted: 3 });
    const column = (id: string) => transactions.values[0].indexOf(id);
    expect(transactions.values.slice(1, 4).map((row) => row[column("amount")])).toEqual([
      1000, -900, -100,
    ]);
    expect(transactions.values[1][column("metadata")]).toBe(
      JSON.stringify({
        paycheck: {
          fields: [
            { lineItem: "Pay Period", valueType: "Number", value: 24 },
            { lineItem: "Period Start", valueType: "Date", value: "2026-11-16" },
          ],
        },
      }),
    );
    expect(transactions.values[1][column("accountNumber")]).toBe("001");
    expect(transactions.values[1][column("transferId")]).toBe("");
  });

  it("does not add a transaction row for a blank optional deduction", () => {
    const { context, transactions } = setup();
    const result = (context.createPaycheck as (input: unknown) => unknown)({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "$1,000.00" },
      ],
    });

    expect(result).toEqual({ status: "created", message: "Paycheck added.", inserted: 2 });
    const column = (id: string) => transactions.values[0].indexOf(id);
    expect(transactions.values.slice(1).map((row) => row[column("description")])).toEqual([
      "Employer - Gross Pay",
      "Employer - Net Pay",
    ]);
    expect(transactions.values.slice(1).map((row) => row[column("amount")])).toEqual([1000, -1000]);
  });

  it("reads Paycheck Setup once for transaction fields and their categories and tags", () => {
    const { context, paycheckSetup } = setup();
    const result = (context.createPaycheck as (input: unknown) => unknown)({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "1000" },
        { setupRow: 5, value: "100" },
      ],
    });

    expect(result).toMatchObject({ status: "created" });
    expect(paycheckSetup.readCount).toBe(1);
  });

  it("parses submitted fields and computes the take-home cents independently", () => {
    const { context } = setup();
    const fields = [
      { setupRow: 2, lineItem: "Pay Date", type: "", valueType: "Date", required: true },
      {
        setupRow: 3,
        lineItem: "Gross Pay",
        type: "Income",
        valueType: "Currency",
        required: true,
      },
      {
        setupRow: 4,
        lineItem: "Net Pay",
        type: "Deduction",
        valueType: "Currency",
        required: false,
      },
      {
        setupRow: 5,
        lineItem: "Tax",
        type: "Deduction",
        valueType: "Currency",
        required: false,
      },
    ];
    const roles = { payDate: fields[0], grossPay: fields[1], netPay: fields[2] };
    const parse = context.parsePaycheckValues_ as (
      entries: Array<{ setupRow: number; value: string }>,
      shown: typeof fields,
      roles: {
        payDate: (typeof fields)[number];
        grossPay: (typeof fields)[number];
        netPay: (typeof fields)[number];
      },
    ) => { values: Map<number, string | number>; netCents: number };

    const parsed = parse(
      [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "$100.00" },
        { setupRow: 5, value: "10.25" },
      ],
      fields,
      roles,
    );

    expect(parsed.netCents).toBe(8975);
    expect(parsed.values.get(3)).toBe(100);
    expect(parsed.values.get(5)).toBe(-10.25);
  });

  it("matches the dialog's exact-cent, zero, safe-limit, and rejected currency cases", () => {
    const { context } = setup();
    const parseCurrency = context.parsePaycheckCurrency_ as (
      input: string,
      row: { type: "Income" | "Deduction"; lineItem: string },
    ) => number;
    const parseValues = context.parsePaycheckValues_ as (
      entries: Array<{ setupRow: number; value: string }>,
      shown: Array<{
        setupRow: number;
        lineItem: string;
        type: "" | "Income" | "Deduction";
        valueType: "Date" | "Currency";
        required: boolean;
      }>,
      roles: {
        payDate: (typeof shown)[number];
        grossPay: (typeof shown)[number];
        netPay: (typeof shown)[number];
      },
    ) => { netCents: number };
    expect(parseCurrency(".30", { type: "Income", lineItem: "Gross Pay" })).toBe(30);
    expect(parseCurrency("-0.10", { type: "Deduction", lineItem: "Tax" })).toBe(10);
    expect(() => parseCurrency("1,00.999", { type: "Income", lineItem: "Gross Pay" })).toThrow();
    const shown = [
      {
        setupRow: 2,
        lineItem: "Pay Date",
        type: "" as const,
        valueType: "Date" as const,
        required: true,
      },
      {
        setupRow: 3,
        lineItem: "Gross Pay",
        type: "Income" as const,
        valueType: "Currency" as const,
        required: true,
      },
      {
        setupRow: 4,
        lineItem: "Net Pay",
        type: "Deduction" as const,
        valueType: "Currency" as const,
        required: false,
      },
      {
        setupRow: 5,
        lineItem: "Tax",
        type: "Deduction" as const,
        valueType: "Currency" as const,
        required: false,
      },
    ];
    const roles = { payDate: shown[0], grossPay: shown[1], netPay: shown[2] };
    const parseTotal = (gross: string, tax: string) =>
      parseValues(
        [
          { setupRow: 2, value: "2026-12-22" },
          { setupRow: 3, value: gross },
          { setupRow: 5, value: tax },
        ],
        shown,
        roles,
      ).netCents;
    expect(parseTotal(".30", ".10")).toBe(20);
    expect(parseTotal("0.10", "0.10")).toBe(0);
    expect(parseTotal("90071992547409.91", "0")).toBe(Number.MAX_SAFE_INTEGER);
    expect(() => parseTotal("0.30", "0.31")).toThrow("Deductions exceed income");
  });

  it("includes the paycheck setup line item in currency parser errors", () => {
    const { context } = setup();
    const parse = context.parsePaycheckCurrency_ as (
      input: string,
      row: { type: "Income" | "Deduction"; lineItem: string },
    ) => number;

    expect(() => parse("1,00.999", { type: "Income", lineItem: "Gross Pay" })).toThrow(
      "Gross Pay: Enter a valid currency amount with no more than two decimal places.",
    );
  });

  it("rejects a negative remainder before inserting rows", () => {
    const { context, transactions } = setup();
    const result = (
      context.createPaycheck as (input: unknown) => { status: string; message: string }
    )({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "100" },
        { setupRow: 5, value: "200" },
      ],
    });
    expect(result).toEqual({
      status: "failed",
      message: "Deductions exceed income. Check the paycheck amounts.",
    });
    expect(transactions.values).toHaveLength(1);
  });

  it("accepts exact zero take-home and writes distinct row identifiers", () => {
    const { context, transactions } = setup();
    const result = (context.createPaycheck as (input: unknown) => { status: string })({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "100.00" },
        { setupRow: 5, value: "100" },
      ],
    });
    expect(result.status).toBe("created");
    const column = (id: string) => transactions.values[0].indexOf(id);
    expect(transactions.values.slice(1, 4).map((row) => row[column("amount")])).toEqual([
      100, 0, -100,
    ]);
    expect(
      new Set(transactions.values.slice(1, 4).map((row) => row[column("transactionId")])).size,
    ).toBe(3);
  });

  it("rejects malformed currency before inserting a transaction group", () => {
    const { context, transactions } = setup();
    const result = (
      context.createPaycheck as (input: unknown) => { status: string; message: string }
    )({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "1,00.999" },
      ],
    });
    expect(result.status).toBe("failed");
    expect(result.message).toContain(
      "Gross Pay: Enter a valid currency amount with no more than two decimal places.",
    );
    expect(transactions.values).toHaveLength(1);
  });

  it.each(["(125", "125)", "(-125)"])(
    "rejects malformed parenthesized deduction %s before inserting rows",
    (amount) => {
      const { context, transactions } = setup();
      const result = (
        context.createPaycheck as (input: unknown) => { status: string; message: string }
      )({
        accountId: "pay-1",
        values: [
          { setupRow: 2, value: "2026-11-29" },
          { setupRow: 3, value: "1000" },
          { setupRow: 5, value: amount },
        ],
      });
      expect(result.status).toBe("failed");
      expect(transactions.values).toHaveLength(1);
    },
  );

  it("rejects hexadecimal Number input before writing", () => {
    const { context, transactions } = setup();
    const result = (
      context.createPaycheck as (input: unknown) => { status: string; message: string }
    )({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "100" },
        { setupRow: 6, value: "0x10" },
      ],
    });
    expect(result.status).toBe("failed");
    expect(result.message).toContain("Pay Period must be a decimal number");
    expect(transactions.values).toHaveLength(1);
  });

  it("rejects unusable reserved definitions when setup fields are loaded", () => {
    const { context, paycheckSetup } = setup();
    paycheckSetup.values[3][1] = "Retired Net Pay";
    expect(() => (context.getPaycheckSetup as (id: string) => unknown)("pay-1")).toThrow(
      "Paycheck Setup must contain one shown Net Pay field",
    );
  });

  it("rejects an account with a blank name for setup reads and submissions", () => {
    const { context, accounts, transactions } = setup();
    accounts.values[1][1] = "";
    expect(() => (context.getPaycheckSetup as (id: string) => unknown)("pay-1")).toThrow(
      "Select an available paycheck account.",
    );
    const result = (context.createPaycheck as (input: unknown) => { status: string })({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "100" },
      ],
    });
    expect(result.status).toBe("failed");
    expect(transactions.values).toHaveLength(1);
  });

  it("returns failed with review guidance when flush fails after insertion", () => {
    const { context, transactions } = setup(() => {
      throw new Error("flush failed");
    });
    const result = (
      context.createPaycheck as (input: unknown) => { status: string; message: string }
    )({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "100" },
      ],
    });
    expect(result.status).toBe("failed");
    expect(result.message).toContain("may be incomplete on Transactions, rows 2:3");
    expect(transactions.values).toHaveLength(3);
  });

  it("returns failed with review guidance when row insertion throws", () => {
    const { context, transactions } = setup(() => undefined, true);
    const result = (
      context.createPaycheck as (input: unknown) => { status: string; message: string }
    )({
      accountId: "pay-1",
      values: [
        { setupRow: 2, value: "2026-11-29" },
        { setupRow: 3, value: "100" },
      ],
    });
    expect(result.status).toBe("failed");
    expect(result.message).toContain("may be incomplete on Transactions, rows 2:3");
    expect(transactions.values).toHaveLength(1);
  });
});
