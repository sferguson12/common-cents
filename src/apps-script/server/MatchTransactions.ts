type MatchingPair = {
  manualTransactionId: string;
  counterpartTransactionId: string;
  manualDate: string;
  counterpartDate: string;
  manualDescription: string;
  counterpartDescription: string;
  account: string;
  amount: number;
  counterpartSource: string;
  checkNumber: string;
  fullDescription: string;
};

type MatchingDecision = {
  manualTransactionId: string;
  counterpartTransactionId: string;
  decision: "approve" | "reject";
};

type MatchingSearchResult = {
  status: "searched" | "failed";
  message: string;
  startDate: string;
  endDate: string;
  pairs: MatchingPair[];
};
type MatchingApplyResult = { status: "applied" | "failed" | "partial"; message: string };
type MatchingMetadataValue =
  | string
  | number
  | boolean
  | null
  | MatchingMetadataValue[]
  | { [property: string]: MatchingMetadataValue };
type MatchingMetadata = Record<string, MatchingMetadataValue>;
type MatchingRow = {
  row: number;
  date: string;
  description: string;
  amount: number;
  account: string;
  accountId: string;
  transactionId: string;
  source: string;
  sourceTransactionId: string;
  institution: string;
  checkNumber: string;
  fullDescription: string;
  metadata: MatchingMetadata;
};

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showTransactionMatchingDialog(): void {
  showDialogOrInitializationRequired_("TransactionMatchingDialog", "Match Transactions", 900, 700);
}

// oxlint-disable-next-line no-unused-vars -- Called from the transaction matching dialog.
function getMatchingDateRange(): number {
  return matchingDays_(getSettingValue(SettingName.MatchingDateRange));
}

// oxlint-disable-next-line no-unused-vars -- Called from the transaction matching dialog.
function getUnmatchedTransactionCount(): number {
  const tabs = resolveTabLayout_(SpreadsheetApp.getActiveSpreadsheet(), [
    { id: "transactions", columns: ["source", "metadata"] },
  ]);
  return readMatchingRows_(tabs.transactions, ["source", "metadata"]).filter(
    (row) => row.source === "Manual" && row.metadata.flaggedForMatching === true,
  ).length;
}

// oxlint-disable-next-line no-unused-vars -- Called from the transaction matching dialog.
function searchTransactionMatches(days: number): MatchingSearchResult {
  try {
    const currentDays = matchingDays_(getSettingValue(SettingName.MatchingDateRange));
    const selectedDays = matchingDays_(days);
    if (selectedDays !== currentDays) {
      setSettingValue(SettingName.MatchingDateRange, selectedDays);
      SpreadsheetApp.flush();
    }
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const today = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
    const startDate = shiftMatchingDate_(today, -selectedDays);
    const endDate = shiftMatchingDate_(today, selectedDays);
    const tabs = resolveTabLayout_(spreadsheet, [
      {
        id: "transactions",
        columns: [
          "date",
          "description",
          "amount",
          "account",
          "accountId",
          "transactionId",
          "source",
          "sourceTransactionId",
          "institution",
          "checkNumber",
          "fullDescription",
          "metadata",
        ],
      },
    ]);
    const rows = readMatchingRowsInRange_(tabs.transactions, startDate, endDate);
    return { status: "searched", message: "", startDate, endDate, pairs: findMatchingPairs_(rows) };
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Could not search for matches.",
      startDate: "",
      endDate: "",
      pairs: [],
    };
  }
}

// oxlint-disable-next-line no-unused-vars -- Called from the transaction matching dialog.
function applyTransactionMatchDecisions(
  startDate: string,
  endDate: string,
  decisions: MatchingDecision[],
): MatchingApplyResult {
  let writesStarted = false;
  try {
    validateMatchingDate_(startDate);
    validateMatchingDate_(endDate);
    if (startDate > endDate) throw new Error("The matching date range is invalid.");
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const tabs = resolveTabLayout_(spreadsheet, [
      {
        id: "transactions",
        columns: [
          "date",
          "description",
          "amount",
          "account",
          "accountId",
          "transactionId",
          "source",
          "sourceTransactionId",
          "institution",
          "checkNumber",
          "fullDescription",
          "metadata",
        ],
      },
    ]);
    const tab = tabs.transactions;
    const rows = readMatchingRowsInRange_(tab, startDate, endDate);
    const pairs = findMatchingPairs_(rows);
    validateMatchingDecisions_(pairs, decisions);

    const rowsById = new Map(rows.map((row) => [row.transactionId, row]));
    const approvals = decisions.filter((decision) => decision.decision === "approve");
    const manualRows = new Map<string, MatchingRow>();
    const deleteRows: number[] = [];
    const rejectedIdsByManual = new Map<string, string[]>();
    for (const decision of decisions) {
      const manual = rowsById.get(decision.manualTransactionId)!;
      manualRows.set(manual.transactionId, manual);
      if (decision.decision === "approve") {
        const counterpart = rowsById.get(decision.counterpartTransactionId)!;
        deleteRows.push(counterpart.row);
      } else {
        const rejected = rejectedIdsByManual.get(manual.transactionId) ?? [];
        rejected.push(decision.counterpartTransactionId);
        rejectedIdsByManual.set(manual.transactionId, rejected);
      }
    }
    const counterparts = new Map(
      approvals.map((approval) => [
        approval.manualTransactionId,
        rowsById.get(approval.counterpartTransactionId)!,
      ]),
    );
    for (const manual of manualRows.values()) {
      const copied = counterparts.get(manual.transactionId);
      const metadata = { ...manual.metadata };
      if (copied) {
        delete metadata.flaggedForMatching;
        delete metadata.rejectedTransactionIds;
      } else {
        const existingRejectedIds = Array.isArray(metadata.rejectedTransactionIds)
          ? metadata.rejectedTransactionIds.filter((id): id is string => typeof id === "string")
          : [];
        const rejectedIds = [
          ...existingRejectedIds,
          ...(rejectedIdsByManual.get(manual.transactionId) ?? []),
        ];
        if (rejectedIds.length) metadata.rejectedTransactionIds = rejectedIds;
      }
      if (copied) {
        writesStarted = true;
        for (const id of [
          "source",
          "sourceTransactionId",
          "institution",
          "checkNumber",
          "fullDescription",
        ]) {
          writeMatchingCell_(tab, manual.row, id, copied[id as keyof MatchingRow] as string);
        }
      }
      writesStarted = true;
      writeMatchingCell_(
        tab,
        manual.row,
        "metadata",
        Object.keys(metadata).length ? JSON.stringify(metadata) : "",
      );
    }
    deleteRows.sort((left, right) => right - left).forEach((row) => tab.sheet.deleteRow(row));
    SpreadsheetApp.flush();
    return { status: "applied", message: "Transaction decisions applied." };
  } catch (error) {
    return {
      status: writesStarted ? "partial" : "failed",
      message: writesStarted
        ? "Some changes may have been applied. Review Transactions before continuing."
        : error instanceof Error
          ? error.message
          : "Could not apply transaction decisions.",
    };
  }
}

function matchingDays_(value: SettingValue): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error("Matching Date Range must be a whole number of zero or more days.");
  }
  return value;
}

function shiftMatchingDate_(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function validateMatchingDate_(value: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("The matching date range is invalid.");
  const [year, month, day] = value.split("-").map(Number);
  if (shiftMatchingDate_(value, 0) !== value || month < 1 || day < 1 || year < 1) {
    throw new Error("The matching date range is invalid.");
  }
}

function readMatchingRows_(tab: ResolvedTabLayoutTab, columnIds: string[]): MatchingRow[] {
  const count = Math.max(0, tab.sheet.getLastRow() - 1);
  const columns = Object.fromEntries(
    columnIds.map((id) => [
      id,
      count
        ? tab.sheet
            .getRange(2, tab.columns[id], count, 1)
            .getValues()
            .map(([value]) => value)
        : [],
    ]),
  );
  const timezone = count ? SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone() : "";
  return Array.from({ length: count }, (_, index) => {
    const values = Object.fromEntries(columnIds.map((id) => [id, columns[id][index]]));
    return matchingRowFromValues_(values, index + 2, timezone);
  });
}

function readMatchingRowsInRange_(
  tab: ResolvedTabLayoutTab,
  startDate: string,
  endDate: string,
): MatchingRow[] {
  const count = Math.max(0, tab.sheet.getLastRow() - 1);
  if (!count) return [];
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const dates = tab.sheet
    .getRange(2, tab.columns.date, count, 1)
    .getValues()
    .map(([value]) => matchingDateValue_(value, timezone));
  const rowIndexes = dates.flatMap((date, index) =>
    date >= startDate && date <= endDate ? [index] : [],
  );
  return rowIndexes.map((index) => {
    const values = Object.fromEntries(
      Object.keys(tab.columns).map((id) => [
        id,
        tab.sheet.getRange(index + 2, tab.columns[id]).getValues()[0][0],
      ]),
    );
    return matchingRowFromValues_(values, index + 2, timezone);
  });
}

function matchingRowFromValues_(
  values: Record<string, string | number | boolean | Date>,
  row: number,
  timezone: string,
): MatchingRow {
  return {
    row,
    date: matchingDateValue_(values.date, timezone),
    description: String(values.description ?? ""),
    amount: typeof values.amount === "number" ? values.amount : Number.NaN,
    account: String(values.account ?? ""),
    accountId: String(values.accountId ?? ""),
    transactionId: String(values.transactionId ?? ""),
    source: String(values.source ?? ""),
    sourceTransactionId: String(values.sourceTransactionId ?? ""),
    institution: String(values.institution ?? ""),
    checkNumber: String(values.checkNumber ?? ""),
    fullDescription: String(values.fullDescription ?? ""),
    metadata: parseMatchingMetadata_(values.metadata),
  };
}

function matchingDateValue_(value: string | number | boolean | Date, timezone: string): string {
  return value instanceof Date
    ? Utilities.formatDate(value, timezone, "yyyy-MM-dd")
    : String(value ?? "");
}

function parseMatchingMetadata_(value: string | number | boolean | Date): MatchingMetadata {
  if (typeof value !== "string" || value === "") return {};
  const parsed = JSON.parse(value) as MatchingMetadata;
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

function findMatchingPairs_(rows: MatchingRow[]): MatchingPair[] {
  const manualRows = rows.filter(
    (row) => row.source === "Manual" && row.metadata.flaggedForMatching === true,
  );
  const counterparts = rows.filter((row) => row.source !== "Manual");
  const pairs: MatchingPair[] = [];
  for (const manual of manualRows) {
    const rejectedIds = Array.isArray(manual.metadata.rejectedTransactionIds)
      ? manual.metadata.rejectedTransactionIds
      : [];
    for (const counterpart of counterparts) {
      if (
        manual.transactionId === counterpart.transactionId ||
        manual.accountId !== counterpart.accountId ||
        !Number.isFinite(manual.amount) ||
        manual.amount !== counterpart.amount ||
        rejectedIds.includes(counterpart.transactionId)
      )
        continue;
      pairs.push({
        manualTransactionId: manual.transactionId,
        counterpartTransactionId: counterpart.transactionId,
        manualDate: manual.date,
        counterpartDate: counterpart.date,
        manualDescription: manual.description,
        counterpartDescription: counterpart.description,
        account: manual.account,
        amount: manual.amount,
        counterpartSource: counterpart.source,
        checkNumber: counterpart.checkNumber,
        fullDescription: counterpart.fullDescription,
      });
    }
  }
  return pairs;
}

function validateMatchingDecisions_(pairs: MatchingPair[], decisions: MatchingDecision[]): void {
  if (!Array.isArray(decisions)) throw new Error("Review every offered match before applying.");
  const pairKeys = new Set(
    pairs.map((pair) => `${pair.manualTransactionId}\u0000${pair.counterpartTransactionId}`),
  );
  const decisionKeys = new Set<string>();
  const approvedManual = new Set<string>();
  const approvedCounterpart = new Set<string>();
  for (const decision of decisions) {
    if (
      !decision ||
      typeof decision.manualTransactionId !== "string" ||
      decision.manualTransactionId === "" ||
      typeof decision.counterpartTransactionId !== "string" ||
      decision.counterpartTransactionId === "" ||
      !["approve", "reject"].includes(decision.decision)
    ) {
      throw new Error("A transaction decision is invalid.");
    }
    const key = `${decision.manualTransactionId}\u0000${decision.counterpartTransactionId}`;
    if (!pairKeys.has(key) || decisionKeys.has(key))
      throw new Error("The decision list no longer matches the search results.");
    decisionKeys.add(key);
    if (decision.decision === "approve") {
      if (
        approvedManual.has(decision.manualTransactionId) ||
        approvedCounterpart.has(decision.counterpartTransactionId)
      ) {
        throw new Error(
          "Approvals must use a different manual row and counterpart for each match.",
        );
      }
      approvedManual.add(decision.manualTransactionId);
      approvedCounterpart.add(decision.counterpartTransactionId);
    }
  }
  if (decisionKeys.size !== pairKeys.size)
    throw new Error("Review every offered match before applying.");
}

function writeMatchingCell_(
  tab: ResolvedTabLayoutTab,
  row: number,
  id: string,
  value: string,
): void {
  tab.sheet.getRange(row, tab.columns[id]).setValue(literalValue_(value));
}
