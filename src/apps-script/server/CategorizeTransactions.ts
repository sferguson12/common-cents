type CategorizationMatchType = "Contains" | "Starts With" | "Ends With" | "Exact Match";
type CategorizationCell = string | number | boolean | Date | null;
type CategorizationRule = {
  row: number;
  description: string;
  matchType: CategorizationMatchType;
  category: string;
  accountId: string;
  institution: string;
  minAmount: number | null;
  maxAmount: number | null;
  descriptionOverride: string;
};
type CategorizationTransaction = {
  row: number;
  description: CategorizationCell;
  category: CategorizationCell;
  amount: CategorizationCell;
  accountId: CategorizationCell;
  institution: CategorizationCell;
};
type CategorizationCellWrite = { row: number; value: string };
type CategorizationResult =
  | {
      status: "completed";
      message: string;
      scannedRows: number;
      categorizedTransactions: number;
      descriptionsReplaced: number;
    }
  | {
      status: "failed" | "partial";
      message: string;
      scannedRows: number;
      categorizedTransactions: number;
      descriptionsReplaced: number;
    };
type CategorizationProgress = {
  scannedRows: number;
  categorizedTransactions: number;
  descriptionsReplaced: number;
  writesStarted: boolean;
  affectedRows: number[];
};
type CategorizationWrites = {
  categoryWrites: CategorizationCellWrite[];
  descriptionWrites: CategorizationCellWrite[];
};

const CATEGORIZATION_RULES_TAB_ID = "categorization-rules";
const CATEGORIZATION_RULE_COLUMN_IDS = [
  "description",
  "matchType",
  "category",
  "account",
  "institution",
  "minAmount",
  "maxAmount",
  "descriptionOverride",
];
const CATEGORIZATION_TRANSACTION_COLUMN_IDS = [
  "description",
  "category",
  "amount",
  "accountId",
  "institution",
];

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showCategorizeTransactionsDialog(): void {
  showDialogOrInitializationRequired_(
    "CategorizeTransactions",
    "Categorize Transactions",
    480,
    260,
  );
}

// oxlint-disable-next-line no-unused-vars -- Called from the categorization dialog.
function categorizeTransactions(rowCount: number): CategorizationResult {
  const progress: CategorizationProgress = {
    scannedRows: 0,
    categorizedTransactions: 0,
    descriptionsReplaced: 0,
    writesStarted: false,
    affectedRows: [],
  };
  try {
    return runCategorization_(rowCount, progress);
  } catch (error) {
    return failedCategorization_(error, progress);
  }
}

function runCategorization_(
  rowCount: number,
  progress: CategorizationProgress,
): CategorizationResult {
  validateCategorizationRowCount_(rowCount);
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
  const tabs = resolveTabLayout_(spreadsheet, [
    { id: CATEGORIZATION_RULES_TAB_ID, columns: CATEGORIZATION_RULE_COLUMN_IDS },
    { id: "transactions", columns: CATEGORIZATION_TRANSACTION_COLUMN_IDS },
  ]);
  const rules = readCategorizationRulesForRun_(spreadsheet, tabs[CATEGORIZATION_RULES_TAB_ID]);
  if (rules.length === 0) {
    return completedCategorization_("No categorization rules are configured.", 0, 0, 0);
  }

  const transactionsTab = tabs.transactions;
  progress.scannedRows = Math.min(rowCount, Math.max(0, transactionsTab.sheet.getLastRow() - 1));
  if (progress.scannedRows === 0) {
    return completedCategorization_("No transaction rows were available to scan.", 0, 0, 0);
  }

  const writes = planCategorizationWrites_(
    readCategorizationTransactions_(transactionsTab, progress.scannedRows),
    rules,
  );
  progress.categorizedTransactions = writes.categoryWrites.length;
  progress.descriptionsReplaced = writes.descriptionWrites.length;
  if (progress.categorizedTransactions === 0) {
    return completedCategorization_(
      `Scanned ${progress.scannedRows} rows. No uncategorized transactions matched a rule.`,
      progress.scannedRows,
      0,
      0,
    );
  }

  writeCategorizationPlan_(transactionsTab, writes, progress);
  SpreadsheetApp.flush();
  return completedCategorization_(
    `Scanned ${progress.scannedRows} rows. Categorized ${progress.categorizedTransactions} transactions; replaced ${progress.descriptionsReplaced} descriptions.`,
    progress.scannedRows,
    progress.categorizedTransactions,
    progress.descriptionsReplaced,
  );
}

function validateCategorizationRowCount_(rowCount: number): void {
  if (typeof rowCount !== "number" || !Number.isInteger(rowCount) || rowCount < 1) {
    throw new Error("Rows to scan must be a positive whole number.");
  }
}

function readCategorizationRulesForRun_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  tab: ResolvedTabLayoutTab,
): CategorizationRule[] {
  const records = readCategorizationRules_(tab);
  if (records.length === 0) return [];
  const accountListNeeded = records.some((record) => !isBlankCategorizationCell_(record[3]));
  const accountIds = accountListNeeded
    ? readCategorizationAccountIds_(
        resolveTabLayout_(spreadsheet, [
          { id: "accounts", columns: ["sortedAccount", "sortedAccountId"] },
        ]).accounts,
      )
    : new Map<string, string>();
  return parseCategorizationRules_(records, accountIds);
}

function planCategorizationWrites_(
  transactions: CategorizationTransaction[],
  rules: CategorizationRule[],
): CategorizationWrites {
  const categoryWrites: CategorizationCellWrite[] = [];
  const descriptionWrites: CategorizationCellWrite[] = [];
  for (const transaction of transactions) {
    if (!isBlankCategorizationCell_(transaction.category)) continue;
    if (typeof transaction.description !== "string" || transaction.description === "") continue;
    const match = rules.find((rule) => categorizationRuleMatches_(rule, transaction));
    if (!match) continue;
    categoryWrites.push({ row: transaction.row, value: match.category });
    if (match.descriptionOverride !== "" && match.descriptionOverride !== transaction.description) {
      descriptionWrites.push({ row: transaction.row, value: match.descriptionOverride });
    }
  }
  return { categoryWrites, descriptionWrites };
}

function writeCategorizationPlan_(
  tab: ResolvedTabLayoutTab,
  writes: CategorizationWrites,
  progress: CategorizationProgress,
): void {
  writeCategorizationColumn_(tab, tab.columns.description, writes.descriptionWrites, progress);
  writeCategorizationColumn_(tab, tab.columns.category, writes.categoryWrites, progress);
}

function writeCategorizationColumn_(
  tab: ResolvedTabLayoutTab,
  column: number,
  writes: CategorizationCellWrite[],
  progress: CategorizationProgress,
): void {
  for (const run of categorizationWriteRuns_(writes)) {
    progress.affectedRows.push(...run.map(({ row }) => row));
    progress.writesStarted = true;
    tab.sheet
      .getRange(run[0].row, column, run.length, 1)
      .setValues(run.map(({ value }) => [literalValue_(value)]));
  }
}

function failedCategorization_(
  error: unknown,
  progress: CategorizationProgress,
): CategorizationResult {
  return {
    status: progress.writesStarted ? "partial" : "failed",
    message: progress.writesStarted
      ? `Some changes may have been applied. Review Transactions rows ${categorizationRowRanges_(progress.affectedRows)} before continuing.`
      : error instanceof Error
        ? error.message
        : "Could not categorize transactions.",
    scannedRows: progress.scannedRows,
    categorizedTransactions: progress.categorizedTransactions,
    descriptionsReplaced: progress.descriptionsReplaced,
  };
}

function readCategorizationRules_(tab: ResolvedTabLayoutTab): CategorizationCell[][] {
  const rowCount = Math.max(0, tab.sheet.getLastRow() - 1);
  if (rowCount === 0) return [];
  const columns = CATEGORIZATION_RULE_COLUMN_IDS.map((id) =>
    tab.sheet
      .getRange(2, tab.columns[id], rowCount, 1)
      .getValues()
      .map(([value]) => value as CategorizationCell),
  );
  return Array.from({ length: rowCount }, (_, index) => columns.map((column) => column[index]));
}

function readCategorizationAccountIds_(tab: ResolvedTabLayoutTab): Map<string, string> {
  const rowCount = Math.max(0, tab.sheet.getLastRow() - 1);
  if (rowCount === 0) return new Map();
  const labels = tab.sheet
    .getRange(2, tab.columns.sortedAccount, rowCount, 1)
    .getValues()
    .map(([value]) => value as CategorizationCell);
  const ids = tab.sheet
    .getRange(2, tab.columns.sortedAccountId, rowCount, 1)
    .getValues()
    .map(([value]) => value as CategorizationCell);
  const result = new Map<string, string>();
  labels.forEach((label, index) => {
    if (typeof label === "string" && label !== "" && typeof ids[index] === "string")
      result.set(label, ids[index] as string);
  });
  return result;
}

function parseCategorizationRules_(
  records: CategorizationCell[][],
  accountIds: Map<string, string>,
): CategorizationRule[] {
  const rules: CategorizationRule[] = [];
  records.forEach((record, index) => {
    if (record.every(isBlankCategorizationCell_)) return;
    const row = index + 2;
    const description = categorizationRuleText_(record[0], row, "Description", true);
    const matchValue = categorizationRuleText_(record[1], row, "Match Type", false);
    const matchType = matchValue === "" ? "Contains" : matchValue;
    if (
      matchType !== "Contains" &&
      matchType !== "Starts With" &&
      matchType !== "Ends With" &&
      matchType !== "Exact Match"
    ) {
      throw new Error(`Rule row ${row}: Match Type is unsupported.`);
    }
    const category = categorizationRuleText_(record[2], row, "Category", true);
    const accountLabel = categorizationRuleText_(record[3], row, "Account", false);
    const institution = categorizationRuleText_(record[4], row, "Institution", false);
    const minAmount = categorizationRuleAmount_(record[5], row, "Min Amount");
    const maxAmount = categorizationRuleAmount_(record[6], row, "Max Amount");
    if (minAmount !== null && maxAmount !== null && minAmount > maxAmount) {
      throw new Error(`Rule row ${row}: Min Amount must not exceed Max Amount.`);
    }
    const descriptionOverride = categorizationRuleText_(
      record[7],
      row,
      "Description Override",
      false,
    );
    const accountId = accountLabel === "" ? "" : accountIds.get(accountLabel);
    if (accountLabel !== "" && !accountId) {
      throw new Error(`Rule row ${row}: Account is not in the current account list.`);
    }
    rules.push({
      row,
      description,
      matchType,
      category,
      accountId: accountId ?? "",
      institution,
      minAmount,
      maxAmount,
      descriptionOverride,
    });
  });
  return rules;
}

function categorizationRuleText_(
  value: CategorizationCell,
  row: number,
  field: string,
  required: boolean,
): string {
  if (value === "" || value === null) {
    if (required) throw new Error(`Rule row ${row}: ${field} is required.`);
    return "";
  }
  if (typeof value !== "string") throw new Error(`Rule row ${row}: ${field} must be text.`);
  if (required && value === "") throw new Error(`Rule row ${row}: ${field} is required.`);
  return value;
}

function categorizationRuleAmount_(
  value: CategorizationCell,
  row: number,
  field: string,
): number | null {
  if (value === "" || value === null) return null;
  if (typeof value !== "number" || !isFiniteNumber_(value)) {
    throw new Error(`Rule row ${row}: ${field} must be a number.`);
  }
  return value;
}

function categorizationRuleMatches_(
  rule: CategorizationRule,
  transaction: CategorizationTransaction,
): boolean {
  if (typeof transaction.description !== "string") return false;
  const descriptionMatches =
    rule.matchType === "Contains"
      ? transaction.description.includes(rule.description)
      : rule.matchType === "Starts With"
        ? transaction.description.startsWith(rule.description)
        : rule.matchType === "Ends With"
          ? transaction.description.endsWith(rule.description)
          : transaction.description === rule.description;
  if (!descriptionMatches) return false;
  if (rule.accountId !== "" && transaction.accountId !== rule.accountId) return false;
  if (rule.institution !== "" && transaction.institution !== rule.institution) return false;
  if (rule.minAmount !== null || rule.maxAmount !== null) {
    if (typeof transaction.amount !== "number" || !isFiniteNumber_(transaction.amount))
      return false;
    if (rule.minAmount !== null && transaction.amount < rule.minAmount) return false;
    if (rule.maxAmount !== null && transaction.amount > rule.maxAmount) return false;
  }
  return true;
}

function readCategorizationTransactions_(
  tab: ResolvedTabLayoutTab,
  rowCount: number,
): CategorizationTransaction[] {
  const columns = CATEGORIZATION_TRANSACTION_COLUMN_IDS.map((id) =>
    tab.sheet
      .getRange(2, tab.columns[id], rowCount, 1)
      .getValues()
      .map(([value]) => value as CategorizationCell),
  );
  return Array.from({ length: rowCount }, (_, index) => ({
    row: index + 2,
    description: columns[0][index],
    category: columns[1][index],
    amount: columns[2][index],
    accountId: columns[3][index],
    institution: columns[4][index],
  }));
}

function isBlankCategorizationCell_(value: CategorizationCell): boolean {
  return value === "" || value === null;
}

function categorizationWriteRuns_(writes: CategorizationCellWrite[]): CategorizationCellWrite[][] {
  const ordered = [...writes].sort((left, right) => left.row - right.row);
  const runs: CategorizationCellWrite[][] = [];
  for (const write of ordered) {
    const previous = runs[runs.length - 1];
    if (previous && write.row === previous[previous.length - 1].row + 1) previous.push(write);
    else runs.push([write]);
  }
  return runs;
}

function categorizationRowRanges_(rows: number[]): string {
  const ordered = [...new Set(rows)].sort((left, right) => left - right);
  const ranges: string[] = [];
  let start = ordered[0];
  let end = start;
  for (const row of ordered.slice(1)) {
    if (row === end + 1) end = row;
    else {
      ranges.push(start === end ? `${start}` : `${start}-${end}`);
      start = row;
      end = row;
    }
  }
  if (ordered.length) ranges.push(start === end ? `${start}` : `${start}-${end}`);
  return ranges.join(", ");
}

function completedCategorization_(
  message: string,
  scannedRows: number,
  categorizedTransactions: number,
  descriptionsReplaced: number,
): CategorizationResult {
  return {
    status: "completed",
    message,
    scannedRows,
    categorizedTransactions,
    descriptionsReplaced,
  };
}
