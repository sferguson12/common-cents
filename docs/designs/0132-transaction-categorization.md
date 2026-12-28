# Categorize transactions with ordered rules

**Status** — Proposal for human review and approval before implementation.

Related issue [#132 — Automatically categorize imported transactions](https://github.com/sferguson12/common-cents/issues/132)

## Scope and requirements

The owner edits rules on a separate workbook sheet and runs **Common Cents → Categorize Transactions**. The job scans the requested number of rows from the top of Transactions, starting with 100 by default. For each uncategorized transaction, the first matching rule supplies the category and can replace the description. A transaction with no match stays uncategorized.

The owner specified manual execution first. Automatic execution after Plaid sync or CSV upload is later work. This proposal covers the manual job and defines the matching behavior the later callers can reuse.

The owner specified top-to-bottom rule order, account matching by stable Account ID, and inclusive amount bounds that can each be omitted. The owner also specified reusable sorted account and institution lists on Accounts. The manual job applies to any transaction with a blank category in the scan window, regardless of source.

## Proposed rules sheet

Add **Categorization Rules** (`categorization-rules`) next to Categories in the workbook manifest. During clean initialization, map all nine columns in Tab Layout. Each row contains eight editable fields and a hidden **Account ID** calculated from that row’s Account selection. Moving a rule up gives it priority over the rows it passes. The job reads the current order on each run, including hidden or filtered rows.

| Column               | Logical ID            | Entry and behavior                                                                                                         |
| -------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Description          | `description`         | Required literal text to find in Transactions.Description.                                                                 |
| Match Type           | `matchType`           | Dropdown with Contains, Starts With, Ends With, and Exact Match. Blank means Contains.                                     |
| Category             | `category`            | Required dropdown from Categories.Sorted (`sortedCategory`), the same list Transactions uses.                              |
| Account              | `account`             | Optional dropdown from Accounts.Sorted Account (`sortedAccount`). Match the selected internal Account ID.                  |
| Institution          | `institution`         | Optional dropdown from Accounts.Sorted Institution (`sortedInstitution`). Match the institution stored on the transaction. |
| Min Amount           | `minAmount`           | Optional inclusive lower bound.                                                                                            |
| Max Amount           | `maxAmount`           | Optional inclusive upper bound.                                                                                            |
| Description Override | `descriptionOverride` | Optional replacement for the entire Description. Blank preserves the current text.                                         |
| Account ID           | `accountId`           | Hidden formula column. Resolves the Account selection to the ID used for matching.                                         |

Use plain text for the two description fields and the account choice. Use the Transactions currency format for the bounds. Provide dropdowns through the existing bootstrap validation mechanism, with help text for the default match type and amount bounds. Leave unused rows empty and interpret a blank Match Type as Contains when reading a rule. [Tab definitions](../../src/apps-script/server/config/tabs/) · [Validation builder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

### Reusable lists on Accounts

Follow the Categories.Sorted pattern. Append three hidden formula columns to the right of the existing account records. Bootstrap maps all three headers in Tab Layout. Each list starts with one array formula in row 2 that uses `COLUMN_REF` to read Accounts and fills the list downwards. Return a blank when there are no choices. The order of these lists is independent of the order of the account records. [Categories definition](../../src/apps-script/server/config/tabs/categories-definition.json) · [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Tab Layout](0005-tab-layout-tab.md)

- **Sorted Account** (`sortedAccount`) and **Sorted Account ID** (`sortedAccountId`) form a pair. For each Accounts row with a name and an internal ID, build a label from `name` and `institution`, such as `Everyday Checking — Example Bank`. Use the name alone when institution is blank. Pair each label with its `accountId` and sort the two columns together by label. Anchor the formula in Sorted Account and let it fill the adjacent Sorted Account ID column. Only the label column supplies dropdown choices.
- **Sorted Institution** (`sortedInstitution`) uses Accounts.`institution`. Filter out blanks, keep distinct names, and sort ascending.

Use the existing `openRange` validation with source pairs `["accounts", "sortedAccount"]` and `["accounts", "sortedInstitution"]` for Account and Institution respectively. Each dropdown uses its mapped source column from row 2 down. Other features can reference the same lists directly. [Bootstrap validation](../../src/apps-script/server/bootstrap/Validations.ts)

**Account creation.** The existing append logic checks both values and formulas across the row. Even a list formula returning a blank in row 2 would make that row appear occupied. Resolve the three new column IDs alongside `class` and exclude all four mapped positions from both checks in `nextAccountRow_` for manual and Plaid accounts and `nextAvailableRow_` for income sources. Keep checking every other column, including owner-added fields. Account writes target the existing record fields only. [Account creation](../../src/apps-script/server/AccountCreation.ts)

### Account ID on each rule

The owner confirmed that an account name cannot repeat at the same institution and approved computing the ID on Categorization Rules. The Account dropdown shows the name and institution label. During clean initialization, bootstrap hides Account ID and installs one array formula in its row 2 cell. The formula fills the column automatically. Use `COLUMN_REF` for the rule’s Account column and both sorted account columns. Follow the Paycheck Setup pattern of `ARRAYFORMULA` around a blank check and an exact `XLOOKUP`. [Paycheck Setup formulas](../../src/apps-script/server/config/tabs/paycheck-setup-definition.json) · [ARRAYFORMULA](https://support.google.com/docs/answer/3093275?hl=en) · [XLOOKUP](https://support.google.com/docs/answer/12405947?hl=en)

For each nonblank Account selection, find its label in Accounts.Sorted Account and return the ID from the same row of Accounts.Sorted Account ID. Return a blank for an empty selection or a label with no match. The job reads the computed ID with the rule, eliminating the separate Accounts read and lookup map in Apps Script. Only a blank Account selection leaves the rule unrestricted by account.

When Account is selected, require a nonempty ID. A missing ID or formula error stops the run before transaction writes. Report the rule row and Account field. After a rename, select the new label to restore the ID. Matching by ID includes older transactions recorded under the old name. The separate Institution filter compares its selected name with Transactions.Institution, the snapshot taken when the transaction was recorded. A rule specifying both filters requires both to match. [Accounts design](0002-accounts-tab.md)

### Sorting

To reorder Accounts, use **Sort range** on the complete account records, including hidden record fields, and end the range before the three list columns. On Categorization Rules, put the hidden Account ID immediately after the eight editable fields so they form one sortable range. Sort those eight fields together. Both sheets keep their formulas anchored in row 2. Each rule’s ID recalculates from the Account now on its row. [Google Sheets range sorting](https://support.google.com/docs/answer/3540681)

## Manual run

1. Add **Categorize Transactions** directly to the Common Cents menu. Use the existing initialization check and a small modal dialog with **Rows to scan** prefilled with `100`, **Run**, and **Cancel**. Explain that categorized rows count toward the limit. Cancel closes the dialog before submission. While running, disable repeat submission and display progress. [Menu and dialog entry points](../../src/apps-script/server/SpreadsheetBootstrap.ts) · [Apps Script dialogs](https://developers.google.com/apps-script/guides/dialogs)
2. Send only the row count to Apps Script. Require a positive whole number in the dialog and on the server. Reject empty, fractional, zero, negative, or nonnumeric input before reading rules. Resolve the rules and transaction columns through Tab Layout. Read all nine rule columns once in sheet order and validate the rules before scanning transactions.
3. Read at most the requested number of data rows, capped by the last used row. For 100 rows, the window is rows 2 through 101. Count physical rows before filtering, including blank, hidden, and categorized rows. Read only Description, Category, Amount, Account ID, and Institution, using one bounded range per mapped column. A header-only ledger has an empty window. [Sheet.getLastRow](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#getLastRow()>) · [Range.getValues](<https://developers.google.com/apps-script/reference/spreadsheet/range#getValues()>)
4. Skip rows with any existing category, including a name absent from the current category list. A blank Description cannot match a required pattern. Evaluate the remaining rows in memory and prepare only the matched cells for writing.
5. Show the number of rows scanned, transactions categorized, and descriptions replaced. Distinguish an empty rules sheet, an empty scan window, and a completed scan with no matches. Each of these outcomes requires zero writes.

## Rule evaluation

Ignore rows whose eight editable fields are all blank, including rows covered by the Account ID formula. Before writing, report the rule row and field for a missing Description or Category, an unsupported match type, an unresolved account selection, a nonnumeric bound, or a minimum greater than the maximum. A partially entered rule can change which later rule wins, so stop the run for correction.

For each eligible transaction, use its Description as read at the start of the run. Contains looks for the rule text anywhere in the description, Starts With checks the beginning, Ends With checks the end, and Exact Match compares the whole description. Compare the selected Account ID and institution name with their corresponding transaction fields.

Compare the signed Amount with each supplied bound. A missing bound imposes no limit on that side. Zero is a value. Equal bounds select one amount. A transaction without a numeric amount cannot satisfy a bounded rule. Use the numeric values in the cells, independent of currency display formatting.

Every supplied condition must match. Stop at the first matching row and take both outputs from that row. A replacement never triggers another rule. For example, consider these rules in order, with the other filters blank.

| Description | Max Amount | Category     | Description Override |
| ----------- | ---------: | ------------ | -------------------- |
| Market      |      −0.01 | Groceries    | Neighborhood Market  |
| Market      |            | Other Income |                      |

An uncategorized `Market 42` debit of −$12.50 becomes Groceries with Description `Neighborhood Market`. A $12.50 return reaches the second rule and retains `Market 42`. A zero amount also reaches the second rule. To restrict the second rule to positive amounts, set its minimum to $0.01.

## Writes and failures

Write only the matched Category cells and the Description cells with a requested change. Preserve Full Description, which CSV duplicate detection uses and which Plaid can populate with the original provider text. The current Description can differ from that text. [CSV import](0019-csv-transaction-import.md) · [Plaid import](0034-sync-posted-transactions-from-plaid.md)

Group consecutive changes within each mapped column for `setValues`. Split ranges at every gap, even if a single wider range would take fewer calls. This protects unrelated values and formulas between matches and between mapped columns. Use the existing literal text helper for both outputs so a leading equals sign stays text. [Literal text helper](../../src/apps-script/server/shared/SpreadsheetValues.ts) · [Range.setValues](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>)

Write description changes first, then categories, and call `SpreadsheetApp.flush()` once after the writes. Successful service calls and flush complete the run. A read or planning failure stops before writes. A write or flush failure can leave partial changes. Report that possibility and identify the affected row ranges for inspection before another run. A changed description with a blank category might match a different rule on retry. The owner can inspect those cells before deciding how to proceed.

The tradeoff is keeping current spreadsheet access while accepting separate writes for the two fields. The Sheets API offers atomic batch updates but requires a different authorization scope. Keep the bound Apps Script service and the existing manifest permissions for this job. [SpreadsheetApp.flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>) · [Sheets API batchUpdate](https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets/batchUpdate) · [Manifest](../../appsscript.json)

## Data ownership and later automation

Rules and transaction details stay in the owner's workbook and its bound Apps Script execution. The dialog receives counts and actionable errors with row and field references. Keep descriptions, account identifiers, amounts, and rule contents out of logs and diagnostic messages. Sheets calculates the dropdown lists and rule Account IDs. Apps Script evaluates the rules once per run and stores the results as editable values.

Keep the matching function independent of the dialog and row limit. It takes ordered rules and a transaction's current fields and returns either no match or the category and optional replacement. Later, the Plaid and CSV workflows can use the same function on the transactions they just imported. Their target set should come from the import itself because imported rows can appear at different positions in the ledger. The manual limit of 100 belongs to the menu action. The later integration needs its own decision about how to report categorization failures after a successful import.

## Review and validation

The owner approved the hidden Account ID lookup on each rule. The proposal places it after the editable fields to keep the sortable range contiguous. The physical scan window, institution matching against stored names, and the partial-write tradeoff are for review. There are no remaining blocking questions for the manual phase.

For implementation, verify these behaviors with synthetic workbook data and the existing Apps Script test tooling.

- Move overlapping rules and confirm that the first matching row supplies both outputs. Exercise all four match types, the default Contains behavior, and a replacement that would otherwise match a later rule.
- Verify the three dropdowns during clean initialization. Add accounts out of order, including identical names at different institutions and an account with no institution. Check that the account dropdown shows only the labels and that sorting account records preserves each label's ID. Verify distinct institution choices and combined filters.
- Verify that the hidden Account ID formula starts in row 2 and fills the mapped column. Select, change, and clear an Account. Confirm the ID follows the selection, a blank selection matches any account, and sorting the eight editable fields keeps each ID aligned with its rule.
- Run with rule IDs supplied by the sheet and verify that Apps Script reads no Accounts ranges. Test an unresolved selection and a formula error. Each must report the rule row and Account field before any transaction write. Rename an account, select the new label, and confirm that transactions recorded under the old name match by ID.
- Create the first manual account, Plaid account, and income source in separate empty workbook fixtures. Each should use row 2 despite the list formulas. Verify subsequent appends respect unrelated values and formulas, including after moving the mapped list columns together.
- Cover negative, positive, and zero amounts, each one-sided range, both endpoints, equal bounds, and an inverted range. A partially entered rule should stop the job before any transaction write.
- Place a categorized row, a blank row, and matches on both sides of the scan boundary. Confirm the default window, a smaller limit, a limit beyond the ledger, cancellation, invalid input, and a second run after categorization.
- Move mapped columns apart and place unrelated formulas between matches. Verify that only intended cells change, literal overrides remain text, and CSV duplicate detection still uses Full Description. Simulate service failures during reads, writes, and flush to verify the reported outcome.
