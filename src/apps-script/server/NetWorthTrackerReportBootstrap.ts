// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installNetWorthTrackerReport_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const report = definition.reports?.find((item) => item.id === "net-worth-tracker");
  const helper = report?.internalSheets.find((item) => item.id === "calc-net-worth-tracker");
  if (!report || !helper) return;

  const reportCreated = plan.createdTabs.includes(report.id);
  const helperCreated = plan.createdTabs.includes(helper.id);
  if (!reportCreated && !helperCreated) return;

  const sheet = plan.sheets[report.id]!;
  const calc = plan.sheets[helper.id]!;
  const accounts = plan.sheets.accounts!;
  const dataRows = Math.max(accounts.getMaxRows() - 1, 0);
  ensureGrid_(sheet, Math.max(report.rows, 30 + dataRows * 3), report.columns.length);
  ensureGrid_(calc, Math.max(helper.rows, dataRows + 15), helper.columns.length);

  if (helperCreated) {
    installSheetPresentation_(
      calc,
      helper.columns,
      { ...definition.presentation, ...helper.presentation },
      { rows: calc.getMaxRows(), headerRow: helper.headerRow, hiddenColumns: helper.hiddenColumns },
    );
    calc.getRange("A1:B1").setValues([["Calculation", "Value"]]);
    calc
      .getRange("A2:A5")
      .setValues([["Selection state"], ["Today"], ["First qualifying date"], ["Period count"]]);
    calc.getRange("D1:G1").setValues([["Period Ending", "Assets", "Liabilities", "Net Worth"]]);
    calc.getRange("J1:M1").setValues([["Period Ending", "Assets", "Liabilities", "Net Worth"]]);
    const helperFormulas = netWorthTrackerHelperFormulas_();
    helperFormulas.forEach(([cell, formula]) => calc.getRange(cell).setFormula(formula));
    calc.getRange("D2:D13").setNumberFormat("m/d/yyyy");
    calc.getRange("J2:J13").setNumberFormat("m/d/yy");
  }

  if (!reportCreated) return;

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
  sheet.getRange("A1:M1").merge();
  sheet.getRange("A2:M2").merge();
  sheet
    .getRange("A1")
    .setFormula(
      '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
    );
  sheet.getRange("A2").setValue("Net Worth Tracker");
  const logo = createReportLogoBlob_(definition.logoPath);
  sheet
    .insertImage(logo, 13, 1, 66, 9)
    .setWidth(48)
    .setHeight(48)
    .setAltTextTitle("Common Cents logo")
    .setAltTextDescription("Common Cents logo");

  sheet.getRange("A4").setValue("End Date");
  sheet
    .getRange("B4")
    .setValue(new Date())
    .setDataValidation(
      SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build(),
    )
    .setNumberFormat("m/d/yyyy")
    .setHorizontalAlignment("left");
  sheet.getRange("C4").setValue("Period Unit");
  sheet
    .getRange("D4")
    .setValue("Month")
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(["Week", "Month", "Quarter", "Year"])
        .setAllowInvalid(false)
        .build(),
    );
  sheet.getRange("A4:D4").setVerticalAlignment("middle");
  sheet.getRange("H4:M4").merge();
  sheet.getRange("H4").setFormula(netWorthTrackerPeriodCountFormula_());

  sheet.getRange("A6:G7").merge();
  sheet.getRange("H6:M7").merge();
  sheet.getRange("A6").setFormula(netWorthTrackerSummaryLabelFormula_());
  sheet.getRange("H6").setFormula(netWorthTrackerHeadlineFormula_());
  sheet.getRange("H6").setNumberFormat("$#,##0;-$#,##0");

  sheet.getRange("A25").setValue("Period Ending");
  sheet.getRange("A26").setValue("Net Worth");
  sheet.getRange("A27").setValue("% Change");
  sheet.getRange("B25").setFormula(netWorthTrackerPeriodDatesFormula_());
  sheet.getRange("B26").setFormula(netWorthTrackerVisibleNetWorthFormula_());
  sheet.getRange("B27").setFormula(netWorthTrackerPercentChangeFormula_());
  sheet.getRange("A28").setFormula(netWorthTrackerDetailFormula_());

  const conditionalRules = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($N28<>"",$N28=0)')
      .setBackground(definition.presentation.headerBackground)
      .setFontColor(definition.presentation.headerTextColor)
      .setBold(true)
      .setRanges([sheet.getRange("A28:M")])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($N28<>"",$N28=1)')
      .setBackground(definition.presentation.secondaryHeaderBackground)
      .setFontColor(definition.presentation.headerBackground)
      .setBold(true)
      .setRanges([sheet.getRange("A28:M")])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied("=AND($N28=2,ISEVEN(COUNTIF($N$28:$N28,2)))")
      .setBackground(definition.presentation.rowColors[1])
      .setRanges([sheet.getRange("A28:M")])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenNumberLessThan(0)
      .setFontColor(definition.presentation.transactionColors.negativeAmountText)
      .setRanges([sheet.getRange("B27:M27")])
      .build(),
  ];
  sheet.setConditionalFormatRules(conditionalRules);

  const chart = sheet
    .newChart()
    .addRange(calc.getRange("J1:M13"))
    .setNumHeaders(1)
    .setHiddenDimensionStrategy(Charts.ChartHiddenDimensionStrategy.SHOW_BOTH)
    .setPosition(8, 1, 0, 0)
    .asLineChart()
    .setOption("width", 1700)
    .setOption("height", 340)
    .setOption("title", "Net Worth Over Time")
    .setOption("titleTextStyle", { fontName: definition.presentation.fontFamily })
    .setOption("legend", {
      position: "right",
      textStyle: { fontName: definition.presentation.fontFamily },
    })
    .setOption("hAxis", {
      format: "m/d/yy",
      textStyle: { fontName: definition.presentation.fontFamily },
    })
    .setOption("vAxis", {
      format: "$#,##0",
      textStyle: { fontName: definition.presentation.fontFamily },
    })
    .setOption("lineWidth", 3)
    .setOption("pointSize", 0)
    .setOption("series", {
      0: { color: definition.presentation.secondaryAccentBackground },
      1: { color: definition.presentation.transactionColors.negativeAmountText },
      2: { color: definition.presentation.tabColors.activity },
    })
    .setOption("fontName", definition.presentation.fontFamily)
    .build();
  sheet.insertChart(chart);
}

function netWorthTrackerHelperFormulas_(): [string, string][] {
  return [
    [
      "B2",
      `=IF(NOT(ISNUMBER('Net Worth Tracker'!$B$4)),"missing-end-date",IF(COUNTIF({"Week";"Month";"Quarter";"Year"},'Net Worth Tracker'!$D$4)=0,"missing-period-unit","ready"))`,
    ],
    ["B3", "=TODAY()"],
    ["B4", netWorthTrackerFirstBalanceDateFormula_()],
    ["B5", `=IF(OR($B$2<>"ready",$B$4=""),0,COUNTIF($D$2:$D$13,">="&$B$4))`],
    ["D2", netWorthTrackerCutoffsFormula_()],
    ["E2", netWorthTrackerClassTotalFormula_("Asset")],
    ["F2", netWorthTrackerClassTotalFormula_("Liability")],
    [
      "G2",
      `=MAP(E2:E13,F2:F13,LAMBDA(assets,liabilities,IF(OR(assets="",liabilities=""),"",assets-liabilities)))`,
    ],
    ["A16", netWorthTrackerAccountMatrixFormula_()],
    [
      "J2",
      `=ARRAYFORMULA(IF(COUNTIF('Net Worth Tracker'!$H$4,"*periods available")=0,"",IF(D2:D13="","",D2:G13)))`,
    ],
  ];
}

function netWorthTrackerFirstBalanceDateFormula_(): string {
  const accountIds = 'COLUMN_REF("accounts","accountId")';
  const visibility = 'COLUMN_REF("accounts","visibility")';
  const historyIds = 'COLUMN_REF("balance-history","accountId")';
  const dates = 'COLUMN_REF("balance-history","date")';
  return (
    `=IF(OR($B$2<>"ready",COUNTIFS(${accountIds},"<>",${visibility},"Show")=0),"",LET(` +
    `shownIds,FILTER(${accountIds},(${accountIds}<>"")*(${visibility}="Show")),` +
    `eligibleDates,FILTER(${dates},(${historyIds}<>"")*(${dates}<>"")*(${dates}<='Net Worth Tracker'!$B$4)*MAP(${historyIds},LAMBDA(id,COUNTIF(shownIds,id)>0))),` +
    `IFERROR(MIN(eligibleDates),"")))`
  );
}

function netWorthTrackerCutoffsFormula_(): string {
  return (
    `=IF(OR($B$2<>"ready",$B$4=""),"",LET(` +
    `endDate,'Net Worth Tracker'!$B$4,unit,'Net Worth Tracker'!$D$4,offsets,SEQUENCE(12,1,11,-1),` +
    `candidates,MAP(offsets,LAMBDA(offset,IF(offset=0,endDate,SWITCH(unit,` +
    `"Week",endDate-WEEKDAY(endDate,1)-7*(offset-1),` +
    `"Month",EOMONTH(endDate,-offset),` +
    `"Quarter",EOMONTH(endDate,2-MOD(MONTH(endDate)-1,3)-3*offset),` +
    `"Year",DATE(YEAR(endDate)-offset,12,31))))),` +
    `IFERROR(FILTER(candidates,candidates>=$B$4),"")))`
  );
}

function netWorthTrackerClassTotalFormula_(className: "Asset" | "Liability"): string {
  return (
    `=MAP(D2:D13,SEQUENCE(12),LAMBDA(cutoff,position,IF(cutoff="","",LET(` +
    `amounts,IFERROR(FILTER(CHOOSECOLS($A$16:$P,4+position),$C$16:$C="${className}",$A$16:$A<>""),0),` +
    `SUM(amounts)))))`
  );
}

function netWorthTrackerAccountMatrixFormula_(): string {
  const accountIds = 'COLUMN_REF("accounts","accountId")';
  const names = 'COLUMN_REF("accounts","name")';
  const classes = 'COLUMN_REF("accounts","class")';
  const groups = 'COLUMN_REF("accounts","group")';
  const visibility = 'COLUMN_REF("accounts","visibility")';
  const historyIds = 'COLUMN_REF("balance-history","accountId")';
  const dates = 'COLUMN_REF("balance-history","date")';
  const times = 'COLUMN_REF("balance-history","time")';
  const balances = 'COLUMN_REF("balance-history","balance")';
  return (
    `=IF(OR($B$2<>"ready",$B$4=""),"",LET(` +
    `accountIds,${accountIds},accountNames,${names},accountClasses,${classes},accountGroups,${groups},visibility,${visibility},` +
    `historyIds,${historyIds},dates,${dates},times,${times},amounts,${balances},` +
    `shownIds,FILTER(accountIds,(accountIds<>"")*(visibility="Show")),` +
    `source,FILTER(HSTACK(historyIds,dates,times,ARRAYFORMULA(ROW(historyIds)),amounts),` +
    `(historyIds<>"")*(dates<>"")*(dates<='Net Worth Tracker'!$B$4)*MAP(historyIds,LAMBDA(id,COUNTIF(shownIds,id)>0))),` +
    `sorted,SORT(source,1,TRUE,2,FALSE,3,FALSE,4,TRUE),ids,SORT(UNIQUE(CHOOSECOLS(source,1)),1,TRUE),` +
    `periodBalances,MAKEARRAY(ROWS(ids),12,LAMBDA(accountPosition,periodPosition,LET(` +
    `id,INDEX(ids,accountPosition),cutoff,INDEX($D$2:$D$13,periodPosition),` +
    `IF(OR(cutoff="",periodPosition>$B$5),"",IFERROR(INDEX(FILTER(CHOOSECOLS(sorted,5),` +
    `CHOOSECOLS(sorted,1)=id,CHOOSECOLS(sorted,2)<=cutoff),1),""))))),` +
    `accountNamesForIds,MAP(ids,LAMBDA(id,XLOOKUP(id,accountIds,accountNames))),` +
    `accountClassesForIds,MAP(ids,LAMBDA(id,XLOOKUP(id,accountIds,accountClasses))),` +
    `accountGroupsForIds,MAP(ids,LAMBDA(id,LET(groupName,XLOOKUP(id,accountIds,accountGroups),IF(groupName="","Ungrouped",groupName)))),` +
    `SORT(HSTACK(ids,accountNamesForIds,accountClassesForIds,accountGroupsForIds,periodBalances),3,TRUE,4,TRUE,2,TRUE,1,TRUE)))`
  );
}

function netWorthTrackerPeriodCountFormula_(): string {
  return (
    `=LET(state,'Calc:Net Worth Tracker'!$B$2,firstDate,'Calc:Net Worth Tracker'!$B$4,` +
    `IF(state="missing-end-date","Enter a valid End Date.",IF(state="missing-period-unit","Select a Period Unit.",` +
    `IF(ISERROR(firstDate),"Net worth unavailable. Check the report calculations.",` +
    `IF(firstDate="","No balance history through the selected end date.",` +
    `IF(SUMPRODUCT(--ISERROR('Calc:Net Worth Tracker'!$D$2:$G$13))>0,` +
    `"Net worth unavailable. Check the report calculations.",` +
    `IF(SUMPRODUCT(--ISERROR('Calc:Net Worth Tracker'!$A$16:$P))>0,` +
    `IF(ISERROR('Calc:Net Worth Tracker'!$A$16),IF(ERROR.TYPE('Calc:Net Worth Tracker'!$A$16)=4,` +
    `"Add rows to Calc: Net Worth Tracker.","Net worth unavailable. Check the report calculations."),` +
    `"Net worth unavailable. Check the report calculations."),` +
    `IF(SUMPRODUCT(--ISERROR('Net Worth Tracker'!$A$28:$M))>0,IF(ISERROR('Net Worth Tracker'!$A$28),IF(ERROR.TYPE('Net Worth Tracker'!$A$28)=4,` +
    `"Add rows to Net Worth Tracker.","Net worth unavailable. Check the report calculations."),` +
    `"Net worth unavailable. Check the report calculations."),` +
    `'Calc:Net Worth Tracker'!$B$5&" "&LOWER('Net Worth Tracker'!$D$4)&" periods available")` +
    `)))))))`
  );
}

function netWorthTrackerSummaryLabelFormula_(): string {
  return `=IF(COUNTIF($H$4,"*periods available")=0,"","Net Worth as of "&TEXT($B$4,"m/d/yyyy"))`;
}

function netWorthTrackerHeadlineFormula_(): string {
  return (
    `=IF(COUNTIF($H$4,"*periods available")=0,"",IFERROR(INDEX('Calc:Net Worth Tracker'!$G$2:$G$13,` +
    `COUNT('Calc:Net Worth Tracker'!$D$2:$D$13)),""))`
  );
}

function netWorthTrackerPeriodDatesFormula_(): string {
  return (
    `=ARRAYFORMULA(IF(COUNTIF($H$4,"*periods available")=0,"",TRANSPOSE(IF('Calc:Net Worth Tracker'!$D$2:$D$13="",` +
    `"",'Calc:Net Worth Tracker'!$D$2:$D$13))))`
  );
}

function netWorthTrackerVisibleNetWorthFormula_(): string {
  return (
    `=ARRAYFORMULA(IF(COUNTIF($H$4,"*periods available")=0,"",TRANSPOSE(IF('Calc:Net Worth Tracker'!$D$2:$D$13="",` +
    `"",'Calc:Net Worth Tracker'!$G$2:$G$13))))`
  );
}

function netWorthTrackerPercentChangeFormula_(): string {
  return (
    `=IF(COUNTIF($H$4,"*periods available")=0,"",LET(values,$B$26:$M$26,dates,$B$25:$M$25,` +
    `MAP(SEQUENCE(1,12),LAMBDA(position,IF(position=1,"",IF(INDEX(dates,1,position)="","",` +
    `IF(INDEX(values,1,position-1)=0,"",(INDEX(values,1,position)-INDEX(values,1,position-1))/ABS(INDEX(values,1,position-1)))))))))`
  );
}

function netWorthTrackerDetailFormula_(): string {
  return (
    `=IF(OR('Calc:Net Worth Tracker'!$B$2<>"ready",'Calc:Net Worth Tracker'!$B$4=""),"",LET(` +
    `data,FILTER('Calc:Net Worth Tracker'!$A$16:$P,'Calc:Net Worth Tracker'!$A$16:$A<>""),` +
    `assets,HSTACK(1,"",0,"Assets","",TRANSPOSE('Calc:Net Worth Tracker'!$E$2:$E$13),TRUE),` +
    `liabilities,HSTACK(2,"",0,"Liabilities","",TRANSPOSE('Calc:Net Worth Tracker'!$F$2:$F$13),TRUE),` +
    `classRows,VSTACK(assets,liabilities),groups,SORT(UNIQUE(CHOOSECOLS(data,3,4)),1,TRUE,2,TRUE),` +
    `groupBalances,MAKEARRAY(ROWS(groups),12,LAMBDA(groupPosition,periodPosition,LET(` +
    `amounts,IFERROR(FILTER(CHOOSECOLS(data,4+periodPosition),` +
    `CHOOSECOLS(data,3)=INDEX(groups,groupPosition,1),CHOOSECOLS(data,4)=INDEX(groups,groupPosition,2)),""),` +
    `IF(COUNT(amounts)=0,"",SUM(amounts))))),` +
    `groupRows,HSTACK(MAP(CHOOSECOLS(groups,1),LAMBDA(className,IF(className="Asset",1,2))),` +
    `CHOOSECOLS(groups,2),MAKEARRAY(ROWS(groups),1,LAMBDA(rowPosition,columnPosition,1)),` +
    `CHOOSECOLS(groups,2),MAKEARRAY(ROWS(groups),1,LAMBDA(rowPosition,columnPosition,"")),groupBalances,` +
    `MAKEARRAY(ROWS(groups),1,LAMBDA(rowPosition,columnPosition,TRUE))),` +
    `accountRows,HSTACK(MAP(CHOOSECOLS(data,3),LAMBDA(className,IF(className="Asset",1,2))),` +
    `CHOOSECOLS(data,4),MAKEARRAY(ROWS(data),1,LAMBDA(rowPosition,columnPosition,2)),` +
    `CHOOSECOLS(data,2),CHOOSECOLS(data,1),CHOOSECOLS(data,5,6,7,8,9,10,11,12,13,14,15,16),` +
    `MAKEARRAY(ROWS(data),1,LAMBDA(rowPosition,columnPosition,TRUE))),` +
    `spacerMask,MAP(SEQUENCE(ROWS(groups)),LAMBDA(position,IF(position=ROWS(groups),FALSE,` +
    `INDEX(groups,position,1)=INDEX(groups,MIN(position+1,ROWS(groups)),1)))),` +
    `groupSpacers,HSTACK(MAP(CHOOSECOLS(groups,1),LAMBDA(className,IF(className="Asset",1,2))),` +
    `CHOOSECOLS(groups,2),MAKEARRAY(ROWS(groups),1,LAMBDA(rowPosition,columnPosition,3)),` +
    `MAKEARRAY(ROWS(groups),1,LAMBDA(rowPosition,columnPosition,"")),` +
    `MAKEARRAY(ROWS(groups),1,LAMBDA(rowPosition,columnPosition,"")),` +
    `MAKEARRAY(ROWS(groups),12,LAMBDA(rowPosition,columnPosition,"")),spacerMask),` +
    `classSpacer,HSTACK(1.5,"",3,"","",MAKEARRAY(1,12,LAMBDA(rowPosition,columnPosition,"")),TRUE),` +
    `rows,VSTACK(classRows,groupRows,accountRows,groupSpacers,classSpacer),` +
    `ordered,SORT(FILTER(rows,CHOOSECOLS(rows,18)=TRUE),1,TRUE,2,TRUE,3,TRUE,4,TRUE,5,TRUE),` +
    `CHOOSECOLS(ordered,4,6,7,8,9,10,11,12,13,14,15,16,17,3)))`
  );
}
