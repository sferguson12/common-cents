type PlaidBalanceBatch = {
  batchId: string;
  itemId: string;
  accountId: string;
  syncedAt: string;
  balance: number;
  isoCurrencyCode: string | null;
  unofficialCurrencyCode: string | null;
};

type PlaidBalanceImportResult =
  | {
      status: "imported";
      importedCount: number;
      unmappedCount: number;
      unsupportedCurrencyCount: number;
      message: string;
    }
  | { status: "failed"; message: string };

type PlaidBalanceScope = { itemId: string; plaidAccountId: string; accountId: string };

// oxlint-disable-next-line no-unused-vars -- Called from the spreadsheet menu.
function importPlaidBalances(): PlaidBalanceImportResult {
  if (!hasSpreadsheetInitializationRecord_()) {
    showDialogOrInitializationRequired_(
      "InitializationRequired",
      "Initialize spreadsheet first",
      380,
      150,
    );
    return { status: "failed", message: "Initialize the spreadsheet before updating balances." };
  }
  const result = importPlaidBalanceRecords_();
  SpreadsheetApp.getUi().alert(result.message);
  return result;
}

// oxlint-disable-next-line no-unused-vars -- Called from the bulk transaction import dialog.
function importPlaidAccountBalances(
  itemId: string,
  accountId: string,
): PlaidBalanceImportResult | { status: "skipped"; message: string } {
  const mapping = readPlaidAccountMappings_().find(
    (candidate) => candidate.itemId === itemId && candidate.plaidAccountId === accountId,
  );
  if (!mapping)
    return {
      status: "skipped",
      message: "This Plaid account is not mapped; balances remain waiting.",
    };
  return importPlaidBalanceRecords_({
    itemId,
    plaidAccountId: accountId,
    accountId: mapping.accountId,
  });
}

function importPlaidBalanceRecords_(scope?: PlaidBalanceScope): PlaidBalanceImportResult {
  const importedAt = new Date();
  let rowsMayHaveBeenWritten = false;
  let writtenCount = 0;
  try {
    const response = plaidTransactionApiFetch_("GET", "/plaid/balances/batches");
    if (response.getResponseCode() !== HttpStatus.Ok)
      throw new Error("Could not load staged balances.");
    const batches = (JSON.parse(response.getContentText()) as { batches: PlaidBalanceBatch[] })
      .batches;
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error("The active spreadsheet is unavailable.");
    const accountTab = resolveTabLayout_(spreadsheet, [
      { id: "accounts", columns: ["accountId", "source", "sourceConnectionId", "sourceAccountId"] },
    ]).accounts;
    const accounts = readTabColumns_(accountTab, [
      "accountId",
      "source",
      "sourceConnectionId",
      "sourceAccountId",
    ]);
    const accountFor = (batch: PlaidBalanceBatch) => {
      if (scope)
        return batch.itemId === scope.itemId && batch.accountId === scope.plaidAccountId
          ? scope.accountId
          : undefined;
      const row = accounts.find(
        (value) =>
          value.source === "Plaid" &&
          value.sourceConnectionId === batch.itemId &&
          value.sourceAccountId === batch.accountId,
      );
      return row ? String(row.accountId) : undefined;
    };
    const selected = batches.filter((batch) => accountFor(batch) !== undefined);
    const mapped = selected
      .filter((batch) => batch.isoCurrencyCode === "USD" && batch.unofficialCurrencyCode === null)
      .map((batch) => ({ batch, accountId: accountFor(batch)! }))
      .sort((left, right) => right.batch.syncedAt.localeCompare(left.batch.syncedAt));
    const unmappedCount = scope
      ? 0
      : batches.filter((batch) => accountFor(batch) === undefined).length;
    const unsupportedCurrencyCount = selected.length - mapped.length;
    const written = mapped.map(({ batch }) => batch.batchId);
    if (mapped.length) {
      const write = recordPlaidBalanceHistoryBatch_(
        mapped.map(({ batch, accountId }) => ({
          accountId,
          balance: batch.balance,
          retrievedAt: new Date(batch.syncedAt),
        })),
        importedAt,
      );
      if (write.status !== "created") {
        const message =
          write.status === "uncertain"
            ? "The Balance History write may have completed. The batch remains staged; check Balance History before retrying."
            : write.message;
        return { status: "failed", message };
      }
      rowsMayHaveBeenWritten = true;
      writtenCount = mapped.length;
      try {
        SpreadsheetApp.flush();
      } catch {
        return {
          status: "failed",
          message: `Balance History rows were written (${written.length}), but the spreadsheet flush failed. The batch remains staged; check Balance History before retrying.`,
        };
      }
      try {
        const acknowledgment = plaidTransactionApiFetch_("POST", "/plaid/balances/acknowledge", {
          batchIds: written,
        });
        if (acknowledgment.getResponseCode() !== HttpStatus.Ok)
          return {
            status: "failed",
            message: `Balance History rows were written (${written.length}), but acknowledgment failed. Check Balance History before retrying.`,
          };
      } catch {
        return {
          status: "failed",
          message: `Balance History rows were written (${written.length}), but acknowledgment could not be confirmed. Check Balance History before retrying.`,
        };
      }
    }
    const message = `Imported ${written.length} balance(s). ${unmappedCount} waiting for account mapping; ${unsupportedCurrencyCount} skipped for currency.`;
    return {
      status: "imported",
      importedCount: written.length,
      unmappedCount,
      unsupportedCurrencyCount,
      message,
    };
  } catch (error) {
    return {
      status: "failed",
      message: rowsMayHaveBeenWritten
        ? `Balance History rows were written (${writtenCount}), but a later operation failed. The batch remains staged; check Balance History before retrying.`
        : error instanceof Error
          ? error.message
          : "Could not import Plaid balances.",
    };
  }
}
