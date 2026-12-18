# Import pending Plaid transactions for all mapped accounts at once

**Status** — Proposal requiring human review and approval before implementation.

[Issue #64 — Import pending Plaid transactions for all mapped accounts at once](https://github.com/sferguson12/common-cents/issues/64)

## Overview

Plaid sends notifications when transactions change. The existing background sync retrieves posted additions and modifications from Plaid and saves them in Firestore, the owner's cloud database. A **batch** contains the posted changes for one account from one sync. Several batches may be waiting for the same account. In issue #64, pending transactions means these posted transactions waiting for spreadsheet import.

Today, the owner chooses **Common Cents → Import Plaid Transactions…**, selects a batch, reviews its transactions, and imports it. The proposal adds **Common Cents → Import All Plaid Transactions…** beside that menu item. One dialog shows all pending batches, asks the owner to confirm the import, displays progress, and summarizes the results. The existing dialog remains available for reviewing and importing individual batches. [Current import menu](../../src/apps-script/server/SpreadsheetBootstrap.ts) · [Transaction sync and import design](0034-sync-posted-transactions-from-plaid.md)

Each account batch remains an independent unit of work. The application processes one batch at a time and acknowledges successful batches before proceeding. An individual batch failure is reported and the import continues. The owner can cancel after the current batch finishes.

## Established requirements and constraints

- Import all waiting, eligible transaction batches for mapped accounts across every linked institution, including multiple batches for one account.
- Leave unmapped accounts' batches staged while importing the mapped accounts' batches. Retain the existing per-account import workflow.
- Import uses staged data only. Plaid retrieval and staging continue through the separate background sync.
- Preserve the existing append-only behavior, account mapping, newest-first transaction placement, ledger field values, and eligibility rules, including the USD restriction.
- Mark an entire batch imported only after all of its spreadsheet writes and `SpreadsheetApp.flush()` succeed. Preserve the existing retention and retry behavior.
- As confirmed in the design discussion, show the pending batches rolled up by account, grouped by institution and sorted by Institution then Account. Require the owner's explicit confirmation before importing.
- Display a running tally as batches and accounts finish. Report failed batches during the import and in the final summary, and continue with later batches.
- Allow cancellation between batches, including between batches for the same account. The owner accepts the existing failed-batch and retry behavior, including the possibility of duplicate rows on retry after an incomplete import.

## Proposed workflow

1. The owner selects **Import All Plaid Transactions…**. Apps Script opens a custom modal dialog using the existing initialization check and guidance. The dialog loads the waiting batches across all linked institutions and resolves their account mappings.
2. Display the pending batch counts, with one row per account under its institution. Sort institutions alphabetically and accounts alphabetically within each institution. Identify unmapped accounts and show their batches as waiting for mapping. Show the total number of batches to import. **Import All** confirms the displayed work list, and **Cancel** closes the dialog before any writes. Enable import only after discovery succeeds and at least one batch has a mapped account.
3. Process the confirmed mapped batches sequentially, following the institution and account order shown in the dialog. Each completed batch updates its account row and the overall tally. When all of an account's batches have been attempted, its row shows the completed totals, including any failures or skips. The owner can see the current account and the progress of the whole import. An individual batch failure appears in the tally with its reason and processing continues.
4. The owner can select **Cancel** while the import is running. The dialog displays “Stopping after current batch…” and waits for the current batch's result. It records that result and stops submitting further batches.
5. When the work list finishes or cancellation takes effect, leave the result visible in the dialog. The final summary includes acknowledged batches and transactions, skipped and failed batches with reasons, batches waiting for mapping, and any batches left unstarted by cancellation. The owner closes the dialog when finished. Each new run discovers the ready, unexpired batches again, including any new batches staged since the previous confirmation.

## Preview and progress dialog

Add a dialog under `src/apps-script/client/dialogs/` following the existing [source layout](../source-layout.md). The client calls server functions in `PlaidTransactions.ts` using `google.script.run`, the Apps Script interface for asynchronous calls from HTML dialogs. A success or failure callback reports the result of each call. [Apps Script custom dialogs](https://developers.google.com/apps-script/guides/dialogs#custom_dialogs) · [`google.script.run` reference](https://developers.google.com/apps-script/guides/html/reference/run)

### Discover and display the pending batches

Apps Script obtains the linked institutions from the private API, the authenticated service that exposes staged records to the spreadsheet, then lists waiting batches for every returned institution. Read the Accounts tab through **Tab Layout**, the workbook's logical column map. Match each batch to the row whose `Source = Plaid`, `Source Connection ID` is the Item ID (the Plaid institution connection identifier), and `Source Account ID` is the Plaid account ID. Mapping is the eligibility criterion regardless of the account's Visibility or Closed Date. Reuse the existing batch discovery and mapping lookup in `PlaidTransactions.ts`. A failed institution list, batch list or mapping read prevents confirmation, since discovery is incomplete. [Account mapping design](0032-discover-and-map-plaid-accounts.md) · [Current mapping lookup](../../src/apps-script/server/PlaidTransactions.ts)

Use the linked institution name and the mapped account's name from Accounts. For institutions with pending unmapped batches, retrieve the stored Plaid account names and masks through the existing `/plaid/items/accounts` endpoint. This lookup uses saved Firestore data. Match the labels by Item ID and account ID and display unmapped accounts as waiting for mapping. Use the existing ID-based account label when a saved label is unavailable, including a failed label lookup, since the batch listing already identifies the unmapped account. Use “Linked institution” for a missing institution name.

Return the existing batch option shape to the dialog. The discovery call returns the entire list, including an empty array if there are no waiting batches, or raises an error on incomplete discovery. The existing single-batch dialog can continue using its existing listing function with the shared discovery logic.

```ts
type PlaidImportBatchOption = {
  itemId: string;
  batchId: string;
  accountId: string;
  institutionName: string;
  accountLabel: string;
  syncedAt: string;
  mapped: boolean;
};
```

Group rows by displayed institution name and identify accounts within those groups by the Item ID and account ID pair. Account names are display labels and may repeat. Sort the institution groups and their account rows by their displayed names, ascending and case-insensitive, as in the existing mapping dialog. Keep this order throughout the preview, progress display and final results. Show the number of waiting batches for each account and the total number for mapped accounts. The batch listing provides batch counts without transaction counts. Retrieve transaction payloads only during the confirmed import.

### Run and cancel the import

The dialog holds the confirmed batch list and the results in memory. Submit a single `importPlaidTransactionBatch(itemId, batchId)` call for each mapped batch, in the displayed institution and account order. Keep the listed batch order within each account. Wait for its callback, update the display, then submit the next batch. Each call independently retrieves, validates, writes, flushes and acknowledges the batch. An error callback also completes that attempt and allows the next batch to run.

Update the preview's account rows in place. For each mapped account, display the number of batches attempted out of its pending total, the imported transaction and batch counts, any skips and failures with reasons, and the batches remaining. An account is complete when all its planned batches have returned a result. The overall tally shows accounts completed out of mapped accounts, acknowledged transaction and batch totals, failed and skipped batches, and batches remaining. Unmapped account rows retain their waiting-for-mapping counts. Count transactions only from acknowledged batch results.

During the import, disable the confirmation action and keep **Cancel** available. Cancel sets a local stop flag so the next callback records the current result and ends the run. Apps Script's dialog API has no method to abort an active server call. A successfully written current batch completes its acknowledgment. Any subsequent unstarted batches remain staged, even when they belong to the same account. The cancellation summary uses the same account rows and overall totals, identifies the run as canceled, and shows how many planned batches were left unstarted. [Apps Script client API methods](https://developers.google.com/apps-script/guides/html/reference/run#methods)

## Private API and data model

Use the existing request and response contracts below. `itemId` and `batchId` are strings. All API timestamps are ISO 8601 UTC strings. [Private API implementation](../../src/cloud-run/private-api/private-api.ts) · [Transaction batch store](../../src/cloud-run/shared/transaction-batches.ts)

| Request                                                                           | Successful response and use                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /plaid/items`                                                                | `{ items: Array<{ itemId: string; institutionName: string \| null }> }`. Discover every linked institution.                                                                                                                                                                                                                                                                                                                 |
| `POST /plaid/transactions/batches` with `{ itemId: string }`                      | `{ historyStatus: HistoryStatus; syncError: SyncError; batches: Array<{ batchId: string; accountId: string; syncedAt: string; expiresAt: string }> }`. Discover ready, unexpired batches for that institution. `HistoryStatus` is `"loading" \| "complete" \| "unknown"`, and `SyncError` is `"retryable" \| "item_login_required" \| null`. Already staged batches are eligible independently of sync progress and errors. |
| `POST /plaid/items/accounts` with `{ itemId: string }`                            | `{ accounts: Array<{ accountId: string; name: string; officialName: string \| null; mask: string \| null; type: string; subtype: string \| null }> }`. Obtain the stored labels for unmapped accounts at that institution.                                                                                                                                                                                                  |
| `POST /plaid/transactions/staged` with `{ itemId: string; batchId: string }`      | `{ batchId: string; accountId: string; changes: StagedChange[] }`. Retrieve a batch's changes for import.                                                                                                                                                                                                                                                                                                                   |
| `POST /plaid/transactions/acknowledge` with `{ itemId: string; batchId: string }` | `{ status: "imported"; importedAt: string; expiresAt: string }`. Acknowledge that complete batch after the spreadsheet writes succeed.                                                                                                                                                                                                                                                                                      |

`StagedChange` is the existing posted-change payload with `kind: "added" | "modified"`, string fields `changeId`, `transactionId`, `postedDate`, and `name`, number `plaidAmount`, and `string | null` fields `isoCurrencyCode`, `unofficialCurrencyCode`, `merchantName`, `originalDescription`, and `checkNumber`. Its posting date uses `YYYY-MM-DD`. The batch's `accountId` applies to every change.

The existing API returns `404` when a requested batch is unavailable or belongs to a different Item, `400` for malformed input, and `503` for a storage service failure. It records acknowledgments using the batch's Item and batch IDs. One Firestore transaction sets the batch status to `imported` and changes the batch and page expiry timestamps to three days from import. The original staging expiry is 90 days from sync. A repeated acknowledgment of an imported batch returns its original timestamps. The proposal uses the existing cloud endpoints, infrastructure, collections and statuses. [Transaction batch lifecycle](0034-sync-posted-transactions-from-plaid.md#batch-retention-in-firestore)

## Shared batch import and spreadsheet writes

Both dialogs use the existing server-side batch import function in `PlaidTransactions.ts`. Extend its result so that the client can count imported transactions, skipped batches and failed batches without interpreting message text. The existing single-batch review dialog continues to display the result message and refresh its list after a successful import.

```ts
type PlaidBatchImportResult =
  | { status: "imported"; message: string; transactionCount: number }
  | { status: "skipped" | "failed"; message: string };
```

For every batch being processed:

- Fetch its staged payload and resolve the destination using the Item ID and the returned account ID. Validate the complete payload and prepare the transaction rows and placement before changing the sheet. A batch is eligible only if all changes satisfy the current date and amount rules and carry `isoCurrencyCode = "USD"` and `unofficialCurrencyCode = null`. A batch containing an ineligible change remains staged in its entirety.
- Use the current Plaid row builder. Each addition and modification creates a new ledger row with its own internal Transaction ID. Preserve the Plaid transaction ID in Source Transaction ID and use the full negated Plaid amount. Copy the mapped account values and all other existing ledger fields, including the workbook-local Date Added and blank Metadata. Preserve literal provider text. [Ledger fields](0034-sync-posted-transactions-from-plaid.md#ledger-fields) · [Metadata decision](0037-stop-writing-plaid-change-metadata.md)
- Use the existing date placement and insertion helper. Insert new rows immediately above the first existing row with the same or an older date, or after all existing transactions when the new dates are older. Compute positions against the current Transactions tab for each batch so earlier batches' rows participate in placement. Insert whole rows and write the new rows only. Earlier transaction values, their relative order, and the owner's cells alongside them stay intact.
- After all writes for this batch and `SpreadsheetApp.flush()` succeed, acknowledge this batch through the private API. Return `imported` with the number of changes only after acknowledgment succeeds. Successful spreadsheet writes and flush are the sheet-write completion boundary. [Apps Script flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

## Failures and import results

The all-account dialog reports each batch's result as it returns, and retains its details in the final summary. Display the institution, account and reason for every skipped or failed attempt, identifying the affected batch. The following outcomes guide the existing batch operation and the new dialog.

| Outcome                                                               | Behavior                                                                                                                                                                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No waiting batches, or all batches waiting for mappings               | Show the applicable message and counts. Import is disabled.                                                                                                                                          |
| Institution/batch listing or mapping-read failure during discovery    | Report the loading failure. Import is disabled.                                                                                                                                                      |
| Unsupported currency or invalid transaction date or amount            | Report the batch as skipped with the reason. Continue processing.                                                                                                                                    |
| Batch no longer available (`404`), or account unmapped at import time | Report the batch as skipped with the reason. Continue processing.                                                                                                                                    |
| Other preparation or fetch service failure during batch import        | Report the batch as failed. Continue processing.                                                                                                                                                     |
| Spreadsheet write or flush fails                                      | Report the batch as failed and ask the owner to review Transactions before retrying. Some rows may have been inserted. The batch remains staged. Continue processing.                                |
| Acknowledgment fails or its response is lost                          | Report the batch as failed and explain that the rows were written and acknowledgment failed. Ask the owner to review Transactions and refresh the waiting list before retrying. Continue processing. |
| The dialog receives a failed server-call response                     | Report the batch as failed and ask the owner to review Transactions before retrying, since the request may have written rows. Continue processing.                                                   |

The owner may run the menu again after resolving the reported problems. The private API lists ready batches, so a successfully acknowledged batch stays out of a later run. An unacknowledged batch is retried in full, which may append duplicate rows when some or all rows were written previously. Preserve earlier writes and leave any cleanup to the owner. The application attempts each planned batch once per run. This preserves the existing retry behavior the owner has accepted.

An example completed summary is “Imported 42 transactions in 5 batches. 1 batch failed, 1 skipped, and 2 waiting for account mapping.” A canceled summary also reports the number of planned batches left unstarted. Keep the detailed results visible so the owner can identify the affected accounts and batches. Counts of imported transactions include only the successful results received by the dialog.

## Decisions and tradeoffs

Sequential calls reuse the existing spreadsheet writer and acknowledgment for each batch. They require repeated batch retrieval, date reads, writes, flushes and acknowledgment calls, and keep memory use bounded to one transaction payload at a time. A batch failure affects its own staging and retry outcome. The running tally and cancellation operate at this established batch boundary.

Apps Script currently allows six minutes per execution. With one execution to discover the work and a separate execution for each batch, that limit applies to each call. The full import can span longer than six minutes, subject to Apps Script's other quotas. Validate practical performance with a representative backlog and keep the dialog open to receive results. Closing the dialog ends the client's ability to dispatch more batches or show the final summary. Later runs discover the remaining ready batches. [Apps Script execution quotas](https://developers.google.com/apps-script/guides/services/quotas#current_limitations)

The proposal assumes the owner's single spreadsheet session. The preview, live tally, continue-on-failure behavior and cancellation between batches have been agreed with the owner. There are no further open design decisions beyond review of this revised proposal.

## Security and data ownership

All discovery, payload retrieval, mapping, writes and acknowledgments run in Apps Script with the owner's identity, using the existing authorized private API and spreadsheet scopes. The dialog receives batch identifiers, account labels, counts and result messages. Transaction payloads remain server-side for the all-account import, within the owner's cloud project and bound Apps Script, and the client keeps progress in memory for the current dialog. Apps Script writes only the destination Transactions tab, and the API updates only the acknowledged batch and its page expirations. Plaid credentials and access tokens remain with the existing cloud sync worker. Keep financial payloads and credentials out of application logs, render labels and messages as text in the dialog, and use the existing `Cache-Control: no-store` responses. [Private API authentication](0028-private-cloud-run-hello-endpoint.md) · [Current infrastructure roles](../../infrastructure/production/iam.tf)

## Implementation validation

- Verify the new menu action is available beside the existing dialog, and that the initialization guidance appears for an uninitialized workbook.
- Discover mapped and unmapped accounts from multiple institutions in unsorted order with several batches for one account. Verify one row per account, grouping, alphabetical Institution then Account sorting, pending batch counts and friendly labels. Include repeated account names, an unavailable stored label, and an account ID repeated under different Items. Confirm no payload fetches, sheet writes or acknowledgments occur before confirmation. Cancel the preview and verify it writes nothing.
- Import all confirmed mapped batches in sequence. Verify the live tally updates after each result and the corresponding account completes after its last attempt. Confirm the final display retains the same order and totals, and unmapped batches stay staged. Add a batch after the preview, and verify it becomes eligible on the next run.
- Verify ready batches are eligible irrespective of sync progress and that the menu makes no requests to Plaid. Check the resulting ledger's global newest-first order, placements for equal dates, account values, literal text, original rows and adjacent owner data. Verify additions and modifications for the same Plaid transaction ID retain distinct internal IDs and full amounts, with blank Metadata on new rows.
- Verify that every acknowledgment follows successful writes and flush for its batch. Exercise unsupported currency, invalid date or amount, an unavailable batch, a failed fetch, a write failure, a failed flush and a failed acknowledgment. Verify each unsuccessful outcome appears in the live and final tallies, later batches are still attempted, and earlier acknowledged batches stay imported. Exercise the dialog's server-call failure handler as well. Verify subsequent discovery lists remaining ready batches according to the existing retention and acknowledgment rules.
- Cancel while a batch is running in an account with multiple batches. Verify the current call finishes and its result is counted, including acknowledgment when successful. Verify no subsequent call is submitted, the remaining count is correct, and a new run discovers the unstarted batches.
- Exercise an empty staging list, a list with no mapped accounts and an incomplete discovery. Confirm the dialog prevents import and explains the outcome. Verify the original per-account review and import workflow continues to function using the shared implementation.
- Exercise a representative backlog across institutions in a disposable workbook with staging fixtures, checking elapsed time, progress, per-call execution limits and final counts. Run the targeted Apps Script specs and full test suite during implementation.
