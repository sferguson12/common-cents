# Account types and Plaid source types

**Proposal for human review and approval before implementation.**

[GitHub issue #39 — Constrain account types and preserve Plaid account types](https://github.com/sferguson12/common-cents/issues/39)

## How it works

Open **Common Cents → Add Account…** and choose a `Type` from the workbook's **Account Types** sheet. To make another option available, enter it in the next blank cell under `Type` on that sheet. The option appears in the Accounts sheet dropdown and the next time the dialog opens.

When mapping a Plaid account, the dialog already loads a saved copy of the provider's account details. Saving the mapping copies Plaid's `type` to `Source Account Type`. For example, an Accounts row can have `Checking` as its Common Cents `Type` and `depository` as its `Source Account Type`. The owner chooses `Type` and `Class` independently.

## Requirements and scope

Issue #39 requires a constrained and extensible Common Cents type list, a Type dropdown in Add Account, and a new Accounts column after `Source Account ID` that retains the Plaid account type. The catalog sheet and the procedures below are proposed. On approval, this document replaces the free-text `Type` decision in the Accounts and Add Account designs and extends the existing Plaid mapping write. [Accounts](0002-accounts-tab.md) · [Add Account](0018-manual-account-creation.md) · [Plaid account mapping](0032-discover-and-map-plaid-accounts.md)

The type list prepares the data for future business rules. This issue's scope covers classification and mapping. Rules based on the classification, account type renames or removals managed by the application, and conversion of earlier test workbooks are outside its scope.

## Account Types sheet

Add a visible **Account Types** sheet beside **Accounts**. Use `account-types` as its logical tab ID and `type` as its logical column ID. Row 1 has the header `Type`. Each nonblank body cell in that column defines one available value. Tab Layout is the workbook's registry of sheet names and columns. Use it to locate the catalog and the Accounts fields. [Tab Layout](0005-tab-layout-tab.md)

Bootstrap, the workbook setup process, seeds the new sheet from its workbook definition in the order shown here. `Checking`, `Savings`, `Credit Card`, `IRA`, `Roth IRA`, `401(k)`, `Roth 401(k)`, `457`, `529`, `Brokerage`, `HELOC`, `Mortgage`, `Asset`.

Repeated setup preserves the sheet's contents. Set the catalog and Accounts `Type` columns to plain text, including setting the catalog format before seeding. Seed and save `457` and `529` as strings. [Workbook setup](0007-spreadsheet-bootstrap.md) · [Google Sheets formats](https://developers.google.com/workspace/sheets/api/guides/formats)

To extend the list, enter a distinct plain text label in the next blank body cell. The dropdown references the catalog column from row 2 onward, with no fixed last row. For example, use `A2:A` when the mapped column is A. Store a selected label verbatim on Accounts. Existing account rows keep their recorded text when the catalog changes, so keep labels used by accounts in the catalog. [Google Sheets range notation](https://developers.google.com/workspace/sheets/api/guides/concepts#a1_notation) · [Google Sheets dropdowns from a range](https://support.google.com/docs/answer/186103)

This follows the workbook's Categories pattern, where a sheet supplies choices for a dropdown on another sheet. A separate sheet keeps the catalog available to the owner and gives both pickers one source. A list baked into the dialog would require a code change to extend. A value on the Settings sheet would require a new list encoding in a registry that currently holds application-defined settings. Type labels are the stored values. Separate identifiers would introduce a lookup and are only warranted if a later feature needs them. [Categories](0003-categories-tab.md) · [Settings](0004-settings-tab.md)

## Selecting and saving a Common Cents type

Bootstrap applies native range-based data validation to the Accounts `Type` body cells using the catalog's body range as the source. Show the dropdown and reject entries outside the list. Empty Accounts rows can have a blank type. When Add Account appends a physical row past the grid, give its `Type` cell the same text format and dropdown. [Apps Script data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

When Add Account opens, Apps Script returns the nonblank catalog labels as a `string[]` in sheet order. The required dropdown starts with no selection and Save is unavailable until the list loads and the owner selects a type. An empty list or a load failure gives the owner a message to check **Account Types** and reopen the dialog. Display labels as text. [Apps Script dialog communication](https://developers.google.com/apps-script/guides/html/communication)

The existing creation request carries the selected `type: string`. Before inserting a row or writing any account values, the server reads the current catalog and requires an exact match. A type missing from the current list gets a message to reopen the dialog and choose an available type. A read failure uses the existing prewrite failure path. Successful creation writes that text to the mapped `type` cell and starts `Source Account Type` blank for both Manual and CSV accounts.

## Saving a Plaid mapping

The Accounts definition adds one visible text column, `sourceAccountType`. The table shows the order of the four adjacent source columns.

| Header               | Logical column ID    | Value for a Plaid mapping                                  |
| -------------------- | -------------------- | ---------------------------------------------------------- |
| Source               | `source`             | `Plaid`                                                    |
| Source Connection ID | `sourceConnectionId` | Plaid Item ID, which identifies the institution connection |
| Source Account ID    | `sourceAccountId`    | Plaid account ID within that connection                    |
| Source Account Type  | `sourceAccountType`  | The `type` string on the selected Plaid account            |

Plaid returns `type` and `subtype` as distinct fields. This column stores the original `type` value. A Plaid account with `type: "depository"` and `subtype: "checking"` therefore contributes `depository` to the write. [Plaid Accounts API](https://plaid.com/docs/api/accounts/#accountsget)

The existing mapping dialog receives the saved provider account data from the private API backed by Firestore, the owner's cloud database. Add `sourceAccountType: string` as the fourth required argument to the existing save call, following `itemId`, `plaidAccountId`, and `commonCentsAccountId`. The dialog takes the account ID and type from the same selected provider record. Reusing that record keeps the save independent of a second provider or database fetch. [Plaid account mapping](0032-discover-and-map-plaid-accounts.md)

Apps Script requires a nonempty provider type, resolves the columns through Tab Layout, and finds the destination row by its Common Cents Account ID. Keep the existing conflict checks for a Plaid account mapped to another row or a destination with a different provider association. An identical association still returns success without writing. Before a new write, require the four resolved source columns to be adjacent in the specified order. Report a setup error for other layouts to protect unrelated fields from the rectangular write. Write the four values as literal text in one call and then flush pending spreadsheet writes. A failure during the write or flush uses the existing uncertain result, and the dialog asks the owner to reopen it to see the saved mapping. A successful write and flush complete the save. [Apps Script range writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>) · [Apps Script flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

## Data ownership and review

The owner stores custom labels and the copied provider type in their workbook. The workflow uses the existing workbook permissions and the saved provider details already sent to the mapping dialog. Plaid tokens stay in the existing secret store. Use the project's literal text convention when writing type cells so that a label beginning with `=` is stored as text. [Apps Script range values](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValue(Object)>)

Approve the editable catalog and label-as-value model, the native Accounts dropdown, and the use of Plaid's top-level `type` before implementation. The proposal assumes a newly initialized workbook and captures the provider value at mapping time.

During implementation, verify these cases in addition to focused account creation and mapping tests:

- Fresh setup seeds all thirteen values as text. Rerunning setup preserves a custom entry such as `HSA`.
- Both dropdowns offer the same choices after adding a type, including one added after extending the catalog grid. Both preserve `457` and `529` as text. The Accounts dropdown also works on a row added by Add Account when the grid fills.
- The Accounts dropdown rejects an unlisted type on direct entry. Add Account rejects a blank or unlisted selection before adding a row. An empty or unavailable catalog gives the owner a clear message.
- Mapping a Plaid account with `type: "depository"` and `subtype: "checking"` writes `depository` alongside the three existing source values. `Type`, `Class`, and neighboring values retain their prior content. A conflicting mapping or noncontiguous source columns block the write, and an identical mapping does no write.
