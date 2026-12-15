# Account types and Plaid source types

**Proposal for human review and approval before implementation.**

[GitHub issue #39 — Constrain account types and preserve Plaid account types](https://github.com/sferguson12/common-cents/issues/39)

## How it works

Open **Common Cents → Add Account…** and choose a `Type` from the workbook's **Account Types** sheet. The saved row shows the class assigned to that type. To add an option, enter its label and choose `Asset` or `Liability` on the same row in **Account Types**. The type appears in the Accounts sheet dropdown and the next time the dialog opens.

When mapping a Plaid account, the dialog already loads a saved copy of the provider's account details. Saving the mapping copies Plaid's `type` to the hidden `Source Account Type` column. An Accounts row can display `Checking` as its Common Cents `Type` and `Asset` as its calculated `Class` while storing `depository` in the hidden column.

## Requirements and scope

Issue #39 requires a constrained and extensible Common Cents type list, a Type dropdown in Add Account, and a new Accounts column after `Source Account ID` that retains the Plaid account type. The owner has confirmed that all accounts of a type share one class, approved the initial classes below including Certificate of Deposit as an asset, and asked to remove Class from Add Account. The owner also specified that the new provider column is hidden. This revision proposes the formula and write behavior. On approval it supersedes the free-text `Type` and per-account `Class` decisions in the Accounts and Add Account designs and retains the extended Plaid mapping write. [Accounts](0002-accounts-tab.md) · [Add Account](0018-manual-account-creation.md) · [Plaid account mapping](0032-discover-and-map-plaid-accounts.md)

The type list prepares the data for future business rules. This issue's scope covers classification and mapping. Rules based on the classification, account type renames or removals managed by the application, and conversion of earlier test workbooks are outside its scope.

## Account Types sheet

Add a visible **Account Types** sheet beside **Accounts**. Use `account-types` as its logical tab ID and `type` and `class` as its logical column IDs, with headers `Type` and `Class`. Set a type's class on the same row using a dropdown that accepts `Asset` or `Liability`. Tab Layout is the workbook's registry of sheet names and columns. Use it to locate the catalog and the Accounts fields. [Tab Layout](0005-tab-layout-tab.md)

Bootstrap, the workbook setup process, seeds the new sheet from its workbook definition in this order.

| Type                   | Class     |
| ---------------------- | --------- |
| Checking               | Asset     |
| Savings                | Asset     |
| Certificate of Deposit | Asset     |
| Credit Card            | Liability |
| IRA                    | Asset     |
| Roth IRA               | Asset     |
| 401(k)                 | Asset     |
| Roth 401(k)            | Asset     |
| 457                    | Asset     |
| 529                    | Asset     |
| Brokerage              | Asset     |
| HELOC                  | Liability |
| Mortgage               | Liability |
| Asset                  | Asset     |

Repeated setup preserves the sheet's contents. Set the catalog and Accounts `Type` columns to plain text, including setting the catalog format before seeding. Seed and save `457` and `529` as strings. [Workbook setup](0007-spreadsheet-bootstrap.md) · [Google Sheets formats](https://developers.google.com/workspace/sheets/api/guides/formats)

To extend the list, enter a distinct plain text label in the next blank catalog row and select its class. If more rows are needed, extend the grid and carry the `Type` format and `Class` dropdown into the new rows. The Accounts dropdown references the catalog column from row 2 onward, with no fixed last row. For example, use `A2:A` when the mapped column is A. Store a selected label verbatim on Accounts. Keep labels used by accounts in the catalog because changing a label there leaves existing account rows with their recorded text. [Google Sheets range notation](https://developers.google.com/workspace/sheets/api/guides/concepts#a1_notation) · [Google Sheets dropdowns from a range](https://support.google.com/docs/answer/186103)

This follows the workbook's Categories pattern, where a sheet supplies choices for a dropdown on another sheet. A separate sheet keeps the catalog available to the owner and gives both pickers one source. A list baked into the dialog would require a code change to extend. A value on the Settings sheet would require a new list encoding in a registry that currently holds application-defined settings. Type labels are the stored values. Separate identifiers would introduce a lookup and are only warranted if a later feature needs them. [Categories](0003-categories-tab.md) · [Settings](0004-settings-tab.md)

## Calculating Class on Accounts

Keep `Accounts.Class` visible as a formula column. Remove its input dropdown. The formula returns blank when the current row's `Type` is blank. For a nonblank Type it returns the result of looking up that type's `Class` in **Account Types**. Changing an account's Type recalculates that row. Setting or changing a catalog class recalculates every account using that type. [Google Sheets XLOOKUP](https://support.google.com/docs/answer/12405947)

Use one lookup formula per Accounts row, following the CSV Imports pattern. Use the current row position to get the Type and `COLUMN_REF` to resolve the Accounts and catalog columns. Bootstrap installs the formula across the allocated Accounts rows. The class formulas use the same named function setup as CSV Imports and may show `#NAME?` until `COLUMN_REF` is installed. Bootstrap and Add Account can complete before that setup. [CSV Imports definition](../../src/apps-script/server/config/tabs/csv-imports-definition.json) · [Workbook setup](0007-spreadsheet-bootstrap.md)

A single `ARRAYFORMULA` would expand its results across the Class column. Individual formulas keep each row's calculation within that row when the owner sorts the full Accounts table, and follow a formula installation pattern the workbook already uses. The tradeoff is providing the formula for new rows. When Add Account uses a row outside the formula coverage, it installs the lookup in an empty Class cell as part of row setup. The owner can copy the formula and Type validation into additional rows they intend to fill by hand. [Google Sheets ARRAYFORMULA](https://support.google.com/docs/answer/3093275) · [Google Sheets sorting](https://support.google.com/docs/answer/3540681)

## Selecting a type and creating an account

Bootstrap applies native range-based data validation to the Accounts `Type` body cells using the catalog's body range as the source. Show the dropdown and reject entries outside the list. Empty Accounts rows can have a blank type. When Add Account appends a physical row past the grid, give its `Type` cell the same text format and dropdown. [Apps Script data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

When Add Account opens, Apps Script returns the nonblank catalog labels as a `string[]` in sheet order. The required dropdown starts with no selection and Save is unavailable until the list loads and the owner selects a type. An empty list or a load failure gives the owner a message to check **Account Types** and reopen the dialog. Display labels as text. Remove the `Class` control and `accountClass` from the creation request and validation. [Apps Script dialog communication](https://developers.google.com/apps-script/guides/html/communication)

The existing creation request carries the selected `type: string`. Before inserting a row or writing any account values, the server requires an exact match in the catalog's `Type` column. A missing type gets a message to reopen the dialog and choose an available type. A read failure uses the existing prewrite failure path.

Append after the last row with content outside `Class`. Use the sheet's used rows to bound that search because `getLastRow()` also includes cells containing formulas. Count values and formulas in other columns even when the row has no account name or ID, so a partial account or an unrelated owner entry still takes up its row. Insert a new physical row if the target is beyond the current grid. Keep the existing order. [Apps Script Sheet reference](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#getLastRow()>)

Account creation writes only the mapped `name`, `accountNumber`, `accountId`, `institution`, `source`, `type`, `visibility`, and `dateAdded` fields. Existing Class formulas stay in place, and other fields such as `Source Account Type` start blank for Manual and CSV accounts. Prepare any needed Class formula before the account value writes. A setup failure follows the existing prewrite path. Once account value writes begin, an unsuccessful write or flush returns an uncertain result and asks the owner to check Accounts.

## Saving a Plaid mapping

The Accounts definition adds `sourceAccountType` as a hidden text column. It has a Tab Layout mapping and remains part of the four adjacent source columns written when saving a Plaid mapping. The table shows their order.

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

Review the per-row lookup and row setup before implementing this revision. The proposal assumes a newly initialized workbook and captures the provider value at mapping time. The current issue #39 implementation still accepts and writes `accountClass` and appends using the sheet-wide last row. The changes above replace that behavior and extend setup with the catalog classes and Accounts formulas.

During implementation, verify these cases in addition to focused account creation and mapping tests:

- Fresh setup seeds all fourteen labels as text with their approved classes, including Certificate of Deposit as `Asset`. Rerunning setup preserves a custom entry such as `HSA` and its class.
- The Accounts `Type` dropdown and Add Account type selector show the same catalog labels, including a type added after extending the catalog grid. Both preserve `457` and `529` as text. The Accounts `Type` dropdown also works on a row added by Add Account when the grid fills. The Account Types `Class` dropdown offers `Asset` and `Liability`.
- The Accounts dropdown rejects an unlisted type on direct entry. Add Account rejects a blank or unlisted selection before adding a row. An empty or unavailable catalog gives the owner a clear message.
- Two accounts of the same type show the same class. Changing their catalog class updates both rows. Changing one account's Type to a type with a different class updates that row. Rows with a blank Type show a blank Class.
- Adding the first account uses row 2 even when Class formulas extend to the end of the grid. Adding another account preserves a partially entered row or unrelated owner content. A full grid can grow by a row, with the same Type validation and Class formula on that row. Sorting the complete Accounts table keeps each Class tied to its row's Type.
- Workbook setup hides `Source Account Type`, with its mapping in Tab Layout and its position immediately after `Source Account ID`. Mapping a Plaid account with `type: "depository"` and `subtype: "checking"` writes `depository` to the hidden column alongside the three existing source values. `Type`, `Class`, and neighboring values retain their prior content. A conflicting mapping or noncontiguous source columns block the write, and an identical mapping does no write.
