// oxlint-disable-next-line no-unused-vars -- Called by SpreadsheetBootstrapEngine in the Apps Script global runtime.
function installPresentation_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  for (const tab of definition.tabs) {
    const sheet = plan.sheets[tab.id]!;
    const presentation = { ...definition.presentation, ...tab.presentation };
    if (tab.id === "transactions") {
      installTransactionConditionalFormatting_(
        tab,
        sheet,
        plan,
        presentation.transactionColors,
        presentation.transactionConditionalFormattingRows,
      );
    }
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

function installTransactionConditionalFormatting_(
  tab: WorkbookTabDefinition,
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  plan: WorkbookPlan,
  colors: WorkbookPresentation["transactionColors"],
  formattingRows: number,
): void {
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  const columnNumber = (id: string) => resolveColumnNumber_(tab, sheet, layout, id);
  const dateColumn = columnNumberToLetters_(columnNumber("date"));
  const descriptionColumn = columnNumberToLetters_(columnNumber("description"));
  const amountColumn = columnNumberToLetters_(columnNumber("amount"));
  const sourceColumn = columnNumberToLetters_(columnNumber("source"));
  const categoryColumn = columnNumberToLetters_(columnNumber("category"));
  const transactionIdColumn = columnNumberToLetters_(columnNumber("transactionId"));
  const metadataColumn = columnNumberToLetters_(columnNumber("metadata"));
  const lastColumn = Math.max(...tab.columns.map((column) => columnNumber(column.id)));
  const lastColumnLetter = columnNumberToLetters_(lastColumn);
  const lastFormattingRow = formattingRows + 1;
  const descriptionRange = sheet.getRange(
    `${descriptionColumn}2:${descriptionColumn}${lastFormattingRow}`,
  );
  const amountRange = sheet.getRange(`${amountColumn}2:${amountColumn}`);
  const categoryRange = sheet.getRange(`${categoryColumn}2:${categoryColumn}`);
  const transactionRows = sheet.getRange(`A2:${lastColumnLetter}${lastFormattingRow}`);
  const rules = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(
        `=AND($${sourceColumn}2="Manual",REGEXMATCH($${metadataColumn}2,"""flaggedForMatching""\\s*:\\s*true"))`,
      )
      .setItalic(true)
      .setRanges([descriptionRange])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(`=$${dateColumn}2>TODAY()`)
      .setFontColor(colors.futureDatedText)
      .setRanges([transactionRows])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(`=$${amountColumn}2>0`)
      .setFontColor(colors.positiveAmountText)
      .setRanges([amountRange])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(`=$${amountColumn}2<0`)
      .setFontColor(colors.negativeAmountText)
      .setRanges([amountRange])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(`=AND($${transactionIdColumn}2<>"",$${categoryColumn}2="")`)
      .setBackground(colors.missingCategoryBackground)
      .setRanges([categoryRange])
      .build(),
  ];
  sheet.setConditionalFormatRules(rules);
}
