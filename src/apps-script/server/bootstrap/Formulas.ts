// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installFormulas_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  const mappings = getMappingRows_(layout);
  for (const formula of definition.formulas ?? []) {
    if (formula.target.tabId === TAB_LAYOUT_ID && formula.target.a1) {
      const column = columnLettersToNumber_(formula.target.a1.replace(/\d+$/, ""));
      const newMappings = mappings.filter((mapping) => {
        if (plan.createdTabs.includes(mapping.tabId)) return true;
        return (plan.addedColumns[mapping.tabId] ?? []).some(
          (added) => added.id === mapping.columnId,
        );
      });
      for (const group of mappingRowGroups_(newMappings)) {
        layout
          .getRange(group[0].row, column, group.length, 1)
          .setFormulas(group.map((mapping) => [mappingFormula_(formula, mapping.row)]));
      }
      continue;
    }
    if (!isNewTarget_(formula.target, plan)) continue;
    const target = resolveTargetRange_(definition, formula.target, plan.sheets, layout);
    if (formula.coverage === "allocatedDataRows") {
      const formulas = Array.from({ length: target.getNumRows() }, () => [formula.formula]);
      if (formula.notation === "R1C1") target.setFormulasR1C1(formulas);
      else target.setFormulas(formulas);
    } else if (formula.coverage === "arrayFormula") {
      const cell = target.getCell(1, 1);
      if (formula.notation === "R1C1") cell.setFormulaR1C1(formula.formula);
      else cell.setFormula(formula.formula);
    } else if (formula.notation === "R1C1") target.setFormulaR1C1(formula.formula);
    else target.setFormula(formula.formula);
  }
}
function isNewTarget_(target: WorkbookTarget, plan: WorkbookPlan): boolean {
  if (plan.createdTabs.includes(target.tabId)) return true;
  return (plan.addedColumns[target.tabId] ?? []).some((added) => added.id === target.columnId);
}
function mappingRowGroups_(mappings: MappingRow[]): MappingRow[][] {
  const sorted = [...mappings].sort((left, right) => left.row - right.row);
  const groups: MappingRow[][] = [];
  for (const mapping of sorted) {
    const current = groups[groups.length - 1];
    if (!current || mapping.row !== current[current.length - 1].row + 1) groups.push([mapping]);
    else current.push(mapping);
  }
  return groups;
}
function columnLettersToNumber_(letters: string): number {
  let result = 0;
  for (const letter of letters) result = result * 26 + letter.charCodeAt(0) - 64;
  return result;
}
function resolveTargetRange_(
  definition: WorkbookDefinition,
  target: WorkbookTarget,
  sheets: Record<string, GoogleAppsScript.Spreadsheet.Sheet | null>,
  layout: GoogleAppsScript.Spreadsheet.Sheet,
): GoogleAppsScript.Spreadsheet.Range {
  const tab = definition.tabs.find((item) => item.id === target.tabId)!;
  const sheet = sheets[target.tabId]!;
  if (target.a1) return sheet.getRange(target.a1);
  const column = resolveColumnNumber_(tab, sheet, layout, target.columnId!);
  if (target.rows === "header") return sheet.getRange(1, column);
  if (target.rows === "setting" && target.rowKey) {
    const settings = definition.tabs.find((item) => item.id === "settings")!;
    const settingsSheet = sheets[settings.id]!;
    const nameColumn = resolveColumnNumber_(settings, settingsSheet, layout, "setting");
    const names = settingsSheet
      .getRange(2, nameColumn, settingsSheet.getLastRow() - 1, 1)
      .getValues()
      .flat();
    const row = names.indexOf(target.rowKey);
    return sheet.getRange(row + 2, column);
  }
  if (target.rows === "openDataRows") {
    const letter = columnNumberToLetters_(column);
    return sheet.getRange(`${letter}2:${letter}`);
  }
  return sheet.getRange(2, column, sheet.getMaxRows() - 1, 1);
}
function mappingFormula_(formula: WorkbookFormulaDefinition, row: number): string {
  return formula.formula.replace(/([A-Z]+)2\b/g, (_match, letters: string) => `${letters}${row}`);
}
