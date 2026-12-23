# Alphabetize spreadsheet-referenced dropdown menus

**Status:** Proposal for human review and approval before implementation.

**Related issue:** [Common Cents #114](https://github.com/sferguson12/common-cents/issues/114).

## Summary and scope

Add a hidden, calculated list of alphabetized labels to Categories and Account Types. Use these lists for the Category dropdown on Transactions and Type dropdown on Accounts. Google Sheets updates the dropdown choices automatically when the source labels change, preserving the source table's row order and label values. Install one open-ended Type validation rule for Accounts and remove duplicate validation writes during account creation. Sort the Add Account dialog's choices programmatically. [Google Sheets dropdowns from a range](https://support.google.com/docs/answer/186103)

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

Change the source arguments of the two existing `openRange` validation definitions. The source range, which supplies the choices, extends from row 2 through the end of the mapped sorted column and includes new source labels automatically.

| Validation ID                | Destination           | Target row coverage | New source arguments               | Invalid input behavior        |
| ---------------------------- | --------------------- | ------------------- | ---------------------------------- | ----------------------------- |
| `transactions-category-list` | Transactions.Category | `allocatedDataRows` | `["categories", "sortedCategory"]` | Allow with existing help text |
| `accounts-type-range`        | Accounts.Type         | `openDataRows`      | `["account-types", "sortedType"]`  | Reject                        |

The current `WorkbookTarget.rows` supports `allocatedDataRows` for a column body, bounded by the current grid size. Add `openDataRows` to that type and its JSON schema. Extend `resolveTargetRange_` to resolve the mapped column through Tab Layout and construct an open-ended A1 range beginning at row 2, such as `F2:F` for the initial Accounts Type location. Bootstrap applies the validation in one operation to cover current and future Type cells, excluding the header. Other target row coverage retains its existing behavior. [Apps Script range operations](https://developers.google.com/apps-script/reference/spreadsheet/range#isendrowbounded) · [Validation installation](https://developers.google.com/apps-script/reference/spreadsheet/range#setdatavalidationrule)

## Account creation

Remove the data validation construction and write in `prepareAccountTypeCell_`, shared by manual/CSV account creation, Plaid account creation and income source creation. The Accounts Type rule comes from bootstrap. Preserve preparation of the Type cell's text format and the Class lookup formula when its cell is empty, existing account type eligibility checks and row allocation behavior. [Account creation](../../src/apps-script/server/AccountCreation.ts)

In the Add Account dialog, sort the labels returned by the existing `getAccountTypes` call before creating the dropdown options. Use locale-aware alphabetical comparison with case ignored, following the existing dialog sorting convention. Preserve the labels as both display text and option values, the current eligible type list and selection behavior. The dialog reads the regular account type catalog through its existing server call. [Account Creation dialog](../../src/apps-script/client/dialogs/AccountCreation/AccountCreation.ts)

Use the existing clean initialization process to install these definitions and advance the workbook manifest revision. The formulas depend on the standard manual `COLUMN_REF` setup. Bootstrap can finish installing them before that setup, with the sorted choices available when the function evaluates. The strict Accounts Type validation also depends on this calculation. The data and spreadsheet calculation stay in the owner's spreadsheet under existing permissions. [Bootstrap design](0007-spreadsheet-bootstrap.md)

## Validation

- Test bootstrap validation installation using a fixture with mapped columns at different physical positions. Verify the open-ended Type target receives one rule referencing the mapped sorted source with invalid values rejected, and the existing allocated-row target behavior remains effective.
- Exercise the account creation paths using the existing test harness. Confirm they make no Type validation writes and preserve text formatting, Class formula setup and catalog eligibility behavior.
- Test the Add Account dialog by supplying unsorted labels, including text labels such as `457` and `529`, and checking the alphabetical option order and original values.
- Follow the project's test-first convention for the behavior changes. Run configuration validation, the full test suite and the project's standard checks during implementation.
