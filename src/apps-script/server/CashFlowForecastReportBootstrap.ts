const CASH_FLOW_FORECAST_HEADERS = [
  "Date",
  "Spending Activity",
  "Spending Balance",
  "Savings Activity",
  "Savings Balance",
  "Total",
];

// oxlint-disable-next-line no-unused-vars -- Called during report installation.
function installCashFlowForecastReport_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const report = definition.reports?.find((item) => item.id === "cash-flow-forecast");
  if (!report || !plan.createdTabs.includes(report.id)) return;
  const sheet = plan.sheets[report.id]!;
  ensureGrid_(sheet, Math.max(report.rows, plan.sheets.accounts!.getMaxRows()), report.columns);

  sheet.getRange("A3").setValue("Settings");
  sheet.getRange("B3:C3").merge().setValue("Account Selection");
  sheet.getRange("D3:F3").setValues([["Current Balance", "Past Transactions", "Starting Balance"]]);
  sheet.getRange("A4:A6").setValues([["Spending Account"], ["Savings Account"], ["Forecast Days"]]);
  sheet.getRange("B4:C4").merge();
  sheet.getRange("B5:C5").merge();
  sheet.getRange("B6").setValue(45).setHorizontalAlignment("left");
  sheet.getRange("D4").setFormula(cashFlowForecastCurrentBalanceFormula_("B4"));
  sheet.getRange("D5").setFormula(cashFlowForecastCurrentBalanceFormula_("B5"));
  sheet.getRange("E4").setFormula(cashFlowForecastPastFormula_());
  sheet.getRange("F4").setFormula('=IF(D4="","",D4+E4)');
  sheet.getRange("F5").setFormula('=IF(D5="","",D5+E5)');
  sheet.getRange("A7").setFormula(cashFlowForecastReadinessFormula_());
  sheet.getRange("A7:F7").merge();
  sheet.getRange("A9:F9").setValues([CASH_FLOW_FORECAST_HEADERS]);
  sheet.getRange("A10").setFormula(cashFlowForecastDateFormula_());
  sheet.getRange("B10").setFormula(cashFlowForecastActivityFormula_("B4"));
  sheet.getRange("C10").setFormula(cashFlowForecastBalanceFormula_("F4", "B"));
  sheet.getRange("D10").setFormula(cashFlowForecastActivityFormula_("B5"));
  sheet.getRange("E10").setFormula(cashFlowForecastBalanceFormula_("F5", "D"));
  sheet.getRange("F10").setFormula(cashFlowForecastTotalFormula_());
  sheet.getRange("O2").setFormula(cashFlowForecastAccountChoicesFormula_());

  sheet.getRange("A10:A100").setNumberFormat("m/d/yyyy");
  sheet.getRange("B10:B100").setNumberFormat("$#,##0.00;-$#,##0.00;;@");
  sheet.getRange("C10:C100").setNumberFormat("$#,##0.00;-$#,##0.00");
  sheet.getRange("D10:D100").setNumberFormat("$#,##0.00;-$#,##0.00;;@");
  sheet.getRange("E10:F100").setNumberFormat("$#,##0.00;-$#,##0.00");
  sheet.getRange("D4:F5").setNumberFormat("$#,##0.00;-$#,##0.00");
  for (const cell of ["B4", "B5"]) {
    sheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation()
          .requireValueInRange(sheet.getRange("O2:O"), true)
          .setAllowInvalid(false)
          .build(),
      );
  }
  sheet
    .getRange("B6")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireFormulaSatisfied("=AND(ISNUMBER(B6),B6=INT(B6),B6>=1,B6<=90)")
        .setAllowInvalid(false)
        .build(),
    );

  sheet.setColumnWidth(1, 125);
  for (const column of [2, 3, 4, 5, 6]) sheet.setColumnWidth(column, 100);
  sheet.setColumnWidth(7, 24);
  sheet.setColumnWidth(8, 100);
  sheet.setColumnWidth(9, 100);
  sheet.setColumnWidth(10, 100);
  sheet.setColumnWidth(11, 100);
  sheet.setColumnWidth(12, 100);
  sheet.setColumnWidth(13, 100);
  sheet.setColumnWidth(14, 100);
  sheet.setHiddenGridlines(true);

  sheet
    .getRange(1, 1, report.rows, report.columns)
    .setFontFamily(definition.presentation.fontFamily)
    .setFontSize(definition.presentation.fontSize)
    .setFontColor(definition.presentation.textColor);
  installCashFlowForecastHeader_(sheet, definition.presentation);
  sheet
    .getRange("A3:F3")
    .setBackground(definition.presentation.headerBackground)
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold")
    .setWrap(true);
  sheet
    .getRange("A9:F9")
    .setBackground(definition.presentation.headerBackground)
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold")
    .setWrap(true);
  sheet.getRange("B4:C5").setBackground("#DCFCE7");
  sheet.getRange("B6").setBackground("#DCFCE7").setHorizontalAlignment("left");
  sheet
    .getRange("A10:F100")
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false)
    .setFirstRowColor(definition.presentation.rowColors[0])
    .setSecondRowColor(definition.presentation.rowColors[1]);
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setFontColor(definition.presentation.transactionColors.negativeAmountText)
      .setRanges([sheet.getRange("C10:C100"), sheet.getRange("E10:E100")])
      .build(),
  ]);
  sheet.insertChart(
    sheet
      .newChart()
      .addRange(sheet.getRange("A9:A100"))
      .addRange(sheet.getRange("C9:C100"))
      .setNumHeaders(1)
      .setMergeStrategy(Charts.ChartMergeStrategy.MERGE_COLUMNS)
      .setPosition(2, 8, 0, 0)
      .setOption("title", "Spending Account Forecast")
      .setOption("titleTextStyle", { fontName: definition.presentation.fontFamily })
      .setOption("legend", { position: "none" })
      .setOption("hAxis", { format: "M/d/yyyy" })
      .setOption("hAxis.textStyle.fontName", definition.presentation.fontFamily)
      .setOption("vAxis", { format: "$#,##0" })
      .setOption("vAxis.textStyle.fontName", definition.presentation.fontFamily)
      .setOption("series", { 0: { color: definition.presentation.tabColors.activity } })
      .setOption("fontName", definition.presentation.fontFamily)
      .asLineChart()
      .build(),
  );
  sheet.hideColumns(15, 2);
}

function installCashFlowForecastHeader_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  presentation: WorkbookPresentation,
): void {
  sheet.getRange("A1").setValue("CASH FLOW FORECAST");
  sheet.getRange("A1:E1").merge().setHorizontalAlignment("left");
  sheet
    .getRange("F1")
    .setFormula("=TODAY()")
    .setNumberFormat("m/d/yyyy")
    .setHorizontalAlignment("right");
  sheet
    .getRange("A1:F1")
    .setBackground(presentation.accentBackground)
    .setFontColor(presentation.headerTextColor)
    .setFontWeight("bold")
    .setFontSize(11);
}

function cashFlowForecastAccountChoicesFormula_(): string {
  const ids = 'COLUMN_REF("accounts","accountId")';
  const names = 'COLUMN_REF("accounts","name")';
  const institutions = 'COLUMN_REF("accounts","institution")';
  const classes = 'COLUMN_REF("accounts","class")';
  const visibility = 'COLUMN_REF("accounts","visibility")';
  return (
    `=IF(COUNTIFS(${ids},"<>",${names},"<>",${classes},"Asset",${visibility},"Show")=0,{"",""},` +
    `LET(ids,FILTER(${ids},(${ids}<>"")*(${names}<>"")*(${classes}="Asset")*(${visibility}="Show")),` +
    `labels,MAP(ids,LAMBDA(id,LET(name,XLOOKUP(id,${ids},${names}),bank,XLOOKUP(id,${ids},${institutions},""),IF(bank="",name,name&" — "&bank)))),` +
    `SORT(HSTACK(labels,ids),1,TRUE)))`
  );
}

function cashFlowForecastCurrentBalanceFormula_(selectionCell: string): string {
  const historyIds = 'COLUMN_REF("balance-history","accountId")';
  const historyBalances = 'COLUMN_REF("balance-history","balance")';
  return (
    `=IF(${selectionCell}="","",LET(id,XLOOKUP(${selectionCell},$O$2:$O,$P$2:$P,""),` +
    `IF(id="","",XLOOKUP(id,${historyIds},${historyBalances},""))))`
  );
}

function cashFlowForecastPastFormula_(): string {
  const ids = 'COLUMN_REF("transactions","accountId")';
  const dates = 'COLUMN_REF("transactions","date")';
  const amounts = 'COLUMN_REF("transactions","amount")';
  const sources = 'COLUMN_REF("transactions","source")';
  const metadata = 'COLUMN_REF("transactions","metadata")';
  return (
    `=LET(selected,MAP(B4:B5,LAMBDA(label,IF(label="","",XLOOKUP(label,$O$2:$O,$P$2:$P,"")))),` +
    `ids,${ids},dates,${dates},amounts,${amounts},flags,TOCOL(AWAITING_MATCHING(${sources},${metadata})),` +
    `MAP(selected,LAMBDA(id,IF(id="","",SUMPRODUCT((ids=id)*(dates<>"")*(dates<TODAY())*(flags=TRUE)*amounts)))))`
  );
}

function cashFlowForecastReadinessFormula_(): string {
  const historyIds = 'COLUMN_REF("balance-history","accountId")';
  return (
    `=LET(spendingAccountId,IF(B4="","",XLOOKUP(B4,$O$2:$O,$P$2:$P,"")),` +
    `savingsAccountId,IF(B5="","",XLOOKUP(B5,$O$2:$O,$P$2:$P,"")),` +
    `historyIds,${historyIds},forecastDays,B6,` +
    `IF(OR(spendingAccountId="",savingsAccountId=""),"Select a spending account and a savings account.",` +
    `IF(spendingAccountId=savingsAccountId,"Select two different accounts.",` +
    `IF(OR(COUNTIF(historyIds,spendingAccountId)=0,COUNTIF(historyIds,savingsAccountId)=0),"Record a balance for each selected account.",` +
    `IF(OR(NOT(ISNUMBER(forecastDays)),forecastDays<>INT(forecastDays),forecastDays<1,forecastDays>90),"Enter Forecast Days from 1 to 90.","")))))`
  );
}

function cashFlowForecastDateFormula_(): string {
  return '=IF($A$7<>"","",SEQUENCE($B$6+1,1,TODAY(),1))';
}

function cashFlowForecastActivityFormula_(selectionCell: string): string {
  const ids = 'COLUMN_REF("transactions","accountId")';
  const dates = 'COLUMN_REF("transactions","date")';
  const amounts = 'COLUMN_REF("transactions","amount")';
  const sources = 'COLUMN_REF("transactions","source")';
  const metadata = 'COLUMN_REF("transactions","metadata")';
  return (
    `=IF($A$7<>"","",LET(dates,$A$10:$A$100,ids,${ids},transactionDates,${dates},amounts,${amounts},` +
    `flags,TOCOL(AWAITING_MATCHING(${sources},${metadata})),id,XLOOKUP(${selectionCell},$O$2:$O,$P$2:$P,""),` +
    `MAP(dates,LAMBDA(d,IF(d="","",SUMPRODUCT((ids=id)*(transactionDates=d)*(flags=TRUE)*amounts))))))`
  );
}

function cashFlowForecastBalanceFormula_(startCell: string, activityColumn: string): string {
  return (
    `=IF($A$7<>"","",SCAN(${startCell},${activityColumn}10:${activityColumn}100,` +
    `LAMBDA(balance,activity,IF(activity="","",balance+activity))))`
  );
}

function cashFlowForecastTotalFormula_(): string {
  return '=IF($A$7<>"","",MAP(C10:C100,E10:E100,LAMBDA(spending,savings,IF(spending="","",spending+savings))))';
}
