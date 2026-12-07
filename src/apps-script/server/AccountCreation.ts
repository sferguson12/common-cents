type AccountSource_ = "Manual" | "CSV";
type AccountClass_ = "Asset" | "Liability";

type ManualAccountInput_ = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  source: AccountSource_;
  accountClass: AccountClass_;
};

type ManualAccountResult_ = {
  status: "created" | "failed" | "uncertain";
  message: string;
  id?: string;
};

type AccountWorkbookColumn_ = { id: string; header: string };
type AccountWorkbookTab_ = {
  id: string;
  name: string;
  minimumDataRows: number;
  columns: AccountWorkbookColumn_[];
};
type AccountWorkbookDefinition_ = { tabs: AccountWorkbookTab_[] };
type ResolvedAccounts_ = {
  sheet: GoogleAppsScript.Spreadsheet.Sheet;
  tab: AccountWorkbookTab_;
  columns: Record<string, number>;
};
type AccountInput_ = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  source: AccountSource_;
  accountClass: AccountClass_;
};

const ACCOUNT_TAB_ID_ = "accounts";
const TAB_LAYOUT_SHEET_NAME_ = "Tab Layout";

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showAccountCreationDialog(): void {
  const dialog = HtmlService.createHtmlOutputFromFile("AccountCreation")
    .setWidth(500)
    .setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Add Account");
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog with google.script.run.
function createManualAccount(data: ManualAccountInput_): ManualAccountResult_ {
  let input: AccountInput_;
  try {
    input = validateManualAccountInput_(data);
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Enter valid account details.",
    };
  }
  let writeStarted = false;
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const resolved = resolveAccounts_(spreadsheet);
    const targetRow = findAvailableAccountRow_(resolved);
    if (targetRow === null) {
      throw new Error("The Accounts tab has no available row within its configured allocation.");
    }

    const accountId = Utilities.getUuid();
    const newRow = createAccountRow_(input, accountId, resolved);

    writeStarted = true;
    writeAccountRow_(resolved, targetRow, newRow);
    SpreadsheetApp.flush();
    return { status: "created", message: "Account added.", id: accountId };
  } catch (error) {
    if (writeStarted) {
      return {
        status: "uncertain",
        message: "The save may have completed. Check the Accounts tab before submitting again.",
      };
    }
    const message =
      error instanceof Error ? error.message : "Account creation could not be prepared.";
    return { status: "failed", message };
  }
}

function validateManualAccountInput_(data: ManualAccountInput_): AccountInput_ {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Enter valid account details.");
  }
  const name = requiredText_(data.name, "Account name is required.");
  const type = requiredText_(data.type, "Account type is required.");
  const source = requiredText_(data.source, "Select Manual or CSV as the account source.");
  if (source !== "Manual" && source !== "CSV") {
    throw new Error("Select Manual or CSV as the account source.");
  }
  const accountClass = requiredText_(data.accountClass, "Select Asset or Liability.");
  if (accountClass !== "Asset" && accountClass !== "Liability") {
    throw new Error("Select Asset or Liability.");
  }
  const accountNumber = optionalText_(data.accountNumber, "Account number must be text.");
  const institution = optionalText_(data.institution, "Institution must be text.").trim();
  return { name, accountNumber, institution, type, source, accountClass };
}

function resolveAccounts_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): ResolvedAccounts_ {
  const rawDefinition = (globalThis as Record<string, unknown>).WORKBOOK_DEFINITION_JSON;
  if (typeof rawDefinition !== "string") throw new Error("The workbook definition is unavailable.");
  let definition: AccountWorkbookDefinition_;
  try {
    definition = JSON.parse(rawDefinition) as AccountWorkbookDefinition_;
  } catch {
    throw new Error("The workbook definition is invalid.");
  }
  const tab = definition.tabs?.find((candidate) => candidate.id === ACCOUNT_TAB_ID_);
  if (
    !tab ||
    !Number.isInteger(tab.minimumDataRows) ||
    tab.minimumDataRows < 1 ||
    !Array.isArray(tab.columns) ||
    tab.columns.length === 0
  ) {
    throw new Error("The Accounts workbook definition is incomplete.");
  }
  const configuredColumnIds = new Set(tab.columns.map((column) => column.id));
  if (
    configuredColumnIds.size !== tab.columns.length ||
    [
      "name",
      "accountNumber",
      "accountId",
      "institution",
      "source",
      "type",
      "class",
      "visibility",
      "dateAdded",
    ].some((id) => !configuredColumnIds.has(id))
  ) {
    throw new Error("The Accounts workbook definition is incomplete.");
  }

  const layout = spreadsheet.getSheetByName(TAB_LAYOUT_SHEET_NAME_);
  if (!layout)
    throw new Error("Tab Layout is missing. Initialize the spreadsheet before adding accounts.");
  const lastLayoutRow = layout.getLastRow();
  if (lastLayoutRow < 2) throw new Error("Accounts mapping is incomplete.");
  const mappingValues = layout.getRange(2, 1, lastLayoutRow - 1, 5).getValues();
  const accountMappings = mappingValues.filter((row) => row[0] === ACCOUNT_TAB_ID_);
  if (accountMappings.length !== tab.columns.length) {
    throw new Error("Accounts mapping is incomplete.");
  }

  const columns: Record<string, number> = {};
  let sheetName = "";
  const usedPositions = new Set<number>();
  for (const mapping of accountMappings) {
    const columnId = String(mapping[2] ?? "");
    const mappedSheetName = String(mapping[1] ?? "");
    const mappedHeader = String(mapping[3] ?? "");
    const position = Number(mapping[4]);
    if (
      !configuredColumnIds.has(columnId) ||
      columns[columnId] !== undefined ||
      !mappedSheetName ||
      !mappedHeader ||
      !Number.isInteger(position) ||
      position < 1 ||
      usedPositions.has(position)
    ) {
      throw new Error("Accounts mapping is incomplete.");
    }
    if (sheetName && sheetName !== mappedSheetName) {
      throw new Error("Accounts mappings point to different sheets.");
    }
    sheetName = mappedSheetName;
    columns[columnId] = position;
    usedPositions.add(position);
  }
  if (Object.keys(columns).length !== tab.columns.length) {
    throw new Error("Accounts mapping is incomplete.");
  }
  const sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) throw new Error("The Accounts sheet named in Tab Layout is unavailable.");
  const headerWidth = Math.max(sheet.getLastColumn(), ...Object.values(columns));
  const headers = sheet.getRange(1, 1, 1, headerWidth).getValues()[0];
  for (const mapping of accountMappings) {
    const columnId = String(mapping[2]);
    const position = columns[columnId];
    const matchingPositions = headers.flatMap((header, index) =>
      header === mapping[3] ? [index + 1] : [],
    );
    if (matchingPositions.length !== 1 || matchingPositions[0] !== position) {
      throw new Error(
        "Accounts headers do not match Tab Layout. Resolve the mapping before adding accounts.",
      );
    }
  }
  if (sheet.getMaxRows() < tab.minimumDataRows + 1) {
    throw new Error("The Accounts tab has fewer rows than its configured allocation.");
  }
  return { sheet, tab, columns };
}

function findAvailableAccountRow_(resolved: ResolvedAccounts_): number | null {
  const rowCount = resolved.tab.minimumDataRows;
  const names = resolved.sheet.getRange(2, resolved.columns.name, rowCount, 1).getValues();
  const accountIds = resolved.sheet
    .getRange(2, resolved.columns.accountId, rowCount, 1)
    .getValues();
  const index = names.findIndex(
    ([name], rowIndex) => isBlankAccountKey_(name) && isBlankAccountKey_(accountIds[rowIndex][0]),
  );
  return index === -1 ? null : index + 2;
}

function isBlankAccountKey_(value: unknown): boolean {
  return value === "" || value === null;
}

function createAccountRow_(
  input: AccountInput_,
  accountId: string,
  resolved: ResolvedAccounts_,
): unknown[] {
  const values = Array<unknown>(
    Math.max(resolved.sheet.getLastColumn(), ...Object.values(resolved.columns)),
  ).fill("");
  const setValue = (columnId: string, value: unknown): void => {
    values[resolved.columns[columnId] - 1] = value;
  };
  setValue("name", input.name);
  setValue("accountNumber", input.accountNumber);
  setValue("accountId", accountId);
  setValue("institution", input.institution);
  setValue("source", input.source);
  setValue("type", input.type);
  setValue("class", input.accountClass);
  setValue("visibility", "Show");
  setValue("dateAdded", spreadsheetDateSerial_());
  return values;
}

function writeAccountRow_(resolved: ResolvedAccounts_, row: number, values: unknown[]): void {
  for (const column of Object.values(resolved.columns)) {
    const value = values[column - 1];
    resolved.sheet
      .getRange(row, column)
      .setValue(typeof value === "string" ? literalValue_(value) : value);
  }
}

function spreadsheetDateSerial_(): number {
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const parts = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd").split("-").map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part))) {
    throw new Error("The spreadsheet date could not be determined.");
  }
  const date = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  const epoch = Date.UTC(1899, 11, 30);
  return (date - epoch) / 86_400_000;
}
