# Stop writing Plaid change details to transaction Metadata

**Status** — Proposal requiring human review and approval before implementation.

[GitHub issue #37](https://github.com/sferguson12/common-cents/issues/37)

## Workflow and requirements

Plaid sync saves posted transaction changes by account in Firestore, the owner's cloud database. The owner reviews a batch of those changes and chooses **Import Batch**. The Apps Script code attached to the workbook reloads the batch, uses the account mapping to insert rows in the Transactions tab, and tells the private API that the batch was imported after the spreadsheet writes succeed. [Plaid sync and import design](0034-sync-posted-transactions-from-plaid.md)

Issue #37 removes `plaidChangeKind` and `plaidChangeId` from the `Metadata` cell, the optional JSON field on each transaction row. The requirement applies to rows inserted by future imports, including imports of batches already waiting in Firestore. Existing row contents are outside the operation's scope. Each posted addition or modification still gets a separate row with a new internal `Transaction ID`. `Source` stays `Plaid`, `Source Transaction ID` keeps the Plaid transaction's ID, and a modification uses the full revised amount with the same sign convention as an addition. The earlier row keeps its original values. [Transactions tab](0001-transactions-tab.md)

## Proposed design

Stop assigning Plaid change details when Apps Script builds a row. The existing row builder starts with blank cells and fills the fields it needs, so omit the `Metadata` assignment and let the same rectangular sheet write leave that cell blank on each newly inserted row. Keep the Transactions schema and the current set of mapped columns used by the insertion helper to carry row formatting and validation onto new rows. A separate clear operation would add another sheet write without improving the result. Upon approval, this proposal supersedes the instruction in the issue #34 design to put the change details in the ledger for audit. [Plaid row builder](../../src/apps-script/server/PlaidTransactions.ts) · [Shared row insertion](../../src/apps-script/server/shared/TransactionRows.ts) · [Apps Script range writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>)

Keep `kind` (`added` or `modified`) and `changeId` in the existing staged batch contract. The review dialog continues to show the change kind. The change ID identifies a change within its batch and is separate from the Plaid transaction ID stored in the ledger. Applying the change at the sheet boundary removes a copy of these details from the owner's ledger while keeping batch storage, retention, authentication, and permissions as designed. [Staged batch types](../../src/cloud-run/shared/transaction-batches.ts) · [Import review dialog](../../src/apps-script/client/dialogs/PlaidTransactionImport/PlaidTransactionImport.ts)

Continue to acknowledge the entire batch only after all sheet writes and `SpreadsheetApp.flush()` succeed. If a write or flush fails, report the failure and keep the batch eligible for retry. A partial write can leave inserted rows, and retrying the batch can add them again. If acknowledgment fails after the writes, report that the transactions were written and direct the owner to refresh before retrying. [Import failure handling](../../src/apps-script/server/PlaidTransactions.ts) · [Apps Script flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

## Validation for implementation

- Update the existing row mapping spec to cover both `added` and `modified` with populated change IDs in the input. Verify blank Metadata and preserve assertions for the full signed amount, internal ID, Plaid source and transaction ID, and other mapped fields. [Plaid row mapping spec](../../src/apps-script/server/PlaidTransactions.spec.ts)
- Use a workbook fixture with an existing Plaid row that has both properties. Import an addition and a modification for the same Plaid transaction ID. Verify one new row per change, distinct internal IDs, blank Metadata on the new rows, and the original row's values and Metadata preserved.

No open decisions remain beyond approval of the proposed change to the import row builder.
