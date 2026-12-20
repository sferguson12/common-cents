export {};

type ReconciliationAccount = {
  accountId: string;
  label: string;
  openingBalanceDate: string;
  openingBalanceCents: number;
  accountClass: "Asset" | "Liability";
  previousStatement: { statementDate: string; closingBalanceCents: number } | null;
};
type ReconciliationStatement = { accountId: string; statementDate: string; closingBalance: string };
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
type ConfirmationResult =
  | { status: "reconciled"; statementDate: string; transactionCount: number }
  | { status: "failed" | "uncertain"; message: string };
type ReconciliationRunner = GoogleScriptRunner & {
  getReconciliationOptions(): void;
  prepareReconciliation(statement: ReconciliationStatement): void;
  confirmReconciliation(request: {
    statement: ReconciliationStatement;
    includedTransactionIds: string[];
  }): void;
};

const status = document.getElementById("status") as HTMLElement;
const reviewStatus = document.getElementById("reviewStatus") as HTMLElement;
const accountSelect = document.getElementById("account") as HTMLSelectElement;
const dateInput = document.getElementById("statementDate") as HTMLInputElement;
const balanceInput = document.getElementById("closingBalance") as HTMLInputElement;
const previousDate = document.getElementById("previousDate") as HTMLElement;
const previousBalance = document.getElementById("previousBalance") as HTMLElement;
const firstReconciliationNotice = document.getElementById(
  "firstReconciliationNotice",
) as HTMLElement;
const detailStep = document.getElementById("stepOne") as HTMLElement;
const reviewStep = document.getElementById("stepTwo") as HTMLElement;
const transactionList = document.getElementById("transactionList") as HTMLElement;
const reviewAccount = document.getElementById("reviewAccount") as HTMLElement;
const reviewDate = document.getElementById("reviewDate") as HTMLElement;
const selectedCount = document.getElementById("selectedCount") as HTMLElement;
const excludedCount = document.getElementById("excludedCount") as HTMLElement;
const activityTotal = document.getElementById("activityTotal") as HTMLElement;
const openingBalance = document.getElementById("openingBalance") as HTMLElement;
const statementBalance = document.getElementById("statementBalance") as HTMLElement;
const calculatedBalance = document.getElementById("calculatedBalance") as HTMLElement;
const difference = document.getElementById("difference") as HTMLElement;
const nextButton = document.getElementById("nextButton") as HTMLButtonElement;
const backButton = document.getElementById("backButton") as HTMLButtonElement;
const cancelDetails = document.getElementById("cancelDetails") as HTMLButtonElement;
const cancelReview = document.getElementById("cancelReview") as HTMLButtonElement;
const confirmButton = document.getElementById("confirmButton") as HTMLButtonElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const runner = google.script.run as ReconciliationRunner;
const usdFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

let accounts: ReconciliationAccount[] = [];
let prepared: PreparedReconciliation | null = null;
let statement: ReconciliationStatement | null = null;
let included = new Set<string>();
let checkboxes: HTMLInputElement[] = [];
let loading = true;
let busy = false;

function message(text: string, error = false): void {
  status.textContent = text;
  status.className = error ? "error" : "success";
  reviewStatus.textContent = text;
  reviewStatus.className = status.className;
}
function money(cents: number): string {
  return usdFormatter.format(cents / 100);
}
function selectedAccount(): ReconciliationAccount | undefined {
  return accounts.find((account) => account.accountId === accountSelect.value);
}
function updateStartingBalance(): void {
  const account = selectedAccount();
  const prior = account?.previousStatement;
  firstReconciliationNotice.textContent =
    account && !prior ? "This is the first reconciliation for this account." : "";
  previousDate.textContent = account ? (prior?.statementDate ?? account.openingBalanceDate) : "";
  previousBalance.textContent = account
    ? money(prior?.closingBalanceCents ?? account.openingBalanceCents)
    : "";
  nextButton.disabled = loading || busy || !account || !dateInput.value || !balanceInput.value;
}
function setStatementInputsDisabled(disabled: boolean): void {
  accountSelect.disabled = disabled;
  dateInput.disabled = disabled;
  balanceInput.disabled = disabled;
}
function currentStatement(): ReconciliationStatement {
  return {
    accountId: accountSelect.value,
    statementDate: dateInput.value,
    closingBalance: balanceInput.value,
  };
}
function displayReview(data: PreparedReconciliation): void {
  prepared = data;
  included = new Set(data.transactions.map((transaction) => transaction.transactionId));
  checkboxes = [];
  openingBalance.textContent = money(data.openingBalanceCents);
  statementBalance.textContent = money(data.closingBalanceCents);
  reviewAccount.textContent = selectedAccount()?.label ?? "";
  reviewDate.textContent = statement?.statementDate ?? "";
  transactionList.replaceChildren();
  for (const transaction of data.transactions) {
    const row = document.createElement("label");
    row.className = "reconciliation-row";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
    checkboxes.push(checkbox);
    checkbox.addEventListener("change", () => {
      if (checkbox.checked) included.add(transaction.transactionId);
      else included.delete(transaction.transactionId);
      updateSummary();
    });
    const text = document.createElement("span");
    text.textContent = [
      transaction.date,
      transaction.description,
      transaction.checkNumber && `Check ${transaction.checkNumber}`,
      transaction.source,
    ]
      .filter(Boolean)
      .join(" | ");
    const amount = document.createElement("span");
    amount.className = "reconciliation-row__amount";
    amount.textContent = money(transaction.amountCents);
    row.append(checkbox, text, amount);
    transactionList.appendChild(row);
  }
  if (data.transactions.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No unreconciled transactions are eligible for this statement.";
    transactionList.appendChild(empty);
  }
  detailStep.hidden = true;
  reviewStep.hidden = false;
  updateSummary();
}
function updateSummary(): void {
  if (!prepared) return;
  const activity = prepared.transactions.reduce(
    (sum, transaction) =>
      sum + (included.has(transaction.transactionId) ? transaction.amountCents : 0),
    0,
  );
  const calculated =
    prepared.accountClass === "Asset"
      ? prepared.openingBalanceCents + activity
      : prepared.openingBalanceCents - activity;
  const delta = calculated - prepared.closingBalanceCents;
  calculatedBalance.textContent = money(calculated);
  difference.textContent = money(delta);
  selectedCount.textContent = String(included.size);
  excludedCount.textContent = String(prepared.transactions.length - included.size);
  activityTotal.textContent = money(activity);
  confirmButton.disabled = busy || delta !== 0;
}

accountSelect.addEventListener("change", updateStartingBalance);
dateInput.addEventListener("input", updateStartingBalance);
balanceInput.addEventListener("input", updateStartingBalance);
nextButton.addEventListener("click", () => {
  if (busy || !accountSelect.value || !dateInput.value || !balanceInput.value) return;
  busy = true;
  setStatementInputsDisabled(true);
  nextButton.disabled = true;
  message("Loading transactions…");
  statement = currentStatement();
  runner
    .withSuccessHandler<PreparedReconciliation>((result) => {
      busy = false;
      displayReview(result);
      message("");
    })
    .withFailureHandler((error) => {
      busy = false;
      setStatementInputsDisabled(false);
      updateStartingBalance();
      message(error.message, true);
    })
    .prepareReconciliation(statement);
});
backButton.addEventListener("click", () => {
  if (busy) return;
  prepared = null;
  statement = null;
  setStatementInputsDisabled(false);
  reviewStep.hidden = true;
  detailStep.hidden = false;
  message("");
  updateStartingBalance();
});
cancelDetails.addEventListener("click", () => google.script.host.close());
cancelReview.addEventListener("click", () => google.script.host.close());
closeButton.addEventListener("click", () => google.script.host.close());
confirmButton.addEventListener("click", () => {
  if (busy || !prepared || !statement || confirmButton.disabled) return;
  busy = true;
  confirmButton.disabled = true;
  backButton.disabled = true;
  cancelReview.disabled = true;
  checkboxes.forEach((checkbox) => {
    checkbox.disabled = true;
  });
  message("Saving reconciliation…");
  runner
    .withSuccessHandler<ConfirmationResult>((result) => {
      busy = false;
      if (result.status !== "reconciled") {
        message(result.message, true);
        if (result.status === "uncertain") confirmButton.disabled = true;
        else {
          backButton.disabled = false;
          cancelReview.disabled = false;
          checkboxes.forEach((checkbox) => {
            checkbox.disabled = false;
          });
          updateSummary();
        }
        return;
      }
      accountSelect.disabled = true;
      dateInput.disabled = true;
      balanceInput.disabled = true;
      nextButton.disabled = true;
      backButton.disabled = true;
      cancelDetails.disabled = true;
      cancelReview.disabled = true;
      checkboxes.forEach((checkbox) => {
        checkbox.disabled = true;
      });
      confirmButton.hidden = true;
      closeButton.hidden = false;
      message(`Reconciled ${result.transactionCount} transactions for ${result.statementDate}.`);
    })
    .withFailureHandler((error) => {
      busy = false;
      message(
        `${error.message} The save may be incomplete. Inspect Transactions and Reconciliation History before trying again.`,
        true,
      );
      confirmButton.disabled = true;
    })
    .confirmReconciliation({ statement, includedTransactionIds: [...included] });
});

runner
  .withSuccessHandler<ReconciliationOptions>((options) => {
    accounts = options.accounts;
    dateInput.max = options.today;
    for (const account of accounts) {
      const option = document.createElement("option");
      option.value = account.accountId;
      option.textContent = account.label;
      accountSelect.appendChild(option);
    }
    loading = false;
    updateStartingBalance();
    if (accounts.length === 0) message("No visible accounts are available to reconcile.", true);
  })
  .withFailureHandler((error) => {
    loading = false;
    updateStartingBalance();
    message(error.message, true);
  })
  .getReconciliationOptions();
