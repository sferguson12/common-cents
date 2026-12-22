type ReconciliationStatement = {
  accountId: string;
  statementDate: string;
  closingBalance: string;
};

type ReconciliationAccount = {
  accountId: string;
  label: string;
  openingBalanceDate: string;
  openingBalanceCents: number;
  accountClass: string;
  previousStatement: { statementDate: string; closingBalanceCents: number } | null;
};

type ReconciliationTransaction = {
  transactionId: string;
  date: string;
  description: string;
  source: string;
  checkNumber: string;
  amountCents: number;
};

type ReconciliationOptions = { today: string; accounts: ReconciliationAccount[] };
type PreparedReconciliation = {
  openingBalanceDate: string;
  openingBalanceCents: number;
  closingBalanceCents: number;
  accountClass: "Asset" | "Liability";
  transactions: ReconciliationTransaction[];
};
type ReconciliationResult =
  | { status: "reconciled"; statementDate: string; transactionCount: number }
  | { status: "failed" | "uncertain"; message: string };

const RECONCILIATION_ACCOUNT_COLUMNS = [
  "accountId",
  "name",
  "accountNumber",
  "institution",
  "type",
  "class",
  "visibility",
  "openingBalanceDate",
  "openingBalance",
];
const RECONCILIATION_TRANSACTION_COLUMNS = [
  "accountId",
  "transactionId",
  "date",
  "description",
  "checkNumber",
  "source",
  "amount",
  "statementDate",
];
const RECONCILIATION_HISTORY_COLUMNS = [
  "statementDate",
  "account",
  "accountNumber",
  "accountId",
  "institution",
  "class",
  "openingBalanceDate",
  "openingBalance",
  "closingBalance",
  "dateAdded",
];
const RECONCILIATION_DAY_MS = 86_400_000;
const RECONCILIATION_EPOCH = Date.UTC(1899, 11, 30);

// oxlint-disable-next-line no-unused-vars -- Called by the reconciliation dialog.
function getReconciliationOptions(): ReconciliationOptions {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const tabs = resolveTabLayout_(spreadsheet, [
    { id: "accounts", columns: RECONCILIATION_ACCOUNT_COLUMNS },
    { id: "account-types", columns: ["type", "managed"] },
    { id: "reconciliation-history", columns: RECONCILIATION_HISTORY_COLUMNS },
  ]);
  const managedTypes = readManagedAccountTypes_(tabs["account-types"]);
  const timezone = spreadsheet.getSpreadsheetTimeZone();
  const today = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
  const history = readTabColumns_(tabs["reconciliation-history"], RECONCILIATION_HISTORY_COLUMNS);
  const accounts = readTabColumns_(tabs.accounts, RECONCILIATION_ACCOUNT_COLUMNS)
    .filter(
      (row) =>
        managedTypes.has(String(row.type ?? "")) &&
        row.visibility === "Show" &&
        String(row.accountId ?? "").trim() !== "",
    )
    .map((row): ReconciliationAccount => {
      const accountId = String(row.accountId ?? "");
      const name = reconciliationText_(row.name);
      const number = reconciliationText_(row.accountNumber);
      const institution = reconciliationText_(row.institution);
      const label = `${name}${number ? ` (${number})` : ""}${institution ? ` - ${institution}` : ""}`;
      const openingBalanceDate = reconciliationStoredDate_(row.openingBalanceDate, timezone);
      const openingBalanceCents = reconciliationCentsFromStored_(row.openingBalance);
      const previous =
        history
          .filter((entry) => String(entry.accountId ?? "") === accountId)
          .map((entry) => ({
            statementDate: reconciliationStoredDate_(entry.statementDate, timezone),
            closingBalanceCents: reconciliationCentsFromStored_(entry.closingBalance),
          }))
          .filter((entry) => entry.statementDate !== "")
          .sort((a, b) => b.statementDate.localeCompare(a.statementDate))[0] ?? null;
      return {
        accountId,
        label,
        openingBalanceDate,
        openingBalanceCents,
        accountClass: String(row.class ?? ""),
        previousStatement: previous,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
  return { today, accounts };
}

// oxlint-disable-next-line no-unused-vars -- Called by the reconciliation dialog.
function prepareReconciliation(statement: ReconciliationStatement): PreparedReconciliation {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const timezone = spreadsheet.getSpreadsheetTimeZone();
  const today = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
  const input = validateReconciliationStatement_(statement, today);
  const tabs = resolveTabLayout_(spreadsheet, [
    { id: "accounts", columns: RECONCILIATION_ACCOUNT_COLUMNS },
    { id: "account-types", columns: ["type", "managed"] },
    { id: "transactions", columns: RECONCILIATION_TRANSACTION_COLUMNS },
    { id: "reconciliation-history", columns: RECONCILIATION_HISTORY_COLUMNS },
  ]);
  const account = (
    readTabColumns_(tabs.accounts, RECONCILIATION_ACCOUNT_COLUMNS) as Array<Record<string, unknown>>
  ).find((row) => String(row.accountId ?? "") === input.accountId && row.visibility === "Show");
  if (!account) throw new Error("The selected account could not be found or is hidden.");
  if (!readManagedAccountTypes_(tabs["account-types"]).has(String(account.type ?? "")))
    throw new Error("Only managed accounts can be reconciled.");
  if (account.class !== "Asset" && account.class !== "Liability")
    throw new Error("Reconciliation is not supported for this account class.");
  const previous = reconciliationPrevious_(
    tabs["reconciliation-history"],
    input.accountId,
    timezone,
  );
  const opening = previous ?? {
    statementDate: reconciliationStoredDate_(account.openingBalanceDate, timezone),
    closingBalanceCents: reconciliationCentsFromStored_(account.openingBalance),
  };
  if (!opening.statementDate) throw new Error("The account opening balance date is unavailable.");
  if (input.statementDate <= opening.statementDate)
    throw new Error("Statement date must be after the previous balance date.");
  const transactions = (
    readTabColumns_(tabs.transactions, RECONCILIATION_TRANSACTION_COLUMNS) as Array<
      Record<string, unknown>
    >
  )
    .filter(
      (row) =>
        String(row.accountId ?? "") === input.accountId &&
        row.statementDate === "" &&
        row.transactionId !== "",
    )
    .map((row): ReconciliationTransaction | null => {
      const date = reconciliationStoredDate_(row.date, timezone);
      if (
        !date ||
        date <=
          reconciliationOriginalOpeningDate_(
            account,
            tabs["reconciliation-history"],
            input.accountId,
            timezone,
          ) ||
        date > input.statementDate
      )
        return null;
      return {
        transactionId: String(row.transactionId),
        date,
        description: reconciliationText_(row.description),
        source: reconciliationText_(row.source),
        checkNumber: reconciliationText_(row.checkNumber),
        amountCents: reconciliationCentsFromStored_(row.amount),
      };
    })
    .filter((row): row is ReconciliationTransaction => row !== null)
    .sort((left, right) => left.date.localeCompare(right.date));
  return {
    openingBalanceDate: opening.statementDate,
    openingBalanceCents: opening.closingBalanceCents,
    closingBalanceCents: reconciliationParseCents_(input.closingBalance),
    accountClass: account.class,
    transactions,
  };
}

// oxlint-disable-next-line no-unused-vars -- Called by the reconciliation dialog.
function confirmReconciliation(data: {
  statement: ReconciliationStatement;
  includedTransactionIds: string[];
}): ReconciliationResult {
  let writesStarted = false;
  try {
    if (
      !data ||
      !Array.isArray(data.includedTransactionIds) ||
      data.includedTransactionIds.some((id) => typeof id !== "string")
    )
      throw new Error("The selected transactions could not be prepared.");
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const today = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
    const input = validateReconciliationStatement_(data.statement, today);
    const ids = [...new Set(data.includedTransactionIds)];
    const tabs = resolveTabLayout_(spreadsheet, [
      { id: "accounts", columns: RECONCILIATION_ACCOUNT_COLUMNS },
      { id: "account-types", columns: ["type", "managed"] },
      { id: "transactions", columns: RECONCILIATION_TRANSACTION_COLUMNS },
      { id: "reconciliation-history", columns: RECONCILIATION_HISTORY_COLUMNS },
    ]);
    const accounts = readTabColumns_(tabs.accounts, RECONCILIATION_ACCOUNT_COLUMNS) as Array<
      Record<string, unknown>
    >;
    const account = accounts.find(
      (row) => String(row.accountId ?? "") === input.accountId && row.visibility === "Show",
    );
    if (!account) throw new Error("The selected account could not be found or is hidden.");
    if (!readManagedAccountTypes_(tabs["account-types"]).has(String(account.type ?? "")))
      throw new Error("Only managed accounts can be reconciled.");
    if (account.class !== "Asset" && account.class !== "Liability")
      throw new Error("Reconciliation is not supported for this account class.");
    const previous = reconciliationPrevious_(
      tabs["reconciliation-history"],
      input.accountId,
      timezone,
    );
    const openingDate =
      previous?.statementDate ?? reconciliationStoredDate_(account.openingBalanceDate, timezone);
    const openingCents =
      previous?.closingBalanceCents ?? reconciliationCentsFromStored_(account.openingBalance);
    if (!openingDate || input.statementDate <= openingDate)
      throw new Error("Statement date must be after the previous balance date.");
    const rows = readTabColumns_(tabs.transactions, RECONCILIATION_TRANSACTION_COLUMNS) as Array<
      Record<string, unknown>
    >;
    const selected = rows
      .map((row, index) => ({ row, rowNumber: index + 2 }))
      .filter(({ row }) => ids.includes(String(row.transactionId ?? "")));
    if (selected.length !== ids.length)
      throw new Error("A selected transaction could not be found.");
    let amountCents = 0;
    for (const { row } of selected) {
      const date = reconciliationStoredDate_(row.date, timezone);
      if (
        String(row.accountId ?? "") !== input.accountId ||
        row.statementDate !== "" ||
        !date ||
        date <= reconciliationStoredDate_(account.openingBalanceDate, timezone) ||
        date > input.statementDate
      )
        throw new Error("A selected transaction is no longer eligible for this statement.");
      amountCents += reconciliationCentsFromStored_(row.amount);
    }
    const calculated = openingCents + (account.class === "Liability" ? -amountCents : amountCents);
    if (calculated !== reconciliationParseCents_(input.closingBalance))
      throw new Error("The calculated balance does not match the statement balance.");
    const historyTab = tabs["reconciliation-history"];
    const historyValues = {
      statementDate: reconciliationSerial_(input.statementDate),
      account: reconciliationText_(account.name),
      accountNumber: reconciliationText_(account.accountNumber),
      accountId: input.accountId,
      institution: reconciliationText_(account.institution),
      class: reconciliationText_(account.class),
      openingBalanceDate: reconciliationSerial_(openingDate),
      openingBalance: openingCents / 100,
      closingBalance: calculated / 100,
      dateAdded: reconciliationSerial_(today),
    };
    const insertionRow = reconciliationHistoryInsertionRow_(
      historyTab,
      input.statementDate,
      timezone,
    );
    writesStarted = true;
    if (selected.length) {
      const ranges = selected.map(({ rowNumber }) =>
        tabs.transactions.sheet
          .getRange(rowNumber, tabs.transactions.columns.statementDate)
          .getA1Notation(),
      );
      tabs.transactions.sheet
        .getRangeList(ranges)
        .setValue(reconciliationSerial_(input.statementDate));
    }
    insertReconciliationHistoryRow_(historyTab, insertionRow);
    for (const [id, value] of Object.entries(historyValues))
      historyTab.sheet
        .getRange(insertionRow, historyTab.columns[id])
        .setValue(typeof value === "string" ? literalValue_(value) : value);
    return {
      status: "reconciled",
      statementDate: input.statementDate,
      transactionCount: selected.length,
    };
  } catch (error) {
    return {
      status: writesStarted ? "uncertain" : "failed",
      message: writesStarted
        ? "The save may be incomplete. Inspect Transactions and Reconciliation History before trying again."
        : error instanceof Error
          ? error.message
          : "The reconciliation could not be prepared.",
    };
  }
}

function validateReconciliationStatement_(
  data: ReconciliationStatement,
  today: string,
): ReconciliationStatement {
  if (
    !data ||
    typeof data !== "object" ||
    typeof data.accountId !== "string" ||
    !data.accountId.trim()
  )
    throw new Error("Select an account.");
  const date = data.statementDate;
  const match = typeof date === "string" && /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error("Enter a valid statement closing date.");
  const calendar = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (calendar.toISOString().slice(0, 10) !== date || date > today)
    throw new Error("Enter a valid statement closing date.");
  return {
    accountId: data.accountId.trim(),
    statementDate: date,
    closingBalance: reconciliationAmount_(data.closingBalance),
  };
}

function reconciliationAmount_(value: string): string {
  if (typeof value !== "string" || !/^[+-]?(?:\d+)(?:\.\d{1,2})?$/.test(value.trim()))
    throw new Error("Enter a valid statement balance.");
  return value.trim();
}
function reconciliationParseCents_(value: string): number {
  return Math.round(Number(value) * 100);
}
function reconciliationCentsFromStored_(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value * 100) : 0;
}
function reconciliationText_(value: unknown): string {
  return value === null || value === undefined || value === "" ? "" : String(value);
}
function reconciliationSerial_(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return (Date.UTC(year, month - 1, day) - RECONCILIATION_EPOCH) / RECONCILIATION_DAY_MS;
}
function reconciliationStoredDate_(value: unknown, timezone: string): string {
  if (typeof value === "number")
    return new Date(RECONCILIATION_EPOCH + value * RECONCILIATION_DAY_MS)
      .toISOString()
      .slice(0, 10);
  if (value instanceof Date && !Number.isNaN(value.getTime()))
    return Utilities.formatDate(value, timezone, "yyyy-MM-dd");
  return "";
}
function reconciliationPrevious_(
  tab: ResolvedTabLayoutTab,
  accountId: string,
  timezone: string,
): { statementDate: string; closingBalanceCents: number } | null {
  const rows = readTabColumns_(tab, RECONCILIATION_HISTORY_COLUMNS) as Array<
    Record<string, unknown>
  >;
  const prior = rows
    .filter((row) => String(row.accountId ?? "") === accountId)
    .map((row) => ({
      statementDate: reconciliationStoredDate_(row.statementDate, timezone),
      closingBalanceCents: reconciliationCentsFromStored_(row.closingBalance),
    }))
    .filter((row) => row.statementDate !== "")
    .sort((a, b) => b.statementDate.localeCompare(a.statementDate))[0];
  return prior ?? null;
}
function reconciliationOriginalOpeningDate_(
  account: Record<string, unknown>,
  _history: ResolvedTabLayoutTab,
  _id: string,
  timezone: string,
): string {
  return reconciliationStoredDate_(account.openingBalanceDate, timezone);
}
function reconciliationHistoryInsertionRow_(
  tab: ResolvedTabLayoutTab,
  date: string,
  timezone: string,
): number {
  const lastRow = tab.sheet.getLastRow();
  if (lastRow < 2) return 2;
  const values = tab.sheet.getRange(2, tab.columns.statementDate, lastRow - 1, 1).getValues();
  for (let i = 0; i < values.length; i += 1) {
    const existing = reconciliationStoredDate_(values[i][0], timezone);
    if (existing && existing <= date) return i + 2;
  }
  return lastRow + 1;
}
function insertReconciliationHistoryRow_(tab: ResolvedTabLayoutTab, row: number): void {
  const maxRows = tab.sheet.getMaxRows();
  if (row > maxRows) tab.sheet.insertRowsAfter(maxRows, 1);
  else tab.sheet.insertRowsBefore(row, 1);
  const source = row > maxRows ? row - 1 : row + 1;
  for (const column of Object.values(tab.columns))
    tab.sheet.getRange(source, column).copyFormatToRange(tab.sheet, column, column, row, row);
}
