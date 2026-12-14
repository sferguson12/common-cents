export {};

type AccountCreationResult = {
  status: "created" | "failed" | "uncertain";
  message: string;
  id?: string;
};

type AccountCreationRunner = GoogleScriptRunner & {
  getAccountTypes(): void;
  createManualAccount(data: {
    name: string;
    accountNumber: string;
    institution: string;
    type: string;
    source: string;
    accountClass: string;
  }): void;
};

const form = document.getElementById("accountForm") as HTMLFormElement;
const nameInput = document.getElementById("name") as HTMLInputElement;
const typeSelect = document.getElementById("type") as HTMLSelectElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const saveButton = document.getElementById("saveButton") as HTMLButtonElement;
const status = document.getElementById("status") as HTMLElement;
const accountCreationRunner = google.script.run as AccountCreationRunner;
let accountTypesLoaded = false;
let savePending = false;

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
      typeSelect.replaceChildren(new Option("Select account type…", ""));
      for (const type of types) typeSelect.add(new Option(type, type));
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
    accountClass: (document.getElementById("accountClass") as HTMLSelectElement).value,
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
      showMessage(
        "The save may have completed. Check the Accounts tab before submitting again.",
        true,
      );
      closeButton.disabled = false;
      updateSaveButton();
    })
    .createManualAccount(input);
});
