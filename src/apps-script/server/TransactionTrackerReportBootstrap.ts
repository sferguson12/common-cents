const TRANSACTION_TRACKER_HEADERS = [
  "Date",
  "Description",
  "Group",
  "Category",
  "Institution",
  "Account",
  "Amount",
  "Tags",
  "Note",
];

// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installTransactionTrackerReport_(
  definition: WorkbookDefinition,
  plan: WorkbookPlan,
): void {
  const report = definition.reports?.find((item) => item.id === "transaction-tracker");
  if (!report) return;
  const reportCreated = plan.createdTabs.includes(report.id);
  const calculationId = report.internalSheets.find(
    (sheet) => sheet.id === "calc-transaction-tracker",
  )?.id;
  if (!calculationId) return;
  const calculationCreated = plan.createdTabs.includes(calculationId);
  if (!reportCreated && !calculationCreated) return;
  const calculationSheet = plan.sheets[calculationId]!;

  if (calculationCreated) {
    calculationSheet.getRange("A1:B5").setValues([
      ["Calculation", "Value"],
      ["Criteria state", ""],
      ["Today", ""],
      ["Effective From", ""],
      ["Effective To", ""],
    ]);
    const helperFormulas = transactionTrackerHelperFormulas_();
    for (const [index, helperFormula] of helperFormulas.entries()) {
      calculationSheet.getRange(`B${index + 2}`).setFormula(helperFormula);
    }
    calculationSheet
      .getRange(1, 1, calculationSheet.getMaxRows(), calculationSheet.getMaxColumns())
      .setFontFamily(definition.presentation.fontFamily)
      .setFontSize(definition.presentation.fontSize)
      .setFontColor(definition.presentation.textColor);
    calculationSheet
      .getRange("A1:B1")
      .setBackground(definition.presentation.headerBackground)
      .setFontSize(11)
      .setVerticalAlignment("middle")
      .setHorizontalAlignment("left")
      .setFontColor(definition.presentation.headerTextColor)
      .setFontWeight("bold")
      .setWrap(true);
  }

  if (!reportCreated) return;
  const reportSheet = plan.sheets[report.id]!;
  const transactionsSheet = plan.sheets.transactions!;
  const requiredRows = transactionsSheet.getMaxRows() + 3;
  if (reportSheet.getMaxRows() < requiredRows) {
    reportSheet.insertRowsAfter(reportSheet.getMaxRows(), requiredRows - reportSheet.getMaxRows());
  }

  const range = (table: string, field: string) => `COLUMN_REF("${table}","${field}")`;
  const formula = transactionTrackerFormula_(
    range("transactions", "date"),
    range("transactions", "description"),
    range("transactions", "note"),
    range("transactions", "category"),
    range("transactions", "amount"),
    range("transactions", "tags"),
    range("transactions", "account"),
    range("transactions", "institution"),
    range("categories", "category"),
    range("categories", "group"),
  );

  reportSheet.getRange("A1").setValue("TRANSACTION TRACKER");
  reportSheet.getRange("A2").setValue("Time range");
  reportSheet
    .getRange("B2")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList([
          "Last 12 months",
          "Last month",
          "Last quarter",
          "Last year",
          "This month",
          "This quarter",
          "This year",
          "Custom",
          "All dates",
        ])
        .setAllowInvalid(false)
        .build(),
    );
  reportSheet.getRange("C2").setValue("From");
  reportSheet.getRange("E2").setValue("To");
  reportSheet.getRange("G2").setValue("Date order");
  reportSheet
    .getRange("H2")
    .setValue("Newest first")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Newest first", "Oldest first"])
        .setAllowInvalid(false)
        .build(),
    );
  for (const cell of ["D2", "F2"]) {
    reportSheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build(),
      );
    reportSheet.getRange(cell).setNumberFormat("m/d/yyyy");
  }
  reportSheet
    .getRange("A3")
    .setValue(
      "Choose a time range. For Custom, enter both dates. Add rows at the bottom if results exceed the available grid.",
    );
  reportSheet.getRange("A4:I4").setValues([TRANSACTION_TRACKER_HEADERS]);
  reportSheet.getRange("A5").setFormula(formula);
  reportSheet.getRange("A5:A").setNumberFormat("m/d/yyyy");
  reportSheet.getRange("G5:G").setNumberFormat("$#,##0.00;-$#,##0.00");
  reportSheet.setColumnWidth(1, 100);
  reportSheet.setColumnWidth(2, 300);
  reportSheet.setColumnWidth(3, 150);
  reportSheet.setColumnWidth(4, 150);
  reportSheet.setColumnWidth(5, 200);
  reportSheet.setColumnWidth(6, 200);
  reportSheet.setColumnWidth(7, 110);
  reportSheet.setColumnWidth(8, 150);
  reportSheet.setColumnWidth(9, 250);
  reportSheet.setFrozenRows(4);
  reportSheet.setHiddenGridlines(true);
  reportSheet
    .getRange(1, 1, reportSheet.getMaxRows(), report.columns)
    .setFontFamily(definition.presentation.fontFamily)
    .setFontSize(definition.presentation.fontSize)
    .setFontColor(definition.presentation.textColor);
  reportSheet
    .getRange("A1:I1")
    .setBackground(definition.presentation.accentBackground)
    .setFontSize(11)
    .setVerticalAlignment("middle")
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  reportSheet
    .getRange("A4:I4")
    .setBackground(definition.presentation.headerBackground)
    .setFontSize(11)
    .setVerticalAlignment("middle")
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  for (const cell of ["A2", "C2", "E2", "G2"]) {
    reportSheet
      .getRange(cell)
      .setBackground(definition.presentation.headerBackground)
      .setFontSize(11)
      .setVerticalAlignment("middle")
      .setFontColor(definition.presentation.headerTextColor)
      .setFontWeight("bold");
  }
  for (const cell of ["B2", "D2", "F2", "H2"]) {
    reportSheet.getRange(cell).setBackground("#DCFCE7");
  }
}

function transactionTrackerHelperFormulas_(): string[] {
  const report = "'Transaction Tracker'!";
  const today = "$B$3";
  return [
    `=IF(${report}B2="","none",IF(${report}B2="Custom",IF(OR(${report}D2="",${report}F2=""),"missing-custom-dates",IF(${report}D2>${report}F2,"reversed-custom-dates","ready")),"ready"))`,
    "=TODAY()",
    `=IF($B$2<>"ready","",SWITCH(${report}$B$2,"Last 12 months",EDATE(${today},-12)+1,"Last month",EOMONTH(${today},-2)+1,"Last quarter",EOMONTH(${today},-3-MOD(MONTH(${today})-1,3))+1,"Last year",DATE(YEAR(${today})-1,1,1),"This month",EOMONTH(${today},-1)+1,"This quarter",DATE(YEAR(${today}),3*INT((MONTH(${today})-1)/3)+1,1),"This year",DATE(YEAR(${today}),1,1),"Custom",${report}$D$2,"All dates",""))`,
    `=IF($B$2<>"ready","",SWITCH(${report}$B$2,"Last 12 months",${today},"Last month",EOMONTH(${today},-1),"Last quarter",EOMONTH(${today},-1-MOD(MONTH(${today})-1,3)),"Last year",DATE(YEAR(${today})-1,12,31),"This month",EOMONTH(${today},0),"This quarter",EOMONTH(DATE(YEAR(${today}),3*INT((MONTH(${today})-1)/3)+1,1),2),"This year",DATE(YEAR(${today}),12,31),"Custom",${report}$F$2,"All dates",""))`,
  ];
}

function transactionTrackerFormula_(
  dates: string,
  descriptions: string,
  notes: string,
  categories: string,
  amounts: string,
  tags: string,
  accounts: string,
  institutions: string,
  categoryNames: string,
  groups: string,
): string {
  return (
    `=LET(state,'Calc:Transaction Tracker'!$B$2,from,'Calc:Transaction Tracker'!$B$4,to,'Calc:Transaction Tracker'!$B$5,order,IF($H$2="Oldest first",1,FALSE),` +
    `IF(state="none",${transactionTrackerPrompt_("Select criteria to see transactions.")},IF(state="missing-custom-dates",${transactionTrackerPrompt_("Enter both custom dates.")},IF(state="reversed-custom-dates",${transactionTrackerPrompt_("From must be on or before To.")},` +
    `LET(dates,${dates},desc,${descriptions},note,${notes},storedCategory,${categories},amount,${amounts},tag,${tags},account,${accounts},inst,${institutions},categoryNames,${categoryNames},groups,${groups},` +
    `source,${transactionTrackerSourceBinding_()},mask,MAP(dates,LAMBDA(date,N(AND(date<>"",IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to)))))),matches,SUM(mask),` +
    `IF(matches=0,${transactionTrackerPrompt_("No matching transactions.")},LET(matched,FILTER(source,mask),${transactionTrackerResultProjection_("categoryNames", "groups")})))))))`
  );
}

function transactionTrackerPrompt_(message: string): string {
  return `HSTACK("","${message}","","","","","","","")`;
}

function transactionTrackerSourceBinding_(): string {
  return "HSTACK(dates,desc,storedCategory,inst,account,amount,tag,note,ARRAYFORMULA(ROW(dates)))";
}

function transactionTrackerResultProjection_(categoryNames: string, groups: string): string {
  return (
    `LET(d,CHOOSECOLS(matched,1),desc,CHOOSECOLS(matched,2),stored,CHOOSECOLS(matched,3),inst,CHOOSECOLS(matched,4),account,CHOOSECOLS(matched,5),amount,CHOOSECOLS(matched,6),tag,CHOOSECOLS(matched,7),note,CHOOSECOLS(matched,8),sourceRow,CHOOSECOLS(matched,9),` +
    `resolved,MAP(stored,LAMBDA(value,IF(value="","",XLOOKUP(LOWER(value),LOWER(${categoryNames}),${categoryNames},value,0)))),` +
    `group,MAP(stored,LAMBDA(value,IF(value="","",XLOOKUP(LOWER(value),LOWER(${categoryNames}),${groups},"",0)))),` +
    `CHOOSECOLS(SORT(HSTACK(d,desc,group,resolved,inst,account,amount,tag,note,sourceRow),1,order,10,TRUE),1,2,3,4,5,6,7,8,9))`
  );
}
