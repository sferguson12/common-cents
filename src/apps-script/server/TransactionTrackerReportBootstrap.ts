const TRANSACTION_TRACKER_CURRENCY_FORMAT = "$#,##0.00;-$#,##0.00";

// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installTransactionTrackerReport_(
  definition: WorkbookDefinition,
  plan: WorkbookPlan,
): void {
  const report = definition.reports?.find((item) => item.id === "transaction-tracker");
  if (!report) return;
  const dateFormat = report.columns.find((column) => column.id === "date")!.numberFormat!;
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
    installSheetPresentation_(
      calculationSheet,
      report.internalSheets.find((sheet) => sheet.id === calculationId)!.columns,
      {
        ...definition.presentation,
        ...report.internalSheets.find((sheet) => sheet.id === calculationId)!.presentation,
      },
      {
        rows: calculationSheet.getMaxRows(),
        headerRow: report.internalSheets.find((sheet) => sheet.id === calculationId)!.headerRow,
        hiddenColumns: report.internalSheets.find((sheet) => sheet.id === calculationId)!
          .hiddenColumns,
      },
    );
    calculationSheet.getRange("A2:B6").setValues([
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
        `=IF('Transaction Tracker'!I6="","",XLOOKUP('Transaction Tracker'!I6,G2:G,H2:H,"",0))`,
      );
    for (const [column, formula] of transactionTrackerOptionFormulas_().entries()) {
      calculationSheet.getRange(`${["D", "E", "F", "G", "I"][column]}2`).setFormula(formula);
    }
  }

  if (!reportCreated) return;
  const reportSheet = plan.sheets[report.id]!;
  const transactionsSheet = plan.sheets.transactions!;
  const helpRow = 9;
  const resultStartRow = report.dataRows!.start;
  const requiredRows = Math.max(5000, transactionsSheet.getMaxRows() - 1) + resultStartRow - 1;
  if (reportSheet.getMaxRows() < requiredRows) {
    reportSheet.insertRowsAfter(reportSheet.getMaxRows(), requiredRows - reportSheet.getMaxRows());
  }
  installSheetPresentation_(
    reportSheet,
    report.columns,
    { ...definition.presentation, ...report.presentation },
    {
      rows: reportSheet.getMaxRows(),
      headerRow: report.headerRow,
      dataRows: report.dataRows,
      hiddenColumns: report.hiddenColumns,
    },
  );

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
    "'Transaction Tracker'!C6",
    "'Transaction Tracker'!E6",
    "'Transaction Tracker'!G6",
    "'Calc:Transaction Tracker'!B6",
    "'Transaction Tracker'!I6",
    "'Transaction Tracker'!I8",
  );

  reportSheet.getRange("B2:J2").merge();
  reportSheet.getRange("B3:J3").merge();
  reportSheet
    .getRange("B2")
    .setFormula(
      '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
    );
  reportSheet.getRange("B3").setValue("Transaction Tracker");
  const logo = Utilities.newBlob(
    Utilities.base64Decode(LOGO_PNG_BASE64),
    "image/png",
    "common-cents-logo-small.png",
  );
  reportSheet
    .insertImage(logo, 10, 2, 192, 9)
    .setWidth(48)
    .setHeight(48)
    .setAltTextTitle("Common Cents logo")
    .setAltTextDescription("Common Cents logo");
  reportSheet.getRange("B5").setValue("Time range");
  reportSheet
    .getRange("C5")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(reportTimeRangeChoices_())
        .setAllowInvalid(false)
        .build(),
    );
  reportSheet.getRange("D5").setValue("From");
  reportSheet.getRange("F5").setValue("To");
  reportSheet.getRange("H5").setValue("Date order");
  reportSheet
    .getRange("I5")
    .setValue("Newest first")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Newest first", "Oldest first"])
        .setAllowInvalid(false)
        .build(),
    );
  for (const cell of ["E5", "G5"]) {
    reportSheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build(),
      );
    reportSheet.getRange(cell).setNumberFormat(dateFormat);
  }
  const filters = [
    ["B6", "C6", "Group", "D"],
    ["D6", "E6", "Category", "E"],
    ["F6", "G6", "Institution", "F"],
    ["H6", "I6:J6", "Account", "G"],
  ];
  reportSheet.getRange("I6:J6").merge();
  for (const [label, cell, value, column] of filters) {
    reportSheet.getRange(label).setValue(value);
    reportSheet.getRange(cell).setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(calculationSheet.getRange(`${column}2:${column}`), true)
        .setAllowInvalid(false)
        .build(),
    );
  }
  reportSheet.getRange("B7").setValue("Description");
  reportSheet.getRange("D7").setValue("Note");
  reportSheet.getRange("H7").setValue("Has Note");
  reportSheet.getRange("B8").setValue("Amount >=");
  reportSheet.getRange("D8").setValue("Amount <=");
  reportSheet.getRange("H8").setValue("Tag");
  reportSheet.getRange("I8:J8").merge();
  reportSheet.getRange("I8:J8").setNumberFormat("@");
  reportSheet
    .getRange("I8:J8")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(calculationSheet.getRange("I2:I"), true)
        .setAllowInvalid(false)
        .build(),
    );
  reportSheet.getRange("E7:G7").merge();
  reportSheet.getRange("C7").setNumberFormat("@");
  reportSheet.getRange("E7:G7").setNumberFormat("@");
  reportSheet
    .getRange("I7")
    .setDataValidation(
      SpreadsheetApp.newDataValidation().requireCheckbox().setAllowInvalid(false).build(),
    );
  reportSheet.getRange("I7").setValue(false).setHorizontalAlignment("center");
  for (const cell of ["C8", "E8"]) {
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
  reportSheet.getRange(`B${helpRow}:J${helpRow}`).merge();
  reportSheet
    .getRange(`B${helpRow}`)
    .setFormula(
      `=IF(C5="Custom","Choose any criteria. Enter both custom dates.","Choose any criteria.")`,
    );
  reportSheet.getRange("B10:G10").merge();
  reportSheet.getRange("B11:G11").merge();
  reportSheet.getRange("H10").setValue("Total Amount");
  const state = "'Calc:Transaction Tracker'!$B$2";
  const from = "'Calc:Transaction Tracker'!$B$4";
  const to = "'Calc:Transaction Tracker'!$B$5";
  reportSheet
    .getRange("B10")
    .setFormula(
      `=IF(${state}<>"ready","",IF(AND(${from}="",${to}=""),"All dates",TEXT(${from},"${dateFormat}")&" through "&TEXT(${to},"${dateFormat}")))`,
    );
  reportSheet
    .getRange("B11")
    .setFormula(`=IF(${state}="ready","",IF(ISERROR(B${resultStartRow}),B${resultStartRow},""))`);
  reportSheet
    .getRange("H11")
    .setFormula(
      `=IF(${state}<>"ready","",IF(ISERROR(B${resultStartRow}),B${resultStartRow},SUM(H${resultStartRow}:H)))`,
    );
  reportSheet.getRange(`B${resultStartRow}`).setFormula(formula);
  const amountRange = reportSheet.getRange(`H${resultStartRow}:H`);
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
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($B14="",$C14<>"")')
      .setFontColor("#6B7280")
      .setItalic(true)
      .setRanges([reportSheet.getRange("C14")])
      .build(),
  ]);
  reportSheet
    .getRange("B9:J9")
    .setFontColor("#6B7280")
    .setFontSize(9)
    .setFontWeight("normal")
    .setFontStyle("italic");
  reportSheet.getRange("B9:J9").setHorizontalAlignment("left").setVerticalAlignment("middle");
}

function transactionTrackerHelperFormulas_(): string[] {
  const report = "'Transaction Tracker'!";
  return [
    `=IF(${report}C5="Custom",IF(OR(${report}E5="",${report}G5=""),"missing-custom-dates",IF(${report}E5>${report}G5,"reversed-custom-dates",IF(AND(ISNUMBER(${report}C8),ISNUMBER(${report}E8),${report}C8>${report}E8),"reversed-amount-bounds",IF(AND(${report}C5="",${report}C6="",${report}E6="",${report}G6="",${report}I6="",${report}I8="",LEN(${report}C7)=0,LEN(${report}E7)=0,${report}I7<>TRUE,NOT(ISNUMBER(${report}C8)),NOT(ISNUMBER(${report}E8))),"none","ready")))),IF(AND(ISNUMBER(${report}C8),ISNUMBER(${report}E8),${report}C8>${report}E8),"reversed-amount-bounds",IF(AND(${report}C5="",${report}C6="",${report}E6="",${report}G6="",${report}I6="",${report}I8="",LEN(${report}C7)=0,LEN(${report}E7)=0,${report}I7<>TRUE,NOT(ISNUMBER(${report}C8)),NOT(ISNUMBER(${report}E8))),"none","ready")))`,
    "=TODAY()",
    ...reportDateBoundaryFormulas_("Transaction Tracker", "$B$2", "$B$3", "$C$5", "$E$5", "$G$5"),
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
    `=LET(category,${categories},group,${groups},IF(COUNTIFS(category,"<>",group,"<>")=0,"",LET(values,FILTER(group,(category<>"")*(group<>"")),choices,UNIQUE(ARRAYFORMULA(LOWER(values))),SORT(MAP(choices,LAMBDA(value,XLOOKUP(value,ARRAYFORMULA(LOWER(values)),values,"",0)))))))`,
    `=LET(category,${categories},IF(COUNTIF(category,"<>")=0,"",SORT(UNIQUE(FILTER(category,category<>"")))))`,
    `=LET(date,${dates},inst,${institution},IF(COUNTIFS(date,"<>",inst,"<>")=0,"",LET(values,FILTER(inst,(date<>"")*(inst<>"")),choices,UNIQUE(ARRAYFORMULA(LOWER(values))),SORT(MAP(choices,LAMBDA(value,XLOOKUP(value,ARRAYFORMULA(LOWER(values)),values,"",0)))))))`,
    `=LET(date,${dates},id,${ids},account,${accounts},inst,${institution},IF(COUNTIFS(date,"<>",id,"<>")=0,HSTACK("",""),LET(values,FILTER(HSTACK(id,account,inst),(date<>"")*(id<>"")),keys,UNIQUE(CHOOSECOLS(values,1)),labels,MAP(keys,LAMBDA(key,LET(name,XLOOKUP(key,CHOOSECOLS(values,1),CHOOSECOLS(values,2),"",0),bank,XLOOKUP(key,CHOOSECOLS(values,1),CHOOSECOLS(values,3),"",0),IF(name="",bank,IF(bank="",name,name&" — "&bank))))),SORT(HSTACK(labels,keys),1,TRUE))))`,
    `=LET(source,COLUMN_REF("transactions","tags"),IF(COUNTIF(source,"<>")=0,"",LET(cells,FILTER(source,source<>""),tokens,TOCOL(ARRAYFORMULA(SPLIT("x"&REGEXREPLACE(cells,",",",x"),",",FALSE,FALSE)),1),values,ARRAYFORMULA(REGEXREPLACE(tokens,"^x","")),trimmed,ARRAYFORMULA(REGEXREPLACE(REGEXREPLACE(values,"^ +","")," +$","")),nonemptyCount,COUNTIF(trimmed,"<>"),IF(nonemptyCount=0,"",LET(nonblank,FILTER(trimmed,trimmed<>""),keys,UNIQUE(ARRAYFORMULA(LOWER(nonblank))),SORT(MAP(keys,LAMBDA(key,XLOOKUP(key,ARRAYFORMULA(LOWER(nonblank)),nonblank,"",0)))))))))`,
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
    `=LET(state,'Calc:Transaction Tracker'!$B$2,from,'Calc:Transaction Tracker'!$B$4,to,'Calc:Transaction Tracker'!$B$5,order,IF($I$5="Oldest first",1,FALSE),` +
    `IF(state="none",${transactionTrackerPrompt_("Select criteria to see transactions.")},IF(state="missing-custom-dates",${transactionTrackerPrompt_("Enter both custom dates.")},IF(state="reversed-custom-dates",${transactionTrackerPrompt_("From must be on or before To.")},IF(state="reversed-amount-bounds",${transactionTrackerPrompt_("Lower amount must be less than or equal to upper amount.")},` +
    `LET(dates,${dates},desc,${descriptions},note,${notes},storedCategory,${categories},amount,${amounts},tag,${tags},account,${accounts},inst,${institutions},categoryNames,${categoryNames},groups,${groups},accountIds,${accountIds},selectedGroup,${selectedGroup},selectedCategory,${selectedCategory},selectedInstitution,${selectedInstitution},selectedAccountId,${selectedAccountId},selectedAccount,${selectedAccount},selectedTag,${selectedTag},` +
    `groupCategories,IF(OR(selectedGroup="",SUMPRODUCT((categoryNames<>"")*(ARRAYFORMULA(LOWER(groups))=LOWER(selectedGroup)))=0),"",FILTER(categoryNames,(categoryNames<>"")*(ARRAYFORMULA(LOWER(groups))=LOWER(selectedGroup)))),source,${transactionTrackerSourceBinding_()},mask,MAP(dates,desc,note,amount,storedCategory,inst,accountIds,tag,LAMBDA(date,description,noteValue,amountValue,category,institution,accountId,tagValue,N(AND(date<>"",IF(AND(from="",to=""),TRUE,AND(date>=from,date<=to)),IF(selectedGroup="",TRUE,AND(category<>"",SUMPRODUCT(ARRAYFORMULA(LOWER(groupCategories))=LOWER(category))>0)),IF(selectedCategory="",TRUE,LOWER(category)=LOWER(selectedCategory)),IF(selectedInstitution="",TRUE,LOWER(institution)=LOWER(selectedInstitution)),IF(selectedAccount="",TRUE,AND(selectedAccountId<>"",accountId=selectedAccountId)),IF(selectedTag="",TRUE,LEN(SUBSTITUTE(${normalizedTags},","&LOWER(selectedTag)&",",""))<LEN(${normalizedTags})),IF($C$7="",TRUE,LEN(SUBSTITUTE(LOWER(description),LOWER($C$7),""))<LEN(LOWER(description))),IF($E$7="",TRUE,LEN(SUBSTITUTE(LOWER(noteValue),LOWER($E$7),""))<LEN(LOWER(noteValue))),IF($I$7=TRUE,LEN(noteValue)>0,TRUE),IF(ISNUMBER($C$8),amountValue>=$C$8,TRUE),IF(ISNUMBER($E$8),amountValue<=$E$8,TRUE))))),matches,SUM(mask),` +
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
