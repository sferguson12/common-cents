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
const TRANSACTION_TRACKER_HEADER_ROWS = 9;
const TRANSACTION_TRACKER_DATE_FORMAT = "m/d/yyyy";
const TRANSACTION_TRACKER_CURRENCY_FORMAT = "$#,##0.00;-$#,##0.00";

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
    const categoriesSheet = plan.sheets.categories!;
    if (calculationSheet.getMaxRows() < categoriesSheet.getMaxRows()) {
      calculationSheet.insertRowsAfter(
        calculationSheet.getMaxRows(),
        categoriesSheet.getMaxRows() - calculationSheet.getMaxRows(),
      );
    }
    calculationSheet.getRange("A1:B6").setValues([
      ["Calculation", "Value"],
      ["Criteria state", ""],
      ["Today", ""],
      ["Effective From", ""],
      ["Effective To", ""],
      ["Selected Account ID", ""],
    ]);
    const helperFormulas = transactionTrackerHelperFormulas_();
    for (const [index, helperFormula] of helperFormulas.entries()) {
      calculationSheet.getRange(`B${index + 2}`).setFormula(helperFormula);
    }
    calculationSheet
      .getRange("B6")
      .setFormula(
        `=IF('Transaction Tracker'!H3="","",XLOOKUP('Transaction Tracker'!H3,G2:G,H2:H,"",0))`,
      );
    for (const [column, formula] of transactionTrackerOptionFormulas_().entries()) {
      calculationSheet.getRange(`${["D", "E", "F", "G", "I"][column]}1`).setFormula(formula);
    }
    calculationSheet
      .getRange(1, 1, calculationSheet.getMaxRows(), calculationSheet.getMaxColumns())
      .setFontFamily(definition.presentation.fontFamily)
      .setFontSize(definition.presentation.fontSize)
      .setFontColor(definition.presentation.textColor);
    for (const headerRange of ["A1:B1", "D1:I1"]) {
      calculationSheet
        .getRange(headerRange)
        .setBackground(definition.presentation.headerBackground)
        .setFontSize(11)
        .setVerticalAlignment("middle")
        .setHorizontalAlignment("left")
        .setFontColor(definition.presentation.headerTextColor)
        .setFontWeight("bold")
        .setWrap(true);
    }
  }

  if (!reportCreated) return;
  const reportSheet = plan.sheets[report.id]!;
  const transactionsSheet = plan.sheets.transactions!;
  const headerRows = TRANSACTION_TRACKER_HEADER_ROWS;
  const helpRow = 6;
  const resultHeaderRow = headerRows;
  const resultStartRow = resultHeaderRow + 1;
  const resultHeaderRange = `A${resultHeaderRow}:I${resultHeaderRow}`;
  const resultBandingRange = `A${resultHeaderRow}:I`;
  const requiredRows = Math.max(5000, transactionsSheet.getMaxRows() - 1) + headerRows;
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
    range("transactions", "accountId"),
    "'Transaction Tracker'!B3",
    "'Transaction Tracker'!D3",
    "'Transaction Tracker'!F3",
    "'Calc:Transaction Tracker'!B6",
    "'Transaction Tracker'!H3",
    "'Transaction Tracker'!H5",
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
    reportSheet.getRange(cell).setNumberFormat(TRANSACTION_TRACKER_DATE_FORMAT);
  }
  const filters = [
    ["A3", "B3", "Group", "D"],
    ["C3", "D3", "Category", "E"],
    ["E3", "F3", "Institution", "F"],
    ["G3", "H3:I3", "Account", "G"],
  ];
  reportSheet.getRange("H3:I3").merge();
  for (const [label, cell, value, column] of filters) {
    reportSheet.getRange(label).setValue(value);
    reportSheet.getRange(cell).setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(calculationSheet.getRange(`${column}2:${column}`), true)
        .setAllowInvalid(false)
        .build(),
    );
  }
  reportSheet.getRange("A4").setValue("Description");
  reportSheet.getRange("C4").setValue("Note");
  reportSheet.getRange("G4").setValue("Has Note");
  reportSheet.getRange("A5").setValue("Amount >=");
  reportSheet.getRange("C5").setValue("Amount <=");
  reportSheet.getRange("G5").setValue("Tag");
  reportSheet.getRange("H5:I5").merge();
  reportSheet.getRange("H5:I5").setNumberFormat("@");
  reportSheet
    .getRange("H5:I5")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(calculationSheet.getRange("I2:I"), true)
        .setAllowInvalid(false)
        .build(),
    );
  reportSheet.getRange("D4:F4").merge();
  reportSheet.getRange("B4").setNumberFormat("@");
  reportSheet.getRange("D4:F4").setNumberFormat("@");
  reportSheet
    .getRange("H4")
    .setDataValidation(
      SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build(),
    );
  reportSheet.getRange("H4").setValue(false).setHorizontalAlignment("center");
  for (const cell of ["B5", "D5"]) {
    reportSheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation()
          .requireFormulaSatisfied(`=OR(${cell}="",ISNUMBER(${cell}))`)
          .setAllowInvalid(false)
          .build(),
      );
    reportSheet.getRange(cell).setNumberFormat(TRANSACTION_TRACKER_CURRENCY_FORMAT);
  }
  reportSheet
    .getRange(`A${helpRow}`)
    .setValue(
      "Choose any criteria. For Custom, enter both dates. Amount bounds use signed dollars. Add rows at the bottom if results exceed the available grid.",
    );
  reportSheet.getRange("A7:F7").merge();
  reportSheet.getRange("A8:F8").merge();
  reportSheet.getRange("G7").setValue("Total Amount");
  const state = "'Calc:Transaction Tracker'!$B$2";
  const from = "'Calc:Transaction Tracker'!$B$4";
  const to = "'Calc:Transaction Tracker'!$B$5";
  reportSheet
    .getRange("A7")
    .setFormula(
      `=IF(${state}<>"ready","",IF(AND(${from}="",${to}=""),"All dates",TEXT(${from},"${TRANSACTION_TRACKER_DATE_FORMAT}")&" through "&TEXT(${to},"${TRANSACTION_TRACKER_DATE_FORMAT}")))`,
    );
  reportSheet
    .getRange("A8")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(A${resultStartRow}),A${resultStartRow},TEXT(COUNT(A${resultStartRow}:A),"#,##0")&IF(COUNT(A${resultStartRow}:A)=1," matching transaction"," matching transactions")))`,
    );
  reportSheet
    .getRange("G8")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(A${resultStartRow}),A${resultStartRow},SUM(G${resultStartRow}:G)))`,
    );
  reportSheet.getRange(resultHeaderRange).setValues([TRANSACTION_TRACKER_HEADERS]);
  reportSheet.getRange(`A${resultStartRow}`).setFormula(formula);
  reportSheet.getRange(`A${resultStartRow}:A`).setNumberFormat(TRANSACTION_TRACKER_DATE_FORMAT);
  reportSheet.getRange(`G${resultStartRow}:G`).setNumberFormat(TRANSACTION_TRACKER_CURRENCY_FORMAT);
  reportSheet.setColumnWidth(1, 100);
  reportSheet.setColumnWidth(2, 300);
  reportSheet.setColumnWidth(3, 150);
  reportSheet.setColumnWidth(4, 150);
  reportSheet.setColumnWidth(5, 200);
  reportSheet.setColumnWidth(6, 200);
  reportSheet.setColumnWidth(7, 110);
  reportSheet.setColumnWidth(8, 150);
  reportSheet.setColumnWidth(9, 250);
  reportSheet.setFrozenRows(headerRows);
  reportSheet.setHiddenGridlines(false);
  reportSheet
    .getRange(resultBandingRange)
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false)
    .setHeaderRowColor(definition.presentation.headerBackground)
    .setFirstRowColor(definition.presentation.rowColors[0])
    .setSecondRowColor(definition.presentation.rowColors[1]);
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
    .getRange(resultHeaderRange)
    .setBackground(definition.presentation.headerBackground)
    .setFontSize(11)
    .setVerticalAlignment("middle")
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  reportSheet
    .getRange("A7:I8")
    .setBackground(definition.presentation.headerBackground)
    .setFontSize(11)
    .setVerticalAlignment("middle")
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  const amountRange = reportSheet.getRange(`G${resultStartRow}:G`);
  reportSheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberGreaterThan(0)
      .setFontColor(definition.presentation.transactionColors.positiveAmountText)
      .setRanges([amountRange])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setFontColor(definition.presentation.transactionColors.negativeAmountText)
      .setRanges([amountRange])
      .build(),
  ]);
  reportSheet.getRange("A7:F8").setHorizontalAlignment("center");
  reportSheet.getRange("G8").setHorizontalAlignment("right");
  reportSheet.getRange("G8").setNumberFormat(TRANSACTION_TRACKER_CURRENCY_FORMAT);
  for (const cell of [
    "A2",
    "C2",
    "E2",
    "G2",
    "A3",
    "C3",
    "E3",
    "G3",
    "A4",
    "C4",
    "G4",
    "A5",
    "C5",
    "G5",
  ]) {
    reportSheet
      .getRange(cell)
      .setBackground(definition.presentation.headerBackground)
      .setFontSize(11)
      .setVerticalAlignment("middle")
      .setFontColor(definition.presentation.headerTextColor)
      .setFontWeight("bold");
  }
  for (const row of [1, 2, 3, 4, 5]) reportSheet.setRowHeight(row, 30);
  for (const row of [7, 8]) reportSheet.setRowHeight(row, 30);
  reportSheet.getRange("A1:I5").setVerticalAlignment("middle");
  for (const cell of [
    "B2",
    "D2",
    "F2",
    "H2",
    "B3",
    "D3",
    "F3",
    "H3:I3",
    "B4",
    "D4:F4",
    "H4",
    "B5",
    "D5",
    "H5:I5",
  ]) {
    reportSheet.getRange(cell).setBackground("#DCFCE7");
  }
}

function transactionTrackerHelperFormulas_(): string[] {
  const report = "'Transaction Tracker'!";
  const today = "$B$3";
  return [
    `=IF(${report}B2="Custom",IF(OR(${report}D2="",${report}F2=""),"missing-custom-dates",IF(${report}D2>${report}F2,"reversed-custom-dates",IF(AND(ISNUMBER(${report}B5),ISNUMBER(${report}D5),${report}B5>${report}D5),"reversed-amount-bounds",IF(AND(${report}B2="",${report}B3="",${report}D3="",${report}F3="",${report}H3="",${report}H5="",LEN(${report}B4)=0,LEN(${report}D4)=0,${report}H4<>TRUE,NOT(ISNUMBER(${report}B5)),NOT(ISNUMBER(${report}D5))),"none","ready")))),IF(AND(ISNUMBER(${report}B5),ISNUMBER(${report}D5),${report}B5>${report}D5),"reversed-amount-bounds",IF(AND(${report}B2="",${report}B3="",${report}D3="",${report}F3="",${report}H3="",${report}H5="",LEN(${report}B4)=0,LEN(${report}D4)=0,${report}H4<>TRUE,NOT(ISNUMBER(${report}B5)),NOT(ISNUMBER(${report}D5))),"none","ready")))`,
    "=TODAY()",
    `=IF(OR($B$2<>"ready",${report}B2=""),"",SWITCH(${report}$B$2,"Last 12 months",EDATE(${today},-12)+1,"Last month",EOMONTH(${today},-2)+1,"Last quarter",EOMONTH(${today},-3-MOD(MONTH(${today})-1,3))+1,"Last year",DATE(YEAR(${today})-1,1,1),"This month",EOMONTH(${today},-1)+1,"This quarter",DATE(YEAR(${today}),3*INT((MONTH(${today})-1)/3)+1,1),"This year",DATE(YEAR(${today}),1,1),"Custom",${report}$D$2,"All dates",""))`,
    `=IF(OR($B$2<>"ready",${report}B2=""),"",SWITCH(${report}$B$2,"Last 12 months",${today},"Last month",EOMONTH(${today},-1),"Last quarter",EOMONTH(${today},-1-MOD(MONTH(${today})-1,3)),"Last year",DATE(YEAR(${today})-1,12,31),"This month",EOMONTH(${today},0),"This quarter",EOMONTH(DATE(YEAR(${today}),3*INT((MONTH(${today})-1)/3)+1,1),2),"This year",DATE(YEAR(${today}),12,31),"Custom",${report}$F$2,"All dates",""))`,
  ];
}

function transactionTrackerOptionFormulas_(): string[] {
  const categories = 'COLUMN_REF("categories","category")';
  const groups = 'COLUMN_REF("categories","group")';
  const dates = 'COLUMN_REF("transactions","date")';
  const institution = 'COLUMN_REF("transactions","institution")';
  const ids = 'COLUMN_REF("transactions","accountId")';
  const accounts = 'COLUMN_REF("transactions","account")';
  return [
    `=LET(category,${categories},group,${groups},IF(COUNTIFS(category,"<>",group,"<>")=0,VSTACK("Group",""),LET(values,FILTER(group,(category<>"")*(group<>"")),choices,UNIQUE(ARRAYFORMULA(LOWER(values))),VSTACK("Group",SORT(MAP(choices,LAMBDA(value,XLOOKUP(value,ARRAYFORMULA(LOWER(values)),values,"",0))))))))`,
    `=LET(category,${categories},IF(COUNTIF(category,"<>")=0,VSTACK("Category",""),VSTACK("Category",SORT(UNIQUE(FILTER(category,category<>""))))))`,
    `=LET(date,${dates},inst,${institution},IF(COUNTIFS(date,"<>",inst,"<>")=0,VSTACK("Institution",""),LET(values,FILTER(inst,(date<>"")*(inst<>"")),choices,UNIQUE(ARRAYFORMULA(LOWER(values))),VSTACK("Institution",SORT(MAP(choices,LAMBDA(value,XLOOKUP(value,ARRAYFORMULA(LOWER(values)),values,"",0))))))))`,
    `=LET(date,${dates},id,${ids},account,${accounts},inst,${institution},IF(COUNTIFS(date,"<>",id,"<>")=0,VSTACK(HSTACK("Account","Account ID"),HSTACK("","")),LET(values,FILTER(HSTACK(id,account,inst),(date<>"")*(id<>"")),keys,UNIQUE(CHOOSECOLS(values,1)),labels,MAP(keys,LAMBDA(key,LET(name,XLOOKUP(key,CHOOSECOLS(values,1),CHOOSECOLS(values,2),"",0),bank,XLOOKUP(key,CHOOSECOLS(values,1),CHOOSECOLS(values,3),"",0),IF(name="",bank,IF(bank="",name,name&" — "&bank))))),VSTACK(HSTACK("Account","Account ID"),SORT(HSTACK(labels,keys),1,TRUE)))))`,
    `=LET(source,COLUMN_REF("transactions","tags"),IF(COUNTIF(source,"<>")=0,VSTACK("Tag",""),LET(cells,FILTER(source,source<>""),tokens,TOCOL(ARRAYFORMULA(SPLIT("x"&REGEXREPLACE(cells,",",",x"),",",FALSE,FALSE)),1),values,ARRAYFORMULA(REGEXREPLACE(tokens,"^x","")),trimmed,ARRAYFORMULA(REGEXREPLACE(REGEXREPLACE(values,"^ +","")," +$","")),nonemptyCount,COUNTIF(trimmed,"<>"),IF(nonemptyCount=0,VSTACK("Tag",""),LET(nonblank,FILTER(trimmed,trimmed<>""),keys,UNIQUE(ARRAYFORMULA(LOWER(nonblank))),VSTACK("Tag",SORT(MAP(keys,LAMBDA(key,XLOOKUP(key,ARRAYFORMULA(LOWER(nonblank)),nonblank,"",0))))))))))`,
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
  accountIds: string,
  selectedGroup: string,
  selectedCategory: string,
  selectedInstitution: string,
  selectedAccountId: string,
  selectedAccount: string,
  selectedTag: string,
): string {
  const normalizedTags = 'LOWER(REGEXREPLACE(","&tagValue&",",", *,",","))';
  return (
    `=LET(state,'Calc:Transaction Tracker'!$B$2,from,'Calc:Transaction Tracker'!$B$4,to,'Calc:Transaction Tracker'!$B$5,order,IF($H$2="Oldest first",1,FALSE),` +
    `IF(state="none",${transactionTrackerPrompt_("Select criteria to see transactions.")},IF(state="missing-custom-dates",${transactionTrackerPrompt_("Enter both custom dates.")},IF(state="reversed-custom-dates",${transactionTrackerPrompt_("From must be on or before To.")},IF(state="reversed-amount-bounds",${transactionTrackerPrompt_("Lower amount must be less than or equal to upper amount.")},` +
    `LET(dates,${dates},desc,${descriptions},note,${notes},storedCategory,${categories},amount,${amounts},tag,${tags},account,${accounts},inst,${institutions},categoryNames,${categoryNames},groups,${groups},accountIds,${accountIds},selectedGroup,${selectedGroup},selectedCategory,${selectedCategory},selectedInstitution,${selectedInstitution},selectedAccountId,${selectedAccountId},selectedAccount,${selectedAccount},selectedTag,${selectedTag},` +
    `groupCategories,IF(OR(selectedGroup="",SUMPRODUCT((categoryNames<>"")*(ARRAYFORMULA(LOWER(groups))=LOWER(selectedGroup)))=0),"",FILTER(categoryNames,(categoryNames<>"")*(ARRAYFORMULA(LOWER(groups))=LOWER(selectedGroup)))),source,${transactionTrackerSourceBinding_()},mask,MAP(dates,desc,note,amount,storedCategory,inst,accountIds,tag,LAMBDA(date,description,noteValue,amountValue,category,institution,accountId,tagValue,N(AND(date<>"",IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to)),IF(selectedGroup="",TRUE,AND(category<>"",SUMPRODUCT(ARRAYFORMULA(LOWER(groupCategories))=LOWER(category))>0)),IF(selectedCategory="",TRUE,LOWER(category)=LOWER(selectedCategory)),IF(selectedInstitution="",TRUE,LOWER(institution)=LOWER(selectedInstitution)),IF(selectedAccount="",TRUE,AND(selectedAccountId<>"",accountId=selectedAccountId)),IF(selectedTag="",TRUE,LEN(SUBSTITUTE(${normalizedTags},","&LOWER(selectedTag)&",",""))<LEN(${normalizedTags})),IF($B$4="",TRUE,LEN(SUBSTITUTE(LOWER(description),LOWER($B$4),""))<LEN(LOWER(description))),IF($D$4="",TRUE,LEN(SUBSTITUTE(LOWER(noteValue),LOWER($D$4),""))<LEN(LOWER(noteValue))),IF($H$4=TRUE,LEN(noteValue)>0,TRUE),IF(ISNUMBER($B$5),amountValue>=$B$5,TRUE),IF(ISNUMBER($D$5),amountValue<=$D$5,TRUE))))),matches,SUM(mask),` +
    `IF(matches=0,${transactionTrackerPrompt_("No matching transactions.")},LET(matched,FILTER(source,mask),${transactionTrackerResultProjection_("categoryNames", "groups")}))))))))`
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
    `resolved,MAP(stored,LAMBDA(value,IF(value="","",XLOOKUP(LOWER(value),ARRAYFORMULA(LOWER(${categoryNames})),${categoryNames},value,0)))),` +
    `group,MAP(stored,LAMBDA(value,IF(value="","",XLOOKUP(LOWER(value),ARRAYFORMULA(LOWER(${categoryNames})),${groups},"",0)))),` +
    `CHOOSECOLS(SORT(HSTACK(d,desc,group,resolved,inst,account,amount,tag,note,sourceRow),1,order,10,TRUE),1,2,3,4,5,6,7,8,9))`
  );
}
