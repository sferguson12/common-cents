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
  "type",
  "class",
  "accountStatus",
  "month",
  "week",
  "quarter",
  "year",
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
      { id: "account-types", columns: ["type", "managed"] },
      { id: BALANCE_HISTORY_TAB_ID, columns: BALANCE_HISTORY_COLUMNS },
    ]);
    const account = findBalanceHistoryAccount_(tabs.accounts, input.accountId);
    if (!account) throw new Error("The selected account could not be found.");
    if (input.kind === "manual")
      validateManualBalanceAccount_(account, readManagedAccountTypes_(tabs["account-types"]));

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

function validateManualBalanceAccount_(
  account: BalanceHistoryAccount,
  managedTypes: Set<string>,
): void {
  if (!managedTypes.has(account.type)) {
    throw new Error("Select a financial account.");
  }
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
  const year = dateParts.getUTCFullYear();
  const monthNumber = dateParts.getUTCMonth() + 1;
  const quarter = balanceHistoryDateSerial_(year, 1 + 3 * Math.floor((monthNumber - 1) / 3), 1);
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
    quarter,
    year: balanceHistoryDateSerial_(year, 1, 1),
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

// oxlint-disable-next-line no-unused-vars -- Called by the Plaid balance import workflow.
function recordPlaidBalanceHistoryBatch_(
  entries: Array<{ accountId: string; balance: number; retrievedAt: Date }>,
  submittedAt: Date,
): BalanceHistoryResult {
  let writesStarted = false;
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const tabs = resolveTabLayout_(spreadsheet, [
      { id: "accounts", columns: BALANCE_HISTORY_ACCOUNT_COLUMNS },
      { id: BALANCE_HISTORY_TAB_ID, columns: BALANCE_HISTORY_COLUMNS },
    ]);
    const accountRows = readTabColumns_(
      tabs.accounts,
      BALANCE_HISTORY_ACCOUNT_COLUMNS,
    ) as BalanceHistoryAccount[];
    const prepared = entries
      .map((entry) => {
        validateBalanceHistoryInput_({ kind: "plaid", ...entry });
        const account = accountRows.find((row) => row.accountId === entry.accountId);
        if (!account) throw new Error("The selected account could not be found.");
        const normalized: BalanceHistoryAccount = {
          name: balanceHistoryText_(account.name),
          accountNumber: balanceHistoryText_(account.accountNumber),
          accountId: balanceHistoryText_(account.accountId),
          institution: balanceHistoryText_(account.institution),
          type: balanceHistoryText_(account.type),
          class: balanceHistoryText_(account.class),
          closedDate: account.closedDate,
          source: balanceHistoryText_(account.source),
          visibility: balanceHistoryText_(account.visibility),
        };
        const timestamp = balanceHistoryTimestamp_(
          entry.retrievedAt,
          spreadsheet.getSpreadsheetTimeZone(),
        );
        return {
          entry,
          timestamp,
          values: createBalanceHistoryValues_(
            { kind: "plaid", ...entry },
            normalized,
            timestamp,
            balanceHistoryTimestamp_(submittedAt, spreadsheet.getSpreadsheetTimeZone()),
          ),
        };
      })
      .sort(
        (left, right) =>
          right.timestamp.date - left.timestamp.date ||
          right.timestamp.time - left.timestamp.time ||
          right.entry.retrievedAt.getTime() - left.entry.retrievedAt.getTime(),
      );
    const tab = tabs[BALANCE_HISTORY_TAB_ID];
    const count = Math.max(0, tab.sheet.getLastRow() - 1);
    const dates = count ? tab.sheet.getRange(2, tab.columns.date, count, 1).getValues() : [];
    const times = count ? tab.sheet.getRange(2, tab.columns.time, count, 1).getValues() : [];
    const existing: Array<{ row: number; date: number; time: number }> = [];
    for (let index = 0; index < count; index += 1) {
      const date = balanceHistoryStoredDate_(dates[index][0], spreadsheet.getSpreadsheetTimeZone());
      const time = balanceHistoryStoredTime_(times[index][0], spreadsheet.getSpreadsheetTimeZone());
      if (date !== null && time !== null) existing.push({ row: index + 2, date, time });
    }
    const groups = new Map<number, typeof prepared>();
    for (const item of prepared) {
      let target = existing.length ? existing[existing.length - 1].row + 1 : 2;
      const row = existing.find(
        (value) =>
          value.date < item.timestamp.date ||
          (value.date === item.timestamp.date && value.time <= item.timestamp.time),
      );
      if (row) target = row.row;
      groups.set(target, [...(groups.get(target) ?? []), item]);
    }
    for (const [target, group] of [...groups.entries()].sort((left, right) => right[0] - left[0])) {
      const maxRows = tab.sheet.getMaxRows();
      const insertionRow = Math.min(target, maxRows + 1);
      if (insertionRow > maxRows) tab.sheet.insertRowsAfter(maxRows, group.length);
      else tab.sheet.insertRowsBefore(insertionRow, group.length);
      writesStarted = true;
      const sourceRow = insertionRow > maxRows ? maxRows : insertionRow + group.length;
      for (let offset = 0; offset < group.length; offset += 1) {
        for (const column of Object.values(tab.columns))
          tab.sheet
            .getRange(sourceRow, column)
            .copyFormatToRange(
              tab.sheet,
              column,
              column,
              insertionRow + offset,
              insertionRow + offset,
            );
      }
      writeBalanceHistoryGroup_(
        tab,
        insertionRow,
        group.map((item) => item.values),
      );
    }
    return { status: "created", message: "Balances recorded.", id: String(prepared.length) };
  } catch (error) {
    return {
      status: writesStarted ? "uncertain" : "failed",
      message: error instanceof Error ? error.message : "Balances could not be recorded.",
    };
  }
}

function writeBalanceHistoryGroup_(
  tab: ResolvedTabLayoutTab,
  startRow: number,
  rows: Array<Record<string, string | number>>,
): void {
  let group: string[] = [];
  let startColumn = 0;
  let previousColumn = 0;
  const flush = () => {
    if (!group.length) return;
    const values = rows.map((row) =>
      group.map((id) => {
        const value = row[id];
        return typeof value === "string" ? literalValue_(value) : value;
      }),
    );
    tab.sheet.getRange(startRow, startColumn, rows.length, group.length).setValues(values);
  };
  for (const id of BALANCE_HISTORY_COLUMNS) {
    const column = tab.columns[id];
    if (group.length && column !== previousColumn + 1) {
      flush();
      group = [];
    }
    if (!group.length) startColumn = column;
    group.push(id);
    previousColumn = column;
  }
  flush();
}
