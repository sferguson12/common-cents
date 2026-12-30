// oxlint-disable-next-line no-unused-vars -- Called during report installation.
function installCashFlowForecastReport_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const report = definition.reports?.find((item) => item.id === "cash-flow-forecast");
  if (!report || !plan.createdTabs.includes(report.id)) return;
  const sheet = plan.sheets[report.id]!;
  const presentation = { ...definition.presentation, ...report.presentation };
  ensureGrid_(
    sheet,
    Math.max(report.rows, plan.sheets.accounts!.getMaxRows()),
    report.columns.length,
  );
  installSheetPresentation_(sheet, report.columns, presentation, {
    rows: sheet.getMaxRows(),
    headerRow: report.headerRow,
    dataRows: report.dataRows,
    hiddenColumns: report.hiddenColumns,
  });

  sheet.getRange("A4").setValue("Settings");
  sheet.getRange("B4:C4").merge().setValue("Account Selection");
  sheet.getRange("D4:F4").setValues([["Current Balance", "Past Transactions", "Starting Balance"]]);
  sheet.getRange("A5:A7").setValues([["Spending Account"], ["Savings Account"], ["Forecast Days"]]);
  sheet.getRange("B5:C5").merge();
  sheet.getRange("B6:C6").merge();
  sheet.getRange("B7").setValue(45).setHorizontalAlignment("left");
  sheet.getRange("D5").setFormula(cashFlowForecastCurrentBalanceFormula_("B5"));
  sheet.getRange("D6").setFormula(cashFlowForecastCurrentBalanceFormula_("B6"));
  sheet.getRange("E5").setFormula(cashFlowForecastPastFormula_());
  sheet.getRange("F5").setFormula('=IF(D5="","",D5+E5)');
  sheet.getRange("F6").setFormula('=IF(D6="","",D6+E6)');
  sheet.getRange("A8").setFormula(cashFlowForecastReadinessFormula_());
  sheet.getRange("A8:F8").merge();
  sheet.getRange("A11").setFormula(cashFlowForecastDateFormula_());
  sheet.getRange("B11").setFormula(cashFlowForecastActivityFormula_("B5"));
  sheet.getRange("C11").setFormula(cashFlowForecastBalanceFormula_("F5", "B"));
  sheet.getRange("D11").setFormula(cashFlowForecastActivityFormula_("B6"));
  sheet.getRange("E11").setFormula(cashFlowForecastBalanceFormula_("F6", "D"));
  sheet.getRange("F11").setFormula(cashFlowForecastTotalFormula_());
  sheet.getRange("O2").setFormula(cashFlowForecastAccountChoicesFormula_());

  sheet.getRange("A11:A101").setNumberFormat("m/d/yyyy");
  sheet.getRange("B11:B101").setNumberFormat("$#,##0.00;-$#,##0.00;;@");
  sheet.getRange("C11:C101").setNumberFormat("$#,##0.00;-$#,##0.00");
  sheet.getRange("D11:D101").setNumberFormat("$#,##0.00;-$#,##0.00;;@");
  sheet.getRange("E11:F101").setNumberFormat("$#,##0.00;-$#,##0.00");
  sheet.getRange("D5:F6").setNumberFormat("$#,##0.00;-$#,##0.00");
  for (const cell of ["B5", "B6"]) {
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
    .getRange("B7")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireFormulaSatisfied("=AND(ISNUMBER(B7),B7=INT(B7),B7>=1,B7<=90)")
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("A4:C7").setVerticalAlignment("middle");

  installCashFlowForecastHeader_(sheet, definition.logoPath);
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setFontColor(definition.presentation.transactionColors.negativeAmountText)
      .setRanges([sheet.getRange("C11:C101"), sheet.getRange("E11:E101")])
      .build(),
  ]);
  sheet.insertChart(
    sheet
      .newChart()
      .addRange(sheet.getRange("A10:A101"))
      .addRange(sheet.getRange("C10:C101"))
      .setNumHeaders(1)
      .setMergeStrategy(Charts.ChartMergeStrategy.MERGE_COLUMNS)
      .setPosition(4, 8, 0, 0)
      .setOption("width", 700)
      .setOption("title", "Spending Account Forecast")
      .setOption("titleTextStyle", { fontName: presentation.fontFamily })
      .setOption("legend", { position: "none" })
      .setOption("hAxis", { format: "M/d/yyyy" })
      .setOption("hAxis.textStyle.fontName", presentation.fontFamily)
      .setOption("vAxis", { format: "$#,##0" })
      .setOption("vAxis.textStyle.fontName", presentation.fontFamily)
      .setOption("series", { 0: { color: presentation.tabColors.activity } })
      .setOption("fontName", presentation.fontFamily)
      .asLineChart()
      .build(),
  );
}

function installCashFlowForecastHeader_(
  sheet: GoogleAppsScript.Spreadsheet.Sheet,
  logoPath: string,
): void {
  sheet.getRange("A1:N1").merge();
  sheet.getRange("A2:N2").merge();
  sheet
    .getRange("A1")
    .setFormula(
      '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
    );
  sheet.getRange("A2").setValue("Cash Flow Forecast");
  const logo = createReportLogoBlob_(logoPath);
  sheet
    .insertImage(logo, 14, 1, 42, 9)
    .setWidth(48)
    .setHeight(48)
    .setAltTextTitle("Common Cents logo")
    .setAltTextDescription("Common Cents logo");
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
    `=LET(selected,MAP(B5:B6,LAMBDA(label,IF(label="","",XLOOKUP(label,$O$2:$O,$P$2:$P,"")))),` +
    `ids,${ids},dates,${dates},amounts,${amounts},flags,TOCOL(AWAITING_MATCHING(${sources},${metadata})),` +
    `MAP(selected,LAMBDA(id,IF(id="","",SUMPRODUCT((ids=id)*(dates<>"")*(dates<TODAY())*(flags=TRUE)*amounts)))))`
  );
}

function cashFlowForecastReadinessFormula_(): string {
  const historyIds = 'COLUMN_REF("balance-history","accountId")';
  return (
    `=LET(spendingAccountId,IF(B5="","",XLOOKUP(B5,$O$2:$O,$P$2:$P,"")),` +
    `savingsAccountId,IF(B6="","",XLOOKUP(B6,$O$2:$O,$P$2:$P,"")),` +
    `historyIds,${historyIds},forecastDays,B7,` +
    `IF(OR(spendingAccountId="",savingsAccountId=""),"Select a spending account and a savings account.",` +
    `IF(spendingAccountId=savingsAccountId,"Select two different accounts.",` +
    `IF(OR(COUNTIF(historyIds,spendingAccountId)=0,COUNTIF(historyIds,savingsAccountId)=0),"Record a balance for each selected account.",` +
    `IF(OR(NOT(ISNUMBER(forecastDays)),forecastDays<>INT(forecastDays),forecastDays<1,forecastDays>90),"Enter Forecast Days from 1 to 90.","")))))`
  );
}

function cashFlowForecastDateFormula_(): string {
  return '=IF($A$8<>"","",SEQUENCE($B$7+1,1,TODAY(),1))';
}

function cashFlowForecastActivityFormula_(selectionCell: string): string {
  const ids = 'COLUMN_REF("transactions","accountId")';
  const dates = 'COLUMN_REF("transactions","date")';
  const amounts = 'COLUMN_REF("transactions","amount")';
  const sources = 'COLUMN_REF("transactions","source")';
  const metadata = 'COLUMN_REF("transactions","metadata")';
  return (
    `=IF($A$8<>"","",LET(dates,$A$11:$A$101,ids,${ids},transactionDates,${dates},amounts,${amounts},` +
    `flags,TOCOL(AWAITING_MATCHING(${sources},${metadata})),id,XLOOKUP(${selectionCell},$O$2:$O,$P$2:$P,""),` +
    `MAP(dates,LAMBDA(d,IF(d="","",SUMPRODUCT((ids=id)*(transactionDates=d)*(flags=TRUE)*amounts))))))`
  );
}

function cashFlowForecastBalanceFormula_(startCell: string, activityColumn: string): string {
  return (
    `=IF($A$8<>"","",SCAN(${startCell},${activityColumn}11:${activityColumn}101,` +
    `LAMBDA(balance,activity,IF(activity="","",balance+activity))))`
  );
}

function cashFlowForecastTotalFormula_(): string {
  return '=IF($A$8<>"","",MAP(C11:C101,E11:E101,LAMBDA(spending,savings,IF(spending="","",spending+savings))))';
}
