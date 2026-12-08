# Manual transaction entry

**Status** — Proposal requiring human review and approval before implementation.

**Related issue** — [#20 — Design manual transaction entry](https://github.com/sferguson12/common-cents/issues/20)

## Scope and requirements

Add a dialog in the bound Common Cents workbook for recording a posted withdrawal, deposit, or transfer. Save one row for a withdrawal or deposit and two linked rows for a transfer. Keep the ledger newest first and add sheet rows as needed to insert each entry at its date position. The workflow ends when the ledger rows are saved. Import matching, statement reconciliation, balance updates, transaction editing, and Hours calculation are separate work. [Transactions design](0001-transactions-tab.md) · [Manual matching #17](https://github.com/sferguson12/common-cents/issues/17) · [Hours #16](https://github.com/sferguson12/common-cents/issues/16).

The existing schema defines one event date and one internal Transaction ID per row, `Manual` as the provenance of a new manual entry, and a shared Transfer ID for the two rows of a transfer. Outgoing amounts are negative and incoming amounts are positive for both Asset and Liability accounts. Category is optional and refers to a current category by name where one exists. The account relationship uses the stable Account ID. Managed sheets use logical tab and column IDs, row 1 for headers, and row 2 for the first data row. Initialization creates an initial Transactions allocation, which manual entry may extend as needed. [Transactions design](0001-transactions-tab.md) · [Accounts design](0002-accounts-tab.md) · [Categories design](0003-categories-tab.md) · [Tab Layout](0005-tab-layout-tab.md) · [Transactions definition](../../src/apps-script/server/config/tabs/transactions-definition.json).

The account picker shows accounts with `Visibility = Show` and excludes accounts with `Visibility = Hide`. Visibility is the only account-picker eligibility rule.

## Proposed dialog

Open **Common Cents → Add Transaction…** as an Apps Script HTML modal using the existing client build. Load visible account and category choices and today's calendar date in the workbook's time zone through a read-only server call. Keep Save disabled while loading and explain when setup is incomplete or no visible account is available. The browser sends strings for dates and amounts through `google.script.run`. The server owns validation, sign conversion, account lookup, and row construction. [Source layout](../source-layout.md) · [Apps Script dialog communication](https://developers.google.com/apps-script/guides/html/communication).

| Field                    | Proposed behavior                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Type                     | Withdrawal, Deposit, or Transfer. Default to Withdrawal.                                                                                                                                                                                                                                                                                                                                                           |
| Date                     | Required event date, initially today. The browser sends `YYYY-MM-DD`; parse it with `Utilities.parseDate` in the workbook time zone and use the returned `Date`.                                                                                                                                                                                                                                                   |
| Amount                   | Enter a positive dollar amount. Parse it with `parseFloat` on the server, reject non-finite values and values at or below zero, then apply the sign for each row. The spreadsheet formats the numeric value.                                                                                                                                                                                                       |
| Account                  | Required. Send the selected Account ID. Label the first account **From account** and the second **To account**. Keep To account visible and disabled outside Transfer, preserving its selection. Use account name and institution as labels and add the internal ID when needed to distinguish otherwise identical labels. Require different IDs for transfers.                                                    |
| Category                 | Optional. Label both controls **Category** and offer current categories with `Visibility = Show`. Both start blank. Keep To category visible and disabled outside Transfer, preserving its selection. On a transfer, copy the From category to the To category only when the To category is blank; preserve a nonblank To category. Keep category Type independent of transaction direction and transfer identity. |
| Description              | Required and nonblank after trimming outer whitespace.                                                                                                                                                                                                                                                                                                                                                             |
| Note, Tags, Check Number | Optional text. Retain the existing comma-delimited Tags representation. Preserve Check Number as text, including leading zeros.                                                                                                                                                                                                                                                                                    |

Offer Accounts records with `Visibility = Show`, a name, and an Account ID. `Visibility = Hide` records are never shown. Offer Categories records with `Visibility = Show`; hidden categories are never shown. Submit the selected Account ID; the server reads that account's Name and Institution for the transaction snapshot. Write the selected category text. The spreadsheet remains editable, so manual changes to registry values are handled by the owner. [Accounts design](0002-accounts-tab.md) · [Categories design](0003-categories-tab.md).

Disable repeat submission while saving. After success, show “Transaction added” or “Transfer added,” retain Type, Date, account and category selections, and clear Amount, Description, Note, Tags, and Check Number. Do not autofocus fields. Reset restores the initial selections and the workbook's current date. Close dismisses the modal. If validation or a spreadsheet operation reports an error, keep the form values and show the error.

## Ledger fields

| Logical column IDs                    | Proposed values                                                                                                                                                                                                 |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `date`, `month`, `week`, `dateAdded`  | Event date, first day of its month, Sunday on or before it, and workbook calendar date at save time. Write `Date` values using the workbook time zone.                                                          |
| `description`, `fullDescription`      | The same initial description. A transfer uses it on both rows.                                                                                                                                                  |
| `note`, `tags`                        | Optional text. A transfer shares these values across both rows.                                                                                                                                                 |
| `checkNumber`                         | Optional text. For a transfer put it on the outgoing row because the check is drawn on that account.                                                                                                            |
| `category`                            | The selected current category name or blank. Each transfer row uses its own category selection.                                                                                                                 |
| `amount`                              | Negative for Withdrawal and the outgoing transfer row. Positive for Deposit and the incoming transfer row. Both transfer sides use the same magnitude.                                                          |
| `account`, `accountId`, `institution` | Snapshot name, stable ID, and institution for the selected account on each row.                                                                                                                                 |
| `accountNumber`                       | Blank for manual entries. Accounts permits arbitrary user-supplied text, while this transaction field is reserved for masked display values. Do not copy a potentially unmasked value into the transaction log. |
| `transactionId`, `transferId`         | A new opaque UUID per transaction row, plus one shared opaque UUID for a transfer pair. A withdrawal or deposit leaves Transfer ID blank.                                                                       |
| `source`, `sourceTransactionId`       | `Manual` and blank, respectively. The account's source type does not change this transaction's provenance.                                                                                                      |
| `hours`, `statementDate`, `metadata`  | Blank. The dialog has no reconciliation or matching flag.                                                                                                                                                       |

For example, a $100 transfer from Checking to Credit Card creates adjacent rows of +$100 for the card payment and -$100 for Checking. The rows have distinct Transaction IDs, the same Transfer ID, and net to zero. Write the incoming row first within its date group. [Transactions design](0001-transactions-tab.md).

## Save and placement

### Placement rules

Keep transaction rows newest first by `Date`. Scan the Date column from row 2 and place the new group before the first row whose date is the same or older. This puts new same-date entries before existing ones. If all existing dates are newer, place the group after the last transaction; if all are older, place it at row 2. Keep each date's rows together and preserve the order of existing rows. For a transfer, insert its two rows together, incoming row first and outgoing row second. Identical manual entries are allowed and do not trigger duplicate searches.

Insert one or two full sheet rows directly at the insertion position, then write the new transaction values into those rows. If all existing transactions are newer, insert after the last populated row. Preserve existing rows by using sheet row insertion; do not stage blank rows or move a block from the tail. Do not scan the full ledger to audit its order or repair manual edits; use the first matching position found in the Date column. The sheet may grow as needed.

Generate a new Transaction ID for each row and one shared Transfer ID for a transfer with `Utilities.getUuid()`. Write only mapped fields for the new group; batch adjacent mapped columns together so unmapped columns remain untouched. Report the result of the Apps Script operation to the dialog without automatic retries or repair workflows.

### Logical column resolution

Resolve the required Transactions, Accounts, and Categories fields by logical ID through the Apps Script adapter over Tab Layout. Use the mapped tab names and column positions; do not hardcode physical columns. Spreadsheet formulas continue to use `COLUMN_REF`. [Tab Layout](0005-tab-layout-tab.md) · [Bootstrap design](0007-spreadsheet-bootstrap.md).

## Data protection

Keep the form, lookups, and ledger writes in the bound browser dialog, Apps Script request, and owner's workbook under the existing container UI and current-spreadsheet scopes. Limit account options sent to the browser to stable IDs and safe labels. Keep raw account numbers, descriptions, and other submitted values out of diagnostic messages, logs, and persistent dialog state. Use text rendering for form options and feedback. Write user-entered and copied text as literal cell values, including values beginning with `=` or an apostrophe. Spreadsheet `setValues` treats a leading `=` as a formula, so verify that the chosen literal-write handling preserves text and leading zeros. [Apps Script manifest](../../appsscript.json) · [Range.setValues](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>).

## Decisions for review and validation

- **Dialog defaults.** Confirm the default Type, transfer category behavior, and fields retained after saving.
- **Account number.** Keep `Transactions.Account #` blank for manual entries because the Accounts registry accepts user-supplied text that may be unmasked, while the Transactions field is reserved for masked display values.
- **Placement.** Verify that inserting one- and two-row groups preserves their field associations and existing rows. Check withdrawal, deposit, and transfer placement in an empty ledger, before a same-date group, between dates, and after older transactions.
- **Basic behavior.** Verify required fields, optional categories and text fields, `Visibility = Show` choices, generated IDs, derived Month and Week, workbook-local Date Added, transfer linking, and ordinary validation or Sheets service errors.
