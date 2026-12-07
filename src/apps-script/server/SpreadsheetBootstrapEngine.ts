type CommonCentsColumnDefinition = {
  id: string;
  header: string;
  ownership: "input" | "application" | "formula";
  numberFormat?: string;
  widthPixels: number;
  horizontalAlignment: "left" | "center" | "right";
};

type CommonCentsTabDefinition = {
  id: string;
  name: string;
  minimumDataRows: number;
  columns: CommonCentsColumnDefinition[];
  hiddenColumns?: string[];
  seedRows?: Array<{ key: string; values: Record<string, string | number | boolean | null> }>;
  presentation?: Partial<CommonCentsPresentation>;
};

type CommonCentsPresentation = {
  fontFamily: string;
  fontSize: number;
  textColor: string;
  headerBackground: string;
  headerTextColor: string;
  rowColors: [string, string];
  frozenHeaderRows: number;
  bandedRows: boolean;
};

type CommonCentsSettingDefinition = {
  name: string;
  description: string;
  valueType: "text" | "number" | "currency" | "percentage" | "date" | "boolean" | "list";
  numberFormat?: string;
  initialValue?: string | number | boolean | null;
  validation?: CommonCentsValidationDefinition;
};

type CommonCentsTarget = {
  tabId: string;
  columnId?: string;
  rows?: "cell" | "header" | "setting" | "seedRows" | "allocatedDataRows";
  rowKey?: string;
  a1?: string;
};

type CommonCentsFormulaDefinition = {
  id: string;
  target: CommonCentsTarget;
  formula: string;
  notation: "A1" | "R1C1";
  coverage: "cell" | "seedRows" | "allocatedDataRows";
};

type CommonCentsValidationDefinition = {
  id: string;
  target?: CommonCentsTarget;
  criteria: "list" | "range" | "numeric" | "date" | "checkbox" | "customFormula";
  values?: unknown[];
  arguments?: unknown[];
  allowInvalid: boolean;
  helpText?: string;
};

type CommonCentsWarningDefinition = {
  id: string;
  target: CommonCentsTarget;
  description: string;
};

type CommonCentsWorkbookDefinition = {
  formatVersion: number;
  revision: string;
  presentation: CommonCentsPresentation;
  tabOrder: string[];
  tabs: CommonCentsTabDefinition[];
  settings: CommonCentsSettingDefinition[];
  formulas?: CommonCentsFormulaDefinition[];
  validations?: CommonCentsValidationDefinition[];
  warnings?: CommonCentsWarningDefinition[];
};

type CommonCentsBootstrapResult = {
  status: "created" | "already-initialized" | "resumed" | "blocked" | "partial" | "failed";
  message: string;
  tabs?: string[];
};

type CommonCentsDefinitionSnapshot = {
  presentation: string;
  tabOrder?: string[];
  tabPresentations: Record<string, string>;
  legacyTabSignatures: Record<string, string>;
  columnOrder: Record<string, string[]>;
  tabs: Record<string, string>;
  columns: Record<string, string>;
  settings: Record<string, string>;
  formulas: Record<string, string>;
  validations: Record<string, string>;
  warnings: Record<string, string>;
  seedRows: Record<string, string>;
  columnVisibility: Record<string, boolean>;
};

type CommonCentsTabProgress = {
  sheetId?: number;
  state: "creating" | "incomplete" | "complete";
  started: Record<string, true>;
  complete: Record<string, true>;
};

type CommonCentsBootstrapRecord = {
  spreadsheetId: string;
  revision: string | null;
  applied: CommonCentsDefinitionSnapshot | null;
  pending: { revision: string; signature: string } | null;
  tabs: Record<string, CommonCentsTabProgress>;
};

type CommonCentsPlan = {
  record: CommonCentsBootstrapRecord;
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>;
  fresh: boolean;
  changed: boolean;
  createdTabs: string[];
  addedColumns: Record<string, number[]>;
};

const COMMON_CENTS_BOOTSTRAP_PROPERTY = "COMMON_CENTS_BOOTSTRAP_RECORD_V1";
const COMMON_CENTS_TAB_LAYOUT_ID = "tab-layout";
const COMMON_CENTS_TAB_LAYOUT_HEADERS = [
  "Tab",
  "Tab Name",
  "Column",
  "Header",
  "Column Index",
  "Column Letter",
  "Reference",
];

function runSpreadsheetBootstrap_(
  definitionJson?: string,
  reportProgress?: (message: string) => void,
): CommonCentsBootstrapResult {
  reportProgress?.("Validating the workbook definition…");
  const definitionResult = validateWorkbookDefinition_(definitionJson);
  if (definitionResult.status !== "created") return definitionResult;
  const definition = JSON.parse(definitionJson!) as CommonCentsWorkbookDefinition;
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const properties = PropertiesService.getDocumentProperties();
  let plan: CommonCentsPlan | undefined;
  let activeTab = "workbook";
  let activeOperation = "preflight";
  let wrote = false;

  try {
    reportProgress?.("Checking the current workbook…");
    plan = preflightWorkbook_(definition, spreadsheet, properties);
    if (
      plan.changed === false &&
      !plan.fresh &&
      Object.values(plan.record.tabs).every((tab) => tab.state === "complete")
    ) {
      reportProgress?.("Verifying the existing setup…");
      verifyWorkbook_(definition, plan, spreadsheet);
      verifyAppliedRules_(definition, plan, spreadsheet);
      return {
        status: "already-initialized",
        message: "Spreadsheet initialization is already complete.",
      };
    }

    const resumed = !plan.fresh;
    plan.record.pending = {
      revision: definition.revision,
      signature: snapshotSignature_(snapshotDefinition_(definition)),
    };
    saveBootstrapRecord_(properties, plan.record);

    const orderedTabs = [...definition.tabs].sort((left, right) =>
      left.id === COMMON_CENTS_TAB_LAYOUT_ID ? -1 : right.id === COMMON_CENTS_TAB_LAYOUT_ID ? 1 : 0,
    );
    for (const tab of orderedTabs) {
      activeTab = tab.name;
      activeOperation = "sheet creation and headers";
      reportProgress?.(`Preparing the ${tab.name} sheet…`);
      const sheet = ensureTab_(tab, plan, spreadsheet, properties);
      wrote = true;
      ensureTabColumns_(tab, sheet, plan, properties);
    }

    activeTab = "Settings";
    activeOperation = "setting definitions";
    reportProgress?.("Setting up workbook settings…");
    installSettings_(definition, plan, spreadsheet, properties);

    activeTab = "Tab Layout";
    activeOperation = "Tab Layout mappings";
    reportProgress?.("Updating Tab Layout mappings…");
    installMappings_(definition, plan, spreadsheet, properties, reportProgress);

    activeOperation = "column visibility";
    reportProgress?.("Applying default column visibility…");
    installColumnVisibility_(definition, plan, properties);

    activeTab = "Categories";
    activeOperation = "starter category rows";
    reportProgress?.("Adding starter categories…");
    installCategorySeeds_(definition, plan, properties, reportProgress);

    activeTab = "workbook";
    activeOperation = "formula installation";
    reportProgress?.("Installing workbook formulas…");
    installFormulas_(definition, plan, spreadsheet);

    activeOperation = "validation installation";
    reportProgress?.("Applying validation rules…");
    installValidations_(definition, plan, spreadsheet);

    activeOperation = "presentation";
    reportProgress?.("Applying sheet formatting…");
    installPresentation_(definition, plan, spreadsheet);

    activeOperation = "warning-only protections";
    reportProgress?.("Applying warning-only protections…");
    installWarnings_(definition, plan, spreadsheet);

    activeOperation = "initial tab order";
    reportProgress?.("Setting the initial tab order…");
    applyInitialTabOrder_(definition, plan, spreadsheet, properties);

    activeOperation = "completion verification";
    reportProgress?.(plan.fresh ? "Finishing workbook setup…" : "Verifying the completed setup…");
    verifyAfterBootstrap_(definition, plan, spreadsheet);

    reportProgress?.("Recording setup completion…");
    plan.record.applied = snapshotDefinition_(definition);
    plan.record.revision = definition.revision;
    plan.record.pending = null;
    for (const tab of definition.tabs) {
      const progress = plan.record.tabs[tab.id];
      progress.state = "complete";
      for (const additionId of Object.keys(progress.started)) progress.complete[additionId] = true;
    }
    saveBootstrapRecord_(properties, plan.record);

    return {
      status: resumed ? "resumed" : "created",
      message: resumed
        ? "Spreadsheet initialization resumed and completed."
        : "Spreadsheet initialization completed.",
      tabs: definition.tabs.map((tab) => tab.name),
    };
  } catch (error) {
    if (plan) saveBootstrapRecord_(properties, plan.record);
    const detail = error instanceof Error ? error.message : "operation failed";
    const blocked = activeOperation === "preflight" && !wrote;
    return {
      status: blocked ? "blocked" : wrote || plan?.record.pending ? "partial" : "failed",
      message: `Spreadsheet initialization is ${blocked ? "blocked" : "incomplete"}. Tab: ${activeTab}. Operation: ${activeOperation}. ${detail}`,
      tabs: [activeTab],
    };
  }
}

function validateWorkbookDefinition_(definitionJson?: string): CommonCentsBootstrapResult {
  if (!definitionJson)
    return { status: "blocked", message: "The packaged workbook definition is missing." };

  let definition: CommonCentsWorkbookDefinition;
  try {
    definition = JSON.parse(definitionJson) as CommonCentsWorkbookDefinition;
  } catch {
    return { status: "blocked", message: "The packaged workbook definition is not valid JSON." };
  }

  if (
    definition.formatVersion !== 1 ||
    typeof definition.revision !== "string" ||
    !definition.revision ||
    !definition.presentation ||
    !Array.isArray(definition.tabOrder) ||
    !Array.isArray(definition.tabs) ||
    !Array.isArray(definition.settings)
  ) {
    return {
      status: "blocked",
      message: "The packaged workbook definition has an unsupported or incomplete shape.",
    };
  }

  const tabIds = new Set<string>();
  const tabNames = new Set<string>();
  for (const tab of definition.tabs) {
    if (!tab.id || !tab.name || !Number.isInteger(tab.minimumDataRows) || tab.minimumDataRows < 1) {
      return { status: "blocked", message: "A managed tab definition is incomplete." };
    }
    if (tabIds.has(tab.id) || tabNames.has(tab.name)) {
      return { status: "blocked", message: "Managed tab identifiers and names must be unique." };
    }
    tabIds.add(tab.id);
    tabNames.add(tab.name);
    const columnIds = new Set<string>();
    const headers = new Set<string>();
    if (!Array.isArray(tab.columns) || tab.columns.length === 0) {
      return { status: "blocked", message: `The ${tab.name} tab has no configured columns.` };
    }
    for (const column of tab.columns) {
      if (!column.id || !column.header || columnIds.has(column.id) || headers.has(column.header)) {
        return {
          status: "blocked",
          message: `The ${tab.name} tab has incomplete or duplicate columns.`,
        };
      }
      columnIds.add(column.id);
      headers.add(column.header);
    }
    const hiddenColumnIds = tab.hiddenColumns ?? [];
    if (
      hiddenColumnIds.some((columnId) => !columnIds.has(columnId)) ||
      new Set(hiddenColumnIds).size !== hiddenColumnIds.length
    ) {
      return {
        status: "blocked",
        message: `The ${tab.name} hidden-column list contains an unknown or duplicate column.`,
        tabs: [tab.name],
      };
    }
  }

  const requiredTabs = ["tab-layout", "transactions", "accounts", "categories", "settings"];
  const missingTabs = requiredTabs.filter((id) => !tabIds.has(id));
  if (missingTabs.length) {
    return {
      status: "blocked",
      message: `The workbook definition is incomplete; missing managed tabs: ${missingTabs.join(", ")}.`,
      tabs: missingTabs,
    };
  }
  if (
    definition.tabOrder.length !== definition.tabs.length ||
    new Set(definition.tabOrder).size !== definition.tabs.length ||
    definition.tabOrder.some((tabId) => !tabIds.has(tabId))
  ) {
    return {
      status: "blocked",
      message: "The initial tab order must list every managed tab exactly once.",
    };
  }

  const hourlyRate = definition.settings.find((setting) => setting.name === "Hourly Rate");
  if (
    !hourlyRate ||
    hourlyRate.valueType !== "number" ||
    !hourlyRate.numberFormat ||
    Object.prototype.hasOwnProperty.call(hourlyRate, "initialValue")
  ) {
    return {
      status: "blocked",
      message:
        "The Hourly Rate definition must be numeric, currency-formatted, and initially blank.",
      tabs: ["Settings"],
    };
  }
  if (!Array.isArray(definition.formulas) || definition.formulas.length < 3) {
    return {
      status: "blocked",
      message: "The workbook definition is missing Tab Layout formulas.",
      tabs: ["Tab Layout"],
    };
  }

  const expectedTabNames: Record<string, string> = {
    "tab-layout": "Tab Layout",
    transactions: "Transactions",
    accounts: "Accounts",
    categories: "Categories",
    settings: "Settings",
  };
  for (const [id, name] of Object.entries(expectedTabNames)) {
    if (definition.tabs.find((tab) => tab.id === id)?.name !== name) {
      return {
        status: "blocked",
        message: `The ${id} tab name is outside the initial workbook contract.`,
        tabs: [name],
      };
    }
  }
  const layoutDefinition = definition.tabs.find((tab) => tab.id === COMMON_CENTS_TAB_LAYOUT_ID)!;
  if (
    layoutDefinition.columns.map((column) => column.header).join("\u0000") !==
    COMMON_CENTS_TAB_LAYOUT_HEADERS.join("\u0000")
  ) {
    return {
      status: "blocked",
      message: "The fixed Tab Layout A:G headers do not match the bootstrap contract.",
      tabs: ["Tab Layout"],
    };
  }
  if (
    definition.tabs.some(
      (tab) => ["transactions", "accounts"].includes(tab.id) && (tab.seedRows?.length ?? 0) > 0,
    )
  ) {
    return {
      status: "blocked",
      message: "Transaction and account records cannot be seeded by bootstrap.",
    };
  }
  const categories = definition.tabs.find((tab) => tab.id === "categories")!;
  if ((categories.seedRows ?? []).length !== 23) {
    return {
      status: "blocked",
      message: "The packaged Categories definition must include all 23 approved starter rows.",
      tabs: ["Categories"],
    };
  }
  const categoryKeys = new Set<string>();
  for (const seed of categories.seedRows ?? []) {
    const normalizedKey = seed.key.trim().toLocaleLowerCase();
    if (
      !normalizedKey ||
      categoryKeys.has(normalizedKey) ||
      seed.values.category !== seed.key ||
      !["group", "type", "visibility", "note"].every((key) =>
        Object.prototype.hasOwnProperty.call(seed.values, key),
      ) ||
      Object.keys(seed.values).some(
        (key) => !categories.columns.some((column) => column.id === key),
      ) ||
      !["Income", "Expense", "Transfer"].includes(String(seed.values.type)) ||
      seed.values.visibility !== "Show"
    ) {
      return {
        status: "blocked",
        message:
          "A starter category definition is incomplete, duplicated, or outside the approved values.",
        tabs: ["Categories"],
      };
    }
    categoryKeys.add(normalizedKey);
  }
  if (
    (definition.formulas ?? []).some(
      (formula) =>
        formula.target.tabId === "transactions" &&
        ["hours", "month", "week"].includes(formula.target.columnId ?? ""),
    )
  ) {
    return {
      status: "blocked",
      message: "Hours, Month, and Week formulas are outside the approved bootstrap rules.",
      tabs: ["Transactions"],
    };
  }
  const accountSourceTypeValidation = (definition.validations ?? []).find(
    (validation) =>
      validation.target?.tabId === "accounts" && validation.target.columnId === "sourceType",
  );
  if (
    !accountSourceTypeValidation ||
    accountSourceTypeValidation.criteria !== "list" ||
    JSON.stringify(accountSourceTypeValidation.values) !== JSON.stringify(["Plaid", "CSV"])
  ) {
    return {
      status: "blocked",
      message:
        "Initialization is blocked: Accounts.Source Type must offer Plaid and CSV, and Class must offer Asset and Liability.",
      tabs: ["Accounts"],
    };
  }
  const accountClassValidation = (definition.validations ?? []).find(
    (validation) =>
      validation.target?.tabId === "accounts" && validation.target.columnId === "class",
  );
  if (
    !accountClassValidation ||
    accountClassValidation.criteria !== "list" ||
    JSON.stringify(accountClassValidation.values) !== JSON.stringify(["Asset", "Liability"])
  ) {
    return {
      status: "blocked",
      message:
        "Initialization is blocked: Accounts.Class must offer Asset and Liability with no default.",
      tabs: ["Accounts"],
    };
  }
  if (
    (definition.validations ?? []).some(
      (validation) =>
        validation.target?.tabId === "accounts" &&
        ["type", "group"].includes(validation.target.columnId ?? ""),
    ) ||
    (definition.formulas ?? []).some(
      (formula) =>
        formula.target.tabId === "accounts" &&
        ["type", "group", "class"].includes(formula.target.columnId ?? ""),
    )
  ) {
    return {
      status: "blocked",
      message:
        "Accounts Type and Group remain user-defined text; Class has no bootstrap default or formula.",
      tabs: ["Accounts"],
    };
  }

  for (const validation of definition.validations ?? []) {
    if (
      !validation.id ||
      !validation.target ||
      (!validation.allowInvalid &&
        !validation.arguments?.length &&
        validation.criteria === "customFormula")
    ) {
      return { status: "blocked", message: "A configured validation rule is incomplete." };
    }
  }
  return { status: "created", message: "Workbook definition is valid." };
}

function preflightWorkbook_(
  definition: CommonCentsWorkbookDefinition,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  properties: GoogleAppsScript.Properties.Properties,
): CommonCentsPlan {
  const saved = properties.getProperty(COMMON_CENTS_BOOTSTRAP_PROPERTY);
  let record: CommonCentsBootstrapRecord;
  if (saved === null) {
    record = {
      spreadsheetId: spreadsheet.getId(),
      revision: null,
      applied: null,
      pending: null,
      tabs: {},
    };
  } else {
    try {
      record = JSON.parse(saved) as CommonCentsBootstrapRecord;
    } catch {
      throw new Error("The bootstrap progress record is malformed; inspect it before continuing.");
    }
    if (record.spreadsheetId !== spreadsheet.getId()) {
      throw new Error("The bootstrap progress record belongs to a different spreadsheet.");
    }
  }

  const snapshot = snapshotDefinition_(definition);
  if (record.applied && !isAdditiveSnapshot_(record.applied, snapshot)) {
    throw new Error(
      "This definition changes or removes an applied item; a separate migration is required.",
    );
  }
  if (record.pending && record.pending.signature !== snapshotSignature_(snapshot)) {
    throw new Error(
      "A previous bootstrap attempt is pending for a different definition. Its progress record and workbook data were left unchanged. Restore the exact earlier definition and revision to resume it, then apply this additive revision; otherwise inspect and resolve the partial workbook state manually before retrying.",
    );
  }
  if (record.pending && record.pending.revision !== definition.revision) {
    throw new Error("The in-progress definition revision does not match the packaged revision.");
  }

  const fresh = record.applied === null && record.pending === null;
  const changed =
    fresh || !record.applied || JSON.stringify(record.applied) !== JSON.stringify(snapshot);
  const sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null> = {};
  for (const tab of definition.tabs) {
    const progress = record.tabs[tab.id];
    let sheet: GoogleAppsScript.Spreadsheet.Sheet | null = null;
    if (progress?.sheetId !== undefined) {
      sheet = spreadsheet.getSheetById(progress.sheetId);
      if (!sheet) throw new Error(`The recorded ${tab.name} sheet is missing.`);
    } else {
      sheet = spreadsheet.getSheetByName(tab.name);
      if (sheet) {
        throw new Error(
          `An unrecorded sheet named ${tab.name} already exists; resolve the name conflict manually.`,
        );
      }
    }
    sheets[tab.id] = sheet;
  }

  const layout = sheets[COMMON_CENTS_TAB_LAYOUT_ID];
  if (layout) validateExistingMappings_(definition, sheets, layout, record);
  validateSettingRows_(definition, sheets, layout, record);
  validateCategorySeedRows_(definition, sheets, layout, record);
  validateUnmappedColumns_(definition, sheets, layout, record);
  const plan = { record, sheets, fresh, changed, createdTabs: [], addedColumns: {} };
  if (record.applied) verifyAppliedRules_(definition, plan, spreadsheet);
  return plan;
}

function snapshotDefinition_(
  definition: CommonCentsWorkbookDefinition,
): CommonCentsDefinitionSnapshot {
  const snapshot: CommonCentsDefinitionSnapshot = {
    presentation: signature_(definition.presentation),
    tabOrder: [...definition.tabOrder],
    tabPresentations: {},
    legacyTabSignatures: {},
    columnOrder: {},
    tabs: {},
    columns: {},
    settings: {},
    formulas: {},
    validations: {},
    warnings: {},
    seedRows: {},
    columnVisibility: {},
  };
  for (const tab of definition.tabs) {
    snapshot.tabPresentations[tab.id] = signature_(tab.presentation ?? null);
    snapshot.columnOrder[tab.id] = tab.columns.map((column) => column.id);
    snapshot.tabs[tab.id] = signature_({
      name: tab.name,
      minimumDataRows: tab.minimumDataRows,
    });
    snapshot.legacyTabSignatures[tab.id] = signature_({
      name: tab.name,
      minimumDataRows: tab.minimumDataRows,
      seedRows: [],
    });
    for (const seed of tab.seedRows ?? []) {
      snapshot.seedRows[`${tab.id}:${seed.key}`] = signature_(seed.values);
    }
    for (const column of tab.columns)
      snapshot.columns[`${tab.id}:${column.id}`] = signature_(column);
    for (const columnId of tab.hiddenColumns ?? []) {
      snapshot.columnVisibility[`${tab.id}:${columnId}`] = true;
    }
  }
  for (const setting of definition.settings) snapshot.settings[setting.name] = signature_(setting);
  for (const formula of definition.formulas ?? [])
    snapshot.formulas[formula.id] = signature_(formula);
  for (const validation of definition.validations ?? [])
    snapshot.validations[validation.id] = signature_(validation);
  for (const warning of allWarningDefinitions_(definition))
    snapshot.warnings[warning.id] = signature_(warning);
  return snapshot;
}

function signature_(value: unknown): string {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(value));
  return Utilities.base64Encode(digest);
}

function snapshotSignature_(snapshot: CommonCentsDefinitionSnapshot): string {
  return signature_(snapshot);
}

function isAdditiveSnapshot_(
  applied: CommonCentsDefinitionSnapshot,
  current: CommonCentsDefinitionSnapshot,
): boolean {
  if (applied.presentation !== current.presentation) return false;
  const appliedTabOrder = applied.tabOrder ?? [];
  if (appliedTabOrder.some((tabId, index) => current.tabOrder?.[index] !== tabId)) return false;
  for (const [tabId, signature] of Object.entries(applied.tabPresentations)) {
    if (current.tabPresentations[tabId] !== signature) return false;
  }
  for (const [tabId, appliedOrder] of Object.entries(applied.columnOrder)) {
    const currentOrder = current.columnOrder[tabId] ?? [];
    if (currentOrder.length < appliedOrder.length) return false;
    if (appliedOrder.some((columnId, index) => currentOrder[index] !== columnId)) return false;
  }
  for (const [tabId, signature] of Object.entries(applied.tabs)) {
    if (current.tabs[tabId] !== signature && current.legacyTabSignatures?.[tabId] !== signature) {
      return false;
    }
  }
  for (const [columnKey, wasHidden] of Object.entries(applied.columnVisibility ?? {})) {
    if (wasHidden && !current.columnVisibility[columnKey]) return false;
  }
  for (const key of [
    "columns",
    "settings",
    "formulas",
    "validations",
    "warnings",
    "seedRows",
  ] as const) {
    for (const [id, signature] of Object.entries(applied[key] ?? {})) {
      if (current[key][id] !== signature) return false;
    }
  }
  return true;
}

function saveBootstrapRecord_(
  properties: GoogleAppsScript.Properties.Properties,
  record: CommonCentsBootstrapRecord,
): void {
  properties.setProperty(COMMON_CENTS_BOOTSTRAP_PROPERTY, JSON.stringify(record));
}

function writeRowsInBatch_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  firstRow: number,
  firstColumn: number,
  rows: Array<Array<string | number | boolean | null>>,
): void {
  if (rows.length === 0) return;
  const width = rows[0].length;
  if (rows.some((row) => row.length !== width)) {
    throw new Error("A batched workbook write contains rows with different widths.");
  }
  sheet.getRange(firstRow, firstColumn, rows.length, width).setValues(rows);
}

function markAdditionsStarted_(
  plan: CommonCentsPlan,
  properties: GoogleAppsScript.Properties.Properties,
  tabId: string,
  additionIds: string[],
): void {
  const progress = plan.record.tabs[tabId];
  if (!progress) throw new Error(`The ${tabId} tab has no bootstrap progress record.`);
  for (const additionId of additionIds) {
    if (progress.complete[additionId]) continue;
    progress.started[additionId] = true;
  }
  progress.state = "incomplete";
  saveBootstrapRecord_(properties, plan.record);
}

function applyInitialTabOrder_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  properties: GoogleAppsScript.Properties.Properties,
): void {
  if (plan.record.applied !== null) return;
  const orderedSheets = definition.tabOrder.map((tabId) => plan.sheets[tabId]);
  if (orderedSheets.some((sheet) => !sheet)) return;
  const progress = plan.record.tabs[COMMON_CENTS_TAB_LAYOUT_ID];
  if (!progress) throw new Error("Tab Layout creation progress is missing.");
  const additionId = "tab-order";
  if (progress.complete[additionId]) return;
  if (!progress.started[additionId]) {
    markAdditionStarted_(plan, properties, COMMON_CENTS_TAB_LAYOUT_ID, additionId);
  }
  for (const [index, sheet] of orderedSheets.entries()) {
    sheet!.activate();
    spreadsheet.moveActiveSheet(index + 1);
  }
  spreadsheet.setActiveSheet(orderedSheets[0]!);
  progress.complete[additionId] = true;
  saveBootstrapRecord_(properties, plan.record);
}

function ensureTab_(
  tab: CommonCentsTabDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  properties: GoogleAppsScript.Properties.Properties,
): GoogleAppsScript.Spreadsheet.Sheet {
  let progress = plan.record.tabs[tab.id];
  if (!progress) {
    progress = { state: "creating", started: {}, complete: {} };
    plan.record.tabs[tab.id] = progress;
    saveBootstrapRecord_(properties, plan.record);
  }
  let sheet = plan.sheets[tab.id];
  if (!sheet) {
    if (progress.sheetId !== undefined) {
      sheet = spreadsheet.getSheetById(progress.sheetId);
      if (!sheet) throw new Error("The tab was recorded but cannot be found.");
    } else {
      sheet = spreadsheet.insertSheet(tab.name);
      const extraColumns = sheet.getMaxColumns() - tab.columns.length;
      if (extraColumns > 0) sheet.deleteColumns(tab.columns.length + 1, extraColumns);
      progress.sheetId = sheet.getSheetId();
      progress.state = "incomplete";
      plan.sheets[tab.id] = sheet;
      plan.createdTabs.push(tab.id);
      saveBootstrapRecord_(properties, plan.record);
    }
  }

  ensureGrid_(sheet, tab.minimumDataRows + 1, tab.columns.length);
  if (
    plan.createdTabs.includes(tab.id) ||
    (tab.id === COMMON_CENTS_TAB_LAYOUT_ID && !plan.record.applied)
  ) {
    const headers = tab.columns.map((column) => literalValue_(column.header));
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else if (tab.id === COMMON_CENTS_TAB_LAYOUT_ID) {
    const values = getHeaderValues_(sheet);
    for (let index = 0; index < COMMON_CENTS_TAB_LAYOUT_HEADERS.length; index += 1) {
      if (values[index] === COMMON_CENTS_TAB_LAYOUT_HEADERS[index]) continue;
      if (values[index] !== "" && values[index] !== null) {
        throw new Error(
          `The fixed Tab Layout header at column ${index + 1} conflicts with its contract.`,
        );
      }
      sheet.getRange(1, index + 1).setValue(literalValue_(COMMON_CENTS_TAB_LAYOUT_HEADERS[index]));
    }
  }
  return sheet;
}

function ensureTabColumns_(
  tab: CommonCentsTabDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  plan: CommonCentsPlan,
  properties: GoogleAppsScript.Properties.Properties,
): void {
  if (tab.id === COMMON_CENTS_TAB_LAYOUT_ID || plan.createdTabs.includes(tab.id)) return;
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID];
  if (!layout) throw new Error("The Tab Layout scaffold must exist before other managed tabs.");
  const mappings = getMappingRows_(layout);
  const byColumnId = new Map(
    mappings.filter((row) => row.tabId === tab.id).map((row) => [row.columnId, row]),
  );
  for (const column of tab.columns) {
    const additionId = `column:${tab.id}:${column.id}`;
    if (byColumnId.has(column.id)) continue;
    const headers = getHeaderValues_(sheet);
    const matching = headers.flatMap((header, index) =>
      header === column.header ? [index + 1] : [],
    );
    if (matching.length > 1)
      throw new Error(`The ${tab.name} header ${column.header} is ambiguous.`);
    if (plan.record.applied) {
      const managedColumns = mappings
        .filter((row) => row.tabId === tab.id)
        .map((row) => {
          const index = headers.findIndex((header) => header === row.header);
          return index + 1;
        });
      const resumedColumn = plan.record.tabs[tab.id]?.started[additionId] ? matching : [];
      const lastManagedColumn = Math.max(
        0,
        ...managedColumns,
        ...(plan.addedColumns[tab.id] ?? []),
        ...resumedColumn,
      );
      if (sheet.getLastColumn() > lastManagedColumn) {
        throw new Error(
          `The ${tab.name} tab has extra columns that prevent a safe additive column insertion.`,
        );
      }
    }
    markAdditionStarted_(plan, properties, tab.id, additionId);
    let columnNumber: number;
    if (matching.length === 1) {
      columnNumber = matching[0];
    } else {
      columnNumber = Math.max(sheet.getLastColumn(), 0) + 1;
      ensureGrid_(sheet, tab.minimumDataRows + 1, columnNumber);
      sheet.getRange(1, columnNumber).setValue(literalValue_(column.header));
    }
    const headerNow = getHeaderValues_(sheet);
    if (headerNow.filter((header) => header === column.header).length !== 1) {
      throw new Error(`The ${tab.name} header ${column.header} must occur exactly once.`);
    }
    if (!plan.createdTabs.includes(tab.id)) {
      plan.addedColumns[tab.id] ??= [];
      plan.addedColumns[tab.id].push(columnNumber);
      const presentation = tab.presentation;
      sheet
        .getRange(1, columnNumber, tab.minimumDataRows + 1, 1)
        .setFontFamily(presentation?.fontFamily ?? "Overpass")
        .setFontSize(presentation?.fontSize ?? 10)
        .setFontColor(presentation?.textColor ?? "#1F2937");
      sheet
        .getRange(1, columnNumber)
        .setFontWeight("bold")
        .setBackground(presentation?.headerBackground ?? "#164E63")
        .setFontColor(presentation?.headerTextColor ?? "#FFFFFF")
        .setWrap(true);
      if (column.numberFormat)
        sheet
          .getRange(2, columnNumber, tab.minimumDataRows, 1)
          .setNumberFormat(column.numberFormat);
      if (column.horizontalAlignment)
        sheet
          .getRange(2, columnNumber, tab.minimumDataRows, 1)
          .setHorizontalAlignment(column.horizontalAlignment);
    }
    void columnNumber;
  }
}

function installColumnVisibility_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  properties: GoogleAppsScript.Properties.Properties,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID];
  if (!layout)
    throw new Error("The Tab Layout scaffold must exist before column visibility setup.");
  const columnCache = createColumnResolutionCache_(definition, plan.sheets, layout);
  for (const tab of definition.tabs) {
    const sheet = plan.sheets[tab.id];
    if (!sheet) continue;
    for (const columnId of tab.hiddenColumns ?? []) {
      const columnKey = `${tab.id}:${columnId}`;
      if (plan.record.applied?.columnVisibility?.[columnKey]) continue;
      const columnNumber = resolveColumnNumber_(tab, sheet, layout, columnId, columnCache);
      applyHiddenColumnOnce_(tab, sheet, columnId, columnNumber, plan, properties);
    }
  }
}

function applyHiddenColumnOnce_(
  tab: CommonCentsTabDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  columnId: string,
  columnNumber: number,
  plan: CommonCentsPlan,
  properties: GoogleAppsScript.Properties.Properties,
): void {
  const additionId = `visibility:${columnId}`;
  const progress = plan.record.tabs[tab.id];
  if (progress.complete[additionId]) return;
  if (!progress.started[additionId]) markAdditionStarted_(plan, properties, tab.id, additionId);
  if (plan.fresh || !sheet.isColumnHiddenByUser(columnNumber)) sheet.hideColumns(columnNumber);
  progress.complete[additionId] = true;
  saveBootstrapRecord_(properties, plan.record);
}

function markAdditionStarted_(
  plan: CommonCentsPlan,
  properties: GoogleAppsScript.Properties.Properties,
  tabId: string,
  additionId: string,
): void {
  const progress = plan.record.tabs[tabId];
  progress.state = "incomplete";
  progress.started[additionId] = true;
  saveBootstrapRecord_(properties, plan.record);
}

function ensureGrid_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  rows: number,
  columns: number,
): void {
  if (sheet.getMaxRows() < rows)
    sheet.insertRowsAfter(sheet.getMaxRows(), rows - sheet.getMaxRows());
  if (sheet.getMaxColumns() < columns) {
    sheet.insertColumnsAfter(sheet.getMaxColumns(), columns - sheet.getMaxColumns());
  }
}

function getHeaderValues_(sheet: GoogleAppsScript.Spreadsheet.Sheet): unknown[] {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
}

type CommonCentsMappingRow = {
  row: number;
  tabId: string;
  tabName: string;
  columnId: string;
  header: string;
};

function getMappingRows_(layout: GoogleAppsScript.Spreadsheet.Sheet): CommonCentsMappingRow[] {
  const lastRow = layout.getLastRow();
  if (lastRow < 2) return [];
  const values = layout.getRange(2, 1, lastRow - 1, 4).getValues();
  return values.flatMap((row, index) => {
    if (row[0] === "" && row[1] === "" && row[2] === "" && row[3] === "") return [];
    return [
      {
        row: index + 2,
        tabId: String(row[0]),
        tabName: String(row[1]),
        columnId: String(row[2]),
        header: String(row[3]),
      },
    ];
  });
}

type CommonCentsColumnResolutionCache = {
  mappings: CommonCentsMappingRow[];
  headersByTab: Record<string, unknown[]>;
};

function createColumnResolutionCache_(
  definition: CommonCentsWorkbookDefinition,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
): CommonCentsColumnResolutionCache {
  const headersByTab: Record<string, unknown[]> = {};
  for (const tab of definition.tabs) {
    const sheet = sheets[tab.id];
    if (sheet) headersByTab[tab.id] = getHeaderValues_(sheet);
  }
  return { mappings: getMappingRows_(layout), headersByTab };
}

function validateExistingMappings_(
  definition: CommonCentsWorkbookDefinition,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  record: CommonCentsBootstrapRecord,
): void {
  if (layout.getName() !== "Tab Layout") throw new Error("The fixed Tab Layout sheet was renamed.");
  const rows = getMappingRows_(layout);
  const seenPairs = new Set<string>();
  const seenHeaders = new Set<string>();
  for (const mapping of rows) {
    const pair = `${mapping.tabId}\u0000${mapping.columnId}`;
    const headerPair = `${mapping.tabId}\u0000${mapping.header}`;
    if (seenPairs.has(pair) || seenHeaders.has(headerPair)) {
      throw new Error("The Tab Layout registry contains duplicate logical or header mappings.");
    }
    seenPairs.add(pair);
    seenHeaders.add(headerPair);
    const tab = definition.tabs.find((candidate) => candidate.id === mapping.tabId);
    if (!tab || mapping.tabId === COMMON_CENTS_TAB_LAYOUT_ID) {
      throw new Error("The Tab Layout registry contains an unknown or self-mapped tab.");
    }
    const mappingId = `mapping:${mapping.tabId}:${mapping.columnId}`;
    const isApplied = Boolean(record.applied?.columns[`${mapping.tabId}:${mapping.columnId}`]);
    const layoutProgress = record.tabs[COMMON_CENTS_TAB_LAYOUT_ID];
    const isInProgress = Boolean(
      layoutProgress?.started[mappingId] || layoutProgress?.complete[mappingId],
    );
    if (!isApplied && !isInProgress) {
      throw new Error(
        `The Tab Layout mapping for ${mapping.tabId}.${mapping.columnId} has no recorded application ownership.`,
      );
    }
    const target =
      sheets[tab.id] ??
      (record.tabs[tab.id]?.sheetId !== undefined
        ? SpreadsheetApp.getActiveSpreadsheet().getSheetById(record.tabs[tab.id].sheetId!)
        : null);
    if (!target) continue;
    if (target.getName() !== mapping.tabName)
      throw new Error(`The ${tab.name} sheet name conflicts with its registry mapping.`);
    const matching = getHeaderValues_(target).filter((header) => header === mapping.header);
    if (matching.length !== 1)
      throw new Error(`A mapped ${tab.name} header is missing or ambiguous.`);
  }
  for (const key of Object.keys(record.applied?.columns ?? {})) {
    const separator = key.indexOf(":");
    const tabId = key.slice(0, separator);
    const columnId = key.slice(separator + 1);
    if (tabId === COMMON_CENTS_TAB_LAYOUT_ID) continue;
    if (!rows.some((row) => row.tabId === tabId && row.columnId === columnId)) {
      throw new Error(`The Tab Layout mapping for ${tabId}.${columnId} is missing.`);
    }
  }
}

function validateSettingRows_(
  definition: CommonCentsWorkbookDefinition,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet | null,
  record: CommonCentsBootstrapRecord,
): void {
  const settingsTab = definition.tabs.find((tab) => tab.id === "settings");
  const sheet = settingsTab ? sheets[settingsTab.id] : null;
  if (!settingsTab || !sheet) return;
  const settingColumn = settingsTab.columns.find((column) => column.id === "setting");
  if (!settingColumn) throw new Error("The Settings definition has no Setting column.");
  const columnNumber = layout
    ? resolveColumnNumber_(settingsTab, sheet, layout, "setting")
    : settingsTab.columns.findIndex((column) => column.id === "setting") + 1;
  const names = sheet
    .getRange(2, columnNumber, Math.max(1, sheet.getMaxRows() - 1), 1)
    .getValues()
    .flat();
  const valueColumn = layout
    ? resolveColumnNumber_(settingsTab, sheet, layout, "value")
    : settingsTab.columns.findIndex((column) => column.id === "value") + 1;
  const descriptionColumn = layout
    ? resolveColumnNumber_(settingsTab, sheet, layout, "description")
    : settingsTab.columns.findIndex((column) => column.id === "description") + 1;
  const rowValues = sheet
    .getRange(2, 1, Math.max(1, sheet.getMaxRows() - 1), Math.max(1, sheet.getLastColumn()))
    .getValues();
  const found = new Map<string, number>();
  for (let index = 0; index < names.length; index += 1) {
    const value = names[index];
    if (typeof value !== "string" || !value) continue;
    const key = value.toLocaleLowerCase();
    if (found.has(key)) throw new Error("The Settings sheet contains duplicate setting names.");
    found.set(key, index + 2);
  }
  for (const setting of definition.settings) {
    const row = found.get(setting.name.toLocaleLowerCase());
    const additionId = `setting:${setting.name}`;
    if (row === undefined) {
      if (record.tabs.settings?.complete[additionId]) {
        throw new Error(`The recorded setting ${setting.name} is missing.`);
      }
      continue;
    }
    const expected = setting.name;
    if (names[row - 2] !== expected) {
      throw new Error(
        `The configured setting ${setting.name} conflicts with an existing case variant.`,
      );
    }
    if (!record.applied?.settings[setting.name] && !record.tabs.settings?.started[additionId]) {
      throw new Error(`An unowned row already uses the configured setting name ${setting.name}.`);
    }
    if (record.tabs.settings?.started[additionId] && !record.applied?.settings[setting.name]) {
      const description = rowValues[row - 2][descriptionColumn - 1];
      if (description !== "" && description !== setting.description) {
        throw new Error(`The incomplete ${setting.name} setting has conflicting metadata.`);
      }
    }
  }

  for (let index = 0; index < names.length; index += 1) {
    if (names[index] !== "" && names[index] !== null) continue;
    const row = rowValues[index];
    if (row[valueColumn - 1] !== "" || row[descriptionColumn - 1] !== "") {
      throw new Error(`Settings row ${index + 2} has content without a Setting name.`);
    }
  }
}

function validateCategorySeedRows_(
  definition: CommonCentsWorkbookDefinition,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet | null,
  record: CommonCentsBootstrapRecord,
): void {
  const tab = definition.tabs.find((candidate) => candidate.id === "categories")!;
  const sheet = sheets[tab.id];
  if (!sheet) return;
  const positions = categoryColumnPositions_(tab, sheet, layout!);
  const columnNumbers = Object.values(positions);
  const rowValues = sheet
    .getRange(2, 1, Math.max(1, sheet.getMaxRows() - 1), Math.max(1, sheet.getLastColumn()))
    .getValues();
  const names = new Map<string, number>();
  for (let index = 0; index < rowValues.length; index += 1) {
    const row = rowValues[index];
    const category = row[positions.category - 1];
    const hasCategoryContent = columnNumbers.some((column) => {
      const value = row[column - 1];
      return value !== "" && value !== null;
    });
    if (category === "" || category === null) {
      if (hasCategoryContent) {
        throw new Error(`Categories row ${index + 2} has content without a Category name.`);
      }
      continue;
    }
    if (typeof category !== "string")
      throw new Error(`Categories row ${index + 2} has a non-text Category name.`);
    const normalizedName = category.toLocaleLowerCase();
    if (names.has(normalizedName))
      throw new Error("The Categories sheet contains duplicate names.");
    names.set(normalizedName, index + 2);
  }

  for (const seed of tab.seedRows ?? []) {
    const seedId = `seed:${tab.id}:${seed.key}`;
    const applied = Boolean(record.applied?.seedRows?.[`${tab.id}:${seed.key}`]);
    const started = Boolean(record.tabs[tab.id]?.started[seedId]);
    const completed = Boolean(record.tabs[tab.id]?.complete[seedId]);
    const row = names.get(seed.key.toLocaleLowerCase());
    if (row === undefined) continue;
    if (applied || completed) continue;
    if (!started) {
      throw new Error(`An unowned Categories row already uses the starter name ${seed.key}.`);
    }
    for (const [columnId, expected] of Object.entries(seed.values)) {
      const value = sheet.getRange(row, positions[columnId]).getValue();
      if (!isBlankValue_(value) && value !== expected) {
        throw new Error(`The interrupted starter category ${seed.key} has conflicting content.`);
      }
    }
  }
}

function categoryColumnPositions_(
  tab: CommonCentsTabDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
): Record<string, number> {
  const positions: Record<string, number> = {};
  for (const column of tab.columns) {
    positions[column.id] = resolveColumnNumber_(tab, sheet, layout, column.id);
  }
  return positions;
}

function isBlankValue_(value: unknown): boolean {
  return value === "" || value === null;
}

function validateUnmappedColumns_(
  definition: CommonCentsWorkbookDefinition,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet | null,
  record: CommonCentsBootstrapRecord,
): void {
  if (!layout) return;
  const mappings = getMappingRows_(layout);
  for (const tab of definition.tabs) {
    if (tab.id === COMMON_CENTS_TAB_LAYOUT_ID) continue;
    const sheet = sheets[tab.id];
    if (!sheet) continue;
    const headers = getHeaderValues_(sheet);
    for (const column of tab.columns) {
      if (mappings.some((row) => row.tabId === tab.id && row.columnId === column.id)) continue;
      const matches = headers.filter((header) => header === column.header).length;
      const additionId = `column:${tab.id}:${column.id}`;
      if (matches > 0 && !record.tabs[tab.id]?.started[additionId]) {
        throw new Error(
          `An unmapped column already uses the configured ${tab.name} header ${column.header}.`,
        );
      }
    }
  }
}

function installSettings_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  properties: GoogleAppsScript.Properties.Properties,
): void {
  const tab = definition.tabs.find((candidate) => candidate.id === "settings")!;
  const sheet = plan.sheets[tab.id]!;
  if (plan.fresh && plan.createdTabs.includes(tab.id)) {
    const settingIndex = tab.columns.findIndex((column) => column.id === "setting");
    const valueIndex = tab.columns.findIndex((column) => column.id === "value");
    const descriptionIndex = tab.columns.findIndex((column) => column.id === "description");
    if (settingIndex < 0 || valueIndex < 0 || descriptionIndex < 0) {
      throw new Error("The Settings definition is missing a required column.");
    }
    const rows = definition.settings.map((setting) => {
      const row: Array<string | number | boolean | null> = Array(tab.columns.length).fill("");
      row[settingIndex] = literalValue_(setting.name);
      row[descriptionIndex] = literalValue_(setting.description);
      if (Object.prototype.hasOwnProperty.call(setting, "initialValue")) {
        const initialValue = setting.initialValue;
        row[valueIndex] =
          typeof initialValue === "string" ? literalValue_(initialValue) : (initialValue ?? null);
      }
      return row;
    });
    markAdditionsStarted_(
      plan,
      properties,
      tab.id,
      definition.settings.map((setting) => `setting:${setting.name}`),
    );
    writeRowsInBatch_(sheet, 2, 1, rows);
    for (const [index, setting] of definition.settings.entries()) {
      if (setting.numberFormat)
        sheet.getRange(index + 2, valueIndex + 1).setNumberFormat(setting.numberFormat);
      plan.record.tabs[tab.id].complete[`setting:${setting.name}`] = true;
    }
    saveBootstrapRecord_(properties, plan.record);
    return;
  }
  const settingColumn = resolveColumnNumber_(
    tab,
    sheet,
    plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!,
    "setting",
  );
  const valueColumn = resolveColumnNumber_(
    tab,
    sheet,
    plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!,
    "value",
  );
  const descriptionColumn = resolveColumnNumber_(
    tab,
    sheet,
    plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!,
    "description",
  );
  const values = sheet
    .getRange(2, settingColumn, Math.max(1, sheet.getMaxRows() - 1), 1)
    .getValues()
    .flat();
  for (const setting of definition.settings) {
    const existingRows = values.flatMap((value, index) =>
      typeof value === "string" && value.toLocaleLowerCase() === setting.name.toLocaleLowerCase()
        ? [index + 2]
        : [],
    );
    if (existingRows.length > 1) throw new Error(`The setting ${setting.name} is ambiguous.`);
    let row = existingRows[0];
    const additionId = `setting:${setting.name}`;
    const isNew = row === undefined;
    if (row === undefined) {
      markAdditionStarted_(plan, properties, tab.id, additionId);
      row = firstBlankRow_(sheet, settingColumn);
      writeLiteral_(sheet.getRange(row, settingColumn), setting.name);
      writeLiteral_(sheet.getRange(row, descriptionColumn), setting.description);
      if (Object.prototype.hasOwnProperty.call(setting, "initialValue")) {
        writeNative_(sheet.getRange(row, valueColumn), setting.initialValue);
      }
    } else if (values[row - 2] !== setting.name) {
      throw new Error(`The setting ${setting.name} conflicts with an existing case variant.`);
    }
    const settingProgress = plan.record.tabs[tab.id];
    const resuming = settingProgress.started[additionId] && !settingProgress.complete[additionId];
    if (resuming) {
      const descriptionRange = sheet.getRange(row, descriptionColumn);
      const existingDescription = descriptionRange.getValue();
      if (existingDescription === "") writeLiteral_(descriptionRange, setting.description);
      else if (existingDescription !== setting.description) {
        throw new Error(`The incomplete ${setting.name} setting has conflicting description text.`);
      }
    }
    const valueRange = sheet.getRange(row, valueColumn);
    if ((isNew || resuming) && setting.numberFormat)
      valueRange.setNumberFormat(setting.numberFormat);
  }
  void spreadsheet;
}

function firstBlankRow_(sheet: GoogleAppsScript.Spreadsheet.Sheet, column: number): number {
  const values = sheet
    .getRange(2, column, Math.max(1, sheet.getMaxRows() - 1), 1)
    .getValues()
    .flat();
  const index = values.findIndex((value) => value === "" || value === null);
  return index < 0 ? sheet.getMaxRows() + 1 : index + 2;
}

function installCategorySeeds_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  properties: GoogleAppsScript.Properties.Properties,
  reportProgress?: (message: string) => void,
): void {
  const tab = definition.tabs.find((candidate) => candidate.id === "categories")!;
  const sheet = plan.sheets[tab.id]!;
  if (plan.fresh && plan.createdTabs.includes(tab.id)) {
    const seeds = tab.seedRows ?? [];
    if (seeds.length === 0) return;
    markAdditionsStarted_(
      plan,
      properties,
      tab.id,
      seeds.map((seed) => `seed:${tab.id}:${seed.key}`),
    );
    const rows = seeds.map((seed) =>
      tab.columns.map((column) => {
        const value = seed.values[column.id];
        if (typeof value === "string") return literalValue_(value);
        return value ?? null;
      }),
    );
    writeRowsInBatch_(sheet, 2, 1, rows);
    for (const seed of seeds)
      plan.record.tabs[tab.id].complete[`seed:${tab.id}:${seed.key}`] = true;
    saveBootstrapRecord_(properties, plan.record);
    return;
  }
  const positions = categoryColumnPositions_(tab, sheet, plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!);
  for (const seed of tab.seedRows ?? []) {
    const seedId = `seed:${tab.id}:${seed.key}`;
    if (plan.record.applied?.seedRows?.[`${tab.id}:${seed.key}`]) continue;
    if (plan.record.tabs[tab.id]?.complete[seedId]) continue;
    reportProgress?.(`Adding category ${seed.key}…`);

    const lastRow = Math.max(sheet.getLastRow(), 1);
    const names = sheet
      .getRange(2, positions.category, Math.max(1, lastRow - 1), 1)
      .getValues()
      .flat();
    const matches = names.flatMap((name, index) =>
      typeof name === "string" && name.toLocaleLowerCase() === seed.key.toLocaleLowerCase()
        ? [index + 2]
        : [],
    );
    if (matches.length > 1) throw new Error(`The starter category ${seed.key} is ambiguous.`);
    let row = matches[0];
    const started = Boolean(plan.record.tabs[tab.id]?.started[seedId]);
    if (row !== undefined && !started) {
      throw new Error(`An unowned Categories row already uses the starter name ${seed.key}.`);
    }
    if (row === undefined) {
      if (!started) markAdditionStarted_(plan, properties, tab.id, seedId);
      const width = Math.max(sheet.getLastColumn(), tab.columns.length);
      const data = sheet.getRange(2, 1, Math.max(1, sheet.getMaxRows() - 1), width).getValues();
      const blankIndex = data.findIndex((values) => values.every(isBlankValue_));
      row = blankIndex < 0 ? sheet.getMaxRows() + 1 : blankIndex + 2;
    }

    for (const [columnId, expected] of Object.entries(seed.values)) {
      const cell = sheet.getRange(row, positions[columnId]);
      const current = cell.getValue();
      if (isBlankValue_(current)) {
        if (!isBlankValue_(expected)) writeNative_(cell, expected);
      } else if (current !== expected) {
        throw new Error(`The interrupted starter category ${seed.key} has conflicting content.`);
      }
    }
    plan.record.tabs[tab.id].complete[seedId] = true;
    saveBootstrapRecord_(properties, plan.record);
  }
}

function writeLiteral_(range: GoogleAppsScript.Spreadsheet.Range, value: string): void {
  range.setValue(literalValue_(value));
}

function writeNative_(range: GoogleAppsScript.Spreadsheet.Range, value: unknown): void {
  range.setValue(typeof value === "string" ? literalValue_(value) : value);
}

function literalValue_(value: string): string {
  return value.startsWith("=") ? `'${value}` : value;
}

function installMappings_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  properties: GoogleAppsScript.Properties.Properties,
  reportProgress?: (message: string) => void,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!;
  if (plan.fresh && plan.createdTabs.includes(COMMON_CENTS_TAB_LAYOUT_ID)) {
    const entries = definition.tabs
      .filter((tab) => tab.id !== COMMON_CENTS_TAB_LAYOUT_ID)
      .flatMap((tab) =>
        tab.columns.map((column) => ({ tab, column, id: `mapping:${tab.id}:${column.id}` })),
      );
    markAdditionsStarted_(
      plan,
      properties,
      COMMON_CENTS_TAB_LAYOUT_ID,
      entries.map((entry) => entry.id),
    );
    const rows = entries.map(({ tab, column }) => [
      literalValue_(tab.id),
      literalValue_(tab.name),
      literalValue_(column.id),
      literalValue_(column.header),
    ]);
    writeRowsInBatch_(layout, 2, 1, rows);
    for (const entry of entries)
      plan.record.tabs[COMMON_CENTS_TAB_LAYOUT_ID].complete[entry.id] = true;
    saveBootstrapRecord_(properties, plan.record);
    return;
  }
  const mappings = getMappingRows_(layout);
  for (const tab of definition.tabs) {
    if (tab.id === COMMON_CENTS_TAB_LAYOUT_ID) continue;
    reportProgress?.(`Updating mappings for ${tab.name}…`);
    const sheet = plan.sheets[tab.id]!;
    for (const column of tab.columns) {
      let mapping = mappings.find((row) => row.tabId === tab.id && row.columnId === column.id);
      const additionId = `mapping:${tab.id}:${column.id}`;
      if (!mapping) {
        markAdditionStarted_(plan, properties, COMMON_CENTS_TAB_LAYOUT_ID, additionId);
        const row = firstEmptyMappingRow_(layout);
        const headerRow = getHeaderValues_(sheet);
        const headerMatches = headerRow.flatMap((header, index) =>
          header === column.header ? [index + 1] : [],
        );
        if (headerMatches.length !== 1)
          throw new Error(`The ${tab.name} header ${column.header} is missing or ambiguous.`);
        layout
          .getRange(row, 1, 1, 4)
          .setValues([
            [tab.id, sheet.getName(), column.id, String(headerRow[headerMatches[0] - 1])].map(
              (value) => literalValue_(String(value)),
            ),
          ]);
        mapping = {
          row,
          tabId: tab.id,
          tabName: sheet.getName(),
          columnId: column.id,
          header: column.header,
        };
        mappings.push(mapping);
      }
    }
  }
  void spreadsheet;
}

function firstEmptyMappingRow_(layout: GoogleAppsScript.Spreadsheet.Sheet): number {
  const lastRow = Math.max(layout.getLastRow(), 1);
  const values = layout.getRange(2, 1, Math.max(1, lastRow), 4).getValues();
  const index = values.findIndex((row) => row.every((value) => value === "" || value === null));
  return index < 0 ? lastRow + 1 : index + 2;
}

function resolveColumnNumber_(
  tab: CommonCentsTabDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  columnId: string,
  cache?: CommonCentsColumnResolutionCache,
): number {
  const mapping = (cache?.mappings ?? getMappingRows_(layout)).find(
    (row) => row.tabId === tab.id && row.columnId === columnId,
  );
  const definitionColumn = tab.columns.find((column) => column.id === columnId);
  if (!definitionColumn) throw new Error(`The ${tab.name} column ${columnId} is not configured.`);
  const header = mapping?.header ?? definitionColumn.header;
  const matches = (cache?.headersByTab[tab.id] ?? getHeaderValues_(sheet)).flatMap((value, index) =>
    value === header ? [index + 1] : [],
  );
  if (matches.length !== 1)
    throw new Error(`The ${tab.name} column ${columnId} is missing or ambiguous.`);
  return matches[0];
}

function installFormulas_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!;
  const mappings = getMappingRows_(layout);
  for (const formula of definition.formulas ?? []) {
    if (!plan.record.applied?.formulas[formula.id]) {
      markAdditionStarted_(
        plan,
        PropertiesService.getDocumentProperties(),
        formula.target.tabId,
        `formula:${formula.id}`,
      );
    }
    if (formula.target.tabId === COMMON_CENTS_TAB_LAYOUT_ID && formula.target.a1) {
      const cell = formula.target.a1.match(/^([A-Z]+)2$/);
      if (!cell)
        throw new Error(`Formula ${formula.id} is outside the Tab Layout seed-row contract.`);
      writeMappedFormulas_(layout, formula, mappings);
      continue;
    }
    const target = resolveTargetRange_(definition, formula.target, plan.sheets, layout);
    const currentFormulas = target.getFormulas();
    if (currentFormulas.some((row) => row.some((value) => value && value !== formula.formula))) {
      throw new Error(`Formula ${formula.id} conflicts with existing workbook content.`);
    }
    if (formula.notation === "R1C1") target.setFormulaR1C1(formula.formula);
    else target.setFormula(formula.formula);
  }
  void spreadsheet;
}

function mappingRowGroups_(mappings: CommonCentsMappingRow[]): CommonCentsMappingRow[][] {
  const sorted = [...mappings].sort((left, right) => left.row - right.row);
  const groups: CommonCentsMappingRow[][] = [];
  for (const mapping of sorted) {
    const current = groups[groups.length - 1];
    if (!current || mapping.row !== current[current.length - 1].row + 1) groups.push([mapping]);
    else current.push(mapping);
  }
  return groups;
}

function writeMappedFormulas_(
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  formula: CommonCentsFormulaDefinition,
  mappings: CommonCentsMappingRow[],
): void {
  const match = formula.target.a1?.match(/^([A-Z]+)2$/);
  if (!match) throw new Error(`Formula ${formula.id} is outside the Tab Layout seed-row contract.`);
  const column = columnLettersToNumber_(match[1]);
  for (const group of mappingRowGroups_(mappings)) {
    const range = layout.getRange(group[0].row, column, group.length, 1);
    const formulas = range.getFormulas();
    let changed = false;
    for (const [index, mapping] of group.entries()) {
      const expected = mappingFormula_(formula, mapping.row);
      const current = formulas[index][0];
      if (current && current !== expected) {
        throw new Error(`A Tab Layout formula conflicts at row ${mapping.row}.`);
      }
      if (!current) {
        formulas[index][0] = expected;
        changed = true;
      }
    }
    if (changed) range.setFormulas(formulas);
  }
}

function getMappedFormulaValues_(
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  formula: CommonCentsFormulaDefinition,
  mappings: CommonCentsMappingRow[],
): Map<number, string> {
  const match = formula.target.a1?.match(/^([A-Z]+)2$/);
  if (!match) throw new Error(`Formula ${formula.id} has an invalid Tab Layout target.`);
  const column = columnLettersToNumber_(match[1]);
  const values = new Map<number, string>();
  for (const group of mappingRowGroups_(mappings)) {
    const formulas = layout.getRange(group[0].row, column, group.length, 1).getFormulas();
    for (const [index, mapping] of group.entries()) values.set(mapping.row, formulas[index][0]);
  }
  return values;
}

function columnLettersToNumber_(letters: string): number {
  let result = 0;
  for (const letter of letters) result = result * 26 + letter.charCodeAt(0) - 64;
  return result;
}

function resolveTargetRange_(
  definition: CommonCentsWorkbookDefinition,
  target: CommonCentsTarget,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  cache?: CommonCentsColumnResolutionCache,
): GoogleAppsScript.Spreadsheet.Range {
  const tab = definition.tabs.find((candidate) => candidate.id === target.tabId);
  const sheet = sheets[target.tabId];
  if (!tab || !sheet)
    throw new Error("A configured operation target refers to a missing managed tab.");
  if (target.a1) {
    if (target.tabId !== COMMON_CENTS_TAB_LAYOUT_ID)
      throw new Error("Fixed A1 targets are only supported on Tab Layout.");
    return sheet.getRange(target.a1);
  }
  if (!target.columnId) throw new Error("A configured target has no logical column.");
  const column = resolveColumnNumber_(tab, sheet, layout, target.columnId, cache);
  if (target.rows === "header") return sheet.getRange(1, column);
  if (target.rows === "allocatedDataRows") return sheet.getRange(2, column, tab.minimumDataRows, 1);
  if (target.rows === "setting" && target.rowKey) {
    const settings = definition.tabs.find((candidate) => candidate.id === "settings");
    const settingsSheet = settings ? sheets[settings.id] : null;
    if (!settings || !settingsSheet)
      throw new Error("Settings is unavailable for a setting target.");
    const nameColumn = resolveColumnNumber_(settings, settingsSheet, layout, "setting");
    const names = settingsSheet
      .getRange(2, nameColumn, Math.max(1, settingsSheet.getMaxRows() - 1), 1)
      .getValues()
      .flat();
    const rowIndex = names.findIndex((name) => name === target.rowKey);
    if (rowIndex < 0) throw new Error(`The configured setting ${target.rowKey} is missing.`);
    return sheet.getRange(rowIndex + 2, column);
  }
  if (target.rows === "cell" && target.rowKey) {
    const row = Number(target.rowKey);
    if (!Number.isInteger(row) || row < 1) throw new Error("A cell target has an invalid row key.");
    return sheet.getRange(row, column);
  }
  throw new Error("This configured target coverage is not supported.");
}

function installValidations_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!;
  for (const validation of definition.validations ?? []) {
    if (!validation.target) throw new Error(`Validation ${validation.id} has no target.`);
    if (!plan.record.applied?.validations[validation.id]) {
      markAdditionStarted_(
        plan,
        PropertiesService.getDocumentProperties(),
        validation.target.tabId,
        `validation:${validation.id}`,
      );
    }
    const target = resolveTargetRange_(definition, validation.target, plan.sheets, layout);
    const builder = buildValidation_(validation, definition, plan.sheets, layout, spreadsheet);
    const expected = builder.build();
    // The configured validation applies to this range as a unit; compare its anchor rule.
    const existingRule = plan.fresh ? null : target.getDataValidation();
    if (existingRule && !sameValidation_(existingRule, expected)) {
      throw new Error(
        `Validation ${validation.id} conflicts with the existing rule at ${target.getA1Notation()}.`,
      );
    }
    if (!existingRule) target.setDataValidation(expected);
  }

  for (const setting of definition.settings) {
    if (!setting.validation) continue;
    const tab = definition.tabs.find((candidate) => candidate.id === "settings")!;
    const sheet = plan.sheets[tab.id]!;
    const row = resolveSettingRow_(definition, setting.name, plan.sheets, layout);
    const column = resolveColumnNumber_(tab, sheet, layout, "value");
    const range = sheet.getRange(row, column);
    const builder = buildValidation_(
      setting.validation,
      definition,
      plan.sheets,
      layout,
      spreadsheet,
      row,
    );
    const expected = builder.build();
    const current = plan.fresh ? null : range.getDataValidation();
    if (current && !sameValidation_(current, expected)) {
      throw new Error(
        `The validation for setting ${setting.name} conflicts with an existing rule.`,
      );
    }
    if (!current) range.setDataValidation(expected);
  }
}

function buildValidation_(
  rule: CommonCentsValidationDefinition,
  definition: CommonCentsWorkbookDefinition,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  settingRow?: number,
): GoogleAppsScript.Spreadsheet.DataValidationBuilder {
  const builder = SpreadsheetApp.newDataValidation();
  const args = rule.arguments ?? [];
  switch (rule.criteria) {
    case "list":
      builder.requireValueInList((rule.values ?? []) as string[], true);
      break;
    case "range": {
      if (args.length !== 2 || typeof args[0] !== "string" || typeof args[1] !== "string") {
        throw new Error(`Range validation ${rule.id} requires a logical tab and column target.`);
      }
      const range = resolveTargetRange_(
        definition,
        { tabId: args[0], columnId: args[1], rows: "allocatedDataRows" },
        sheets,
        layout,
      );
      builder.requireValueInRange(range, true);
      break;
    }
    case "customFormula": {
      const formula = args[0];
      if (typeof formula !== "string" || !formula.startsWith("=")) {
        throw new Error(`Custom-formula validation ${rule.id} has no formula.`);
      }
      builder.requireFormulaSatisfied(
        settingRow
          ? formula.replace(
              /\b([A-Z]+)2\b/g,
              (_match, letters: string) => `${letters}${settingRow}`,
            )
          : formula,
      );
      break;
    }
    case "checkbox":
      builder.requireCheckbox();
      break;
    case "date": {
      const condition = String(args[0] ?? "DATE_IS_VALID_DATE");
      const criteria = (
        SpreadsheetApp.DataValidationCriteria as unknown as Record<
          string,
          GoogleAppsScript.Spreadsheet.DataValidationCriteria
        >
      )[condition];
      if (!criteria) throw new Error(`Date validation ${rule.id} has an unsupported criterion.`);
      builder.withCriteria(criteria, args.slice(1));
      break;
    }
    case "numeric": {
      const condition = String(args[0] ?? "NUMBER_BETWEEN");
      const criteria = (
        SpreadsheetApp.DataValidationCriteria as unknown as Record<
          string,
          GoogleAppsScript.Spreadsheet.DataValidationCriteria
        >
      )[condition];
      if (!criteria) throw new Error(`Numeric validation ${rule.id} has an unsupported criterion.`);
      builder.withCriteria(criteria, args.slice(1));
      break;
    }
    default:
      throw new Error(`Validation ${rule.id} has an unsupported criterion.`);
  }
  builder.setAllowInvalid(rule.allowInvalid);
  if (rule.helpText) builder.setHelpText(rule.helpText);
  void spreadsheet;
  return builder;
}

function sameValidation_(
  left: GoogleAppsScript.Spreadsheet.DataValidation,
  right: GoogleAppsScript.Spreadsheet.DataValidation,
): boolean {
  if (
    String(left.getCriteriaType()) !== String(right.getCriteriaType()) ||
    left.getAllowInvalid() !== right.getAllowInvalid() ||
    left.getHelpText() !== right.getHelpText()
  ) {
    return false;
  }

  const leftValues = left.getCriteriaValues();
  const rightValues = right.getCriteriaValues();
  if (String(left.getCriteriaType()) === "CUSTOM_FORMULA") {
    const actualFormula = leftValues[0];
    const expectedFormula = rightValues[0];
    if (typeof actualFormula !== "string" || typeof expectedFormula !== "string") return false;
    return actualFormula === expectedFormula;
  }

  const normalize = (rule: GoogleAppsScript.Spreadsheet.DataValidation): string =>
    JSON.stringify({
      criteria: String(rule.getCriteriaType()),
      values: rule.getCriteriaValues().map((value) => {
        if (value && typeof value === "object" && "getA1Notation" in value) {
          const range = value as GoogleAppsScript.Spreadsheet.Range;
          return `${range.getSheet().getSheetId()}:${range.getA1Notation()}`;
        }
        return value;
      }),
      allowInvalid: rule.getAllowInvalid(),
      helpText: rule.getHelpText(),
    });
  return normalize(left) === normalize(right);
}

function resolveSettingRow_(
  definition: CommonCentsWorkbookDefinition,
  settingName: string,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
): number {
  const tab = definition.tabs.find((candidate) => candidate.id === "settings")!;
  const sheet = sheets[tab.id]!;
  const column = resolveColumnNumber_(tab, sheet, layout, "setting");
  const values = sheet
    .getRange(2, column, Math.max(1, sheet.getLastRow() - 1), 1)
    .getValues()
    .flat();
  const rows = values.flatMap((value, index) => (value === settingName ? [index + 2] : []));
  if (rows.length !== 1) throw new Error(`The setting ${settingName} is missing or ambiguous.`);
  return rows[0];
}

function installPresentation_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!;
  const columnCache = createColumnResolutionCache_(definition, plan.sheets, layout);
  for (const tab of definition.tabs) {
    const needsInitialPresentation =
      plan.createdTabs.includes(tab.id) ||
      (!plan.record.applied && plan.record.tabs[tab.id]?.state !== "complete");
    const sheet = plan.sheets[tab.id]!;
    const lastColumn = Math.max(sheet.getLastColumn(), tab.columns.length);
    const header = sheet.getRange(1, 1, 1, lastColumn);
    header.setHorizontalAlignment("left").setVerticalAlignment("middle");
    if (!needsInitialPresentation) continue;
    const presentation = { ...definition.presentation, ...tab.presentation };
    const allocated = sheet.getRange(1, 1, tab.minimumDataRows + 1, lastColumn);
    allocated
      .setFontFamily(presentation.fontFamily)
      .setFontSize(presentation.fontSize)
      .setFontColor(presentation.textColor);
    sheet.setFrozenRows(presentation.frozenHeaderRows);
    sheet.setFrozenColumns(0);
    header
      .setFontWeight("bold")
      .setBackground(presentation.headerBackground)
      .setFontColor(presentation.headerTextColor)
      .setWrap(true);
    if (presentation.bandedRows) {
      const range = sheet.getRange(1, 1, tab.minimumDataRows + 1, lastColumn);
      const existing = sheet.getBandings();
      const exact = existing.filter(
        (banding) => banding.getRange().getA1Notation() === range.getA1Notation(),
      );
      if (exact.length > 1) throw new Error(`The ${tab.name} tab has duplicate row banding.`);
      if (exact.length === 1) {
        exact[0]
          .setHeaderRowColor(presentation.headerBackground)
          .setFirstRowColor(presentation.rowColors[0])
          .setSecondRowColor(presentation.rowColors[1]);
      } else {
        if (existing.length > 0 && plan.record.tabs[tab.id]?.state === "complete") {
          throw new Error(`The ${tab.name} tab has a conflicting row-banding range.`);
        }
        range
          .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
          .setHeaderRowColor(presentation.headerBackground)
          .setFirstRowColor(presentation.rowColors[0])
          .setSecondRowColor(presentation.rowColors[1]);
      }
    }
    for (const column of tab.columns) {
      if (!column.numberFormat) continue;
      const columnNumber = resolveColumnNumber_(tab, sheet, layout, column.id, columnCache);
      sheet.getRange(2, columnNumber, tab.minimumDataRows, 1).setNumberFormat(column.numberFormat);
    }
    for (const column of tab.columns) {
      if (!column.horizontalAlignment) continue;
      const columnNumber = resolveColumnNumber_(tab, sheet, layout, column.id, columnCache);
      sheet
        .getRange(2, columnNumber, tab.minimumDataRows, 1)
        .setHorizontalAlignment(column.horizontalAlignment);
    }
  }
  if (plan.createdTabs.length > 0) SpreadsheetApp.flush();
  for (const tabId of plan.createdTabs) {
    const tab = definition.tabs.find((candidate) => candidate.id === tabId)!;
    const sheet = plan.sheets[tabId]!;
    for (const column of tab.columns) {
      const columnNumber = resolveColumnNumber_(tab, sheet, layout, column.id, columnCache);
      sheet.setColumnWidth(columnNumber, column.widthPixels);
    }
  }
  for (const [tabId, addedColumns] of Object.entries(plan.addedColumns)) {
    if (addedColumns.length === 0) continue;
    const tab = definition.tabs.find((candidate) => candidate.id === tabId)!;
    const sheet = plan.sheets[tabId]!;
    const presentation = { ...definition.presentation, ...tab.presentation };
    if (!presentation.bandedRows) continue;
    const oldIds = Object.keys(plan.record.applied?.columns ?? {})
      .filter((key) => key.startsWith(`${tabId}:`))
      .map((key) => key.slice(tabId.length + 1));
    if (oldIds.length === 0) continue;
    const mappings = getMappingRows_(layout).filter((mapping) => mapping.tabId === tabId);
    const oldPositions = mappings
      .filter((mapping) => oldIds.includes(mapping.columnId))
      .map(
        (mapping) => getHeaderValues_(sheet).findIndex((header) => header === mapping.header) + 1,
      );
    const oldLastColumn = Math.max(0, ...oldPositions);
    const newLastColumn = Math.max(
      ...mappings.map(
        (mapping) => getHeaderValues_(sheet).findIndex((header) => header === mapping.header) + 1,
      ),
    );
    const oldRange = sheet.getRange(1, 1, tab.minimumDataRows + 1, oldLastColumn);
    const newRange = sheet.getRange(1, 1, tab.minimumDataRows + 1, newLastColumn);
    const bandings = sheet.getBandings();
    const matches = bandings.filter(
      (banding) => banding.getRange().getA1Notation() === oldRange.getA1Notation(),
    );
    if (matches.length !== 1)
      throw new Error(`The ${tab.name} row-banding range cannot be extended safely.`);
    for (const banding of bandings) {
      if (banding === matches[0]) continue;
      if (rangesOverlap_(banding.getRange(), newRange)) {
        throw new Error(`The ${tab.name} row-banding extension overlaps unrelated banding.`);
      }
    }
    matches[0]
      .setRange(newRange)
      .setHeaderRowColor(presentation.headerBackground)
      .setFirstRowColor(presentation.rowColors[0])
      .setSecondRowColor(presentation.rowColors[1]);
  }
  void spreadsheet;
}

function installWarnings_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!;
  const columnCache = createColumnResolutionCache_(definition, plan.sheets, layout);
  const warnings = allWarningDefinitions_(definition);
  if (plan.fresh) {
    const warningsByTab = new Map<string, string[]>();
    for (const warning of warnings) {
      const ids = warningsByTab.get(warning.target.tabId) ?? [];
      ids.push(`warning:${warning.id}`);
      warningsByTab.set(warning.target.tabId, ids);
    }
    for (const [tabId, additionIds] of warningsByTab) {
      markAdditionsStarted_(plan, PropertiesService.getDocumentProperties(), tabId, additionIds);
    }
  }
  const protectionsBySheetId = new Map<number, GoogleAppsScript.Spreadsheet.Protection[]>();
  for (const warning of warnings) {
    const owningTabId = warning.target.tabId;
    const additionId = `warning:${warning.id}`;
    const isNewSheet = plan.fresh && plan.createdTabs.includes(owningTabId);
    if (!plan.record.applied?.warnings[warning.id] && !plan.fresh) {
      markAdditionStarted_(
        plan,
        PropertiesService.getDocumentProperties(),
        owningTabId,
        additionId,
      );
    }
    const range = resolveTargetRange_(definition, warning.target, plan.sheets, layout, columnCache);
    const description = `Common Cents: ${warning.id} — ${warning.description}`;
    const sheet = range.getSheet();
    let protections = protectionsBySheetId.get(sheet.getSheetId());
    if (!protections) {
      protections = isNewSheet ? [] : sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE);
      protectionsBySheetId.set(sheet.getSheetId(), protections);
    }
    const matching = protections.filter(
      (protection) => protection.getDescription() === description,
    );
    if (matching.length > 1) throw new Error(`Warning protection ${warning.id} is duplicated.`);
    if (matching.length === 1) {
      if (matching[0].getRange().getA1Notation() !== range.getA1Notation()) {
        throw new Error(`Warning protection ${warning.id} conflicts with its configured range.`);
      }
      matching[0].setWarningOnly(true);
      continue;
    }
    const overlaps = protections.some((protection) => rangesOverlap_(protection.getRange(), range));
    if (overlaps)
      throw new Error(`Warning protection ${warning.id} overlaps an unrelated protection.`);
    const protection = range.protect();
    protection.setDescription(description).setWarningOnly(true);
    protections.push(protection);
  }
  void spreadsheet;
}

function allWarningDefinitions_(
  definition: CommonCentsWorkbookDefinition,
): CommonCentsWarningDefinition[] {
  const headers = definition.tabs
    .filter((tab) => tab.id !== COMMON_CENTS_TAB_LAYOUT_ID)
    .flatMap((tab) =>
      tab.columns.map((column) => ({
        id: `header-${tab.id}-${column.id}`,
        target: { tabId: tab.id, columnId: column.id, rows: "header" as const },
        description: `Managed header for ${tab.name}.${column.id}`,
      })),
    );
  return [...headers, ...(definition.warnings ?? [])];
}

function rangesOverlap_(
  left: GoogleAppsScript.Spreadsheet.Range,
  right: GoogleAppsScript.Spreadsheet.Range,
): boolean {
  if (left.getSheet().getSheetId() !== right.getSheet().getSheetId()) return false;
  const leftRowEnd = left.getRow() + left.getNumRows() - 1;
  const leftColumnEnd = left.getColumn() + left.getNumColumns() - 1;
  const rightRowEnd = right.getRow() + right.getNumRows() - 1;
  const rightColumnEnd = right.getColumn() + right.getNumColumns() - 1;
  return (
    left.getRow() <= rightRowEnd &&
    right.getRow() <= leftRowEnd &&
    left.getColumn() <= rightColumnEnd &&
    right.getColumn() <= leftColumnEnd
  );
}

function verifyWorkbook_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID]!;
  const mappingRows = getMappingRows_(layout);
  for (const tab of definition.tabs) {
    const sheet = plan.sheets[tab.id]!;
    if (tab.id === COMMON_CENTS_TAB_LAYOUT_ID) continue;
    const headers = getHeaderValues_(sheet);
    for (const column of tab.columns) {
      const mappings = mappingRows.filter(
        (row) => row.tabId === tab.id && row.columnId === column.id,
      );
      if (mappings.length !== 1)
        throw new Error(`The ${tab.name} column ${column.id} has no unique Tab Layout mapping.`);
      if (headers.filter((header) => header === mappings[0].header).length !== 1) {
        throw new Error(`The ${tab.name} header ${mappings[0].header} is missing or ambiguous.`);
      }
    }
  }
  for (const formula of definition.formulas ?? []) {
    if (formula.target.tabId !== COMMON_CENTS_TAB_LAYOUT_ID || !formula.target.a1) continue;
    const actual = getMappedFormulaValues_(layout, formula, mappingRows);
    for (const mapping of mappingRows) {
      if (actual.get(mapping.row) !== mappingFormula_(formula, mapping.row)) {
        throw new Error(`The Tab Layout formula for row ${mapping.row} was not installed.`);
      }
    }
  }
  if (spreadsheet.getId() !== plan.record.spreadsheetId)
    throw new Error("The active spreadsheet changed during initialization.");
}

function mappingFormula_(formula: CommonCentsFormulaDefinition, row: number): string {
  return formula.formula.replace(/([A-Z]+)2\b/g, (_match, letters: string) => `${letters}${row}`);
}

function verifyAppliedRules_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  verifyAll = false,
): void {
  const layout = plan.sheets[COMMON_CENTS_TAB_LAYOUT_ID];
  if (!layout) return;
  const mappingRows = getMappingRows_(layout);
  const columnCache = createColumnResolutionCache_(definition, plan.sheets, layout);
  for (const formula of definition.formulas ?? []) {
    if (!verifyAll && !plan.record.applied?.formulas[formula.id]) continue;
    if (formula.target.tabId === COMMON_CENTS_TAB_LAYOUT_ID && formula.target.a1) {
      const match = formula.target.a1.match(/^([A-Z]+)2$/);
      if (!match) throw new Error(`Applied formula ${formula.id} has an invalid target.`);
      const actual = getMappedFormulaValues_(layout, formula, mappingRows);
      for (const mapping of mappingRows) {
        if (actual.get(mapping.row) !== mappingFormula_(formula, mapping.row)) {
          throw new Error(`Applied formula ${formula.id} was changed or removed.`);
        }
      }
    } else {
      const target = resolveTargetRange_(
        definition,
        formula.target,
        plan.sheets,
        layout,
        columnCache,
      );
      if (target.getFormulas().some((row) => row.some((value) => value !== formula.formula))) {
        throw new Error(`Applied formula ${formula.id} was changed or removed.`);
      }
    }
  }
  for (const validation of definition.validations ?? []) {
    if ((!verifyAll && !plan.record.applied?.validations[validation.id]) || !validation.target)
      continue;
    const target = resolveTargetRange_(
      definition,
      validation.target,
      plan.sheets,
      layout,
      columnCache,
    );
    const expected = buildValidation_(
      validation,
      definition,
      plan.sheets,
      layout,
      spreadsheet,
    ).build();
    // Custom-formula references are anchored to the configured range, not checked per row.
    const actual = target.getDataValidation();
    if (!actual || !sameValidation_(actual, expected)) {
      throw new Error(
        `Applied validation ${validation.id} is missing or differs from the configured rule at ${target.getA1Notation()}.`,
      );
    }
  }
  const settingsWithValidation = definition.settings.filter((setting) => setting.validation);
  const settingRows = new Map<string, number>();
  if (settingsWithValidation.length > 0) {
    const settingsTab = definition.tabs.find((tab) => tab.id === "settings")!;
    const settingsSheet = plan.sheets[settingsTab.id]!;
    const settingColumn = resolveColumnNumber_(
      settingsTab,
      settingsSheet,
      layout,
      "setting",
      columnCache,
    );
    const names = settingsSheet
      .getRange(2, settingColumn, Math.max(1, settingsSheet.getLastRow() - 1), 1)
      .getValues()
      .flat();
    for (const [index, name] of names.entries()) {
      if (typeof name === "string") settingRows.set(name, index + 2);
    }
  }
  for (const setting of settingsWithValidation) {
    if (!setting.validation || (!verifyAll && !plan.record.applied?.settings[setting.name]))
      continue;
    const settingsTab = definition.tabs.find((tab) => tab.id === "settings")!;
    const settingsSheet = plan.sheets[settingsTab.id]!;
    const row = settingRows.get(setting.name);
    if (row === undefined) throw new Error(`The setting ${setting.name} is missing or ambiguous.`);
    const valueColumn = resolveColumnNumber_(
      settingsTab,
      settingsSheet,
      layout,
      "value",
      columnCache,
    );
    const range = settingsSheet.getRange(row, valueColumn);
    const expected = buildValidation_(
      setting.validation,
      definition,
      plan.sheets,
      layout,
      spreadsheet,
      row,
    ).build();
    const actual = range.getDataValidation();
    if (!actual || !sameValidation_(actual, expected)) {
      throw new Error(`Applied validation for setting ${setting.name} was changed or removed.`);
    }
  }
  const warnings = allWarningDefinitions_(definition);
  const protectionsBySheetId = new Map<number, GoogleAppsScript.Spreadsheet.Protection[]>();
  for (const warning of warnings) {
    if (!verifyAll && !plan.record.applied?.warnings[warning.id]) continue;
    const range = resolveTargetRange_(definition, warning.target, plan.sheets, layout, columnCache);
    const description = `Common Cents: ${warning.id} — ${warning.description}`;
    const sheet = range.getSheet();
    let protections = protectionsBySheetId.get(sheet.getSheetId());
    if (!protections) {
      protections = sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE);
      protectionsBySheetId.set(sheet.getSheetId(), protections);
    }
    const matches = protections.filter(
      (protection) =>
        protection.getDescription() === description &&
        protection.getRange().getA1Notation() === range.getA1Notation(),
    );
    if (matches.length !== 1 || !matches[0].isWarningOnly()) {
      throw new Error(`Warning protection ${warning.id} was not installed as configured.`);
    }
  }
}

function verifyAfterBootstrap_(
  definition: CommonCentsWorkbookDefinition,
  plan: CommonCentsPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  if (plan.fresh) return;
  verifyWorkbook_(definition, plan, spreadsheet);
  verifyAppliedRules_(definition, plan, spreadsheet, true);
}

const bootstrapEngineGlobals = globalThis as Record<string, unknown>;
bootstrapEngineGlobals.runSpreadsheetBootstrap_ = runSpreadsheetBootstrap_;
bootstrapEngineGlobals.validateWorkbookDefinition_ = validateWorkbookDefinition_;
bootstrapEngineGlobals.writeMappedFormulas_ = writeMappedFormulas_;
bootstrapEngineGlobals.writeRowsInBatch_ = writeRowsInBatch_;
bootstrapEngineGlobals.installSettings_ = installSettings_;
bootstrapEngineGlobals.installCategorySeeds_ = installCategorySeeds_;
bootstrapEngineGlobals.installMappings_ = installMappings_;
bootstrapEngineGlobals.verifyAfterBootstrap_ = verifyAfterBootstrap_;
