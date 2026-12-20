type PlaidBatchList = {
  historyStatus: "loading" | "complete" | "unknown";
  syncError: "retryable" | "item_login_required" | null;
  batches: Array<{ batchId: string; accountId: string; syncedAt: string; expiresAt: string }>;
};
type PlaidStagedBatch = {
  batchId: string;
  accountId: string;
  changes: Array<{
    kind: "added" | "modified";
    changeId: string;
    transactionId: string;
    postedDate: string;
    plaidAmount: number;
    isoCurrencyCode: string | null;
    unofficialCurrencyCode: string | null;
    name: string;
    merchantName: string | null;
    originalDescription: string | null;
    checkNumber: string | null;
  }>;
};
type PlaidImportAccount = {
  accountId: string;
  name: string;
  institution: string;
  accountNumber: unknown;
};
type PlaidImportBatchOption = {
  itemId: string;
  batchId: string;
  accountId: string;
  institutionName: string;
  accountLabel: string;
  syncedAt: string;
  mapped: boolean;
};
type PlaidBulkImportAccount = {
  itemId: string;
  accountId: string;
  institutionName: string;
  accountLabel: string;
  mapped: boolean;
  transactionBatches: Array<{ batchId: string; syncedAt: string }>;
  pendingBalanceCount: number;
};
type PlaidTransactionReview = {
  accountLabel: string;
  mapped: boolean;
  changes: PlaidStagedBatch["changes"];
  message: string;
};

const PLAID_TRANSACTION_FIELDS = [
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
function showPlaidTransactionImportDialog(): void {
  showDialogOrInitializationRequired_(
    "PlaidTransactionImport",
    "Import Plaid Transactions",
    760,
    560,
  );
}

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showPlaidTransactionImportAllDialog(): void {
  showDialogOrInitializationRequired_(
    "PlaidTransactionImportAll",
    "Import All Plaid Transactions",
    760,
    700,
  );
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getPlaidTransactionImportOptions(): {
  batches: PlaidImportBatchOption[];
  message: string;
  success: boolean;
} {
  try {
    const itemResponse = plaidTransactionApiFetch_("GET", "/plaid/items");
    if (itemResponse.getResponseCode() !== HttpStatus.Ok)
      throw new Error("Could not load linked institutions.");
    const items = (
      JSON.parse(itemResponse.getContentText()) as {
        items: Array<{ itemId: string; institutionName: string | null }>;
      }
    ).items;
    const mapped = readPlaidAccountMappings_();
    const batches: PlaidImportBatchOption[] = [];
    for (const item of items) {
      const response = plaidTransactionApiFetch_("POST", "/plaid/transactions/batches", {
        itemId: item.itemId,
      });
      if (response.getResponseCode() !== HttpStatus.Ok)
        throw new Error("Could not load staged transactions.");
      const list = JSON.parse(response.getContentText()) as PlaidBatchList;
      const unmappedBatches = list.batches.filter(
        (batch) =>
          !mapped.some(
            (value) => value.itemId === item.itemId && value.plaidAccountId === batch.accountId,
          ),
      );
      let plaidLabels: Array<{ accountId: string; name: string; mask: string | null }> = [];
      if (unmappedBatches.length > 0) {
        try {
          const labelsResponse = plaidTransactionApiFetch_("POST", "/plaid/items/accounts", {
            itemId: item.itemId,
          });
          if (labelsResponse.getResponseCode() === HttpStatus.Ok) {
            plaidLabels = (
              JSON.parse(labelsResponse.getContentText()) as {
                accounts: Array<{ accountId: string; name: string; mask: string | null }>;
              }
            ).accounts;
          }
        } catch {
          plaidLabels = [];
        }
      }
      for (const batch of list.batches) {
        const account = mapped.find(
          (value) => value.itemId === item.itemId && value.plaidAccountId === batch.accountId,
        );
        batches.push({
          itemId: item.itemId,
          batchId: batch.batchId,
          accountId: batch.accountId,
          institutionName: item.institutionName ?? "Linked institution",
          accountLabel: account
            ? `${account.name} — ${account.institution}`
            : (() => {
                const label = plaidLabels.find((value) => value.accountId === batch.accountId);
                return label
                  ? `${label.name}${label.mask ? ` ${label.mask}` : ""}`
                  : `Unmapped account ${batch.accountId}`;
              })(),
          syncedAt: batch.syncedAt,
          mapped: account !== undefined,
        });
      }
    }
    return {
      batches,
      message: batches.length
        ? "Select a batch to review and import."
        : "No posted transactions are waiting to import.",
      success: true,
    };
  } catch (error) {
    return {
      batches: [],
      message: error instanceof Error ? error.message : "Could not load staged Plaid transactions.",
      success: false,
    };
  }
}

// oxlint-disable-next-line no-unused-vars -- Called by the all-account import dialog.
function getPlaidTransactionImportAllOptions(): { accounts: PlaidBulkImportAccount[] } {
  const itemResponse = plaidTransactionApiFetch_("GET", "/plaid/items");
  if (itemResponse.getResponseCode() !== HttpStatus.Ok)
    throw new Error("Could not load linked institutions.");
  const items = (
    JSON.parse(itemResponse.getContentText()) as {
      items: Array<{ itemId: string; institutionName: string | null }>;
    }
  ).items;
  const mappings = readPlaidAccountMappings_();
  const groups = new Map<string, PlaidBulkImportAccount>();
  const ensureAccount = (
    itemId: string,
    accountId: string,
    institutionName: string,
  ): PlaidBulkImportAccount => {
    const key = `${itemId}\n${accountId}`;
    let account = groups.get(key);
    if (!account) {
      const mapping = mappings.find(
        (value) => value.itemId === itemId && value.plaidAccountId === accountId,
      );
      account = {
        itemId,
        accountId,
        institutionName,
        accountLabel: mapping
          ? `${mapping.name} — ${mapping.institution}`
          : `Unmapped account ${accountId}`,
        mapped: mapping !== undefined,
        transactionBatches: [],
        pendingBalanceCount: 0,
      };
      groups.set(key, account);
    }
    return account;
  };
  for (const item of items) {
    const response = plaidTransactionApiFetch_("POST", "/plaid/transactions/batches", {
      itemId: item.itemId,
    });
    if (response.getResponseCode() !== HttpStatus.Ok)
      throw new Error("Could not load staged transactions.");
    const batches = (JSON.parse(response.getContentText()) as PlaidBatchList).batches;
    for (const batch of batches)
      ensureAccount(
        item.itemId,
        batch.accountId,
        item.institutionName ?? "Linked institution",
      ).transactionBatches.push({ batchId: batch.batchId, syncedAt: batch.syncedAt });
  }
  const balancesResponse = plaidTransactionApiFetch_("GET", "/plaid/balances/batches");
  if (balancesResponse.getResponseCode() !== HttpStatus.Ok)
    throw new Error("Could not load staged balances.");
  const balanceBatches = (
    JSON.parse(balancesResponse.getContentText()) as { batches: PlaidBalanceBatch[] }
  ).batches;
  for (const batch of balanceBatches) {
    const institutionName =
      items.find((item) => item.itemId === batch.itemId)?.institutionName ?? "Linked institution";
    ensureAccount(batch.itemId, batch.accountId, institutionName).pendingBalanceCount += 1;
  }
  const labelsByItem = new Map<
    string,
    Array<{ accountId: string; name: string; mask: string | null }>
  >();
  for (const account of groups.values()) {
    if (account.mapped || labelsByItem.has(account.itemId)) continue;
    try {
      const response = plaidTransactionApiFetch_("POST", "/plaid/items/accounts", {
        itemId: account.itemId,
      });
      if (response.getResponseCode() === HttpStatus.Ok) {
        labelsByItem.set(
          account.itemId,
          (
            JSON.parse(response.getContentText()) as {
              accounts: Array<{ accountId: string; name: string; mask: string | null }>;
            }
          ).accounts,
        );
      }
    } catch {
      // Labels only improve the unmapped account display; IDs remain a useful fallback.
    }
    if (!labelsByItem.has(account.itemId)) labelsByItem.set(account.itemId, []);
  }
  for (const account of groups.values()) {
    if (!account.mapped) {
      const label = labelsByItem
        .get(account.itemId)
        ?.find((value) => value.accountId === account.accountId);
      account.accountLabel = label
        ? `${label.name}${label.mask ? ` ${label.mask}` : ""}`
        : `Unmapped account ${account.accountId}`;
    }
  }
  return { accounts: [...groups.values()] };
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getPlaidTransactionBatchReview(itemId: string, batchId: string): PlaidTransactionReview {
  const response = plaidTransactionApiFetch_("POST", "/plaid/transactions/staged", {
    itemId,
    batchId,
  });
  if (response.getResponseCode() !== HttpStatus.Ok)
    throw new Error("This batch is no longer available. Refresh the list.");
  const batch = JSON.parse(response.getContentText()) as PlaidStagedBatch;
  const account = readPlaidAccountMappings_().find(
    (mapping) => mapping.itemId === itemId && mapping.plaidAccountId === batch.accountId,
  );
  return {
    accountLabel: account
      ? `${account.name} — ${account.institution}`
      : `Unmapped account ${batch.accountId}`,
    mapped: account !== undefined,
    changes: batch.changes,
    message: account
      ? "Review the posted transactions, then import the whole batch. Pending balances for this account will be imported automatically first."
      : "Map this Plaid account before importing its transactions.",
  };
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function importPlaidTransactionBatch(
  itemId: string,
  batchId: string,
): PlaidTransactionBatchImportResult {
  return importPlaidTransactionBatch_(itemId, batchId, true);
}

// oxlint-disable-next-line no-unused-vars -- Called from the bulk transaction import dialog.
function importPlaidBulkTransactionBatch(
  itemId: string,
  batchId: string,
): PlaidTransactionImportResult {
  const result = importPlaidTransactionBatch_(itemId, batchId, false);
  if (result.status === "imported")
    return {
      status: "imported",
      message: result.message,
      transactionCount: result.transactionCount,
    };
  return { status: result.status, message: result.message };
}

type PlaidTransactionImportResult =
  | { status: "imported"; message: string; transactionCount: number }
  | { status: "skipped" | "failed"; message: string };
type PlaidTransactionBatchImportResult =
  | {
      status: "imported";
      message: string;
      transactionCount: number;
      balances: PlaidBalanceImportResult;
    }
  | {
      status: "skipped";
      message: string;
      balances: { status: "not_attempted"; reason: "transaction_not_prepared" };
    }
  | {
      status: "failed";
      message: string;
      balances:
        | PlaidBalanceImportResult
        | { status: "not_attempted"; reason: "transaction_not_prepared" };
    };

function importPlaidTransactionBatch_(
  itemId: string,
  batchId: string,
  includeBalances: boolean,
): PlaidTransactionBatchImportResult {
  let writesStarted = false;
  let balances: PlaidBalanceImportResult | null = null;
  try {
    if (
      !isNonEmptyString_(itemId) ||
      itemId.includes("/") ||
      !isNonEmptyString_(batchId) ||
      batchId.includes("/")
    )
      throw new Error("Select a staged batch.");
    const response = plaidTransactionApiFetch_("POST", "/plaid/transactions/staged", {
      itemId,
      batchId,
    });
    if (response.getResponseCode() === HttpStatus.NotFound)
      return {
        status: "skipped",
        message: "This batch is no longer available.",
        balances: { status: "not_attempted", reason: "transaction_not_prepared" },
      };
    if (response.getResponseCode() !== HttpStatus.Ok)
      throw new Error("This batch is no longer available. Refresh the list.");
    const batch = JSON.parse(response.getContentText()) as PlaidStagedBatch;
    const accountMapping = readPlaidAccountMappings_().find(
      (mapping) => mapping.itemId === itemId && mapping.plaidAccountId === batch.accountId,
    );
    if (!accountMapping)
      return {
        status: "skipped",
        message: "Map this Plaid account before importing.",
        balances: { status: "not_attempted", reason: "transaction_not_prepared" },
      };
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const tab = resolveTabLayout_(spreadsheet, [
      { id: "transactions", columns: PLAID_TRANSACTION_FIELDS },
    ]).transactions;
    const account = readPlaidImportAccount_(spreadsheet, accountMapping.accountId);
    const changes = batch.changes
      .slice()
      .sort((left, right) => right.postedDate.localeCompare(left.postedDate));
    for (const change of changes) {
      if (change.isoCurrencyCode !== "USD" || change.unofficialCurrencyCode !== null)
        return {
          status: "skipped",
          message: "This batch contains a transaction that is not in USD and cannot be imported.",
          balances: { status: "not_attempted", reason: "transaction_not_prepared" },
        };
      if (
        !parseCsvImportDate_(change.postedDate, "yyyy-MM-dd") ||
        !isFiniteNumber_(change.plaidAmount)
      )
        return {
          status: "skipped",
          message: "This batch contains a transaction with invalid date or amount data.",
          balances: { status: "not_attempted", reason: "transaction_not_prepared" },
        };
    }
    const prepared = changes.map((change) => ({
      change,
      values: createPlaidTransactionRow_(spreadsheet, tab, account, change),
    }));
    const groups = new Map<string, typeof prepared>();
    prepared.forEach((row) =>
      groups.set(row.change.postedDate, [...(groups.get(row.change.postedDate) ?? []), row]),
    );
    const dateGroups = [...groups.entries()].sort((left, right) => right[0].localeCompare(left[0]));
    const existingDates = readPlaidExistingDates_(spreadsheet, tab);
    const chunks: Array<{ row: number; values: typeof prepared }> = [];
    let groupIndex = 0;
    existingDates.forEach(({ row, date }) => {
      const chunk: typeof prepared = [];
      while (groupIndex < dateGroups.length && dateGroups[groupIndex][0] >= date) {
        chunk.push(...dateGroups[groupIndex][1]);
        groupIndex += 1;
      }
      if (chunk.length) chunks.push({ row, values: chunk });
    });
    if (groupIndex < dateGroups.length)
      chunks.push({
        row: Math.max(2, tab.sheet.getLastRow() + 1),
        values: dateGroups.slice(groupIndex).flatMap(([, values]) => values),
      });

    if (includeBalances) {
      balances = importPlaidBalanceRecords_({
        itemId,
        plaidAccountId: batch.accountId,
        accountId: accountMapping.accountId,
      });
    }

    chunks.reverse().forEach(({ row, values }) => {
      writesStarted = true;
      insertTransactionRows_(tab, row, values.length);
      tab.sheet
        .getRange(row, 1, values.length, values[0].values.length)
        .setValues(values.map((entry) => entry.values));
    });
    SpreadsheetApp.flush();
    let acknowledgment: GoogleAppsScript.URL_Fetch.HTTPResponse;
    try {
      acknowledgment = plaidTransactionApiFetch_("POST", "/plaid/transactions/acknowledge", {
        itemId,
        batchId,
      });
    } catch {
      throw new Error("Transactions were written, but the batch acknowledgment failed.");
    }
    if (acknowledgment.getResponseCode() !== HttpStatus.Ok)
      throw new Error(
        "Transactions were written, but the batch acknowledgment failed. Refresh before retrying.",
      );
    return {
      status: "imported",
      message: `Imported ${changes.length} transaction${changes.length === 1 ? "" : "s"}.`,
      transactionCount: changes.length,
      balances: balances ?? {
        status: "imported",
        importedCount: 0,
        unmappedCount: 0,
        unsupportedCurrencyCount: 0,
        message: "No automatic balance import was requested.",
      },
    };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : writesStarted
          ? "The spreadsheet write did not complete."
          : "The batch could not be imported.";
    return {
      status: "failed",
      message: writesStarted
        ? `${message} Review Transactions and refresh the waiting list before retrying.`
        : message,
      balances: balances ?? { status: "not_attempted", reason: "transaction_not_prepared" },
    };
  }
}

function readPlaidAccountMappings_(): Array<{
  itemId: string;
  plaidAccountId: string;
  accountId: string;
  name: string;
  institution: string;
}> {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
  const tab = resolveTabLayout_(spreadsheet, [
    {
      id: "accounts",
      columns: [
        "accountId",
        "name",
        "institution",
        "source",
        "sourceConnectionId",
        "sourceAccountId",
        "accountNumber",
      ],
    },
  ]).accounts;
  return readTabColumns_(tab, [
    "accountId",
    "name",
    "institution",
    "source",
    "sourceConnectionId",
    "sourceAccountId",
    "accountNumber",
  ])
    .filter(
      (row) =>
        row.source === "Plaid" &&
        isNonEmptyString_(row.sourceConnectionId) &&
        isNonEmptyString_(row.sourceAccountId),
    )
    .map((row) => ({
      itemId: String(row.sourceConnectionId),
      plaidAccountId: String(row.sourceAccountId),
      accountId: String(row.accountId),
      name: String(row.name ?? ""),
      institution: String(row.institution ?? ""),
    }));
}

function readPlaidImportAccount_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  accountId: string,
): PlaidImportAccount {
  const tab = resolveTabLayout_(spreadsheet, [
    { id: "accounts", columns: ["accountId", "name", "institution", "accountNumber"] },
  ]).accounts;
  const row = readTabColumns_(tab, ["accountId", "name", "institution", "accountNumber"]).find(
    (value) => value.accountId === accountId,
  );
  if (!row) throw new Error("The mapped spreadsheet account is unavailable.");
  return {
    accountId,
    name: String(row.name ?? ""),
    institution: String(row.institution ?? ""),
    accountNumber: row.accountNumber ?? "",
  };
}

function readPlaidExistingDates_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  tab: ResolvedTabLayoutTab,
): Array<{ row: number; date: string }> {
  const count = Math.max(0, tab.sheet.getLastRow() - 1);
  if (!count) return [];
  return tab.sheet
    .getRange(2, tab.columns.date, count, 1)
    .getValues()
    .map(([value], index) => ({
      row: index + 2,
      date:
        value instanceof Date
          ? Utilities.formatDate(value, spreadsheet.getSpreadsheetTimeZone(), "yyyy-MM-dd")
          : typeof value === "number"
            ? serialToIsoDate_(value)
            : "",
    }));
}

function serialToIsoDate_(serial: number): string {
  const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  return Utilities.formatDate(date, "UTC", "yyyy-MM-dd");
}

function createPlaidTransactionRow_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  tab: ResolvedTabLayoutTab,
  account: PlaidImportAccount,
  change: PlaidStagedBatch["changes"][number],
): unknown[] {
  const width = Math.max(tab.sheet.getMaxColumns(), ...Object.values(tab.columns));
  const values: unknown[] = Array(width).fill("");
  const set = (field: string, value: unknown) => {
    values[tab.columns[field] - 1] = typeof value === "string" ? literalValue_(value) : value;
  };
  const date = parseCsvImportDate_(change.postedDate, "yyyy-MM-dd");
  if (!date) throw new Error("This batch contains an invalid transaction date.");
  const d = new Date(`${change.postedDate}T00:00:00Z`);
  const month = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const week = new Date(d);
  week.setUTCDate(d.getUTCDate() - d.getUTCDay());
  const serial = (value: Date) =>
    (Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()) -
      Date.UTC(1899, 11, 30)) /
    86400000;
  const today = Utilities.formatDate(
    new Date(),
    spreadsheet.getSpreadsheetTimeZone(),
    "yyyy-MM-dd",
  );
  set("date", date.serial);
  set("description", change.merchantName || change.name);
  set("amount", -change.plaidAmount);
  set("account", account.name);
  set("accountNumber", account.accountNumber);
  set("accountId", account.accountId);
  set("transactionId", Utilities.getUuid());
  set("source", "Plaid");
  set("sourceTransactionId", change.transactionId);
  set("institution", account.institution);
  set("month", serial(month));
  set("week", serial(week));
  set("checkNumber", change.checkNumber ?? "");
  set("fullDescription", change.originalDescription || change.name);
  set("dateAdded", parseCsvImportDate_(today, "yyyy-MM-dd")!.serial);
  return values;
}

function plaidTransactionApiFetch_(
  method: "GET" | "POST",
  path: string,
  body?: { itemId: string; batchId?: string } | { batchIds: string[] },
): GoogleAppsScript.URL_Fetch.HTTPResponse {
  const options: GoogleAppsScript.URL_Fetch.URLFetchRequestOptions = {
    method: method === "GET" ? "get" : "post",
    headers: { Authorization: `Bearer ${plaidOwnerIdentityToken_()}` },
    followRedirects: false,
    validateHttpsCertificates: true,
    muteHttpExceptions: true,
  };
  if (body) {
    options.contentType = "application/json";
    options.payload = JSON.stringify(body);
  }
  return UrlFetchApp.fetch(`${plaidPrivateApiOrigin_()}${path}`, options);
}
