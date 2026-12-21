const BALANCES_CALC_HEADERS = [
  "Account ID",
  "Account",
  "Class",
  "Group",
  "Updated",
  "Current Balance",
  "Projected Balance",
];

// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installBalancesReport_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const report = definition.reports?.find((item) => item.id === "balances");
  if (!report || !plan.createdTabs.includes(report.id)) return;
  const reportSheet = plan.sheets[report.id]!;
  const calculationSheet = plan.sheets[report.internalSheets[0].id]!;
  calculationSheet
    .getRange(1, 1, 1, BALANCES_CALC_HEADERS.length)
    .setValues([BALANCES_CALC_HEADERS]);
  calculationSheet.getRange(1, 10, 1, 2).setValues([["Account ID", "Flagged Amount"]]);

  const accounts = 'COLUMN_REF("accounts","accountId")';
  const names = 'COLUMN_REF("accounts","name")';
  const classes = 'COLUMN_REF("accounts","class")';
  const groups = 'COLUMN_REF("accounts","group")';
  const visibility = 'COLUMN_REF("accounts","visibility")';
  const accountSources = 'COLUMN_REF("accounts","source")';
  const historyIds = 'COLUMN_REF("balance-history","accountId")';
  const historyDates = 'COLUMN_REF("balance-history","date")';
  const historyBalances = 'COLUMN_REF("balance-history","balance")';
  const transactions = 'COLUMN_REF("transactions","accountId")';
  const transactionSources = 'COLUMN_REF("transactions","source")';
  const amounts = 'COLUMN_REF("transactions","amount")';
  const metadata = 'COLUMN_REF("transactions","metadata")';
  calculationSheet
    .getRange("J2")
    .setFormula(
      balancesTransactionAdjustmentFormula_(
        transactions,
        transactionSources,
        amounts,
        metadata,
        accounts,
        accountSources,
        visibility,
      ),
    );
  calculationSheet
    .getRange("A2")
    .setFormula(
      balancesAccountCalculationFormula_(
        accounts,
        names,
        classes,
        groups,
        visibility,
        accountSources,
        historyIds,
        historyDates,
        historyBalances,
      ),
    );

  const data = "'Calc:Balances'!A2:G";
  const write = (cell: string, value: string) => reportSheet.getRange(cell).setValue(value);
  write("A1", "NET WORTH");
  write("H1", "Current");
  write("I1", "Projected");
  reportSheet.getRange("H2").setFormula("=C$5-H$5");
  reportSheet.getRange("I2").setFormula("=D$5-I$5");
  write("C4", "Current");
  write("D4", "Projected");
  write("H4", "Current");
  write("I4", "Projected");
  write("A5", "ASSETS");
  write("F5", "LIABILITIES");
  reportSheet
    .getRange("C5")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!F2:F)");
  reportSheet
    .getRange("D5")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!G2:G)");
  reportSheet
    .getRange("H5")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!F2:F)");
  reportSheet
    .getRange("I5")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!G2:G)");
  reportSheet.getRange("A7").setFormula(groupedBalancePanelFormula_(data, "Asset"));
  reportSheet.getRange("F7").setFormula(groupedBalancePanelFormula_(data, "Liability"));
  reportSheet.getRange("H2:I2").setNumberFormat("$#,##0.00;-$#,##0.00");
  reportSheet.getRange("C5:D5").setNumberFormat("$#,##0.00;-$#,##0.00");
  reportSheet.getRange("H5:I5").setNumberFormat("$#,##0.00;-$#,##0.00");
  reportSheet.getRange("C7:D").setNumberFormat("$#,##0.00;-$#,##0.00");
  reportSheet.getRange("H7:I").setNumberFormat("$#,##0.00;-$#,##0.00");
  const updatedRanges = [reportSheet.getRange("B7:B"), reportSheet.getRange("G7:G")];
  for (const range of updatedRanges) {
    range.setNumberFormat('[<1]"today";[=1]0" day ago";0" days ago"');
  }
  reportSheet.getRange("B5:B").setHorizontalAlignment("right");
  reportSheet.getRange("G5:G").setHorizontalAlignment("right");
  reportSheet.setColumnWidth(1, 300);
  reportSheet.setColumnWidth(2, 130);
  reportSheet.setColumnWidth(3, 130);
  reportSheet.setColumnWidth(4, 130);
  reportSheet.setColumnWidth(5, 20);
  reportSheet.setColumnWidth(6, 300);
  reportSheet.setColumnWidth(7, 130);
  reportSheet.setColumnWidth(8, 130);
  reportSheet.setColumnWidth(9, 130);
  reportSheet.setFrozenRows(0);
  reportSheet.setHiddenGridlines(true);
  reportSheet
    .getRange(1, 1, report.rows, report.columns)
    .setFontFamily(definition.presentation.fontFamily)
    .setFontSize(definition.presentation.fontSize)
    .setFontColor(definition.presentation.textColor);
  reportSheet
    .getRange("A1:I2")
    .setBackground(definition.presentation.accentBackground)
    .setFontSize(11)
    .setVerticalAlignment("middle")
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  reportSheet
    .getRange("A4:D5")
    .setBackground(definition.presentation.headerBackground)
    .setFontSize(11)
    .setVerticalAlignment("middle")
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  reportSheet
    .getRange("F4:I5")
    .setBackground(definition.presentation.headerBackground)
    .setFontSize(11)
    .setVerticalAlignment("middle")
    .setFontColor(definition.presentation.headerTextColor)
    .setFontWeight("bold");
  const rowBanding = reportSheet
    .getRange(8, 1, reportSheet.getMaxRows() - 7, report.columns)
    .applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false);
  rowBanding.setFirstRowColor(definition.presentation.rowColors[0]);
  rowBanding.setSecondRowColor(definition.presentation.rowColors[1]);
  reportSheet.getRange("H1:I1").setHorizontalAlignment("center");
  reportSheet.getRange("C4:D4").setHorizontalAlignment("center");
  reportSheet.getRange("H4:I4").setHorizontalAlignment("center");
  calculationSheet
    .getRange(1, 1, calculationSheet.getMaxRows(), calculationSheet.getMaxColumns())
    .setFontFamily(definition.presentation.fontFamily)
    .setFontSize(definition.presentation.fontSize)
    .setFontColor(definition.presentation.textColor);
  for (const headerRange of ["A1:G1", "J1:K1"]) {
    calculationSheet
      .getRange(headerRange)
      .setFontSize(11)
      .setVerticalAlignment("middle")
      .setBackground(definition.presentation.headerBackground)
      .setFontColor(definition.presentation.headerTextColor)
      .setFontWeight("bold")
      .setWrap(true);
  }
  const groupRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($A7<>"",$B7="Updated")')
    .setBackground(definition.presentation.headerBackground)
    .setFontColor(definition.presentation.headerTextColor)
    .setBold(true)
    .setRanges([reportSheet.getRange(7, 1, reportSheet.getMaxRows() - 6, 4)])
    .build();
  const liabilityGroupRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($F7<>"",$G7="Updated")')
    .setBackground(definition.presentation.headerBackground)
    .setFontColor(definition.presentation.headerTextColor)
    .setBold(true)
    .setRanges([reportSheet.getRange(7, 6, reportSheet.getMaxRows() - 6, 4)])
    .build();
  const staleBalanceRule = SpreadsheetApp.newConditionalFormatRule()
    .whenNumberGreaterThan(5)
    .setFontColor("#FF0000")
    .setRanges(updatedRanges)
    .build();
  reportSheet.setConditionalFormatRules([groupRule, liabilityGroupRule, staleBalanceRule]);
}

function groupedBalancePanelFormula_(data: string, className: "Asset" | "Liability"): string {
  return (
    `=IF(SUMPRODUCT(--ISERROR(${data}))>0,NA(),IF(COUNTIF(CHOOSECOLS(${data},3),"${className}")=0,"",LET(all,${data},rows,FILTER(CHOOSECOLS(all,2,5,6,7,4),CHOOSECOLS(all,3)="${className}"),` +
    `groups,SORT(UNIQUE(CHOOSECOLS(rows,5))),` +
    `groupRows,HSTACK(groups,MAP(groups,LAMBDA(g,"Updated")),` +
    `MAP(groups,LAMBDA(g,SUM(FILTER(CHOOSECOLS(rows,3),CHOOSECOLS(rows,5)=g)))),` +
    `MAP(groups,LAMBDA(g,SUM(FILTER(CHOOSECOLS(rows,4),CHOOSECOLS(rows,5)=g)))),groups,MAP(groups,LAMBDA(g,g&CHAR(1)&"0"))),` +
    `accountRows,HSTACK(CHOOSECOLS(rows,1),MAP(CHOOSECOLS(rows,2),LAMBDA(updated,IF(updated=TODAY(),0,TODAY()-updated))),CHOOSECOLS(rows,3,4,5),MAP(CHOOSECOLS(rows,5),CHOOSECOLS(rows,1),LAMBDA(g,account,g&CHAR(1)&"1"&CHAR(1)&account))),` +
    `spacerRows,HSTACK(MAP(groups,LAMBDA(g,"")),MAP(groups,LAMBDA(g,"")),MAP(groups,LAMBDA(g,"")),MAP(groups,LAMBDA(g,"")),groups,MAP(groups,LAMBDA(g,g&CHAR(1)&"2"))),` +
    `CHOOSECOLS(SORT(VSTACK(groupRows,accountRows,spacerRows),6,TRUE),1,2,3,4))))`
  );
}

function balancesTransactionAdjustmentFormula_(
  transactions: string,
  transactionSources: string,
  amounts: string,
  metadata: string,
  accounts: string,
  accountSources: string,
  visibility: string,
): string {
  return `=BALANCE_ADJUSTMENTS(${transactions},${transactionSources},${amounts},${metadata},${accounts},${accountSources},${visibility})`;
}

function balancesAccountCalculationFormula_(
  accounts: string,
  names: string,
  classes: string,
  groups: string,
  visibility: string,
  accountSources: string,
  historyIds: string,
  historyDates: string,
  historyBalances: string,
): string {
  return (
    `=LET(eligible,MAP(${accounts},${visibility},LAMBDA(id,shown,IF(AND(id<>"",shown="Show",COUNTIF(${historyIds},id)>0),1,0))),` +
    `ids,FILTER(VSTACK(${accounts},""),VSTACK(eligible,SUM(eligible)=0)),` +
    `n,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${accounts},${names})))),` +
    `c,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${accounts},${classes})))),` +
    `g,MAP(ids,LAMBDA(id,IF(id="","",IF(XLOOKUP(id,${accounts},${groups})="","Ungrouped",XLOOKUP(id,${accounts},${groups}))))),` +
    `d,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${historyIds},${historyDates})))),` +
    `b,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${historyIds},${historyBalances})))),` +
    `s,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${accounts},${accountSources})))),` +
    `a,MAP(ids,LAMBDA(id,IF(id="",0,XLOOKUP(id,$J$2:$J,$K$2:$K,0)))),` +
    `p,MAP(ids,c,b,a,s,LAMBDA(id,cl,current,adjustment,source,IF(source="Plaid",IF(cl="Liability",current-adjustment,current+adjustment),current))),` +
    `SORT(HSTACK(ids,n,c,g,d,b,p),2,TRUE))`
  );
}
