// oxlint-disable-next-line no-unused-vars -- Apps Script runs this spreadsheet trigger by name.
function onOpen(): void {
  SpreadsheetApp.getUi()
    .createMenu("Common Cents")
    .addItem("Update Balance…", "showManualBalanceDialog")
    .addItem("Import Plaid Balances", "importPlaidBalances")
    .addItem("Add Transaction…", "showManualTransactionDialog")
    .addItem("Match Transactions…", "showTransactionMatchingDialog")
    .addItem("Import CSV…", "showCsvImportDialog")
    .addItem("Add Account…", "showAccountCreationDialog")
    .addItem("Reconcile Account…", "showAccountReconciliationDialog")
    .addItem("Connect Plaid Institution…", "showPlaidInstitutionConnectionDialog")
    .addItem("Map Plaid Accounts…", "showPlaidAccountMappingDialog")
    .addItem("Import Plaid Transactions…", "showPlaidTransactionImportDialog")
    .addItem("Import All Plaid Transactions…", "showPlaidTransactionImportAllDialog")
    .addItem("Initialize spreadsheet…", "showSpreadsheetInitializationDialog")
    .addToUi();
}

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showSpreadsheetInitializationDialog(): void {
  const template = HtmlService.createTemplateFromFile("InitializeSpreadsheet");
  template.initializationPreviouslyRun = hasSpreadsheetInitializationRecord_();
  const dialog = template.evaluate().setWidth(440).setHeight(300);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Initialize spreadsheet");
}

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showAccountReconciliationDialog(): void {
  showDialogOrInitializationRequired_("AccountReconciliationDialog", "Reconcile Account", 900, 650);
}

const BOOTSTRAP_STATUS_PROPERTY = "BOOTSTRAP_STATUS_V1";

function hasSpreadsheetInitializationRecord_(): boolean {
  return PropertiesService.getDocumentProperties().getProperty(BOOTSTRAP_RECORD_PROPERTY) !== null;
}

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu dialog entry points.
function showDialogOrInitializationRequired_(
  dialogName: string,
  title: string,
  width: number,
  height: number,
): void {
  const initialized = hasSpreadsheetInitializationRecord_();
  const dialog = HtmlService.createHtmlOutputFromFile(
    initialized ? dialogName : "InitializationRequired",
  )
    .setWidth(initialized ? width : 380)
    .setHeight(initialized ? height : 150);
  SpreadsheetApp.getUi().showModalDialog(
    dialog,
    initialized ? title : "Initialize spreadsheet first",
  );
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function initializeSpreadsheet(): BootstrapResult {
  saveInitializationStatus_("Starting spreadsheet setup…");
  try {
    const definitionJson = (globalThis as { WORKBOOK_DEFINITION_JSON?: string })
      .WORKBOOK_DEFINITION_JSON;
    const result = runSpreadsheetBootstrap_(definitionJson, saveInitializationStatus_);
    saveInitializationStatus_(result.message);
    return result;
  } catch {
    saveInitializationStatus_("Initialization failed before completion.");
    return {
      status: "failed",
      message: "Spreadsheet initialization failed before completion.",
    };
  }
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog through google.script.run.
function getSpreadsheetInitializationStatus(): string | null {
  return PropertiesService.getDocumentProperties().getProperty(BOOTSTRAP_STATUS_PROPERTY);
}

function saveInitializationStatus_(message: string): void {
  PropertiesService.getDocumentProperties().setProperty(BOOTSTRAP_STATUS_PROPERTY, message);
}

// oxlint-disable-next-line no-unused-vars -- Run manually from the Apps Script editor.
function clearBootstrapStateForTesting(): string {
  const properties = PropertiesService.getDocumentProperties();
  properties.deleteProperty(BOOTSTRAP_RECORD_PROPERTY);
  properties.deleteProperty(BOOTSTRAP_STATUS_PROPERTY);
  properties.deleteProperty("COMMON_CENTS_" + BOOTSTRAP_RECORD_PROPERTY);
  properties.deleteProperty("COMMON_CENTS_" + BOOTSTRAP_STATUS_PROPERTY);
  const message = "Bootstrap state cleared. Managed sheets were not changed.";
  Logger.log(message);
  return message;
}

// oxlint-disable-next-line no-unused-vars -- Run manually from the Apps Script editor.
function logDocumentPropertiesForTesting(): string {
  const output = JSON.stringify(PropertiesService.getDocumentProperties().getProperties(), null, 2);
  Logger.log(output);
  return output;
}
