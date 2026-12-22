export {};

type IncomeSourceResult =
  | { status: "created"; message: string; id: string }
  | { status: "failed"; message: string };

type IncomeSourceRunner = GoogleScriptRunner & {
  createIncomeSource(data: { name: string; institution: string; accountNumber: string }): void;
};

const form = document.getElementById("incomeSourceForm") as HTMLFormElement;
const nameInput = document.getElementById("name") as HTMLInputElement;
const institutionInput = document.getElementById("institution") as HTMLInputElement;
const accountNumberInput = document.getElementById("accountNumber") as HTMLInputElement;
const submitButton = document.getElementById("submitButton") as HTMLButtonElement;
const cancelButton = document.getElementById("cancelButton") as HTMLButtonElement;
const status = document.getElementById("status") as HTMLElement;
const incomeSourceRunner = google.script.run as IncomeSourceRunner;
let pending = false;
let created = false;

function showMessage(message: string, isError = false): void {
  status.textContent = message;
  status.className = isError ? "error" : "success";
}

function setPending(value: boolean): void {
  pending = value;
  submitButton.disabled = pending || created;
  cancelButton.disabled = pending;
}

cancelButton.addEventListener("click", () => google.script.host.close());

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (pending || created || !form.reportValidity()) return;

  setPending(true);
  showMessage("Adding income source…");
  incomeSourceRunner
    .withSuccessHandler<IncomeSourceResult>((result) => {
      setPending(false);
      if (result.status === "created") {
        created = true;
        submitButton.disabled = true;
        cancelButton.textContent = "Close";
        showMessage(result.message);
        return;
      }
      showMessage(result.message, true);
    })
    .withFailureHandler(() => {
      setPending(false);
      showMessage(
        "Income source creation failed and may be incomplete. Review Accounts and Paycheck Setup before submitting again.",
        true,
      );
    })
    .createIncomeSource({
      name: nameInput.value,
      institution: institutionInput.value,
      accountNumber: accountNumberInput.value,
    });
});
