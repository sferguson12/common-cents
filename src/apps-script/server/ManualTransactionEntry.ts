type ManualTransactionType = "Withdrawal" | "Deposit" | "Transfer";

type ManualTransactionInput = {
  type: ManualTransactionType;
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

type ManualTransactionEntryOptions = {
  today: string;
  accounts: Array<{ id: string; label: string }>;
  categories: string[];
};

type ManualTransactionResult = {
  status: "created" | "failed";
  message: string;
  inserted: number;
};

type ManualTransactionAccount = {
  id: string;
  name: string;
  accountNumber: string;
  institution: string;
};
type ManualTransactionRow = {
  date: Date;
  description: string;
  note: string;
  category: string;
  amount: number;
  tags: string;
  account: string;
  accountNumber: string;
  accountId: string;
  transactionId: string;
  source: string;
  sourceTransactionId: string;
  institution: string;
  month: Date;
  week: Date;
  checkNumber: string;
  fullDescription: string;
  statementDate: string;
  transferId: string;
  dateAdded: Date;
  metadata: string;
};

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showManualTransactionDialog(): void {
  showDialogOrInitializationRequired_(
    "ManualTransactionDialog",
    "Add Manual Transaction",
    700,
    650,
  );
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getManualTransactionEntryOptions(): ManualTransactionEntryOptions {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const tabs = resolveTabLayout_(spreadsheet, [
    { id: "accounts", columns: ["accountId", "name", "institution", "visibility"] },
    { id: "categories", columns: ["category", "visibility"] },
  ]);
  const accountsTab = tabs.accounts;
  const categoriesTab = tabs.categories;
  const accountRows = readTabColumns_(accountsTab, [
    "accountId",
    "name",
    "institution",
    "visibility",
  ]);
  const accounts = accountRows
    .filter(
      (row) =>
        row.visibility === "Show" &&
        typeof row.accountId === "string" &&
        row.accountId.trim() !== "" &&
        row.name !== null &&
        String(row.name).trim() !== "",
    )
    .map((row) => ({
      id: String(row.accountId),
      name: String(row.name),
      institution: typeof row.institution === "string" ? row.institution : "",
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
  const labels = accounts.map((account) =>
    account.institution ? `${account.name} — ${account.institution}` : account.name,
  );
  const labelCounts = labels.reduce<Record<string, number>>((counts, label) => {
    counts[label] = (counts[label] ?? 0) + 1;
    return counts;
  }, {});
  const accountOptions = accounts.map((account, index) => {
    const label = labels[index];
    return { id: account.id, label: labelCounts[label] > 1 ? `${label} (${account.id})` : label };
  });
  const categories = readTabColumns_(categoriesTab, ["category", "visibility"])
    .filter(
      (row) =>
        row.visibility === "Show" && row.category !== null && String(row.category).trim() !== "",
    )
    .map((row) => String(row.category))
    .sort((left, right) => left.localeCompare(right));
  const timezone = spreadsheet.getSpreadsheetTimeZone();

  return {
    today: Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd"),
    accounts: accountOptions,
    categories,
  };
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function createManualTransaction(data: ManualTransactionInput): ManualTransactionResult {
  try {
    const input = validateManualTransactionInput_(data);
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const tabs = resolveTabLayout_(spreadsheet, [
      { id: "accounts", columns: ["accountId", "name", "accountNumber", "institution"] },
      {
        id: "transactions",
        columns: [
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
        ],
      },
    ]);
    const account = findManualTransactionAccount_(tabs.accounts, input.accountId);
    const destinationAccount =
      input.type === "Transfer"
        ? findManualTransactionAccount_(tabs.accounts, input.destinationAccountId)
        : null;
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const transactionDate = Utilities.parseDate(input.date, timezone, "yyyy-MM-dd");
    const dateAdded = Utilities.parseDate(
      Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd"),
      timezone,
      "yyyy-MM-dd",
    );
    const rows = createManualTransactionRows_(
      input,
      account,
      destinationAccount,
      transactionDate,
      dateAdded,
    );
    const insertionRow = findManualTransactionInsertionRow_(tabs.transactions, transactionDate);
    insertTransactionRows_(tabs.transactions, insertionRow, rows.length);
    writeManualTransactionRows_(tabs.transactions, insertionRow, rows);
    return {
      status: "created",
      message: rows.length === 2 ? "Transfer added." : "Transaction added.",
      inserted: rows.length,
    };
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Transaction could not be added.",
      inserted: 0,
    };
  }
}

function validateManualTransactionInput_(data: ManualTransactionInput): ManualTransactionInput {
  if (!data || !["Withdrawal", "Deposit", "Transfer"].includes(data.type)) {
    throw new Error("Select a transaction type.");
  }
  if (typeof data.flaggedForMatching !== "boolean") {
    throw new Error("Choose whether to flag this transaction for matching.");
  }
  const description = requiredText_(data.description, "Description is required.");
  const accountId = requiredText_(data.accountId, "Select an account.");
  const category = requiredText_(data.category, "Select a category.");
  let destinationCategory = "";
  if (data.type === "Transfer") {
    const destinationAccountId = requiredText_(
      data.destinationAccountId,
      "Select a destination account.",
    );
    destinationCategory = requiredText_(data.destinationCategory, "Select a destination category.");
    if (accountId === destinationAccountId) {
      throw new Error("From and To accounts must differ.");
    }
  }
  return {
    type: data.type,
    date: data.date,
    amount: data.amount,
    accountId,
    category,
    destinationAccountId: data.destinationAccountId,
    destinationCategory,
    description,
    note: data.note,
    tags: data.tags,
    checkNumber: data.checkNumber,
    flaggedForMatching: data.flaggedForMatching,
  };
}

function parseManualTransactionAmount_(value: string): number {
  const amount = parseFloat(value);
  if (!isFiniteNumber_(amount) || amount <= 0) {
    throw new Error("Enter a positive amount.");
  }
  return amount;
}

function createManualTransactionRows_(
  input: ManualTransactionInput,
  account: ManualTransactionAccount,
  destinationAccount: ManualTransactionAccount | null,
  transactionDate: Date,
  dateAdded: Date,
): ManualTransactionRow[] {
  const amount = parseManualTransactionAmount_(input.amount);
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const [year, monthNumber, day] = Utilities.formatDate(transactionDate, timezone, "yyyy-MM-dd")
    .split("-")
    .map(Number);
  const calendarDate = new Date(Date.UTC(year, monthNumber - 1, day));
  const month = Utilities.parseDate(
    `${year}-${String(monthNumber).padStart(2, "0")}-01`,
    timezone,
    "yyyy-MM-dd",
  );
  calendarDate.setUTCDate(day - calendarDate.getUTCDay());
  const week = Utilities.parseDate(
    `${calendarDate.getUTCFullYear()}-${String(calendarDate.getUTCMonth() + 1).padStart(2, "0")}-${String(calendarDate.getUTCDate()).padStart(2, "0")}`,
    timezone,
    "yyyy-MM-dd",
  );
  const shared = {
    date: transactionDate,
    description: input.description,
    note: input.note,
    tags: input.tags,
    dateAdded,
    fullDescription: input.description,
    statementDate: "",
    metadata: input.flaggedForMatching ? JSON.stringify({ flaggedForMatching: true }) : "",
    source: "Manual",
    sourceTransactionId: "",
  };
  if (input.type === "Transfer") {
    if (!destinationAccount) throw new Error("Select a destination account.");
    const incomingTransactionId = Utilities.getUuid();
    const outgoingTransactionId = Utilities.getUuid();
    const transferId = Utilities.getUuid();
    return [
      {
        ...shared,
        category: input.destinationCategory,
        amount,
        account: destinationAccount.name,
        accountNumber: destinationAccount.accountNumber,
        accountId: destinationAccount.id,
        institution: destinationAccount.institution,
        transactionId: incomingTransactionId,
        transferId,
        month,
        week,
        checkNumber: "",
      },
      {
        ...shared,
        category: input.category,
        amount: -amount,
        account: account.name,
        accountNumber: account.accountNumber,
        accountId: account.id,
        institution: account.institution,
        transactionId: outgoingTransactionId,
        transferId,
        month,
        week,
        checkNumber: input.checkNumber,
      },
    ];
  }
  return [
    {
      ...shared,
      category: input.category,
      amount: input.type === "Withdrawal" ? -amount : amount,
      account: account.name,
      accountNumber: account.accountNumber,
      accountId: account.id,
      institution: account.institution,
      transactionId: Utilities.getUuid(),
      transferId: "",
      month,
      week,
      checkNumber: input.checkNumber,
    },
  ];
}

function findManualTransactionInsertionRow_(
  tab: ResolvedTabLayoutTab,
  transactionDate: Date,
): number {
  const lastUsedRow = Math.max(1, tab.sheet.getLastRow());
  const dateColumn = tab.columns.date;
  let insertionRow: number | null = null;
  const chunkSize = 25;
  for (let firstRow = 2; firstRow <= lastUsedRow && insertionRow === null; firstRow += chunkSize) {
    const dateChunkSize = Math.min(chunkSize, lastUsedRow - firstRow + 1);
    const dateRows = tab.sheet.getRange(firstRow, dateColumn, dateChunkSize, 1).getValues();
    for (let index = 0; index < dateRows.length; index += 1) {
      const existingDate = manualTransactionCellDate_(dateRows[index][0]);
      if (existingDate === null) continue;
      const row = firstRow + index;
      if (existingDate.getTime() <= transactionDate.getTime()) {
        insertionRow = row;
        break;
      }
    }
  }
  const targetRow = insertionRow ?? Math.max(2, lastUsedRow + 1);
  return targetRow;
}

function manualTransactionCellDate_(value: string | number | Date): Date | null {
  if (value instanceof Date) {
    return value;
  }
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  if (isNonEmptyString_(value)) {
    try {
      return Utilities.parseDate(value, timezone, "yyyy-MM-dd");
    } catch {
      return null;
    }
  }
  return null;
}

function writeManualTransactionRows_(
  tab: ResolvedTabLayoutTab,
  firstRow: number,
  rows: ManualTransactionRow[],
): void {
  const rowValues = rows.map((row) => {
    const values: Record<string, string | number | Date> = {};
    for (const [id, value] of Object.entries(row)) {
      const column = tab.columns[id];
      if (column === undefined) continue;
      values[String(column)] = typeof value === "string" ? literalValue_(value) : value;
    }
    return values;
  });
  const mappedColumns = [...new Set(rowValues.flatMap((row) => Object.keys(row).map(Number)))].sort(
    (left, right) => left - right,
  );
  const groups: number[][] = [];
  for (const column of mappedColumns) {
    const previous = groups[groups.length - 1];
    if (previous && previous[previous.length - 1] + 1 === column) previous.push(column);
    else groups.push([column]);
  }
  for (const group of groups) {
    const matrix = rowValues.map((row) => group.map((column) => row[String(column)] ?? ""));
    tab.sheet.getRange(firstRow, group[0], rows.length, group.length).setValues(matrix);
  }
}

function findManualTransactionAccount_(
  tab: ResolvedTabLayoutTab,
  accountId: string,
): ManualTransactionAccount {
  const rowCount = Math.max(0, tab.sheet.getLastRow() - 1);
  const ids =
    rowCount === 0 ? [] : tab.sheet.getRange(2, tab.columns.accountId, rowCount, 1).getValues();
  const index = ids.findIndex(([value]) => value === accountId);
  if (index < 0) throw new Error("Select an available account.");
  const row = index + 2;
  return {
    id: accountId,
    name: String(tab.sheet.getRange(row, tab.columns.name).getValues()[0][0] ?? ""),
    accountNumber: String(
      tab.sheet.getRange(row, tab.columns.accountNumber).getValues()[0][0] ?? "",
    ),
    institution: String(tab.sheet.getRange(row, tab.columns.institution).getValues()[0][0] ?? ""),
  };
}
