export {};

type BootstrapResult = { status: string; message: string };
type GoogleScriptRunner = {
  withSuccessHandler: <T>(handler: (result: T) => void) => GoogleScriptRunner;
  withFailureHandler: (handler: () => void) => GoogleScriptRunner;
  initializeSpreadsheet: () => void;
  getSpreadsheetInitializationStatus: () => void;
};

declare const google: {
  script: {
    host: { close: () => void };
    run: GoogleScriptRunner;
  };
};

const initializeButton = document.querySelector<HTMLButtonElement>("#initialize");
const cancelButton = document.querySelector<HTMLButtonElement>("#cancel");
const statusElement = document.querySelector<HTMLElement>("#status");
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
  google.script.run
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

  google.script.run
    .withSuccessHandler((result: BootstrapResult) => {
      stopProgressPolling();
      statusElement.textContent = result.message;
      initializeButton.disabled = result.status !== "blocked";
      if (cancelButton) cancelButton.disabled = false;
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
