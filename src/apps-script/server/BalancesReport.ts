type BalanceAdjustmentInput = string | number | boolean | Date;

function sumFlaggedBalanceTransactions_(
  transactionAccountIds: BalanceAdjustmentInput[][],
  transactionSources: BalanceAdjustmentInput[][],
  amounts: BalanceAdjustmentInput[][],
  metadata: BalanceAdjustmentInput[][],
  accountIds: BalanceAdjustmentInput[][],
  accountSources: BalanceAdjustmentInput[][],
  visibility: BalanceAdjustmentInput[][],
): Array<[string, number]> {
  const shownPlaidAccounts = new Set<string>();
  for (let rowIndex = 0; rowIndex < accountIds.length; rowIndex += 1) {
    const accountId = accountIds[rowIndex]?.[0];
    if (
      isNonEmptyString_(accountId) &&
      accountSources[rowIndex]?.[0] === "Plaid" &&
      visibility[rowIndex]?.[0] === "Show"
    ) {
      shownPlaidAccounts.add(accountId);
    }
  }

  const totals = new Map<string, number>();
  for (let rowIndex = 0; rowIndex < transactionAccountIds.length; rowIndex += 1) {
    const accountId = transactionAccountIds[rowIndex]?.[0];
    const amount = amounts[rowIndex]?.[0];
    const transactionSource = transactionSources[rowIndex]?.[0];
    const transactionMetadata = metadata[rowIndex]?.[0];
    if (
      !isNonEmptyString_(accountId) ||
      !shownPlaidAccounts.has(accountId) ||
      transactionSource !== "Manual" ||
      !isFiniteNumber_(amount) ||
      !isNonEmptyString_(transactionMetadata)
    ) {
      continue;
    }

    let parsed: { flaggedForMatching?: boolean };
    try {
      const value = JSON.parse(transactionMetadata) as unknown;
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
// oxlint-disable-next-line no-unused-vars -- Called by a formula in Calc:Balances.
function BALANCE_ADJUSTMENTS(
  transactionAccountIds: BalanceAdjustmentInput[][],
  transactionSources: BalanceAdjustmentInput[][],
  amounts: BalanceAdjustmentInput[][],
  metadata: BalanceAdjustmentInput[][],
  accountIds: BalanceAdjustmentInput[][],
  accountSources: BalanceAdjustmentInput[][],
  visibility: BalanceAdjustmentInput[][],
): Array<[string, number]> {
  return sumFlaggedBalanceTransactions_(
    transactionAccountIds,
    transactionSources,
    amounts,
    metadata,
    accountIds,
    accountSources,
    visibility,
  );
}
