type TabLayoutRequest = { id: string; columns: string[] };
type ResolvedTabLayoutTab = {
  sheet: GoogleAppsScript.Spreadsheet.Sheet;
  columns: Record<string, number>;
};

// oxlint-disable-next-line no-unused-vars -- Used by Apps Script operations that read configured tabs.
function readTabColumns_(tab: ResolvedTabLayoutTab, columnIds: string[]) {
  const rowCount = Math.max(0, tab.sheet.getLastRow() - 1);
  const columns = columnIds.map((id) => ({
    id,
    values:
      rowCount === 0
        ? []
        : tab.sheet
            .getRange(2, tab.columns[id], rowCount, 1)
            .getValues()
            .map(([value]) => value),
  }));
  return Array.from({ length: rowCount }, (_, index) =>
    Object.fromEntries(columns.map(({ id, values }) => [id, values[index]])),
  );
}

// oxlint-disable-next-line no-unused-vars -- Used by bootstrap validation and account creation.
function columnNumberToLetters_(columnNumber: number): string {
  let remaining = columnNumber;
  let letters = "";
  while (remaining > 0) {
    const digit = (remaining - 1) % 26;
    letters = String.fromCharCode(65 + digit) + letters;
    remaining = Math.floor((remaining - 1) / 26);
  }
  return letters;
}

// oxlint-disable-next-line no-unused-vars -- Called by Apps Script operations.
function resolveTabLayout_(
  spreadsheet: GoogleAppsScript.Spreadsheet.Spreadsheet,
  requests: TabLayoutRequest[],
): Record<string, ResolvedTabLayoutTab> {
  const layout = spreadsheet.getSheetByName("Tab Layout");
  if (!layout) throw new Error("Tab Layout is missing. Initialize the spreadsheet first.");
  const lastLayoutRow = layout.getLastRow();
  const mappings = lastLayoutRow < 2 ? [] : layout.getRange(2, 1, lastLayoutRow - 1, 5).getValues();
  const result: Record<string, ResolvedTabLayoutTab> = {};

  for (const request of requests) {
    const columns: Record<string, number> = {};
    let tabName: string | undefined;
    for (const columnId of request.columns) {
      const mapping = mappings.find((row) => row[0] === request.id && row[2] === columnId);
      const position = Number(mapping?.[4]);
      if (!mapping || !Number.isInteger(position) || position < 1) {
        throw new Error(`A required Tab Layout mapping is missing for ${request.id}.${columnId}.`);
      }
      tabName ??= String(mapping[1] ?? "");
      columns[columnId] = position;
    }
    const sheet = spreadsheet.getSheetByName(tabName ?? "");
    if (!sheet) throw new Error(`The ${request.id} tab named in Tab Layout is unavailable.`);
    result[request.id] = { sheet, columns };
  }
  return result;
}
