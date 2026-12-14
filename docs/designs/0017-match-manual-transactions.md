# Match manual transactions

**Status** — Proposal requiring human review and approval before implementation.

[Issue #17 — Support matching manual transactions to Plaid and CSV imports](https://github.com/sferguson12/common-cents/issues/17)

## Workflow

1. In **Add Transaction**, the owner can enter a planned bill with a future date. **Flag for matching** is checked by default and can be unchecked for entries such as cash purchases.
2. When the bill posts, the next Plaid or CSV import adds a separate row to Transactions. Both rows are expected at this point. Import runs as it does today.
3. The owner opens **Common Cents → Match Transactions…**. The dialog shows how many flagged Manual transactions are waiting for a match and starts with **Matching Date Range** from the Settings tab. The owner can change the range. **Search for Matches** saves a changed range to Settings before looking for candidates. **Close** dismisses the dialog.
4. The owner compares each offered pair and chooses **Approve** or **Reject**. The dialog holds those decisions until the whole review is complete. **Apply Decisions** then saves the approved matches and rejections together as one activity. Closing before Apply leaves Transactions unchanged. A range saved when searching started remains the default next time.
5. An approved match keeps the manual row and its planned date, copies the specified fields from its counterpart, and removes that counterpart row. A rejected match is remembered for that pair. Manual entries that remain unmatched stay in the ledger.

The issue establishes the eligibility rules, field precedence, and timing of spreadsheet changes. The sections below propose how the dialog and Apps Script implement them. The Transactions tab is the ledger. **Metadata** is its per-row JSON cell for workflow state. [Transactions schema](0001-transactions-tab.md) · [Manual entry](0020-manual-transaction-entry.md) · [CSV import](0019-csv-transaction-import.md) · [Plaid import](0034-sync-posted-transactions-from-plaid.md)

## Finding and reviewing matches

The opening count includes all rows with current `Source = Manual` and the matching flag explicitly set to `true`, including future dates. The count measures manual entries waiting for review, even if none has a candidate. It is available before the search and independent of the chosen window.

The range is a nonnegative whole number of days on either side of today in the workbook's time zone. Show the inclusive start and end dates and use those same dates through Apply. Both the manual entry and its counterpart must fall within this one window. The distance between their dates is irrelevant once both dates are in range. [Spreadsheet time zone](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet#getSpreadsheetTimeZone()>)

A transaction is eligible to be reviewed for a match only when **both** its current `Source` is `Manual` and its Metadata contains `flaggedForMatching: true`. A Manual row without that flag is excluded. For each eligible Manual row in the window, look for an existing non-Manual counterpart. The flag applies to the Manual side of the pair. The counterpart qualifies when it:

- Has a different internal `Transaction ID` and a `Source` other than `Manual`. This accepts any current or future non-Manual source.
- Has the same `Account ID` and exactly the same signed numeric `Amount`. Compare the stored amounts without a tolerance or rounding them to displayed values.
- Has not been rejected for this manual row.

Group the qualifying pairs by manual row. Show both dates and descriptions, the account, the signed amount, and the counterpart's source. Show the check number or Full Description when available to help distinguish similar candidates. If no pairs qualify, show that result and leave Transactions unchanged.

Every offered pair needs a decision, including when there is only one candidate. The owner can change a decision before applying. Allow at most one approval per manual row and one approval per counterpart. Keep other offered pairs available for a rejection even when their rows already have approvals. Enable Apply only when every pair has a decision and the approvals are compatible.

## Date range setting

Add one row named `Matching Date Range` to the existing Settings definition. Store the day count as an editable numeric Value configured for whole numbers of zero or more. Propose **30** as the initial Value when setting up a new workbook. Describe it as “Days before and after today to include when searching for transaction matches.” [Settings design](0004-settings-tab.md) · [Settings definition](../../src/apps-script/server/config/tabs/settings-definition.json)

Define a shared `SettingName` enum with one member per application setting. Each member maps to the name stored in the Setting column, such as `SettingName.HourlyRate` for `Hourly Rate` and `SettingName.MatchingDateRange` for `Matching Date Range`. Add a shared Apps Script function to read a Value by `SettingName` if one does not already exist. The function resolves the Settings tab and the Setting and Value columns through Tab Layout, finds the row by its full name, and returns the native cell value. Follow the Settings name lookup rules, including reporting a missing or ambiguous name instead of selecting a row. [Name-based Settings access](0004-settings-tab.md) · [Tab Layout](0005-tab-layout-tab.md)

Opening the dialog uses the shared function with `SettingName.MatchingDateRange` and checks that the saved Value is a nonnegative whole number. Edits stay in the dialog until the owner starts **Search for Matches**. At that point, validate the selected count, use the same enum member to locate the setting, and update its Value if it changed. Flush that write before scanning Transactions for pairs. If the setting cannot be saved, show the error and stop the search. Closing before Search leaves the original setting in place. After Search starts successfully, the saved range survives an empty result or cancellation of the review.

## Transaction state and consolidation

The manual entry form sends the flag as a boolean on save. A checked box writes `flaggedForMatching: true` in Metadata. Leave the property absent when unchecked. For a transfer, the option applies to both new rows and each row matches independently by its own account and signed amount. Keep their shared `Transfer ID` when either side is matched.

| Decision | Effect when applied                                                                                                                                                                                                                                                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approve  | Update the original manual row in place. Copy only `Source`, `Source Transaction ID`, `Institution`, `Check Number`, and `Full Description` from the counterpart, including any blank value. Update the matching properties in Metadata as described below. Leave every other cell on the kept row untouched, including `Transaction ID`, Date, and cells in unmapped columns. Delete the entire counterpart row. |
| Reject   | Keep both rows. Add the rejected counterpart's internal `Transaction ID` to a `rejectedTransactionIds` array in the manual row's Metadata. This excludes that pair on later searches. A CSV row can be rejected even when its `Source Transaction ID` is blank.                                                                                                                                                   |

A completed match clears `flaggedForMatching` and `rejectedTransactionIds` and preserves other Metadata on the kept row. If a manual row has both an approval and rejections in the same review, its approved match takes precedence in the final Metadata. The kept Date means Month and Week continue to reflect the manual date. Description, Category, Note, Tags, Statement Date, and Transfer ID stay as entered on the manual row.

After consolidation, the kept row has a non-Manual Source and no matching flag, so it leaves the Manual review set. Its eligibility as a counterpart for another flagged Manual row follows the same non-Manual counterpart rules.

## Spreadsheet changes

Use the existing bound Apps Script dialog and `SpreadsheetApp`. Resolve Transactions and its columns by logical ID through Tab Layout. Setup reads the fields needed for the count and the saved range. After saving a changed range, Search reads dates to locate the window and evaluates transaction records only within it. Apply is the only step that changes Transactions. [Source layout](../source-layout.md) · [Tab Layout](0005-tab-layout-tab.md) · [Apps Script dialogs](https://developers.google.com/apps-script/guides/html/communication)

Apply sends the displayed start and end dates as `YYYY-MM-DD` strings and an array of decisions. Each decision supplies a manual Transaction ID, a counterpart Transaction ID, and `approve` or `reject`. Apps Script resolves the rows by their internal IDs, checks that the decision set covers the eligible pairs in the selected window, and enforces one approval per row. Read copy values and current Metadata from the sheet. The browser sends decisions, and the server determines which cells to write and which rows to remove.

Write only the cells specified for each decision on the affected manual rows. Delete each approved counterpart as a whole row, including any values or formulas in unmapped columns, without inspecting those columns. Delete from bottom to top so a deletion cannot shift the position of the next target. The remaining rows keep their date order. Clearing just the mapped cells would leave a hole in the date-ordered ledger used by the CSV importer. [Row deletion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#deleteRows(Integer,Integer)>) · [CSV date placement](0019-csv-transaction-import.md#newest-first-placement)

Canceling the review discards all pending decisions, including rejections. Once Apply starts, disable Apply and Close and show that saving is underway. Report completion after the requested write and deletion calls and `SpreadsheetApp.flush()` succeed. If a service error occurs after writes began, report that some changes may have been applied. There is no automatic rollback or replay. [SpreadsheetApp.flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

## Data ownership and validation

Matching stays inside the owner's workbook, Apps Script, and dialog with the existing container UI and current spreadsheet scopes. Send only fields needed for review to the dialog. Render descriptions as text and reuse the existing literal text handling for copied cell values, including leading zeros and values starting with `=`. Keep transaction contents and identifiers out of logs. Plaid sync, Plaid import, and CSV import retain their current behavior. CSV reimports are outside this workflow. [Apps Script manifest](../../appsscript.json) · [Range.setValues](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>)

Review these cases before implementation is accepted:

| Case                                                                                                                                       | Expected result                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The range is May 16 through July 15. A flagged July 12 bill and an imported May 20 transaction have the same account ID and signed amount. | Offer the pair. Both dates are in the selected window. Moving either row outside the window excludes the pair.                                                                                                                                           |
| A bill has the same amount on another account, a different amount on the same account, or a matching Manual row.                           | Offer none of those pairs. The flagged bill remains a valid ledger entry.                                                                                                                                                                                |
| Two CSV rows with blank external IDs qualify for one flagged row.                                                                          | Show both. Rejecting both and applying records both internal IDs. If one is approved and the other rejected, applying keeps the manual date, copies the approved row's fields, and clears the rejection list. The kept row leaves the Manual review set. |
| An approved pair has content in unmapped columns on both rows.                                                                             | Apply leaves those cells untouched on the original manual row and deletes the entire counterpart row, including its unmapped cells.                                                                                                                      |
| A manual row is unflagged, or a flagged row has no candidate.                                                                              | Keep the row. Only the flagged row contributes to the opening count.                                                                                                                                                                                     |
| The Matching Date Range row moves to another position in Settings.                                                                         | The dialog still loads its Value, and Search saves changes to that row.                                                                                                                                                                                  |
| The saved range is 30. The owner changes it to 45 and closes before choosing Search.                                                       | Settings keeps 30. Reopening the dialog shows ±30 days.                                                                                                                                                                                                  |
| The saved range is 30. The owner changes it to 45 and chooses Search, then closes before Apply.                                            | Settings has 45 before the scan. Reopening shows ±45 days. Transaction rows and Metadata remain as they were, even if some decisions had already been made in the dialog.                                                                                |
| The owner rejects every offer and applies the decisions.                                                                                   | Transactions records only rejections in Metadata.                                                                                                                                                                                                        |

Validate the dialog and ledger changes using workbook fixtures and use Plaid Sandbox for the Plaid example. Cover a transfer leg, unrelated Metadata, unrelated ledger rows, and a failed spreadsheet write. As part of implementing the approved design, link this proposal from the Transactions design and update the older Transactions and manual-entry descriptions to allow future-dated manual entries and their matching flag. Plaid and CSV imports still supply posted transactions.

The setting's initial value of 30 and the application step are proposed details for review.
