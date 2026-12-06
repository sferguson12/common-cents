export {};

type BootstrapResult = { status: string; message: string };
type GoogleScriptRunner = {
  withSuccessHandler: (handler: (result: BootstrapResult) => void) => GoogleScriptRunner;
  withFailureHandler: (handler: () => void) => GoogleScriptRunner;
  initializeSpreadsheet: () => void;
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

cancelButton?.addEventListener("click", () => google.script.host.close());

initializeButton?.addEventListener("click", () => {
  if (!statusElement || !initializeButton) return;

  initializeButton.disabled = true;
  if (cancelButton) cancelButton.disabled = true;
  statusElement.textContent = "Checking the workbook definition…";

  google.script.run
    .withSuccessHandler((result: { status: string; message: string }) => {
      statusElement.textContent = result.message;
      initializeButton.disabled = result.status !== "blocked";
      if (cancelButton) cancelButton.disabled = false;
    })
    .withFailureHandler(() => {
      statusElement.textContent =
        "Initialization failed. No financial values were included in the error details.";
      initializeButton.disabled = false;
      if (cancelButton) cancelButton.disabled = false;
    })
    .initializeSpreadsheet();
});
