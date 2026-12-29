type WorkbookColor = `#${string}`;
type WorkbookPresentationColorReference =
  | "headerBackground"
  | "accentBackground"
  | "secondaryAccentBackground"
  | "secondaryHeaderBackground"
  | "accentBorderColor"
  | "headerTextColor"
  | "textColor";
type WorkbookPresentationColor = WorkbookColor | WorkbookPresentationColorReference;
type WorkbookColumnDefinition = {
  id: string;
  header: string;
  ownership: "input" | "application" | "formula";
  numberFormat?: string;
  widthPixels: number;
  horizontalAlignment: "left" | "center" | "right";
};
type WorkbookReportColumnDefinition = {
  id: string;
  header?: string;
  numberFormat?: string;
  widthPixels: number;
  horizontalAlignment?: "left" | "center" | "right";
};
type WorkbookTabColorGroup = "report" | "activity" | "reference" | "configuration" | "internal";
type WorkbookTabColors = Record<WorkbookTabColorGroup, WorkbookColor>;
type WorkbookTabDefinition = {
  id: string;
  name: string;
  initialDataRows: number;
  columns: WorkbookColumnDefinition[];
  hidden?: boolean;
  tabColorGroup?: WorkbookTabColorGroup;
  hiddenColumns?: string[];
  seedRows?: Array<{ key: string; values: Record<string, string | number | boolean | null> }>;
  presentation?: Partial<WorkbookPresentation>;
};
type WorkbookReportDefinition = {
  id: string;
  name: string;
  rows: number;
  columns: WorkbookReportColumnDefinition[];
  headerRow?: number;
  dataRows?: { start: number; end?: number };
  hiddenColumns?: string[];
  presentation?: WorkbookReportPresentation;
  tabColorGroup?: WorkbookTabColorGroup;
  internalSheets: WorkbookInternalSheetDefinition[];
};
type WorkbookReportPresentation = Partial<WorkbookPresentation> & {
  frozenHeaderRows: number;
  frozenColumns: number;
  hiddenGridlines: boolean;
  banding?: { range: string; header: boolean };
  rowHeights?: Array<{ rows: number[]; heightPixels: number }>;
  rangeStyles?: Array<{
    ranges: string[];
    numberFormat?: string;
    horizontalAlignment?: "left" | "center" | "right";
    verticalAlignment?: "top" | "middle" | "bottom";
    fontSize?: number;
    fontWeight?: "bold" | "normal";
    wrap?: boolean;
    background?: WorkbookPresentationColor;
    fontColor?: WorkbookPresentationColor;
    bottomBorder?: WorkbookPresentationColor;
  }>;
};
type WorkbookInternalSheetDefinition = {
  id: string;
  name: string;
  rows: number;
  columns: WorkbookReportColumnDefinition[];
  headerRow?: number;
  dataRows?: { start: number; end?: number };
  hiddenColumns?: string[];
  presentation?: WorkbookReportPresentation;
  tabColorGroup?: WorkbookTabColorGroup;
};
type WorkbookPresentation = {
  fontFamily: string;
  fontSize: number;
  textColor: WorkbookColor;
  accentBackground: WorkbookColor;
  secondaryAccentBackground: WorkbookColor;
  secondaryHeaderBackground: WorkbookColor;
  accentBorderColor: WorkbookColor;
  headerBackground: WorkbookColor;
  headerTextColor: WorkbookColor;
  rowColors: [WorkbookColor, WorkbookColor];
  frozenHeaderRows: number;
  frozenColumns: number;
  bandedRows: boolean;
  tabColors: WorkbookTabColors;
  transactionColors: {
    futureDatedText: WorkbookColor;
    positiveAmountText: WorkbookColor;
    negativeAmountText: WorkbookColor;
    missingCategoryBackground: WorkbookColor;
  };
  transactionConditionalFormattingRows: number;
};
type WorkbookSettingDefinition = {
  name: string;
  description: string;
  valueType: "text" | "number" | "currency" | "percentage" | "date" | "boolean" | "list";
  numberFormat?: string;
  initialValue?: string | number | boolean | null;
  validation?: WorkbookValidationDefinition;
};
type WorkbookTarget = {
  tabId: string;
  columnId?: string;
  rows?: "header" | "setting" | "seedRows" | "allocatedDataRows" | "openDataRows";
  rowKey?: string;
  a1?: string;
};
type WorkbookFormulaDefinition = {
  id: string;
  target: WorkbookTarget;
  formula: string;
  notation: "A1" | "R1C1";
  coverage: "cell" | "seedRows" | "allocatedDataRows" | "arrayFormula";
};
type WorkbookValidationDefinition = {
  id: string;
  target?: WorkbookTarget;
  criteria: "list" | "range" | "openRange" | "customFormula" | "checkbox";
  values?: unknown[];
  arguments?: unknown[];
  allowInvalid: boolean;
  helpText?: string;
};
type WorkbookWarningDefinition = {
  id: string;
  target: WorkbookTarget;
  description: string;
};
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
type WorkbookDefinition = {
  formatVersion: number;
  revision: string;
  logoPath: string;
  presentation: WorkbookPresentation;
  tabOrder: string[];
  tabs: WorkbookTabDefinition[];
  reports?: WorkbookReportDefinition[];
  settings: WorkbookSettingDefinition[];
  formulas?: WorkbookFormulaDefinition[];
  validations?: WorkbookValidationDefinition[];
  warnings?: WorkbookWarningDefinition[];
};
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
type BootstrapResult = {
  status: "created" | "updated" | "already-initialized" | "blocked" | "failed";
  message: string;
  tabs?: string[];
};
type BootstrapRecord = {
  spreadsheetId: string;
  revision: string | null;
  tabs: Record<string, { sheetId: number }>;
};
type AddedColumn = { id: string; number: number };
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
type WorkbookPlan = {
  record: BootstrapRecord;
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>;
  fresh: boolean;
  revisionChanged: boolean;
  changed: boolean;
  createdTabs: string[];
  addedColumns: Record<string, AddedColumn[]>;
  columnHashes: Record<string, string>;
};
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
type MappingRow = {
  row: number;
  tabId: string;
  tabName: string;
  columnId: string;
  header: string;
};
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
const BOOTSTRAP_RECORD_PROPERTY = "BOOTSTRAP_RECORD_V1";
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
const TAB_LAYOUT_ID = "tab-layout";
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
const COLUMN_HASH_COLUMN = 8;

// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrap.ts in the Apps Script global runtime.
