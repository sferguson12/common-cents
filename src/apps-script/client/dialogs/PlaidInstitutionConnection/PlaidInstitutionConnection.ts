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

const startButton = document.getElementById("startButton") as HTMLButtonElement;
const hostedLink = document.getElementById("hostedLink") as HTMLAnchorElement;
const checkButton = document.getElementById("checkButton") as HTMLButtonElement;
const newSessionButton = document.getElementById("newSessionButton") as HTMLButtonElement;
const doneButton = document.getElementById("doneButton") as HTMLButtonElement;
const statusElement = document.getElementById("status") as HTMLElement;
const runner = google.script.run as PlaidConnectionRunner;

let sessionRef: string | null = null;

function showMessage(message: string, isError = false): void {
  statusElement.textContent = message;
  statusElement.className = isError ? "error" : "success";
}

function resetSession(): void {
  sessionRef = null;
  hostedLink.removeAttribute("href");
  hostedLink.hidden = true;
  checkButton.hidden = true;
  newSessionButton.hidden = true;
  doneButton.hidden = true;
  startButton.hidden = false;
}

function showStatus(result: PlaidConnectionStatus): void {
  switch (result.status) {
    case "waiting_for_link":
      newSessionButton.hidden = true;
      showMessage("Plaid has not reported a result yet. Finish Hosted Link, then check again.");
      break;
    case "processing":
      newSessionButton.hidden = true;
      showMessage(
        "Plaid reported success. Common Cents is saving the connection. Check again later.",
      );
      break;
    case "succeeded":
      newSessionButton.hidden = true;
      showMessage("The connection is saved.");
      checkButton.hidden = true;
      doneButton.hidden = false;
      break;
    case "cancelled":
      showMessage("The connection was cancelled.");
      newSessionButton.hidden = false;
      break;
    case "unconfirmed":
      showMessage(
        "Common Cents cannot confirm the outcome. You can check again while this session is retained.",
      );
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
      newSessionButton.hidden = false;
      break;
    case "check_error":
      showMessage(result.message, true);
      break;
  }
}

startButton.addEventListener("click", () => {
  startButton.disabled = true;
  showMessage("Starting connection…");
  runner
    .withSuccessHandler<PlaidConnectionStart>((result) => {
      sessionRef = result.sessionRef;
      hostedLink.href = result.hostedLinkUrl;
      hostedLink.hidden = false;
      checkButton.hidden = false;
      startButton.hidden = true;
      startButton.disabled = false;
      showMessage("Choose Open Plaid Hosted Link to continue.");
    })
    .withFailureHandler(() => {
      showMessage("Could not start a connection. Check setup and try again.", true);
      startButton.disabled = false;
    })
    .startPlaidInstitutionConnection();
});

checkButton.addEventListener("click", () => {
  if (sessionRef === null) return;
  checkButton.disabled = true;
  showMessage("Checking connection…");
  runner
    .withSuccessHandler<PlaidConnectionStatus>((result) => {
      checkButton.disabled = false;
      showStatus(result);
    })
    .withFailureHandler((error) => {
      checkButton.disabled = false;
      showMessage(error.message || "Could not check the connection. Try again.", true);
    })
    .getPlaidInstitutionConnectionStatus(sessionRef);
});

newSessionButton.addEventListener("click", () => {
  resetSession();
  startButton.disabled = false;
  showMessage("Start a new connection when you are ready.");
});

doneButton.addEventListener("click", () => google.script.host.close());

export {};
