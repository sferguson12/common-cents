type PlaidImportOption = {
  itemId: string;
  batchId: string;
  accountId: string;
  institutionName: string;
  accountLabel: string;
  syncedAt: string;
  mapped: boolean;
};
type BatchResult =
  | { status: "imported"; message: string; transactionCount: number }
  | { status: "skipped" | "failed"; message: string };
type ImportRunner = GoogleScriptRunner & {
  getPlaidTransactionImportAllOptions(): void;
  importPlaidTransactionBatch(itemId: string, batchId: string): void;
};
type AccountGroup = {
  key: string;
  institutionName: string;
  accountLabel: string;
  mapped: boolean;
  batches: PlaidImportOption[];
  attempted: number;
  importedBatches: number;
  transactionCount: number;
  failures: string[];
  skips: string[];
  row: HTMLElement;
  tally: HTMLElement;
  statusLabel: HTMLElement;
};

const statusElement = document.getElementById("status") as HTMLElement;
const accountList = document.getElementById("accountList") as HTMLElement;
const resultList = document.getElementById("resultList") as HTMLElement;
const importButton = document.getElementById("importButton") as HTMLButtonElement;
const cancelButton = document.getElementById("cancelButton") as HTMLButtonElement;
const runner = google.script.run as ImportRunner;
const groups = new Map<string, AccountGroup>();
let work: Array<{ option: PlaidImportOption; group: AccountGroup }> = [];
let stopRequested = false;
let importing = false;
let processingBatch = "";
let importedTransactions = 0;
let importedBatches = 0;
let failedBatches = 0;
let skippedBatches = 0;

function compareInstitutionThenAccount(left: PlaidImportOption, right: PlaidImportOption): number {
  const institution = left.institutionName.localeCompare(right.institutionName, undefined, {
    sensitivity: "base",
  });
  return (
    institution ||
    left.accountLabel.localeCompare(right.accountLabel, undefined, {
      sensitivity: "base",
    })
  );
}

function accountKey(option: PlaidImportOption): string {
  return `${option.itemId}:${option.accountId}`;
}

function updateTally(group: AccountGroup): void {
  const remaining = group.batches.length - group.attempted;
  const parts = [
    `${group.attempted}/${group.batches.length} batches attempted`,
    `${group.importedBatches} imported (${group.transactionCount} transactions)`,
  ];
  if (group.skips.length) parts.push(`${group.skips.length} skipped`);
  if (group.failures.length) parts.push(`${group.failures.length} failed`);
  if (remaining) parts.push(`${remaining} remaining`);
  else if (group.mapped) parts.push("complete");
  group.tally.textContent = group.mapped
    ? parts.join(" · ")
    : `${group.batches.length} waiting for mapping`;
}

function updateOverallTally(): void {
  const completedAccounts = [...groups.values()].filter(
    (group) => group.mapped && group.attempted === group.batches.length,
  ).length;
  const mappedAccounts = [...groups.values()].filter((group) => group.mapped).length;
  const remaining = work.length - importedBatches - failedBatches - skippedBatches;
  statusElement.textContent = importing
    ? `${completedAccounts}/${mappedAccounts} accounts complete · ${importedBatches} batches, ${importedTransactions} transactions imported · ${failedBatches} failed · ${skippedBatches} skipped · ${remaining} remaining${processingBatch ? ` · Processing ${processingBatch}` : ""}`
    : statusElement.textContent;
}

function showPreview(options: PlaidImportOption[]): void {
  options.sort(compareInstitutionThenAccount);
  options.forEach((option) => {
    const key = accountKey(option);
    let group = groups.get(key);
    if (!group) {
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
      group = {
        key,
        institutionName: option.institutionName,
        accountLabel: option.accountLabel,
        mapped: option.mapped,
        batches: [],
        attempted: 0,
        importedBatches: 0,
        transactionCount: 0,
        failures: [],
        skips: [],
        row,
        tally,
        statusLabel,
      };
      groups.set(key, group);
    }
    group.batches.push(option);
  });

  const institutions = [...new Set([...groups.values()].map((group) => group.institutionName))];
  institutions.sort((left, right) => left.localeCompare(right, undefined, { sensitivity: "base" }));
  accountList.replaceChildren();
  for (const institutionName of institutions) {
    const section = document.createElement("section");
    section.className = "institution-group";
    const heading = document.createElement("h2");
    heading.textContent = institutionName;
    section.append(heading);
    [...groups.values()]
      .filter((group) => group.institutionName === institutionName)
      .sort((left, right) =>
        left.accountLabel.localeCompare(right.accountLabel, undefined, { sensitivity: "base" }),
      )
      .forEach((group) => {
        updateTally(group);
        section.append(group.row);
      });
    accountList.append(section);
  }
  work = [...groups.values()]
    .filter((group) => group.mapped)
    .flatMap((group) => group.batches.map((option) => ({ option, group })));
  accountList.hidden = false;
  importButton.disabled = work.length === 0;
  statusElement.textContent = work.length
    ? `${work.length} pending batches across ${[...groups.values()].filter((group) => group.mapped).length} mapped accounts. Confirm to import.`
    : "No mapped batches are waiting to import.";
}

function finishImport(): void {
  importing = false;
  importButton.hidden = true;
  cancelButton.textContent = "Close";
  cancelButton.disabled = false;
  resultList.hidden = false;
  updateOverallTally();
  const remaining = work.length - importedBatches - failedBatches - skippedBatches;
  statusElement.textContent = `Import ${stopRequested ? "canceled" : "complete"}: ${importedTransactions} transactions in ${importedBatches} batches imported, ${failedBatches} failed, ${skippedBatches} skipped, ${remaining} left unstarted.`;
}

function runNextBatch(index: number): void {
  if (stopRequested || index >= work.length) {
    finishImport();
    return;
  }
  const { option, group } = work[index];
  processingBatch = `${option.institutionName} · ${option.accountLabel} (${index + 1}/${work.length})`;
  updateOverallTally();
  const complete = (result: BatchResult) => {
    group.attempted += 1;
    if (result.status === "imported") {
      importedBatches += 1;
      importedTransactions += result.transactionCount;
      group.importedBatches += 1;
      group.transactionCount += result.transactionCount;
    } else if (result.status === "failed") {
      failedBatches += 1;
      group.failures.push(`${option.batchId}: ${result.message}`);
    } else {
      skippedBatches += 1;
      group.skips.push(`${option.batchId}: ${result.message}`);
    }
    updateTally(group);
    const detail = document.createElement("p");
    const batchReference = result.status === "failed" ? ` · ${option.batchId}` : "";
    detail.textContent = `${option.institutionName} · ${option.accountLabel}${batchReference}: ${result.message}`;
    resultList.append(detail);
    processingBatch = "";
    updateOverallTally();
    if (stopRequested) finishImport();
    else runNextBatch(index + 1);
  };

  runner
    .withSuccessHandler<BatchResult>(complete)
    .withFailureHandler((error: Error) =>
      complete({
        status: "failed",
        message: `${error.message || "The server request failed."} Review Transactions before retrying.`,
      }),
    )
    .importPlaidTransactionBatch(option.itemId, option.batchId);
}

runner
  .withSuccessHandler<{ batches: PlaidImportOption[] }>((result) => showPreview(result.batches))
  .withFailureHandler((error: Error) => {
    statusElement.textContent = error.message || "Could not load pending batches.";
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
    statusElement.textContent = "Stopping after current batch…";
  } else {
    google.script.host.close();
  }
});

export {};
