export {};

type BootstrapResult = {
  status: "created" | "updated" | "already-initialized" | "blocked" | "failed";
  message: string;
};
type InitializationRunner = GoogleScriptRunner & {
  initializeSpreadsheet: () => void;
  getSpreadsheetInitializationStatus: () => void;
};

const initializeButton = document.querySelector<HTMLButtonElement>("#initialize");
const cancelButton = document.querySelector<HTMLButtonElement>("#cancel");
const statusElement = document.querySelector<HTMLElement>("#status");
const initializationRunner = google.script.run as InitializationRunner;
let progressPollTimer: number | null = null;
let progressRequestInFlight = false;
let progressPolling = false;

function stopProgressPolling(): void {
  if (progressPollTimer !== null) window.clearInterval(progressPollTimer);
  progressPollTimer = null;
  progressPolling = false;
}

function pollProgress(): void {
  if (progressRequestInFlight || !progressPolling || !statusElement) return;
  progressRequestInFlight = true;
  initializationRunner
    .withSuccessHandler((progress: string | null) => {
      progressRequestInFlight = false;
      if (progressPolling && progress) statusElement.textContent = progress;
    })
    .withFailureHandler(() => {
      progressRequestInFlight = false;
    })
    .getSpreadsheetInitializationStatus();
}

function startProgressPolling(): void {
  stopProgressPolling();
  progressPolling = true;
  pollProgress();
  progressPollTimer = window.setInterval(pollProgress, 4000);
}

cancelButton?.addEventListener("click", () => google.script.host.close());

initializeButton?.addEventListener("click", () => {
  if (!statusElement || !initializeButton) return;

  initializeButton.disabled = true;
  if (cancelButton) cancelButton.disabled = true;
  statusElement.textContent = "Checking the workbook definition…";

  initializationRunner
    .withSuccessHandler((result: BootstrapResult) => {
      stopProgressPolling();
      statusElement.textContent = result.message;
      initializeButton.disabled = result.status !== "blocked";
      if (cancelButton) {
        cancelButton.disabled = false;
        if (
          result.status === "created" ||
          result.status === "updated" ||
          result.status === "already-initialized"
        ) {
          cancelButton.textContent = "close";
        }
      }
    })
    .withFailureHandler(() => {
      stopProgressPolling();
      statusElement.textContent =
        "Initialization failed. No financial values were included in the error details.";
      initializeButton.disabled = false;
      if (cancelButton) cancelButton.disabled = false;
    })
    .initializeSpreadsheet();

  startProgressPolling();
});
