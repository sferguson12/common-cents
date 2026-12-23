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
      installSheetPresentation_(sheet, tab.columns, presentation, {
        rows: sheet.getMaxRows(),
        headerRow: 1,
        dataRows: { start: 2 },
        hiddenColumns: tab.hiddenColumns,
      });
      const grid = sheet.getRange(1, 1, sheet.getMaxRows(), tab.columns.length);
      if (presentation.bandedRows) {
        grid
          .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
          .setHeaderRowColor(presentation.headerBackground)
          .setFirstRowColor(presentation.rowColors[0])
          .setSecondRowColor(presentation.rowColors[1]);
      }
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

// oxlint-disable-next-line no-unused-vars -- Shared by table and report initializers.
function installSheetPresentation_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  columns: Array<WorkbookColumnDefinition | WorkbookReportColumnDefinition>,
  presentation: Pick<
    WorkbookPresentation,
    | "fontFamily"
    | "fontSize"
    | "textColor"
    | "accentBackground"
    | "secondaryAccentBackground"
    | "secondaryHeaderBackground"
    | "accentBorderColor"
    | "headerBackground"
    | "headerTextColor"
    | "rowColors"
    | "bandedRows"
    | "frozenHeaderRows"
    | "frozenColumns"
  > & { hiddenGridlines?: boolean },
  grid: {
    rows: number;
    headerRow?: number;
    dataRows?: { start: number; end?: number };
    hiddenColumns?: string[];
  },
): void {
  sheet
    .getRange(1, 1, grid.rows, columns.length)
    .setFontFamily(presentation.fontFamily)
    .setFontSize(presentation.fontSize)
    .setFontColor(presentation.textColor);
  sheet.setFrozenRows(presentation.frozenHeaderRows);
  sheet.setFrozenColumns(presentation.frozenColumns);
  if (presentation.hiddenGridlines !== undefined)
    sheet.setHiddenGridlines(presentation.hiddenGridlines);
  const headerRow = grid.headerRow;
  if (headerRow !== undefined) {
    let headerRunStart: number | undefined;
    const styleHeaderRun = (startColumn: number, endColumn: number) => {
      sheet
        .getRange(headerRow, startColumn, 1, endColumn - startColumn + 1)
        .setHorizontalAlignment("left")
        .setVerticalAlignment("middle")
        .setFontSize(11)
        .setFontWeight("bold")
        .setBackground(presentation.headerBackground)
        .setFontColor(presentation.headerTextColor)
        .setWrap(true);
    };
    columns.forEach((column, index) => {
      const number = index + 1;
      if (column.header === undefined) {
        if (headerRunStart !== undefined) {
          styleHeaderRun(headerRunStart, number - 1);
          headerRunStart = undefined;
        }
        return;
      }
      sheet.getRange(headerRow, number).setValue(literalValue_(column.header));
      headerRunStart ??= number;
    });
    if (headerRunStart !== undefined) styleHeaderRun(headerRunStart, columns.length);
  }
  for (const [index, column] of columns.entries()) {
    const number = index + 1;
    sheet.setColumnWidth(number, column.widthPixels);
    if (grid.hiddenColumns?.includes(column.id)) sheet.hideColumns(number);
    else if (grid.hiddenColumns) sheet.showColumns(number);
    if (!grid.dataRows) continue;
    const end = grid.dataRows.end ?? grid.rows;
    const count = end - grid.dataRows.start + 1;
    if (column.numberFormat)
      sheet.getRange(grid.dataRows.start, number, count, 1).setNumberFormat(column.numberFormat);
    if (column.horizontalAlignment)
      sheet
        .getRange(grid.dataRows.start, number, count, 1)
        .setHorizontalAlignment(column.horizontalAlignment);
  }
  const reportPresentation = presentation as typeof presentation & WorkbookReportPresentation;
  if (reportPresentation.banding) {
    const range = sheet.getRange(reportPresentation.banding.range);
    const banding = range.applyRowBanding(
      SpreadsheetApp.BandingTheme.LIGHT_GREY,
      reportPresentation.banding.header,
      false,
    );
    if (reportPresentation.banding.header) banding.setHeaderRowColor(presentation.headerBackground);
    banding
      .setFirstRowColor(presentation.rowColors[0])
      .setSecondRowColor(presentation.rowColors[1]);
  }
  for (const style of reportPresentation.rangeStyles ?? []) {
    for (const a1 of style.ranges) {
      const range = sheet.getRange(a1);
      if (style.numberFormat) range.setNumberFormat(style.numberFormat);
      if (style.horizontalAlignment) range.setHorizontalAlignment(style.horizontalAlignment);
      if (style.verticalAlignment) range.setVerticalAlignment(style.verticalAlignment);
      if (style.fontSize) range.setFontSize(style.fontSize);
      if (style.fontWeight) range.setFontWeight(style.fontWeight);
      if (style.wrap !== undefined) range.setWrap(style.wrap);
      if (style.background)
        range.setBackground(resolvePresentationColor_(style.background, presentation));
      if (style.fontColor)
        range.setFontColor(resolvePresentationColor_(style.fontColor, presentation));
      if (style.bottomBorder)
        range.setBorder(
          null,
          null,
          true,
          null,
          null,
          null,
          resolvePresentationColor_(style.bottomBorder, presentation),
          SpreadsheetApp.BorderStyle.SOLID_THICK,
        );
    }
  }
  for (const rowHeight of reportPresentation.rowHeights ?? [])
    for (const row of rowHeight.rows) sheet.setRowHeight(row, rowHeight.heightPixels);
}

function resolvePresentationColor_(
  color: WorkbookPresentationColor,
  presentation: Pick<
    WorkbookPresentation,
    | "headerBackground"
    | "accentBackground"
    | "secondaryAccentBackground"
    | "secondaryHeaderBackground"
    | "accentBorderColor"
    | "headerTextColor"
    | "textColor"
  >,
): string {
  switch (color) {
    case "headerBackground":
      return presentation.headerBackground;
    case "accentBackground":
      return presentation.accentBackground;
    case "secondaryAccentBackground":
      return presentation.secondaryAccentBackground;
    case "secondaryHeaderBackground":
      return presentation.secondaryHeaderBackground;
    case "accentBorderColor":
      return presentation.accentBorderColor;
    case "headerTextColor":
      return presentation.headerTextColor;
    case "textColor":
      return presentation.textColor;
    default:
      if (/^#[0-9A-Fa-f]{6}$/.test(color)) return color;
      throw new Error(`Unsupported presentation color: ${color}`);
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
