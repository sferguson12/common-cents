type PlaidBalanceBatch = {
  batchId: string;
  itemId: string;
  accountId: string;
  syncedAt: string;
  balance: number;
  isoCurrencyCode: string | null;
  unofficialCurrencyCode: string | null;
};

type PlaidBalanceImportResult = { status: "imported" | "failed"; message: string };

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
  const importedAt = new Date();
  let rowsMayHaveBeenWritten = false;
  let writtenCount = 0;
  try {
    const response = plaidTransactionApiFetch_("GET", "/plaid/balances/batches");
    if (response.getResponseCode() !== 200) throw new Error("Could not load staged balances.");
    const batches = (JSON.parse(response.getContentText()) as { batches: PlaidBalanceBatch[] })
      .batches;
    if (!batches.length) {
      const result = {
        status: "imported" as const,
        message: "No Plaid balances are waiting to import.",
      };
      SpreadsheetApp.getUi().alert(result.message);
      return result;
    }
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
    const mapped = batches
      .flatMap((batch) => {
        const row = accounts.find(
          (value) =>
            value.source === "Plaid" &&
            value.sourceConnectionId === batch.itemId &&
            value.sourceAccountId === batch.accountId,
        );
        return row && batch.isoCurrencyCode === "USD" && batch.unofficialCurrencyCode === null
          ? [{ batch, accountId: String(row.accountId) }]
          : [];
      })
      .sort((left, right) => right.batch.syncedAt.localeCompare(left.batch.syncedAt));
    let unmapped = 0;
    let unsupportedCurrency = 0;
    const mappedIds = new Set(
      accounts
        .filter((row) => row.source === "Plaid")
        .map((row) => `${row.sourceConnectionId}\n${row.sourceAccountId}`),
    );
    for (const batch of batches) {
      if (!mappedIds.has(`${batch.itemId}\n${batch.accountId}`)) unmapped += 1;
      else if (batch.isoCurrencyCode !== "USD" || batch.unofficialCurrencyCode !== null)
        unsupportedCurrency += 1;
    }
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
        const result = { status: "failed" as const, message };
        SpreadsheetApp.getUi().alert(result.message);
        return result;
      }
      rowsMayHaveBeenWritten = true;
      writtenCount = mapped.length;
    }
    if (written.length) {
      try {
        SpreadsheetApp.flush();
      } catch {
        const result = {
          status: "failed" as const,
          message: `Balance History rows were written (${written.length}), but the spreadsheet flush failed. The batch remains staged; check Balance History before retrying.`,
        };
        SpreadsheetApp.getUi().alert(result.message);
        return result;
      }
    }
    if (written.length) {
      try {
        const acknowledgment = plaidTransactionApiFetch_("POST", "/plaid/balances/acknowledge", {
          batchIds: written,
        });
        if (acknowledgment.getResponseCode() === 200) {
          const result = {
            status: "imported" as const,
            message: `Imported ${written.length} balance(s). ${unmapped} waiting for account mapping; ${unsupportedCurrency} skipped for currency.`,
          };
          SpreadsheetApp.getUi().alert(result.message);
          return result;
        }
        const result = {
          status: "failed" as const,
          message: `Balance History rows were written (${written.length}), but acknowledgment failed. Check Balance History before retrying.`,
        };
        SpreadsheetApp.getUi().alert(result.message);
        return result;
      } catch {
        const result = {
          status: "failed" as const,
          message: `Balance History rows were written (${written.length}), but acknowledgment could not be confirmed. Check Balance History before retrying.`,
        };
        SpreadsheetApp.getUi().alert(result.message);
        return result;
      }
    }
    const result = {
      status: "imported" as const,
      message: `Imported ${written.length} balance(s). ${unmapped} waiting for account mapping; ${unsupportedCurrency} skipped for currency.`,
    };
    SpreadsheetApp.getUi().alert(result.message);
    return result;
  } catch (error) {
    const message = rowsMayHaveBeenWritten
      ? `Balance History rows were written (${writtenCount}), but a later operation failed. The batch remains staged; check Balance History before retrying.`
      : error instanceof Error
        ? error.message
        : "Could not import Plaid balances.";
    const result = {
      status: "failed" as const,
      message,
    };
    SpreadsheetApp.getUi().alert(result.message);
    return result;
  }
}
