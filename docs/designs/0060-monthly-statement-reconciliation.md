# Monthly account statement reconciliation

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#60 — Add guided monthly account statement reconciliation](https://github.com/sferguson12/common-cents/issues/60).

## Overview

The owner records an account's opening balance and its as-of date when adding the account to Common Cents. To compare a bank or credit card statement with the ledger, the owner opens **Common Cents → Reconcile Account…** in Google Sheets. A modal dialog leads the owner through entering the account and statement details, reviewing transactions, and confirming the result. The first reconciliation starts from the account's opening balance. Each successful reconciliation records the statement date on the selected transactions and adds a row to **Reconciliation History**. The next statement uses that account's last reconciled closing balance as its opening balance.

**Tab Layout** already maps each logical field to its actual sheet and column. The reconciliation workflow uses those mappings to read the account and transaction information and write the result. No reference table is needed on individual sheets or in the dialog. [Tab Layout design](0005-tab-layout-tab.md)

## Established requirements

- Select an account, enter the statement closing date and balance, and review the relevant transactions whose **Statement Date** is blank.
- Show the previous closing balance, entered statement balance, calculated ending balance, and difference together. Let the owner exclude individual transactions that did not clear in time for this statement. Keep the excluded transactions available for a later reconciliation.
- Enable confirmation when the difference is zero. On confirmation, populate Statement Date for the included transactions and retain the statement closing date and balance in reconciliation history.
- Canceling before confirmation discards the entire review. To add a missing transaction, cancel the dialog, enter the transaction outside the reconciliation flow, and start again. Adding or editing transactions inside the wizard is a later enhancement.
- Use the existing stable Account ID and Transaction ID and resolve source and destination fields through Tab Layout. The Transactions schema already defines Statement Date as the closing date of the statement against which the row was reconciled. [Transactions design](0001-transactions-tab.md)
- The owner has approved adding an opening balance and its as-of date to account creation. These are static account fields. The first statement uses them as its starting point.
- The owner expects manual transaction matching to take place before reconciliation. If a downloaded transaction is already reconciled when a match is approved, preserve its Statement Date on the retained manual transaction row.

## Account opening balance

Extend the Accounts definition with two user input columns, initially placed after Group. The opening balance date is the calendar day at the end of which the owner knows the balance, and the opening balance is the balance at that time. Transactions after that day contribute to the first statement's reconciliation. For example, to start tracking transactions on January 1 with the prior year's final balance, enter December 31 as the opening balance date. Choose an opening date before the earliest transaction that should be reconciled, including outstanding activity.

| Header               | Logical column ID    | Storage and presentation                                             |
| -------------------- | -------------------- | -------------------------------------------------------------------- |
| Opening Balance Date | `openingBalanceDate` | Native Sheets date number, `m/d/yyyy`, left-aligned, 150 pixels wide |
| Opening Balance      | `openingBalance`     | Numeric dollars, `$#,##0.00`, right-aligned, 140 pixels wide         |

The workbook bootstrap registers both new fields in Tab Layout. Keep them visible and mark them as `input` in the Accounts tab definition because the values come from the owner. They are static account data, supplied at creation and preserved by later Common Cents operations. The owner can still edit the spreadsheet directly under its usual permissions.

Extend **Common Cents → Add Account…** with the required Opening Balance Date and Opening Balance fields. The date label and explanation establish that this is an end-of-day balance. Leave both fields blank initially so a zero balance is entered deliberately. Use the same date picker and dollar amount conventions as Update Balance, and accept valid dates up to today's date in the workbook time zone. Validate a complete, signed decimal USD amount with at most two decimal places. A credit card debt uses a positive balance, a card credit uses a negative balance, and zero is valid. The server enforces the same rules before creating the account.

Extend the existing `createManualAccount` request with required strings `openingBalanceDate` (in `YYYY-MM-DD` form) and `openingBalance` (the entered decimal). Keep its other fields and result contract. Resolve the two new columns by Tab Layout alongside the existing account fields. Write the validated native date and numeric balance in the new account row as part of the existing creation operation and clear the fields on successful submission. The existing account creation success boundary includes `SpreadsheetApp.flush()`. [Account creation implementation](../../src/apps-script/server/AccountCreation.ts) · [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json)

The Add Account dialog creates Manual and CSV accounts. Plaid mapping associates a provider account with a Common Cents account that has already been created. Its existing mapping operation preserves the same opening date and balance when it changes the account's Source to Plaid. Account creation stores the baseline in Accounts without creating any transaction, Balance History entry, or completed reconciliation. [Plaid account mapping design](0032-discover-and-map-plaid-accounts.md)

## Dialog workflow

Use the existing bound Apps Script modal dialog and shared visual styles. Add `Reconcile Account…` to the Common Cents menu, with the usual initialization prompt when the workbook has not been initialized. Keep the review in the dialog so the owner can cancel at either step without saving anything. [Source layout](../source-layout.md) · [Apps Script dialogs](https://developers.google.com/apps-script/guides/dialogs)

### 1. Enter statement details

Display an account selector, the last reconciled statement date and closing balance for the selected account, a statement closing date input, and an ending balance input. Initially leave the account, closing date, and balance inputs blank. The selector includes Accounts rows with Visibility `Show`, sorted by name, for all three account sources. A shown closed account is eligible for its final statement. Use the `Account Name (Account #) - Institution` label convention, omitting either optional component when absent, and the Account ID as its value.

The last reconciled date and balance are read-only values from Reconciliation History. If there is no previous record, tell the owner this is their first reconciliation for the account and display the account's saved opening balance date and amount in their place. The reconciliation dialog does not edit either starting balance.

Require a valid statement closing calendar date no later than today in the workbook's time zone. The closing date must be strictly later than the account's opening balance date for the first reconciliation, and strictly later than the last statement date for a subsequent one. A statement does not have to close exactly one month later. The owner enters the actual closing balance using the sign convention of the existing balance report. Zero is a valid amount and must be entered explicitly.

Select **Next** to load the transaction review. Disable the forward action during the load. Cancel and closing the dialog remain available because this step only reads the workbook. Show an actionable error if loading fails and keep the input available for correction or cancellation.

### 2. Review and confirm

Keep the selected account, statement closing date, and balances visible above a scrollable transaction list. Each row shows an inclusion checkbox, Date, Description, Amount, and Source. Show Check Number when present to help distinguish otherwise similar transactions. Sort by Date ascending, preserving the ledger's relative order for transactions on the same day.

For the first and each subsequent reconciliation, offer Transactions rows that have the selected Account ID, a blank Statement Date, and a Date strictly after the account's opening balance date and on or before the entered closing date. Activity dated on or before the opening balance date is represented by the account's opening balance and falls outside reconciliation. The previous statement closing date does not narrow the search. An excluded transaction can be dated earlier than the last statement closing date and still appear on the current statement. Make the earlier dates visible in the review. Preselect all eligible transactions. Transactions from other accounts, those with an existing Statement Date, and those dated after this statement closes are excluded from the review.

Use each row's own internal Transaction ID to track its inclusion. Source is informational and a manually entered transaction may be included if it appears on the statement. A transfer is reconciled independently on each account's statement. Known duplicate manual and imported transactions should be resolved with the existing Match Transactions workflow before starting reconciliation.

As the owner checks or unchecks transactions, immediately update the total included activity, calculated closing balance, and remaining difference. Show the selected count and the number of excluded transactions. Enable **Confirm Reconciliation** only when the balance matches. If no transactions qualify, show an empty state and still allow confirmation if the balance is unchanged. A statement can have no activity.

Offer **Back** to change the statement details and **Cancel** to discard the review. Returning with changed statement details loads a new candidate list and restores the default selections. A missing or incorrect transaction can be corrected outside the dialog before starting a new review. The wizard does not create an adjustment transaction to force a match.

Confirmation starts the save and is the point at which the owner authorizes the writes. Disable the dialog controls while saving. Show a success message with the statement date and number of transactions reconciled, then offer **Close**. Errors before saving leave the review available. Once saving starts, a closed dialog cannot cancel the in-flight Apps Script call. Cancel before confirming is what guarantees no writes. [Apps Script HTML communication](https://developers.google.com/apps-script/guides/html/communication)

### Calculation and amount convention

The existing transaction Amount convention is negative for asset debits and liability charges, positive for asset credits and liability payments. The balance report represents a positive liability balance as money owed and a negative liability balance as a credit. Use the selected account's evaluated Class from Accounts to apply the same calculation in both the dialog and the confirmation handler. [Transactions schema](0001-transactions-tab.md) · [Balances report conventions](0056-balances-report.md#balance-and-projection-rules)

| Account Class | Calculated closing balance                                   |
| ------------- | ------------------------------------------------------------ |
| `Asset`       | Opening balance + sum of included signed transaction amounts |
| `Liability`   | Opening balance − sum of included signed transaction amounts |

For example, a checking account opens at $1,000, receives a $500 deposit, and has a $350 withdrawal. Its calculated closing balance is $1,150. A card opens with $500 owed, has $200 of charges recorded as −$200, and a payment recorded as +$100. Its calculated closing balance is $600 owed. A charge that cleared in the next statement is unchecked and contributes zero to this review's calculation.

Calculate the difference as the calculated closing balance minus the entered statement closing balance. Display the difference with its sign when nonzero. Work in whole cents to prevent binary floating point addition from producing a false imbalance. Validate entered USD balances as complete signed decimal amounts with at most two decimal places. Convert stored transaction dollars to whole cents using their two-decimal currency values, with each row's review amount and contribution using the same cent value. Retain the original transaction Amount cells. Compare the calculated and statement totals exactly in cents. There is no tolerance or balance override.

## Reconciliation History

Use a new visible **Reconciliation History** core table, with one row per confirmed account statement. It is the source of the previous reconciled closing date and balance. **Accounts** holds the static opening balance used for the first statement, while **Balance History** records balance snapshots with a different purpose and timing. Recording statement reconciliations separately preserves previous statements for reference without changing the current balance report or maintaining the latest statement in Accounts. [Accounts design](0002-accounts-tab.md) · [Balance History design](0047-balance-history-tab.md)

Proposed logical tab ID `reconciliation-history`, display name `Reconciliation History`. Add its declarative tab definition and workbook revision, including it in tab definitions and ordering directly after Balance History for initial creation. Use the normal table bootstrap with row 1 headers, 1,000 initial data rows, shared workbook presentation, and no seed rows or formulas. Bootstrap publishes the following field mappings in Tab Layout.

| Header               | Logical column ID    | Stored value                                                                |
| -------------------- | -------------------- | --------------------------------------------------------------------------- |
| Statement Date       | `statementDate`      | Confirmed statement closing date                                            |
| Account              | `account`            | Account name at confirmation                                                |
| Account #            | `accountNumber`      | Account number as stored at confirmation                                    |
| Account ID           | `accountId`          | Stable Common Cents account ID                                              |
| Institution          | `institution`        | Institution at confirmation                                                 |
| Class                | `class`              | Evaluated `Asset` or `Liability` at confirmation                            |
| Opening Balance Date | `openingBalanceDate` | Date of the account's initial balance or the prior statement's closing date |
| Opening Balance      | `openingBalance`     | Balance used to calculate the reconciled statement                          |
| Closing Balance      | `closingBalance`     | Confirmed statement ending balance                                          |
| Date Added           | `dateAdded`          | Calendar date of confirmation in the spreadsheet time zone                  |

Mark these columns as application-owned in the tab definition. Store dates as native Sheets date numbers, using `m/d/yyyy` and left alignment. Use numeric dollars in the two balance columns, right-aligned with the same `$#,##0.00` format as Balance History. Use left-aligned plain text for account and institution fields and preserve leading zeros in Account #. Match the corresponding Balance History widths and the new Accounts field widths where applicable. The table needs no separate generated reconciliation ID because Account ID and Statement Date identify a confirmed statement for that account. Each record includes the opening balance date and amount used for that statement.

Find the latest statement for an account by that Account ID and the greatest Statement Date. Its Closing Balance supplies the next reconciliation's starting balance. Older records retain their account and balance values when Accounts changes. Save statements in chronological sequence within each account. Insert the new full sheet row in descending Statement Date order across accounts, before existing entries with the same date. Insert directly below the header when the history is empty and after the last statement if it is older than all records. Copy the existing mapped column formats to the new row and write only its mapped history fields. Inserting the full row shifts existing owner cells together with the history data. [Balance History row creation](0047-balance-history-tab.md#row-creation-contract) · [Apps Script sheet row operations](https://developers.google.com/apps-script/reference/spreadsheet/sheet)

## Apps Script contract and save boundary

Place the client implementation in `src/apps-script/client/dialogs/AccountReconciliationDialog/` and the server workflow in `src/apps-script/server/AccountReconciliation.ts`, following the existing dialog build and test layout. Use `google.script.run` for the three data operations. Dates crossing that interface are `YYYY-MM-DD` strings, because JavaScript Date objects cannot be passed through it. [Apps Script communication](https://developers.google.com/apps-script/guides/html/communication)

The proposed contracts below use integer cents when returning calculated or parsed amounts to the dialog, and strings for the user's amount fields. The server derives the starting balance from Accounts and Reconciliation History.

| Operation                  | Request                                                                    | Success response                                                                                                                                                            |
| -------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getReconciliationOptions` | No arguments                                                               | `{ today: string, accounts: ReconciliationAccount[] }`                                                                                                                      |
| `prepareReconciliation`    | `ReconciliationStatement`                                                  | `{ openingBalanceDate: string, openingBalanceCents: number, closingBalanceCents: number, accountClass: "Asset" \| "Liability", transactions: ReconciliationTransaction[] }` |
| `confirmReconciliation`    | `{ statement: ReconciliationStatement, includedTransactionIds: string[] }` | `{ status: "reconciled", statementDate: string, transactionCount: number }`                                                                                                 |

`ReconciliationAccount` contains strings `accountId`, `label` and `openingBalanceDate`, numeric `openingBalanceCents`, an `accountClass` of `"Asset" | "Liability"`, and a `previousStatement` that is either `null` or `{ statementDate: string, closingBalanceCents: number }`. Read the history once when loading options so the dialog can show the appropriate starting balance immediately when selecting an account. The account's opening fields provide the initial baseline, and the previous statement, when present, supplies the opening date and balance for the next statement.

`ReconciliationStatement` contains strings `accountId`, `statementDate`, and `closingBalance`. With prior history, the server obtains the opening date and balance from the latest recorded statement. Without prior history, it reads the selected account's static opening fields. The client does not submit the starting balance or transaction amounts when requesting or confirming a review.

`ReconciliationTransaction` contains strings `transactionId`, `date`, `description`, `source`, and `checkNumber`, and numeric `amountCents`. The browser holds this array and its selected IDs in memory for the duration of the review. It calculates the summary every time a selection changes. The server does not retain a draft or store the selected IDs in workbook cells, script properties, or a service. Both read operations surface errors without writing.

### Field resolution and confirmation

Resolve the following logical fields using the existing `resolveTabLayout_` and `readTabColumns_` functions. Row numbers and column indexes remain internal to Apps Script. [Tab Layout resolver](../../src/apps-script/server/shared/TabLayout.ts)

| Logical tab              | Fields                                                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts`               | `accountId`, `name`, `accountNumber`, `institution`, `class`, `visibility`, `openingBalanceDate`, `openingBalance`                                      |
| `transactions`           | `accountId`, `transactionId`, `date`, `description`, `checkNumber`, `source`, `amount`, `statementDate`                                                 |
| `reconciliation-history` | `statementDate`, `account`, `accountNumber`, `accountId`, `institution`, `class`, `openingBalanceDate`, `openingBalance`, `closingBalance`, `dateAdded` |

On confirmation, Apps Script prepares all writes before modifying either table.

1. Validate the account selection, calendar date and closing balance at the dialog boundary. Read the selected account and its latest history. Resolve the applicable starting date and balance and apply the same criteria as review, including the closing date rule and original opening date boundary. Obtain the current account details for the history row. Read only transaction data needed to resolve and calculate the selected IDs.
2. Locate the selected rows by Transaction ID, treating inclusion as a set so each selected transaction contributes once. Each must belong to the selected account, have a blank Statement Date, and satisfy the statement's date eligibility rule. If a selected transaction cannot be resolved or is already reconciled, report the error without writing. This protects other transactions and existing Statement Dates from being overwritten. Recompute the balance from the selected rows and the applicable opening balance. A mismatch fails before writes, even if the client displayed a zero difference.
3. Prepare the native Sheets date value for the closing date and the new history row, including its insertion position. Convert `YYYY-MM-DD` to a whole day number from the calendar parts using the Sheets epoch, as in manual balance entry. Convert existing date cells to comparable calendar dates in the spreadsheet time zone. Use the current calendar date in that time zone for Date Added. [Date and time storage](https://developers.google.com/workspace/sheets/api/guides/formats#about_date_and_time_values) · [Manual balance dates](0052-manual-balance-updates.md)
4. Set only the mapped Statement Date cells of the selected rows to the closing date. Use a `RangeList` of the selected cells or contiguous runs of cells in that column, which permits writing one value to nonadjacent ranges in the same sheet. Skip this write for an empty selection. Other fields on these rows and all fields on excluded transactions stay as they are. [Apps Script RangeList.setValue](<https://developers.google.com/apps-script/reference/spreadsheet/range-list#setValue(Object)>)
5. Insert and populate one row in Reconciliation History using the values prepared in step 3. Use literal text handling for copied account fields, matching the existing balance history writer. Complete the save when the required Sheets writes succeed. [Balance History writer](../../src/apps-script/server/BalanceHistory.ts)

The confirmation result union also has `{ status: "failed" | "uncertain", message: string }`. Return `failed` for input, lookup, calculation, or preparation errors before any writes. Keep the review available for the owner to address the error. From the first write onwards, report `uncertain` if a service operation fails. If the browser loses the save response, use the same uncertain guidance and do not retry automatically.

The current Apps Script spreadsheet service uses separate write calls for the two tabs, so an ordinary service error during confirmation can leave all or some Statement Dates written without a complete history row. Keep the review visible and disable further confirmation when the result is uncertain. Ask the owner to inspect both tabs for this account and date before trying again. If both results are present and complete, the reconciliation is recorded. If incomplete, the owner can clear the newly applied dates and remove the incomplete history row before starting another reconciliation. There is no automatic rollback, read-back verification, or repair operation. Successful write calls are the success boundary.

An atomic cross-tab update is available through the Google Sheets API, meaning every change in the request applies together or none applies. Its documented OAuth scopes differ from the existing `spreadsheets.currentonly` authorization. The proposal uses the current bound script's spreadsheet service and its established ordinary service failure behavior to avoid expanding access. This makes failure after confirmation a review tradeoff. [Sheets API batch update authorization and behavior](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate) · [Current Apps Script manifest](../../appsscript.json)

## Preserve reconciliation during transaction matching

The owner should normally match known manual and imported duplicates before reconciling their account. The matching process keeps the manual row and deletes its imported counterpart. Today that operation preserves the manual row's Statement Date but discards any Statement Date on the deleted row. If the imported transaction was already reconciled and the manual row had no Statement Date, the kept transaction would incorrectly become eligible for reconciliation again. [Matching design](0017-match-manual-transactions.md#transaction-state-and-consolidation)

Extend the approved-match operation to preserve the imported counterpart's reconciliation. The kept transaction's Date, internal Transaction ID, other manual fields, and existing metadata consolidation continue to follow the matching design.

| Imported counterpart Statement Date | Kept manual row Statement Date after approval                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| Blank                               | Preserve the manual row's existing Statement Date, whether blank or populated.                    |
| Populated                           | Copy the imported counterpart's Statement Date to the manual row before deleting the counterpart. |

In the exceptional case where both rows have different nonblank Statement Dates, the proposal gives the imported counterpart's date precedence, consistent with preserving its confirmed reconciliation. Two statements may already have counted a duplicate in that case. Matching does not recalculate or modify previously recorded history. This precedence is a decision for human review along with the rest of the proposal.

Add `statementDate` to the mapped detail columns read during the existing matching search and include it as a required string in `MatchingCounterpartRowRecord`. Convert the native date or date serial to a `YYYY-MM-DD` calendar string in the workbook's time zone, and use an empty string for a blank date. This preserves the current dialog request model with the values needed for Apply held in the dialog. Resolve `transactions.statementDate` when applying approvals. During existing Apply validation, validate the string and convert populated dates to native Sheets day numbers before starting writes. Write the approved counterpart's populated date to the kept row as part of the existing approval writes, before deleting the counterpart. The existing Metadata updates, deletion order, flush and partial failure reporting still govern that operation. A rejected match makes no statement date changes. [Matching implementation](../../src/apps-script/server/MatchTransactions.ts)

This is a narrow extension of the current matching copy contract. Statement selection in the reconciliation dialog is still by individual transaction ID, regardless of Source. The reconciliation writes remain limited to its selected IDs and one new history row.

## Decisions for review

- The history stores one completed statement per account and date. A separate tab retains every closing balance for future reference and keeps balance snapshots and account registration focused on their existing purposes. The statement workflow adds no Balance History entry.
- The static account opening date is an end-of-day date. The ledger activity to reconcile begins the following day. Earlier activity is included in the initial balance and remains outside the wizard's transaction selection for later statements as well.
- Statements are reconciled in increasing closing date order for an account. An older statement cannot be confirmed after a more recent statement has been reconciled. Editing or undoing a completed reconciliation is outside this flow.
- Show only visible accounts, all sources, and allow a final statement for a closed account. Use the existing dollar convention and whole-cent comparison.
- Keep the existing current-workbook authorization and explicitly report uncertain saves after confirmation.
- When already reconciled duplicate rows bear different Statement Dates, the imported counterpart's date takes precedence on approval of the match.

## Data ownership

All account and financial data remains in the owner's spreadsheet and bound Apps Script dialog. The review uses the existing workbook permissions. No financial institution request, cloud storage, new infrastructure, or broader OAuth scope is required. Render account labels and transaction text as text. Keep transaction descriptions, balances, account numbers, and IDs out of diagnostic logs. Account creation records the opening date and balance in Accounts. The reconciliation wizard persists only the Statement Dates and the completed reconciliation row when the owner confirms.

The owner operates one spreadsheet session at a time. The proposed modal and targeted confirmation writes need no locks, competing run IDs, or workbook audits. The confirmation lookup protects the selected operation's targets and validates its calculation.

## Validation for implementation

- Initialize a workbook with the new revision. Verify the new Accounts fields and history table's layout, Tab Layout mappings, formats, and preservation of existing sheets and data. Exercise a supported tab rename and column reorder through Tab Layout for all three source and destination tables.
- Create Manual and CSV accounts with a valid opening balance date and positive, negative, and zero opening balances. Check that the required fields cannot be left blank, dates cannot be invalid or in the future, and invalid amounts cause no account values to be written. Verify the dates and balances are native values in the new mapped fields, including with a column reorder, and that account creation clears the fields on success. Confirm no resulting transaction or history entry. Map an account to Plaid and verify its opening information is retained.
- Open the menu dialog, including before initialization, with shown and hidden accounts, accounts from all three sources, and shown closed accounts. Verify account labels and that one account's history never supplies another account's opening balance.
- Exercise a first reconciliation using the static opening date and balance from Accounts, followed by consecutive statements, including an unchanged balance with no included transactions. Verify strict increasing statement dates, the first closing date being after the opening balance date, and rejection of a future or impossible date and blank or invalid balance. Exercise the workbook's time zone with a different browser time zone.
- Review transactions dated before, on, and after the account opening balance date, both on the first statement and later statements. Verify that the opening day and earlier rows stay outside the review. Review same-day closing transactions, older blank Statement Dates after the opening balance date, transactions dated after closing, existing Statement Dates, other accounts, and two independently reconciled sides of a transfer. Exclude a transaction, confirm, and verify it remains eligible on the next statement. Confirm that sorting and selection by Transaction ID affect precisely the included rows.
- Verify asset and liability signs with deposits, withdrawals, charges, payments, zero and negative balances, and a cent calculation such as $0.10 plus $0.20. Verify the same calculation on confirmation, including rejection of a nonzero difference even if submitted directly to Apps Script.
- Cancel on the input and review steps, including while a read is pending; no spreadsheet writes occur. Cancel to add a missing transaction outside the wizard, restart, and verify it appears in the review.
- Confirm a successful statement and verify the native closing date for each selected transaction, one new history row with its correct opening and closing dates and balances, and no modification to excluded or other-account transactions, prior statement dates, other transaction fields, owner cells, or the account's static opening date and balance. Verify history order across accounts and insertion for an empty history. Confirm that the next statement reads its opening balance from the newly recorded row.
- Approve a match against a previously reconciled Plaid counterpart and a previously reconciled CSV counterpart. Verify that the kept row receives the counterpart's native Statement Date and will not appear as unreconciled on the next statement. Approve a match against a blank-date counterpart when the manual row's Statement Date is populated and verify that the existing date is preserved. Exercise both populated dates, including differing dates with the approved precedence, and a rejection. Verify the other matching fields and history follow the existing contracts.
- Exercise an unresolved or already reconciled selected row and a service failure before starting writes and during saving. Verify the corresponding failed or uncertain result, actionable guidance, and absence of automatic write retries. Verify that a successful write has no follow-up verification read.
