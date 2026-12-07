// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installSettings_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const tab = definition.tabs.find((candidate) => candidate.id === "settings")!;
  if (!plan.createdTabs.includes(tab.id)) return;
  const sheet = plan.sheets[tab.id]!;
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
  writeRowsInBatch_(sheet, 2, 1, rows);
  for (const [index, setting] of definition.settings.entries()) {
    if (setting.numberFormat)
      sheet.getRange(index + 2, valueIndex + 1).setNumberFormat(setting.numberFormat);
  }
}
// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installCategorySeeds_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const tab = definition.tabs.find((candidate) => candidate.id === "categories")!;
  if (!plan.createdTabs.includes(tab.id)) return;
  const seeds = tab.seedRows ?? [];
  if (seeds.length === 0) return;
  const sheet = plan.sheets[tab.id]!;
  const rows = seeds.map((seed) =>
    tab.columns.map((column) => {
      const value = seed.values[column.id];
      if (typeof value === "string") return literalValue_(value);
      return value ?? null;
    }),
  );
  writeRowsInBatch_(sheet, 2, 1, rows);
}
