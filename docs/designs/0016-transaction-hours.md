# Calculate transaction Hours

**Status** — Proposal requiring human review and approval before implementation.

[Issue #16 — Support transaction Hours calculation and refresh behavior](https://github.com/sferguson12/common-cents/issues/16)

## Workflow and scope

The owner enters their current earnings per hour in **Settings → Hourly Rate**. In Transactions, eligible expenses then show the equivalent working hours. Editing the rate recalculates those hours throughout the ledger, including historical transactions. New transactions and later changes to Amount, Category, or the category's Type participate in the same calculation. The feature covers Hours and the changes needed to keep the formula working during existing ledger operations.

The owner established three requirements.

- Calculate Hours only for expense categories. Income and transfers always have blank Hours.
- Use one array formula for the Hours column. An array formula is a formula in one cell whose results extend into the cells below it.
- Use the current rate for every eligible row, including historical rows. No rates or Hours are saved for a point in time.

## Eligibility and calculation

Resolve each transaction's Category name against the current Categories registry using a case-insensitive, literal name match. Only `Type = Expense` qualifies. Category Visibility controls presentation and has no effect on Hours. A blank category or a name that no longer resolves leaves Hours blank. A populated Transfer ID also leaves Hours blank. Manual transfer entry can assign an expense category to either leg, and the Transfer ID identifies both legs as transfers independently of their categories. [Categories](0003-categories-tab.md) · [Transactions](0001-transactions-tab.md) · [Manual entry](0020-manual-transaction-entry.md)

Use **Hours = −Amount ÷ Hourly Rate** for a qualifying row with a numeric Amount and a usable rate. The ledger stores dollar outflows as negative amounts. Negating Amount makes spending produce positive hours and expense credits such as refunds produce negative hours, so refunds reduce the hours attributable to spending. A qualifying numeric zero produces zero hours. Keep the unrounded numeric result and the existing two-decimal display format.

| Transaction                                                          | Hours              |
| -------------------------------------------------------------------- | ------------------ |
| Expense category, negative Amount                                    | Positive hours     |
| Expense category, positive Amount such as a refund                   | Negative hours     |
| Expense category, missing or nonnumeric Amount                       | Blank              |
| Income or Transfer category, any Amount                              | Blank              |
| Linked transfer with a Transfer ID, any category or Amount           | Blank on both legs |
| Empty row, blank category, or category name absent from the registry | Blank              |

## Hourly Rate

Look up `Hourly Rate` by its full name in Settings, using the same case-insensitive comparison as the Settings contract. Use the native Value, which is in dollars per hour. Proposed validation accepts a blank or a strictly positive number. Bootstrap leaves it blank and displays the validation guidance where the owner enters the rate. The formula also checks the value before dividing. [Settings](0004-settings-tab.md) · [Google Sheets ISNUMBER](https://support.google.com/docs/answer/3093296) · [Apps Script data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

| Rate state                                                  | Result                                                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Blank, zero, negative, text, boolean, or a Value cell error | Eligible rows display blank. Hours never uses a fallback rate.                                                                         |
| Valid positive number entered or changed                    | Sheets recalculates all eligible rows against that number, regardless of transaction date.                                             |
| A valid rate is cleared or becomes invalid                  | Previously calculated Hours become blank until the owner enters a valid rate.                                                          |
| The `Hourly Rate` setting name is missing or ambiguous      | Following the required Settings lookup contract, surface a Sheets `#N/A` on otherwise eligible rows. Do not select an arbitrary Value. |

## Formula installation and ledger changes

Define Hours as a formula-owned field in the Transactions definition. Bootstrap places one formula in the first data cell of the mapped `transactions.hours` column, at row 2. Keep the literal header in row 1 so Tab Layout can resolve it. Reserve the Hours data column for formula results and use the existing warning-only protection for application-maintained cells. The first data cell is the formula's anchor. Its result range, called the spill area, extends downward in the same column. Configure the installer to write the single logical anchor, and reject conflicting setup content in the reserved area without clearing it. Use the existing bootstrap rules for newly initialized tabs or newly added columns. [Spreadsheet bootstrap](0007-spreadsheet-bootstrap.md) · [Transactions configuration](../../src/apps-script/server/config/tabs/transactions-definition.json) · [Google Sheets ARRAYFORMULA](https://support.google.com/docs/answer/3093275)

Pull inputs through `COLUMN_REF`, the workbook named function that resolves logical fields to their current ranges. Use `transactions` fields `transactionId`, `amount`, `category`, and `transferId`, `categories` fields `category` and `type`, and `settings` fields `setting` and `value`. Resolve the rate once per calculation. Match category names exactly after case normalization. Keep the result aligned by row and limit it to the last row with an internal Transaction ID. An empty ledger has a blank result at the anchor, and an unused row within the ledger displays blank. Bounding the output keeps unused grid rows out of transaction scans. This still lets the formula grow as transactions are added. As with other bootstrap formulas, the formula can be installed before the owner defines `COLUMN_REF`, and Sheets may display `#NAME?` until setup is complete. [Tab Layout](0005-tab-layout-tab.md) · [Google Sheets XLOOKUP](https://support.google.com/docs/answer/12405947) · [Google Sheets ARRAY_CONSTRAIN](https://support.google.com/docs/answer/3267036)

Manual entry, CSV import, and Plaid import must omit Hours from transaction writes. Their batched write ranges must skip the mapped Hours column, including blank writes. Matching already writes only specific fields before deleting approved counterparts.

Keep the anchor at row 2 during application operations that insert or delete ledger rows. An insertion above the anchor can move it, and deleting its row can remove it. For each operation with a structural row change, temporarily clear only the anchor, perform existing date placement and row changes with Hours omitted, then set the formula back in the mapped Hours cell at row 2. Use the saved formula text for that operation. This also keeps the anchor itself out of the last-used-row calculations for an empty ledger. A matching review that records only rejections needs no formula changes. Reinstall the formula on normal completion and attempt to reinstall it if a row operation fails after clearing it. If the formula write fails, report the failure through the existing operation, including possible partial ledger changes where applicable. Restore the formula before the operation's existing success boundary and before acknowledging a Plaid batch. [Apps Script ranges](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Apps Script row operations](https://developers.google.com/apps-script/reference/spreadsheet/sheet)

## Alternatives, data ownership, and approval

One array formula gives consistent rules for every row and lets Google Sheets update dependent cells when a setting changes. Per-row formulas would also recalculate but require each writer to supply them. Stored Hours with a controlled refresh would require a separate operation to rewrite historical rows and could show stale values until that operation finished. Live recalculation meets the owner's requirement without that step. [Google Sheets formula recalculation](https://support.google.com/docs/answer/11468464)

The current rate and calculated hours stay in the owner's workbook. Use the existing spreadsheet access, keep financial values out of logs, and ship the formula and its references without any earnings or transaction data.

No further owner input is needed to review this proposal. Approval covers the proposed sign and refund behavior, the handling of unusable rates, and how ledger operations preserve the array formula. The calculation assumes the existing ledger convention of dollar amounts and the corresponding rate in dollars per hour.

## Validation before acceptance

- Use a workbook fixture to cover an expense debit, an expense refund, a zero Amount, an income category, a transfer category, and both legs of a linked transfer whose categories are set to Expense. Cover hidden, uncategorized, and deleted categories, and a literal category name that contains a wildcard character.
- Verify blank Hours on fresh setup and with a blank, zero, negative, or invalid rate. Set a valid rate, change it, then clear it. Verify that existing and newly added expenses recalculate, and that income and transfers stay blank. Verify exact Settings lookup when its row is moved and the error for a missing or ambiguous name.
- Verify that the formula is installed only in the mapped row 2 cell and calculates once `COLUMN_REF` is available. Check a moved column, a blank ledger, an interior gap, and growth past the initial row allocation.
- Verify manual, CSV, and Plaid inserts into an empty ledger and above existing rows, and matching deletion of the first transaction row. Check that row ordering and unrelated cells are preserved, that write batches skip Hours, and that the anchor is restored after both success and an ordinary row-write failure. Confirm spill and recalculation behavior in Google Sheets as part of implementation validation.
