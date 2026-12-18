# Import pending Plaid balances with account transactions

**Status** — Proposal requiring human review and approval before implementation.

[Issue #68 — Import pending Plaid balances with account transactions](https://github.com/sferguson12/common-cents/issues/68)

## Overview

Plaid transaction sync saves posted transaction changes and balance snapshots in Firestore, the owner's cloud database. A transaction batch holds one account's changes from a sync. A balance snapshot holds the current balance observed for an account at a particular sync time. Several transaction batches and balance snapshots can be waiting for an account.

When the owner imports transactions through **Import Plaid Transactions…**, Common Cents will automatically import the waiting balances for the selected account before writing its transactions. **Import All Plaid Transactions…** will import pending balances and transactions across all mapped accounts with waiting records, even accounts with only pending balances. The transaction import confirmation covers both types of import. The owner sees a result for both.

In a bulk import, process each account's balances before its transaction batches. The existing **Import Plaid Balances** menu action remains available to import balances independently.

## Requirements and constraints

Issue #68 establishes the following requirements.

- Automatically import any pending balances for an account when importing its transactions.
- Include the balance import result in the transaction import workflow without a separate selection.
- Keep the existing **Import Plaid Balances** menu action.

The owner also specified during design review that balances must be imported before transactions, and that the bulk transaction import must include pending balances for accounts with no pending transaction batches.

The existing [transaction sync and import design](0034-sync-posted-transactions-from-plaid.md), [all-account import design](0064-import-all-plaid-transactions.md), and [staged balance import design](0055-import-staged-plaid-balance-updates.md) establish the following constraints.

- Import reads staged data. Background sync continues to retrieve data from Plaid.
- Resolve the account mapping from Accounts through Tab Layout, the workbook's logical map of sheet names and columns. Mappings determine eligibility, independently of account visibility and closed date.
- Preserve the transaction eligibility and append behavior. Balance import includes snapshots with a current balance in USD and leaves other snapshots staged. The available balance retained in Firestore is outside Balance History.
- Preserve each kind of import's field values, ordering, and acknowledgment rules. Acknowledgment is the request to the cloud service to mark successfully written records imported. Successful spreadsheet writes and a successful `SpreadsheetApp.flush()` precede acknowledgment.
- The existing bulk transaction workflow processes one transaction batch at a time, reports individual results, continues after failures, and allows cancellation between batches.
- Only the owner operates the spreadsheet. A retry explicitly initiated by the owner may insert duplicate rows when an earlier write was incomplete or its acknowledgment failed.

## Proposed workflow

### Single-batch import

1. The owner opens **Import Plaid Transactions…**, reviews a transaction batch, and confirms the import. The review includes a short notice that pending balances will be imported automatically before transactions.
2. Apps Script, the code running on behalf of the spreadsheet, fetches the selected transaction batch, resolves its mapped account, checks transaction eligibility, and prepares the transaction rows and placement using the existing read-only preparation steps. If the batch is skipped or its preparation fails, return that outcome before attempting balances or making spreadsheet writes.
3. Request all waiting balance snapshots associated with that account, regardless of their sync time or relation to the transaction batch's sync. Insert one row per eligible snapshot into Balance History, flush, and acknowledge exactly those balance records. Retain the balance result.
4. Write the prepared transactions, flush, and acknowledge the transaction batch, including when there were no eligible balance snapshots or the balance import reported a failure.
5. Return both results together, including any skip, failure or uncertainty.

### Bulk import

1. The owner opens **Import All Plaid Transactions…**. Discover accounts across institutions with pending transaction batches, pending balance snapshots, or both. Display the accounts and their pending counts together, grouped by institution. The owner confirms the displayed work list once.
2. For each mapped account in the confirmed list, run a balance import first. Request the account's waiting balance snapshots at that time, insert all eligible snapshots into Balance History, flush, and acknowledge them. Report the balance outcome.
3. Attempt that account's listed transaction batches in their existing order, one batch at a time. A balance failure or empty balance selection still allows the transaction attempts. An account with only pending balances is complete after its balance attempt. A skipped or failed transaction batch has no effect on its account's earlier balance result.
4. Continue the account list, reporting results as each balance operation or transaction batch finishes. The owner can cancel after the current operation. Report the completed and unstarted work when the run finishes.

For example, suppose checking has two waiting transaction batches and three balance snapshots, and savings has only a waiting balance snapshot. The bulk run imports the three checking snapshots before its two transaction batches and also imports the savings snapshot. If checking's transaction batches subsequently fail or are skipped, its acknowledged balances remain imported. A bulk run that has only pending balances works through the same dialog and confirmation.

## Apps Script design

### Discover the bulk account list

Extend `getPlaidTransactionImportAllOptions()` in [PlaidTransactions.ts](../../src/apps-script/server/PlaidTransactions.ts). Reuse the existing list of waiting transaction batches and add a listing of waiting balance snapshots from the existing balance API. Resolve the union of accounts using the Item ID (Plaid's identifier for the institution connection) and Plaid account ID. Include each account at most once with a pending count for each type of record, including accounts whose transaction count is zero.

Reuse the existing linked institution names and account mapping lookup. In Accounts, match `Source = Plaid`, `Source Connection ID` to Item ID, and `Source Account ID` to Plaid account ID. Mapped accounts are displayed using their Common Cents account labels. For unmapped accounts, use the existing stored account label lookup and ID-based fallback. Include balance-only accounts in the same lookup. If the balance list contains an Item absent from the linked institution list, retain any applicable account mapping and use the existing institution name fallback when a name is unavailable. A failure to discover transaction batches, balance snapshots, or mappings prevents confirmation because the proposed work list is incomplete.

Return the complete grouped account list to the dialog. The list contains counts of snapshots with a staged current balance, including snapshots currently ineligible for currency. Import eligibility is evaluated by the balance operation.

```ts
type PlaidBulkImportAccount = {
  itemId: string;
  accountId: string;
  institutionName: string;
  accountLabel: string;
  mapped: boolean;
  transactionBatches: Array<{ batchId: string; syncedAt: string }>;
  pendingBalanceCount: number;
};

type PlaidBulkImportOptions = { accounts: PlaidBulkImportAccount[] };
```

The account ID in this contract is the Plaid account ID. The server resolves the destination sheet account from the mapping during import. Follow the existing [all-account transaction import ordering](0064-import-all-plaid-transactions.md): group by institution name and sort by institution and then account name, preserving the listed transaction batch order within an account. Use the same ordered account list for preview, progress and results.

### Share the balance import operation

The existing menu entry, `importPlaidBalances()`, combines balance selection, worksheet insertion, acknowledgment, and an alert. Extract an internal balance import operation in [PlaidBalanceImport.ts](../../src/apps-script/server/PlaidBalanceImport.ts) that carries out those data operations and returns a structured result. The menu entry retains initialization guidance and presents the result with its existing spreadsheet alert. The transaction importer calls the internal operation directly. The internal operation has no dialog or alert side effects.

The operation accepts two scopes, defined by the caller in server code.

- **All accounts.** The standalone menu resolves the existing mappings for the waiting balance records and imports all eligible mapped snapshots. Retain its counts of records waiting for mapping and skipped for currency.
- **One account.** The server supplies the Item ID, Plaid account ID, and resolved Common Cents account ID. Filter the returned balance records by both Item ID and Plaid account ID before selecting records for insertion or acknowledgment. Use the same Accounts mapping rule as the transaction import to choose the destination account.

In the single-batch workflow, resolve this account scope using the staged transaction payload and its existing server-side mapping lookup in [PlaidTransactions.ts](../../src/apps-script/server/PlaidTransactions.ts). In the bulk workflow, expose an Apps Script function `importPlaidAccountBalances(itemId: string, accountId: string)` that resolves the mapping for the confirmed account's Item ID and Plaid account ID, then calls the same internal balance operation. If the account has no mapping at import time, return a skipped result and leave its balance snapshots waiting. If reading the mapping or importing balances fails, return a failed result. The dialog supplies the account identifiers from the confirmed group. The server resolves the destination Balance History account.

For the chosen scope, reuse the existing currency restriction (`isoCurrencyCode = "USD"` and `unofficialCurrencyCode = null`), current balance value, and sync timestamp. Capture the balance import start time before loading the balance list for that invocation and use its workbook-local date for Date Added. Reuse `recordPlaidBalanceHistoryBatch_` in [BalanceHistory.ts](../../src/apps-script/server/BalanceHistory.ts) for the whole selected set. It prepares the existing row fields and places new rows in newest-first Date and Time order across the entire history. Preserve its whole-row insertion, formatting and literal text handling. If the selection is empty, skip Balance History writes, flush and balance acknowledgment.

### Share the transaction import operation

Both transaction dialogs already call `importPlaidTransactionBatch`. Continue to use the same transaction preparation, write and acknowledgment logic in both. The single-batch dialog uses this entry point for the combined import. It prepares the transaction batch, invokes the scoped balance operation, then executes the transaction write and acknowledgment logic. Ordinary balance failures allow transaction import to proceed, and a later transaction failure preserves the earlier balance result.

The bulk dialog calls `importPlaidAccountBalances` once per account before calling a transaction-only entry point, `importPlaidBulkTransactionBatch(itemId: string, batchId: string)`, for each of the account's transaction batches. These functions are internal steps in the confirmed bulk workflow. Keep their processing in the shared server operations. This gives balance-only accounts the same balance import path as accounts with transactions and makes each account independent of the eligibility or success of its transaction batches. It also avoids another balance listing on every transaction batch and any need for a client flag to suppress repeated balance imports. Each dialog invokes the balance operation automatically.

Use a typed result that lets the dialogs count acknowledged rows and display each result without interpreting message text.

```ts
type PlaidBalanceImportResult =
  | {
      status: "imported";
      importedCount: number;
      unmappedCount: number;
      unsupportedCurrencyCount: number;
      message: string;
    }
  | { status: "failed"; message: string };

type PlaidScopedBalanceImportResult =
  | PlaidBalanceImportResult
  | { status: "skipped"; message: string };

type PlaidTransactionImportResult =
  | { status: "imported"; transactionCount: number; message: string }
  | { status: "skipped" | "failed"; message: string };

type PlaidTransactionBatchImportResult =
  | {
      status: "imported";
      transactionCount: number;
      message: string;
      balances: PlaidBalanceImportResult;
    }
  | {
      status: "skipped";
      message: string;
      balances: { status: "not_attempted"; reason: "transaction_not_prepared" };
    }
  | {
      status: "failed";
      message: string;
      balances:
        | PlaidBalanceImportResult
        | { status: "not_attempted"; reason: "transaction_not_prepared" };
    };
```

A successful balance result has an imported count of zero when nothing was eligible or awaiting import. The scoped operation reports zero unmapped snapshots because the scope already identifies a mapped account. It counts unsupported currency only for snapshots belonging to that account. A failed result provides the reason and any relevant uncertainty about writes or acknowledgment. The caller counts only confirmed acknowledgment successes. The bulk balance function returns `PlaidScopedBalanceImportResult` and the bulk transaction function returns `PlaidTransactionImportResult`. The single-batch function returns the combined `PlaidTransactionBatchImportResult` whose `transaction_not_prepared` reason identifies a skipped batch or a failure before the balance stage.

### Present results in the dialogs

The [single-batch dialog](../../src/apps-script/client/dialogs/PlaidTransactionImport/PlaidTransactionImport.ts) shows the balance outcome and the transaction outcome together after the owner selects Import Batch. Examples include “Imported 3 balances. Imported 12 transactions.” and “No Plaid balances are waiting to import. Imported 12 transactions.” Include the unsupported currency count when applicable. Show the successful balance count even when the subsequent transaction import fails. Preserve the outcome in a result area when the dialog refreshes its transaction list, so a loading message or a newly displayed batch does not erase the balance result. Clear the previous result when the next import begins.

The [all-account dialog](../../src/apps-script/client/dialogs/PlaidTransactionImportAll/PlaidTransactionImportAll.ts) displays one row for every discovered account. Show both pending transaction batch count and pending balance snapshot count, including zero counts, and mark unmapped accounts as waiting for mapping. Enable confirmation when there is at least one mapped account with either kind of pending record. An import with only mapped pending balances can therefore proceed through this menu. A preview with no mapped accounts having pending records explains that there is nothing available to import or that records are waiting for mapping. One confirmation covers all mapped accounts in the preview.

Construct the confirmed work list in display order. For each mapped account, add a balance operation followed by the account's listed transaction batches, if any. Schedule the balance operation even when the preview counted zero pending balances for an account with transactions, since new snapshots may have arrived before the import begins. At execution, the balance operation fetches the current pending list and imports all eligible snapshots for the account. The preview counts are observations at discovery time. Newly staged snapshots for confirmed accounts can be imported until their account's listing is fetched. Accounts absent from the confirmed list and snapshots arriving after an account's balance listing wait for a subsequent run. The transaction work list continues to use only the confirmed transaction batch IDs.

Call each work list operation using the existing sequential Apps Script dialog calls. Each account's balance operation is submitted only once. Show which account and operation are in progress. When a balance call returns, update its account row with the acknowledged count and any currency skip, failure, or uncertainty. When a transaction call returns, update its account row with the existing transaction counts and result. Keep balances and transactions counted independently even if one operation fails. A balance-only account completes when its one balance operation returns. An account with balances and transactions completes when its balance operation and every listed transaction batch have returned a result. Retain the results in dialog memory.

The running tally and final summary include completed accounts, acknowledged balance snapshots, balance snapshots skipped for currency, accounts with skipped, failed, or unconfirmed balance operations, and the existing transaction batch and transaction counts. Identify the affected accounts and reasons for balance failures and skips. Show the pending balance and transaction counts waiting for mapping for unmapped account rows.

A cancellation request stops submitting new operations once the current balance or transaction call has returned. Show which operation is finishing. Record its result, and leave any later operations unstarted. In particular, canceling during a balance call allows that balance call to finish and leaves that account's transaction batches unstarted. Include the counts of unstarted account balance operations and transaction batches in the cancellation summary. Preserve the already acknowledged balance and transaction counts.

## Private API and data model

Reuse the owner-authenticated private API and existing balance batch records. The cloud API already returns the ready, unexpired snapshots with a current balance from Firestore. The bulk discovery operation groups this list by account and the automatic importer filters a fresh list in Apps Script for the applicable account. This uses the existing endpoint and avoids a new route, request filter or database index. One listing for discovery and another listing per attempted account repeats a read of the available balances during bulk import. The proposal accepts that cost for the owner's existing single-user workflow. The account scope limits sheet writes and acknowledgment.

| Request                                                          | Success response and purpose                                                                              |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /plaid/balances/batches`                                    | `{ batches: BalanceBatch[] }`. List ready, unexpired snapshots with a current balance.                    |
| `POST /plaid/balances/acknowledge` with `{ batchIds: string[] }` | `{ status: "imported" }`. Acknowledge exactly the snapshots written and flushed in the balance operation. |

`BalanceBatch` has string fields `batchId`, `itemId`, `accountId`, and `syncedAt` (ISO 8601 UTC timestamp), a number `balance`, and `string | null` fields `isoCurrencyCode` and `unofficialCurrencyCode`. The existing transaction and balance record lifecycles retain their 90-day staging period and three-day retention after acknowledgment. Each acknowledgment affects only the records it references. See the [existing balance API contracts and acknowledgment error handling](0055-import-staged-plaid-balance-updates.md#private-api). Use the existing transaction endpoints and their current contracts. There are no schema, staging, cloud service or infrastructure changes.

## Failure behavior and reporting

Balances and transactions each have their own write, flush and acknowledgment boundary. Apps Script's `SpreadsheetApp.flush()` applies pending spreadsheet changes. For either dialog, the balance operation completes its writes, flush and acknowledgment attempt before the account's transaction rows are written. The two operations have separate results. After a reported balance failure, still attempt any planned transaction import using its own write, flush and acknowledgment rules. A successful transaction flush does not acknowledge any balance records from a failed balance operation. If a balance operation succeeds and a following transaction operation fails, the successful balance acknowledgment stands. [Apps Script spreadsheet flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

| Outcome                                                                                                                                | Behavior                                                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bulk discovery fails to list transactions, balances or mappings                                                                        | Report the loading failure and disable confirmation.                                                                                                                                                    |
| Bulk account is unmapped                                                                                                               | Leave both kinds of record staged and report the waiting counts.                                                                                                                                        |
| Bulk account has no mapping when its balance operation runs                                                                            | Report the balance operation as skipped. Its transaction batches, if any, use the existing mapping check when attempted.                                                                                |
| No waiting balance snapshots for an account being imported                                                                             | Report no pending balances and proceed to the account's transaction work, if any.                                                                                                                       |
| Some or all waiting balance snapshots have unsupported currency                                                                        | Import and acknowledge eligible snapshots only. Report the imported count and currency skip count.                                                                                                      |
| Balance list or worksheet preparation fails during import                                                                              | Report the balance failure. Leave the affected balances staged and proceed to any planned transaction import.                                                                                           |
| Balance write or flush fails                                                                                                           | Report the balance failure and possibility of rows already having been written as applicable. Leave the balance records unacknowledged and proceed to any planned transaction import.                   |
| Balance acknowledgment fails or its response is lost                                                                                   | Explain that Balance History rows were written and acknowledgment failed or could not be confirmed. Proceed to any planned transaction import. A subsequent run lists the records that are still ready. |
| Single-batch transaction is skipped or its preparation fails                                                                           | Preserve the existing transaction result and retry guidance. The single-batch balance stage has yet to run.                                                                                             |
| Bulk transaction preparation is skipped or fails, or transaction write, flush or acknowledgment fails after an attempted balance stage | Preserve and report the earlier balance result alongside the transaction result and its existing retry guidance.                                                                                        |
| Single-batch dialog receives a server error instead of the combined result                                                             | Report that the transaction batch and balance outcomes could not be confirmed. Preserve previously received results.                                                                                    |
| Bulk dialog receives a server error instead of a balance or transaction result                                                         | Report the current operation's outcome as unconfirmed. Preserve already reported balance and transaction results. Continue to later operations unless cancellation was requested.                       |

For balance write, flush or acknowledgment failures and unconfirmed outcomes, use the existing guidance to inspect Balance History before retrying. An unconfirmed transaction outcome also requires the existing advice to review Transactions before retrying. In the bulk dialog, retain the balance attempt's result or uncertainty for that account and continue with later transaction batches and other accounts. Do not initiate a second balance import for that account in the same run. Count confirmed balance acknowledgments even when transaction import fails or is canceled, and count confirmed transaction acknowledgments even when balance import fails.

The single-batch dialog receives both outcomes from one combined server call. In the bulk dialog, separate server calls for each account's balance operation and the individual transaction batches establish a cancellation boundary after each operation and preserve the result of an earlier balance import independently of any subsequent transaction call failure. A service interruption that prevents a call from returning its result can leave the dialog unable to confirm the operation. Apps Script calls from HTML dialogs are asynchronous and have success and failure callbacks. [Apps Script client API](https://developers.google.com/apps-script/guides/html/reference/run)

## Security and data ownership

Apps Script calls the private API with the owner's Google identity. The API uses its existing service permissions to read and acknowledge records in the owner's Firestore database. Plaid access tokens and credentials remain in the existing cloud services and Secret Manager. Balance amounts flow through the existing private API and server-side Apps Script balance writer. The dialogs need only results, counts and failure messages for balance imports. Keep balance data and credentials out of logs. Preserve the exact account and batch selection for writes and acknowledgment so this operation cannot consume another account's waiting balances. [Existing balance ownership and permissions](0055-import-staged-plaid-balance-updates.md#ownership-and-permissions)

## Review decisions and validation

The owner established the balances-first order and clarified that bulk import includes accounts with pending balances and no pending transaction batches. The single-batch dialog prepares its selected transaction batch before importing either kind of data to confirm its eligibility and mapping. The bulk dialog confirms the whole account work list and invokes the balance operation independently of the account's transaction batches. Any eligible balance for a confirmed account can therefore be imported, including when its pending transaction batches later turn out to be skipped or fail. Both workflows use the same balance and transaction import operations.

The bulk proposal uses one server call for balances before individual transaction batch calls for the account. This gives balance-only accounts the same workflow as accounts with pending transactions and permits cancellation after a balance call as well as after a transaction batch call. Both kinds of data retain their own acknowledgment boundaries. A balance import failure allows any planned transaction import to proceed, and a subsequent transaction import failure leaves successfully acknowledged balances imported. Combining acknowledgments into an all-or-nothing operation could require replaying successfully written records after a failure. These design choices are proposed for human review. No additional requirement questions are outstanding.

During implementation, update the associated Vitest specifications for the transaction and balance import server functions and both dialogs. Cover the following behavior.

- Single-batch import of an account with several balance snapshots, including snapshots from different syncs. Include balances for other accounts at the same Item and for a different Item with the same Plaid account ID. Verify exact account filtering, Balance History placement and acknowledgment identifiers.
- No waiting balances, and a mixture of supported and unsupported balance currencies. Preserve the standalone balance menu's mapping and currency skip reporting, initialization guidance and independent import of balance-only accounts.
- Bulk discovery with accounts having only transaction batches, only balance snapshots, or both, including multiple institutions and unmapped accounts. Verify the union of accounts, counts, mapping, sorting and labels. Confirm that bulk import works with only pending mapped balances and that discovery failures prevent confirmation.
- During bulk execution, verify that balances are attempted once per confirmed mapped account before its transaction batches, even for zero preview balances when new snapshots arrive before import. Verify that balance-only accounts are completed through their balance operation, and that records for unmapped accounts and accounts outside the confirmed list remain staged. Verify that a now-unmapped account is skipped at execution and that a lost or failed balance result does not trigger another automatic balance import in the same run.
- Balance list, preparation, write, flush and acknowledgment failures, including acknowledgment transport failure. Verify that single-batch transaction preparation precedes the balance operation, and balance writes, flush and acknowledgment precede transaction writes in both workflows in the success case. Verify that planned transaction import is attempted after each reported balance failure and that the two results are reported independently. Verify no balance acknowledgment after a failed balance write or flush, even if a subsequent transaction flush succeeds.
- Single-batch transaction skip and preparation failure with pending balances. Verify no balance import for that batch. Bulk transaction preparation skip or failure after balance import. Verify that an eligible balance is imported even if none of its account's transaction batches can be imported. Transaction write, flush and acknowledgment failure after a successful balance import in either dialog. Verify the earlier balance result is preserved and reported and its acknowledged snapshots are no longer ready.
- Report balance results in the single-batch dialog during transaction list refresh and in the bulk dialog's preview, running tally and final summary. Check independently confirmed counts, currency skips, failure details, balance-only accounts, uncertainty, and cancellation during either a bulk balance or transaction call. Verify cancellation records the current operation's result and leaves all subsequent operations unstarted, including the current account's transactions if cancellation occurred during its balance call. Verify later operations continue after reported failures when cancellation has not been requested.
- Exercise a representative multi-account backlog in a disposable workbook. Check call duration against Apps Script execution limits, preservation of existing sheet values and owner cells, and the results of a later standalone balance import. [Apps Script quotas and limits](https://developers.google.com/apps-script/guides/services/quotas)

Follow the project's test-first workflow and run the targeted specifications and full test suite during implementation.
