// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrap.ts in the Apps Script global runtime.
function runSpreadsheetBootstrap_(
  definitionJson?: string,
  reportProgress?: (message: string) => void,
): BootstrapResult {
  reportProgress?.("Loading the workbook definition…");
  const definition = JSON.parse(definitionJson!) as WorkbookDefinition;
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const properties = PropertiesService.getDocumentProperties();
  let activeTab = "workbook";
  let activeOperation = "preflight";

  try {
    reportProgress?.("Checking the current workbook…");
    const plan = preflightWorkbook_(definition, spreadsheet, properties);
    if (plan.changed === false && !plan.fresh) {
      return {
        status: "already-initialized",
        message: "Spreadsheet initialization is already complete.",
      };
    }

    const orderedTabs = [...definition.tabs].sort((left, right) =>
      left.id === TAB_LAYOUT_ID ? -1 : right.id === TAB_LAYOUT_ID ? 1 : 0,
    );
    for (const tab of orderedTabs) {
      activeTab = tab.name;
      activeOperation = "sheet creation and headers";
      reportProgress?.(`Preparing the ${tab.name} sheet…`);
      const sheet = ensureTab_(tab, plan, spreadsheet, definition.presentation.tabColors);
      ensureTabColumns_(tab, sheet, plan);
    }
    for (const report of definition.reports ?? []) {
      activeTab = report.name;
      activeOperation = "report and calculation sheets";
      ensureReportSheets_(report, plan, spreadsheet, definition.presentation.tabColors);
    }

    activeTab = "Settings";
    activeOperation = "setting definitions";
    reportProgress?.("Setting up workbook settings…");
    installSettings_(definition, plan);

    activeTab = "Tab Layout";
    activeOperation = "Tab Layout mappings";
    reportProgress?.("Updating Tab Layout mappings…");
    installMappings_(definition, plan);

    activeOperation = "column visibility";
    reportProgress?.("Applying default column visibility…");
    installColumnVisibility_(definition, plan);

    activeTab = "Account Types";
    activeOperation = "starter account type rows";
    reportProgress?.("Adding starter account types…");
    installAccountTypeSeeds_(definition, plan);

    activeTab = "Categories";
    activeOperation = "starter category rows";
    reportProgress?.("Adding starter categories…");
    installCategorySeeds_(definition, plan);

    activeTab = "workbook";
    activeOperation = "formula installation";
    reportProgress?.("Installing workbook formulas…");
    installFormulas_(definition, plan);
    installBalancesReport_(definition, plan);
    installCashFlowForecastReport_(definition, plan);
    installTransactionTrackerReport_(definition, plan);
    installBalanceHistoryTrackerReport_(definition, plan);
    installNetWorthTrackerReport_(definition, plan);
    installAccountRegisterReport_(definition, plan);
    installCategoryTrackerReport_(definition, plan);

    activeOperation = "validation installation";
    reportProgress?.("Applying validation rules…");
    installValidations_(definition, plan);

    activeOperation = "presentation";
    reportProgress?.("Applying sheet formatting…");
    installPresentation_(definition, plan);

    activeOperation = "warning-only protections";
    reportProgress?.("Applying warning-only protections…");
    installWarnings_(definition, plan);

    activeOperation = "initial tab order";
    reportProgress?.("Setting the initial tab order…");
    applyInitialTabOrder_(definition, plan, spreadsheet);

    activeTab = "workbook";
    activeOperation = "tab visibility";
    reportProgress?.("Applying sheet visibility…");
    installTabVisibility_(definition, plan);

    activeOperation = "completion record";
    reportProgress?.("Recording setup completion…");
    plan.record.tabs = Object.fromEntries(
      Object.entries(plan.sheets).map(([id, sheet]) => [id, { sheetId: sheet!.getSheetId() }]),
    );
    plan.record.revision = definition.revision;
    saveColumnSchemaHashes_(definition, plan);
    saveBootstrapRecord_(properties, plan.record);

    return {
      status: plan.fresh ? "created" : "updated",
      message: plan.fresh
        ? "Spreadsheet initialization completed."
        : "Spreadsheet update completed.",
      tabs: [
        ...definition.tabs.map((tab) => tab.name),
        ...(definition.reports ?? []).map((report) => report.name),
      ],
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "operation failed";
    const blocked = activeOperation === "preflight";
    return {
      status: blocked ? "blocked" : "failed",
      message:
        `Spreadsheet initialization ${blocked ? "is blocked" : "failed"}. ` +
        `Tab: ${activeTab}. Operation: ${activeOperation}. ${detail}` +
        (blocked
          ? ""
          : " Writes completed before failure remain; remove affected additions before rerunning."),
      tabs: [activeTab],
    };
  }
}
