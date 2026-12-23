export {};

type AccountCreationResult =
  | { status: "created"; message: string; id: string }
  | { status: "failed"; message: string };

type AccountCreationRunner = GoogleScriptRunner & {
  getAccountTypes(): void;
  createManualAccount(data: {
    name: string;
    accountNumber: string;
    institution: string;
    type: string;
    source: string;
    openingBalanceDate: string;
    openingBalance: string;
  }): void;
};

const form = document.getElementById("accountForm") as HTMLFormElement;
const nameInput = document.getElementById("name") as HTMLInputElement;
const openingBalanceInput = document.getElementById("openingBalance") as HTMLInputElement;
const typeSelect = document.getElementById("type") as HTMLSelectElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const saveButton = document.getElementById("saveButton") as HTMLButtonElement;
const status = document.getElementById("status") as HTMLElement;
const accountCreationRunner = google.script.run as AccountCreationRunner;
let accountTypesLoaded = false;
let savePending = false;

function truncateOpeningBalance(): void {
  const value = openingBalanceInput.value;
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return;
  const decimalIndex = value.indexOf(".");
  if (decimalIndex < 0 || value.length - decimalIndex - 1 <= 2) return;
  openingBalanceInput.value = `${value.slice(0, decimalIndex)}.${value.slice(decimalIndex + 1, decimalIndex + 3)}`;
}

function showMessage(value: string, isError = false): void {
  status.textContent = value;
  status.className = isError ? "error" : "success";
}

function updateSaveButton(): void {
  saveButton.disabled = savePending || !accountTypesLoaded || typeSelect.value === "";
}

function loadAccountTypes(): void {
  showMessage("Loading account types…");
  accountCreationRunner
    .withSuccessHandler<string[]>((types) => {
      const sortedTypes = [...types].sort((left, right) =>
        left.localeCompare(right, undefined, { sensitivity: "base" }),
      );
      for (const type of sortedTypes) {
        const option = document.createElement("option");
        option.value = type;
        option.textContent = type;
        typeSelect.appendChild(option);
      }
      accountTypesLoaded = types.length > 0;
      typeSelect.disabled = !accountTypesLoaded;
      if (!accountTypesLoaded) {
        showMessage(
          "No account types are available. Check Account Types and reopen this dialog.",
          true,
        );
      } else {
        showMessage("");
      }
      updateSaveButton();
    })
    .withFailureHandler(() => {
      accountTypesLoaded = false;
      typeSelect.disabled = true;
      showMessage(
        "Could not load account types. Check Account Types and reopen this dialog.",
        true,
      );
      updateSaveButton();
    })
    .getAccountTypes();
}

typeSelect.addEventListener("change", updateSaveButton);
openingBalanceInput.addEventListener("input", truncateOpeningBalance);
loadAccountTypes();

closeButton.addEventListener("click", () => google.script.host.close());

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (savePending || !accountTypesLoaded || typeSelect.value === "") return;
  if (!form.reportValidity()) return;

  savePending = true;
  closeButton.disabled = true;
  updateSaveButton();
  showMessage("Adding account…");
  const input = {
    name: nameInput.value,
    accountNumber: (document.getElementById("accountNumber") as HTMLInputElement).value,
    institution: (document.getElementById("institution") as HTMLInputElement).value,
    type: typeSelect.value,
    source: (document.getElementById("source") as HTMLSelectElement).value,
    openingBalanceDate: (document.getElementById("openingBalanceDate") as HTMLInputElement).value,
    openingBalance: (document.getElementById("openingBalance") as HTMLInputElement).value,
  };

  accountCreationRunner
    .withSuccessHandler<AccountCreationResult>((result) => {
      savePending = false;
      if (result.status !== "created") {
        showMessage(result.message, true);
        closeButton.disabled = false;
        updateSaveButton();
        return;
      }
      showMessage(result.message);
      form.reset();
      typeSelect.value = "";
      closeButton.disabled = false;
      updateSaveButton();
    })
    .withFailureHandler(() => {
      savePending = false;
      showMessage("Account creation failed, please review the Accounts tab.", true);
      closeButton.disabled = false;
      updateSaveButton();
    })
    .createManualAccount(input);
});
