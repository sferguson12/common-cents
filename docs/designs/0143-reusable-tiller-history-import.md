# Reusable Tiller history import

**Status** — Proposal requiring human review and approval before implementation.

[Issue #143 — Design reusable Tiller history import](https://github.com/sferguson12/common-cents/issues/143)

## What the owner does

1. **Initialize a fresh spreadsheet.** Install the bound Apps Script project and run **Common Cents → Initialize spreadsheet**. Use the newly initialized spreadsheet before entering any financial data or editing the starter categories. [Common Cents setup](../../GETTING_STARTED.md)
2. **Copy the tabs.** In Tiller, right-click each of **Categories**, **Accounts**, **Balance History** and **Transactions**. Choose **Copy to → Existing spreadsheet** and select the new Common Cents spreadsheet each time. Keep names such as `Copy of Accounts`. [Google Sheets tab copying](https://support.google.com/docs/answer/12236443)
3. **Choose the sources.** Open **Common Cents → Imports → Import from Tiller**. Choose a separate tab for each of the four tables and select **Import**.
4. **Let the import run.** The script checks the sources, extends the tabs and reports as needed, and loads Categories, Accounts, Balance History and Transactions in order. The importer carries over matching flags with the transactions. The dialog shows progress for all four tables. No configuration is required between stages. If interrupted, reopen **Import from Tiller** and choose **Continue import**.
5. **Finish setup.** Create the `COLUMN_REF` named function. Select a Common Cents account type for each imported account. The existing Accounts formula derives Class from Type. Complete the remaining manual setup and reconciliation work. Remove the source copies when ready.

The result is a historical dataset for reviewing reports and comparing the two spreadsheets during a month or two of independent use. For each rebuild, copy the four tabs directly from Tiller again. Common Cents generates fresh IDs each time. The owner decides when to stop using Tiller. [Common Cents setup and named function](../../GETTING_STARTED.md)

## Requirements and decisions

The owner's latest direction adds Categories to the three tables in issue #143 and places the import after normal initialization. The workflow, field defaults and recovery mechanism below are proposed for approval.

- Import the owner's four tables as a separate operation immediately after clean initialization. Include hidden accounts and all their history. A single import must handle thousands of rows in each of Transactions and Balance History. Size the destination tabs and reports from the source counts and support batched writes and recovery at that scale. The process is private and reusable across fresh spreadsheets.
- The owner selects four distinct unmanaged tabs. Their names have no special meaning. Check the required headers before writing.
- Preserve every field with a corresponding meaning in Common Cents, subject to the explicit exceptions below. Use new account and transaction IDs. Use Tiller's Account ID only to connect Accounts, Balance History and Transactions. Set every imported account and transaction source to `Manual`.
- Preserve positive balances for assets and liabilities. Keep transaction amounts signed and each line independent, including both sides of payments and separate lines that resemble splits.
- Convert each Tiller Balance History timestamp from GMT/UTC to the time zone configured in the destination Common Cents spreadsheet.
- Carry over requests to match manual transactions. Leave Statement Date for the owner to complete separately.
- **Import Tiller's categories automatically.** Keep transaction category text as recorded. After import the owner can revise configuration and set account types, opening dates and balances from old statements, automatic categorization mappings, Paycheck Setup and CSV import configuration. The owner handles reconciliation, later Plaid linking and any source changes.
- Scope ends with loading the copied data. Ongoing synchronization, service cutover, report comparisons and the owner's criteria for switching are outside the import.

## Preparing the source tabs

If Accounts, Balance History and Transactions are already present as copies, use **Copy to → Existing spreadsheet** for Categories alone. The dialog lists each copied tab by its actual name.

The script reads the four selected tabs in the destination. Any formula that supplies a required value must resolve there. For example, Tiller's Accounts list can depend on Balance History. The account list must contain the full IDs and account details used for the import. The script reads evaluated values and leaves the copies untouched. [Tiller Accounts](https://help.tiller.com/en/articles/3250970-reviewing-balances-customizing-accounts) · [Reading cell values](<https://developers.google.com/apps-script/reference/spreadsheet/range#getValues()>)

Set the intended reporting time zone in the Common Cents spreadsheet under **File → Settings**. Configure the script as described in setup. The destination spreadsheet's time zone controls balance conversion. Keep the source data and row order fixed for the duration of an import, including any interruption.

## Source selection and preflight

Add a standalone **Import from Tiller** modal dialog under **Common Cents → Imports**. Use the existing initialization check to direct the owner to **Initialize spreadsheet** if necessary. Reopening the import dialog during an unfinished import shows its saved stage and selections. A completed import shows its result. [Common Cents menu and initialization check](../../src/apps-script/server/SpreadsheetBootstrap.ts)

A future feature flag can control this one menu entry when the menu is built. The initialization dialog and its setup process work independently of the importer. [Apps Script menus](https://developers.google.com/apps-script/guides/menus)

Show four initially blank dropdowns labeled **Categories**, **Accounts**, **Balance History** and **Transactions**. Each lists all unmanaged tabs by their actual names, including hidden tabs. Exclude Common Cents data and setup tabs, reports and hidden calculation sheets. Use the configured tab names from Tab Layout for mapped tabs and the workbook definition for reports, calculation sheets and Tab Layout itself. [Tab Layout](../../src/apps-script/server/shared/TabLayout.ts) · [Managed sheets](../../src/apps-script/server/bootstrap/Preflight.ts)

Enable **Import** once all four choices are distinct. Send the four names to the server and resolve them against the available source list. The dropdowns identify the tabs. The standard Tiller headers identify the fields within each tab.

Require an exact match to each required header below, including capitalization and whitespace. Read hidden columns too. Use the original header text without trimming, case folding, aliases, fuzzy matching or position-based inference. A copied or converted field or account lookup key requires its header even when its cells may be blank. Headers for ignored or derived fields are optional. For Accounts, use the account list described below.

Check all four header sets before any import writes, including resizing. If a required header is missing, stop and list the selected tab and every missing header by its exact expected name. For example, if a Transactions copy uses `Account Id` and lacks `Full Description`, report **Copy of Transactions** with missing headers `Account ID` and `Full Description`. The owner can rename the copied headers to the standard names and retry. Report an ambiguous required header in its table the same way.

Count records below each header through the last populated row, including filtered or hidden rows. Skip empty lines and unused template rows with only derived values. A category row supplies a category name. A populated account has an Account Id or account details in the account list. A populated history or transaction row has an event date, amount, account ID or other record data. Never drop a record because its amount is zero, its category is blank or its account is hidden.

Read one source table at a time. Require a nonempty account list and a usable Account Id and Account name for each entry. The entire value of each Account Id is an opaque string, even where the display clips it. Build a lookup from these values to the new IDs. The owner assumes account names are unique within an institution. Account numbers, names and labels play no part in the lookup.

Before writing, stop if a populated activity row has no account key or its key cannot be mapped. Require a calendar date and numeric amount on each activity record, a time for each balance and usable values in the copied fields. A formula error in a needed field can indicate a broken source copy. Report the tab, row and field so the owner can correct the source selection or resolve the missing value. These checks cover the four selected inputs only.

## Field mappings

Read typed cell values in bulk. Write dates as Sheets calendar dates, amounts as numbers, and identifiers, account and check numbers as text. Retain leading zeros, masking and blanks. Use the displayed text for a number formatted with leading zeros. Preserve descriptive text literally, including a leading `=`, which Sheets would otherwise interpret as a formula. Use Tab Layout to resolve destination fields and write only mapped record columns. [Range values](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Literal text helper](../../src/apps-script/server/shared/SpreadsheetValues.ts) · [Tab Layout](../../src/apps-script/server/shared/TabLayout.ts)

For both history tables, derive Month as the first day of the event month and Week as the Sunday on or before the event date. For balances, also derive Quarter as the first day of the calendar quarter and Year as January 1. For example, December 31, 2026 gives December 1, December 27, October 1 and January 1 of 2026, respectively. For Balance History, use the converted local Date. For Transactions, use the original transaction Date. Neither calculation uses Date Added. [Balance calendar fields](../../src/apps-script/server/BalanceHistory.ts) · [Transaction calendar fields](../../src/apps-script/server/shared/ManualTransactionRows.ts)

### Categories

Import every named category in source order, including hidden and unused categories. The importer uses these four Tiller headers. [Tiller Categories](https://help.tiller.com/en/articles/3250769-customizing-categories) · [Common Cents Categories](../../src/apps-script/server/config/tabs/categories-definition.json)

| Tiller            | Common Cents | Treatment                                                               |
| ----------------- | ------------ | ----------------------------------------------------------------------- |
| Category          | Category     | Copy the name exactly. Transactions refer to it by name, ignoring case. |
| Group             | Group        | Copy the text, including a blank.                                       |
| Type              | Type         | Copy `Income`, `Expense` or `Transfer` directly.                        |
| Hide From Reports | Visibility   | Map `Hide` to `Hide` and a blank to `Show`.                             |

The owner confirmed that a blank Hide From Reports cell means `Show`. Leave Note blank and retain the Sorted formula for dropdowns. Ignore Tiller's budget columns. Future budgeting will use a separate tab.

### Accounts

Tiller's Accounts tab has a settings table and an account list. Use the list identified by `Account Id`. It already includes the effective Group and Hide values. Resolve Account, Group and Hide within the same list and ignore the separate settings table, including Class Override. Import each account, including hidden accounts.

| Tiller Accounts                 | Common Cents Accounts                                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Unique Account Identifier       | Ignore the display label and its parenthetical code.                                                                    |
| Account Id                      | Generate a new Common Cents Account ID using `Utilities.getUuid()`. Save the pair for this import.                      |
| Account, Account #, Institution | Copy to Name, Account # and Institution.                                                                                |
| Last Balance, Last Update       | Latest reading summary. Use the actual history rows for balances. Leave Opening Balance and Opening Balance Date blank. |
| Type, Class (BH), Class         | Leave Type for owner selection. Retain the Accounts Class formula.                                                      |
| Group                           | Copy to Group, including a blank.                                                                                       |
| Hide                            | Set Visibility to `Hide` for `Hide` and `Show` for blank.                                                               |

Set Source to `Manual` and Date Added to the spreadsheet date when the import started. Leave Note, Closed Date, Metadata, Source Connection ID, Source Account ID and Source Account Type blank. Leave the calculated Class and sorted account and institution lists to bootstrap. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Account creation defaults](../../src/apps-script/server/AccountCreation.ts)

### Balance History

| Tiller Balance History          | Common Cents Balance History                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Date, Time                      | Convert the combined GMT/UTC timestamp to the destination spreadsheet's local Date and Time.                         |
| Date Added                      | Preserve the original calendar date.                                                                                 |
| Account, Account #, Institution | Copy the row's historical values, including a blank Account #.                                                       |
| Account ID                      | Look up the new Account ID using the saved pair.                                                                     |
| Balance ID                      | Generate a new Balance ID for each reading.                                                                          |
| Balance                         | Copy the numeric value directly. Positive liabilities stay positive.                                                 |
| Month, Week                     | Derive the four calendar fields from Date.                                                                           |
| Type, Class                     | Copy the recorded Type and Class as historical text, preserving blanks. These values belong only to Balance History. |
| Account Status                  | Map `ACTIVE` to `Active`. Preserve a blank as blank.                                                                 |

The owner manually synced the accounts shown at about the same time. The recorded times were ahead of local time and appear to be the upstream provider's GMT/UTC sync timestamps. Treat each source Date and Time pair as one UTC instant for this import.

Read the calendar date and clock time from the copied cells before combining them. For numeric Sheets values, use the day number and fraction of a day. For Apps Script Date values, use the copied sheet's time zone to recover the calendar and clock components displayed in the cells. Interpret those components together as UTC. This keeps a time-only cell's underlying date out of the calculation. [Range values](<https://developers.google.com/apps-script/reference/spreadsheet/range#getValues()>) · [Sheets date and time representation](https://developers.google.com/workspace/sheets/api/guides/formats)

Use the destination's `getSpreadsheetTimeZone()` and the existing balance timestamp conversion to format the instant in that zone. Apply the offset for the instant, including daylight saving time. Store the resulting local Date as a whole day and Time as a fraction of a day, retaining milliseconds. If conversion crosses midnight, use the resulting local day for all calendar fields. [Spreadsheet time zone](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet#getSpreadsheetTimeZone()>) · [Apps Script date formatting](<https://developers.google.com/apps-script/reference/utilities/utilities#formatDate(Date,String,String)>) · [Balance History writer](../../src/apps-script/server/BalanceHistory.ts)

Reports compare the stored local Date and Time and use Sheets' `TODAY()` for relative periods. They use the spreadsheet's calendar. During the repeated hour when daylight saving time ends, two UTC instants can have the same local Date and Time. Sheets stores no offset in these fields. Keep both readings and use the source row order to break a tie. [Balance History Tracker](0089-balance-history-tracker-report.md) · [Balance History ordering](0047-balance-history-tab.md)

Keep every reading. Order by converted Date descending, then converted Time descending, then original source row ascending. Balances uses the first reading for each account. Balance History Tracker selects the latest time and breaks ties by the first row. Net Worth Tracker subtracts liabilities from assets. [Balances](../../src/apps-script/server/BalancesReportBootstrap.ts) · [Balance History Tracker](0089-balance-history-tracker-report.md) · [Net Worth Tracker](0137-net-worth-tracker.md)

### Transactions

Common Cents links transactions to imported category rows by name. Copy the original category text without recategorizing it. An unmatched name remains on the transaction but cannot contribute to a report that depends on its category definition. A blank category remains valid. The importer takes the category list directly from the source tab, so it also retains categories that have no transactions. [Categories](0003-categories-tab.md) · [Transaction validation](../../src/apps-script/server/config/tabs/transactions-definition.json)

| Tiller Transactions             | Common Cents Transactions                                                                                                          |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Date, Date Added                | Copy both dates independently. Include future-dated manual entries.                                                                |
| Description, Full Description   | Preserve both texts independently.                                                                                                 |
| Note, Category, Tags            | Copy as recorded, including blank categories. Keep the existing tag text.                                                          |
| Amount                          | Copy the signed number. Expenses and card charges are negative. Income, refunds and card payments are positive.                    |
| Account, Account #, Institution | Preserve the historical row values.                                                                                                |
| Month, Week                     | Derive from Date.                                                                                                                  |
| Transaction ID                  | Generate a new Transaction ID per row. Ignore the Tiller value, including any `manual:` prefix. Leave Source Transaction ID blank. |
| Account ID                      | Look up the new Common Cents Account ID.                                                                                           |
| Check Number                    | Copy as text.                                                                                                                      |
| Reference #, Categorized Date   | No corresponding fields.                                                                                                           |
| Reconcile Date                  | Leave Statement Date blank for the owner.                                                                                          |
| Metadata                        | Convert the matching flag as described below.                                                                                      |

Use `Manual` for every row. Leave Transfer ID blank. Keep separate lines for a card payment and for any itemized purchases, even when their date, description and amount match. Order by Date descending and preserve the source row order within a date. A planned payment dated January 8 and added December 22 keeps those two dates. [Tiller transaction columns](https://help.tiller.com/en/articles/432681-transactions-sheet-columns) · [Common Cents transaction fields](0001-transactions-tab.md)

#### Matching flags and statement dates

Tiller's `manualTransaction.reconcile` flag identifies a transaction awaiting a match. Parse each nonblank Metadata cell as JSON. When the flag is the boolean `true`, write the following JSON text to Common Cents Metadata.

| Tiller Metadata                                             | Common Cents Metadata         |
| ----------------------------------------------------------- | ----------------------------- |
| `{"manualTransaction":{"reconcile":true,"ignoredIds":[]}}`  | `{"flaggedForMatching":true}` |
| `{"manualTransaction":{"reconcile":false,"ignoredIds":[]}}` | Blank                         |
| Blank or no `manualTransaction.reconcile` flag              | Blank                         |

Ignore `ignoredIds` even when populated. The import generates new transaction IDs, so old IDs cannot identify Common Cents counterparts. Omit `rejectedTransactionIds`. If a nonblank cell cannot be parsed, report the source tab, row and Metadata field before writing so the flag is not silently lost.

The matching dialog counts flagged `Manual` rows as awaiting review. A match requires a counterpart with a different source, so two imported `Manual` rows cannot match each other. [Manual entry](../../src/apps-script/server/ManualTransactionEntry.ts) · [Matching flags](../../src/apps-script/server/shared/TransactionMatchingFlags.ts) · [Matching rules](../../src/apps-script/server/MatchTransactions.ts)

The owner handles statement reconciliation separately. Leave Statement Date blank regardless of the matching flag or Tiller's Reconcile Date. The owner may later assign a common date or enter actual statement dates.

## Destination preparation and sizing

The importer needs the tabs and mappings created by initialization. Tab Layout supplies open-ended data ranges that include added rows. The report formulas already read those ranges. Initialization normally sizes the grids once, so a separate importer must extend the affected grids itself. It can do so without rerunning initialization or replacing the report formulas. [Tab Layout references](../../src/apps-script/server/config/tabs/tab-layout-definition.json) · [Report installation](../../src/apps-script/server/SpreadsheetBootstrapEngine.ts)

**Fresh destination.** For a new import, inspect only the four destination tables. Accounts, Balance History and Transactions must have no records. Categories must be empty or contain just the starter rows as initialized. Compare the editable category fields to the configured starter values. Check the mapped record fields, excluding formula columns such as Accounts Class and Categories Sorted. If a destination contains other data, identify the tab and stop before writing. [Starter rows](../../src/apps-script/server/bootstrap/SeedRows.ts)

**Growth.** Each data tab needs one header row plus the larger of its configured capacity and its import count. Accounts defaults to 50 data rows and Categories to 250. Balance History and Transactions each default to 1,000. Append only the missing rows to the affected grids. Extend the existing formats, validation and banding to new rows as applicable. Add the existing per-row Class formula on new Accounts rows. Leave existing formula cells, report controls and chart anchors in place. [Row insertion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#insertRowsAfter(Integer,Integer)>) · [Formula coverage](../../src/apps-script/server/bootstrap/Formulas.ts) · [Presentation](../../src/apps-script/server/bootstrap/Presentation.ts)

**Categories.** The imported list supplies the entire table. Clear only the editable cells of the verified starter rows before loading Categories. This also removes surplus starter entries when the imported list is shorter. Preserve the Sorted formula and the account type catalog.

Let **T** be the larger of the transaction count and the Transactions default. Let **B** be the larger of the balance reading count and the Balance History default. The first two rows below describe the data tabs. Report sizes include space for controls and headings.

| Sheet                   | Total rows         | Basis                   |
| ----------------------- | ------------------ | ----------------------- |
| Transactions            | T + 1              | One header row          |
| Balance History         | B + 1              | One header row          |
| Transaction Tracker     | max(T, 5,000) + 12 | Results start at row 13 |
| Account Register        | max(T, 5,000) + 7  | Results start at row 8  |
| Balance History Tracker | max(B, 5,000) + 12 | Results start at row 13 |

Use the same sizing rules as the three report installers. Grow the report grids only where the required size exceeds current capacity. For Net Worth Tracker, allow 30 fixed rows plus three per account and 15 fixed rows plus one per account on its calculation sheet. For Cash Flow Forecast, allow at least as many rows as the Accounts grid. Allow one row per account plus the header on Calc:Balances. On Balances allow nine fixed rows, one row per account and two more per group for its subtotal and spacer. Use the configured minimum or three rows per account plus nine, whichever is larger, to cover the case where every account has its own group. [Transaction Tracker](../../src/apps-script/server/TransactionTrackerReportBootstrap.ts) · [Account Register](../../src/apps-script/server/AccountRegisterReportBootstrap.ts) · [Balance History Tracker](../../src/apps-script/server/BalanceHistoryTrackerReportBootstrap.ts) · [Balances](../../src/apps-script/server/BalancesReportBootstrap.ts)

Category Tracker and Calc:Category Tracker retain their configured bootstrap sizes. [Category Tracker definition](../../src/apps-script/server/config/reports/category-tracker-definition.json)

The Transaction Tracker and Balance History Tracker calculation sheets need room from row 2 for their longest selector list. Use the account count, distinct institutions in each source and individual comma-separated tag values in Transactions as bounds. Allow space for the imported category count on both calculation sheets and keep their configured minimums.

## Import stages and restart behavior

Apps Script runs each server call separately. The dialog waits for a response before requesting the next batch. Store the selected names, start date, row counts, stage and next destination offset in document properties, the bound script's private storage for this spreadsheet. Save account ID pairs separately from progress. Google limits an execution to six minutes and a property value to 9 KB, with 500 KB per store. Keep each account pair small and leave transaction and balance contents in Sheets. [Apps Script limits](https://developers.google.com/apps-script/guides/services/quotas) · [Document properties](https://developers.google.com/apps-script/reference/properties/properties-service) · [Dialog calls](https://developers.google.com/apps-script/guides/html/communication)

| Stage           | Action and handoff                                                                                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prepare         | Save the import plan, original and required grid sizes, starter row count and Tiller-to-Common Cents account ID pairs. Extend the grids and clear the verified starter values. Flush, then advance to Categories. |
| Categories      | Write the imported category fields in source order starting at row 2. Flush and advance to Accounts.                                                                                                              |
| Accounts        | Write the account fields in source order starting at row 2, using the saved IDs. Flush and advance to Balance History.                                                                                            |
| Balance History | Write the ordered rows with the recorded Tiller Type and Class. Advance to Transactions after the last batch.                                                                                                     |
| Transactions    | Write the ordered rows with converted matching flags. After the last successful batch, mark the import complete.                                                                                                  |
| Complete        | Retain the import result with the four row counts. Clear temporary mappings and progress.                                                                                                                         |

The modal dialog requests the next batch or stage automatically until the import finishes. The importer writes literal values using Tab Layout. The owner creates `COLUMN_REF` for formulas and reports after import. [Named function setup](../../GETTING_STARTED.md)

### Batches and failures

For each data stage, read one source table at a time as a rectangular array. Build the ordered list in memory using the ordering rules for that table. Rebuild that order from the unchanged source tabs on a later execution. Skip the completed prefix. This avoids storing thousands of records in properties or making a service call for each account lookup. [Apps Script batch operations](https://developers.google.com/apps-script/guides/support/best-practices)

Start with blocks of up to 1,000 rows. Within a call, write successive blocks while there is time for another block, returning progress before the execution limit. Tune the block size and time margin with the full dataset. Each block starts at row 2 plus the number of completed records in that table. Use one rectangular write per contiguous set of mapped columns. Leave formula columns outside the write. Skip row insertion, per-row formatting, categorization and matching. [Range writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>)

Flush all writes for the block, then save the next offset. A successful write and flush establish completion. If a write, flush or progress save fails, stop and report the stage and affected range. Reopening the dialog resumes from the last saved position. If a write succeeded but the progress save failed, the retry replaces only that unfinished block. The saved account pairs keep links stable. Activity IDs can be regenerated for an unfinished block because nothing outside the operation references them yet. [Spreadsheet flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

If the dialog closes or a response is lost, reload the saved stage and counts. Show the completed and total row counts for each table. If the completion response is lost, the recorded completion prevents starting another import. Remove temporary state only after recording completion. If preparation is interrupted, resume that stage. Recalculate the missing rows from the current grid sizes, finish formatting and formula coverage between the saved original and required sizes, and clear only the saved starter range. Save the Categories stage before writing any imported category rows.

## Data ownership and review decisions

The bound script reads and writes within the active spreadsheet using the existing `spreadsheets.currentonly` permission. The dialog receives tab names, status and counts. Financial rows and the temporary ID mapping stay in the owner's spreadsheet and its script properties. Keep transaction data, descriptions, account numbers and ID pairs out of logs. The import needs no external API, new credentials or broader spreadsheet permissions. [Apps Script manifest](../../appsscript.json)

The owner can review the following proposed choices together with the workflow.

- **Copy the tabs directly.** The owner chooses the destination in Sheets. The script needs access only to that spreadsheet, and a rebuild uses the data copied from Tiller at that time.
- **Use fixed destination ranges and saved progress.** This permits an interrupted batch to run again without adding a second row. The workflow assumes one spreadsheet session and unchanged source tabs during the import.

The capacity run will determine the practical batch size and time margin.

## Implementation validation

Use synthetic data in a fresh disposable spreadsheet. Exercise the actual initialization and reports, including the following cases.

- Run ordinary initialization, then copy all four tabs using Sheets and select the copies by name. Include hidden tabs and a working formula that supplies a required value. Verify that an unresolved required value blocks import with the source location. Confirm that managed names are excluded, repeated tab choices prevent writes, and the two Accounts tables can have different row orders. Reorder source fields and verify the same mapping. Remove or change several required headers, including case and whitespace variations. Verify the error lists each exact missing name by selected tab before any write. Keep the source copies intact.
- Start a new import with a record in a destination table or an edited starter category. Confirm that the importer reports the affected tab before resizing or writing. Verify that normal initialization and the import have separate dialogs.
- Import accounts with Type unset. Include hidden accounts, a renamed account, zero balances, positive liabilities, multiple readings on one day and exact ties. Verify that Hide affects only Visibility, hidden accounts retain all their history and `ACTIVE` becomes `Active`. Check ID links, historical text and latest balance selection. Verify local Date and Time, including midnight and subminute precision. Verify that the existing Class formula remains in place.
- Run the same UTC readings with two different destination spreadsheet time zones. Check local date rollover across a week, month, quarter and year boundary and verify that Date Added stays unchanged. In a zone with daylight saving time, check the spring clock jump and both occurrences of the repeated hour in autumn. Verify that tied readings retain their source order.
- Import a category list with an unused category, a hidden category and a name shared with a starter category. Use a list shorter than the starter list. Verify the imported list is the sole source of category rows, the Sorted formula is intact and the script proceeds to transactions without owner input. Check that Category, Group and Type carry over, Hide From Reports maps a blank to `Show` and `Hide` to `Hide`, budget columns are ignored and transaction category text stays unchanged, including blanks.
- Include separate transactions with the same details, both sides of a card payment, a future date, a blank category, a leading-zero check number and distinct descriptions. Verify the Manual source, original dates and amounts, and deferred fields.
- Import the sample Metadata above and a flagged row with a nonempty `ignoredIds` list. Verify that both produce exactly `{"flaggedForMatching":true}`, with no rejected IDs. Confirm the matching dialog counts them and excludes rows with a false or absent flag. Include a populated Reconcile Date and verify that Statement Date remains blank in every case.
- Interrupt preparation after growing a grid and after clearing starter values. Verify that resuming finishes preparation without adding extra rows. Interrupt a batch before writing, after writing but before saving progress, and after saving progress but before the response. Verify the owner can continue at the correct offset, with exactly one destination row per original record. Copy the same four source tabs into a second clean spreadsheet and repeat the import. Confirm that new IDs link the same records.
- Run a single import with thousands of rows in each of Transactions and Balance History, plus realistic account and description counts. Measure preparation, reads, writes, flushes and recalculation time. Select report criteria that reach the last expected results, including a large account register and the full tracker ranges. Check for timeouts and truncated output. Adjust batch sizes or split preparation into bounded stages if measurements require it.

Capacity is a requirement for implementation. The row counts establish grid sizes, and a timed run with the real formulas is still needed to establish performance.
