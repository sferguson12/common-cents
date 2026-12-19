export {};

type ManualTransactionAccountOption = { id: string; label: string };
type ManualTransactionEntryOptions = {
  today: string;
  accounts: ManualTransactionAccountOption[];
  categories: string[];
};
type ManualTransactionSaveResult = {
  status: "created" | "failed";
  message: string;
  inserted: number;
};
type ManualTransactionType = "Withdrawal" | "Deposit" | "Transfer";
type ManualTransactionPayload = {
  type: ManualTransactionType;
  date: string;
  amount: string;
  accountId: string;
  category: string;
  destinationAccountId: string;
  destinationCategory: string;
  description: string;
  note: string;
  tags: string;
  checkNumber: string;
  flaggedForMatching: boolean;
};
type ManualTransactionRunner = GoogleScriptRunner & {
  getManualTransactionEntryOptions(): void;
  createManualTransaction(data: ManualTransactionPayload): void;
};

const form = document.getElementById("transactionForm") as HTMLFormElement;
const status = document.getElementById("status") as HTMLElement;
const saveButton = document.getElementById("saveButton") as HTMLButtonElement;
const typeSelect = document.getElementById("type") as HTMLSelectElement;
const dateInput = document.getElementById("date") as HTMLInputElement;
const amountInput = document.getElementById("amount") as HTMLInputElement;
const accountSelect = document.getElementById("account") as HTMLSelectElement;
const categorySelect = document.getElementById("category") as HTMLSelectElement;
const destinationAccountSelect = document.getElementById("destinationAccount") as HTMLSelectElement;
const destinationCategorySelect = document.getElementById(
  "destinationCategory",
) as HTMLSelectElement;
const descriptionInput = document.getElementById("description") as HTMLInputElement;
const noteInput = document.getElementById("note") as HTMLTextAreaElement;
const tagsInput = document.getElementById("tags") as HTMLInputElement;
const checkNumberInput = document.getElementById("checkNumber") as HTMLInputElement;
const flaggedForMatchingSelect = document.getElementById("flaggedForMatching") as HTMLSelectElement;
const resetButton = document.getElementById("resetButton") as HTMLButtonElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const transactionRunner = google.script.run as ManualTransactionRunner;

let today = "";

function showMessage(value: string, isError = false): void {
  status.textContent = value;
  status.className = isError ? "error" : "success";
}

function populateOptions(
  select: HTMLSelectElement,
  options: Array<{ value: string; label: string }>,
): void {
  for (const optionData of options) {
    const option = document.createElement("option");
    option.value = optionData.value;
    option.textContent = optionData.label;
    select.appendChild(option);
  }
}

function updateTransferFields(): void {
  const isTransfer = typeSelect.value === "Transfer";
  categorySelect.required = true;
  destinationAccountSelect.disabled = !isTransfer;
  destinationCategorySelect.disabled = !isTransfer;
  destinationAccountSelect.required = isTransfer;
  destinationCategorySelect.required = isTransfer;

  if (isTransfer && !destinationCategorySelect.value) {
    destinationCategorySelect.value = categorySelect.value;
  }
}

typeSelect.addEventListener("change", updateTransferFields);
categorySelect.addEventListener("change", () => {
  if (typeSelect.value === "Transfer" && !destinationCategorySelect.value) {
    destinationCategorySelect.value = categorySelect.value;
  }
});
updateTransferFields();

transactionRunner
  .withSuccessHandler<ManualTransactionEntryOptions>((options) => {
    today = options.today;
    dateInput.value = today;
    populateOptions(
      accountSelect,
      options.accounts.map(({ id, label }) => ({ value: id, label })),
    );
    populateOptions(
      destinationAccountSelect,
      options.accounts.map(({ id, label }) => ({ value: id, label })),
    );
    populateOptions(
      categorySelect,
      options.categories.map((category) => ({ value: category, label: category })),
    );
    populateOptions(
      destinationCategorySelect,
      options.categories.map((category) => ({ value: category, label: category })),
    );
    saveButton.disabled = options.accounts.length === 0;
    if (options.accounts.length === 0) showMessage("No visible accounts are available.", true);
  })
  .withFailureHandler((error) => showMessage(error.message, true))
  .getManualTransactionEntryOptions();

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  const data: ManualTransactionPayload = {
    type: typeSelect.value as ManualTransactionType,
    date: dateInput.value,
    amount: amountInput.value,
    accountId: accountSelect.value,
    category: categorySelect.value,
    destinationAccountId: destinationAccountSelect.value,
    destinationCategory: destinationCategorySelect.value,
    description: descriptionInput.value,
    note: noteInput.value,
    tags: tagsInput.value,
    checkNumber: checkNumberInput.value,
    flaggedForMatching: flaggedForMatchingSelect.value === "flag",
  };
  if (data.type === "Transfer" && data.accountId === data.destinationAccountId) {
    showMessage("From and To accounts must differ.", true);
    return;
  }

  saveButton.disabled = true;
  showMessage("Saving…");
  transactionRunner
    .withSuccessHandler<ManualTransactionSaveResult>((result) => {
      showMessage(result.message, result.status !== "created");
      if (result.status === "created") {
        amountInput.value = "";
        categorySelect.value = "";
        destinationCategorySelect.value = "";
        descriptionInput.value = "";
        noteInput.value = "";
        tagsInput.value = "";
        checkNumberInput.value = "";
      }
      saveButton.disabled = false;
    })
    .withFailureHandler((error) => {
      showMessage(error.message, true);
      saveButton.disabled = false;
    })
    .createManualTransaction(data);
});

resetButton.addEventListener("click", () => {
  form.reset();
  dateInput.value = today;
  updateTransferFields();
  status.textContent = "";
  status.className = "";
});

closeButton.addEventListener("click", () => google.script.host.close());
