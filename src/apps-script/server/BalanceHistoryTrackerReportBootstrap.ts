// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installBalanceHistoryTrackerReport_(
  definition: WorkbookDefinition,
  plan: WorkbookPlan,
): void {
  const report = definition.reports?.find((item) => item.id === "balance-history-tracker");
  if (!report) return;
  const dateFormat = report.columns.find((column) => column.id === "date")!.numberFormat!;
  const reportCreated = plan.createdTabs.includes(report.id);
  const helper = report.internalSheets.find((sheet) => sheet.id === "calc-balance-history-tracker");
  if (!helper) return;
  const helperCreated = plan.createdTabs.includes(helper.id);
  if (!reportCreated && !helperCreated) return;
  const calc = plan.sheets[helper.id]!;
  if (helperCreated) {
    installSheetPresentation_(
      calc,
      helper.columns,
      { ...definition.presentation, ...helper.presentation },
      {
        rows: calc.getMaxRows(),
        headerRow: helper.headerRow,
        hiddenColumns: helper.hiddenColumns,
      },
    );
    calc.getRange("A2:B6").setValues([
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
  }
  if (!reportCreated) return;
  const sheet = plan.sheets[report.id]!;
  const source = plan.sheets["balance-history"]!;
  const fixedRows = report.dataRows!.start - 1;
  const rows = Math.max(5000, source.getMaxRows() - 1) + fixedRows;
  if (sheet.getMaxRows() < rows)
    sheet.insertRowsAfter(sheet.getMaxRows(), rows - sheet.getMaxRows());
  installSheetPresentation_(
    sheet,
    report.columns,
    { ...definition.presentation, ...report.presentation },
    {
      rows: sheet.getMaxRows(),
      headerRow: report.headerRow,
      dataRows: report.dataRows,
      hiddenColumns: report.hiddenColumns,
    },
  );
  sheet.getRange("A1:F1").merge();
  sheet.getRange("A2:F2").merge();
  sheet
    .getRange("A1")
    .setFormula(
      '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
    );
  sheet.getRange("A2").setValue("Balance History Tracker");
  const logo = Utilities.newBlob(
    Utilities.base64Decode(LOGO_PNG_BASE64),
    "image/png",
    "common-cents-logo-small.png",
  );
  sheet
    .insertImage(logo, 6, 1, 102, 9)
    .setWidth(48)
    .setHeight(48)
    .setAltTextTitle("Common Cents logo")
    .setAltTextDescription("Common Cents logo");
  sheet.getRange("A4").setValue("Time range");
  sheet
    .getRange("B4")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(reportTimeRangeChoices_())
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("C4").setValue("From");
  sheet.getRange("E4").setValue("To");
  sheet.getRange("A5").setValue("Account");
  sheet.getRange("C5").setValue("Class");
  sheet.getRange("E5").setValue("Type");
  sheet.getRange("A6").setValue("Institution");
  sheet.getRange("A7").setValue("Frequency");
  for (const [cell, range] of [
    ["B5", "G2:G"],
    ["D5", "D2:D"],
    ["F5", "E2:E"],
    ["B6", "F2:F"],
  ])
    sheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation()
          .requireValueInRange(calc.getRange(range), true)
          .setAllowInvalid(false)
          .build(),
      );
  for (const cell of ["B5", "D5", "F5", "B6"]) sheet.getRange(cell).setNumberFormat("@");
  sheet
    .getRange("B7")
    .setValue("Daily")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Daily", "Weekly", "Monthly", "Quarterly", "Annually"])
        .setAllowInvalid(false)
        .build(),
    );
  for (const cell of ["D4", "F4"])
    sheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build(),
      )
      .setNumberFormat(dateFormat);
  sheet.getRange("A8:F8").merge();
  sheet.getRange("A9:E9").merge();
  sheet.getRange("A10:E10").merge();
  const state = "'Calc:Balance History Tracker'!$B$2",
    from = "'Calc:Balance History Tracker'!$B$4",
    to = "'Calc:Balance History Tracker'!$B$5";
  sheet
    .getRange("A9")
    .setFormula(
      `=IF(${state}<>"ready","",IF(AND(${from}="",${to}=""),"All dates",TEXT(${from},"${dateFormat}")&" through "&TEXT(${to},"${dateFormat}")))`,
    );
  sheet.getRange("F9").setValue("Average Balance");
  sheet
    .getRange("A10")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(A13),A13,TEXT(COUNT(A13:A),"#,##0")&" matching balance entr"&IF(COUNT(A13:A)=1,"y","ies")))`,
    );
  sheet
    .getRange("F10")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(A13),A13,IF(COUNT(A13:A)=0,"",AVERAGE(F13:F))))`,
    );
  sheet
    .getRange("A8")
    .setFormula(
      `=IF(${state}="missing-frequency","Select a frequency to see balance history.",IF(${state}="none","Select criteria to see balance history.",IF(${state}="missing-custom-dates","Enter both custom dates.",IF(${state}="reversed-custom-dates","From must be on or before To.",IF(ISERROR(A13),"Results unavailable. Check the results table.",IF(COUNT(A13:A)=0,"No matching balance entries.",""))))))`,
    );
  const ref = (field: string) => `COLUMN_REF("balance-history","${field}")`;
  sheet
    .getRange("A13")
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
  sheet.autoResizeRows(8, 1);
}

function balanceHistoryTrackerHelperFormulas_(): string[] {
  const report = "'Balance History Tracker'!";
  return [
    `=IF(${report}B7="","missing-frequency",IF(AND(${report}B4="",${report}B5="",${report}D5="",${report}F5="",${report}B6=""),"none",IF(AND(${report}B4="Custom",OR(${report}D4="",${report}F4="")),"missing-custom-dates",IF(AND(${report}B4="Custom",${report}D4>${report}F4),"reversed-custom-dates","ready"))))`,
    "=TODAY()",
    ...reportDateBoundaryFormulas_(
      "Balance History Tracker",
      "$B$2",
      "$B$3",
      "$B$4",
      "$D$4",
      "$F$4",
    ),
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
    ["D2", choices("class")],
    ["E2", choices("type")],
    ["F2", choices("institution")],
    ["G2", `=IF(COUNTIFS(${date},"<>",${id},"<>")=0,"",CHOOSECOLS(${accountPairs.slice(1)},1))`],
    ["H2", `=IF(COUNTIFS(${date},"<>",${id},"<>")=0,"",CHOOSECOLS(${accountPairs.slice(1)},2))`],
    [
      "B6",
      `=IF('Balance History Tracker'!B5="","",XLOOKUP('Balance History Tracker'!B5,G2:G,H2:H,"",0))`,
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
  return `=LET(state,'Calc:Balance History Tracker'!$B$2,from,'Calc:Balance History Tracker'!$B$4,to,'Calc:Balance History Tracker'!$B$5,selectedAccount,'Calc:Balance History Tracker'!$B$6,selectedClass,'Balance History Tracker'!$D$5,selectedType,'Balance History Tracker'!$F$5,selectedInstitution,'Balance History Tracker'!$B$6,frequency,'Balance History Tracker'!$B$7,IF(state<>"ready","",LET(dates,${dates},account,${accounts},institution,${institutions},class,${classes},type,${types},balance,${balances},accountId,${accountIds},time,${times},month,${months},quarter,${quarters},year,${years},week,${weeks},source,HSTACK(dates,account,institution,class,type,balance,accountId,time,ARRAYFORMULA(ROW(dates)),month,quarter,year,week),mask,MAP(dates,class,type,institution,accountId,LAMBDA(date,cls,typ,inst,id,N(AND(date<>"",IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to)),IF(selectedClass="",TRUE,LOWER(cls)=LOWER(selectedClass)),IF(selectedType="",TRUE,LOWER(typ)=LOWER(selectedType)),IF(selectedInstitution="",TRUE,LOWER(inst)=LOWER(selectedInstitution)),IF('Balance History Tracker'!$B$5="",TRUE,AND(selectedAccount<>"",id=selectedAccount)))))),matches,SUM(mask),IF(matches=0,"",LET(matched,FILTER(source,mask),sorted,SORT(matched,7,TRUE,1,FALSE,8,FALSE,9,TRUE),periodIndex,SWITCH(frequency,"Daily",1,"Weekly",13,"Monthly",10,"Quarterly",11,"Annually",12),positions,SEQUENCE(ROWS(sorted)),keep,MAP(positions,LAMBDA(position,IF(position=1,1,N(OR(INDEX(sorted,position,7)<>INDEX(sorted,MAX(1,position-1),7),INDEX(sorted,position,periodIndex)<>INDEX(sorted,MAX(1,position-1),periodIndex)))))),selected,FILTER(sorted,keep),ordered,SORT(selected,1,FALSE,9,TRUE),CHOOSECOLS(ordered,1,2,3,4,5,6))))))`;
}
