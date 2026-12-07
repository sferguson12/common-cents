function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu("Common Cents")
    .addItem("Initialize spreadsheet…", "showSpreadsheetInitializationDialog")
    .addToUi();
}

function showSpreadsheetInitializationDialog(): void {
  const template = HtmlService.createTemplateFromFile("InitializeSpreadsheet");
  template.initializationPreviouslyRun =
    PropertiesService.getDocumentProperties().getProperty(COMMON_CENTS_BOOTSTRAP_PROPERTY) !== null;
  const dialog = template.evaluate().setWidth(440).setHeight(300);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Initialize spreadsheet");
}

type CommonCentsInitializationStatus = { runId: string; message: string };

const COMMON_CENTS_BOOTSTRAP_STATUS_PROPERTY = "COMMON_CENTS_BOOTSTRAP_STATUS_V1";

function initializeSpreadsheet(runId?: string): CommonCentsBootstrapResult {
  const activeRunId = runId && runId.length <= 128 ? runId : Utilities.getUuid();
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(0)) {
    return { status: "blocked", message: "Spreadsheet initialization is already running." };
  }

  try {
    const definitionJson = (globalThis as { COMMON_CENTS_WORKBOOK_DEFINITION_JSON?: string })
      .COMMON_CENTS_WORKBOOK_DEFINITION_JSON;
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

function getSpreadsheetInitializationStatus(runId: string): CommonCentsInitializationStatus | null {
  if (!runId) return null;
  const value = PropertiesService.getDocumentProperties().getProperty(
    COMMON_CENTS_BOOTSTRAP_STATUS_PROPERTY,
  );
  if (!value) return null;

  try {
    const status = JSON.parse(value) as CommonCentsInitializationStatus;
    return status.runId === runId ? status : null;
  } catch {
    return null;
  }
}

function saveInitializationStatus_(runId: string, message: string): void {
  PropertiesService.getDocumentProperties().setProperty(
    COMMON_CENTS_BOOTSTRAP_STATUS_PROPERTY,
    JSON.stringify({ runId, message } satisfies CommonCentsInitializationStatus),
  );
}

function clearCommonCentsBootstrapStateForTesting(): string {
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(0)) {
    throw new Error("Cannot clear bootstrap state while spreadsheet initialization is running.");
  }

  try {
    PropertiesService.getDocumentProperties().deleteProperty(COMMON_CENTS_BOOTSTRAP_PROPERTY);
    PropertiesService.getDocumentProperties().deleteProperty(
      COMMON_CENTS_BOOTSTRAP_STATUS_PROPERTY,
    );
    const message = "Bootstrap state cleared. Managed sheets were not changed.";
    Logger.log(message);
    return message;
  } finally {
    lock.releaseLock();
  }
}

const bootstrapGlobals = globalThis as Record<string, unknown>;
bootstrapGlobals.onOpen = onOpen;
bootstrapGlobals.showSpreadsheetInitializationDialog = showSpreadsheetInitializationDialog;
bootstrapGlobals.initializeSpreadsheet = initializeSpreadsheet;
bootstrapGlobals.getSpreadsheetInitializationStatus = getSpreadsheetInitializationStatus;
bootstrapGlobals.clearCommonCentsBootstrapStateForTesting =
  clearCommonCentsBootstrapStateForTesting;
bootstrapGlobals.CommonCentsBootstrap = {
  initializeSpreadsheet,
  clearBootstrapStateForTesting: clearCommonCentsBootstrapStateForTesting,
  validateWorkbookDefinition: validateWorkbookDefinition_,
};
