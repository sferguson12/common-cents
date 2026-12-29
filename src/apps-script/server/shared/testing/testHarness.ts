import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { transformSync } from "esbuild";

export type Cell = string | number | boolean | null;
type AccountDefinition = { id: string; header: string };

export const accountColumns: AccountDefinition[] = [
  { id: "name", header: "Name" },
  { id: "accountNumber", header: "Account #" },
  { id: "accountId", header: "Account ID" },
  { id: "institution", header: "Institution" },
  { id: "source", header: "Source" },
  { id: "type", header: "Type" },
  { id: "class", header: "Class" },
  { id: "group", header: "Group" },
  { id: "openingBalanceDate", header: "Opening Balance Date" },
  { id: "openingBalance", header: "Opening Balance" },
  { id: "visibility", header: "Visibility" },
  { id: "sourceConnectionId", header: "Source Connection ID" },
  { id: "sourceAccountId", header: "Source Account ID" },
  { id: "sourceAccountType", header: "Source Account Type" },
  { id: "closedDate", header: "Closed Date" },
  { id: "dateAdded", header: "Date Added" },
  { id: "note", header: "Note" },
  { id: "metadata", header: "Metadata" },
  { id: "sortedAccount", header: "Sorted Account" },
  { id: "sortedAccountId", header: "Sorted Account ID" },
  { id: "sortedInstitution", header: "Sorted Institution" },
];

export const physicalOrder = [
  "accountId",
  "institution",
  "name",
  "accountNumber",
  "visibility",
  "source",
  "sourceConnectionId",
  "sourceAccountId",
  "sourceAccountType",
  "type",
  "class",
  "group",
  "openingBalanceDate",
  "openingBalance",
  "closedDate",
  "dateAdded",
  "note",
  "metadata",
  "sortedAccount",
  "sortedAccountId",
  "sortedInstitution",
];

export class FakeRange {
  constructor(
    private readonly sheet: FakeSheet,
    private readonly row: number,
    private readonly column: number,
    private readonly rows: number,
    private readonly columns: number,
  ) {}

  getValues(): Cell[][] {
    return Array.from({ length: this.rows }, (_, rowIndex) =>
      Array.from(
        { length: this.columns },
        (_, columnIndex) =>
          this.sheet.values[this.row - 1 + rowIndex]?.[this.column - 1 + columnIndex] ?? "",
      ),
    );
  }

  getFormulas(): string[][] {
    return Array.from({ length: this.rows }, (_, rowIndex) =>
      Array.from(
        { length: this.columns },
        (_, columnIndex) =>
          this.sheet.formulas[this.row - 1 + rowIndex]?.[this.column - 1 + columnIndex] ?? "",
      ),
    );
  }

  getFormulasR1C1(): string[][] {
    return this.getFormulas();
  }

  getValue(): Cell {
    return this.sheet.values[this.row - 1]?.[this.column - 1] ?? "";
  }

  getFormula(): string {
    return this.sheet.formulas[this.row - 1]?.[this.column - 1] ?? "";
  }
  getFormulaR1C1(): string {
    return this.getFormula();
  }

  getColumn(): number {
    return this.column;
  }
  getNumColumns(): number {
    return this.columns;
  }
  getLastRow(): number {
    return this.row + this.rows - 1;
  }
  setFontFamily(value: string): FakeRange {
    this.sheet.formatCalls.push(`font:${this.row}:${this.column}:${value}`);
    return this;
  }
  setFontSize(value: number): FakeRange {
    this.sheet.formatCalls.push(`size:${this.row}:${this.column}:${value}`);
    return this;
  }
  setFontColor(value: string): FakeRange {
    this.sheet.formatCalls.push(`color:${this.row}:${this.column}:${value}`);
    return this;
  }
  setHorizontalAlignment(value: string): FakeRange {
    this.sheet.formatCalls.push(`align:${this.row}:${this.column}:${value}`);
    return this;
  }
  protect(): FakeProtection {
    const protection = new FakeProtection(this);
    this.sheet.protections.push(protection);
    return protection;
  }
  applyRowBanding(_theme: unknown, _header: boolean, _footer: boolean): FakeBanding {
    const banding = new FakeBanding(this);
    this.sheet.bandings.push(banding);
    return banding;
  }

  setValues(values: Cell[][]): FakeRange {
    values.forEach((row, rowIndex) =>
      row.forEach((value, columnIndex) => {
        const targetRow = this.row - 1 + rowIndex;
        const targetColumn = this.column - 1 + columnIndex;
        if (!this.sheet.values[targetRow]) this.sheet.values[targetRow] = [];
        if (!this.sheet.formulas[targetRow]) this.sheet.formulas[targetRow] = [];
        this.sheet.values[targetRow][targetColumn] =
          typeof value === "string" && value.startsWith("'=") ? value.slice(1) : value;
        this.sheet.formulas[targetRow][targetColumn] = "";
      }),
    );
    this.sheet.writeCount += 1;
    return this;
  }

  setValue(value: Cell): FakeRange {
    const targetRow = this.row - 1;
    const targetColumn = this.column - 1;
    this.sheet.values[targetRow][targetColumn] =
      typeof value === "string" && value.startsWith("'=") ? value.slice(1) : value;
    this.sheet.formulas[targetRow][targetColumn] = "";
    this.sheet.writeCount += 1;
    return this;
  }

  setFormula(formula: string): FakeRange {
    this.sheet.formulas[this.row - 1][this.column - 1] = formula;
    this.sheet.values[this.row - 1][this.column - 1] = "formula result";
    this.sheet.writeCount += 1;
    return this;
  }

  setFormulaR1C1(formula: string): FakeRange {
    return this.setFormula(formula);
  }

  setFormulasR1C1(formulas: string[][]): FakeRange {
    formulas.forEach((row, rowIndex) =>
      row.forEach((formula, columnIndex) => {
        this.sheet.formulas[this.row - 1 + rowIndex][this.column - 1 + columnIndex] = formula;
        this.sheet.values[this.row - 1 + rowIndex][this.column - 1 + columnIndex] =
          "formula result";
      }),
    );
    this.sheet.writeCount += 1;
    return this;
  }

  setNumberFormat(_format: string): FakeRange {
    this.sheet.formatCalls.push(`number:${this.row}:${this.column}:${_format}`);
    return this;
  }

  setDataValidation(_validation: unknown): FakeRange {
    this.sheet.validationWrites.push(`${this.row}:${this.column}:${this.rows}:${this.columns}`);
    return this;
  }

  clearContent(): FakeRange {
    for (let row = this.row - 1; row < this.row - 1 + this.rows; row += 1) {
      for (let column = this.column - 1; column < this.column - 1 + this.columns; column += 1) {
        this.sheet.values[row][column] = "";
        this.sheet.formulas[row][column] = "";
      }
    }
    return this;
  }
}

class FakeProtection {
  description = "";
  constructor(private range: FakeRange) {}
  getDescription(): string {
    return this.description;
  }
  getRange(): FakeRange {
    return this.range;
  }
  setRange(range: FakeRange): FakeProtection {
    this.range = range;
    return this;
  }
  setDescription(description: string): FakeProtection {
    this.description = description;
    return this;
  }
  setWarningOnly(_value: boolean): FakeProtection {
    return this;
  }
}

class FakeBanding {
  colorWrites = 0;
  constructor(private range: FakeRange) {}
  getRange(): FakeRange {
    return this.range;
  }
  setRange(range: FakeRange): FakeBanding {
    this.range = range;
    return this;
  }
  setHeaderRowColor(_value: string): FakeBanding {
    this.colorWrites += 1;
    return this;
  }
  setFirstRowColor(_value: string): FakeBanding {
    this.colorWrites += 1;
    return this;
  }
  setSecondRowColor(_value: string): FakeBanding {
    this.colorWrites += 1;
    return this;
  }
}

export class FakeSheet {
  readonly values: Cell[][];
  readonly formulas: string[][];
  writeCount = 0;
  formatCalls: string[] = [];
  validationWrites: string[] = [];
  protections: FakeProtection[] = [];
  bandings: FakeBanding[] = [];
  private rowCount: number;

  constructor(
    private readonly name: string,
    maxRows: number,
    readonly maxColumns: number,
  ) {
    this.rowCount = maxRows;
    this.values = Array.from({ length: maxRows }, () => Array<Cell>(maxColumns).fill(""));
    this.formulas = Array.from({ length: maxRows }, () => Array<string>(maxColumns).fill(""));
  }

  getName(): string {
    return this.name;
  }

  getMaxRows(): number {
    return this.rowCount;
  }

  insertRowsAfter(afterPosition: number, howMany: number): void {
    const blankValues = Array.from({ length: this.maxColumns }, () => "" as Cell);
    const blankFormulas = Array<string>(this.maxColumns).fill("");
    this.values.splice(
      afterPosition,
      0,
      ...Array.from({ length: howMany }, () => [...blankValues]),
    );
    this.formulas.splice(
      afterPosition,
      0,
      ...Array.from({ length: howMany }, () => [...blankFormulas]),
    );
    this.rowCount += howMany;
  }

  getLastRow(): number {
    for (let row = this.rowCount - 1; row >= 0; row -= 1) {
      if (
        this.values[row].some((value) => value !== "" && value !== null) ||
        this.formulas[row].some(Boolean)
      ) {
        return row + 1;
      }
    }
    return 0;
  }

  getLastColumn(): number {
    for (let column = this.maxColumns - 1; column >= 0; column -= 1) {
      if (
        this.values.some((row) => row[column] !== "" && row[column] !== null) ||
        this.formulas.some((row) => Boolean(row[column]))
      ) {
        return column + 1;
      }
    }
    return 0;
  }

  getRange(row: number, column: number, rows = 1, columns = 1): FakeRange {
    return new FakeRange(this, row, column, rows, columns);
  }
  getProtections(_type: unknown): FakeProtection[] {
    return this.protections;
  }
  getBandings(): FakeBanding[] {
    return this.bandings;
  }
}

export type CreateAccount = (data: Record<string, unknown>) => {
  status: string;
  message: string;
  id?: string;
};
export type CreateIncomeSource = (data: {
  name: string;
  institution: string;
  accountNumber: string;
}) => { status: "created"; message: string; id: string } | { status: "failed"; message: string };

export type CreatePlaidAccount = (data: {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  openingBalanceDate: string;
  openingBalance: string;
  itemId: string;
  plaidAccountId: string;
  plaidAccountType: string;
}) =>
  | {
      status: "created";
      message: string;
      account: { id: string; name: string; institution: string };
    }
  | { status: "failed"; message: string };

export type AccountCreationEnvironment = {
  accounts: FakeSheet;
  paycheckSetup: FakeSheet;
  layout: FakeSheet;
  createAccount: CreateAccount;
  createPlaidAccount: CreatePlaidAccount;
  getAccountTypes: () => string[];
  createIncomeSource: CreateIncomeSource;
};

export function makeAccountCreationEnvironment(dependencies: {
  uuid: () => string;
  formatDate: (date: Date, timezone: string, format: string) => string;
  flush: () => void;
}): AccountCreationEnvironment {
  const accounts = new FakeSheet("Accounts", 6, physicalOrder.length);
  const paycheckSetup = new FakeSheet("Paycheck Setup", 52, 12);
  const categories = new FakeSheet("Categories", 10, 4);
  const accountTypes = new FakeSheet("Account Types", 7, 3);
  const layout = new FakeSheet("Tab Layout", 40, 7);
  paycheckSetup.values[0] = [
    "Source",
    "Name",
    "Account ID",
    "Line Item",
    "Category",
    "Type",
    "Value",
    "Required",
    "Visibility",
    "Tags",
    "Note",
  ];
  categories.values[0] = ["Category", "Type", "Description", "Visibility"];
  accounts.values[0] = physicalOrder
    .map((id) => accountColumns.find((column) => column.id === id)!.header)
    .concat("Other row data");
  layout.values[0] = [
    "Tab",
    "Tab Name",
    "Column",
    "Header",
    "Column Index",
    "Column Letter",
    "Reference",
  ];
  accountColumns.forEach((column, index) => {
    const position = physicalOrder.indexOf(column.id) + 1;
    layout.values[index + 1] = [
      "accounts",
      "Accounts",
      column.id,
      column.header,
      position,
      "A",
      "'Accounts'!A2:A",
    ];
  });
  const accountTypeColumns = [
    { id: "type", header: "Type" },
    { id: "class", header: "Class" },
    { id: "managed", header: "Managed" },
  ];
  accountTypes.values[0] = ["Type", "Class", "Managed"];
  [
    ["Checking", "Asset", true],
    ["Savings", "Asset", true],
    ["Brokerage", "Asset", true],
    ["Other", "Asset", true],
    ["Unmanaged Asset", "Asset", false],
    ["Paycheck", "Payor", false],
  ].forEach(([type, accountClass, managed], rowIndex) => {
    accountTypes.values[rowIndex + 1] = [type, accountClass, managed];
  });
  accountTypeColumns.forEach((column, index) => {
    const position = index + 1;
    layout.values[accountColumns.length + index + 1] = [
      "account-types",
      "Account Types",
      column.id,
      column.header,
      position,
      position === 1 ? "A" : "B",
      position === 1
        ? "'Account Types'!A2:A"
        : position === 2
          ? "'Account Types'!B2:B"
          : "'Account Types'!C2:C",
    ];
  });
  const setupIds = [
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
  ];
  setupIds.forEach((id, index) => {
    layout.values[accountColumns.length + accountTypeColumns.length + index + 1] = [
      "paycheck-setup",
      "Paycheck Setup",
      id,
      id,
      index + 1,
      "",
      "",
    ];
  });
  layout.values[accountColumns.length + accountTypeColumns.length + setupIds.length + 1] = [
    "categories",
    "Categories",
    "category",
    "Category",
    1,
    "A",
    "'Categories'!A2:A",
  ];

  const sourceDirectory = new URL("../../", import.meta.url);
  const context = createContext({
    Date,
    WORKBOOK_DEFINITION_JSON: JSON.stringify({
      presentation: {
        fontFamily: "Overpass",
        fontSize: 10,
        textColor: "#1F2937",
        headerBackground: "#164E63",
        rowColors: ["#FFFFFF", "#F1F5F9"],
        bandedRows: true,
      },
      tabs: [
        {
          id: "paycheck-setup",
          columns: setupIds.map((id) => ({
            id,
            horizontalAlignment: id === "required" ? "center" : "left",
            ...(id === "accountId" ? { numberFormat: "@" } : {}),
          })),
        },
        { id: "accounts", columns: [{ id: "dateAdded", numberFormat: "m/d/yyyy" }] },
      ],
      formulas: [
        {
          id: "paycheck-setup-source",
          target: { tabId: "paycheck-setup", columnId: "source" },
          formula:
            '=ARRAYFORMULA(IF(COLUMN_REF("paycheck-setup","accountId")="","",XLOOKUP(COLUMN_REF("paycheck-setup","accountId"),COLUMN_REF("accounts","accountId"),COLUMN_REF("accounts","institution"))))',
          notation: "A1",
          coverage: "arrayFormula",
        },
        {
          id: "paycheck-setup-name",
          target: { tabId: "paycheck-setup", columnId: "name" },
          formula:
            '=ARRAYFORMULA(IF(COLUMN_REF("paycheck-setup","accountId")="","",XLOOKUP(COLUMN_REF("paycheck-setup","accountId"),COLUMN_REF("accounts","accountId"),COLUMN_REF("accounts","name"))))',
          notation: "A1",
          coverage: "arrayFormula",
        },
      ],
      validations: [
        {
          target: { tabId: "paycheck-setup", columnId: "category" },
          criteria: "openRange",
          arguments: ["categories", "category"],
          allowInvalid: true,
        },
        {
          target: { tabId: "paycheck-setup", columnId: "type" },
          criteria: "list",
          values: ["Income", "Deduction"],
          allowInvalid: false,
        },
        {
          target: { tabId: "paycheck-setup", columnId: "value" },
          criteria: "list",
          values: ["Number", "Date", "Currency"],
          allowInvalid: false,
        },
        {
          target: { tabId: "paycheck-setup", columnId: "required" },
          criteria: "checkbox",
          allowInvalid: false,
        },
        {
          target: { tabId: "paycheck-setup", columnId: "visibility" },
          criteria: "list",
          values: ["Show", "Hide"],
          allowInvalid: false,
        },
      ],
      warnings: ["source", "name", "accountId"].map((id) => ({
        id: `paycheck-setup-${id}-warning`,
        target: { tabId: "paycheck-setup", columnId: id },
        description: `Common Cents managed paycheck ${id} values`,
      })),
    }),
    Utilities: { getUuid: dependencies.uuid, formatDate: dependencies.formatDate },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) =>
          name === "Accounts"
            ? accounts
            : name === "Account Types"
              ? accountTypes
              : name === "Paycheck Setup"
                ? paycheckSetup
                : name === "Categories"
                  ? categories
                  : name === "Tab Layout"
                    ? layout
                    : null,
        getSpreadsheetTimeZone: () => "America/New_York",
      }),
      flush: dependencies.flush,
      newDataValidation: () => {
        const builder = {
          requireValueInRange: () => builder,
          requireValueInList: () => builder,
          requireCheckbox: () => builder,
          setAllowInvalid: () => builder,
          build: () => ({}),
        };
        return builder;
      },
      BandingTheme: { LIGHT_GREY: "LIGHT_GREY" },
      ProtectionType: { RANGE: "RANGE" },
    },
  });
  for (const file of [
    "shared/TextValidation.ts",
    "shared/SpreadsheetValues.ts",
    "shared/TabLayout.ts",
    "ManagedAccountTypes.ts",
    "AccountCreation.ts",
  ]) {
    const source = readFileSync(new URL(file, sourceDirectory), "utf8").replace(
      /^export \{\};?\r?\n/,
      "",
    );
    const script = transformSync(source, { loader: "ts", target: "es2020" }).code;
    runInContext(script, context, { filename: file });
  }

  return {
    accounts,
    paycheckSetup,
    layout,
    createAccount: context.createManualAccount as CreateAccount,
    createPlaidAccount: context.createPlaidAccount as CreatePlaidAccount,
    getAccountTypes: context.getAccountTypes as () => string[],
    createIncomeSource: context.createIncomeSource as CreateIncomeSource,
  };
}

export type InitializeSpreadsheet = () => {
  status: string;
  message: string;
};
export type GetSpreadsheetInitializationStatus = () => string | null;
export type SpreadsheetBootstrapEnvironment = {
  properties: Map<string, string>;
  serverGlobals: Record<string, unknown>;
  initialize: InitializeSpreadsheet;
  getStatus: GetSpreadsheetInitializationStatus;
};

const spreadsheetBootstrapFiles = [
  "bootstrap/BootstrapTypes.ts",
  "bootstrap/Utilities.ts",
  "bootstrap/Preflight.ts",
  "bootstrap/Tabs.ts",
  "bootstrap/TabLayout.ts",
  "bootstrap/SeedRows.ts",
  "bootstrap/Formulas.ts",
  "bootstrap/Validations.ts",
  "bootstrap/Presentation.ts",
  "bootstrap/Warnings.ts",
  "BalancesReport.ts",
  "BalancesReportBootstrap.ts",
  "shared/TransactionMatchingFlags.ts",
  "AccountRegisterReportBootstrap.ts",
  "CashFlowForecastReportBootstrap.ts",
  "NetWorthTrackerReportBootstrap.ts",
  "SpreadsheetBootstrapEngine.ts",
] as const;

export function makeSpreadsheetBootstrapEnvironment(dependencies: {
  setProperty: (key: string, value: string) => void;
  uuid: () => string;
}): SpreadsheetBootstrapEnvironment {
  const properties = new Map<string, string>();
  const serverGlobals = loadAppsScriptGlobals(
    {
      Date,
      PropertiesService: {
        getDocumentProperties: () => ({
          getProperty: (key: string) => properties.get(key) ?? null,
          setProperty: (key: string, value: string) => {
            properties.set(key, value);
            dependencies.setProperty(key, value);
          },
          deleteProperty: (key: string) => properties.delete(key),
        }),
      },
      Utilities: { getUuid: dependencies.uuid },
      Logger: { log: () => {} },
      WORKBOOK_DEFINITION_JSON: "invalid json",
      BOOTSTRAP_RECORD_PROPERTY: "BOOTSTRAP_RECORD_V1",
    },
    [
      "shared/TextValidation.ts",
      "shared/SpreadsheetValues.ts",
      "shared/TabLayout.ts",
      ...spreadsheetBootstrapFiles,
      "SpreadsheetBootstrap.ts",
      "AccountCreation.ts",
      "PlaidInstitutionConnection.ts",
    ],
  );
  return {
    properties,
    serverGlobals,
    initialize: serverGlobals.initializeSpreadsheet as InitializeSpreadsheet,
    getStatus:
      serverGlobals.getSpreadsheetInitializationStatus as GetSpreadsheetInitializationStatus,
  };
}

export type SpreadsheetBootstrapEngine = {
  serverGlobals: Record<string, unknown>;
  runBootstrap: (
    json?: string,
    reportProgress?: (message: string) => void,
  ) => { status: string; message: string; tabs?: string[] };
};

export function makeSpreadsheetBootstrapEngineEnvironment(): SpreadsheetBootstrapEngine {
  const serverGlobals = loadAppsScriptGlobals({}, [
    "shared/SpreadsheetValues.ts",
    ...spreadsheetBootstrapFiles,
  ]);
  return {
    serverGlobals,
    runBootstrap:
      serverGlobals.runSpreadsheetBootstrap_ as SpreadsheetBootstrapEngine["runBootstrap"],
  };
}

export function loadAppsScriptGlobals(
  globals: Record<string, unknown>,
  sourceFiles: readonly string[],
): Record<string, unknown> {
  createAppsScriptContext(globals, sourceFiles);
  return globals;
}

export function createAppsScriptContext(
  globals: Record<string, unknown>,
  sourceFiles: readonly string[],
  sourceDirectory = new URL("../../", import.meta.url),
): ReturnType<typeof createContext> {
  const context = createContext(globals);
  for (const file of sourceFiles) {
    const source = readFileSync(new URL(file, sourceDirectory), "utf8").replace(
      /^export \{\};?\r?\n/,
      "",
    );
    const script = transformSync(source, { loader: "ts", target: "es2020" }).code;
    runInContext(script, context, { filename: file });
  }
  return context;
}

export function writeAccount(
  sheet: FakeSheet,
  row: number,
  data: Record<string, Cell>,
  extra = "",
): void {
  const values = Array<Cell>(sheet.maxColumns).fill("");
  for (const [id, value] of Object.entries(data)) {
    values[physicalOrder.indexOf(id)] = value;
  }
  values[15] = extra;
  sheet.values[row - 1] = values;
}
