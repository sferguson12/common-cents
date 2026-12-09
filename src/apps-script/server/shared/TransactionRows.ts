// oxlint-disable-next-line no-unused-vars -- Called from manual transaction entry and CSV import.
function insertTransactionRows_(
  tab: ResolvedTabLayoutTab,
  insertionRow: number,
  rowCount: number,
): number {
  const lastUsedRow = Math.max(1, tab.sheet.getLastRow());
  if (insertionRow > lastUsedRow) tab.sheet.insertRowsAfter(lastUsedRow, rowCount);
  else tab.sheet.insertRowsBefore(insertionRow, rowCount);
  if (insertionRow === 2) {
    const lastManagedColumn = Math.max(...Object.values(tab.columns));
    const template = tab.sheet.getRange(insertionRow + rowCount, 1, 1, lastManagedColumn);
    template.copyFormatToRange(
      tab.sheet,
      1,
      lastManagedColumn,
      insertionRow,
      insertionRow + rowCount - 1,
    );
    const validations = template.getDataValidations()[0];
    tab.sheet
      .getRange(insertionRow, 1, rowCount, lastManagedColumn)
      .setDataValidations(Array.from({ length: rowCount }, () => [...validations]));
  }
  return insertionRow;
}
