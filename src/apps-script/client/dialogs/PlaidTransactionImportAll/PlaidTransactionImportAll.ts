import { remainingPendingBalanceUpdates, sortAccountGroups } from "./ordering";

type Batch = { batchId: string; syncedAt: string };
type PlaidImportOption = {
  itemId: string;
  accountId: string;
  institutionName: string;
  accountLabel: string;
  mapped: boolean;
  transactionBatches: Batch[];
  pendingBalanceCount: number;
};
type BalanceResult =
  | { status: "imported"; importedCount: number; unsupportedCurrencyCount: number; message: string }
  | { status: "failed" | "skipped"; message: string };
type BatchResult =
  | { status: "imported"; message: string; transactionCount: number }
  | { status: "skipped" | "failed"; message: string };
type ImportRunner = GoogleScriptRunner & {
  getPlaidTransactionImportAllOptions(): void;
  importPlaidAccountBalances(itemId: string, accountId: string): void;
  importPlaidBulkTransactionBatch(itemId: string, batchId: string): void;
};
type AccountGroup = PlaidImportOption & {
  key: string;
  attempted: number;
  importedBatches: number;
  transactionCount: number;
  failures: string[];
  skips: string[];
  importedBalances: number;
  skippedCurrencyBalances: number;
  balanceFailures: string[];
  balanceAttempted: boolean;
  row: HTMLElement;
  tally: HTMLElement;
  statusLabel: HTMLElement;
};
type Work =
  | { type: "balance"; group: AccountGroup }
  | { type: "transaction"; group: AccountGroup; batch: Batch };

const statusElement = document.getElementById("status") as HTMLElement;
const accountList = document.getElementById("accountList") as HTMLElement;
const resultList = document.getElementById("resultList") as HTMLElement;
const importButton = document.getElementById("importButton") as HTMLButtonElement;
const cancelButton = document.getElementById("cancelButton") as HTMLButtonElement;
const runner = google.script.run as ImportRunner;
let groups: AccountGroup[] = [];
let work: Work[] = [];
let stopRequested = false;
let importing = false;
let processingBatch = "";
let currentOperation = "";
let importedTransactions = 0;
let importedBatches = 0;
let importedBalances = 0;
let skippedCurrencyBalances = 0;
let failedBatches = 0;
let skippedBatches = 0;

function updateTally(group: AccountGroup): void {
  const transactionLine = [
    `${group.transactionBatches.length - group.attempted}/${group.transactionBatches.length} batches remaining`,
    `${group.transactionCount} transactions`,
  ];
  const balanceLine = [
    `${group.pendingBalanceCount} pending balance update${group.pendingBalanceCount === 1 ? "" : "s"}`,
    `${group.importedBalances} balances imported`,
  ];
  if (group.skippedCurrencyBalances)
    balanceLine.push(`${group.skippedCurrencyBalances} skipped for currency`);
  if (group.balanceFailures.length)
    balanceLine.push(`${group.balanceFailures.length} balance issue(s)`);
  if (group.skips.length) transactionLine.push(`${group.skips.length} skipped`);
  if (group.failures.length) transactionLine.push(`${group.failures.length} failed`);
  if (!group.mapped) balanceLine.push("waiting for mapping");
  group.tally.textContent = `${transactionLine.join(" | ")}\n${balanceLine.join(" | ")}`;
}

function updateOverallTally(): void {
  statusElement.textContent = importing
    ? `${importedBatches} batches and ${importedTransactions} transactions imported | ${importedBalances} balances imported | ${failedBatches} failed | ${skippedBatches} skipped${processingBatch ? ` | Processing ${processingBatch}` : ""}`
    : statusElement.textContent;
}

function showPreview(options: PlaidImportOption[]): void {
  const accountRows = options.map((option) => ({ ...option, accountLabel: option.accountLabel }));
  groups = sortAccountGroups(accountRows).map((option) => {
    const row = document.createElement("div");
    row.className = "account-row";
    const label = document.createElement("span");
    label.textContent = option.accountLabel;
    const statusLabel = document.createElement("span");
    statusLabel.className = "account-status";
    statusLabel.textContent = option.mapped ? "" : "Waiting for mapping";
    const tally = document.createElement("span");
    tally.className = "account-result";
    row.append(label, statusLabel, tally);
    return {
      ...option,
      key: `${option.itemId}:${option.accountId}`,
      attempted: 0,
      importedBatches: 0,
      transactionCount: 0,
      failures: [],
      skips: [],
      importedBalances: 0,
      skippedCurrencyBalances: 0,
      balanceFailures: [],
      balanceAttempted: false,
      row,
      tally,
      statusLabel,
    };
  });
  accountList.replaceChildren();
  let section: HTMLElement | null = null;
  let institution = "";
  for (const group of groups) {
    if (institution !== group.institutionName) {
      institution = group.institutionName;
      section = document.createElement("section");
      section.className = "institution-group";
      const heading = document.createElement("h2");
      heading.textContent = institution;
      section.append(heading);
      accountList.append(section);
    }
    updateTally(group);
    section!.append(group.row);
  }
  work = groups
    .filter((group) => group.mapped)
    .flatMap((group) => [
      { type: "balance" as const, group },
      ...group.transactionBatches.map((batch) => ({ type: "transaction" as const, group, batch })),
    ]);
  accountList.hidden = false;
  importButton.disabled = work.length === 0;
  statusElement.textContent = work.length
    ? `${groups.filter((group) => group.mapped).length} mapped accounts | ${groups.reduce((count, group) => count + group.transactionBatches.length, 0)} pending batches | ${groups.reduce((count, group) => count + group.pendingBalanceCount, 0)} pending balances. Confirm to import.`
    : "No mapped transactions or balances are waiting to import.";
}

function finishImport(): void {
  importing = false;
  importButton.hidden = true;
  cancelButton.textContent = "Close";
  cancelButton.disabled = false;
  resultList.hidden = false;
  const unstartedBalanceOperations =
    work.filter((operation) => operation.type === "balance").length -
    groups.filter((group) => group.balanceAttempted).length;
  const unstartedTransactionBatches =
    work.filter((operation) => operation.type === "transaction").length -
    importedBatches -
    failedBatches -
    skippedBatches;
  const waitingForMapping = groups
    .filter((group) => !group.mapped)
    .reduce((count, group) => count + group.transactionBatches.length, 0);
  const balanceIssues = groups.filter((group) => group.balanceFailures.length);
  const balanceSummary = balanceIssues.length
    ? ` ${balanceIssues.length} balance operation(s) failed or could not be confirmed: ${balanceIssues.map((group) => group.accountLabel).join(", ")}.`
    : "";
  statusElement.textContent = `Import ${stopRequested ? "canceled" : "complete"}: ${importedBalances} balances and ${importedTransactions} transactions imported in ${importedBatches} batches, ${skippedCurrencyBalances} balances skipped for currency, ${failedBatches} transaction batches failed, ${skippedBatches} skipped, ${waitingForMapping} transaction batches waiting for mapping, ${unstartedBalanceOperations} balance operations and ${unstartedTransactionBatches} transaction batches left unstarted.${balanceSummary}`;
}

function runNextBatch(index: number): void {
  if (stopRequested || index >= work.length) {
    finishImport();
    return;
  }
  const operation = work[index];
  const group = operation.group;
  currentOperation = operation.type === "balance" ? "balance import" : "transaction batch";
  processingBatch = `${group.institutionName} | ${group.accountLabel} | ${currentOperation} (${index + 1}/${work.length})`;
  updateOverallTally();
  const complete = (detail: string, reference = "") => {
    const p = document.createElement("p");
    p.textContent = `${group.institutionName} | ${group.accountLabel}${reference}: ${detail}`;
    resultList.append(p);
    updateTally(group);
    processingBatch = "";
    currentOperation = "";
    updateOverallTally();
    if (stopRequested) finishImport();
    else runNextBatch(index + 1);
  };
  if (operation.type === "balance") {
    group.balanceAttempted = true;
    runner
      .withSuccessHandler<BalanceResult>((result) => {
        if (result.status === "imported") {
          group.importedBalances = result.importedCount;
          importedBalances += result.importedCount;
          group.skippedCurrencyBalances = result.unsupportedCurrencyCount;
          skippedCurrencyBalances += result.unsupportedCurrencyCount;
          group.pendingBalanceCount = remainingPendingBalanceUpdates(
            group.pendingBalanceCount,
            result,
          );
        } else group.balanceFailures.push(result.message);
        complete(result.message);
      })
      .withFailureHandler((error: Error) => {
        group.balanceFailures.push(error.message || "Balance import could not be confirmed.");
        complete(
          `${error.message || "Balance import could not be confirmed."} Check Balance History before retrying.`,
        );
      })
      .importPlaidAccountBalances(group.itemId, group.accountId);
    return;
  }
  const { batch } = operation;
  const record = (result: BatchResult) => {
    group.attempted += 1;
    if (result.status === "imported") {
      importedBatches += 1;
      importedTransactions += result.transactionCount;
      group.importedBatches += 1;
      group.transactionCount += result.transactionCount;
    } else if (result.status === "failed") {
      failedBatches += 1;
      group.failures.push(`${batch.batchId}: ${result.message}`);
    } else {
      skippedBatches += 1;
      group.skips.push(`${batch.batchId}: ${result.message}`);
    }
    complete(result.message, result.status === "failed" ? ` | ${batch.batchId}` : "");
  };
  runner
    .withSuccessHandler<BatchResult>(record)
    .withFailureHandler((error: Error) =>
      record({
        status: "failed",
        message: `${error.message || "The server request failed."} Review Transactions before retrying.`,
      }),
    )
    .importPlaidBulkTransactionBatch(group.itemId, batch.batchId);
}

runner
  .withSuccessHandler<{ accounts: PlaidImportOption[] }>((result) => showPreview(result.accounts))
  .withFailureHandler((error: Error) => {
    statusElement.textContent =
      error.message || "Could not load pending transactions and balances.";
  })
  .getPlaidTransactionImportAllOptions();

importButton.addEventListener("click", () => {
  if (importing || importButton.disabled) return;
  importing = true;
  importButton.disabled = true;
  cancelButton.textContent = "Cancel";
  resultList.replaceChildren();
  resultList.hidden = false;
  runNextBatch(0);
});
cancelButton.addEventListener("click", () => {
  if (importing) {
    stopRequested = true;
    cancelButton.disabled = true;
    statusElement.textContent = `Stopping after current ${currentOperation}…`;
  } else google.script.host.close();
});
