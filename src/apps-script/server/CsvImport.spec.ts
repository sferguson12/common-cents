import { describe, expect, it } from "vitest";
import { createAppsScriptContext } from "./shared/testing/testHarness";
import { transactionColumnCount } from "./shared/testing/transactionSchema";

type Row = Record<string, string | number | Date>;

function makeImportEnvironment(
  existing: Row[] = [],
  profileOverrides: Record<string, unknown> = {},
  options: { failOnWrite?: number; source?: string } = {},
) {
  const accounts = [
    {
      accountId: "account-1",
      name: "Checking",
      institution: "Bank",
      accountNumber: "0012",
      visibility: "Show",
      class: "Asset",
      source: options.source ?? "CSV",
    },
  ];
  const profiles = [
    {
      accountId: "account-1",
      hasHeader: true,
      dateFormat: "yyyy-MM-dd",
      amountSign: "Keep",
      dateColumn: 1,
      descriptionColumn: 2,
      amountColumn: 3,
      sourceIdColumn: 4,
      ...profileOverrides,
    },
  ];
  const transactionColumns = [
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
  const profileValues = [
    profiles[0].accountId,
    profiles[0].hasHeader,
    profiles[0].dateFormat,
    profiles[0].amountSign,
    profiles[0].dateColumn,
    profiles[0].descriptionColumn,
    profiles[0].amountColumn,
    profiles[0].sourceIdColumn,
  ];
  const transactionValues = Array.from({ length: 1001 }, () =>
    Array<unknown>(transactionColumnCount).fill(""),
  );
  const transactionFormulas = Array.from({ length: 1001 }, () =>
    Array<string>(transactionColumnCount).fill(""),
  );
  const transactionNotes = Array.from({ length: 1001 }, () =>
    Array<string>(transactionColumnCount).fill(""),
  );
  const transactionIndex = Object.fromEntries(transactionColumns.map((id, index) => [id, index]));
  const dateRangeReads: Array<{ rows: number; writes: number }> = [];
  const insertRowsCalls: Array<{ row: number; count: number }> = [];
  const writeCalls: number[] = [];
  let transactionWriteCount = 0;
  existing.forEach((record, index) =>
    Object.entries(record).forEach(([id, value]) => {
      const column = transactionIndex[id];
      if (column !== undefined) transactionValues[index + 1][column] = value;
    }),
  );
  const transactions = {
    values: transactionValues,
    getLastRow: () => {
      for (let index = transactionValues.length - 1; index >= 0; index -= 1)
        if (
          transactionValues[index].some((value) => value !== "") ||
          transactionFormulas[index].some(Boolean)
        )
          return index + 1;
      return 0;
    },
    getMaxRows: () => transactionValues.length,
    getMaxColumns: () => transactionColumnCount,
    getLastColumn: () => transactionColumnCount,
    insertRowsBefore: (row: number, count: number) => {
      insertRowsCalls.push({ row, count });
      transactionValues.splice(
        row - 1,
        0,
        ...Array.from({ length: count }, () => Array<unknown>(transactionColumnCount).fill("")),
      );
      transactionFormulas.splice(
        row - 1,
        0,
        ...Array.from({ length: count }, () => Array<string>(transactionColumnCount).fill("")),
      );
      transactionNotes.splice(
        row - 1,
        0,
        ...Array.from({ length: count }, () => Array<string>(transactionColumnCount).fill("")),
      );
    },
    insertRowsAfter: (row: number, count: number) => {
      transactionValues.splice(
        row,
        0,
        ...Array.from({ length: count }, () => Array<unknown>(transactionColumnCount).fill("")),
      );
      transactionFormulas.splice(
        row,
        0,
        ...Array.from({ length: count }, () => Array<string>(transactionColumnCount).fill("")),
      );
      transactionNotes.splice(
        row,
        0,
        ...Array.from({ length: count }, () => Array<string>(transactionColumnCount).fill("")),
      );
    },
    getRange: (row: number, column: number, rows = 1, columns = 1) => ({
      getRow: () => row,
      getNumRows: () => rows,
      getValues: () => {
        if (column === 1) dateRangeReads.push({ rows, writes: transactionWriteCount });
        return Array.from({ length: rows }, (_, rowIndex) =>
          transactionValues[row - 1 + rowIndex].slice(column - 1, column - 1 + columns),
        );
      },
      getFormulas: () =>
        Array.from({ length: rows }, (_, rowIndex) =>
          transactionFormulas[row - 1 + rowIndex].slice(column - 1, column - 1 + columns),
        ),
      getDataValidations: () => Array.from({ length: rows }, () => Array(columns).fill(null)),
      setDataValidations: () => undefined,
      copyFormatToRange: () => undefined,
      getNotes: () =>
        Array.from({ length: rows }, (_, rowIndex) =>
          transactionNotes[row - 1 + rowIndex].slice(column - 1, column - 1 + columns),
        ),
      setValues: (values: unknown[][]) => {
        transactionWriteCount += 1;
        writeCalls.push(transactionWriteCount);
        if (options.failOnWrite === transactionWriteCount) throw new Error("Write failed.");
        values.forEach((line, rowIndex) =>
          line.forEach((value, columnIndex) => {
            transactionValues[row - 1 + rowIndex][column - 1 + columnIndex] = value;
          }),
        );
      },
    }),
  };
  const profileSheet = {
    getLastRow: () => 2,
    getLastColumn: () => 8,
    getRange: (row: number, column: number, rows = 1, columns = 1) => ({
      getValues: () =>
        Array.from({ length: rows }, () => profileValues.slice(column - 1, column - 1 + columns)),
    }),
  };
  const accountsSheet = {
    getLastRow: () => 2,
    getLastColumn: () => 6,
    getRange: () => ({ getValues: () => [] }),
  };
  const tabs = {
    accounts: { rows: accounts, sheet: accountsSheet },
    "csv-imports": {
      rows: profiles,
      sheet: profileSheet,
      columns: Object.fromEntries(
        [
          "accountId",
          "hasHeader",
          "dateFormat",
          "amountSign",
          "dateColumn",
          "descriptionColumn",
          "amountColumn",
          "sourceIdColumn",
        ].map((id, index) => [id, index + 1]),
      ),
    },
    transactions: {
      sheet: transactions,
      columns: Object.fromEntries(transactionColumns.map((id, index) => [id, index + 1])),
    },
  };
  const context = createAppsScriptContext(
    {
      Date,
      SpreadsheetApp: {
        getActiveSpreadsheet: () => ({
          getSpreadsheetTimeZone: () => "Etc/UTC",
          getSheetByName: () => transactions,
        }),
      },
      Utilities: {
        getUuid: () => "new-transaction",
        formatDate: (date: Date) => date.toISOString().slice(0, 10),
        parseDate: (value: string) => new Date(`${value}T00:00:00Z`),
      },
      resolveTabLayout_: (_spreadsheet: unknown, requests: Array<{ id: string }>) =>
        Object.fromEntries(requests.map(({ id }) => [id, tabs[id as keyof typeof tabs]])),
      readTabColumns_: (tab: { rows: Row[] }) => tab.rows,
      literalValue_: (value: string) => (value.startsWith("=") ? `'${value}` : value),
      HtmlService: {
        createHtmlOutputFromFile: () => ({
          setWidth() {
            return this;
          },
          setHeight() {
            return this;
          },
        }),
      },
      console,
    },
    ["shared/TextValidation.ts", "shared/TransactionRows.ts", "CsvImport.ts"],
  );
  return Object.assign(
    context as unknown as {
      previewCsvImport: (
        text: string,
        accountId: string,
      ) => {
        rows: Array<{ status: string; line: number; description: string; amount: number | "" }>;
        message: string;
      };
      getCsvImportOptions: () => {
        accounts: Array<{ id: string; label: string }>;
        message: string;
      };
      importCsvTransactions: (
        text: string,
        accountId: string,
      ) => { status: string; inserted: number; skipped: number; message: string };
      transactions: typeof transactions;
      transactionNotes: string[][];
      dateRangeReads: Array<{ rows: number; writes: number }>;
      insertRowsCalls: Array<{ row: number; count: number }>;
      writeCalls: number[];
    },
    { transactions, transactionNotes, dateRangeReads, insertRowsCalls, writeCalls },
  );
}

describe("CSV import", () => {
  it("rejects preview of a visible profiled account whose source is not CSV", () => {
    const environment = makeImportEnvironment([], {}, { source: "Manual" });
    const preview = environment.previewCsvImport(
      "Date,Description,Amount,ID\n2026-12-14,Coffee,12.50,txn-1",
      "account-1",
    );
    expect(preview).toMatchObject({ rows: [], message: "Select an available CSV account." });
  });

  it("hides non-CSV accounts and rejects direct import before transaction writes", () => {
    const environment = makeImportEnvironment([], {}, { source: "Manual" });
    const options = environment.getCsvImportOptions();
    const result = environment.importCsvTransactions(
      "Date,Description,Amount,ID\n2026-12-14,Coffee,12.50,txn-1",
      "account-1",
    );
    expect(options.accounts).toEqual([]);
    expect(result).toMatchObject({ status: "failed", inserted: 0 });
    expect(environment.writeCalls).toEqual([]);
  });

  it("parses quoted commas and embedded newlines and reports physical source lines", () => {
    const environment = makeImportEnvironment();
    const preview = environment.previewCsvImport(
      'Date,Description,Amount,ID\r\n2026-12-01,"Cafe, Inc.",-12.50,a1\r\n2026-12-02,"two\nlines",3.00,a2',
      "account-1",
    );

    expect(preview.message).toBe("Confirm to import New rows only.");
    expect(preview.rows).toMatchObject([
      { status: "New", line: 2, description: "Cafe, Inc." },
      { status: "New", line: 3, description: "two\nlines" },
    ]);
  });

  it("shows the sign-adjusted amount and marks a matching CSV source ID duplicate", () => {
    const date = (Date.UTC(2026, 11, 1) - Date.UTC(1899, 11, 30)) / 86400000;
    const environment = makeImportEnvironment(
      [
        {
          date,
          accountId: "account-1",
          amount: -12.5,
          fullDescription: "Cafe, Inc.",
          source: "CSV",
          sourceTransactionId: "a1",
        },
      ],
      { amountSign: "Reverse" },
    );
    const preview = environment.previewCsvImport(
      "Date,Description,Amount,ID\n2026-12-01,Cafe,12.50,a1",
      "account-1",
    );

    expect(preview.rows[0]).toMatchObject({ status: "Duplicate", amount: -12.5 });
  });

  it("consumes only the existing occurrences of repeated rows without an ID", () => {
    const date = (Date.UTC(2026, 11, 1) - Date.UTC(1899, 11, 30)) / 86400000;
    const environment = makeImportEnvironment(
      [
        {
          date,
          accountId: "account-1",
          amount: -12.5,
          fullDescription: "Coffee shop",
          source: "CSV",
          sourceTransactionId: "",
        },
      ],
      { sourceIdColumn: "" },
    );
    const preview = environment.previewCsvImport(
      "Date,Description,Amount\n2026-12-01,Coffee shop,-12.50\n2026-12-01,Coffee shop,-12.50",
      "account-1",
    );

    expect(preview.rows.map(({ status }) => status)).toEqual(["Duplicate", "New"]);
  });

  it.each([null, undefined, ""])("treats %s source ID columns as absent", (sourceIdColumn) => {
    const environment = makeImportEnvironment([], { sourceIdColumn });
    const preview = environment.previewCsvImport(
      "Date,Description,Amount\n2026-12-01,Coffee shop,-12.50",
      "account-1",
    );

    expect(preview.rows).toMatchObject([{ status: "New", sourceTransactionId: "" }]);
  });

  it("inserts date groups newest first and keeps CSV order within each group", () => {
    const serial = (year: number, month: number, day: number) =>
      (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86400000;
    const environment = makeImportEnvironment([
      {
        date: serial(2026, 12, 3),
        accountId: "account-1",
        amount: 20,
        description: "Existing same date",
        source: "Manual",
      },
      {
        date: serial(2026, 11, 30),
        accountId: "account-1",
        amount: -5,
        description: "Older",
        source: "Manual",
      },
    ]);
    const result = environment.importCsvTransactions(
      "Date,Description,Amount,ID\n2026-12-02,Middle,3.00,m1\n2026-12-03,First,1.00,n1\n2026-12-03,Second,2.00,n2",
      "account-1",
    );
    const values = (environment.transactions as unknown as { values: unknown[][] }).values;
    const dateIndex = 0;
    const descriptionIndex = 1;
    const imported = values
      .slice(1, 6)
      .map((row) => ({ date: row[dateIndex], description: row[descriptionIndex] }));

    expect(result).toMatchObject({ status: "created", inserted: 3 });
    expect(environment.insertRowsCalls).toEqual([
      { row: 3, count: 1 },
      { row: 2, count: 2 },
    ]);
    expect(imported.map(({ description }) => description)).toEqual([
      "First",
      "Second",
      "Existing same date",
      "Middle",
      "Older",
    ]);
  });

  it("combines date groups that share an insertion row into one batch", () => {
    const existing = Array.from({ length: 24 }, (_, index) => ({
      date: (Date.UTC(2026, 10, 30 - index) - Date.UTC(1899, 11, 30)) / 86400000,
      accountId: "account-1",
      amount: index,
      description: `Existing ${index}`,
      source: "Manual",
    }));
    const environment = makeImportEnvironment(existing);
    const csv = ["Date,Description,Amount,ID"];
    for (let day = 10; day >= 1; day -= 1)
      csv.push(`2026-12-${String(day).padStart(2, "0")},Incoming ${day},1.00,id-${day}`);

    environment.importCsvTransactions(csv.join("\n"), "account-1");

    expect(environment.insertRowsCalls).toEqual([{ row: 2, count: 10 }]);
    expect(environment.writeCalls).toHaveLength(1);
  });

  it("reports completed date groups when a later group write fails", () => {
    const serial = (month: number, day: number) =>
      (Date.UTC(2026, month - 1, day) - Date.UTC(1899, 11, 30)) / 86400000;
    const environment = makeImportEnvironment(
      [
        { date: serial(12, 3), accountId: "account-1", description: "Dec 3", source: "Manual" },
        { date: serial(11, 29), accountId: "account-1", description: "Nov 29", source: "Manual" },
      ],
      {},
      { failOnWrite: 2 },
    );
    const result = environment.importCsvTransactions(
      "Date,Description,Amount,ID\n2026-12-04,Newer,1.00,a\n2026-11-30,Older,2.00,b",
      "account-1",
    );

    expect(result).toMatchObject({
      status: "failed",
      inserted: 1,
      skipped: 0,
    });
  });

  it("marks bad mapped values invalid and blocks malformed quote boundaries", () => {
    const environment = makeImportEnvironment();
    const preview = environment.previewCsvImport(
      "Date,Description,Amount,ID\n2026-02-30,Bad date,1.00,x\n2026-12-01,,1.00,y\n2026-12-01,Too precise,1.001,z\n2026-12-01,Zero,0.00,q",
      "account-1",
    );
    expect(preview.rows.map(({ status }) => status)).toEqual([
      "Invalid",
      "Invalid",
      "Invalid",
      "Invalid",
    ]);

    const malformed = environment.previewCsvImport(
      'Date,Description,Amount,ID\n2026-12-01,"unfinished,1.00,x',
      "account-1",
    );
    expect(malformed.rows).toEqual([]);
    expect(malformed.message).toContain("Malformed CSV quoting");
  });

  it("inserts new rows beyond the configured initial allocation", () => {
    const date = (Date.UTC(2026, 11, 3) - Date.UTC(1899, 11, 30)) / 86400000;
    const existing = Array.from({ length: 1000 }, (_, index) => ({
      date,
      accountId: "account-1",
      amount: index,
      description: `Existing ${index}`,
      source: "Manual",
    }));
    const environment = makeImportEnvironment(existing);
    const result = environment.importCsvTransactions(
      "Date,Description,Amount,ID\n2026-12-02,Incoming,1.00,x",
      "account-1",
    );

    expect(result).toMatchObject({ status: "created", inserted: 1 });
    expect(environment.transactions.values).toHaveLength(1002);
    expect(environment.transactions.values[1001][1]).toBe("Incoming");
  });
});
