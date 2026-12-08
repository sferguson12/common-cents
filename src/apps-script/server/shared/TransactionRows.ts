// oxlint-disable-next-line no-unused-vars -- Called from manual transaction entry and CSV import.
function insertTransactionRows_(
  tab: ResolvedTabLayoutTab,
  insertionRow: number,
  rowCount: number,
): number {
  const lastUsedRow = Math.max(1, tab.sheet.getLastRow());
  if (insertionRow > lastUsedRow) tab.sheet.insertRowsAfter(lastUsedRow, rowCount);
  else tab.sheet.insertRowsBefore(insertionRow, rowCount);
  return insertionRow;
}
