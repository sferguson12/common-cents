export {};

type ManualBalanceUpdateAccountOption = {
  accountId: string;
  label: string;
  name: string;
  accountNumber: string;
  institution: string;
  class: string;
  type: string;
};

type ManualBalanceEntryOptions = {
  today: string;
  accounts: ManualBalanceUpdateAccountOption[];
};

type ManualBalanceEntryResult =
  | { status: "created"; message: string; id: string; today: string }
  | { status: "failed" | "uncertain"; message: string };

type ManualBalanceUpdateRunner = GoogleScriptRunner & {
  getManualBalanceEntryOptions(): void;
  createManualBalanceEntry(data: { accountId: string; date: string; balance: string }): void;
};

const form = document.getElementById("balanceForm") as HTMLFormElement;
const status = document.getElementById("status") as HTMLElement;
const updateButton = document.getElementById("updateButton") as HTMLButtonElement;
const accountSelect = document.getElementById("account") as HTMLSelectElement;
const dateInput = document.getElementById("date") as HTMLInputElement;
const balanceInput = document.getElementById("balance") as HTMLInputElement;
const accountName = document.getElementById("accountName") as HTMLElement;
const accountNumber = document.getElementById("accountNumber") as HTMLElement;
const institution = document.getElementById("institution") as HTMLElement;
const accountClass = document.getElementById("accountClass") as HTMLElement;
const accountType = document.getElementById("accountType") as HTMLElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const runner = google.script.run as ManualBalanceUpdateRunner;

let accountOptions: ManualBalanceUpdateAccountOption[] = [];
let loading = true;
let saving = false;

function showMessage(message: string, isError = false): void {
  status.textContent = message;
  status.className = isError ? "error" : "success";
}

function updateSubmitState(): void {
  updateButton.disabled =
    loading || saving || accountOptions.length === 0 || accountSelect.value === "";
}

function showSelectedAccount(): void {
  const selected = accountOptions.find((account) => account.accountId === accountSelect.value);
  accountName.textContent = selected?.name ?? "";
  accountNumber.textContent = selected?.accountNumber ?? "";
  institution.textContent = selected?.institution ?? "";
  accountClass.textContent = selected?.class ?? "";
  accountType.textContent = selected?.type ?? "";
  updateSubmitState();
}

accountSelect.addEventListener("change", showSelectedAccount);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (loading || saving || !form.reportValidity()) return;

  saving = true;
  updateSubmitState();
  showMessage("Saving…");
  runner
    .withSuccessHandler<ManualBalanceEntryResult>((result) => {
      saving = false;
      showMessage(result.message, result.status !== "created");
      if (result.status === "created") {
        accountSelect.value = "";
        showSelectedAccount();
        dateInput.value = result.today;
        dateInput.max = result.today;
        balanceInput.value = "";
      }
      updateSubmitState();
    })
    .withFailureHandler((error) => {
      saving = false;
      showMessage(
        `${error.message} The save may have completed. Check the Balance History tab before submitting again.`,
        true,
      );
      updateSubmitState();
    })
    .createManualBalanceEntry({
      accountId: accountSelect.value,
      date: dateInput.value,
      balance: balanceInput.value,
    });
});

closeButton.addEventListener("click", () => google.script.host.close());

runner
  .withSuccessHandler<ManualBalanceEntryOptions>((options) => {
    accountOptions = options.accounts;
    dateInput.max = options.today;
    if (dateInput.value > options.today) dateInput.value = options.today;
    for (const account of options.accounts) {
      const option = document.createElement("option");
      option.value = account.accountId;
      option.textContent = account.label;
      accountSelect.appendChild(option);
    }
    loading = false;
    updateSubmitState();
    if (options.accounts.length === 0) {
      showMessage("No visible Manual or CSV accounts are available.", true);
    }
  })
  .withFailureHandler((error) => {
    loading = false;
    showMessage(error.message, true);
    updateSubmitState();
  })
  .getManualBalanceEntryOptions();
