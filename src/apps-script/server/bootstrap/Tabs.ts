// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function applyInitialTabOrder_(
  definition: WorkbookDefinition,
  plan: WorkbookPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  if (!plan.fresh) return;
  const orderedSheets = definition.tabOrder.map((tabId) => plan.sheets[tabId]);
  if (orderedSheets.some((sheet) => !sheet)) return;
  for (const [index, sheet] of orderedSheets.entries()) {
    sheet!.activate();
    spreadsheet.moveActiveSheet(index + 1);
  }
  spreadsheet.setActiveSheet(orderedSheets[0]!);
}
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function ensureTab_(
  tab: WorkbookTabDefinition,
  plan: WorkbookPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): GoogleAppsScript.Spreadsheet.Sheet {
  let sheet = plan.sheets[tab.id];
  if (!sheet) {
    sheet = spreadsheet.getSheetByName(tab.name);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(tab.name);
      const extraColumns = sheet.getMaxColumns() - tab.columns.length;
      if (extraColumns > 0) sheet.deleteColumns(tab.columns.length + 1, extraColumns);
      plan.createdTabs.push(tab.id);
    }
    plan.sheets[tab.id] = sheet;
  }

  if (plan.createdTabs.includes(tab.id)) {
    ensureInitialGrid_(sheet, tab.initialDataRows + 1, tab.columns.length);
  } else {
    ensureGrid_(sheet, sheet.getMaxRows(), tab.columns.length);
  }
  if (plan.createdTabs.includes(tab.id) || (tab.id === TAB_LAYOUT_ID && plan.fresh)) {
    const headers = tab.columns.map((column) => literalValue_(column.header));
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else if (tab.id === TAB_LAYOUT_ID) {
    const values = getHeaderValues_(sheet);
    for (let index = 0; index < tab.columns.length; index += 1) {
      const header = tab.columns[index].header;
      if (values[index] === header) continue;
      sheet.getRange(1, index + 1).setValue(literalValue_(header));
      if (tab.id === TAB_LAYOUT_ID && index + 1 === COLUMN_HASH_COLUMN) {
        sheet.hideColumns(COLUMN_HASH_COLUMN);
      }
    }
  }
  return sheet;
}

// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine for report dependencies.
function ensureReportSheets_(
  report: WorkbookReportDefinition,
  plan: WorkbookPlan,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
): void {
  for (const internal of [
    { id: report.id, name: report.name, rows: report.rows, columns: report.columns, hidden: false },
    ...report.internalSheets.map((sheet) => ({ ...sheet, hidden: true })),
  ]) {
    let sheet = plan.sheets[internal.id];
    if (!sheet) {
      sheet = spreadsheet.getSheetByName(internal.name);
      if (!sheet) {
        sheet = spreadsheet.insertSheet(internal.name);
        plan.createdTabs.push(internal.id);
        ensureInitialGrid_(sheet, internal.rows, internal.columns);
      }
      plan.sheets[internal.id] = sheet;
    }
    ensureGrid_(sheet, sheet.getMaxRows(), internal.columns);
    const extraColumns = sheet.getMaxColumns() - internal.columns;
    if (extraColumns > 0) sheet.deleteColumns(internal.columns + 1, extraColumns);
    if (internal.hidden) sheet.hideSheet();
  }
}
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function ensureTabColumns_(
  tab: WorkbookTabDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  plan: WorkbookPlan,
): void {
  if (tab.id === TAB_LAYOUT_ID || plan.createdTabs.includes(tab.id)) return;
  const layout = plan.sheets[TAB_LAYOUT_ID];
  if (!layout) throw new Error("The Tab Layout scaffold must exist before other managed tabs.");
  const mappings = getMappingRows_(layout);
  const byColumnId = new Map(
    mappings.filter((row) => row.tabId === tab.id).map((row) => [row.columnId, row]),
  );
  for (const column of tab.columns) {
    const existingMapping = byColumnId.get(column.id);
    if (existingMapping) {
      updateColumnSchemaIfOwned_(tab, column, sheet, layout, existingMapping, plan);
      continue;
    }
    const columnNumber = Math.max(sheet.getLastColumn(), 0) + 1;
    ensureGrid_(sheet, sheet.getMaxRows(), columnNumber);
    sheet.getRange(1, columnNumber).setValue(literalValue_(column.header));
    if (!plan.createdTabs.includes(tab.id)) {
      plan.addedColumns[tab.id] ??= [];
      plan.addedColumns[tab.id].push({ id: column.id, number: columnNumber });
      const presentation = tab.presentation;
      sheet
        .getRange(1, columnNumber, sheet.getMaxRows(), 1)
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
          .getRange(2, columnNumber, sheet.getMaxRows() - 1, 1)
          .setNumberFormat(column.numberFormat);
      if (column.horizontalAlignment)
        sheet
          .getRange(2, columnNumber, sheet.getMaxRows() - 1, 1)
          .setHorizontalAlignment(column.horizontalAlignment);
    }
  }
}
function updateColumnSchemaIfOwned_(
  tab: WorkbookTabDefinition,
  column: WorkbookColumnDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  mapping: MappingRow,
  plan: WorkbookPlan,
): void {
  if (plan.createdTabs.includes(tab.id) || !plan.revisionChanged) return;
  const columnNumber = getHeaderValues_(sheet).indexOf(mapping.header) + 1;
  const currentHash = columnSchemaHash_(tab, column, sheet, columnNumber);
  const hashCell = layout.getRange(mapping.row, COLUMN_HASH_COLUMN);
  const savedHash = hashCell.getValue();
  const key = `${tab.id}:${column.id}`;
  if (!savedHash) {
    plan.columnHashes[key] = currentHash;
    return;
  }
  if (currentHash !== savedHash) return;

  const desiredHash = desiredColumnSchemaHash_(tab, column, sheet);
  if (currentHash === desiredHash) return;
  sheet.getRange(1, columnNumber).setValue(literalValue_(column.header));
  layout.getRange(mapping.row, 4).setValue(literalValue_(column.header));
  const dataRows = sheet.getMaxRows() - 1;
  const data = sheet.getRange(2, columnNumber, dataRows, 1);
  if (column.numberFormat) data.setNumberFormat(column.numberFormat);
  data.setHorizontalAlignment(column.horizontalAlignment);
  sheet.setColumnWidth(columnNumber, column.widthPixels);
  if ((tab.hiddenColumns ?? []).includes(column.id)) sheet.hideColumns(columnNumber);
  else sheet.showColumns(columnNumber);
  hashCell.setValue(desiredHash);
  plan.columnHashes[key] = desiredHash;
}
function columnSchemaHash_(
  tab: WorkbookTabDefinition,
  column: WorkbookColumnDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  columnNumber: number,
): string {
  const dataRows = sheet.getMaxRows() - 1;
  const data = sheet.getRange(2, columnNumber, dataRows, 1);
  return signature_([
    sheet.getRange(1, columnNumber).getValue(),
    sheet.getColumnWidth(columnNumber),
    column.numberFormat ? data.getNumberFormats().map((row) => row[0]) : null,
    data.getHorizontalAlignments().map((row) => row[0]),
    sheet.isColumnHiddenByUser(columnNumber),
  ]);
}
function desiredColumnSchemaHash_(
  tab: WorkbookTabDefinition,
  column: WorkbookColumnDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
): string {
  return signature_([
    column.header,
    column.widthPixels,
    column.numberFormat ? Array(sheet.getMaxRows() - 1).fill(column.numberFormat) : null,
    Array(sheet.getMaxRows() - 1).fill(column.horizontalAlignment),
    (tab.hiddenColumns ?? []).includes(column.id),
  ]);
}
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function saveColumnSchemaHashes_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  const mappings = getMappingRows_(layout);
  for (const tab of definition.tabs) {
    if (tab.id === TAB_LAYOUT_ID) continue;
    for (const mapping of mappings.filter((row) => row.tabId === tab.id)) {
      const column = tab.columns.find((item) => item.id === mapping.columnId)!;
      const key = `${tab.id}:${column.id}`;
      const hash =
        plan.columnHashes[key] ??
        (plan.createdTabs.includes(tab.id) ||
        (plan.addedColumns[tab.id] ?? []).some((added) => added.id === column.id)
          ? desiredColumnSchemaHash_(tab, column, plan.sheets[tab.id]!)
          : null);
      if (hash) layout.getRange(mapping.row, COLUMN_HASH_COLUMN).setValue(hash);
    }
  }
}
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installColumnVisibility_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  for (const tab of definition.tabs) {
    const sheet = plan.sheets[tab.id];
    if (!sheet) continue;
    for (const columnId of tab.hiddenColumns ?? []) {
      const columnNumber = resolveColumnNumber_(tab, sheet, layout, columnId);
      if (
        plan.createdTabs.includes(tab.id) ||
        (plan.addedColumns[tab.id] ?? []).some((added) => added.id === columnId)
      )
        sheet.hideColumns(columnNumber);
    }
  }
}
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installTabVisibility_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  for (const tab of definition.tabs) {
    if (!tab.hidden) continue;
    plan.sheets[tab.id]?.hideSheet();
  }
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
function ensureInitialGrid_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  rows: number,
  columns: number,
): void {
  if (sheet.getMaxRows() < rows) {
    sheet.insertRowsAfter(sheet.getMaxRows(), rows - sheet.getMaxRows());
  } else if (sheet.getMaxRows() > rows) {
    sheet.deleteRows(rows + 1, sheet.getMaxRows() - rows);
  }
  ensureGrid_(sheet, rows, columns);
}
function getHeaderValues_(sheet: GoogleAppsScript.Spreadsheet.Sheet): unknown[] {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, lastColumn).getValues()[0];
}
