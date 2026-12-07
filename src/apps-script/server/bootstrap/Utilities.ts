// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
function signature_(value: unknown): string {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(value));
  return Utilities.base64Encode(digest);
}
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function saveBootstrapRecord_(
  properties: GoogleAppsScript.Properties.Properties,
  record: BootstrapRecord,
): void {
  properties.setProperty(BOOTSTRAP_RECORD_PROPERTY, JSON.stringify(record));
}
// oxlint-disable-next-line no-unused-vars -- Shared across Apps Script global script files.
function writeRowsInBatch_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  firstRow: number,
  firstColumn: number,
  rows: Array<Array<string | number | boolean | null>>,
): void {
  if (rows.length === 0) return;
  sheet.getRange(firstRow, firstColumn, rows.length, rows[0].length).setValues(rows);
}
