export {};

type CategorizationResult = {
  status: "completed" | "failed" | "partial";
  message: string;
  scannedRows: number;
  categorizedTransactions: number;
  descriptionsReplaced: number;
};

type CategorizationRunner = GoogleScriptRunner & {
  categorizeTransactions(rowCount: number): void;
};

const form = document.getElementById("categorizeForm") as HTMLFormElement;
const rowsInput = document.getElementById("rows") as HTMLInputElement;
const runButton = document.getElementById("runButton") as HTMLButtonElement;
const cancelButton = document.getElementById("cancelButton") as HTMLButtonElement;
const status = document.getElementById("status") as HTMLElement;
const runner = google.script.run as CategorizationRunner;
let running = false;
let finished = false;

function showMessage(message: string, isError = false): void {
  status.textContent = message;
  status.className = isError ? "error" : "success";
}

function setRunning(value: boolean): void {
  running = value;
  runButton.disabled = running;
  cancelButton.disabled = running;
}

function finish(): void {
  finished = true;
  setRunning(false);
  cancelButton.disabled = true;
  runButton.textContent = "Done";
  runButton.type = "button";
  runButton.onclick = () => google.script.host.close();
}

cancelButton.addEventListener("click", () => google.script.host.close());

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (running || finished || !form.reportValidity()) return;
  const rowCount = Number(rowsInput.value);
  if (!Number.isInteger(rowCount) || rowCount < 1) {
    showMessage("Enter a positive whole number of rows to scan.", true);
    return;
  }

  setRunning(true);
  showMessage("Scanning transactions…");
  runner
    .withSuccessHandler<CategorizationResult>((result) => {
      showMessage(result.message, result.status !== "completed");
      finish();
    })
    .withFailureHandler(() => {
      showMessage(
        "Categorization may be incomplete. Review Transactions before running again.",
        true,
      );
      finish();
    })
    .categorizeTransactions(rowCount);
});
