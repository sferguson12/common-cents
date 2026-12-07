export {};

type BootstrapResult = { status: string; message: string };
type InitializationProgress = { runId: string; message: string } | null;
type GoogleScriptRunner = {
  withSuccessHandler: <T>(handler: (result: T) => void) => GoogleScriptRunner;
  withFailureHandler: (handler: () => void) => GoogleScriptRunner;
  initializeSpreadsheet: (runId: string) => void;
  getSpreadsheetInitializationStatus: (runId: string) => void;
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
let activeRunId: string | null = null;
let progressPollTimer: number | null = null;
let progressRequestInFlight = false;

function createRunId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function stopProgressPolling(): void {
  if (progressPollTimer !== null) window.clearInterval(progressPollTimer);
  progressPollTimer = null;
  activeRunId = null;
}

function pollProgress(runId: string): void {
  if (progressRequestInFlight || activeRunId !== runId) return;
  progressRequestInFlight = true;
  google.script.run
    .withSuccessHandler((progress: InitializationProgress) => {
      progressRequestInFlight = false;
      if (activeRunId !== runId || progress?.runId !== runId || !statusElement) return;
      statusElement.textContent = progress.message;
    })
    .withFailureHandler(() => {
      progressRequestInFlight = false;
    })
    .getSpreadsheetInitializationStatus(runId);
}

function startProgressPolling(runId: string): void {
  stopProgressPolling();
  activeRunId = runId;
  pollProgress(runId);
  progressPollTimer = window.setInterval(() => pollProgress(runId), 4000);
}

cancelButton?.addEventListener("click", () => google.script.host.close());

initializeButton?.addEventListener("click", () => {
  if (!statusElement || !initializeButton) return;

  initializeButton.disabled = true;
  if (cancelButton) cancelButton.disabled = true;
  statusElement.textContent = "Checking the workbook definition…";
  const runId = createRunId();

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
    .initializeSpreadsheet(runId);

  startProgressPolling(runId);
});
