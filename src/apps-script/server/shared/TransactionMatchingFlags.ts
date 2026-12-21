type TransactionMatchingFlagInput = string | number | boolean | Date;

function isTransactionAwaitingMatching_(
  source: TransactionMatchingFlagInput,
  metadata: TransactionMatchingFlagInput,
): boolean {
  if (source !== "Manual" || !isNonEmptyString_(metadata)) return false;
  try {
    const parsed = JSON.parse(metadata) as unknown;
    return (
      parsed !== null &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      (parsed as { flaggedForMatching?: boolean }).flaggedForMatching === true
    );
  } catch {
    return false;
  }
}

// Apps Script custom functions are callable from spreadsheet formulas.
// oxlint-disable-next-line no-unused-vars -- Used by report formulas.
function AWAITING_MATCHING(
  sources: TransactionMatchingFlagInput[][],
  metadata: TransactionMatchingFlagInput[][],
): boolean[][] {
  return sources.map((row, index) => [
    isTransactionAwaitingMatching_(row[0] ?? "", metadata[index]?.[0] ?? ""),
  ]);
}
