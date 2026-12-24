// oxlint-disable-next-line no-unused-vars -- Used by both report bootstrap modules in the Apps Script runtime.
function reportTimeRangeChoices_(): string[] {
  return [
    "Last 12 months",
    "Last month",
    "Last quarter",
    "Last year",
    "This month",
    "This quarter",
    "This year",
    "Custom",
    "All dates",
  ];
}

// oxlint-disable-next-line no-unused-vars -- Used by both report bootstrap modules in the Apps Script runtime.
function reportDateBoundaryFormulas_(
  reportSheetName: string,
  stateCell: string,
  todayCell: string,
  timeRangeCell: string,
  fromCell: string,
  toCell: string,
): string[] {
  const report = `'${reportSheetName}'!`;
  const today = todayCell;
  return [
    `=IF(OR(${stateCell}<>"ready",${report}${timeRangeCell}=""),"",SWITCH(${report}${timeRangeCell},"Last 12 months",EDATE(${today},-12)+1,"Last month",EOMONTH(${today},-2)+1,"Last quarter",EOMONTH(${today},-3-MOD(MONTH(${today})-1,3))+1,"Last year",DATE(YEAR(${today})-1,1,1),"This month",EOMONTH(${today},-1)+1,"This quarter",DATE(YEAR(${today}),3*INT((MONTH(${today})-1)/3)+1,1),"This year",DATE(YEAR(${today}),1,1),"Custom",${report}${fromCell},"All dates",""))`,
    `=IF(OR(${stateCell}<>"ready",${report}${timeRangeCell}=""),"",SWITCH(${report}${timeRangeCell},"Last 12 months",${today},"Last month",EOMONTH(${today},-1),"Last quarter",EOMONTH(${today},-1-MOD(MONTH(${today})-1,3)),"Last year",DATE(YEAR(${today})-1,12,31),"This month",EOMONTH(${today},0),"This quarter",EOMONTH(DATE(YEAR(${today}),3*INT((MONTH(${today})-1)/3)+1,1),2),"This year",DATE(YEAR(${today}),12,31),"Custom",${report}${toCell},"All dates",""))`,
  ];
}
