// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installCategoryTrackerReport_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const report = definition.reports?.find((item) => item.id === "category-tracker");
  if (!report) return;
  const reportCreated = plan.createdTabs.includes(report.id);
  const helper = report.internalSheets.find((item) => item.id === "calc-category-tracker");
  if (!helper) return;
  const helperCreated = plan.createdTabs.includes(helper.id);
  if (!reportCreated && !helperCreated) return;

  const calc = plan.sheets[helper.id]!;
  if (helperCreated) {
    installSheetPresentation_(
      calc,
      helper.columns,
      { ...definition.presentation, ...helper.presentation },
      { rows: calc.getMaxRows(), headerRow: helper.headerRow, hiddenColumns: helper.hiddenColumns },
    );
    calc.getRange("A2:B5").setValues([
      ["Criteria state", ""],
      ["Today", ""],
      ["Effective From", ""],
      ["Effective To", ""],
    ]);
    const helperFormulas = categoryTrackerHelperFormulas_();
    helperFormulas.forEach((formula, index) => calc.getRange(`B${index + 2}`).setFormula(formula));
    for (const [cell, formula] of categoryTrackerChoiceFormulas_()) {
      calc.getRange(cell).setFormula(formula);
    }
  }

  if (!reportCreated) return;
  const sheet = plan.sheets[report.id]!;
  installSheetPresentation_(
    sheet,
    report.columns,
    { ...definition.presentation, ...report.presentation },
    { rows: sheet.getMaxRows(), headerRow: report.headerRow, dataRows: report.dataRows },
  );

  const bandings = [
    sheet.getRange("I10:L").applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false),
  ];
  bandings.forEach((banding) =>
    banding
      .setHeaderRowColor(definition.presentation.headerBackground)
      .setFirstRowColor(definition.presentation.rowColors[0])
      .setSecondRowColor(definition.presentation.rowColors[1]),
  );

  sheet.getRange("A1:K1").merge();
  sheet.getRange("A2:K2").merge();
  sheet
    .getRange("A1")
    .setFormula(
      '=UPPER(XLOOKUP("Application Name",ARRAYFORMULA(COLUMN_REF("settings","setting")),ARRAYFORMULA(COLUMN_REF("settings","value")),,0))',
    );
  sheet.getRange("A2").setValue("Category Tracker");
  const logo = Utilities.newBlob(
    Utilities.base64Decode(LOGO_PNG_BASE64),
    "image/png",
    "common-cents-logo-small.png",
  );
  sheet
    .insertImage(logo, 12, 1, 72, 9)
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
  sheet.getRange("E4").setValue("From");
  sheet.getRange("I4").setValue("To");
  for (const cell of ["F4", "J4"]) {
    sheet
      .getRange(cell)
      .setDataValidation(
        SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build(),
      )
      .setNumberFormat("m/d/yyyy");
  }
  sheet.getRange("A5").setValue("Income or Expense");
  sheet.getRange("B5").setValue("Expense");
  sheet
    .getRange("B5")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Income", "Expense"])
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("A6:C6").merge().setValue("Period totals");
  sheet.getRange("E6").setValue("Chart by");
  sheet.getRange("F6").setValue("Group");
  sheet
    .getRange("F6")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Group", "Category"])
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("I6").setValue("Group");
  sheet.getRange("I7").setValue("Category");
  sheet
    .getRange("J6")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(calc.getRange("E2:E"), true)
        .setAllowInvalid(false)
        .build(),
    );
  sheet
    .getRange("J7")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInRange(calc.getRange("D2:D"), true)
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("E7").setValue("Count");
  sheet.getRange("F7").setValue(25).setNumberFormat("0");
  sheet
    .getRange("F7")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["5", "10", "15", "20", "25"])
        .setAllowInvalid(false)
        .build(),
    );

  for (const range of ["B4:D4", "F4:H4", "J4:L4", "B5:D5", "F6:G6", "J6:L6", "J7:L7"]) {
    sheet.getRange(range).merge();
  }
  sheet.getRange("A7:C7").merge();
  sheet.getRange("A8:L8").merge();
  sheet.getRange("A9:B9").merge().setValue("Period total");
  sheet.getRange("I9:K9").merge().setValue("Selected total");
  sheet.getRange("I10:K10").merge().setValue("Description");

  const state = "'Calc:Category Tracker'!$B$2";
  const from = "'Calc:Category Tracker'!$B$4";
  const to = "'Calc:Category Tracker'!$B$5";
  sheet.getRange("A7").setFormula(categoryTrackerPeriodLabelFormula_(state, from, to));
  sheet.getRange("A8").setFormula(categoryTrackerSharedStatusFormula_(state));
  sheet
    .getRange("C9")
    .setFormula(`=IF(${state}<>"ready","",IF(ISERROR(A11),A11,IF(COUNT(C11:C)=0,"",SUM(C11:C))))`);
  sheet
    .getRange("L9")
    .setFormula(`=IF(${state}<>"ready","",IF(ISERROR(L11),L11,IF(COUNT(L11:L)=0,"",SUM(L11:L))))`);

  sheet.getRange("A10").setValue("Category");
  sheet.getRange("B10").setValue("Group");
  sheet.getRange("C10").setValue("Total");
  sheet.getRange("E10:G10").merge().setFormula(`=IF(OR(F6="",F7=""),"Pie chart",F6&" top "&F7)`);
  sheet.getRange("L10").setValue("Total");
  sheet
    .getRange("A11")
    .setFormula(
      `=IF(ISNUMBER('Calc:Category Tracker'!I2),FILTER('Calc:Category Tracker'!G2:I,ISNUMBER('Calc:Category Tracker'!I2:I)),"")`,
    );
  sheet
    .getRange("I11")
    .setFormula(
      `=IF(ISNUMBER('Calc:Category Tracker'!M2),FILTER('Calc:Category Tracker'!L2:L,ISNUMBER('Calc:Category Tracker'!M2:M)),"")`,
    );
  sheet
    .getRange("L11")
    .setFormula(
      `=IF(ISNUMBER('Calc:Category Tracker'!M2),FILTER('Calc:Category Tracker'!M2:M,ISNUMBER('Calc:Category Tracker'!M2:M)),"")`,
    );

  const chart = sheet
    .newChart()
    .addRange(calc.getRange("J2:K26"))
    .setNumHeaders(0)
    .setHiddenDimensionStrategy(Charts.ChartHiddenDimensionStrategy.SHOW_BOTH)
    .setPosition(11, 5, 0, 0)
    .setOption("width", 375)
    .setOption("height", 390)
    .setOption("sliceVisibilityThreshold", 0)
    .setOption("fontName", definition.presentation.fontFamily)
    .setOption("legend", {
      position: "right",
      textStyle: { fontName: definition.presentation.fontFamily },
    })
    .asPieChart()
    .build();
  sheet.insertChart(chart);
}

function categoryTrackerHelperFormulas_(): string[] {
  const report = "'Category Tracker'!";
  return [
    `=IF(${report}B4="","none",IF(AND(${report}B4="Custom",OR(${report}F4="",${report}J4="")),"missing-custom-dates",IF(AND(${report}B4="Custom",${report}F4>${report}J4),"reversed-custom-dates",IF(${report}B5="","missing-type","ready"))))`,
    "=TODAY()",
    ...reportDateBoundaryFormulas_("Category Tracker", "$B$2", "$B$3", "$B$4", "$F$4", "$J$4"),
  ];
}

function categoryTrackerChoiceFormulas_(): [string, string][] {
  const categories = 'ARRAYFORMULA(COLUMN_REF("categories","category"))';
  const groups = 'ARRAYFORMULA(COLUMN_REF("categories","group"))';
  const types = 'ARRAYFORMULA(COLUMN_REF("categories","type"))';
  const choices = `=LET(category,${categories},type,${types},selectedType,'Category Tracker'!$B$5,categoryMask,ARRAYFORMULA((category<>"")*(ARRAYFORMULA(LOWER(type))=LOWER(selectedType))),IF(selectedType="","",IF(SUM(categoryMask)=0,"",LET(valid,FILTER(category,categoryMask),keys,UNIQUE(ARRAYFORMULA(LOWER(valid))),SORT(MAP(keys,LAMBDA(key,INDEX(FILTER(valid,ARRAYFORMULA(LOWER(valid)=key)),1))))))))`;
  const groupChoices = `=LET(category,${categories},group,${groups},type,${types},selectedType,'Category Tracker'!$B$5,selectedCategory,'Category Tracker'!$J$7,groupMask,ARRAYFORMULA((category<>"")*(group<>"")*(ARRAYFORMULA(LOWER(type))=LOWER(selectedType))),IF(OR(selectedType="",COUNTIF(D2:D,"<>")=0),"",IF(selectedCategory<>"",LET(key,LOWER(selectedCategory),literalKey,SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(key,"~","~~"),"*","~*"),"?","~?"),position,IFNA(MATCH(literalKey,ARRAYFORMULA(LOWER(category)),0),0),IF(OR(position=0,LOWER(INDEX(type,MAX(1,position)))<>LOWER(selectedType),INDEX(group,MAX(1,position))=""),"",INDEX(group,position))),IF(SUM(groupMask)=0,"",LET(valid,FILTER(group,groupMask),keys,UNIQUE(ARRAYFORMULA(LOWER(valid))),SORT(MAP(keys,LAMBDA(key,INDEX(FILTER(valid,ARRAYFORMULA(LOWER(valid)=key)),1)))))))))`;
  return [
    ["D2", choices],
    ["E2", groupChoices],
    ["G2", categoryTrackerPeriodTotalsFormula_()],
    ["J2", categoryTrackerChartFormula_()],
    ["L2", categoryTrackerDescriptionFormula_()],
  ];
}

function categoryTrackerPeriodTotalsFormula_(): string {
  const dates = 'ARRAYFORMULA(COLUMN_REF("transactions","date"))';
  const categories = 'ARRAYFORMULA(COLUMN_REF("transactions","category"))';
  const amounts = 'ARRAYFORMULA(COLUMN_REF("transactions","amount"))';
  const categoryNames = 'ARRAYFORMULA(COLUMN_REF("categories","category"))';
  const groups = 'ARRAYFORMULA(COLUMN_REF("categories","group"))';
  const types = 'ARRAYFORMULA(COLUMN_REF("categories","type"))';
  return `=LET(state,$B$2,IF(state<>"ready","",LET(dates,${dates},transactionCategory,${categories},rawAmount,${amounts},amount,ARRAYFORMULA(IF(ISERROR(rawAmount),rawAmount,IF(ISNUMBER(rawAmount),rawAmount,IF(rawAmount="",0,VALUE(rawAmount))))),category,${categoryNames},group,${groups},type,${types},selectedType,'Category Tracker'!$B$5,from,$B$4,to,$B$5,eligibleMask,ARRAYFORMULA((category<>"")*(ARRAYFORMULA(LOWER(type))=LOWER(selectedType))),eligibleCount,SUM(eligibleMask),eligible,IF(eligibleCount=0,"",FILTER(ARRAYFORMULA(LOWER(category)),eligibleMask)),categoryMatch,IF(eligibleCount=0,0,${categoryTrackerCategoryMatchFormula_("transactionCategory", "eligible")}),mask,ARRAYFORMULA((dates<>"")*IF(AND(from="",to=""),1,(dates>=from)*(dates<=to))*categoryMatch),IF(SUM(mask)=0,"",LET(keys,UNIQUE(FILTER(ARRAYFORMULA(LOWER(transactionCategory)),mask>0)),totals,MAP(keys,LAMBDA(key,SUM(FILTER(amount,ARRAYFORMULA((mask>0)*(ARRAYFORMULA(LOWER(transactionCategory))=key)>0))))),names,MAP(keys,LAMBDA(key,INDEX(FILTER(category,ARRAYFORMULA((category<>"")*(ARRAYFORMULA(LOWER(category))=key)>0)),1))),groups,MAP(keys,LAMBDA(key,INDEX(FILTER(group,ARRAYFORMULA((category<>"")*(ARRAYFORMULA(LOWER(category))=key)>0)),1))),SORT(HSTACK(names,groups,totals),1,TRUE))))))`;
}

function categoryTrackerCategoryMatchFormula_(
  transactionCategories: string,
  eligible: string,
): string {
  return `MAP(${transactionCategories},LAMBDA(categoryValue,IF(ISERROR(categoryValue),categoryValue,LET(literalKey,SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(LOWER(categoryValue),"~","~~"),"*","~*"),"?","~?"),IFNA(MATCH(literalKey,${eligible},0),0)>0))))`;
}

function categoryTrackerChartFormula_(): string {
  return `=LET(state,$B$2,IF(state<>"ready",HSTACK("",""),IF(OR('Category Tracker'!F6="",'Category Tracker'!F7=""),HSTACK("",""),IF(ISERROR(G2),G2,IF(COUNT(I2:I)=0,HSTACK("",""),LET(categoryNames,FILTER(G2:G,G2:G<>""),groupNames,FILTER(H2:H,G2:G<>""),categoryTotals,FILTER(I2:I,G2:G<>""),level,'Category Tracker'!F6,ranked,IF(level="Category",SORT(HSTACK(categoryNames,ABS(categoryTotals)),2,FALSE,1,TRUE),LET(groupKeys,ARRAYFORMULA(LOWER(groupNames)),keys,UNIQUE(groupKeys),labels,MAP(keys,LAMBDA(key,IF(key="","Ungrouped",INDEX(FILTER(groupNames,groupKeys=key),1)))),totals,MAP(keys,LAMBDA(key,SUM(FILTER(categoryTotals,groupKeys=key)))),SORT(HSTACK(labels,ABS(totals)),2,FALSE,1,TRUE))),ARRAY_CONSTRAIN(ranked,VALUE('Category Tracker'!F7),2)))))))`;
}

function categoryTrackerDescriptionFormula_(): string {
  const dates = 'ARRAYFORMULA(COLUMN_REF("transactions","date"))';
  const transactionCategories = 'ARRAYFORMULA(COLUMN_REF("transactions","category"))';
  const amounts = 'ARRAYFORMULA(COLUMN_REF("transactions","amount"))';
  const descriptions = 'ARRAYFORMULA(COLUMN_REF("transactions","description"))';
  const categories = 'ARRAYFORMULA(COLUMN_REF("categories","category"))';
  const groups = 'ARRAYFORMULA(COLUMN_REF("categories","group"))';
  const types = 'ARRAYFORMULA(COLUMN_REF("categories","type"))';
  return `=LET(state,$B$2,IF(state<>"ready","",LET(dates,${dates},transactionCategory,${transactionCategories},rawAmount,${amounts},amount,ARRAYFORMULA(IF(ISERROR(rawAmount),rawAmount,IF(ISNUMBER(rawAmount),rawAmount,IF(rawAmount="",0,VALUE(rawAmount))))),description,${descriptions},category,${categories},group,${groups},type,${types},selectedType,'Category Tracker'!$B$5,selectedGroup,'Category Tracker'!$J$6,selectedCategory,'Category Tracker'!$J$7,from,$B$4,to,$B$5,hasCategory,IF(selectedCategory="",TRUE,SUMPRODUCT(N(EXACT(ARRAYFORMULA(LOWER('Calc:Category Tracker'!D2:D)),LOWER(selectedCategory))))>0),hasGroup,IF(selectedGroup="",TRUE,SUMPRODUCT(N(EXACT(ARRAYFORMULA(LOWER('Calc:Category Tracker'!E2:E)),LOWER(selectedGroup))))>0),IF(AND(selectedGroup="",selectedCategory=""),"",IF(OR(NOT(hasCategory),NOT(hasGroup)),"",LET(validCategory,FILTER(category,ARRAYFORMULA((category<>"")*(ARRAYFORMULA(LOWER(type))=LOWER(selectedType))*IF(selectedCategory="",TRUE,ARRAYFORMULA(LOWER(category))=LOWER(selectedCategory))*IF(selectedGroup="",TRUE,ARRAYFORMULA(LOWER(group))=LOWER(selectedGroup)))),eligible,ARRAYFORMULA(LOWER(validCategory)),categoryMatch,${categoryTrackerCategoryMatchFormula_("transactionCategory", "eligible")},mask,ARRAYFORMULA((dates<>"")*IF(AND(from="",to=""),1,(dates>=from)*(dates<=to))*categoryMatch),IF(SUM(mask)=0,"",LET(filteredDescriptions,FILTER(description,mask>0),filteredAmounts,FILTER(amount,mask>0),labels,UNIQUE(filteredDescriptions),totals,MAP(labels,LAMBDA(label,SUM(FILTER(filteredAmounts,ARRAYFORMULA(EXACT(filteredDescriptions,label)))))),SORT(HSTACK(labels,totals),1,TRUE)))))))))`;
}

function categoryTrackerPeriodLabelFormula_(state: string, from: string, to: string): string {
  return `=IF(${state}<>"ready","",IF(AND(${from}="",${to}=""),"All dates",TEXT(${from},"m/d/yyyy")&" through "&TEXT(${to},"m/d/yyyy")))`;
}

function categoryTrackerSharedStatusFormula_(state: string): string {
  const chartStatus = categoryTrackerChartStatusFormula_(state).slice(1);
  const detailStatus = categoryTrackerDetailStatusFormula_(state).slice(1);
  const calcResults = [
    "'Calc:Category Tracker'!G2",
    "'Calc:Category Tracker'!J2",
    "'Calc:Category Tracker'!L2",
  ];
  const reportResults = ["A11", "I11", "L11"];
  const hasError = (cells: string[]): string => cells.map((cell) => `ISERROR(${cell})`).join(",");
  const hasExpansionError = (cells: string[]): string =>
    cells.map((cell) => `IFERROR(ERROR.TYPE(${cell}),0)=4`).join(",");
  return `=IF(${state}="none","Select a time range.",IF(${state}="missing-custom-dates","Enter both custom dates.",IF(${state}="reversed-custom-dates","From must be on or before To.",IF(${state}="missing-type","Select Income or Expense.",IF(OR(${hasError(calcResults)}),IF(OR(${hasExpansionError(calcResults)}),"Results unavailable. Add rows to Calc:Category Tracker if more result space is needed.","Results unavailable. Check Calc:Category Tracker."),IF(OR(${hasError(reportResults)}),IF(OR(${hasExpansionError(reportResults)}),"Results unavailable. Add rows to Category Tracker if more result space is needed.","Results unavailable. Check Category Tracker."),TEXTJOIN(" ",TRUE,${chartStatus},${detailStatus})))))))`;
}

function categoryTrackerDetailStatusFormula_(state: string): string {
  return `=IF(${state}<>"ready","",IF(AND(J6="",J7=""),"Select a group or category to see descriptions.",IF(AND(J7<>"",SUMPRODUCT(N(EXACT(ARRAYFORMULA(LOWER('Calc:Category Tracker'!D2:D)),LOWER(J7))))=0),"Choose or clear Category.",IF(AND(J6<>"",SUMPRODUCT(N(EXACT(ARRAYFORMULA(LOWER('Calc:Category Tracker'!E2:E)),LOWER(J6))))=0),IF(J7="","Choose or clear Group.",IFNA(IF(XLOOKUP(LOWER(J7),ARRAYFORMULA(LOWER(COLUMN_REF("categories","category"))),ARRAYFORMULA(COLUMN_REF("categories","group")),"",0)="","Clear Group for this category.","Choose "&XLOOKUP(LOWER(J7),ARRAYFORMULA(LOWER(COLUMN_REF("categories","category"))),ARRAYFORMULA(COLUMN_REF("categories","group")),"",0)&" or clear Group."),"Choose or clear Group."),IF(ISERROR('Calc:Category Tracker'!L2),"Results unavailable. Check Calc:Category Tracker.",IF(OR(ISERROR(I11),ISERROR(L11)),IF(OR(IFERROR(ERROR.TYPE(I11),0)=4,IFERROR(ERROR.TYPE(L11),0)=4),"Results unavailable. Add rows to Category Tracker if more result space is needed.","Results unavailable. Check Category Tracker."),IF(ISNUMBER('Calc:Category Tracker'!M2),"","No matching transactions for these filters.")))))))`;
}

function categoryTrackerChartStatusFormula_(state: string): string {
  return `=IF(${state}<>"ready","",IF(OR(F6="",F7=""),"Select Chart by and Count to see the pie.",IF(ISERROR('Calc:Category Tracker'!J2),"Results unavailable. Check Calc:Category Tracker.",IF(COUNT('Calc:Category Tracker'!I2:I)=0,"No matching transactions.",""))))`;
}
