type CsvImportProfile = {
  accountId: string;
  hasHeader: boolean;
  dateFormat: string;
  amountSign: string;
  dateColumn: number;
  descriptionColumn: number;
  amountColumn: number;
  sourceIdColumn: number | "";
};
type CsvImportPreviewRow = {
  line: number;
  status: "New" | "Duplicate" | "Invalid";
  date: string;
  description: string;
  amount: number | "";
  sourceTransactionId: string;
  reason: string;
};
type CsvImportPreview = {
  accountId: string;
  rows: CsvImportPreviewRow[];
  newCount: number;
  duplicateCount: number;
  invalidCount: number;
  canImport: boolean;
  message: string;
};
type CsvImportAccount = {
  accountId: string;
  name: string;
  institution: string;
  accountNumber: unknown;
};
type CsvImportRecord = { fields: string[]; line: number };
type PreparedCsvImportRow = CsvImportPreviewRow & {
  dateValue: number;
  amountCents: number;
  accountId: string;
};
type CsvImportExistingRow = Record<string, unknown>;

const CSV_IMPORT_TRANSACTION_FIELDS = [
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

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showCsvImportDialog(): void {
  showDialogOrInitializationRequired_("CsvImportDialog", "Import CSV Transactions", 900, 700);
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getCsvImportOptions(): {
  accounts: Array<{ id: string; label: string }>;
  message: string;
} {
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const tabs = resolveTabLayout_(spreadsheet, [
      {
        id: "accounts",
        columns: ["accountId", "name", "institution", "visibility", "source"],
      },
      {
        id: "csv-imports",
        columns: [
          "accountId",
          "hasHeader",
          "dateFormat",
          "amountSign",
          "dateColumn",
          "descriptionColumn",
          "amountColumn",
          "sourceIdColumn",
        ],
      },
    ]);
    const profileIds = readTabColumns_(tabs["csv-imports"], ["accountId"])
      .map((row) => String(row.accountId ?? "").trim())
      .filter(Boolean);
    const configured = new Set(profileIds);
    const accounts = readTabColumns_(tabs.accounts, [
      "accountId",
      "name",
      "institution",
      "visibility",
      "source",
    ])
      .filter(
        (row) =>
          configured.has(String(row.accountId ?? "")) &&
          row.source === "CSV" &&
          row.visibility === "Show" &&
          String(row.name ?? "").trim() !== "",
      )
      .map((row) => ({
        id: String(row.accountId),
        name: String(row.name),
        institution: String(row.institution ?? ""),
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
    const labels = accounts.map((account) =>
      account.institution ? `${account.name} — ${account.institution}` : account.name,
    );
    const counts = labels.reduce<Record<string, number>>((result, label) => {
      result[label] = (result[label] ?? 0) + 1;
      return result;
    }, {});
    return {
      accounts: accounts.map((account, index) => ({
        id: account.id,
        label: counts[labels[index]] > 1 ? `${labels[index]} (${account.id})` : labels[index],
      })),
      message: "",
    };
  } catch (error) {
    return {
      accounts: [],
      message: error instanceof Error ? error.message : "CSV import options could not be loaded.",
    };
  }
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function previewCsvImport(text: string, accountId: string): CsvImportPreview {
  try {
    const prepared = prepareCsvImport_(text, accountId);
    const existing = readCsvDuplicateWindow_(
      prepared.spreadsheet,
      prepared.transactions,
      prepared.rows,
    );
    markCsvDuplicates_(prepared.rows, existing, prepared.profile);
    const newCount = prepared.rows.filter((row) => row.status === "New").length;
    const duplicateCount = prepared.rows.filter((row) => row.status === "Duplicate").length;
    const invalidCount = prepared.rows.filter((row) => row.status === "Invalid").length;
    const message =
      prepared.rows.length === 0
        ? "No transaction records were found in the CSV."
        : newCount === 0
          ? "There are no New rows to import."
          : "Confirm to import New rows only.";
    return {
      accountId,
      rows: prepared.rows,
      newCount,
      duplicateCount,
      invalidCount,
      canImport: newCount > 0,
      message,
    };
  } catch (error) {
    return {
      accountId,
      rows: [],
      newCount: 0,
      duplicateCount: 0,
      invalidCount: 0,
      canImport: false,
      message: error instanceof Error ? error.message : "CSV could not be previewed.",
    };
  }
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function importCsvTransactions(
  text: string,
  accountId: string,
): { status: "created" | "failed"; inserted: number; skipped: number; message: string } {
  const progress = { inserted: 0, skipped: 0 };
  try {
    const prepared = prepareCsvImport_(text, accountId);
    const existing = readCsvDuplicateWindow_(
      prepared.spreadsheet,
      prepared.transactions,
      prepared.rows,
    );
    markCsvDuplicates_(prepared.rows, existing, prepared.profile);
    const rows = prepared.rows.filter((row) => row.status === "New");
    if (!rows.length) throw new Error("There are no New rows to import.");
    const skipped = prepared.rows.length - rows.length;
    progress.skipped = skipped;
    insertCsvTransactions_(
      prepared.spreadsheet,
      prepared.transactions,
      prepared.account,
      rows,
      progress,
    );
    return {
      status: "created",
      inserted: progress.inserted,
      skipped,
      message: `Imported ${rows.length} transaction${rows.length === 1 ? "" : "s"}; skipped ${skipped}.`,
    };
  } catch (error) {
    return {
      status: "failed",
      inserted: progress.inserted,
      skipped: progress.skipped,
      message: error instanceof Error ? error.message : "CSV import failed.",
    };
  }
}

function prepareCsvImport_(text: string, accountId: string) {
  if (typeof text !== "string") throw new Error("Select a CSV file.");
  if (typeof accountId !== "string" || !accountId.trim()) throw new Error("Select an account.");
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const transactions = resolveTabLayout_(spreadsheet, [
    { id: "transactions", columns: CSV_IMPORT_TRANSACTION_FIELDS },
  ]).transactions;
  const tabs = resolveTabLayout_(spreadsheet, [
    {
      id: "accounts",
      columns: ["accountId", "name", "institution", "accountNumber", "visibility", "source"],
    },
    {
      id: "csv-imports",
      columns: [
        "accountId",
        "hasHeader",
        "dateFormat",
        "amountSign",
        "dateColumn",
        "descriptionColumn",
        "amountColumn",
        "sourceIdColumn",
      ],
    },
  ]);
  const accountRows = readTabColumns_(tabs.accounts, [
    "accountId",
    "name",
    "institution",
    "accountNumber",
    "visibility",
    "source",
  ]);
  const rawAccount = accountRows.find((row) => String(row.accountId ?? "") === accountId);
  if (!rawAccount || rawAccount.visibility !== "Show" || rawAccount.source !== "CSV")
    throw new Error("Select an available CSV account.");
  const account: CsvImportAccount = {
    accountId,
    name: String(rawAccount.name ?? ""),
    institution: String(rawAccount.institution ?? ""),
    accountNumber: rawAccount.accountNumber ?? "",
  };
  const profile = readCsvImportProfile_(tabs["csv-imports"], accountId);
  const records = parseCsvImportRecords_(text.replace(/^\uFEFF/, ""));
  const data = profile.hasHeader ? records.slice(1) : records;
  const rows = data.map((record) => mapCsvImportRecord_(record, profile));
  return { spreadsheet, transactions, account, profile, rows };
}

function readCsvImportProfile_(tab: ResolvedTabLayoutTab, accountId: string): CsvImportProfile {
  const lastRow = tab.sheet.getLastRow();
  const ids =
    lastRow < 2
      ? []
      : tab.sheet
          .getRange(2, tab.columns.accountId, lastRow - 1, 1)
          .getValues()
          .map(([value]) => String(value ?? ""));
  const index = ids.findIndex((id) => id === accountId);
  if (index < 0) throw new Error("No CSV import profile is configured for this account.");
  const values = tab.sheet.getRange(index + 2, 1, 1, tab.sheet.getLastColumn()).getValues()[0];
  const get = (id: string): unknown => values[tab.columns[id] - 1];
  const rawSourceIdColumn = get("sourceIdColumn");
  const sourceIdColumn: number | "" = isBlank_(rawSourceIdColumn) ? "" : Number(rawSourceIdColumn);
  const profile: CsvImportProfile = {
    accountId,
    hasHeader: get("hasHeader") as boolean,
    dateFormat: String(get("dateFormat") ?? ""),
    amountSign: String(get("amountSign") ?? ""),
    dateColumn: Number(get("dateColumn")),
    descriptionColumn: Number(get("descriptionColumn")),
    amountColumn: Number(get("amountColumn")),
    sourceIdColumn,
  };
  if (
    !["yyyy-MM-dd", "M/d/yyyy", "MM/dd/yyyy"].includes(profile.dateFormat) ||
    !["Keep", "Reverse"].includes(profile.amountSign) ||
    typeof profile.hasHeader !== "boolean" ||
    ![profile.dateColumn, profile.descriptionColumn, profile.amountColumn].every(
      (value) => Number.isInteger(value) && value > 0,
    ) ||
    (profile.sourceIdColumn !== "" &&
      (!Number.isInteger(profile.sourceIdColumn) || profile.sourceIdColumn < 1))
  ) {
    throw new Error("The selected account's CSV import profile is incomplete or invalid.");
  }
  return profile;
}

function parseCsvImportRecords_(text: string): CsvImportRecord[] {
  const records: CsvImportRecord[] = [];
  let fields: string[] = [],
    field = "",
    quoted = false,
    afterQuote = false,
    line = 1,
    recordLine = 1,
    nonblank = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else {
        field += char;
        if (char === "\n") line += 1;
      }
      continue;
    }
    if (afterQuote && char !== "," && char !== "\r" && char !== "\n")
      throw new Error(`Malformed CSV quoting on line ${line}.`);
    if (char === '"') {
      if (field !== "") throw new Error(`Malformed CSV quoting on line ${line}.`);
      quoted = true;
      nonblank = true;
    } else if (char === ",") {
      fields.push(field);
      field = "";
      afterQuote = false;
      nonblank = true;
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      fields.push(field);
      if (nonblank || fields.some((value) => value.trim() !== ""))
        records.push({ fields, line: recordLine });
      fields = [];
      field = "";
      afterQuote = false;
      nonblank = false;
      line += 1;
      recordLine = line;
    } else {
      field += char;
      if (char.trim()) nonblank = true;
    }
  }
  if (quoted) throw new Error(`Malformed CSV quoting on line ${recordLine}.`);
  fields.push(field);
  if (nonblank || fields.some((value) => value.trim() !== ""))
    records.push({ fields, line: recordLine });
  return records;
}

function mapCsvImportRecord_(
  record: CsvImportRecord,
  profile: CsvImportProfile,
): PreparedCsvImportRow {
  const invalid = (reason: string): PreparedCsvImportRow => ({
    line: record.line,
    status: "Invalid",
    date: "",
    description: "",
    amount: "",
    sourceTransactionId: "",
    reason,
    dateValue: 0,
    amountCents: 0,
    accountId: profile.accountId,
  });
  const indexes = [
    profile.dateColumn,
    profile.descriptionColumn,
    profile.amountColumn,
    ...(profile.sourceIdColumn === "" ? [] : [profile.sourceIdColumn]),
  ];
  if (indexes.some((index) => index > record.fields.length))
    return invalid("A mapped CSV field is missing.");
  const date = parseCsvImportDate_(record.fields[profile.dateColumn - 1], profile.dateFormat);
  if (!date) return invalid("Date is invalid.");
  const description = record.fields[profile.descriptionColumn - 1];
  if (!description.trim()) return invalid("Description is blank.");
  const amountCents = parseCsvImportAmount_(record.fields[profile.amountColumn - 1]);
  if (amountCents === null || amountCents === 0) return invalid("Amount is invalid or zero.");
  const signed = profile.amountSign === "Reverse" ? -amountCents : amountCents;
  const sourceTransactionId =
    profile.sourceIdColumn === "" ? "" : record.fields[profile.sourceIdColumn - 1];
  return {
    line: record.line,
    status: "New",
    date: date.text,
    description,
    amount: signed / 100,
    sourceTransactionId,
    reason: "",
    dateValue: date.serial,
    amountCents: signed,
    accountId: profile.accountId,
  };
}

function parseCsvImportDate_(
  value: string,
  format: string,
): { text: string; serial: number } | null {
  let match: RegExpMatchArray | null;
  if (format === "yyyy-MM-dd") match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  else if (format === "M/d/yyyy") match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  else if (format === "MM/dd/yyyy") match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  else return null;
  if (!match) return null;
  const year = Number(format === "yyyy-MM-dd" ? match[1] : match[3]);
  const month = Number(format === "yyyy-MM-dd" ? match[2] : match[1]);
  const day = Number(format === "yyyy-MM-dd" ? match[3] : match[2]);
  const timestamp = Date.UTC(year, month - 1, day);
  const check = new Date(timestamp);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  )
    return null;
  return {
    text: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    serial: (timestamp - Date.UTC(1899, 11, 30)) / 86400000,
  };
}

function parseCsvImportAmount_(value: string): number | null {
  const match = value.trim().match(/^([+-]?)(?:(\d{1,3}(?:,\d{3})+|\d+))(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const whole = Number(match[2].replace(/,/g, ""));
  const cents = Number((match[3] ?? "").padEnd(2, "0"));
  return (match[1] === "-" ? -1 : 1) * (whole * 100 + cents);
}

function readCsvDuplicateWindow_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  tab: ResolvedTabLayoutTab,
  rows: PreparedCsvImportRow[],
): CsvImportExistingRow[] {
  const valid = rows.filter((row) => row.status !== "Invalid");
  if (!valid.length) return [];
  const dates = valid.map((row) => row.dateValue);
  const min = Math.min(...dates),
    max = Math.max(...dates),
    last = tab.sheet.getLastRow();
  if (last < 2) return [];
  const dataRows = last - 1;
  const start = firstCsvDateIndex_(spreadsheet, tab, dataRows, max, false);
  const end = firstCsvDateIndex_(spreadsheet, tab, dataRows, min, true);
  if (start >= end) return [];
  const count = end - start;
  const datesInWindow = tab.sheet
    .getRange(start + 2, tab.columns.date, count, 1)
    .getValues()
    .map(([value]) => value);
  const accountIds = tab.sheet
    .getRange(start + 2, tab.columns.accountId, count, 1)
    .getValues()
    .map(([value]) => String(value ?? ""));
  const selectedIndexes = Array.from({ length: count }, (_, index) => index).filter(
    (index) => accountIds[index] === rows[0].accountId,
  );
  const existing: CsvImportExistingRow[] = [];
  for (const accountSegment of contiguousCsvIndexes_(selectedIndexes)) {
    const fields = ["amount", "fullDescription", "source", "sourceTransactionId"];
    const columns = Object.fromEntries(
      fields.map((id) => [
        id,
        tab.sheet
          .getRange(start + accountSegment.start + 2, tab.columns[id], accountSegment.length, 1)
          .getValues()
          .map(([value]) => value),
      ]),
    );
    for (let offset = 0; offset < accountSegment.length; offset += 1) {
      existing.push({
        date: datesInWindow[accountSegment.start + offset],
        ...Object.fromEntries(fields.map((id) => [id, columns[id][offset]])),
      });
    }
  }
  return existing;
}

function firstCsvDateIndex_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  tab: ResolvedTabLayoutTab,
  rowCount: number,
  boundary: number,
  strictlyLess: boolean,
): number {
  let low = 0,
    high = rowCount;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    const value = tab.sheet.getRange(middle + 2, tab.columns.date).getValues()[0][0];
    const serial = csvSheetDateSerial_(spreadsheet, value);
    const beforeBoundary =
      serial === null || (strictlyLess ? serial < boundary : serial <= boundary);
    if (beforeBoundary) high = middle;
    else low = middle + 1;
  }
  return low;
}

function contiguousCsvIndexes_(indexes: number[]): Array<{ start: number; length: number }> {
  const segments: Array<{ start: number; length: number }> = [];
  for (const index of indexes) {
    const last = segments[segments.length - 1];
    if (last && index === last.start + last.length) last.length += 1;
    else segments.push({ start: index, length: 1 });
  }
  return segments;
}

function csvSheetDateSerial_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  value: unknown,
): number | null {
  if (typeof value === "number") return Math.floor(value);
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return null;
  const date = Utilities.formatDate(value, spreadsheet.getSpreadsheetTimeZone(), "yyyy-MM-dd");
  return parseCsvImportDate_(date, "yyyy-MM-dd")?.serial ?? null;
}

function markCsvDuplicates_(
  rows: PreparedCsvImportRow[],
  existing: CsvImportExistingRow[],
  profile: CsvImportProfile,
): void {
  const valid = rows.filter((row) => row.status !== "Invalid");
  if (!valid.length) return;
  const scoped = existing;
  const idSet = new Set(
    scoped
      .filter((row) => row.source === "CSV" && row.sourceTransactionId !== "")
      .map((row) => String(row.sourceTransactionId)),
  );
  const tupleCounts = new Map<string, number>();
  for (const row of scoped.filter(
    (item) => item.source === "CSV" && !String(item.sourceTransactionId ?? ""),
  )) {
    const tuple = csvComparisonKey_(
      csvSheetDateSerial_(SpreadsheetApp.getActiveSpreadsheet(), row.date),
      Number(row.amount),
      String(row.fullDescription ?? ""),
    );
    tupleCounts.set(tuple, (tupleCounts.get(tuple) ?? 0) + 1);
  }
  for (const row of rows) {
    if (row.status === "Invalid") continue;
    if (
      profile.sourceIdColumn !== "" &&
      row.sourceTransactionId &&
      idSet.has(row.sourceTransactionId)
    ) {
      row.status = "Duplicate";
      continue;
    }
    if (!row.sourceTransactionId) {
      const key = csvComparisonKey_(row.dateValue, row.amountCents / 100, row.description);
      const count = tupleCounts.get(key) ?? 0;
      if (count > 0) {
        row.status = "Duplicate";
        tupleCounts.set(key, count - 1);
      }
    }
  }
}

function csvComparisonKey_(date: number | null, amount: number, description: string): string {
  return `${date ?? ""}|${Math.round(amount * 100)}|${description.trim().replace(/\s+/g, " ")}`;
}

function insertCsvTransactions_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  tab: ResolvedTabLayoutTab,
  account: CsvImportAccount,
  rows: PreparedCsvImportRow[],
  progress: { inserted: number },
): void {
  const sheet = tab.sheet;
  const grouped = new Map<number, PreparedCsvImportRow[]>();
  rows.forEach((row) => {
    const group = grouped.get(row.dateValue) ?? [];
    group.push(row);
    grouped.set(row.dateValue, group);
  });
  // Keep each date's CSV order and merge the groups in newest-to-oldest order.
  const groups = [...grouped.entries()].sort((left, right) => right[0] - left[0]);
  const lastRow = sheet.getLastRow();
  const existingRowCount = Math.max(0, lastRow - 1);
  const oldestDate = groups[groups.length - 1][0];
  // Read through the first existing date older than the import; it is a possible insertion point.
  const firstOlderDate = firstCsvDateIndex_(spreadsheet, tab, existingRowCount, oldestDate, true);
  const datesToRead = Math.min(existingRowCount, firstOlderDate + 1);
  const existingDates =
    datesToRead === 0
      ? []
      : sheet
          .getRange(2, tab.columns.date, datesToRead, 1)
          .getValues()
          .map(([value]) => csvSheetDateSerial_(spreadsheet, value));
  const chunks: Array<{ row: number; rows: PreparedCsvImportRow[] }> = [];
  let groupIndex = 0;
  existingDates.forEach((date, index) => {
    if (date === null) return;
    const chunkRows: PreparedCsvImportRow[] = [];
    // Groups on or after this existing date all belong immediately above this row.
    while (groupIndex < groups.length && groups[groupIndex][0] >= date) {
      chunkRows.push(...groups[groupIndex][1]);
      groupIndex += 1;
    }
    if (chunkRows.length) chunks.push({ row: index + 2, rows: chunkRows });
  });
  if (groupIndex < groups.length)
    chunks.push({
      row: Math.max(2, lastRow + 1),
      rows: groups.slice(groupIndex).flatMap(([, group]) => group),
    });

  // Insert bottom-up so earlier chunks' original row numbers stay valid.
  chunks.reverse().forEach(({ row, rows: chunkRows }) => {
    insertTransactionRows_(tab, row, chunkRows.length);
    const writeValues = chunkRows.map((row) =>
      createCsvTransactionRow_(spreadsheet, tab, account, row),
    );
    sheet.getRange(row, 1, writeValues.length, writeValues[0].length).setValues(writeValues);
    progress.inserted += chunkRows.length;
  });
}

function createCsvTransactionRow_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  tab: ResolvedTabLayoutTab,
  account: CsvImportAccount,
  row: PreparedCsvImportRow,
): unknown[] {
  const width = Math.max(tab.sheet.getMaxColumns(), ...Object.values(tab.columns));
  const values = Array<unknown>(width).fill("");
  const set = (id: string, value: unknown) => {
    values[tab.columns[id] - 1] = typeof value === "string" ? literalValue_(value) : value;
  };
  const day = new Date(
    Date.UTC(
      Number(row.date.slice(0, 4)),
      Number(row.date.slice(5, 7)) - 1,
      Number(row.date.slice(8, 10)),
    ),
  );
  const month = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
  const week = new Date(day);
  week.setUTCDate(day.getUTCDate() - day.getUTCDay());
  const today = Utilities.formatDate(
    new Date(),
    spreadsheet.getSpreadsheetTimeZone(),
    "yyyy-MM-dd",
  );
  const dateAdded = parseCsvImportDate_(today, "yyyy-MM-dd")!.serial;
  const serial = (value: Date) =>
    (Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()) -
      Date.UTC(1899, 11, 30)) /
    86400000;
  set("date", row.dateValue);
  set("description", row.description);
  set("amount", row.amountCents / 100);
  set("account", account.name);
  set("accountNumber", account.accountNumber);
  set("accountId", account.accountId);
  set("transactionId", Utilities.getUuid());
  set("source", "CSV");
  set("sourceTransactionId", row.sourceTransactionId);
  set("institution", account.institution);
  set("month", serial(month));
  set("week", serial(week));
  set("fullDescription", row.description);
  set("dateAdded", dateAdded);
  return values;
}
