type AccountSource = "Manual" | "CSV";
type AccountClass = "Asset" | "Liability";

type ManualAccountInput = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  source: AccountSource;
  accountClass: AccountClass;
};

type ManualAccountResult = {
  status: "created" | "failed" | "uncertain";
  message: string;
  id?: string;
};

type AccountInput = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  source: AccountSource;
  accountClass: AccountClass;
};

const ACCOUNT_TAB_ID = "accounts";
const ACCOUNT_COLUMN_IDS = [
  "name",
  "accountNumber",
  "accountId",
  "institution",
  "source",
  "type",
  "class",
  "group",
  "visibility",
  "sourceConnectionId",
  "sourceAccountId",
  "closedDate",
  "dateAdded",
  "note",
  "metadata",
];

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showAccountCreationDialog(): void {
  const dialog = HtmlService.createHtmlOutputFromFile("AccountCreation")
    .setWidth(500)
    .setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(dialog, "Add Account");
}

// oxlint-disable-next-line no-unused-vars -- Called from the dialog with google.script.run.
function createManualAccount(data: ManualAccountInput): ManualAccountResult {
  let input: AccountInput;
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
    const resolved = resolveTabLayout_(spreadsheet, [
      { id: ACCOUNT_TAB_ID, columns: ACCOUNT_COLUMN_IDS },
    ])[ACCOUNT_TAB_ID];
    const targetRow = nextAccountRow_(resolved);
    if (targetRow === null) {
      throw new Error("The Accounts tab has no empty row available.");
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

function validateManualAccountInput_(data: ManualAccountInput): AccountInput {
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

function nextAccountRow_(resolved: ResolvedTabLayoutTab): number | null {
  const row = Math.max(2, resolved.sheet.getLastRow() + 1);
  return row <= resolved.sheet.getMaxRows() ? row : null;
}

function createAccountRow_(
  input: AccountInput,
  accountId: string,
  resolved: ResolvedTabLayoutTab,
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

function writeAccountRow_(resolved: ResolvedTabLayoutTab, row: number, values: unknown[]): void {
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
