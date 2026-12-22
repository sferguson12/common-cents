// oxlint-disable-next-line no-unused-vars -- Called during initial report installation.
function installBalancesReport_(definition: WorkbookDefinition, plan: WorkbookPlan): void {
  const report = definition.reports?.find((item) => item.id === "balances");
  if (!report) return;
  const helper = report.internalSheets[0];
  const reportCreated = plan.createdTabs.includes(report.id);
  const helperCreated = plan.createdTabs.includes(helper.id);
  if (!reportCreated && !helperCreated) return;
  const presentation = { ...definition.presentation, ...report.presentation };
  const calculationSheet = plan.sheets[helper.id]!;
  if (helperCreated)
    installSheetPresentation_(
      calculationSheet,
      helper.columns,
      { ...definition.presentation, ...helper.presentation },
      {
        rows: calculationSheet.getMaxRows(),
        headerRow: helper.headerRow,
        hiddenColumns: helper.hiddenColumns,
      },
    );
  const accounts = 'COLUMN_REF("accounts","accountId")';
  const names = 'COLUMN_REF("accounts","name")';
  const classes = 'COLUMN_REF("accounts","class")';
  const accountTypes = 'COLUMN_REF("accounts","type")';
  const catalogTypes = 'COLUMN_REF("account-types","type")';
  const catalogManaged = 'COLUMN_REF("account-types","managed")';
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
  if (helperCreated) {
    calculationSheet
      .getRange("I2")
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
          accountTypes,
          catalogTypes,
          catalogManaged,
          groups,
          visibility,
          accountSources,
          historyIds,
          historyDates,
          historyBalances,
        ),
      );
  }

  if (!reportCreated) return;
  const reportSheet = plan.sheets[report.id]!;
  installSheetPresentation_(reportSheet, report.columns, presentation, {
    rows: reportSheet.getMaxRows(),
    headerRow: report.headerRow,
    dataRows: report.dataRows,
    hiddenColumns: report.hiddenColumns,
  });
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
  const updatedRanges = [reportSheet.getRange("B7:B"), reportSheet.getRange("G7:G")];
  const groupRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($A7<>"",$B7="Updated")')
    .setBackground(presentation.headerBackground)
    .setFontColor(presentation.headerTextColor)
    .setBold(true)
    .setRanges([reportSheet.getRange(7, 1, reportSheet.getMaxRows() - 6, 4)])
    .build();
  const liabilityGroupRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($F7<>"",$G7="Updated")')
    .setBackground(presentation.headerBackground)
    .setFontColor(presentation.headerTextColor)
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
  accountTypes: string,
  catalogTypes: string,
  catalogManaged: string,
  groups: string,
  visibility: string,
  accountSources: string,
  historyIds: string,
  historyDates: string,
  historyBalances: string,
): string {
  return (
    `=LET(eligible,MAP(${accounts},${accountTypes},${visibility},LAMBDA(id,type,shown,IF(AND(id<>"",shown="Show",IFERROR(XLOOKUP(type,${catalogTypes},${catalogManaged}),FALSE)=TRUE,COUNTIF(${historyIds},id)>0),1,0))),` +
    `ids,FILTER(VSTACK(${accounts},""),VSTACK(eligible,SUM(eligible)=0)),` +
    `n,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${accounts},${names})))),` +
    `c,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${accounts},${classes})))),` +
    `g,MAP(ids,LAMBDA(id,IF(id="","",IF(XLOOKUP(id,${accounts},${groups})="","Ungrouped",XLOOKUP(id,${accounts},${groups}))))),` +
    `d,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${historyIds},${historyDates})))),` +
    `b,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${historyIds},${historyBalances})))),` +
    `s,MAP(ids,LAMBDA(id,IF(id="","",XLOOKUP(id,${accounts},${accountSources})))),` +
    `a,MAP(ids,LAMBDA(id,IF(id="",0,XLOOKUP(id,$I$2:$I,$J$2:$J,0)))),` +
    `p,MAP(ids,c,b,a,s,LAMBDA(id,cl,current,adjustment,source,IF(source="Plaid",IF(cl="Liability",current-adjustment,current+adjustment),current))),` +
    `SORT(HSTACK(ids,n,c,g,d,b,p),2,TRUE))`
  );
}
