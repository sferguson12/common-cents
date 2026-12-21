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
    calc.getRange("A1:B6").setValues([
      ["Calculation", "Value"],
      ["Criteria state", ""],
      ["Today", ""],
      ["Effective From", ""],
      ["Effective To", ""],
      ["Selected Account ID", ""],
    ]);
    const formulas = balanceHistoryTrackerHelperFormulas_();
    formulas.forEach((formula, index) => calc.getRange(`B${index + 2}`).setFormula(formula));
    balanceHistoryTrackerChoiceFormulas_().forEach(([range, formula]) =>
      calc.getRange(range).setFormula(formula),
    );
    calc
      .getRange(1, 1, calc.getMaxRows(), calc.getMaxColumns())
      .setFontFamily(definition.presentation.fontFamily)
      .setFontSize(definition.presentation.fontSize)
      .setFontColor(definition.presentation.textColor);
    for (const range of ["A1:B1", "D1:H1"])
      calc
        .getRange(range)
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
  const rows = Math.max(5000, source.getMaxRows() - 1) + 9;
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
  sheet.getRange("A3").setValue("Account");
  sheet.getRange("C3").setValue("Class");
  sheet.getRange("E3").setValue("Type");
  sheet.getRange("A4").setValue("Institution");
  sheet.getRange("A5").setValue("Frequency");
  for (const [cell, range] of [
    ["B3", "G2:G"],
    ["D3", "D2:D"],
    ["F3", "E2:E"],
    ["B4", "F2:F"],
  ])
    sheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation()
          .requireValueInRange(calc.getRange(range), true)
          .setAllowInvalid(false)
          .build(),
      );
  for (const cell of ["B3", "D3", "F3", "B4"]) sheet.getRange(cell).setNumberFormat("@");
  sheet
    .getRange("B5")
    .setValue("Daily")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Daily", "Weekly", "Monthly", "Quarterly", "Annually"])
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
  sheet.getRange("A6:F6").merge();
  sheet.getRange("A7:E7").merge();
  sheet.getRange("A8:E8").merge();
  const state = "'Calc:Balance History Tracker'!$B$2",
    from = "'Calc:Balance History Tracker'!$B$4",
    to = "'Calc:Balance History Tracker'!$B$5";
  sheet
    .getRange("A7")
    .setFormula(
      `=IF(${state}<>"ready","",IF(AND(${from}="",${to}=""),"All dates",TEXT(${from},"${BALANCE_HISTORY_TRACKER_DATE_FORMAT}")&" through "&TEXT(${to},"${BALANCE_HISTORY_TRACKER_DATE_FORMAT}")))`,
    );
  sheet.getRange("F7").setValue("Average Balance");
  sheet
    .getRange("A8")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(A10),A10,TEXT(COUNT(A10:A),"#,##0")&" matching balance entr"&IF(COUNT(A10:A)=1,"y","ies")))`,
    );
  sheet
    .getRange("F8")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(A10),A10,IF(COUNT(A10:A)=0,"",AVERAGE(F10:F))))`,
    );
  sheet
    .getRange("A6")
    .setFormula(
      `=IF(${state}="missing-frequency","Select a frequency to see balance history.",IF(${state}="none","Select criteria to see balance history.",IF(${state}="missing-custom-dates","Enter both custom dates.",IF(${state}="reversed-custom-dates","From must be on or before To.",IF(ISERROR(A10),"Results unavailable. Check the results table.",IF(COUNT(A10:A)=0,"No matching balance entries.",""))))))`,
    );
  sheet.getRange("A9:F9").setValues([BALANCE_HISTORY_TRACKER_HEADERS]);
  const ref = (field: string) => `COLUMN_REF("balance-history","${field}")`;
  sheet
    .getRange("A10")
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
        ref("month"),
        ref("quarter"),
        ref("year"),
        ref("week"),
      ),
    );
  sheet
    .getRange("A10:A")
    .setNumberFormat(BALANCE_HISTORY_TRACKER_DATE_FORMAT)
    .setHorizontalAlignment("left");
  sheet
    .getRange("F8:F")
    .setNumberFormat(BALANCE_HISTORY_TRACKER_CURRENCY_FORMAT)
    .setHorizontalAlignment("right");
  sheet
    .getRange("F10:F")
    .setNumberFormat(BALANCE_HISTORY_TRACKER_CURRENCY_FORMAT)
    .setHorizontalAlignment("right");
  [100, 200, 150, 100, 100, 120].forEach((width, index) => sheet.setColumnWidth(index + 1, width));
  sheet.setFrozenRows(9);
  sheet.setHiddenGridlines(false);
  sheet
    .getRange("A9:F")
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
  sheet.getRange("A1:F5").setVerticalAlignment("middle");
  sheet
    .getRange("A9:F9")
    .setBackground(definition.presentation.headerBackground)
    .setFontSize(11)
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold")
    .setVerticalAlignment("middle");
  sheet
    .getRange("A7:F8")
    .setBackground(definition.presentation.headerBackground)
    .setFontColor(definition.presentation.headerTextColor);
  sheet.getRange("A7:F9").setFontSize(11).setFontWeight("bold").setVerticalAlignment("middle");
  sheet.getRange("A7:E8").setHorizontalAlignment("center");
  sheet.getRange("F7:F8").setHorizontalAlignment("right");
  for (const cell of ["A2", "C2", "E2", "A3", "C3", "E3", "A4", "A5"])
    sheet
      .getRange(cell)
      .setBackground(definition.presentation.headerBackground)
      .setFontSize(11)
      .setFontColor(definition.presentation.headerTextColor)
      .setFontWeight("bold");
  for (const cell of ["B2", "D2", "F2", "B3", "D3", "F3", "B4", "B5"])
    sheet.getRange(cell).setBackground("#DCFCE7");
  sheet.setColumnWidth(6, 160);
  for (const row of [1, 2, 3, 4, 5, 7, 8, 9]) sheet.setRowHeight(row, 30);
  sheet.autoResizeRows(6, 1);
}

function balanceHistoryTrackerHelperFormulas_(): string[] {
  const report = "'Balance History Tracker'!";
  return [
    `=IF(${report}B5="","missing-frequency",IF(AND(${report}B2="",${report}B3="",${report}D3="",${report}F3="",${report}B4=""),"none",IF(AND(${report}B2="Custom",OR(${report}D2="",${report}F2="")),"missing-custom-dates",IF(AND(${report}B2="Custom",${report}D2>${report}F2),"reversed-custom-dates","ready"))))`,
    "=TODAY()",
    ...reportDateBoundaryFormulas_("Balance History Tracker", "$B$2", "$B$3", "$D$2", "$F$2"),
  ];
}

function balanceHistoryTrackerChoiceFormulas_(): [string, string][] {
  const ref = (id: string) => `COLUMN_REF("balance-history","${id}")`;
  const date = ref("date"),
    cls = ref("class"),
    type = ref("type"),
    institution = ref("institution"),
    id = ref("accountId"),
    account = ref("account");
  const choices = (field: string) => {
    const values = field === "class" ? cls : field === "type" ? type : institution;
    return `=IF(COUNTIFS(${date},"<>",${values},"<>")=0,"",LET(values,FILTER(${values},${date}<>"",${values}<>""),keys,UNIQUE(ARRAYFORMULA(LOWER(values))),SORT(MAP(keys,LAMBDA(key,INDEX(FILTER(values,ARRAYFORMULA(LOWER(values))=key),1))))))`;
  };
  const accountPairs = `=IF(COUNTIFS(${date},"<>",${id},"<>")=0,"",LET(validIds,FILTER(${id},${date}<>"",${id}<>""),validAccounts,FILTER(${account},${date}<>"",${id}<>""),validInstitutions,FILTER(${institution},${date}<>"",${id}<>""),ids,UNIQUE(validIds),labels,MAP(ids,LAMBDA(accountId,LET(row,MATCH(accountId,validIds,0),name,INDEX(validAccounts,row),bank,INDEX(validInstitutions,row),name&IF(AND(name<>"",bank<>"")," — ","")&bank))),SORT(HSTACK(labels,ids),1,TRUE)))`;
  return [
    ["D1", `="Class"`],
    ["D2", choices("class")],
    ["E1", `="Type"`],
    ["E2", choices("type")],
    ["F1", `="Institution"`],
    ["F2", choices("institution")],
    ["G1", `="Account"`],
    ["H1", `="Account ID"`],
    ["G2", `=IF(COUNTIFS(${date},"<>",${id},"<>")=0,"",CHOOSECOLS(${accountPairs.slice(1)},1))`],
    ["H2", `=IF(COUNTIFS(${date},"<>",${id},"<>")=0,"",CHOOSECOLS(${accountPairs.slice(1)},2))`],
    [
      "B6",
      `=IF('Balance History Tracker'!B3="","",XLOOKUP('Balance History Tracker'!B3,G2:G,H2:H,"",0))`,
    ],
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
  months: string,
  quarters: string,
  years: string,
  weeks: string,
): string {
  return `=LET(state,'Calc:Balance History Tracker'!$B$2,from,'Calc:Balance History Tracker'!$B$4,to,'Calc:Balance History Tracker'!$B$5,selectedAccount,'Calc:Balance History Tracker'!$B$6,selectedClass,'Balance History Tracker'!$D$3,selectedType,'Balance History Tracker'!$F$3,selectedInstitution,'Balance History Tracker'!$B$4,frequency,'Balance History Tracker'!$B$5,IF(state<>"ready","",LET(dates,${dates},account,${accounts},institution,${institutions},class,${classes},type,${types},balance,${balances},accountId,${accountIds},time,${times},month,${months},quarter,${quarters},year,${years},week,${weeks},source,HSTACK(dates,account,institution,class,type,balance,accountId,time,ARRAYFORMULA(ROW(dates)),month,quarter,year,week),mask,MAP(dates,class,type,institution,accountId,LAMBDA(date,cls,typ,inst,id,N(AND(date<>"",IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to)),IF(selectedClass="",TRUE,LOWER(cls)=LOWER(selectedClass)),IF(selectedType="",TRUE,LOWER(typ)=LOWER(selectedType)),IF(selectedInstitution="",TRUE,LOWER(inst)=LOWER(selectedInstitution)),IF('Balance History Tracker'!$B$3="",TRUE,AND(selectedAccount<>"",id=selectedAccount)))))),matches,SUM(mask),IF(matches=0,"",LET(matched,FILTER(source,mask),sorted,SORT(matched,7,TRUE,1,FALSE,8,FALSE,9,TRUE),periodIndex,SWITCH(frequency,"Daily",1,"Weekly",13,"Monthly",10,"Quarterly",11,"Annually",12),positions,SEQUENCE(ROWS(sorted)),keep,MAP(positions,LAMBDA(position,IF(position=1,1,N(OR(INDEX(sorted,position,7)<>INDEX(sorted,MAX(1,position-1),7),INDEX(sorted,position,periodIndex)<>INDEX(sorted,MAX(1,position-1),periodIndex)))))),selected,FILTER(sorted,keep),ordered,SORT(selected,1,FALSE,9,TRUE),CHOOSECOLS(ordered,1,2,3,4,5,6))))))`;
}
