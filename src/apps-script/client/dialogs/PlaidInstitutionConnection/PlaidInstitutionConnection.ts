type PlaidConnectionStart = { hostedLinkUrl: string; sessionRef: string };
type PlaidConnectionStatus =
  | { status: "waiting_for_link" | "processing" | "succeeded" | "cancelled" | "unconfirmed" }
  | {
      status: "failed";
      reason: "link_error" | "invalid_completion" | "exchange_failed" | "processing_failed";
    }
  | { status: "check_error"; message: string };

type PlaidConnectionRunner = GoogleScriptRunner & {
  startPlaidInstitutionConnection(): void;
  getPlaidInstitutionConnectionStatus(sessionRef: string): void;
};

const hostedLinkButton = document.getElementById("hostedLinkButton") as HTMLButtonElement;
const checkButton = document.getElementById("checkButton") as HTMLButtonElement;
const newSessionButton = document.getElementById("newSessionButton") as HTMLButtonElement;
const closeButton = document.getElementById("closeButton") as HTMLButtonElement;
const doneButton = document.getElementById("doneButton") as HTMLButtonElement;
const statusElement = document.getElementById("status") as HTMLElement;
const runner = google.script.run as PlaidConnectionRunner;

let hostedLinkUrl: string | null = null;
let sessionRef: string | null = null;

function showMessage(message: string, isError = false): void {
  statusElement.textContent = message;
  statusElement.className = isError ? "error" : "success";
  statusElement.hidden = false;
}

function clearMessage(): void {
  statusElement.textContent = "";
  statusElement.className = "";
  statusElement.hidden = true;
}

function prepareSession(): void {
  hostedLinkUrl = null;
  sessionRef = null;
  hostedLinkButton.disabled = true;
  checkButton.hidden = false;
  checkButton.disabled = true;
  checkButton.textContent = "Continue";
  newSessionButton.hidden = true;
  doneButton.hidden = true;
  showMessage("Preparing Plaid Hosted Link…");

  runner
    .withSuccessHandler<PlaidConnectionStart>((result) => {
      hostedLinkUrl = result.hostedLinkUrl;
      sessionRef = result.sessionRef;
      hostedLinkButton.disabled = false;
      clearMessage();
    })
    .withFailureHandler(() => {
      showMessage("Could not start a connection. Check setup and try again.", true);
      newSessionButton.textContent = "Try again";
      newSessionButton.hidden = false;
    })
    .startPlaidInstitutionConnection();
}

function showStatus(result: PlaidConnectionStatus): void {
  switch (result.status) {
    case "waiting_for_link":
      showMessage(
        "Plaid has not reported a finished session yet. If you already finished in the Plaid tab, wait a moment and check again.",
      );
      checkButton.textContent = "Check again";
      break;
    case "processing":
      showMessage("Plaid reported success. Common Cents is still saving the connection.");
      checkButton.textContent = "Check again";
      break;
    case "succeeded":
      showMessage("The connection is saved.");
      checkButton.hidden = true;
      newSessionButton.hidden = true;
      closeButton.hidden = true;
      doneButton.hidden = false;
      break;
    case "cancelled":
      showMessage("The connection was cancelled.");
      checkButton.textContent = "Check again";
      newSessionButton.textContent = "Start a new session";
      newSessionButton.hidden = false;
      break;
    case "failed":
      showMessage(
        {
          link_error: "Plaid could not complete the connection. Start a new session to try again.",
          invalid_completion: "Plaid returned an invalid result. Start a new session to try again.",
          exchange_failed: "Plaid could not save the connection. Start a new session to try again.",
          processing_failed:
            "Common Cents could not save the connection. Start a new session to try again.",
        }[result.reason],
        true,
      );
      checkButton.hidden = true;
      newSessionButton.textContent = "Start a new session";
      newSessionButton.hidden = false;
      break;
    case "unconfirmed":
      showMessage("The outcome could not be confirmed. Check again with this session.");
      checkButton.textContent = "Check again";
      break;
    case "check_error":
      showMessage(result.message, true);
      checkButton.textContent = "Check again";
      break;
  }
}

hostedLinkButton.addEventListener("click", () => {
  if (hostedLinkUrl === null || hostedLinkButton.disabled) return;
  hostedLinkButton.disabled = true;
  window.open(hostedLinkUrl, "_blank", "noopener,noreferrer");
  checkButton.disabled = false;
});

checkButton.addEventListener("click", () => {
  if (sessionRef === null) return;
  const activeSessionRef = sessionRef;
  checkButton.disabled = true;
  newSessionButton.disabled = true;
  showMessage("Checking connection…");
  runner
    .withSuccessHandler<PlaidConnectionStatus>((result) => {
      checkButton.disabled = false;
      newSessionButton.disabled = false;
      showStatus(result);
    })
    .withFailureHandler((error) => {
      checkButton.disabled = false;
      newSessionButton.disabled = false;
      showMessage(error.message || "Could not check the connection. Try again.", true);
      checkButton.textContent = "Check again";
    })
    .getPlaidInstitutionConnectionStatus(activeSessionRef);
});

newSessionButton.addEventListener("click", prepareSession);
closeButton.addEventListener("click", () => google.script.host.close());
doneButton.addEventListener("click", () => google.script.host.close());

prepareSession();

export {};
