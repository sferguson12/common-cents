// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installPresentation_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  for (const tab of definition.tabs) {
    const sheet = plan.sheets[tab.id]!;
    const presentation = { ...definition.presentation, ...tab.presentation };
    if (plan.createdTabs.includes(tab.id)) {
      const header = sheet.getRange(1, 1, 1, tab.columns.length);
      const grid = sheet.getRange(1, 1, sheet.getMaxRows(), tab.columns.length);
      header.setHorizontalAlignment("left").setVerticalAlignment("middle");
      grid
        .setFontFamily(presentation.fontFamily)
        .setFontSize(presentation.fontSize)
        .setFontColor(presentation.textColor);
      sheet.setFrozenRows(presentation.frozenHeaderRows);
      sheet.setFrozenColumns(presentation.frozenColumns);
      header
        .setFontSize(11)
        .setFontWeight("bold")
        .setBackground(presentation.headerBackground)
        .setFontColor(presentation.headerTextColor)
        .setWrap(true);
      if (presentation.bandedRows) {
        grid
          .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
          .setHeaderRowColor(presentation.headerBackground)
          .setFirstRowColor(presentation.rowColors[0])
          .setSecondRowColor(presentation.rowColors[1]);
      }
      tab.columns.forEach((column, index) => {
        const number = index + 1;
        if (column.numberFormat)
          sheet.getRange(2, number, sheet.getMaxRows() - 1, 1).setNumberFormat(column.numberFormat);
        sheet
          .getRange(2, number, sheet.getMaxRows() - 1, 1)
          .setHorizontalAlignment(column.horizontalAlignment);
        sheet.setColumnWidth(number, column.widthPixels);
      });
      continue;
    }

    const added = plan.addedColumns[tab.id] ?? [];
    if (added.length === 0) continue;
    added.forEach(({ id, number }) => {
      sheet.setColumnWidth(number, tab.columns.find((column) => column.id === id)!.widthPixels);
    });
    if (!presentation.bandedRows) continue;
    const range = sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getLastColumn());
    const banding = sheet.getBandings()[0];
    const updated = banding
      ? banding.setRange(range)
      : range.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
    updated
      .setHeaderRowColor(presentation.headerBackground)
      .setFirstRowColor(presentation.rowColors[0])
      .setSecondRowColor(presentation.rowColors[1]);
  }
}
