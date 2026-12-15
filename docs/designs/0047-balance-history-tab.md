# Balance History tab

**Status:** Proposal. Human approval is required before implementation.

Related issue [#47 — Add the Balance History tab](https://github.com/sferguson12/common-cents/issues/47).

## Summary and scope

**Balance History** stores one row per balance entry in the owner's spreadsheet, with the most recent balance at the top. When a manual or Plaid workflow records a balance, it copies the account's current details and classification from **Accounts**, calculates the calendar fields, and inserts the row in order by balance date and time. Each row is a snapshot of the information at the time it was added. Later edits to Accounts, including a change to an account's Type or Closed Date, leave earlier history intact.

Issue #47 covers creating the tab and defining how each row is populated. The manual entry interface, Plaid retrieval and scheduling, and the current and projected **Balances** report are separate work under the balance tracking epic. [Issue #46 — Account balance tracking and reporting](https://github.com/sferguson12/common-cents/issues/46)

## Requirements

- Use the 14 columns from the reference in the specified order. Follow Common Cents styling and match Accounts widths for the corresponding columns. Omit Plaid source fields.
- The issue requires an append-only log of literal values. Insert a new worksheet row for every balance in date and time order. This shows the newest balances first and preserves existing records. Copy the account details and Type and Class when the balance is added. Generate a separate Balance ID for each entry. A blank Closed Date produces `Active`, and a populated Closed Date produces `Closed`.
- Store the balance date and time, derive Month and Week from that date, and store the date the row was added. The owner confirmed that every Plaid entry uses the time Common Cents retrieved the balance, which can differ from when the row is added. Manual entry uses one point in time for both.

## Proposed sheet layout

Add an empty, visible tab named **Balance History** with the logical ID `balance-history`. Use the workbook bootstrap, the setup process that creates sheets from configuration, to register it in the workbook manifest and publish its 14 column mappings in **Tab Layout**. Tab Layout connects stable tab and column IDs to the workbook's sheet names and header positions. Start with 1,000 blank data rows, the same initial size as Transactions, and place the new tab after **Account Types** in the initial tab order. [Workbook manifest](../../src/apps-script/server/config/workbook-definition.json) · [Transactions definition](../../src/apps-script/server/config/tabs/transactions-definition.json)

Use row 1 for the header and column A for the first field. Keep all columns visible. Inherit the workbook's Overpass font, dark teal header with white text, frozen header row, and alternating row colors. The reference provides the column order. The Accounts definition provides widths for account fields and Date Added, and Transactions provides the width for Balance and the convention for date fields. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Workbook manifest](../../src/apps-script/server/config/workbook-definition.json)

| Column | Header         | Logical ID      | Value stored when added                                                                                                | Width (px) |
| ------ | -------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------: |
| A      | Date           | `date`          | Calendar date of the balance timestamp in the spreadsheet's time zone.                                                 |        100 |
| B      | Time           | `time`          | Local time of day from the same timestamp.                                                                             |        100 |
| C      | Account        | `account`       | Copy `Accounts.Name`.                                                                                                  |        200 |
| D      | Account #      | `accountNumber` | Copy `Accounts.Account #` as text, keeping leading zeroes or masking. Leave blank if Accounts has no value.            |        100 |
| E      | Account ID     | `accountId`     | Copy `Accounts.Account ID`, the stable ID assigned by Common Cents.                                                    |        150 |
| F      | Balance ID     | `balanceId`     | Generate a fresh UUID, a random identifier stored as text, using the same Apps Script utility used for Account IDs.    |        150 |
| G      | Institution    | `institution`   | Copy `Accounts.Institution` or leave blank if Accounts has no value.                                                   |        150 |
| H      | Balance        | `balance`       | Store the numeric amount supplied by the entry workflow. Preserve its sign and accept zero.                            |        100 |
| I      | Month          | `month`         | Store the first day of the calendar month containing Date.                                                             |        100 |
| J      | Week           | `week`          | Store the Sunday on or before Date, even when it falls in a different month or year.                                   |        100 |
| K      | Type           | `type`          | Copy the current Common Cents `Accounts.Type` label.                                                                   |        100 |
| L      | Class          | `class`         | Copy the evaluated `Accounts.Class` value. Accounts looks it up in **Account Types**.                                  |        100 |
| M      | Account Status | `accountStatus` | Store `Active` for an empty Closed Date and `Closed` for a populated Closed Date, regardless of the balance timestamp. |        120 |
| N      | Date Added     | `dateAdded`     | Calendar date when the row is added, in the spreadsheet's time zone.                                                   |        100 |

Format Date, Month, Week, and Date Added as `m/d/yyyy` and align them left. Store these as whole day numbers in Sheets so they can be sorted or grouped by date. Store Time as a fraction of a day, display it as `h:mm AM/PM`, and align it right. Display Balance using the Transactions amount format, `$#,##0.00`, and align it right. Format text fields as plain text (`@`) and align them left. Mark all fields as `application` in the tab definition because the entry workflows supply their values. The tab starts without seed rows, formulas, or links to other sheets. [Google Sheets date and number formats](https://developers.google.com/workspace/sheets/api/guides/formats) · [Apps Script UUID utility](<https://developers.google.com/apps-script/reference/utilities/utilities#getUuid()>) · [Account Types design](0039-account-types.md)

## Row creation contract

1. The entry workflow supplies a Common Cents Account ID and a finite numeric balance. Apps Script finds that account and reads the fields in the table through Tab Layout. Read the result of the Accounts Class formula as a value and copy the account fields as they exist when recording the row, including for a Plaid balance retrieved on an earlier date.
2. Capture the recording time before writing. Manual entry uses that single timestamp for Date, Time, and Date Added. For Plaid entry, capture the retrieval time when Common Cents successfully receives the balance. Use the retrieval timestamp for Date and Time and the recording timestamp for Date Added. Convert both timestamps to the spreadsheet's time zone before taking their local dates. Derive Month and Week from the resulting balance Date using the Transactions calendar convention. [Apps Script spreadsheet time zone](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet#getSpreadsheetTimeZone()>) · [Transactions tab design](0001-transactions-tab.md)
3. Build the row and find its position by comparing the stored Date first and Time second, both descending. Put a new row before the first entry with an older or equal balance date and time. If history is empty, put it directly below the header. If the new entry is older than all existing entries, put it after the last entry. Equal timestamps appear in reverse order of recording, and Date Added plays no role in placement.
4. Always insert a new worksheet row at that position for each balance. The writer never searches for, reuses, or fills an existing blank row. The tab grows by one row for each insertion. Existing rows shift down as units, preserving their values and relative order, including any owner cells in those rows. Carry the tab's formats into the inserted row and write only the 14 resolved fields. Use the existing literal text writer convention for copied text starting with `=` so the spreadsheet stores the text without evaluating it. [Apps Script row insertion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#insertRowsBefore(Integer,Integer)>) · [Apps Script range writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>)
5. If an account cannot be resolved or the entry lacks a usable amount or required timestamp, report that the entry could not be prepared and leave history alone. Surface Sheets service failures to the entry workflow. If an error occurs during the write and the outcome is uncertain, tell the owner the save may have completed before they try again. Successful writes complete the save without reading the row back.

For example, suppose Common Cents retrieves a Plaid balance on November 30 at 11:58 PM in the spreadsheet's time zone and adds it just after midnight. The row's Date is `11/30/2026`, Time is `11:58 PM`, Month is `11/1/2026`, Week is `11/29/2026`, and Date Added is `12/1/2026`. It goes below any December 1 balances already in the history. Its Type, Class, and Account Status are the values in effect when the row is added on December 1.

Ordering uses the local date and time stored in the sheet. During the repeated hour when daylight saving time ends, it follows the local clock because the stored values have no time zone offset. [Google Sheets date and time values](https://developers.google.com/workspace/sheets/api/guides/formats#about_date_time_values)

## Decisions for review

### Plaid balance timestamp

Using the retrieval time for every Plaid entry gives Date and Time the same meaning across institutions, including Apple Card. Plaid documents `balances.last_updated_datetime` as the time of the last balance update and returns it only for Apple Card. That update can precede retrieval when Plaid returns cached data. [Plaid Balance API](https://plaid.com/docs/api/products/signal/)

Issue #47's example already refers to retrieval. Its acceptance criterion says “Plaid's balance timestamp,” which could refer to the provider's update field. Suggested replacement for that criterion:

> Populate Date and Time from when Common Cents retrieves a Plaid balance or from the single timestamp captured when a manual balance is added.

### Snapshot and amount conventions

Storing snapshots repeats account text on each entry. That lets the history keep its original meaning after an account is renamed, reclassified, or closed. A lookup in the history would substitute current metadata into earlier entries. The workbook's dollar display matches the reference and Transactions. The history has one Balance number per entry. The manual and Plaid workflow designs will define currency eligibility and the meaning of their supplied amounts, including how the Plaid workflow selects a balance field. The history writer applies no conversion or class-dependent sign change.

## Data ownership

The record stays in the owner's spreadsheet under the existing workbook permissions. The Account # field repeats the value the owner already keeps in Accounts, including its mask if present. Account ID and Balance ID are Common Cents IDs. Plaid source labels, provider identifiers and account types, credentials, and raw responses stay out of Balance History. Tab setup requires only the existing Apps Script spreadsheet access.

## Validation for implementation

- Initialize a blank workbook and inspect the tab location, 14 header mappings, visibility, widths, number formats, and workbook styling. Confirm the tab starts with 1,000 blank data rows below the header and no installed formulas.
- When the entry workflows are implemented, check that a manual entry near local midnight uses one timestamp and that a delayed Plaid entry can have a different Date Added. Verify Plaid entries use retrieval time both with and without a provider timestamp. Exercise a Sunday and a week spanning a month boundary. Confirm time and amounts are numeric, including a zero balance.
- Record balances before and after a change to the account's Type, Class, or Closed Date. Confirm the older row retains its values, the new row copies the latest values, the status uses `Active` or `Closed` as specified, and the IDs are distinct. Include a leading-zero Account # and a label starting with `=` to verify literal storage.
- Confirm the most recent balance appears at the top, a delayed Plaid entry lands at the position dictated by its retrieval time, and a new entry with an equal timestamp appears before the matching rows. Confirm row insertion preserves existing snapshots and owner cells, and check behavior when an entry cannot be prepared or a Sheets write fails.
- Confirm the worksheet grows by one row per balance, including for the first balance and when the sorted position already has a blank row below the last entry.
