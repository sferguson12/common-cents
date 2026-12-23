# Alphabetize spreadsheet-referenced dropdown menus

**Status:** Proposal for human review and approval before implementation.

**Related issue:** [Common Cents #114](https://github.com/sferguson12/common-cents/issues/114).

## Summary and scope

Add a hidden, calculated list of alphabetized labels to Categories and Account Types. Use these lists for the configured Category dropdown on Transactions and Type dropdown on Accounts. Google Sheets updates the dropdown choices automatically when the source labels change, preserving the source table's row order and label values. This story changes only the tab definitions and workbook manifest, using the existing bootstrap capabilities. Server behavior, dialog menus and other dropdowns are outside its scope. [Google Sheets dropdowns from a range](https://support.google.com/docs/answer/186103)

## Source columns and formulas

Append these columns to the two managed tab definitions.

| Source tab (`tabId`)            | Initial column | Header | Logical column ID | Ownership |
| ------------------------------- | -------------- | ------ | ----------------- | --------- |
| Categories (`categories`)       | F              | Sorted | `sortedCategory`  | formula   |
| Account Types (`account-types`) | D              | Sorted | `sortedType`      | formula   |

Add each sorted field to its tab's `hiddenColumns`. Give it the source label column's width, alignment and format, including text formatting for account types such as `457` and `529`. Bootstrap generates two separate Tab Layout mappings, one for each `Sorted` column.

The owner removed issue #114's original spacer requirement during implementation to avoid extending the bootstrap column layout mechanism. Each `Sorted` column now directly follows the source table.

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

These changes apply to the configured validation rules installed by bootstrap. Account creation has a separate rule that references the original Type column, so rows where that operation installs its rule retain the catalog's source order. Changes to that operation are outside this story.

Use the existing clean initialization process to install these definitions and advance the workbook manifest revision. The formulas depend on the standard manual `COLUMN_REF` setup. Bootstrap can finish installing them before that setup, with the sorted choices available when the function evaluates. The calculation and all data stay in the owner's spreadsheet under existing permissions. [Bootstrap design](0007-spreadsheet-bootstrap.md)

## Validation

- In a newly initialized synthetic workbook, verify the source data and order, the hidden sorted columns, two new Tab Layout mappings and installed formula and validation ranges.
- In Sheets, verify the configured dropdowns alphabetize distinct nonempty labels, recalculate after adding, changing or removing labels including beyond the initial source allocation, and handle empty catalogs. Check hidden categories, unmanaged types, text labels `457` and `529`, optional Category, strict Type validation and the named-function setup dependency.
- Run configuration validation and the full test suite during implementation.
