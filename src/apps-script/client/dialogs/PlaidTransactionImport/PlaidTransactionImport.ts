type PlaidImportOption = {
  itemId: string;
  batchId: string;
  accountId: string;
  institutionName: string;
  accountLabel: string;
  syncedAt: string;
  mapped: boolean;
};
type PlaidImportReview = {
  accountLabel: string;
  mapped: boolean;
  changes: Array<{
    kind: "added" | "modified";
    transactionId: string;
    postedDate: string;
    plaidAmount: number;
    name: string;
    merchantName: string | null;
  }>;
  message: string;
};
type PlaidImportRunner = GoogleScriptRunner & {
  getPlaidTransactionImportOptions(): void;
  getPlaidTransactionBatchReview(itemId: string, batchId: string): void;
  importPlaidTransactionBatch(itemId: string, batchId: string): void;
};
type PlaidBatchImportResult =
  | {
      status: "imported";
      message: string;
      transactionCount: number;
      balances: { status: "imported" | "failed"; message: string; importedCount?: number };
    }
  | {
      status: "skipped" | "failed";
      message: string;
      balances:
        | { status: "not_attempted"; reason: "transaction_not_prepared" }
        | { status: "imported" | "failed"; message: string; importedCount?: number };
    };

const select = document.getElementById("batchSelect") as HTMLSelectElement;
const statusElement = document.getElementById("status") as HTMLElement;
const retry = document.getElementById("retryButton") as HTMLButtonElement;
const section = document.getElementById("review") as HTMLElement;
const destination = document.getElementById("destination") as HTMLElement;
const message = document.getElementById("reviewMessage") as HTMLElement;
const rows = document.getElementById("rows") as HTMLTableSectionElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const importButton = document.getElementById("importButton") as HTMLButtonElement;
const runner = google.script.run as PlaidImportRunner;
const amountFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
let options: PlaidImportOption[] = [];
let busy = false;
let reviewRequest = 0;
let reviewedBatchKey = "";
let resultMessage = "";

function batchKey(option: PlaidImportOption): string {
  return `${option.itemId}:${option.batchId}`;
}

function loadOptions(): void {
  statusElement.textContent = resultMessage
    ? `${resultMessage} Loading staged transactions…`
    : "Loading staged transactions…";
  retry.hidden = true;
  runner
    .withSuccessHandler<{ batches: PlaidImportOption[]; message: string }>((result) => {
      options = result.batches;
      select.replaceChildren(
        new Option(options.length ? "Select a batch" : "No waiting batches", ""),
      );
      options.forEach((batch, index) =>
        select.add(
          new Option(
            `${batch.institutionName} | ${batch.accountLabel} | ${new Date(batch.syncedAt).toLocaleString()}${batch.mapped ? "" : " | Map account first"}`,
            String(index),
          ),
        ),
      );
      select.disabled = !options.length;
      statusElement.textContent = resultMessage
        ? `${resultMessage} ${result.message}`
        : result.message;
      if (options.length) {
        select.value = "0";
        reviewSelected();
      }
    })
    .withFailureHandler(() => {
      statusElement.textContent = resultMessage
        ? `${resultMessage} Could not load staged transactions.`
        : "Could not load staged transactions.";
      retry.hidden = false;
    })
    .getPlaidTransactionImportOptions();
}

function reviewSelected(): void {
  const request = ++reviewRequest;
  const selectedValue = select.value;
  const option = options[Number(select.value)];
  reviewedBatchKey = "";
  section.hidden = true;
  importButton.disabled = true;
  if (!option) return;
  runner
    .withSuccessHandler<PlaidImportReview>((review) => {
      if (request !== reviewRequest || select.value !== selectedValue || busy) return;
      destination.textContent = review.accountLabel;
      message.textContent = review.message;
      rows.replaceChildren();
      review.changes.forEach((change) => {
        const row = document.createElement("tr");
        [
          { text: change.postedDate },
          { text: change.merchantName || change.name },
          { text: amountFormatter.format(-change.plaidAmount), className: "amount" },
          { text: change.kind },
        ].forEach(({ text, className }) => {
          const cell = document.createElement("td");
          if (className) cell.className = className;
          cell.textContent = text;
          row.append(cell);
        });
        rows.append(row);
      });
      section.hidden = false;
      importButton.disabled = !review.mapped || busy;
      reviewedBatchKey = batchKey(option);
    })
    .withFailureHandler(() => {
      if (request !== reviewRequest || select.value !== selectedValue || busy) return;
      statusElement.textContent = resultMessage
        ? `${resultMessage} Could not load this batch. Refresh the list.`
        : "Could not load this batch. Refresh the list.";
    })
    .getPlaidTransactionBatchReview(option.itemId, option.batchId);
}

select.addEventListener("change", reviewSelected);
retry.addEventListener("click", loadOptions);
importButton.addEventListener("click", () => {
  const option = options[Number(select.value)];
  if (!option || busy || reviewedBatchKey !== batchKey(option)) return;
  busy = true;
  closeButton.disabled = true;
  importButton.disabled = true;
  statusElement.textContent = "Writing transactions and acknowledging the batch…";
  resultMessage = "";
  runner
    .withSuccessHandler<PlaidBatchImportResult>((result) => {
      busy = false;
      closeButton.disabled = false;
      resultMessage =
        result.status === "imported"
          ? `${result.balances.message} ${result.message}`
          : result.balances.status === "not_attempted"
            ? result.message
            : `${result.balances.message} ${result.message}`;
      statusElement.textContent = resultMessage;
      if (result.status === "imported") loadOptions();
      else reviewSelected();
    })
    .withFailureHandler(() => {
      busy = false;
      closeButton.disabled = false;
      resultMessage =
        "The combined import could not be confirmed. Inspect Balance History and Transactions before retrying; either write may have completed, and retrying could add duplicate rows.";
      statusElement.textContent = resultMessage;
      reviewSelected();
    })
    .importPlaidTransactionBatch(option.itemId, option.batchId);
});
closeButton.addEventListener("click", () => google.script.host.close());
loadOptions();
