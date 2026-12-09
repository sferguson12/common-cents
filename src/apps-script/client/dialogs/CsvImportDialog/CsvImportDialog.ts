export {};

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
type CsvImportAccountOptions = { accounts: Array<{ id: string; label: string }>; message: string };
type CsvImportResult = {
  status: "created" | "failed";
  inserted: number;
  skipped: number;
  message: string;
};
type CsvImportRunner = GoogleScriptRunner & {
  getCsvImportOptions(): void;
  previewCsvImport(text: string, accountId: string): void;
  importCsvTransactions(text: string, accountId: string): void;
};

const accountSelect = document.getElementById("account") as HTMLSelectElement;
const fileInput = document.getElementById("file") as HTMLInputElement;
const statusElement = document.getElementById("status") as HTMLParagraphElement;
const summary = document.getElementById("summary") as HTMLParagraphElement;
const previewRows = document.getElementById("previewRows") as HTMLTableSectionElement;
const previewButton = document.getElementById("previewButton") as HTMLButtonElement;
const importButton = document.getElementById("importButton") as HTMLButtonElement;
const runner = google.script.run as CsvImportRunner;
const amountFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
let csvText = "";
let previewed = false;

const clearPreview = (): void => {
  previewRows.replaceChildren();
  summary.textContent = "";
  importButton.disabled = true;
  previewed = false;
};

const updatePreviewButton = (): void => {
  previewButton.disabled = !accountSelect.value || !fileInput.files?.length;
};

const previewSelectedCsv = async (): Promise<void> => {
  const file = fileInput.files?.[0];
  const accountId = accountSelect.value;
  if (!file || !accountId) return;
  previewButton.disabled = true;
  accountSelect.disabled = true;
  fileInput.disabled = true;
  statusElement.textContent = "Reading and validating CSV…";
  try {
    csvText = await file.text();
    runner
      .withSuccessHandler((result: CsvImportPreview) => {
        accountSelect.disabled = false;
        fileInput.disabled = false;
        renderPreview(result);
        updatePreviewButton();
      })
      .withFailureHandler((error: Error) => {
        accountSelect.disabled = false;
        fileInput.disabled = false;
        statusElement.textContent = error.message;
        updatePreviewButton();
      })
      .previewCsvImport(csvText, accountId);
  } catch (error) {
    accountSelect.disabled = false;
    fileInput.disabled = false;
    statusElement.textContent =
      error instanceof Error ? error.message : "The selected file could not be read.";
    updatePreviewButton();
  }
};

const renderPreview = (result: CsvImportPreview): void => {
  clearPreview();
  for (const row of result.rows) {
    const tr = document.createElement("tr");
    for (const value of [
      row.line,
      row.status,
      row.date,
      row.description,
      row.amount === "" ? "" : amountFormatter.format(row.amount),
      row.sourceTransactionId,
      row.reason,
    ]) {
      const td = document.createElement("td");
      td.textContent = String(value);
      tr.appendChild(td);
    }
    previewRows.appendChild(tr);
  }
  summary.textContent = `${result.newCount} New · ${result.duplicateCount} Duplicate · ${result.invalidCount} Invalid. ${result.message}`;
  statusElement.textContent = result.message;
  previewed = true;
  importButton.disabled = !result.canImport;
};

accountSelect.addEventListener("change", async () => {
  clearPreview();
  updatePreviewButton();
  if (fileInput.files?.length) await previewSelectedCsv();
});
fileInput.addEventListener("change", async () => {
  clearPreview();
  csvText = "";
  updatePreviewButton();
  if (accountSelect.value) await previewSelectedCsv();
});
document.getElementById("closeButton")?.addEventListener("click", () => google.script.host.close());
previewButton.addEventListener("click", previewSelectedCsv);
importButton.addEventListener("click", () => {
  if (!previewed || !csvText || !accountSelect.value) return;
  importButton.disabled = true;
  previewButton.disabled = true;
  statusElement.textContent = "Importing New rows…";
  runner
    .withSuccessHandler((result: CsvImportResult) => {
      statusElement.textContent = result.message;
      if (result.status === "created") {
        fileInput.value = "";
        accountSelect.value = "";
        csvText = "";
        clearPreview();
        updatePreviewButton();
      } else {
        importButton.disabled = false;
        updatePreviewButton();
      }
    })
    .withFailureHandler((error: Error) => {
      statusElement.textContent = error.message;
      importButton.disabled = false;
      updatePreviewButton();
    })
    .importCsvTransactions(csvText, accountSelect.value);
});

runner
  .withSuccessHandler((result: CsvImportAccountOptions) => {
    for (const account of result.accounts) {
      const option = document.createElement("option");
      option.value = account.id;
      option.textContent = account.label;
      accountSelect.appendChild(option);
    }
    statusElement.textContent = result.message;
  })
  .withFailureHandler((error: Error) => {
    statusElement.textContent = error.message;
  })
  .getCsvImportOptions();
