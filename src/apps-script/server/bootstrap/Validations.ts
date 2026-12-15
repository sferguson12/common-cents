// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installValidations_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  for (const validation of definition.validations ?? []) {
    const target = validation.target!;
    if (!isNewTarget_(target, plan)) continue;
    resolveTargetRange_(definition, target, plan.sheets, layout).setDataValidation(
      buildValidation_(validation, definition, plan.sheets, layout).build(),
    );
  }

  const settingsTab = definition.tabs.find((tab) => tab.id === "settings")!;
  if (!plan.createdTabs.includes(settingsTab.id)) return;
  const valueColumn = resolveColumnNumber_(
    settingsTab,
    plan.sheets[settingsTab.id]!,
    layout,
    "value",
  );
  definition.settings.forEach((setting, index) => {
    if (!setting.validation) return;
    const builder = buildValidation_(
      setting.validation,
      definition,
      plan.sheets,
      layout,
      index + 2,
    );
    plan.sheets[settingsTab.id]!.getRange(index + 2, valueColumn).setDataValidation(
      builder.build(),
    );
  });
}
function buildValidation_(
  rule: WorkbookValidationDefinition,
  definition: WorkbookDefinition,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
  settingRow?: number,
): GoogleAppsScript.Spreadsheet.DataValidationBuilder {
  const builder = SpreadsheetApp.newDataValidation();
  if (rule.criteria === "checkbox") {
    builder.requireCheckbox();
  } else if (rule.criteria === "list") {
    builder.requireValueInList((rule.values ?? []) as string[], true);
  } else if (rule.criteria === "range") {
    const [tabId, columnId] = rule.arguments as [string, string];
    builder.requireValueInRange(
      resolveTargetRange_(
        definition,
        { tabId, columnId, rows: "allocatedDataRows" },
        sheets,
        layout,
      ),
      true,
    );
  } else if (rule.criteria === "openRange") {
    const [tabId, columnId] = rule.arguments as [string, string];
    const tab = definition.tabs.find((candidate) => candidate.id === tabId)!;
    const sheet = sheets[tabId]!;
    const column = resolveColumnNumber_(tab, sheet, layout, columnId as string);
    const letter = columnNumberToLetters_(column);
    builder.requireValueInRange(sheet.getRange(`${letter}2:${letter}`), true);
  } else {
    const formula = String(rule.arguments?.[0] ?? "");
    builder.requireFormulaSatisfied(
      settingRow
        ? formula.replace(/\b([A-Z]+)2\b/g, (_match, column: string) => `${column}${settingRow}`)
        : formula,
    );
  }
  builder.setAllowInvalid(rule.allowInvalid);
  if (rule.helpText) builder.setHelpText(rule.helpText);
  return builder;
}
