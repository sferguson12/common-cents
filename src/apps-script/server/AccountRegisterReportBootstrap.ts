// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installAccountRegisterReport_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const report = definition.reports?.find((item) => item.id === "account-register");
  if (!report) return;
  const reportCreated = plan.createdTabs.includes(report.id);
  const helper = report.internalSheets.find((sheet) => sheet.id === "calc-account-register");
  if (!helper) return;
  const helperCreated = plan.createdTabs.includes(helper.id);
  if (!reportCreated && !helperCreated) return;
  const calc = plan.sheets[helper.id]!;
  const accounts = plan.sheets.accounts!;
  const accountsDefinition = definition.tabs.find((tab) => tab.id === "accounts")!;
  const layout = plan.sheets[TAB_LAYOUT_ID]!;
  const accountColumn = resolveColumnNumber_(accountsDefinition, accounts, layout, "sortedAccount");
  const accountRange = accounts.getRange(
    `${columnNumberToLetters_(accountColumn)}2:${columnNumberToLetters_(accountColumn)}`,
  );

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
    calc.getRange("A2:B12").setValues([
      ["Criteria state", ""],
      ["Today", ""],
      ["Effective From", ""],
      ["Effective To", ""],
      ["Selected Account ID", ""],
      ["Account Class", ""],
      ["Starting Balance Date", ""],
      ["Starting Balance", ""],
      ["Calculation state", ""],
      ["Status", ""],
      ["Oldest matching transaction date", ""],
    ]);
    accountRegisterHelperFormulas_().forEach((formula, index) =>
      calc.getRange(`B${index + 2}`).setFormula(formula),
    );
  }

  if (!reportCreated) return;
  const sheet = plan.sheets[report.id]!;
  const transactions = plan.sheets.transactions!;
  const resultStartRow = report.dataRows!.start;
  const requiredRows = Math.max(5000, transactions.getMaxRows() - 1) + resultStartRow - 1;
  if (sheet.getMaxRows() < requiredRows)
    sheet.insertRowsAfter(sheet.getMaxRows(), requiredRows - sheet.getMaxRows());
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

  const dateFormat = report.columns.find((column) => column.id === "date")!.numberFormat!;
  const amountFormat = report.columns.find((column) => column.id === "amount")!.numberFormat!;
  sheet.getRange("A1:F1").merge();
  sheet.getRange("A2:F2").merge();
  sheet
    .getRange("A1")
    .setFormula(
      '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
    );
  sheet.getRange("A2").setValue("Account Register");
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
  sheet.getRange("C5").setValue("Date order");
  sheet
    .getRange("B5")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(accountRange, true)
        .setAllowInvalid(false)
        .build(),
    )
    .setNumberFormat("@");
  sheet
    .getRange("D5")
    .setValue("Newest first")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Newest first", "Oldest first"])
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("B4:B5").setVerticalAlignment("middle");
  sheet.getRange("D4").setVerticalAlignment("middle");
  sheet.getRange("D5").setVerticalAlignment("middle");
  sheet.getRange("F4").setVerticalAlignment("middle");
  for (const cell of ["D4", "F4"]) {
    sheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build(),
      )
      .setNumberFormat(dateFormat);
  }
  sheet.getRange("A6:F6").merge();
  sheet.getRange("A6").setFormula("='Calc:Account Register'!$B$11");
  sheet.getRange("B7:C7").merge();
  sheet.getRange("A7").setValue("Date");
  sheet.getRange("B7").setValue("Description");
  sheet.getRange("D7").setValue("Category");
  sheet.getRange("E7").setValue("Amount");
  sheet.getRange("F7").setValue("Account Balance");
  sheet.getRange("A8:A").setNumberFormat(dateFormat).setHorizontalAlignment("left");
  sheet.getRange("B8:D").setHorizontalAlignment("left");
  sheet.getRange("E8:F").setNumberFormat(amountFormat).setHorizontalAlignment("right");

  const colors = definition.presentation.transactionColors;
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberGreaterThan(0)
      .setFontColor(colors.positiveAmountText)
      .setRanges([sheet.getRange("E8:E")])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setFontColor(colors.negativeAmountText)
      .setRanges([sheet.getRange("E8:E")])
      .build(),
  ]);

  const ref = (field: string) => `COLUMN_REF("transactions","${field}")`;
  sheet
    .getRange("A8")
    .setFormula(
      accountRegisterFormula_(
        ref("date"),
        ref("description"),
        ref("category"),
        ref("amount"),
        ref("accountId"),
      ),
    );
}

function accountRegisterHelperFormulas_(): string[] {
  const report = "'Account Register'!";
  const accountIds = 'COLUMN_REF("accounts","accountId")';
  const accountClasses = 'COLUMN_REF("accounts","class")';
  const transactionDates = 'COLUMN_REF("transactions","date")';
  const transactionAccountIds = 'COLUMN_REF("transactions","accountId")';
  const dates = 'COLUMN_REF("balance-history","date")';
  const times = 'COLUMN_REF("balance-history","time")';
  const balances = 'COLUMN_REF("balance-history","balance")';
  const balanceAccountIds = 'COLUMN_REF("balance-history","accountId")';
  const rows = `ARRAYFORMULA(ROW(${dates}))`;
  const openingValue = (column: string) => {
    const values = `COLUMN_REF("accounts","${column}")`;
    return `IF($B$6="","",LET(accountRow,MATCH($B$6,${accountIds},0),openingValues,${values},IF(ISBLANK(INDEX(openingValues,accountRow)),"",INDEX(openingValues,accountRow))))`;
  };
  const openingBeforeTransaction = (column: string) => {
    const openingDate = openingValue("openingBalanceDate");
    const value = openingValue(column);
    return `LET(openingDate,${openingDate},openingValue,${value},IF(OR(openingDate="",openingDate>=$B$12,openingValue=""),"",openingValue))`;
  };
  const startingBalance = (column: number) => {
    const openingField = column === 1 ? "openingBalanceDate" : "openingBalance";
    return `IF($B$2<>"ready","",IF($B$6="","",IF(${report}$B$4="All dates",${openingValue(openingField)},IF($B$12="","",LET(balanceDates,${dates},balanceTimes,${times},balanceAmounts,${balances},balanceAccountIds,${balanceAccountIds},sourceRows,HSTACK(balanceDates,balanceTimes,balanceAmounts,${rows}),mask,MAP(balanceDates,balanceAccountIds,LAMBDA(date,id,N(AND(date<>"",id=$B$6,date<$B$12)))),matches,SUM(mask),IF(matches=0,${openingBeforeTransaction(openingField)},INDEX(SORT(FILTER(sourceRows,mask),1,FALSE,2,FALSE,4,TRUE),1,${column})))))))`;
  };
  const boundedOldestTransaction = `LET(transactionDates,${transactionDates},transactionIds,${transactionAccountIds},mask,MAP(transactionDates,transactionIds,LAMBDA(date,id,N(AND(date<>"",id=$B$6,date>=$B$4,date<=$B$5)))),matches,SUM(mask),IF(matches=0,"",MIN(FILTER(transactionDates,mask))))`;
  const allDatesOldestTransaction = `LET(openingDate,${openingValue("openingBalanceDate")},transactionDates,${transactionDates},transactionIds,${transactionAccountIds},mask,MAP(transactionDates,transactionIds,LAMBDA(date,id,N(AND(date<>"",id=$B$6,openingDate<>"",date>openingDate)))),matches,SUM(mask),IF(OR(openingDate="",matches=0),"",MIN(FILTER(transactionDates,mask))))`;
  const allDatesActivityState = `LET(activityDates,${transactionDates},activityIds,${transactionAccountIds},activityCount,SUM(MAP(activityDates,activityIds,LAMBDA(date,id,N(AND(date<>"",id=$B$6))))),IF(ISERROR(activityCount),"calculation-error",IF(activityCount=0,"no-matching-transactions",IF(OR($B$8="",$B$9=""),"missing-opening-balance",IF($B$12="","no-matching-transactions",IF($B$7="","missing-account-class","ready"))))))`;
  return [
    `=IF(${report}$B$4="","missing-time-range",IF(AND(${report}$B$4="Custom",OR(${report}$D$4="",${report}$F$4="")),"missing-custom-dates",IF(AND(${report}$B$4="Custom",${report}$D$4>${report}$F$4),"reversed-custom-dates",IF(${report}$B$5="","missing-account","ready"))))`,
    "=TODAY()",
    ...reportDateBoundaryFormulas_("Account Register", "$B$2", "$B$3", "$B$4", "$D$4", "$F$4"),
    `=IF($B$2<>"ready","",XLOOKUP(${report}$B$5,COLUMN_REF("accounts","sortedAccount"),COLUMN_REF("accounts","sortedAccountId"),"",0))`,
    `=IF($B$6="","",XLOOKUP($B$6,${accountIds},${accountClasses},"",0))`,
    `=${startingBalance(1)}`,
    `=${startingBalance(3)}`,
    `=IF($B$2<>"ready",$B$2,IF(OR(ISERROR($B$6),ISERROR($B$7),ISERROR($B$8),ISERROR($B$9),ISERROR($B$12)),"calculation-error",IF($B$6="","missing-account",IF(${report}$B$4="All dates",${allDatesActivityState},IF($B$12="","no-matching-transactions",IF(OR($B$8="",$B$9=""),"missing-prior-balance",IF($B$7="","missing-account-class","ready")))))))`,
    `=IF($B$10="calculation-error","Results unavailable. Check the results table and Calc:Account Register.",IF($B$10="missing-time-range","Select a time range.",IF($B$10="missing-custom-dates","Enter both custom dates.",IF($B$10="reversed-custom-dates","From must be on or before To.",IF($B$10="missing-account","Select an account.",IF($B$10="no-matching-transactions","No matching transactions.",IF($B$10="missing-opening-balance","Error: Account opening balance or date is missing.",IF($B$10="missing-prior-balance","Error: No balance recorded before "&TEXT($B$12,"m/d/yyyy")&".",IF($B$10="missing-account-class","Account class unavailable.",IF(ISERROR(${report}$A$8),"Results unavailable. Check the results table and Calc:Account Register.",IF(${report}$B$4="All dates","Account opening balance as of "&TEXT($B$8,"m/d/yyyy")&".","Starting balance from "&TEXT($B$8,"m/d/yyyy")&".")))))))))))`,
    `=IF($B$2<>"ready","",IF($B$6="","",IF(${report}$B$4="All dates",${allDatesOldestTransaction},${boundedOldestTransaction})))`,
  ];
}

function accountRegisterFormula_(
  dates: string,
  descriptions: string,
  categories: string,
  amounts: string,
  accountIds: string,
): string {
  return `=LET(state,'Calc:Account Register'!$B$10,from,'Calc:Account Register'!$B$4,to,'Calc:Account Register'!$B$5,selectedId,'Calc:Account Register'!$B$6,selectedClass,'Calc:Account Register'!$B$7,startDate,'Calc:Account Register'!$B$8,startBalance,'Calc:Account Register'!$B$9,dateOrder,'Account Register'!$D$5,allDates,'Account Register'!$B$4="All dates",IF(state<>"ready","",LET(dates,${dates},description,${descriptions},category,${categories},amount,${amounts},accountId,${accountIds},visibleDescription,ARRAYFORMULA(IF(description="","",description)),visibleCategory,ARRAYFORMULA(IF(category="","",category)),source,HSTACK(dates,visibleDescription,visibleCategory,amount,ARRAYFORMULA(ROW(dates))),mask,MAP(dates,accountId,LAMBDA(date,id,N(AND(date<>"",id=selectedId,IF(allDates,date>startDate,AND(date>=from,date<=to)))))),matches,SUM(mask),IF(matches=0,"",LET(ordered,SORT(FILTER(source,mask),1,TRUE,5,TRUE),deltas,IF(selectedClass="Asset",CHOOSECOLS(ordered,4),-CHOOSECOLS(ordered,4)),balances,SCAN(startBalance,deltas,LAMBDA(balance,change,balance+change)),completed,HSTACK(ordered,balances),displayed,IF(OR(dateOrder="",dateOrder="Newest first"),SORT(completed,1,FALSE,5,TRUE),completed),HSTACK(CHOOSECOLS(displayed,1,2),ARRAYFORMULA(IF(CHOOSECOLS(displayed,1)<>"","","")),CHOOSECOLS(displayed,3,4,6)))))))`;
}
