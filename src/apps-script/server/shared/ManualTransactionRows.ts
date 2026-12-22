type TransactionRow = {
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

type TransactionRowInput = {
  date: Date;
  dateAdded: Date;
  description: string;
  note: string;
  category: string;
  amount: number;
  tags: string;
  account: { id: string; name: string; accountNumber: string; institution: string };
  checkNumber: string;
  metadata: string;
  transferId: string;
  sourceTransactionId: string;
  transactionId: string;
};

// oxlint-disable-next-line no-unused-vars -- Used by manual and paycheck transaction entry.
function createTransactionRow_(input: TransactionRowInput): TransactionRow {
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const dateParts = Utilities.formatDate(input.date, timezone, "yyyy-MM-dd").split("-").map(Number);
  const [year, month, day] = dateParts;
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  const monthDate = Utilities.parseDate(
    `${year}-${String(month).padStart(2, "0")}-01`,
    timezone,
    "yyyy-MM-dd",
  );
  calendarDate.setUTCDate(day - calendarDate.getUTCDay());
  const weekDate = Utilities.parseDate(
    `${calendarDate.getUTCFullYear()}-${String(calendarDate.getUTCMonth() + 1).padStart(2, "0")}-${String(calendarDate.getUTCDate()).padStart(2, "0")}`,
    timezone,
    "yyyy-MM-dd",
  );
  return {
    date: input.date,
    description: input.description,
    note: input.note,
    category: input.category,
    amount: input.amount,
    tags: input.tags,
    account: input.account.name,
    accountNumber: input.account.accountNumber,
    accountId: input.account.id,
    transactionId: input.transactionId,
    source: "Manual",
    sourceTransactionId: input.sourceTransactionId,
    institution: input.account.institution,
    month: monthDate,
    week: weekDate,
    checkNumber: input.checkNumber,
    fullDescription: input.description,
    statementDate: "",
    transferId: input.transferId,
    dateAdded: input.dateAdded,
    metadata: input.metadata,
  };
}

// oxlint-disable-next-line no-unused-vars -- Used by manual and paycheck transaction entry.
function findTransactionInsertionRow_(tab: ResolvedTabLayoutTab, transactionDate: Date): number {
  const lastUsedRow = Math.max(1, tab.sheet.getLastRow());
  let insertionRow: number | null = null;
  for (let firstRow = 2; firstRow <= lastUsedRow && insertionRow === null; firstRow += 25) {
    const count = Math.min(25, lastUsedRow - firstRow + 1);
    const dates = tab.sheet.getRange(firstRow, tab.columns.date, count, 1).getValues();
    for (let index = 0; index < dates.length; index += 1) {
      const existing = transactionCellDate_(dates[index][0]);
      if (existing && existing.getTime() <= transactionDate.getTime()) {
        insertionRow = firstRow + index;
        break;
      }
    }
  }
  return insertionRow ?? Math.max(2, lastUsedRow + 1);
}

function transactionCellDate_(value: string | number | Date): Date | null {
  if (value instanceof Date) return value;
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

// oxlint-disable-next-line no-unused-vars -- Used by manual and paycheck transaction entry.
function writeTransactionRows_(
  tab: ResolvedTabLayoutTab,
  firstRow: number,
  rows: TransactionRow[],
): void {
  writePreparedTransactionRows_(tab, firstRow, prepareTransactionRows_(tab, rows));
}

type PreparedTransactionWrite = { column: number; values: Array<Array<string | number | Date>> };

// oxlint-disable-next-line no-unused-vars -- Used before paycheck row insertion begins.
function prepareTransactionRows_(
  tab: ResolvedTabLayoutTab,
  rows: TransactionRow[],
): PreparedTransactionWrite[] {
  const rowValues = rows.map((row) => {
    const values: Record<string, string | number | Date> = {};
    for (const [id, value] of Object.entries(row)) {
      const column = tab.columns[id];
      if (column !== undefined)
        values[String(column)] = typeof value === "string" ? literalValue_(value) : value;
    }
    return values;
  });
  const columns = [...new Set(rowValues.flatMap((row) => Object.keys(row).map(Number)))].sort(
    (a, b) => a - b,
  );
  const groups: number[][] = [];
  for (const column of columns) {
    const previous = groups[groups.length - 1];
    if (previous && previous[previous.length - 1] + 1 === column) previous.push(column);
    else groups.push([column]);
  }
  return groups.map((group) => ({
    column: group[0],
    values: rowValues.map((row) => group.map((column) => row[String(column)] ?? "")),
  }));
}

// oxlint-disable-next-line no-unused-vars -- Applies writes prepared before paycheck insertion.
function writePreparedTransactionRows_(
  tab: ResolvedTabLayoutTab,
  firstRow: number,
  writes: PreparedTransactionWrite[],
): void {
  for (const write of writes) {
    tab.sheet
      .getRange(firstRow, write.column, write.values.length, write.values[0].length)
      .setValues(write.values);
  }
}
