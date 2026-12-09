# CSV transaction import

**Status** — Proposal requiring human review and approval before implementation.

**Related issue** — [#19 — Design CSV transaction import](https://github.com/sferguson12/common-cents/issues/19)

## Scope and requirements

Import posted transactions from one CSV file into one existing account in the bound workbook. Preserve the earlier workflow of choosing an account and file, reviewing server validation and duplicates without writing, and explicitly confirming the import. The result identifies the rows written and skipped. Account registration, recording balances, categorization, reconciliation, and matching manual transactions are separate workflows. See [manual account creation](0018-manual-account-creation.md) and [#17 — Manual transaction matching](https://github.com/sferguson12/common-cents/issues/17).

The Transactions ledger uses stable internal transaction IDs, canonical amount signs, and native calendar dates. An imported source identifier is optional text separate from internal transaction identity. Accounts provide a stable Account ID and the display values copied to Transactions. Managed columns follow the Tab Layout contract and may move or have their physical labels renamed. The owner has confirmed that the ledger must be sorted newest first by Date, with each imported date group inserted above existing transactions on the same date. The owner also confirmed that identical CSV records without a stable transaction ID can represent separate transactions. A repeat import must skip the occurrences already imported. See [Transactions](0001-transactions-tab.md), [Accounts](0002-accounts-tab.md), and [Tab Layout](0005-tab-layout-tab.md).

## Proposed configuration

Add a managed `CSV Imports` tab with logical ID `csv-imports`. Include its definition in workbook bootstrap, with headers in row 1 and 50 empty data rows starting at row 2. The owner edits one profile per account in the workbook. Select an account by its name in the first column; calculate Account ID in the next column through `COLUMN_REF` lookups so the owner does not need to copy opaque IDs. This preserves a visible configuration and uses the existing setup flow. Document properties would avoid a tab but require a separate editing interface for the same settings. See [spreadsheet bootstrap](0007-spreadsheet-bootstrap.md).

| Header                       | Logical column ID   | Proposed value                                                       | Width | Alignment |
| ---------------------------- | ------------------- | -------------------------------------------------------------------- | ----: | --------- |
| Account                      | `account`           | Required. Select the account name from the Accounts tab.             |   200 | left      |
| Account ID                   | `accountId`         | Formula. Look up the selected name's ID using Tab Layout mappings.   |   150 | left      |
| Has Header                   | `hasHeader`         | Required checkbox. When checked, skip the first nonblank CSV record. |   100 | left      |
| Date Format                  | `dateFormat`        | Required. `yyyy-MM-dd`, `M/d/yyyy`, or `MM/dd/yyyy`.                 |   150 | left      |
| Amount Sign                  | `amountSign`        | Required. `Keep` or `Reverse` the file's amount signs.               |   150 | left      |
| Date Column                  | `dateColumn`        | Required one-based CSV column number.                                |   100 | left      |
| Description Column           | `descriptionColumn` | Required one-based CSV column number.                                |   100 | left      |
| Amount Column                | `amountColumn`      | Required one-based CSV column number.                                |   100 | left      |
| Source Transaction ID Column | `sourceIdColumn`    | Optional one-based CSV column number for an external identifier.     |   100 | left      |

The selected account must have a profile with the required Date, Description, and Amount mappings. Report a missing or incomplete selected profile in the dialog. Read only the profile and account data needed for that import; do not audit unrelated profile rows or verify every profile against the Accounts tab.

Offer accounts with a configured profile and `Visibility = Show`, following the manual transaction account picker. Use the account name and institution as labels; show the ID when needed to distinguish accounts. The account registry's `Source` and `Class` values do not control transaction eligibility.

Configure the source polarity explicitly. Both account classes use negative outgoing and positive incoming amounts in the ledger. For example, keep a checking export that represents a debit as negative and reverse a card export that represents a charge as positive. The sign of an export depends on the file. The account class alone cannot determine it. Show the resulting signed amount in the preview.

Use an account-name range validation on `account` against the logical Accounts `name` column through Tab Layout. Fill `accountId` using a row-relative formula that looks up the selected `account` name in `COLUMN_REF("accounts","name")` and returns the matching `COLUMN_REF("accounts","accountId")`. Keep `accountId` as the profile key consumed by the importer. Do not require the owner to select or type the ID. Apply a unique-value validation to the Account ID data range, allowing blanks, so duplicate profile mappings are visibly flagged.

## Dialog and record preparation

Add **Common Cents → Import CSV…** using the existing Apps Script modal and client build. The browser reads the selected UTF-8 file, accepts an optional BOM, and sends the text and Account ID to the bound script. Surface ordinary file-reading or Apps Script service errors. See [source layout](../source-layout.md) and [Apps Script dialog communication](https://developers.google.com/apps-script/guides/html/communication).

The server parses comma-delimited CSV, including quoted commas, doubled quotes, embedded line breaks, CRLF and LF, and blank records. Report the starting physical line for each record. A quoting error that prevents reliable record boundaries blocks the file. Mark rows invalid for a missing mapped field, invalid date, blank description, or invalid amount. Parse decimal amounts to cents, accepting correctly grouped thousands and at most two fractional digits; reject zero amounts. Use fixed date patterns and validate calendar dates without locale inference. The selected file is expected to contain posted transactions for the chosen account.

Return counts and row results marked **New**, **Duplicate**, or **Invalid**, with source line, mapped date, description, signed amount, and an invalid-row reason. The summary explains that confirmation imports New rows only. For rows without an external ID, show how repeated occurrences are counted. Offer confirmation only when there is at least one New row. Clear the preview when the selected account or file changes; when both are selected, start a new preview. Disable the account and file controls while a preview is running, then reenable them when it completes or fails. On success, show inserted and skipped counts and clear the selections for the next file.

## Transaction fields

| Transaction field                                                                | Proposed value on import                                                                                        |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Date, Amount                                                                     | The validated event date and signed numeric dollars.                                                            |
| Description, Full Description                                                    | The same mapped description text initially. Full Description supplies the comparison text for repeated imports. |
| Account, Account #, Account ID, Institution                                      | Snapshot the selected account's name, account number as stored, stable ID, and institution.                     |
| Transaction ID                                                                   | New opaque internal UUID per written row.                                                                       |
| Source, Source Transaction ID                                                    | `CSV` and the mapped external identifier, or a blank Source Transaction ID when the profile omits that column.  |
| Month, Week                                                                      | The first day of the event month and the Sunday on or before the event date, stored as dates.                   |
| Date Added                                                                       | Calendar day at confirmation in the workbook time zone, stored as a date.                                       |
| Category, Note, Tags, Hours, Check Number, Statement Date, Transfer ID, Metadata | Blank.                                                                                                          |

Carry event dates as calendar values during parsing and use native date cells for all date fields. Writing date serials with the configured number formats avoids using script-local midnight to represent an event day. Read dates for comparison using the workbook time zone if the Spreadsheet service returns date objects. The importer assigns Month and Week when inserting the row. Recalculation after manual date edits and the Hours workflow have separate scope. See [Sheets date values](https://developers.google.com/workspace/sheets/api/guides/formats#about_date_and_time_values), [Spreadsheet time zone](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet#getSpreadsheetTimeZone()>), and [Apps Script UUIDs](<https://developers.google.com/apps-script/reference/utilities/utilities#getUuid()>).

## Duplicate handling

For duplicate detection, read existing Transactions only for the selected Account ID and dates within the earliest-to-latest valid date range in the CSV. Read only the fields needed to compare those rows. Do not read transactions for other accounts or outside the CSV's date range.

Use the date-ordered placement cursor or bounded probes of the mapped Date column to locate group boundaries. Date cells needed to locate a position in the shared ledger are placement data. They do not expand the duplicate-check window or authorize fetching transaction records beyond it.

For record comparisons within an account, compare the tuple of Account ID, event date, signed cents, and Full Description normalized by trimming and collapsing whitespace. Keep case and punctuation, and apply normalization only to the comparison text. Limit comparisons to existing CSV rows. An identical transaction entered manually or imported through Plaid may also appear as New. Manual matching belongs to [#17](https://github.com/sferguson12/common-cents/issues/17). Cross-source import overlap needs its own policy.

Use `(Source, Source Transaction ID)` as an import deduplication signal among records in the selected account and date range. It is not a uniqueness constraint on ledger rows.

**With an ID.** Preserve the mapped external ID as text in Source Transaction ID. A matching `(Source, Source Transaction ID)` within the selected account and date range marks an incoming row Duplicate. Repeated values are allowed in the spreadsheet; the pair is used only during import.

**Without an ID.** Count existing CSV rows without IDs for each comparison tuple. Walk valid incoming rows in file order and consume one existing occurrence for each matching row. Mark those rows Duplicate. Mark occurrences beyond the existing count New. For example, a file with two identical rows adds two rows to an empty ledger. Reimporting it skips two. A later file with three identical rows skips two and adds one, provided the stored comparison fields are unchanged. Keep the same ID-column mapping for overlapping exports; changing that mapping can change duplicate results.

## Logical columns and confirmation

Resolve the logical fields needed for the import through the Tab Layout mapping table. Spreadsheet formulas use `COLUMN_REF`; server code reads the configured mapping. Report an ordinary error if a required mapped field cannot be resolved. See [manual account creation](0018-manual-account-creation.md#logical-column-resolution) and [Tab Layout](0005-tab-layout-tab.md).

1. Preview parses the CSV, maps rows, and shows duplicate status without writing. On confirmation, parse the selected CSV and apply the same account/date-scoped duplicate rules, then write only New rows. Generate Transaction IDs and Date Added as part of the write.
2. Use the shared transaction row insertion helper to insert the required number of new rows at each insertion point, then write the date group's mapped values in one range operation. Manual entry and CSV import use the same helper; its row count may be one or a batch. Surface ordinary spreadsheet service errors without automatic retry, rollback, or repair.

### Newest-first placement

1. Keep row 1 fixed. Starting at row 2, find the first row whose Date is the same as or older than the CSV date group. Use that insertion point; do not audit or repair other rows. Date values needed to locate the insertion point may be read as the cursor moves down the sheet.
2. Group New CSV records by their mapped calendar date, retaining their original file order within each group. Start a cursor at row 2. Process the groups from newest to oldest.
3. For each group, advance past existing rows whose Date is later than the group's. Insert the entire group immediately before the first same-date or older row. This places new rows before existing rows for that date, between later and older dates when no same-date row exists, or at the end when the group is older than every existing row. An empty ledger starts at row 2. Advance the cursor past the inserted group and continue downward.

Place each group through the shared transaction row insertion helper. At row 2, write into the target rows when the whole batch-sized range is blank; otherwise insert the batch and copy body formatting and data validations from the shifted body row. Insertions after row 2 use the ordinary row insertion behavior. Manual entry and CSV import use this helper, passing one row or a group-sized batch. Write imported mapped values into the target rows. Preserve the order of existing transaction rows and the CSV order within each inserted group. See [Apps Script row insertion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#insertRowsBefore(Integer,Integer)>).

## Data ownership and review

Keep profiles and transactions in the owner's workbook. Use text rendering in the dialog and write imported descriptions and identifiers as literal values so CSV text is not interpreted as a formula. Preserve text and leading zeros. See the [manifest](../../appsscript.json) and [Range.setValues](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>).

Before approval, review the managed profile tab, sign choice, and account picker. Confirm that date groups are inserted as new rows at their calculated positions and preserve existing transaction rows. The occurrence-count rule without stable IDs is confirmed.

Validate CSV parsing, invalid rows, amount signs, date mapping, duplicate detection in the selected account and date range, and repeated identical rows without IDs. Verify that date groups are inserted at row 2, before same-date rows, between dates, and at the end, preserving CSV order and existing transaction rows. Verify ordinary spreadsheet service errors.
