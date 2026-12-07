export {};

type AccountCreationResult = {
  status: "created" | "failed" | "uncertain";
  message: string;
  id?: string;
};

type AccountCreationRunner = {
  withSuccessHandler<T>(handler: (value: T) => void): AccountCreationRunner;
  withFailureHandler(handler: (error: Error) => void): AccountCreationRunner;
  createManualAccount(data: {
    name: string;
    accountNumber: string;
    institution: string;
    type: string;
    source: string;
    accountClass: string;
  }): void;
};

declare const google: {
  script: {
    host: { close(): void };
    run: AccountCreationRunner;
  };
};

const form = document.getElementById("accountForm") as HTMLFormElement;
const nameInput = document.getElementById("name") as HTMLInputElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const saveButton = document.getElementById("saveButton") as HTMLButtonElement;
const status = document.getElementById("status") as HTMLElement;

function showMessage(value: string, isError = false): void {
  status.textContent = value;
  status.className = isError ? "error" : "success";
}

closeButton.addEventListener("click", () => google.script.host.close());

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  closeButton.disabled = true;
  saveButton.disabled = true;
  showMessage("Adding account…");
  const input = {
    name: nameInput.value,
    accountNumber: (document.getElementById("accountNumber") as HTMLInputElement).value,
    institution: (document.getElementById("institution") as HTMLInputElement).value,
    type: (document.getElementById("type") as HTMLInputElement).value,
    source: (document.getElementById("source") as HTMLSelectElement).value,
    accountClass: (document.getElementById("accountClass") as HTMLSelectElement).value,
  };

  google.script.run
    .withSuccessHandler<AccountCreationResult>((result) => {
      if (result.status !== "created") {
        showMessage(result.message, true);
        closeButton.disabled = false;
        saveButton.disabled = false;
        return;
      }
      showMessage(result.message);
      form.reset();
      nameInput.focus();
      closeButton.disabled = false;
      saveButton.disabled = false;
    })
    .withFailureHandler(() => {
      showMessage(
        "The save may have completed. Check the Accounts tab before submitting again.",
        true,
      );
      closeButton.disabled = false;
      saveButton.disabled = false;
    })
    .createManualAccount(input);
});
