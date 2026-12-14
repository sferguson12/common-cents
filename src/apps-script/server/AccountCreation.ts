type AccountSource = "Manual" | "CSV";
type ManualAccountInput = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  source: AccountSource;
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
};

const ACCOUNT_TAB_ID = "accounts";
const ACCOUNT_TYPES_TAB_ID = "account-types";
const ACCOUNT_COLUMN_IDS = [
  "name",
  "accountNumber",
  "accountId",
  "institution",
  "source",
  "type",
  "class",
  "visibility",
  "dateAdded",
];

const ACCOUNT_CLASS_FORMULA_R1C1 =
  '=IF(INDEX(COLUMN_REF("accounts","type"),ROW()-1)="","",XLOOKUP(INDEX(COLUMN_REF("accounts","type"),ROW()-1),COLUMN_REF("account-types","type"),COLUMN_REF("account-types","class")))';

// oxlint-disable-next-line no-unused-vars -- Called from the Add Account dialog.
function getAccountTypes(): string[] {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
  const accountTypesTab = resolveTabLayout_(spreadsheet, [
    { id: ACCOUNT_TYPES_TAB_ID, columns: ["type"] },
  ])[ACCOUNT_TYPES_TAB_ID];
  return readAccountTypes_(accountTypesTab);
}

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showAccountCreationDialog(): void {
  showDialogOrInitializationRequired_("AccountCreation", "Add Account", 500, 560);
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
    const resolvedTabs = resolveTabLayout_(spreadsheet, [
      { id: ACCOUNT_TAB_ID, columns: ACCOUNT_COLUMN_IDS },
      { id: ACCOUNT_TYPES_TAB_ID, columns: ["type"] },
    ]);
    const resolved = resolvedTabs[ACCOUNT_TAB_ID];
    const accountTypesTab = resolvedTabs[ACCOUNT_TYPES_TAB_ID];
    validateAccountType_(accountTypesTab, input.type);
    const targetRow = nextAccountRow_(resolved);

    const accountId = Utilities.getUuid();
    const accountValues = createAccountValues_(input, accountId);

    prepareAccountTypeCell_(resolved, accountTypesTab, targetRow);
    writeStarted = true;
    writeAccountRow_(resolved, targetRow, accountValues);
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
  if (typeof data.type !== "string" || data.type.trim() === "") {
    throw new Error("Account type is required.");
  }
  const type = data.type;
  const source = requiredText_(data.source, "Select Manual or CSV as the account source.");
  if (source !== "Manual" && source !== "CSV") {
    throw new Error("Select Manual or CSV as the account source.");
  }
  const accountNumber = optionalText_(data.accountNumber, "Account number must be text.");
  const institution = optionalText_(data.institution, "Institution must be text.").trim();
  return { name, accountNumber, institution, type, source };
}

function readAccountTypes_(tab: ResolvedTabLayoutTab): string[] {
  return readTabColumns_(tab, ["type"]).flatMap((row) => {
    const value = row.type;
    return typeof value === "string" && value.trim() !== "" ? [value] : [];
  });
}

function validateAccountType_(tab: ResolvedTabLayoutTab, type: string): void {
  if (!readAccountTypes_(tab).includes(type)) {
    throw new Error(
      "That account type is no longer available. Reopen this dialog and choose an available type.",
    );
  }
}

function prepareAccountTypeCell_(
  accounts: ResolvedTabLayoutTab,
  accountTypes: ResolvedTabLayoutTab,
  row: number,
): void {
  const catalogColumn = columnNumberToLetters_(accountTypes.columns.type);
  const validation = SpreadsheetApp.newDataValidation()
    .requireValueInRange(accountTypes.sheet.getRange(`${catalogColumn}2:${catalogColumn}`), true)
    .setAllowInvalid(false)
    .build();
  accounts.sheet
    .getRange(row, accounts.columns.type)
    .setNumberFormat("@")
    .setDataValidation(validation);

  const classCell = accounts.sheet.getRange(row, accounts.columns.class);
  if (classCell.getFormula() === "" && classCell.getValue() === "") {
    classCell.setFormulaR1C1(ACCOUNT_CLASS_FORMULA_R1C1);
  }
}

function nextAccountRow_(resolved: ResolvedTabLayoutTab): number {
  const lastRow = resolved.sheet.getLastRow();
  const lastColumn = resolved.sheet.getLastColumn();
  let lastOccupiedRow = 1;
  if (lastRow >= 2) {
    const rowCount = lastRow - 1;
    const range = resolved.sheet.getRange(2, 1, rowCount, lastColumn);
    const values = range.getValues();
    const formulas = range.getFormulas();
    const classColumn = resolved.columns.class - 1;
    for (let index = 0; index < rowCount; index++) {
      const hasContentOutsideClass = values[index].some(
        (value, column) => column !== classColumn && value !== "" && value !== null,
      );
      const hasFormulaOutsideClass = formulas[index].some(
        (formula, column) => column !== classColumn && formula !== "",
      );
      if (hasContentOutsideClass || hasFormulaOutsideClass) lastOccupiedRow = index + 2;
    }
  }
  const row = Math.max(2, lastOccupiedRow + 1);
  const rowsToAdd = row - resolved.sheet.getMaxRows();
  if (rowsToAdd > 0) resolved.sheet.insertRowsAfter(resolved.sheet.getMaxRows(), rowsToAdd);
  return row;
}

function createAccountValues_(
  input: AccountInput,
  accountId: string,
): Array<[string, string | number]> {
  return [
    ["name", input.name],
    ["accountNumber", input.accountNumber],
    ["accountId", accountId],
    ["institution", input.institution],
    ["source", input.source],
    ["type", input.type],
    ["visibility", "Show"],
    ["dateAdded", spreadsheetDateSerial_()],
  ];
}

function writeAccountRow_(
  resolved: ResolvedTabLayoutTab,
  row: number,
  values: Array<[string, string | number]>,
): void {
  for (const [columnId, value] of values) {
    resolved.sheet
      .getRange(row, resolved.columns[columnId])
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
