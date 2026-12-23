# Alphabetize spreadsheet-referenced dropdown menus

**Status:** Proposal for human review and approval before implementation.

**Related issue:** [Common Cents #114](https://github.com/sferguson12/common-cents/issues/114).

## Summary and scope

Add a hidden, calculated list of alphabetized labels to Categories and Account Types. Use these lists for the Category dropdown on Transactions and the Type dropdown on Accounts. Google Sheets updates the dropdown choices automatically when the source labels change, preserving the source table's row order and label values. Dialog menus and other dropdowns are outside this story. [Google Sheets dropdowns from a range](https://support.google.com/docs/answer/186103)

## Source columns and formulas

Append these columns to the two managed tab definitions.

| Source tab (`tabId`)            | Initial gap | Initial Sorted | Logical column ID | Ownership |
| ------------------------------- | ----------- | -------------- | ----------------- | --------- |
| Categories (`categories`)       | F           | G              | `sortedCategory`  | formula   |
| Account Types (`account-types`) | D           | E              | `sortedType`      | formula   |

Hide both new columns on each tab. The gap is a narrow, entirely blank spacer without a header, logical ID or Tab Layout mapping. Give `Sorted` the source label column's width, alignment and format, including text formatting for account types such as `457` and `529`. Bootstrap generates two separate Tab Layout mappings, one for each `Sorted` column.

The existing managed column schema requires an ID and header. Extend it with an optional `gapBefore: true` property on a managed column to create one hidden spacer before that column during clean initialization. Apply it to both `Sorted` definitions. Account for the spacer in initial grid sizing, header and seed placement, and presentation. Tab Layout continues to map the managed column definitions normally, and `hiddenColumns` includes the sorted fields. The spacer is layout only.

Install one array formula in row 2 of each sorted column, using the existing `arrayFormula` coverage. For Categories, the formula is:

```text
=LET(labels,COLUMN_REF("categories","category"),IF(COUNTIF(labels,"<>")=0,"",SORT(UNIQUE(FILTER(labels,labels<>"")),1,TRUE)))
```

For Account Types, use `COLUMN_REF("account-types","type")`. Return distinct nonempty labels in Sheets' ascending sort order, preserving spelling and value types. An empty catalog yields a blank result. Include categories with Visibility `Hide` and types with Managed false, including `Paycheck`, as the current sheet menus do. Reserve the sorted column body for the expanding formula. Both catalogs' seed data stays in its source columns. [SORT](https://support.google.com/docs/answer/3093150) · [FILTER](https://support.google.com/docs/answer/3093197) · [UNIQUE](https://support.google.com/docs/answer/10522653) · [Array formulas](https://support.google.com/docs/answer/3093275)

## Dropdown constraints

Change only the source arguments of the two existing `openRange` validation definitions. The validation reads the mapped sorted column from row 2 to the end of the sheet, matching the formula's open-ended source range. Additional grid rows and labels participate automatically.

| Validation ID                | Destination           | New source arguments               | Invalid input behavior        |
| ---------------------------- | --------------------- | ---------------------------------- | ----------------------------- |
| `transactions-category-list` | Transactions.Category | `["categories", "sortedCategory"]` | Allow with existing help text |
| `accounts-type-range`        | Accounts.Type         | `["account-types", "sortedType"]`  | Reject                        |

Use the same mapped `sortedType` range in `prepareAccountTypeCell_` for manual/CSV, Plaid and income source account creation, including rows beyond the initial allocation. Existing eligibility checks and Class lookups continue to use the canonical catalog fields. The shared Transactions row insertion behavior carries the newly configured Category validation forward. [Account creation](../../src/apps-script/server/AccountCreation.ts) · [Transaction row insertion](../../src/apps-script/server/shared/TransactionRows.ts)

Use the existing clean initialization process to install these definitions and advance the workbook manifest revision. The formulas depend on the standard manual `COLUMN_REF` setup. Bootstrap can finish installing them before that setup, with the sorted choices available when the function evaluates. Until then, the strict Type validation may also affect account creation. Keep normal formula errors and existing service failure reporting. The calculation and all data stay in the owner's spreadsheet under existing permissions. [Bootstrap design](0007-spreadsheet-bootstrap.md)

## Validation

- In a newly initialized synthetic workbook, verify the source data and order, hidden columns, blank unmapped gaps, two new Tab Layout mappings for the sorted fields and installed formula and validation ranges.
- In Sheets, verify the dropdowns alphabetize distinct nonempty labels, recalculate after adding, changing or removing labels including beyond the initial allocation, and handle empty catalogs. Check hidden categories, unmanaged types, text labels `457` and `529`, optional Category, strict Type validation, Class lookup and the named-function setup dependency.
- Test the three account creation paths with a relocated sorted-column mapping, including grid expansion, and confirm new Transactions rows inherit their configured rule. Follow the project's test-first convention for behavior changes and run configuration validation and the full test suite during implementation.
