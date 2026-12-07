function getMappingRows_(layout: GoogleAppsScript.Spreadsheet.Sheet): MappingRow[] {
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
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installMappings_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  const mappings = getMappingRows_(layout);
  const rows: Array<Array<string>> = [];
  for (const tab of definition.tabs) {
    if (tab.id === TAB_LAYOUT_ID) continue;
    const sheet = plan.sheets[tab.id]!;
    for (const column of tab.columns) {
      if (mappings.some((row) => row.tabId === tab.id && row.columnId === column.id)) continue;
      rows.push([tab.id, sheet.getName(), column.id, column.header].map(literalValue_));
    }
  }
  writeRowsInBatch_(layout, layout.getLastRow() + 1, 1, rows);
}
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
function resolveColumnNumber_(
  tab: WorkbookTabDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  columnId: string,
): number {
  const mapping = getMappingRows_(layout).find(
    (row) => row.tabId === tab.id && row.columnId === columnId,
  );
  const header = mapping?.header ?? tab.columns.find((column) => column.id === columnId)!.header;
  return getHeaderValues_(sheet).indexOf(header) + 1;
}
