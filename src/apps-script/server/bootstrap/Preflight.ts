// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function preflightWorkbook_(
  definition: WorkbookDefinition,
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  properties: GoogleAppsScript.Properties.Properties,
): WorkbookPlan {
  const saved = properties.getProperty(BOOTSTRAP_RECORD_PROPERTY);
  const record: BootstrapRecord = saved
    ? (JSON.parse(saved) as BootstrapRecord)
    : { spreadsheetId: spreadsheet.getId(), revision: null, tabs: {} };
  if (record.spreadsheetId !== spreadsheet.getId()) {
    throw new Error("The bootstrap record belongs to a different spreadsheet.");
  }

  const fresh = Object.keys(record.tabs).length === 0;
  const revisionChanged = record.revision !== definition.revision;
  if (!fresh && !revisionChanged) {
    return {
      record,
      sheets: {},
      fresh,
      revisionChanged,
      changed: false,
      createdTabs: [],
      addedColumns: {},
      columnHashes: {},
    };
  }

  const sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null> = {};
  const managedSheets = [
    ...definition.tabs.map((tab) => ({ id: tab.id, name: tab.name })),
    ...(definition.reports ?? []).flatMap((report) => [
      { id: report.id, name: report.name },
      ...report.internalSheets,
    ]),
  ];
  for (const tab of managedSheets) {
    const sheetId = record.tabs[tab.id]?.sheetId;
    const sheet = sheetId === undefined ? null : spreadsheet.getSheetById(sheetId);
    if (sheetId !== undefined && !sheet)
      throw new Error(`The recorded ${tab.name} sheet is missing.`);
    sheets[tab.id] = sheet;
  }

  return {
    record,
    sheets,
    fresh,
    revisionChanged,
    changed: true,
    createdTabs: [],
    addedColumns: {},
    columnHashes: {},
  };
}
