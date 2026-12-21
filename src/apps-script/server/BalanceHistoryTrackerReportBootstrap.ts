const BALANCE_HISTORY_TRACKER_HEADERS = [
  "Date",
  "Account",
  "Institution",
  "Class",
  "Type",
  "Balance",
];
const BALANCE_HISTORY_TRACKER_DATE_FORMAT = "m/d/yyyy";
const BALANCE_HISTORY_TRACKER_CURRENCY_FORMAT = "$#,##0.00;-$#,##0.00";

// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installBalanceHistoryTrackerReport_(
  definition: WorkbookDefinition,
  plan: WorkbookPlan,
): void {
  const report = definition.reports?.find((item) => item.id === "balance-history-tracker");
  if (!report) return;
  const reportCreated = plan.createdTabs.includes(report.id);
  const helper = report.internalSheets.find((sheet) => sheet.id === "calc-balance-history-tracker");
  if (!helper) return;
  const helperCreated = plan.createdTabs.includes(helper.id);
  if (!reportCreated && !helperCreated) return;
  const calc = plan.sheets[helper.id]!;
  if (helperCreated) {
    calc.getRange("A1:B5").setValues([
      ["Calculation", "Value"],
      ["Criteria state", ""],
      ["Today", ""],
      ["Effective From", ""],
      ["Effective To", ""],
    ]);
    const formulas = balanceHistoryTrackerHelperFormulas_();
    formulas.forEach((formula, index) => calc.getRange(`B${index + 2}`).setFormula(formula));
    calc
      .getRange(1, 1, calc.getMaxRows(), calc.getMaxColumns())
      .setFontFamily(definition.presentation.fontFamily)
      .setFontSize(definition.presentation.fontSize)
      .setFontColor(definition.presentation.textColor);
    calc
      .getRange("A1:B1")
      .setBackground(definition.presentation.headerBackground)
      .setFontSize(11)
      .setVerticalAlignment("middle")
      .setFontColor(definition.presentation.headerTextColor)
      .setFontWeight("bold")
      .setWrap(true);
  }
  if (!reportCreated) return;
  const sheet = plan.sheets[report.id]!;
  const source = plan.sheets["balance-history"]!;
  const rows = Math.max(5000, source.getMaxRows() - 1) + 7;
  if (sheet.getMaxRows() < rows)
    sheet.insertRowsAfter(sheet.getMaxRows(), rows - sheet.getMaxRows());
  sheet.getRange("A1:F1").merge();
  sheet.getRange("A1").setValue("BALANCE HISTORY TRACKER");
  sheet.getRange("A2").setValue("Time range");
  sheet
    .getRange("B2")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(reportTimeRangeChoices_())
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("C2").setValue("From");
  sheet.getRange("E2").setValue("To");
  sheet.getRange("A3").setValue("Frequency");
  sheet
    .getRange("B3")
    .setValue("Daily")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Daily"])
        .setAllowInvalid(false)
        .build(),
    );
  for (const cell of ["D2", "F2"])
    sheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build(),
      )
      .setNumberFormat(BALANCE_HISTORY_TRACKER_DATE_FORMAT);
  sheet.getRange("A4:F4").merge();
  sheet.getRange("A5:E5").merge();
  sheet.getRange("A6:E6").merge();
  const state = "'Calc:Balance History Tracker'!$B$2",
    from = "'Calc:Balance History Tracker'!$B$4",
    to = "'Calc:Balance History Tracker'!$B$5";
  sheet
    .getRange("A5")
    .setFormula(
      `=IF(${state}<>"ready","",IF(AND(${from}="",${to}=""),"All dates",TEXT(${from},"${BALANCE_HISTORY_TRACKER_DATE_FORMAT}")&" through "&TEXT(${to},"${BALANCE_HISTORY_TRACKER_DATE_FORMAT}")))`,
    );
  sheet.getRange("F5").setValue("Average Balance");
  sheet
    .getRange("A6")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(A8),A8,TEXT(COUNT(A8:A),"#,##0")&" matching balance entr"&IF(COUNT(A8:A)=1,"y","ies")))`,
    );
  sheet
    .getRange("F6")
    .setFormula(`=IF(${state}<>"ready","",IF(ISERROR(A8),A8,IF(COUNT(A8:A)=0,"",AVERAGE(F8:F))))`);
  sheet
    .getRange("A4")
    .setFormula(
      `=IF(${state}="none","Select a Time range to see balance history.",IF(${state}="missing-custom-dates","Enter both custom dates.",IF(${state}="reversed-custom-dates","From must be on or before To.",IF(ISERROR(A8),"Results unavailable. Check the results table. Add rows at the bottom if needed.",IF(COUNT(A8:A)=0,"No matching balance entries.","For Custom, enter both dates. Add rows at the bottom if results exceed the available grid.")))))`,
    );
  sheet.getRange("A7:F7").setValues([BALANCE_HISTORY_TRACKER_HEADERS]);
  const ref = (field: string) => `COLUMN_REF("balance-history","${field}")`;
  sheet
    .getRange("A8")
    .setFormula(
      balanceHistoryTrackerFormula_(
        ref("date"),
        ref("account"),
        ref("institution"),
        ref("class"),
        ref("type"),
        ref("balance"),
        ref("accountId"),
        ref("time"),
      ),
    );
  sheet
    .getRange("A8:A")
    .setNumberFormat(BALANCE_HISTORY_TRACKER_DATE_FORMAT)
    .setHorizontalAlignment("left");
  sheet
    .getRange("F6:F")
    .setNumberFormat(BALANCE_HISTORY_TRACKER_CURRENCY_FORMAT)
    .setHorizontalAlignment("right");
  sheet
    .getRange("F8:F")
    .setNumberFormat(BALANCE_HISTORY_TRACKER_CURRENCY_FORMAT)
    .setHorizontalAlignment("right");
  [100, 200, 150, 100, 100, 120].forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  sheet.setFrozenRows(7);
  sheet.setHiddenGridlines(false);
  sheet
    .getRange("A7:F")
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
    .setHeaderRowColor(definition.presentation.headerBackground)
    .setFirstRowColor(definition.presentation.rowColors[0])
    .setSecondRowColor(definition.presentation.rowColors[1]);
  sheet
    .getRange(1, 1, sheet.getMaxRows(), 6)
    .setFontFamily(definition.presentation.fontFamily)
    .setFontSize(definition.presentation.fontSize)
    .setFontColor(definition.presentation.textColor);
  sheet
    .getRange("A1:F1")
    .setBackground(definition.presentation.accentBackground)
    .setFontSize(11)
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  sheet.getRange("A1:F3").setVerticalAlignment("middle");
  sheet
    .getRange("A7:F7")
    .setBackground(definition.presentation.headerBackground)
    .setFontSize(11)
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet
    .getRange("A5:F6")
    .setBackground(definition.presentation.headerBackground)
    .setFontColor(definition.presentation.headerTextColor);
  sheet.getRange("A5:F7").setFontSize(11).setFontWeight("bold").setVerticalAlignment("middle");
  sheet.getRange("A5:E6").setHorizontalAlignment("center");
  sheet.getRange("F5:F6").setHorizontalAlignment("right");
  for (const cell of ["A2", "C2", "E2", "A3"])
    sheet
      .getRange(cell)
      .setBackground(definition.presentation.headerBackground)
      .setFontSize(11)
      .setFontColor(definition.presentation.headerTextColor)
      .setFontWeight("bold");
  for (const cell of ["B2", "D2", "F2", "B3"]) sheet.getRange(cell).setBackground("#DCFCE7");
  for (const row of [1, 2, 3, 5, 6, 7]) sheet.setRowHeight(row, 30);
  sheet.autoResizeRows(4, 1);
}

function balanceHistoryTrackerHelperFormulas_(): string[] {
  const report = "'Balance History Tracker'!";
  return [
    `=IF(${report}B2="", "none", IF(${report}B2="Custom", IF(OR(${report}D2="",${report}F2=""),"missing-custom-dates",IF(${report}D2>${report}F2,"reversed-custom-dates","ready")),"ready"))`,
    "=TODAY()",
    ...reportDateBoundaryFormulas_("Balance History Tracker", "$B$2", "$B$3", "$D$2", "$F$2"),
  ];
}

function balanceHistoryTrackerFormula_(
  dates: string,
  accounts: string,
  institutions: string,
  classes: string,
  types: string,
  balances: string,
  accountIds: string,
  times: string,
): string {
  return `=LET(state,'Calc:Balance History Tracker'!$B$2,from,'Calc:Balance History Tracker'!$B$4,to,'Calc:Balance History Tracker'!$B$5,IF(state<>"ready","",LET(dates,${dates},account,${accounts},institution,${institutions},class,${classes},type,${types},balance,${balances},accountId,${accountIds},time,${times},source,HSTACK(dates,account,institution,class,type,balance,accountId,time,ARRAYFORMULA(ROW(dates))),mask,MAP(dates,LAMBDA(date,N(AND(date<>"",IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to)))))),matches,SUM(mask),IF(matches=0,"",LET(matched,FILTER(source,mask),sorted,SORT(matched,1,TRUE,7,TRUE,8,FALSE,9,TRUE),positions,SEQUENCE(ROWS(sorted)),keep,MAP(positions,LAMBDA(position,IF(position=1,1,N(OR(INDEX(sorted,position,1)<>INDEX(sorted,MAX(1,position-1),1),INDEX(sorted,position,7)<>INDEX(sorted,MAX(1,position-1),7)))))),daily,FILTER(sorted,keep),ordered,SORT(daily,1,FALSE,9,TRUE),CHOOSECOLS(ordered,1,2,3,4,5,6))))))`;
}
