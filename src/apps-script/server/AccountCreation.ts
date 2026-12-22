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

type IncomeSourceInput = { name: string; institution: string; accountNumber: string };
type IncomeSourceResult =
  | { status: "created"; message: string; id: string }
  | { status: "failed"; message: string };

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
    { id: ACCOUNT_TYPES_TAB_ID, columns: ["type", "managed"] },
  ])[ACCOUNT_TYPES_TAB_ID];
  return [...readManagedAccountTypes_(accountTypesTab)];
}

// oxlint-disable-next-line no-unused-vars -- Called by the Income spreadsheet menu.
function showAddIncomeSourceDialog(): void {
  showDialogOrInitializationRequired_("AddIncomeSource", "Add Income Source", 500, 500);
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
      { id: ACCOUNT_TYPES_TAB_ID, columns: ["type", "managed"] },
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
      { id: ACCOUNT_TYPES_TAB_ID, columns: ["type", "managed"] },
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

type PaycheckSetupDefault = {
  lineItem: string;
  category: string;
  type: "" | "Income" | "Deduction";
  value: "Number" | "Date" | "Currency";
  required: boolean;
  visibility: "Show" | "Hide";
};

const PAYCHECK_SETUP_DEFAULTS: PaycheckSetupDefault[] = [
  {
    lineItem: "Pay Period",
    category: "",
    type: "",
    value: "Number",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Period Start",
    category: "",
    type: "",
    value: "Date",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Period End",
    category: "",
    type: "",
    value: "Date",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Pay Date",
    category: "",
    type: "",
    value: "Date",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Gross Pay",
    category: "Gross Pay",
    type: "Income",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Social Security",
    category: "Social Security",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Medicare",
    category: "Medicare",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Federal Tax",
    category: "Federal Tax",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "State Tax",
    category: "State Tax",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "City Tax",
    category: "City Tax",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Hide",
  },
  {
    lineItem: "Retirement",
    category: "Retirement",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Medical",
    category: "Medical",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Dental",
    category: "Dental",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "Vision",
    category: "Vision",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "HSA",
    category: "HSA",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "FSA",
    category: "FSA",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
  {
    lineItem: "ESPP",
    category: "ESPP",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Hide",
  },
  {
    lineItem: "Net Pay",
    category: "Net Pay",
    type: "Deduction",
    value: "Currency",
    required: true,
    visibility: "Show",
  },
];

// oxlint-disable-next-line no-unused-vars -- Called from AddIncomeSource dialog.
function createIncomeSource(data: IncomeSourceInput): IncomeSourceResult {
  let name: string;
  let institution: string;
  let accountNumber: string;
  try {
    if (!data || typeof data !== "object" || Array.isArray(data))
      throw new Error("Enter valid income source details.");
    name = requiredText_(data.name, "Account name is required.");
    institution = requiredText_(data.institution, "Employer name is required.");
    accountNumber = optionalText_(data.accountNumber, "Account number must be text.");
  } catch (error) {
    return {
      status: "failed",
      message: error instanceof Error ? error.message : "Enter valid income source details.",
    };
  }
  let accountRow = 0;
  let setupStart = 0;
  let writeStarted = false;
  let accountsSheetName = "Accounts";
  let setupSheetName = "Paycheck Setup";
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const resolvedTabs = resolveTabLayout_(spreadsheet, [
      { id: ACCOUNT_TAB_ID, columns: ACCOUNT_COLUMN_IDS },
      { id: ACCOUNT_TYPES_TAB_ID, columns: ["type", "class", "managed"] },
      {
        id: "paycheck-setup",
        columns: [
          "source",
          "name",
          "accountId",
          "lineItem",
          "category",
          "type",
          "value",
          "required",
          "visibility",
          "tags",
          "note",
        ],
      },
      { id: "categories", columns: ["category"] },
    ]);
    const accounts = resolvedTabs[ACCOUNT_TAB_ID];
    const accountTypes = resolvedTabs[ACCOUNT_TYPES_TAB_ID];
    const setup = resolvedTabs["paycheck-setup"];
    accountsSheetName = accounts.sheet.getName();
    setupSheetName = setup.sheet.getName();
    if (!readAllAccountTypes_(accountTypes).has("Paycheck"))
      throw new Error("Paycheck account type is unavailable.");
    const existing = readTabColumns_(accounts, ["type", "institution", "name"]);
    if (
      existing.some(
        (row) => row.type === "Paycheck" && row.institution === institution && row.name === name,
      )
    ) {
      return {
        status: "failed",
        message:
          "A paycheck income source already exists for this employer and account name. Choose a different account name.",
      };
    }
    accountRow = nextAvailableRow_(accounts, ["class"]);
    setupStart = nextSetupBlock_(setup);
    const id = Utilities.getUuid();
    const accountValues: Array<[string, string | number]> = [
      ["name", name],
      ["accountNumber", accountNumber],
      ["accountId", id],
      ["institution", institution],
      ["source", "Manual"],
      ["type", "Paycheck"],
      ["openingBalanceDate", ""],
      ["openingBalance", ""],
      ["visibility", "Show"],
      ["dateAdded", spreadsheetDateSerial_()],
    ];
    const setupValues = PAYCHECK_SETUP_DEFAULTS.map(
      ({ lineItem, category, type, value, required, visibility }) => [
        id,
        lineItem,
        category,
        type,
        value,
        required,
        visibility,
        "",
        "",
      ],
    );
    const definitionJson = (globalThis as { WORKBOOK_DEFINITION_JSON?: string })
      .WORKBOOK_DEFINITION_JSON;
    if (!definitionJson) throw new Error("Workbook setup definitions are unavailable.");
    const definition = JSON.parse(definitionJson) as WorkbookDefinition;
    const setupDefinition = definition.tabs.find((tab) => tab.id === "paycheck-setup");
    const accountDefinition = definition.tabs.find((tab) => tab.id === "accounts");
    if (!setupDefinition) throw new Error("Paycheck Setup definition is unavailable.");
    if (!accountDefinition) throw new Error("Accounts definition is unavailable.");
    const warningDefinitions = ["source", "name", "accountId"].map((id) => {
      const warning = definition.warnings?.find(
        (item) => item.target.tabId === "paycheck-setup" && item.target.columnId === id,
      );
      if (!warning) throw new Error(`Paycheck Setup warning definition is missing for ${id}.`);
      return warning;
    });
    const sourceFormula = definition.formulas?.find(
      (item) => item.target?.tabId === "paycheck-setup" && item.target.columnId === "source",
    )?.formula;
    const nameFormula = definition.formulas?.find(
      (item) => item.target?.tabId === "paycheck-setup" && item.target.columnId === "name",
    )?.formula;
    if (!sourceFormula || !nameFormula)
      throw new Error("Paycheck Setup formula definitions are unavailable.");
    const presentation = { ...definition.presentation, ...setupDefinition.presentation };
    const setupValidations = Object.fromEntries(
      ["category", "type", "value", "required", "visibility"].map((id) => {
        const rule = definition.validations?.find(
          (item) => item.target?.tabId === "paycheck-setup" && item.target.columnId === id,
        );
        if (!rule) throw new Error(`Paycheck Setup validation definition is missing for ${id}.`);
        return [id, buildIncomeSetupValidation_(rule, definition, resolvedTabs)];
      }),
    );
    writeStarted = true;
    if (accountRow > accounts.sheet.getMaxRows())
      accounts.sheet.insertRowsAfter(
        accounts.sheet.getMaxRows(),
        accountRow - accounts.sheet.getMaxRows(),
      );
    accounts.sheet.getRange(accountRow, accounts.columns.accountNumber).setNumberFormat("@");
    accounts.sheet.getRange(accountRow, accounts.columns.accountId).setNumberFormat("@");
    const dateAddedDefinition = accountDefinition.columns.find(
      (column) => column.id === "dateAdded",
    );
    if (dateAddedDefinition?.numberFormat)
      accounts.sheet
        .getRange(accountRow, accounts.columns.dateAdded)
        .setNumberFormat(dateAddedDefinition.numberFormat);
    prepareAccountTypeCell_(accounts, accountTypes, accountRow);
    writeAccountRow_(accounts, accountRow, accountValues);
    if (setupStart + setupValues.length - 1 > setup.sheet.getMaxRows()) {
      setup.sheet.insertRowsAfter(
        setup.sheet.getMaxRows(),
        setupStart + setupValues.length - 1 - setup.sheet.getMaxRows(),
      );
    }
    for (let index = 0; index < setupValues.length; index++) {
      const row = setupStart + index;
      const sourceCell = setup.sheet.getRange(row, setup.columns.source);
      const nameCell = setup.sheet.getRange(row, setup.columns.name);
      if (sourceCell.getFormulaR1C1() === "" && sourceCell.getValue() === "")
        sourceCell.setFormulaR1C1(sourceFormula);
      if (nameCell.getFormulaR1C1() === "" && nameCell.getValue() === "")
        nameCell.setFormulaR1C1(nameFormula);
    }
    writeSetupRuns_(setup, setupStart, setupValues);
    for (const [id, validation] of Object.entries(setupValidations))
      setup.sheet
        .getRange(setupStart, setup.columns[id], setupValues.length, 1)
        .setDataValidation(validation);
    setup.sheet
      .getRange(setupStart, setup.columns.accountId, setupValues.length, 1)
      .setNumberFormat("@");
    for (const column of setupDefinition.columns) {
      const range = setup.sheet.getRange(
        setupStart,
        setup.columns[column.id],
        setupValues.length,
        1,
      );
      range
        .setFontFamily(presentation.fontFamily)
        .setFontSize(presentation.fontSize)
        .setFontColor(presentation.textColor);
      range.setHorizontalAlignment(column.horizontalAlignment ?? "left");
      if (column.numberFormat) range.setNumberFormat(column.numberFormat);
    }
    extendSetupBanding_(
      setup.sheet,
      setupStart + setupValues.length - 1,
      setupDefinition.columns.length,
      presentation,
    );
    extendSetupWarnings_(
      setup.sheet,
      setupStart + setupValues.length - 1,
      setup,
      warningDefinitions,
    );
    SpreadsheetApp.flush();
    return { status: "created", message: "Income source added.", id };
  } catch (error) {
    if (writeStarted)
      return {
        status: "failed",
        message: `Income source creation failed and may be incomplete. Review ${accountsSheetName} row ${accountRow} and ${setupSheetName} rows ${setupStart}-${setupStart + 17} before submitting again.`,
      };
    const message = error instanceof Error ? error.message : "Income source could not be prepared.";
    return {
      status: "failed",
      message: `Income source was not created. Neither ${accountsSheetName} nor ${setupSheetName} was changed. ${message}`,
    };
  }
}

function extendSetupBanding_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  endRow: number,
  columnCount: number,
  presentation: WorkbookPresentation,
): void {
  const bandings = sheet.getBandings();
  const existing = bandings[0];
  const current = existing?.getRange();
  const startColumn = current?.getColumn() ?? 1;
  const columns = current?.getNumColumns() ?? columnCount;
  const end = Math.max(endRow, current?.getLastRow() ?? endRow);
  const range = sheet.getRange(1, startColumn, end, columns);
  const banding = existing
    ? existing.setRange(range)
    : range.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
  if (!existing)
    banding
      .setHeaderRowColor(presentation.headerBackground)
      .setFirstRowColor(presentation.rowColors[0])
      .setSecondRowColor(presentation.rowColors[1]);
}

function buildIncomeSetupValidation_(
  rule: WorkbookValidationDefinition,
  definition: WorkbookDefinition,
  tabs: Record<string, ResolvedTabLayoutTab>,
): GoogleAppsScript.Spreadsheet.DataValidation {
  const builder = SpreadsheetApp.newDataValidation();
  if (rule.criteria === "checkbox") builder.requireCheckbox();
  else if (rule.criteria === "list")
    builder.requireValueInList((rule.values ?? []) as string[], true);
  else if (rule.criteria === "openRange") {
    const [tabId, columnId] = rule.arguments as [string, string];
    const target = tabs[tabId];
    if (!target) throw new Error(`Validation source tab is unavailable: ${tabId}.`);
    const letter = columnNumberToLetters_(target.columns[columnId]);
    builder.requireValueInRange(target.sheet.getRange(`${letter}2:${letter}`), true);
  } else throw new Error(`Unsupported Paycheck Setup validation: ${rule.criteria}.`);
  builder.setAllowInvalid(rule.allowInvalid);
  if (rule.helpText) builder.setHelpText(rule.helpText);
  return builder.build();
}

function extendSetupWarnings_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  endRow: number,
  setup: ResolvedTabLayoutTab,
  warnings: WorkbookWarningDefinition[],
): void {
  const protections = sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE);
  for (const id of ["source", "name", "accountId"]) {
    const warning = warnings.find(
      (item) => item.target.tabId === "paycheck-setup" && item.target.columnId === id,
    )!;
    const description = `Bootstrap: ${warning.id} — ${warning.description}`;
    const protection = protections.find((item) => item.getDescription() === description);
    const current = protection?.getRange();
    const end = Math.max(endRow, current?.getLastRow() ?? endRow);
    const range = sheet.getRange(2, setup.columns[id], end - 1, 1);
    if (protection) protection.setRange(range);
    else range.protect().setDescription(description).setWarningOnly(true);
  }
}

function writeSetupRuns_(
  tab: ResolvedTabLayoutTab,
  start: number,
  rows: Array<Array<string | boolean>>,
): void {
  const ids = [
    "accountId",
    "lineItem",
    "category",
    "type",
    "value",
    "required",
    "visibility",
    "tags",
    "note",
  ];
  const ordered = ids
    .map((id, index) => ({ id, index, column: tab.columns[id] }))
    .sort((a, b) => a.column - b.column);
  let run = [ordered[0]];
  const writeRun = () => {
    const startColumn = run[0].column;
    const values = rows.map((row) =>
      run.map(({ index }) =>
        typeof row[index] === "string" ? literalValue_(row[index] as string) : row[index],
      ),
    );
    tab.sheet.getRange(start, startColumn, rows.length, run.length).setValues(values);
  };
  for (const item of ordered.slice(1)) {
    const previous = run[run.length - 1];
    if (item.column === previous.column + 1) run.push(item);
    else {
      writeRun();
      run = [item];
    }
  }
  writeRun();
}

function readAllAccountTypes_(tab: ResolvedTabLayoutTab): Set<string> {
  const count = Math.max(0, tab.sheet.getLastRow() - 1);
  return new Set(
    count
      ? (tab.sheet
          .getRange(2, tab.columns.type, count, 1)
          .getValues()
          .flat()
          .filter((value) => typeof value === "string" && value !== "") as string[])
      : [],
  );
}

function nextAvailableRow_(tab: ResolvedTabLayoutTab, ignoredColumns: string[]): number {
  const lastRow = tab.sheet.getLastRow();
  const lastColumn = tab.sheet.getLastColumn();
  let tail = 1;
  if (lastRow > 1 && lastColumn > 0) {
    const values = tab.sheet.getRange(2, 1, lastRow - 1, lastColumn).getValues();
    const formulas = tab.sheet.getRange(2, 1, lastRow - 1, lastColumn).getFormulas();
    const ignored = new Set(ignoredColumns.map((id) => tab.columns[id] - 1));
    for (let row = 0; row < values.length; row++) {
      if (
        values[row].some((value, col) => !ignored.has(col) && value !== "" && value !== null) ||
        formulas[row].some((formula, col) => !ignored.has(col) && formula !== "")
      )
        tail = row + 2;
    }
  }
  return Math.max(2, tail + 1);
}

function nextSetupBlock_(tab: ResolvedTabLayoutTab): number {
  const lastRow = tab.sheet.getLastRow();
  let tail = 1;
  if (lastRow > 1) {
    const accountIds = tab.sheet.getRange(2, tab.columns.accountId, lastRow - 1, 1).getValues();
    for (let row = 0; row < accountIds.length; row++) {
      if (accountIds[row][0] !== "" && accountIds[row][0] !== null) tail = row + 2;
    }
  }
  return Math.max(2, tail + 1);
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

function validateAccountType_(tab: ResolvedTabLayoutTab, type: string): void {
  if (!readManagedAccountTypes_(tab).has(type)) {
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
