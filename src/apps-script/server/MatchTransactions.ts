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
type MatchingOfferIds = {
  manualTransactionId: string;
  counterpartTransactionId: string;
};
type MatchingManualRowRecord = { transactionId: string; row: number; metadata: string };
type MatchingCounterpartRowRecord = {
  transactionId: string;
  row: number;
  source: string;
  sourceTransactionId: string;
  checkNumber: string;
  fullDescription: string;
  statementDate: string;
};
type MatchingApplyRequest = {
  offers: MatchingOfferIds[];
  manualRows: MatchingManualRowRecord[];
  counterpartRows: MatchingCounterpartRowRecord[];
  decisions: MatchingDecision[];
};

type MatchingSearchResult = {
  status: "searched" | "failed";
  message: string;
  startDate: string;
  endDate: string;
  pairs: MatchingPair[];
  manualRows: MatchingManualRowRecord[];
  counterpartRows: MatchingCounterpartRowRecord[];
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
  checkNumber: string;
  fullDescription: string;
  statementDate: string;
  metadata: MatchingMetadata;
  metadataJson: string;
};
type PreparedMatchingManualRow = MatchingManualRowRecord & {
  metadataValue: MatchingMetadata;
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
          "checkNumber",
          "fullDescription",
          "metadata",
          "statementDate",
        ],
      },
    ]);
    const rows = readMatchingRowsInRange_(tabs.transactions, startDate, endDate);
    const pairs = findMatchingPairs_(rows);
    const rowsById = new Map(rows.map((row) => [row.transactionId, row]));
    const manualRows = new Map<string, MatchingManualRowRecord>();
    const counterpartRows = new Map<string, MatchingCounterpartRowRecord>();
    for (const pair of pairs) {
      const manual = rowsById.get(pair.manualTransactionId)!;
      const counterpart = rowsById.get(pair.counterpartTransactionId)!;
      manualRows.set(manual.transactionId, {
        transactionId: manual.transactionId,
        row: manual.row,
        metadata: manual.metadataJson,
      });
      counterpartRows.set(counterpart.transactionId, {
        transactionId: counterpart.transactionId,
        row: counterpart.row,
        source: counterpart.source,
        sourceTransactionId: counterpart.sourceTransactionId,
        checkNumber: counterpart.checkNumber,
        fullDescription: counterpart.fullDescription,
        statementDate: counterpart.statementDate,
      });
    }
    return {
      status: "searched",
      message: "",
      startDate,
      endDate,
      pairs,
      manualRows: Array.from(manualRows.values()),
      counterpartRows: Array.from(counterpartRows.values()),
    };
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Could not search for matches.",
      startDate: "",
      endDate: "",
      pairs: [],
      manualRows: [],
      counterpartRows: [],
    };
  }
}

// oxlint-disable-next-line no-unused-vars -- Called from the transaction matching dialog.
function applyTransactionMatchDecisions(review: MatchingApplyRequest): MatchingApplyResult {
  let writesStarted = false;
  try {
    const validated = validateMatchingReview_(review);
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const tabs = resolveTabLayout_(spreadsheet, [
      {
        id: "transactions",
        columns: [
          "source",
          "sourceTransactionId",
          "checkNumber",
          "fullDescription",
          "metadata",
          "statementDate",
        ],
      },
    ]);
    const tab = tabs.transactions;
    const approvals = review.decisions.filter((decision) => decision.decision === "approve");
    const manualRows = new Map<string, PreparedMatchingManualRow>();
    const deleteRows: number[] = [];
    const rejectedIdsByManual = new Map<string, string[]>();
    for (const decision of review.decisions) {
      const manual = validated.manualRows.get(decision.manualTransactionId)!;
      manualRows.set(manual.transactionId, manual);
      if (decision.decision === "approve") {
        const counterpart = validated.counterpartRows.get(decision.counterpartTransactionId)!;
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
        validated.counterpartRows.get(approval.counterpartTransactionId)!,
      ]),
    );
    const statementDates = new Map(
      Array.from(counterparts, ([manualId, counterpart]) => [
        manualId,
        counterpart.statementDate ? matchingDateSerial_(counterpart.statementDate) : "",
      ]),
    );
    for (const manual of manualRows.values()) {
      const copied = counterparts.get(manual.transactionId);
      const metadata = { ...manual.metadataValue };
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
        writeMatchingCell_(tab, manual.row, "source", copied.source);
        writeMatchingCell_(tab, manual.row, "sourceTransactionId", copied.sourceTransactionId);
        writeMatchingCell_(tab, manual.row, "checkNumber", copied.checkNumber);
        writeMatchingCell_(tab, manual.row, "fullDescription", copied.fullDescription);
        writeMatchingCell_(
          tab,
          manual.row,
          "statementDate",
          statementDates.get(manual.transactionId)!,
        );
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
  if (!rowIndexes.length) return [];

  const groups: { start: number; indexes: number[] }[] = [];
  for (const index of rowIndexes) {
    const group = groups[groups.length - 1];
    if (group && index === group.indexes[group.indexes.length - 1] + 1) {
      group.indexes.push(index);
    } else {
      groups.push({ start: index, indexes: [index] });
    }
  }

  const detailColumnIds = [
    "description",
    "amount",
    "account",
    "accountId",
    "transactionId",
    "source",
    "sourceTransactionId",
    "checkNumber",
    "fullDescription",
    "metadata",
    "statementDate",
  ];
  const rows: MatchingRow[] = [];
  for (const group of groups) {
    const columns = Object.fromEntries(
      detailColumnIds.map((id) => [
        id,
        tab.sheet
          .getRange(group.start + 2, tab.columns[id], group.indexes.length, 1)
          .getValues()
          .map(([value]) => value),
      ]),
    );
    group.indexes.forEach((index, groupIndex) => {
      const values = Object.fromEntries(detailColumnIds.map((id) => [id, columns[id][groupIndex]]));
      rows.push({
        ...matchingRowFromValues_(values, index + 2, timezone),
        date: dates[index],
      });
    });
  }
  return rows;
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
    checkNumber: String(values.checkNumber ?? ""),
    fullDescription: String(values.fullDescription ?? ""),
    statementDate: matchingDateValue_(values.statementDate, timezone),
    metadata: parseMatchingMetadata_(values.metadata),
    metadataJson: typeof values.metadata === "string" ? values.metadata : "",
  };
}

function matchingDateSerial_(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("The transaction review is invalid.");
  const [, yearText, monthText, dayText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  if (
    date.getUTCFullYear() !== Number(yearText) ||
    date.getUTCMonth() !== Number(monthText) - 1 ||
    date.getUTCDate() !== Number(dayText)
  )
    throw new Error("The transaction review is invalid.");
  return (date.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000;
}

function matchingDateValue_(value: string | number | boolean | Date, timezone: string): string {
  if (value instanceof Date) return Utilities.formatDate(value, timezone, "yyyy-MM-dd");
  if (typeof value === "number") {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86_400_000);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
  }
  return String(value ?? "");
}

function parseMatchingMetadata_(value: string | number | boolean | Date): MatchingMetadata {
  if (!isNonEmptyString_(value)) return {};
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
        !isFiniteNumber_(manual.amount) ||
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

function validateMatchingReview_(review: MatchingApplyRequest): {
  manualRows: Map<string, PreparedMatchingManualRow>;
  counterpartRows: Map<string, MatchingCounterpartRowRecord>;
} {
  if (
    !review ||
    typeof review !== "object" ||
    !Array.isArray(review.offers) ||
    !Array.isArray(review.manualRows) ||
    !Array.isArray(review.counterpartRows) ||
    !Array.isArray(review.decisions)
  ) {
    throw new Error("The transaction review is invalid.");
  }

  const manualRows = new Map<string, PreparedMatchingManualRow>();
  for (const row of review.manualRows) {
    if (
      !row ||
      !isNonEmptyString_(row.transactionId) ||
      !Number.isInteger(row.row) ||
      row.row < 2 ||
      typeof row.metadata !== "string" ||
      manualRows.has(row.transactionId)
    ) {
      throw new Error("The transaction review is invalid.");
    }
    manualRows.set(row.transactionId, {
      ...row,
      metadataValue: parseMatchingMetadata_(row.metadata),
    });
  }

  const counterpartRows = new Map<string, MatchingCounterpartRowRecord>();
  for (const row of review.counterpartRows) {
    if (
      !row ||
      !isNonEmptyString_(row.transactionId) ||
      !Number.isInteger(row.row) ||
      row.row < 2 ||
      typeof row.source !== "string" ||
      typeof row.sourceTransactionId !== "string" ||
      typeof row.checkNumber !== "string" ||
      typeof row.fullDescription !== "string" ||
      typeof row.statementDate !== "string" ||
      counterpartRows.has(row.transactionId)
    ) {
      throw new Error("The transaction review is invalid.");
    }
    counterpartRows.set(row.transactionId, row);
  }

  const pairKeys = new Set<string>();
  const offeredManualIds = new Set<string>();
  const offeredCounterpartIds = new Set<string>();
  for (const offer of review.offers) {
    if (
      !offer ||
      !isNonEmptyString_(offer.manualTransactionId) ||
      !isNonEmptyString_(offer.counterpartTransactionId) ||
      offer.manualTransactionId === offer.counterpartTransactionId ||
      !manualRows.has(offer.manualTransactionId) ||
      !counterpartRows.has(offer.counterpartTransactionId)
    ) {
      throw new Error("The transaction review is invalid.");
    }
    const key = `${offer.manualTransactionId}\u0000${offer.counterpartTransactionId}`;
    if (pairKeys.has(key)) throw new Error("The transaction review is invalid.");
    pairKeys.add(key);
    offeredManualIds.add(offer.manualTransactionId);
    offeredCounterpartIds.add(offer.counterpartTransactionId);
  }
  if (
    offeredManualIds.size !== manualRows.size ||
    offeredCounterpartIds.size !== counterpartRows.size
  ) {
    throw new Error("The transaction review is invalid.");
  }

  validateMatchingDecisions_(review.offers, review.decisions);
  return { manualRows, counterpartRows };
}

function validateMatchingDecisions_(
  offers: MatchingOfferIds[],
  decisions: MatchingDecision[],
): void {
  const pairKeys = new Set(
    offers.map((offer) => `${offer.manualTransactionId}\u0000${offer.counterpartTransactionId}`),
  );
  const decisionKeys = new Set<string>();
  const approvedManual = new Set<string>();
  const approvedCounterpart = new Set<string>();
  for (const decision of decisions) {
    if (
      !decision ||
      !isNonEmptyString_(decision.manualTransactionId) ||
      !isNonEmptyString_(decision.counterpartTransactionId) ||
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
    throw new Error("Every offered match needs exactly one decision.");
}

function writeMatchingCell_(
  tab: ResolvedTabLayoutTab,
  row: number,
  id: string,
  value: string | number,
): void {
  tab.sheet
    .getRange(row, tab.columns[id])
    .setValue(typeof value === "string" ? literalValue_(value) : value);
}
