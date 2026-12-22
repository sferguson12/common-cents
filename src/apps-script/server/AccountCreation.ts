type AccountSource = "Manual" | "CSV" | "Plaid";
type ManualAccountInput = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  source: "Manual" | "CSV";
  openingBalanceDate: string;
  openingBalance: string;
};

type ManualAccountResult =
  | { status: "created"; message: string; id: string }
  | { status: "failed"; message: string };

type PlaidAccountCreationInput = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  openingBalanceDate: string;
  openingBalance: string;
  itemId: string;
  plaidAccountId: string;
  plaidAccountType: string;
};

type PlaidAccountCreationResult =
  | {
      status: "created";
      message: string;
      account: { id: string; name: string; institution: string };
    }
  | { status: "failed"; message: string };

type AccountInput = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  source: AccountSource;
  openingBalanceDate: string;
  openingBalance: number;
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
  "openingBalanceDate",
  "openingBalance",
  "visibility",
  "dateAdded",
];
const PLAID_ACCOUNT_COLUMN_IDS = [
  ...ACCOUNT_COLUMN_IDS,
  "sourceConnectionId",
  "sourceAccountId",
  "sourceAccountType",
];

const ACCOUNT_CLASS_FORMULA_R1C1 =
  '=IF(INDEX(COLUMN_REF("accounts","type"),ROW()-1)="","",XLOOKUP(INDEX(COLUMN_REF("accounts","type"),ROW()-1),COLUMN_REF("account-types","type"),COLUMN_REF("account-types","class")))';

// oxlint-disable-next-line no-unused-vars -- Called from the Add Account dialog.
function getAccountTypes(): string[] {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
  const accountTypesTab = resolveTabLayout_(spreadsheet, [
    { id: ACCOUNT_TYPES_TAB_ID, columns: ["type", "class"] },
  ])[ACCOUNT_TYPES_TAB_ID];
  return readAccountTypes_(accountTypesTab, true);
}

// oxlint-disable-next-line no-unused-vars -- Called by the spreadsheet menu.
function showAccountCreationDialog(): void {
  if (!hasSpreadsheetInitializationRecord_()) {
    showDialogOrInitializationRequired_("AccountCreation", "Add Account", 500, 680);
    return;
  }
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
  const template = HtmlService.createTemplateFromFile("AccountCreation");
  template.today = Utilities.formatDate(
    new Date(),
    spreadsheet.getSpreadsheetTimeZone(),
    "yyyy-MM-dd",
  );
  SpreadsheetApp.getUi().showModalDialog(
    template.evaluate().setWidth(500).setHeight(680),
    "Add Account",
  );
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
  let targetRow = 0;
  let writeStarted = false;
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const resolvedTabs = resolveTabLayout_(spreadsheet, [
      { id: ACCOUNT_TAB_ID, columns: ACCOUNT_COLUMN_IDS },
      { id: ACCOUNT_TYPES_TAB_ID, columns: ["type", "class"] },
    ]);
    const resolved = resolvedTabs[ACCOUNT_TAB_ID];
    const accountTypesTab = resolvedTabs[ACCOUNT_TYPES_TAB_ID];
    validateAccountType_(accountTypesTab, input.type);
    targetRow = nextAccountRow_(resolved);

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
        status: "failed",
        message: `Account creation failed, please review row ${targetRow} in Accounts.`,
      };
    }
    const message =
      error instanceof Error ? error.message : "Account creation could not be prepared.";
    return { status: "failed", message };
  }
}

// oxlint-disable-next-line no-unused-vars -- Called from PlaidAccountMapping dialog.
function createPlaidAccount(data: PlaidAccountCreationInput): PlaidAccountCreationResult {
  let input: AccountInput;
  try {
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Enter valid account details.");
    }
    for (const value of [data.itemId, data.plaidAccountId, data.plaidAccountType]) {
      if (typeof value !== "string" || value.trim() === "") {
        throw new Error("Plaid account details are unavailable. Reopen this dialog.");
      }
    }
    const validated = validateManualAccountInput_({ ...data, source: "Manual" });
    input = { ...validated, source: "Plaid" };
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Enter valid account details.",
    };
  }

  let targetRow = 0;
  let writeStarted = false;
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const resolvedTabs = resolveTabLayout_(spreadsheet, [
      { id: ACCOUNT_TAB_ID, columns: PLAID_ACCOUNT_COLUMN_IDS },
      { id: ACCOUNT_TYPES_TAB_ID, columns: ["type", "class"] },
    ]);
    const resolved = resolvedTabs[ACCOUNT_TAB_ID];
    const accountTypesTab = resolvedTabs[ACCOUNT_TYPES_TAB_ID];
    validateAccountType_(accountTypesTab, input.type);
    const accountRows = readTabColumns_(resolved, [
      "source",
      "sourceConnectionId",
      "sourceAccountId",
    ]);
    if (
      accountRows.some(
        (row) =>
          row.source === "Plaid" &&
          row.sourceConnectionId === data.itemId &&
          row.sourceAccountId === data.plaidAccountId,
      )
    ) {
      return {
        status: "failed",
        message: "This Plaid account is already mapped. Reopen the mapping dialog.",
      };
    }

    const sourceColumns = [
      resolved.columns.source,
      resolved.columns.sourceConnectionId,
      resolved.columns.sourceAccountId,
      resolved.columns.sourceAccountType,
    ];
    if (
      sourceColumns.some((column, index) => index > 0 && column !== sourceColumns[index - 1] + 1)
    ) {
      return {
        status: "failed",
        message:
          "The Accounts source columns are not in the required order. Check setup and try again.",
      };
    }

    targetRow = nextAccountRow_(resolved);
    const accountId = Utilities.getUuid();
    const accountValues = createAccountValues_(input, accountId).filter(
      ([columnId]) => columnId !== "source",
    );
    prepareAccountTypeCell_(resolved, accountTypesTab, targetRow);
    writeStarted = true;
    writeAccountRow_(resolved, targetRow, accountValues);
    resolved.sheet
      .getRange(targetRow, resolved.columns.source, 1, 4)
      .setValues(
        [["Plaid", data.itemId, data.plaidAccountId, data.plaidAccountType]].map((row) =>
          row.map((value) => literalValue_(value)),
        ),
      );
    SpreadsheetApp.flush();
    return {
      status: "created",
      message: "Account added and mapped.",
      account: { id: accountId, name: input.name, institution: input.institution },
    };
  } catch (error) {
    if (writeStarted) {
      return {
        status: "failed",
        message: `Account creation failed, please review row ${targetRow} in Accounts.`,
      };
    }
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Account creation could not be prepared.",
    };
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
  const openingBalanceDate = requiredText_(
    data.openingBalanceDate,
    "Opening balance date is required.",
  );
  const openingBalance = parseOpeningBalance_(data.openingBalance);
  return {
    name,
    accountNumber,
    institution,
    type,
    source,
    openingBalanceDate,
    openingBalance,
  };
}

function parseOpeningBalance_(value: string): number {
  if (typeof value !== "string" || !/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim())) {
    throw new Error("Enter a valid opening balance.");
  }
  const trimmed = value.trim();
  const decimalIndex = trimmed.indexOf(".");
  const truncated =
    decimalIndex < 0
      ? trimmed
      : `${trimmed.slice(0, decimalIndex)}.${trimmed.slice(decimalIndex + 1, decimalIndex + 3)}`;
  const amount = Number(truncated);
  if (!isFiniteNumber_(amount)) throw new Error("Enter a valid opening balance.");
  return amount;
}

function readAccountTypes_(tab: ResolvedTabLayoutTab, financialOnly = false): string[] {
  return readTabColumns_(tab, ["type", "class"]).flatMap((row) => {
    const value = row.type;
    return typeof value === "string" &&
      value.trim() !== "" &&
      (!financialOnly || row.class === "Asset" || row.class === "Liability")
      ? [value]
      : [];
  });
}

function validateAccountType_(tab: ResolvedTabLayoutTab, type: string): void {
  if (!readAccountTypes_(tab, true).includes(type)) {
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
    ["openingBalanceDate", accountDateSerial_(input.openingBalanceDate)],
    ["openingBalance", input.openingBalance],
    ["visibility", "Show"],
    ["dateAdded", spreadsheetDateSerial_()],
  ];
}

function accountDateSerial_(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid opening balance date.");
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("Enter a valid opening balance date.");
  }
  const timezone = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const today = Utilities.formatDate(new Date(), timezone, "yyyy-MM-dd");
  if (value > today) throw new Error("Opening balance date cannot be in the future.");
  return (date.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000;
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
