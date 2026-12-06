function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu("Common Cents")
    .addItem("Initialize spreadsheet…", "showSpreadsheetInitializationDialog")
    .addToUi();
}

function showSpreadsheetInitializationDialog(): void {
  const dialog = HtmlService.createHtmlOutputFromFile("InitializeSpreadsheet")
    .setWidth(440)
    .setHeight(300);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Initialize spreadsheet");
}

function initializeSpreadsheet(): CommonCentsBootstrapResult {
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(0)) {
    return { status: "blocked", message: "Spreadsheet initialization is already running." };
  }

  try {
    const definitionJson = (globalThis as { COMMON_CENTS_WORKBOOK_DEFINITION_JSON?: string })
      .COMMON_CENTS_WORKBOOK_DEFINITION_JSON;
    return runSpreadsheetBootstrap_(definitionJson);
  } catch {
    return {
      status: "failed",
      message: "Spreadsheet initialization failed before completion.",
    };
  } finally {
    lock.releaseLock();
  }
}

function clearCommonCentsBootstrapStateForTesting(): string {
  const lock = LockService.getDocumentLock();
  if (!lock || !lock.tryLock(0)) {
    throw new Error("Cannot clear bootstrap state while spreadsheet initialization is running.");
  }

  try {
    PropertiesService.getDocumentProperties().deleteProperty(COMMON_CENTS_BOOTSTRAP_PROPERTY);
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
bootstrapGlobals.clearCommonCentsBootstrapStateForTesting =
  clearCommonCentsBootstrapStateForTesting;
bootstrapGlobals.CommonCentsBootstrap = {
  initializeSpreadsheet,
  clearBootstrapStateForTesting: clearCommonCentsBootstrapStateForTesting,
  validateWorkbookDefinition: validateWorkbookDefinition_,
};
