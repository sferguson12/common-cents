# Import staged Plaid balance updates

**Status** — Proposal requiring human review before implementation.

[Issue #55 — Import staged Plaid balance updates](https://github.com/sferguson12/common-cents/issues/55)

## Overview

During a normal transaction sync, Common Cents collects the cached account balances included in Plaid's response and saves them in Firestore, the owner's cloud database. Later, the owner selects **Common Cents → Update Balances** in Google Sheets. The menu imports waiting current balances across mapped accounts at all institutions and inserts them in **Balance History**. A snapshot records one account's balance data at a point in time. If several current balances are waiting for one account, each gets its own row.

Plaid's Transactions webhook signals transaction changes, so a balance change alone may not trigger a snapshot. The sync response provides balances for accounts associated with returned transactions and excludes investment accounts. The menu reads the waiting records from Firestore through the private API. Holdings, on-demand refreshes, and real-time balance requests are outside this issue. [Plaid Transactions API](https://plaid.com/docs/api/products/transactions/#transactionssync) · [Plaid transaction update webhook](https://plaid.com/docs/api/products/transactions/#sync_updates_available)

## Confirmed requirements

- Use normal sync results as the only balance source. Keep each available snapshot and leave account records unchanged.
- Retain Plaid's current and available balances in staging. Use the current balance for the Balance History row and retain the available balance in Firestore for later use.
- Use the Common Cents sync time for Date and Time for every account, including Apple Card. Set Date Added to the date of the menu run in the workbook's time zone.
- Import the mapped accounts independently of unmapped accounts. Unmapped snapshots wait for a mapping for the rest of their staging period.
- Expire waiting snapshots 90 days after sync. After successful spreadsheet writes and `SpreadsheetApp.flush()`, acknowledge the import and expire the acknowledged snapshots three days after import. A failed sheet write leaves the affected records waiting. A retry may insert duplicate rows.

## Proposed design

### Capture balances during the existing sync

1. Read `accounts[].account_id`, `balances.current`, `balances.available`, and the balance currency codes from each `/transactions/sync` response page in the existing sync worker. `current` is Plaid's total amount held or owed, while `available` is the amount the institution makes available to withdraw. Plaid returns `null` when it cannot supply an amount. Stage an observation when at least one of the two amounts is present. Preserve both fields as reported, including sign, zero, and null. A positive current balance for a credit account represents an amount owed. [Plaid balance fields](https://plaid.com/docs/api/products/transactions/#transactionssync)
2. Collect balances independently of the posted transaction filter. During one paginated sync, an account can appear on several pages. Treat consecutive appearances with the same current amount, available amount, and currency codes for that account as a single observation. If either amount changes during the sync, retain the observations in the order received. Later successful syncs contribute their own snapshots, even when both amounts are the same.
3. Publish the collected snapshots in the existing Firestore transaction that makes transaction batches ready and advances the Plaid cursor, the bookmark used by the next sync. Generate the document references before entering that Firestore transaction. If fetching or publishing fails, the cursor does not advance and the existing task retry resumes from the saved cursor. The same commit can publish balances when the sync produced no posted transactions to stage. [Existing transaction sync design](0034-sync-posted-transactions-from-plaid.md) · [Firestore transactions](https://docs.cloud.google.com/firestore/native/docs/manage-data/transactions)

### Timestamp rule

The owner clarified that the balance timestamp in issue #55 is the Common Cents sync time. Capture `syncedAt` once after the final Plaid response page arrives and before staging. Use it for every snapshot from that sync and as the starting point for the 90-day retention period. Plaid's `balances.last_updated_datetime` does not participate in capture or import. [Plaid Transactions API](https://plaid.com/docs/api/products/transactions/#transactionssync) · [Balance History timestamp design](0047-balance-history-tab.md#plaid-balance-timestamp)

### Staging records and retention

Store each snapshot as a separate document in `balanceBatches/{batchId}`. A balance batch consists of one snapshot, so a mapped account can be imported while another account in the same sync waits. There is no transaction payload or child collection to retain.

| Field                                       | Type and meaning                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `itemId`, `accountId`                       | Strings identifying the Plaid institution connection (an Item) and its account.                             |
| `currentBalance`                            | Required field. Finite number or null from Plaid's `balances.current`.                                      |
| `availableBalance`                          | Required field. Finite number or null from Plaid's `balances.available`.                                    |
| `isoCurrencyCode`, `unofficialCurrencyCode` | Each is a string or null.                                                                                   |
| `syncedAt`                                  | Firestore timestamp captured by Common Cents when it completes the sync fetch.                              |
| `status`                                    | `"ready"` or `"imported"`.                                                                                  |
| `importedAt`                                | Firestore timestamp set by acknowledgment, initially null.                                                  |
| `expiresAt`                                 | Firestore timestamp. Initially `syncedAt` plus 90 days. After acknowledgment, `importedAt` plus three days. |

Configure a Firestore time to live (TTL) policy on `balanceBatches.expiresAt` using the same infrastructure configuration as transaction batch retention. TTL is automatic deletion after a specified time. Because deletion is asynchronous, the list operation checks `expiresAt` before returning records. Snapshots that contain only an available balance stay in Firestore for the initial 90-day period. Acknowledgment changes the status and expiration together for the records imported into the workbook. [Firestore TTL behavior](https://docs.cloud.google.com/firestore/native/docs/ttl) · [Existing TTL configuration](../../infrastructure/production/services.tf)

### Private API

Use the existing Cloud Run private API, authorized with the spreadsheet owner's Google identity. The API serializes timestamps as ISO 8601 UTC strings and returns `Cache-Control: no-store`. Keep the list and acknowledgment separate from the transaction routes, which have their own data and import lifecycle. [Private API authentication design](0028-private-cloud-run-hello-endpoint.md)

| Request                                                          | Success response                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /plaid/balances/batches`                                    | `{ batches: BalanceBatch[] }` for ready, unexpired records with a current balance across all Items. `BalanceBatch` has string fields `batchId`, `itemId`, `accountId`, and `syncedAt`, number `balance` from `currentBalance`, and `string \| null` fields `isoCurrencyCode` and `unofficialCurrencyCode`. |
| `POST /plaid/balances/acknowledge` with `{ batchIds: string[] }` | `{ status: "imported" }` after acknowledging the exact listed records in one Firestore transaction.                                                                                                                                                                                                        |

Return HTTP `400` for malformed acknowledgment input and `503` for a temporary storage failure. A missing or invalid referenced record, including one that has no current balance, is an integrity error. Return HTTP `500` with `{ error: "balance_acknowledgment_integrity_error" }`. The spreadsheet submitted the IDs of records already supplied for import, so changing the request cannot complete that acknowledgment. [HTTP 500 semantics](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.6.1)

Read and validate all referenced records in the Firestore transaction before issuing updates. If any record is missing or invalid, abort the entire transaction and leave all existing statuses and expiration timestamps unchanged. Accept already imported records on repeated acknowledgment and preserve their original import and expiration times. For ready records, update only the status and retention fields. A record fetched while eligible can still be acknowledged after its expiration time if the document exists and remains valid. Newly staged or unmapped batches stay ready for a later menu run. [Firestore transactions](https://docs.cloud.google.com/firestore/native/docs/manage-data/transactions)

### Write Balance History

1. Add **Update Balances** next to the manual **Update Balance…** menu item. Use the existing initialization guidance if the workbook has not been set up. Capture the menu run's start time once and fetch the waiting batches before writing. Resolve each batch through the `Plaid` Accounts mapping for `(Source Connection ID, Source Account ID)`. This supplies the Common Cents Account ID. An unmapped batch is skipped and stays ready. Mapping controls eligibility for Plaid imports, regardless of the account's Visibility or Closed Date. [Plaid account mapping design](0032-discover-and-map-plaid-accounts.md)
2. Follow the worksheet's USD convention. Leave mapped batches that have a non-USD or unknown currency staged until expiry and report how many were skipped. Other mapped USD batches can be imported in the same run. The Balance History schema stores a single numeric Balance without a currency field. Using the transaction importer's USD eligibility rule keeps a different currency from being displayed as dollars. [Balance History design](0047-balance-history-tab.md) · [Transaction import currency rule](0034-sync-posted-transactions-from-plaid.md#ledger-fields)
3. Reuse the existing Balance History writer's row values and placement rules. Resolve the sheet fields through **Tab Layout**, the workbook's logical column map. Copy the mapped account details, including Type, Class, and Account Status, as values at import time. Write the current amount to Balance and generate a Balance ID for each row. Convert `syncedAt` to Date and Time in the workbook's time zone, derive Month and Week from that Date, and derive Date Added from the run's start time in the same zone.
4. Read existing Date and Time once and prepare insertion groups for the run. Place rows newest first by Date and then Time, with new rows ahead of existing rows at the same time. Break ties among new rows by their UTC sync times, newest first. Insert groups starting at the lowest position on the sheet and work upward. Shift whole rows so existing records and the owner's cells alongside them move together. Carry existing formatting into the new rows and write only the 14 mapped history fields, using literal text for copied fields. Batch writes by insertion group and adjacent mapped columns where possible. This applies the same rules as manual balance entry without rescanning the history for every imported snapshot. [Balance History writer](../../src/apps-script/server/BalanceHistory.ts) · [Apps Script guidance on batch operations](https://developers.google.com/apps-script/guides/support/best-practices#use_batch_operations)
5. After all writes and `SpreadsheetApp.flush()` succeed, acknowledge the batches whose rows were written. A preparation failure leaves history untouched. A write or flush failure leaves every selected batch ready, with its original expiry. If the API reports an acknowledgment failure, tell the owner the rows were written and acknowledgment failed for that run. If the acknowledgment response is lost, tell the owner the rows were written and acknowledgment could not be confirmed. Leave any retry to the owner, who can inspect Balance History first. A subsequent menu run lists only ready batches. There is no row readback or partial progress tracking. [Apps Script flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

After the run, report the number of rows imported and counts waiting for account mapping or skipped for currency when applicable. If nothing is ready, say so. A run with nothing eligible to write needs no sheet writes or acknowledgment.

## Ownership and permissions

The existing sync worker accesses Plaid and Secret Manager. The private API reads and acknowledges balance batches in the owner's Firestore project under its current permissions. Apps Script accesses the workbook and calls the API with the owner's identity. The available amount stays in Firestore and is outside the private API's spreadsheet response. Keep credentials, raw Plaid responses, and balance amounts out of application logs. Balance History contains its existing spreadsheet values and Common Cents IDs. Use the deployment identity to configure TTL. [Current runtime roles](../../infrastructure/production/iam.tf) · [Firestore TTL permissions](https://docs.cloud.google.com/firestore/native/docs/ttl#permissions)

## Review and validation

Review the use of Plaid's current balance and native sign, the USD import rule, and the decision to keep a snapshot for each completed sync observation. The cloud and sheet writes are separate. The proposed acknowledgment boundary preserves importable data when a sheet write fails, with the same retry tradeoff as transaction imports.

- In Plaid Sandbox or sync response fixtures, stage balances for several accounts from multiple pages and syncs. Verify page repetitions and later observations follow the capture rule, a staging failure leaves the cursor unchanged, and balance records do not alter either account registry.
- Verify all observations from one completed fetch use the same Common Cents sync time. Include an Apple Card response fixture whose Plaid balance timestamp differs from the Common Cents sync time.
- Import in a workbook with staged balances from two institutions, multiple sync times for one account, and an unmapped account. Verify global Date and Time order, preserved existing rows and adjacent owner cells, date and time conversion near local midnight, and Date Added from the menu run. Map the waiting account and import its remaining snapshots on a later run.
- Verify both balance fields preserve numbers, zero, and null in staging. Verify a snapshot with different current and available amounts writes the current amount to Balance. Check that an available-only snapshot stays out of the import list and keeps its staging expiry.
- Verify signed USD balances, currency eligibility, 90-day expiry on staging, and three-day expiry on acknowledgment. Verify imported and expired batches are absent from the waiting list.
- Exercise a failed write or flush and a failed acknowledgment. Acknowledge several IDs with one missing record or a record without a current balance. Verify HTTP `500` with the integrity error code and unchanged status and expiry for the other records. Repeat a successful acknowledgment and verify that the original import and expiry times are preserved. Verify the menu reports the sheet write separately from the acknowledgment result and leaves any reimport to the owner.
