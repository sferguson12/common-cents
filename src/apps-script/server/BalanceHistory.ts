type ManualBalanceHistoryInput = {
  kind: "manual";
  accountId: string;
  balance: number;
  date: string;
};

type PlaidBalanceHistoryInput = {
  kind: "plaid";
  accountId: string;
  balance: number;
  retrievedAt: Date;
};

type BalanceHistoryInput = ManualBalanceHistoryInput | PlaidBalanceHistoryInput;
type BalanceHistoryResult =
  | { status: "created"; message: string; id: string }
  | { status: "failed" | "uncertain"; message: string };
type BalanceHistoryAccount = {
  name: string;
  accountNumber: string;
  accountId: string;
  institution: string;
  type: string;
  class: string;
  closedDate: string | number | Date;
  source: string;
  visibility: string;
};
type BalanceHistoryTimestamp = { date: number; time: number };

const BALANCE_HISTORY_TAB_ID = "balance-history";
const BALANCE_HISTORY_COLUMNS = [
  "date",
  "time",
  "account",
  "accountNumber",
  "accountId",
  "balanceId",
  "institution",
  "balance",
  "month",
  "week",
  "type",
  "class",
  "accountStatus",
  "dateAdded",
];
const BALANCE_HISTORY_ACCOUNT_COLUMNS = [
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
const BALANCE_HISTORY_DAY_MILLISECONDS = 86_400_000;
const BALANCE_HISTORY_SHEETS_EPOCH = Date.UTC(1899, 11, 30);

// oxlint-disable-next-line no-unused-vars -- Called by manual and Plaid balance workflows.
function recordBalanceHistory_(
  input: BalanceHistoryInput,
  submittedAt?: Date,
): BalanceHistoryResult {
  let writeStarted = false;
  try {
    validateBalanceHistoryInput_(input);
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const tabs = resolveTabLayout_(spreadsheet, [
      { id: "accounts", columns: BALANCE_HISTORY_ACCOUNT_COLUMNS },
      { id: BALANCE_HISTORY_TAB_ID, columns: BALANCE_HISTORY_COLUMNS },
    ]);
    const account = findBalanceHistoryAccount_(tabs.accounts, input.accountId);
    if (!account) throw new Error("The selected account could not be found.");
    if (input.kind === "manual") validateManualBalanceAccount_(account);

    const recordedAt = submittedAt ?? new Date();
    const balanceAt = input.kind === "plaid" ? input.retrievedAt : recordedAt;
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const balanceTimestamp =
      input.kind === "plaid"
        ? balanceHistoryTimestamp_(balanceAt, timezone)
        : balanceHistoryManualTimestamp_(input.date);
    const addedTimestamp = balanceHistoryTimestamp_(recordedAt, timezone);
    const values = createBalanceHistoryValues_(input, account, balanceTimestamp, addedTimestamp);
    const insertionRow = findBalanceHistoryInsertionRow_(
      tabs[BALANCE_HISTORY_TAB_ID],
      balanceTimestamp,
    );

    writeStarted = true;
    insertBalanceHistoryRow_(tabs[BALANCE_HISTORY_TAB_ID], insertionRow);
    writeBalanceHistoryRow_(tabs[BALANCE_HISTORY_TAB_ID], insertionRow, values);
    return { status: "created", message: "Balance recorded.", id: String(values.balanceId) };
  } catch (error) {
    if (writeStarted) {
      return {
        status: "uncertain",
        message:
          "The save may have completed. Check the Balance History tab before submitting again.",
      };
    }
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "The balance entry could not be prepared.",
    };
  }
}

function validateBalanceHistoryInput_(input: BalanceHistoryInput): void {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("The balance entry could not be prepared.");
  }
  if (input.kind !== "manual" && input.kind !== "plaid") {
    throw new Error("The balance entry could not be prepared.");
  }
  if (typeof input.accountId !== "string" || input.accountId.trim() === "") {
    throw new Error("Select an account.");
  }
  if (typeof input.balance !== "number" || !Number.isFinite(input.balance)) {
    throw new Error("Enter a valid balance amount.");
  }
  if (
    input.kind === "plaid" &&
    (!(input.retrievedAt instanceof Date) || Number.isNaN(input.retrievedAt.getTime()))
  ) {
    throw new Error("The balance retrieval time is unavailable.");
  }
}

function findBalanceHistoryAccount_(
  tab: ResolvedTabLayoutTab,
  accountId: string,
): BalanceHistoryAccount | null {
  const rows = readTabColumns_(tab, BALANCE_HISTORY_ACCOUNT_COLUMNS) as BalanceHistoryAccount[];
  const rowIndex = rows.findIndex((row) => row.accountId === accountId);
  if (rowIndex < 0) return null;
  const row = rows[rowIndex];
  return {
    name: balanceHistoryText_(row.name),
    accountNumber: balanceHistoryText_(row.accountNumber),
    accountId: balanceHistoryText_(row.accountId),
    institution: balanceHistoryText_(row.institution),
    type: balanceHistoryText_(row.type),
    class: balanceHistoryText_(row.class),
    closedDate: row.closedDate as string | number | Date,
    source: balanceHistoryText_(row.source),
    visibility: balanceHistoryText_(row.visibility),
  };
}

function validateManualBalanceAccount_(account: BalanceHistoryAccount): void {
  if (account.source !== "Manual" && account.source !== "CSV") {
    throw new Error("Select an account with a Manual or CSV source.");
  }
  if (account.visibility !== "Show") {
    throw new Error("The selected account is not visible.");
  }
}

function balanceHistoryManualTimestamp_(date: string): BalanceHistoryTimestamp {
  const [year, month, day] = date.split("-").map(Number);
  const calendarDate = new Date(0);
  calendarDate.setUTCHours(0, 0, 0, 0);
  calendarDate.setUTCFullYear(year, month - 1, day);
  return {
    date:
      (calendarDate.getTime() - BALANCE_HISTORY_SHEETS_EPOCH) / BALANCE_HISTORY_DAY_MILLISECONDS,
    time: 0,
  };
}

function balanceHistoryText_(value: string | number | boolean | Date | null | undefined): string {
  return value === "" || value === null || value === undefined ? "" : String(value);
}

function createBalanceHistoryValues_(
  input: BalanceHistoryInput,
  account: BalanceHistoryAccount,
  balanceTimestamp: BalanceHistoryTimestamp,
  addedTimestamp: BalanceHistoryTimestamp,
): Record<string, string | number> {
  const balanceDate = balanceTimestamp.date;
  const dateParts = new Date(
    BALANCE_HISTORY_SHEETS_EPOCH + balanceDate * BALANCE_HISTORY_DAY_MILLISECONDS,
  );
  const month = balanceHistoryDateSerial_(
    dateParts.getUTCFullYear(),
    dateParts.getUTCMonth() + 1,
    1,
  );
  const weekday = dateParts.getUTCDay();
  const week = balanceDate - weekday;
  return {
    date: balanceDate,
    time: balanceTimestamp.time,
    account: account.name,
    accountNumber: account.accountNumber,
    accountId: account.accountId,
    balanceId: Utilities.getUuid(),
    institution: account.institution,
    balance: input.balance,
    month,
    week,
    type: account.type,
    class: account.class,
    accountStatus: account.closedDate === "" ? "Active" : "Closed",
    dateAdded: addedTimestamp.date,
  };
}

function balanceHistoryTimestamp_(date: Date, timezone: string): BalanceHistoryTimestamp {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error("A usable balance timestamp is required.");
  }
  const localDate = Utilities.formatDate(date, timezone, "yyyy-MM-dd");
  const localTime = Utilities.formatDate(date, timezone, "HH:mm:ss.SSS");
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  const timeParts = /^(\d{2}):(\d{2}):(\d{2})\.(\d{3})$/.exec(localTime);
  if (!dateParts || !timeParts) throw new Error("A usable balance timestamp is required.");
  const [, year, month, day] = dateParts;
  const [, hour, minute, second, millisecond] = timeParts;
  return {
    date: balanceHistoryDateSerial_(Number(year), Number(month), Number(day)),
    time:
      (Number(hour) * 3600 + Number(minute) * 60 + Number(second) + Number(millisecond) / 1000) /
      86400,
  };
}

function balanceHistoryDateSerial_(year: number, month: number, day: number): number {
  return (
    (Date.UTC(year, month - 1, day) - BALANCE_HISTORY_SHEETS_EPOCH) /
    BALANCE_HISTORY_DAY_MILLISECONDS
  );
}

function findBalanceHistoryInsertionRow_(
  tab: ResolvedTabLayoutTab,
  timestamp: BalanceHistoryTimestamp,
): number {
  const lastRow = tab.sheet.getLastRow();
  const rowCount = Math.max(0, lastRow - 1);
  if (rowCount === 0) return 2;
  const dates = tab.sheet.getRange(2, tab.columns.date, rowCount, 1).getValues();
  const times = tab.sheet.getRange(2, tab.columns.time, rowCount, 1).getValues();
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  let lastBalanceRow = 1;
  for (let index = 0; index < rowCount; index += 1) {
    const date = balanceHistoryStoredDate_(dates[index][0], timezone);
    const time = balanceHistoryStoredTime_(times[index][0], timezone);
    if (date === null || time === null) continue;
    lastBalanceRow = index + 2;
    if (date < timestamp.date || (date === timestamp.date && time <= timestamp.time))
      return index + 2;
  }
  return lastBalanceRow + 1;
}

function balanceHistoryStoredDate_(
  value: string | number | boolean | Date,
  timezone: string,
): number | null {
  if (typeof value === "number") return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const date = Utilities.formatDate(value, timezone, "yyyy-MM-dd");
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    return parts
      ? balanceHistoryDateSerial_(Number(parts[1]), Number(parts[2]), Number(parts[3]))
      : null;
  }
  return null;
}

function balanceHistoryStoredTime_(
  value: string | number | boolean | Date,
  timezone: string,
): number | null {
  if (typeof value === "number") return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const time = Utilities.formatDate(value, timezone, "HH:mm:ss.SSS");
    const parts = /^(\d{2}):(\d{2}):(\d{2})\.(\d{3})$/.exec(time);
    return parts
      ? (Number(parts[1]) * 3600 +
          Number(parts[2]) * 60 +
          Number(parts[3]) +
          Number(parts[4]) / 1000) /
          86400
      : null;
  }
  return null;
}

function insertBalanceHistoryRow_(tab: ResolvedTabLayoutTab, insertionRow: number): void {
  const maxRows = tab.sheet.getMaxRows();
  if (insertionRow > maxRows) tab.sheet.insertRowsAfter(maxRows, 1);
  else tab.sheet.insertRowsBefore(insertionRow, 1);

  const sourceRow = insertionRow > maxRows ? insertionRow - 1 : insertionRow + 1;
  for (const column of Object.values(tab.columns)) {
    tab.sheet
      .getRange(sourceRow, column)
      .copyFormatToRange(tab.sheet, column, column, insertionRow, insertionRow);
  }
}

function writeBalanceHistoryRow_(
  tab: ResolvedTabLayoutTab,
  row: number,
  values: Record<string, string | number>,
): void {
  for (const columnId of BALANCE_HISTORY_COLUMNS) {
    const value = values[columnId];
    tab.sheet
      .getRange(row, tab.columns[columnId])
      .setValue(typeof value === "string" ? literalValue_(value) : value);
  }
}
