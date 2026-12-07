// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installWarnings_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  for (const warning of allWarningDefinitions_(definition)) {
    if (!isNewTarget_(warning.target, plan)) continue;
    resolveTargetRange_(definition, warning.target, plan.sheets, layout)
      .protect()
      .setDescription(`Bootstrap: ${warning.id} — ${warning.description}`)
      .setWarningOnly(true);
  }
}
function allWarningDefinitions_(definition: WorkbookDefinition): WorkbookWarningDefinition[] {
  const headers = definition.tabs
    .filter((tab) => tab.id !== TAB_LAYOUT_ID)
    .flatMap((tab) =>
      tab.columns.map((column) => ({
        id: `header-${tab.id}-${column.id}`,
        target: { tabId: tab.id, columnId: column.id, rows: "header" as const },
        description: `Managed header for ${tab.name}.${column.id}`,
      })),
    );
  return [...headers, ...(definition.warnings ?? [])];
}
