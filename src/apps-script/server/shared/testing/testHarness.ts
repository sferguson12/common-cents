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

  setNumberFormat(_format: string): FakeRange {
    return this;
  }

  setDataValidation(_validation: unknown): FakeRange {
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

export class FakeSheet {
  readonly values: Cell[][];
  readonly formulas: string[][];
  writeCount = 0;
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
}

export type CreateAccount = (data: Record<string, unknown>) => {
  status: string;
  message: string;
  id?: string;
};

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
  layout: FakeSheet;
  createAccount: CreateAccount;
  createPlaidAccount: CreatePlaidAccount;
  getAccountTypes: () => string[];
};

export function makeAccountCreationEnvironment(dependencies: {
  uuid: () => string;
  formatDate: (date: Date, timezone: string, format: string) => string;
  flush: () => void;
}): AccountCreationEnvironment {
  const accounts = new FakeSheet("Accounts", 6, 16);
  const accountTypes = new FakeSheet("Account Types", 7, 3);
  const layout = new FakeSheet("Tab Layout", 30, 7);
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

  const sourceDirectory = new URL("../../", import.meta.url);
  const context = createContext({
    Date,
    Utilities: { getUuid: dependencies.uuid, formatDate: dependencies.formatDate },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) =>
          name === "Accounts"
            ? accounts
            : name === "Account Types"
              ? accountTypes
              : name === "Tab Layout"
                ? layout
                : null,
        getSpreadsheetTimeZone: () => "America/New_York",
      }),
      flush: dependencies.flush,
      newDataValidation: () => {
        const builder = {
          requireValueInRange: () => builder,
          setAllowInvalid: () => builder,
          build: () => ({}),
        };
        return builder;
      },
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
    layout,
    createAccount: context.createManualAccount as CreateAccount,
    createPlaidAccount: context.createPlaidAccount as CreatePlaidAccount,
    getAccountTypes: context.getAccountTypes as () => string[],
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
  "CashFlowForecastReportBootstrap.ts",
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
