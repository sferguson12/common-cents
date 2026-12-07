function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu("Common Cents")
    .addItem("Initialize spreadsheet…", "showSpreadsheetInitializationDialog")
    .addToUi();
}

function showSpreadsheetInitializationDialog(): void {
  const template = HtmlService.createTemplateFromFile("InitializeSpreadsheet");
  template.initializationPreviouslyRun =
    PropertiesService.getDocumentProperties().getProperty(BOOTSTRAP_RECORD_PROPERTY) !== null;
  const dialog = template.evaluate().setWidth(440).setHeight(300);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Initialize spreadsheet");
}

type InitializationStatus = { runId: string; message: string };

const BOOTSTRAP_STATUS_PROPERTY = "BOOTSTRAP_STATUS_V1";

function initializeSpreadsheet(runId?: string): BootstrapResult {
  const activeRunId = runId && runId.length <= 128 ? runId : Utilities.getUuid();
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(0)) {
    return { status: "blocked", message: "Spreadsheet initialization is already running." };
  }

  try {
    const definitionJson = (globalThis as { WORKBOOK_DEFINITION_JSON?: string })
      .WORKBOOK_DEFINITION_JSON;
    const result = runSpreadsheetBootstrap_(definitionJson, (message) =>
      saveInitializationStatus_(activeRunId, message),
    );
    saveInitializationStatus_(activeRunId, result.message);
    return result;
  } catch {
    saveInitializationStatus_(activeRunId, "Initialization failed before completion.");
    return {
      status: "failed",
      message: "Spreadsheet initialization failed before completion.",
    };
  } finally {
    lock.releaseLock();
  }
}

function getSpreadsheetInitializationStatus(runId: string): InitializationStatus | null {
  if (!runId) return null;
  const value = PropertiesService.getDocumentProperties().getProperty(
    BOOTSTRAP_STATUS_PROPERTY,
  );
  if (!value) return null;

  try {
    const status = JSON.parse(value) as InitializationStatus;
    return status.runId === runId ? status : null;
  } catch {
    return null;
  }
}

function saveInitializationStatus_(runId: string, message: string): void {
  PropertiesService.getDocumentProperties().setProperty(
    BOOTSTRAP_STATUS_PROPERTY,
    JSON.stringify({ runId, message } satisfies InitializationStatus),
  );
}

// oxlint-disable-next-line no-unused-vars -- Run manually from the Apps Script editor.
function clearBootstrapStateForTesting(): string {
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(0)) {
    throw new Error("Cannot clear bootstrap state while spreadsheet initialization is running.");
  }

  try {
    const properties = PropertiesService.getDocumentProperties();
    properties.deleteProperty(BOOTSTRAP_RECORD_PROPERTY);
    properties.deleteProperty(BOOTSTRAP_STATUS_PROPERTY);
    const message = "Bootstrap state cleared. Managed sheets were not changed.";
    Logger.log(message);
    return message;
  } finally {
    lock.releaseLock();
  }
}

// oxlint-disable-next-line no-unused-vars -- Run manually from the Apps Script editor.
function logDocumentPropertiesForTesting(): string {
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(0)) {
    throw new Error(
      "Cannot read document properties while spreadsheet initialization is running.",
    );
  }

  try {
    const output = JSON.stringify(
      PropertiesService.getDocumentProperties().getProperties(),
      null,
      2,
    );
    Logger.log(output);
    return output;
  } finally {
    lock.releaseLock();
  }
}

const bootstrapGlobals = globalThis as Record<string, unknown>;
bootstrapGlobals.onOpen = onOpen;
bootstrapGlobals.showSpreadsheetInitializationDialog = showSpreadsheetInitializationDialog;
bootstrapGlobals.initializeSpreadsheet = initializeSpreadsheet;
bootstrapGlobals.getSpreadsheetInitializationStatus = getSpreadsheetInitializationStatus;
bootstrapGlobals.Bootstrap = {
  initializeSpreadsheet,
};
