type BalanceAdjustmentInput = string | number | boolean | Date;

// oxlint-disable-next-line no-unused-vars -- Called by the Balance Calculations sheet.
function sumFlaggedBalanceTransactions_(rows: BalanceAdjustmentInput[][]): Array<[string, number]> {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const accountId = row[0];
    const amount = row[1];
    const metadata = row[2];
    if (typeof accountId !== "string" || typeof amount !== "number" || typeof metadata !== "string")
      continue;
    if (!metadata) continue;
    let parsed: { flaggedForMatching?: boolean };
    try {
      const value = JSON.parse(metadata) as unknown;
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      parsed = value as { flaggedForMatching?: boolean };
    } catch {
      continue;
    }
    if (parsed.flaggedForMatching !== true) continue;
    totals.set(accountId, (totals.get(accountId) ?? 0) + amount);
  }
  return totals.size ? [...totals.entries()] : [["", 0]];
}

// Apps Script custom functions must be globally callable from a spreadsheet cell.
// oxlint-disable-next-line no-unused-vars -- Called by a formula in Calc - Balances.
function BALANCE_ADJUSTMENTS(rows: BalanceAdjustmentInput[][]): Array<[string, number]> {
  return sumFlaggedBalanceTransactions_(rows);
}
