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
  reportSheet.getRange("A1:I1").merge();
  reportSheet.getRange("A2:I2").merge();
  reportSheet.getRange("A4:G5").merge();
  reportSheet
    .getRange("A1")
    .setFormula(
      '=UPPER(XLOOKUP("Application Name",COLUMN_REF("settings","setting"),COLUMN_REF("settings","value"),,0))',
    );
  write("A2", "Account Balances");
  const logo = Utilities.newBlob(
    Utilities.base64Decode(BALANCES_LOGO_PNG_BASE64),
    "image/png",
    "common-cents-logo-small.png",
  );
  reportSheet
    .insertImage(logo, 9, 1, 72, 9)
    .setWidth(48)
    .setHeight(48)
    .setAltTextTitle("Common Cents logo")
    .setAltTextDescription("Common Cents logo");
  write("A4", "NET WORTH");
  write("H4", "Current");
  write("I4", "Projected");
  reportSheet.getRange("H5").setFormula("=C$8-H$8");
  reportSheet.getRange("I5").setFormula("=D$8-I$8");
  write("C7", "Current");
  write("D7", "Projected");
  write("H7", "Current");
  write("I7", "Projected");
  write("A8", "ASSETS");
  write("F8", "LIABILITIES");
  reportSheet
    .getRange("C8")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!F2:F)");
  reportSheet
    .getRange("D8")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Asset\",'Calc:Balances'!G2:G)");
  reportSheet
    .getRange("H8")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!F2:F)");
  reportSheet
    .getRange("I8")
    .setFormula("=SUMIF('Calc:Balances'!C2:C,\"Liability\",'Calc:Balances'!G2:G)");
  reportSheet.getRange("A10").setFormula(groupedBalancePanelFormula_(data, "Asset"));
  reportSheet.getRange("F10").setFormula(groupedBalancePanelFormula_(data, "Liability"));
  const updatedRanges = [reportSheet.getRange("B10:B"), reportSheet.getRange("G10:G")];
  const groupRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($A10<>"",$B10="Updated")')
    .setBackground(presentation.secondaryHeaderBackground)
    .setFontColor(presentation.headerBackground)
    .setBold(true)
    .setRanges([reportSheet.getRange(10, 1, reportSheet.getMaxRows() - 9, 4)])
    .build();
  const liabilityGroupRule = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=AND($F10<>"",$G10="Updated")')
    .setBackground(presentation.secondaryHeaderBackground)
    .setFontColor(presentation.headerBackground)
    .setBold(true)
    .setRanges([reportSheet.getRange(10, 6, reportSheet.getMaxRows() - 9, 4)])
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
