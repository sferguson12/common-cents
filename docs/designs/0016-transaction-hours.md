# Calculate transaction Hours

**Status** — Abandoned. The feature will not be implemented; removal of its active references is tracked in [issue #42](https://github.com/sferguson12/common-cents/issues/42).

[Issue #16 — Support transaction Hours calculation and refresh behavior](https://github.com/sferguson12/common-cents/issues/16)

## Workflow and scope

The owner enters their current earnings per hour in **Settings → Hourly Rate**. In Transactions, eligible expenses then show the equivalent working hours. Editing the rate recalculates those hours throughout the ledger, including historical transactions. New transactions and later changes to Amount, Category, or the category's Type participate in the same calculation. The feature covers Hours and the changes needed to keep the formula working during existing ledger operations.

The owner established three requirements.

- Calculate Hours only for expense categories. Income and transfers always have blank Hours.
- Use one array formula in the Hours header cell. It returns the heading on row 1 and the calculated values below it, so moving, inserting, or deleting the first transaction cannot move the formula with that row.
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

Define Hours as a formula-owned field in the Transactions definition. During bootstrap, create the normal header and mapping before replacing that header cell with the array formula. The formula's first result is the configured header text, initially `Hours`. Tab Layout's `EXACT` lookup compares evaluated header values, so it can match that result as it would a typed label. To rename Hours, change the header text returned by the formula and update the mapped header label. Reserve the cells below it for formula results and use warning-only protection for the formula and its output. Reject conflicting setup content in the reserved area without clearing it. Use the existing bootstrap rules for newly initialized tabs or newly added columns. [Spreadsheet bootstrap](0007-spreadsheet-bootstrap.md) · [Transactions configuration](../../src/apps-script/server/config/tabs/transactions-definition.json) · [Google Sheets ARRAYFORMULA](https://support.google.com/docs/answer/3093275) · [Google Sheets VSTACK](https://support.google.com/docs/answer/13191461)

The first result is the literal heading. The calculation below it reads its inputs through `COLUMN_REF`, the workbook named function that resolves logical fields to their current data ranges. Use `transactions` fields `transactionId`, `amount`, `category`, and `transferId`, `categories` fields `category` and `type`, and `settings` fields `setting` and `value`. Resolve the rate once per calculation, and keep the Hours column out of the calculation's inputs. Match category names exactly after case normalization. Keep the results aligned by row and end them at the last row with an internal Transaction ID. An empty ledger returns only the header, and an unused row within the ledger displays blank. Bounding the output keeps unused grid rows out of transaction scans while allowing the formula to grow with the ledger. Keep the heading available during initial setup, including before the owner defines `COLUMN_REF`. [Tab Layout](0005-tab-layout-tab.md) · [Google Sheets XLOOKUP](https://support.google.com/docs/answer/12405947) · [Google Sheets ARRAY_CONSTRAIN](https://support.google.com/docs/answer/3267036)

Manual entry, CSV import, and Plaid import must omit Hours from transaction writes. Their batched write ranges must skip the mapped Hours column, including blank writes. Matching writes its existing fields and deletes approved counterpart rows. These workflows insert and delete data rows below the header and let Sheets recalculate the results from the current rows. The formula stays in the header throughout each operation. [Apps Script ranges](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Apps Script row operations](https://developers.google.com/apps-script/reference/spreadsheet/sheet)

## Alternatives, data ownership, and approval

One array formula gives consistent rules for every row and lets Google Sheets update dependent cells when a setting changes. Per-row formulas would also recalculate but require each writer to supply them. Stored Hours with a controlled refresh would require a separate operation to rewrite historical rows and could show stale values until that operation finished. Live recalculation meets the owner's requirement without that step. [Google Sheets formula recalculation](https://support.google.com/docs/answer/11468464)

The current rate and calculated hours stay in the owner's workbook. Use the existing spreadsheet access, keep financial values out of logs, and ship the formula and its references without any earnings or transaction data.

The calculation assumes the existing ledger convention of dollar amounts and the corresponding rate in dollars per hour. No owner decisions remain open.

## Validation before acceptance

- Use a workbook fixture to cover an expense debit, an expense refund, a zero Amount, an income category, a transfer category, and both legs of a linked transfer whose categories are set to Expense. Cover hidden, uncategorized, and deleted categories, and a literal category name that contains a wildcard character.
- Verify blank Hours on fresh setup and with a blank, zero, negative, or invalid rate. Set a valid rate, change it, then clear it. Verify that existing and newly added expenses recalculate, and that income and transfers stay blank. Verify exact Settings lookup when its row is moved and the error for a missing or ambiguous name.
- Verify in Sheets that the mapped row 1 cell contains the formula, evaluates to `Hours`, and resolves through Tab Layout. Check initial setup before `COLUMN_REF` is defined, moved columns, supported renames, a blank ledger, an interior gap, and growth past the initial row allocation.
- Verify manual, CSV, and Plaid inserts into an empty ledger and above existing rows, a reorder of the first transaction row below the header, and matching deletion of the first transaction row. Check that write batches skip Hours, the formula stays in the header, its results follow the current data rows, and unrelated cells are preserved.
