# Paycheck Setup and default categories

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#104 — Create Paycheck Setup and seed categories](https://github.com/sferguson12/common-cents/issues/104), part of the [paycheck entry and deduction tracking feature](0096-paycheck-entry-and-deduction-tracking.md).

## Summary and scope

Create **Paycheck Setup**, a visible sheet where the owner configures the fields of each income source's paystub. For example, a regular paycheck and an annual bonus from the same employer can have different earnings and deductions. Each has its own Accounts entry and a set of setup rows associated with its Account ID. The owner can change line item labels, categories, tags, visibility, required status, and notes directly in the sheet.

On clean initialization, Common Cents creates the empty configuration sheet, installs formulas and input controls, and adds the new default paycheck categories to Categories. Later, Add Income Source will create the account and populate its setup rows together. Enter Paycheck will use those rows to present the appropriate entry form and record the owner's paystub.

Issue #104 establishes the sheet and category definitions. Issue [#103 — Paycheck accounts and Payor eligibility](0103-paycheck-accounts-and-payor-eligibility.md) covers the account type and the eligibility of these accounts in other workflows. The Add Income Source and Enter Paycheck stories cover populating individual setup rows, their use in the dialogs, and recording transactions.

## Established requirements

The epic design, issue #104, and the owner's subsequent request for a Note column specify the following contracts.

- Paycheck Setup contains eleven mapped columns, consisting of the ten specified in the epic and the owner's additional freeform Note column after Tags. Each row describes one line item for one income source.
- Account ID is application-owned. Source and Name are formula-owned display fields derived by Account ID from Accounts, so renaming an employer or income source updates the display without changing its association.
- The three managed columns have warning-only protection, following the workbook convention. The owner can edit the remaining columns using the sheet's normal controls.
- Categories includes the fourteen new paycheck categories, with Net Pay classified as Group `Income`, Type `Transfer`. Existing categories retain their definitions, including Paycheck and Taxes.
- Configuration validation and the full test suite must pass after implementation.

The proposal below specifies how to express these requirements in the existing workbook definitions.

## Proposed sheet definition

Add `paycheck-setup-definition.json` to `src/apps-script/server/config/tabs/`, using the existing tab definition schema. Include its logical ID `paycheck-setup` in the workbook manifest (`src/apps-script/server/config/workbook-definition.json`), both in `tabDefinitions` and in `tabOrder` immediately after CSV Imports. Increment the workbook definition revision under the existing convention.

Set the sheet name to `Paycheck Setup` and its tab color group to `configuration`. Start with one header row and 50 allocated data rows, enough for two complete sets of the epic's eighteen default line items, with room for additional fields. This is an initial allocation. The Add Income Source story will handle extending the sheet when more rows are needed. Apply the shared workbook presentation, including the standard header style, frozen first row, banding, font and tab color. Keep all eleven columns visible.

The shared bootstrap process generates Tab Layout mappings from the declared columns. Tab Layout associates stable logical field IDs with sheet names and current column positions. Subsequent applications of the configuration, such as Add Income Source and Enter Paycheck, resolve the logical IDs through that registry. Column order is the initial presentation.

### Columns

The schema ownership values below use the existing `input`, `application`, and `formula` vocabulary. All text fields are left aligned, with the Required checkbox centered. Use the widths shown as initial presentation settings.

| Header     | Logical ID   | Ownership     | Width (px) | Cell content and control                                                                                            |
| ---------- | ------------ | ------------- | ---------- | ------------------------------------------------------------------------------------------------------------------- |
| Source     | `source`     | `formula`     | 200        | Employer name from Accounts Institution.                                                                            |
| Name       | `name`       | `formula`     | 200        | Account name from Accounts Name.                                                                                    |
| Account ID | `accountId`  | `application` | 150        | Text ID from Accounts Account ID. Set plain text format (`@`).                                                      |
| Line Item  | `lineItem`   | `input`       | 200        | Text label displayed in Enter Paycheck and used in the transaction description.                                     |
| Category   | `category`   | `input`       | 150        | Category dropdown containing the category names from Categories. Blank for informational fields.                    |
| Type       | `type`       | `input`       | 100        | Dropdown with `Income` and `Deduction`. Controls the direction of monetary amounts. Blank for informational fields. |
| Value      | `value`      | `input`       | 100        | Dropdown with `Number`, `Date`, and `Currency`. Determines the kind of entry control for this line item.            |
| Required   | `required`   | `input`       | 100        | Native checkbox, representing a boolean.                                                                            |
| Visibility | `visibility` | `input`       | 100        | Dropdown with `Show` and `Hide`. Controls appearance in the entry form.                                             |
| Tags       | `tags`       | `input`       | 150        | Optional comma-delimited text, following the Transactions convention.                                               |
| Note       | `note`       | `input`       | 300        | Optional freeform text for the owner's notes about the line item's setup.                                           |

Every data row belongs to the Account ID stored in that row. Multiple setup rows intentionally share one Account ID. Source refers to the employer's name from `accounts.institution`, while Accounts has its own Source field for transaction provenance. The Value column describes the kind of future entry, so it uses a text dropdown for all three options. For example, a line item with Value `Date` will eventually be entered as a date in the dialog. Note is for configuration context within Paycheck Setup, such as an explanation of how a deduction appears on the employer's paystub.

### Input controls and protection

Use the existing `validations` array in the tab definition and target `allocatedDataRows` for each rule. Category uses the same `openRange` rule as Transactions, referencing `categories.category` through Tab Layout, with the existing warning behavior (`allowInvalid: true`). This includes every name in the category catalog and accommodates new names added to Categories. The Type, Value, and Visibility lists reject values outside the listed choices (`allowInvalid: false`). Required uses the existing `checkbox` rule with `allowInvalid: false`. Note uses ordinary text editing, with no dropdown or validation rule. [Apps Script data validation reference](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

Apply these controls across the initial allocation. The actual default values, including a checked Required checkbox and a blank Note on every default income source line item, belong to the later Add Income Source operation. Leave the allocated rows empty of input and application values on initialization. This makes space available for account-specific setup blocks and allows the later writer to identify used rows without treating formula-only rows or unfilled checkbox controls as populated rows. A row containing a Note is owner content and must be preserved when the later writer allocates space for new setup rows.

Declare `source`, `name`, and `accountId` using their managed ownership types in the column definitions. Also declare an explicit warning in the tab's `warnings` array for each of these columns, targeting its `allocatedDataRows`. The bootstrap warning installer derives header protection automatically and installs explicitly declared data range warnings. Ownership metadata alone does not install the data range protection. The existing installer applies `setWarningOnly(true)` to these ranges, which displays a warning when a person edits their cells and lets the owner proceed, for example when copying a complete configuration row to add a line item for that source. [Apps Script warning-only protection reference](<https://developers.google.com/apps-script/reference/spreadsheet/protection#setWarningOnly(Boolean)>)

## Deriving the income source labels

Declare two per-row formulas in the tab definition's `formulas` array, one targeting `source` and one targeting `name`, with `rows` and `coverage` both `allocatedDataRows` and `notation` set to `R1C1`, following the existing Accounts Class formula pattern. The formulas use `COLUMN_REF`, the workbook's named function that returns a mapped column's data range starting at row 2. Read the Account ID in the row containing the formula using `INDEX(COLUMN_REF("paycheck-setup","accountId"),ROW()-1)`. If that ID is blank, return an empty string. Otherwise, use `XLOOKUP` to find the ID in `COLUMN_REF("accounts","accountId")` and return the corresponding value from `COLUMN_REF("accounts","institution")` for Source or `COLUMN_REF("accounts","name")` for Name. `XLOOKUP` uses an exact match by default. An ID without a matching Accounts row produces the native lookup error. [Google Sheets XLOOKUP](https://support.google.com/docs/answer/12405947) and [Tab Layout design](0005-tab-layout-tab.md).

The labels therefore follow account renames automatically. For example, these are illustrative setup rows after two income sources have been created.

| Source           | Name     | Account ID | Line Item |
| ---------------- | -------- | ---------- | --------- |
| Example Employer | Paycheck | `id-1`     | Gross Pay |
| Example Employer | Paycheck | `id-1`     | Medical   |
| Example Employer | Bonus    | `id-2`     | Gross Pay |

Renaming the first account to `Regular Pay` in Accounts changes the Name of the first two rows. Their Account ID remains `id-1`. Renaming its Institution updates their Source in the same way. The Bonus account continues to have its own `id-2` configuration. This association also means the owner can copy a complete setup row for a new deduction and edit the input columns while retaining the ID and formulas.

The epic uses Account ID for later seeding and entry operations. Using derived display labels rather than duplicating the account names as editable values means those operations can rely on the ID and the current Accounts information. The separate account-level duplicate employer/name rule belongs to Add Income Source.

## Default categories

Extend `categories-definition.json` with the following fourteen additional `seedRows`. Each seed uses the category name as its key, the listed Category, Group and Type, Visibility `Show`, and an empty Note. Append these new seeds to the existing starter set in the listed group order, preserving the original rows and their values.

| Category        | Group     | Type     |
| --------------- | --------- | -------- |
| Gross Pay       | Income    | Income   |
| Net Pay         | Income    | Transfer |
| Social Security | Taxes     | Expense  |
| Medicare        | Taxes     | Expense  |
| Federal Tax     | Taxes     | Expense  |
| State Tax       | Taxes     | Expense  |
| City Tax        | Taxes     | Expense  |
| Medical         | Benefits  | Expense  |
| Dental          | Benefits  | Expense  |
| Vision          | Benefits  | Expense  |
| FSA             | Benefits  | Expense  |
| ESPP            | Benefits  | Expense  |
| 401(k)          | Financial | Transfer |
| HSA             | Financial | Transfer |

The existing Categories model treats Group and Type as independent attributes. Its Type validation already includes Income, Expense, and Transfer. Groups are owner-defined text, so the new Taxes and Benefits groups work with the existing schema. Net Pay's Type is Transfer because the epic defines it as the payment out of a Paycheck account. Its Group remains Income. The existing `Paycheck` category remains Group Income, Type Income, so the owner can continue categorizing net deposits directly. The existing `Taxes` category remains Group Financial, Type Expense, for general tax expenses. The additional categories provide distinct choices for paycheck details. See the [Categories design](0003-categories-tab.md) and the epic for the category and transaction semantics.

## Initialization, failure behavior, and ownership

The existing workbook bootstrap assembles the manifest and per-tab definitions, creates all sheets and headers, installs the Tab Layout mappings, seeds Categories, installs formulas and validations, and applies presentation and warnings. Paycheck Setup and the new category seeds use those same stages. The existing configuration schema and generic bootstrap operations already support every required declaration. The proposed implementation consists of the new tab definition, the manifest changes, and the additional category seeds.

The existing bootstrap failure result identifies the sheet and phase where a service call fails. Completed writes may remain when a later service call fails. Preserve the established success boundary and failure handling. As with the other workbook lookups, bootstrap can install the formulas before the owner creates `COLUMN_REF`. They calculate once that named function is available. See the [spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md).

All configuration and employer information reside in the owner's Google Sheets workbook and use its existing bound Apps Script. The managed cell warnings express ownership and distinguish generated content from owner-input fields. This feature requires only the existing spreadsheet access. The owner keeps control of the data and the contents of the category catalog.

## Decisions for review

- Use the existing declarative bootstrap mechanism for the three managed fields, input controls and category seeds. A dedicated sheet initializer would duplicate the generic mapping, validation, formula and formatting behavior already available.
- Use the epic's Account ID association and per-row lookups. Storing employer and account names directly on setup rows would leave copies that need maintenance when either name changes. The formulas use the registry's existing logical mapping and maintain the labels from Accounts.
- Start with 50 allocated data rows, as directed by the owner, and the ordinary configuration-sheet presentation. This initial size is comparable to Accounts and CSV Imports and provides space for regular pay and a bonus with additional fields. The widths and initial placement above are presentation choices for review.

The issue and epic resolve the material requirements. Review of this proposal is the remaining approval step before implementation.

## Validation considerations

After implementation, run `npm run config:validate` and `npm test`, as required by issue #104. Use the project's test-first convention if TypeScript behavior changes prove necessary. The existing bootstrap behavior tests cover the generic installation operations. Validate the actual effects of the new configuration in a newly initialized Google Sheets test workbook, with `COLUMN_REF` defined, so the native spreadsheet controls and formula engine are exercised.

- Confirm that Paycheck Setup appears in the configuration section with the eleven specified headers, including Note after Tags, mapped logical IDs, 50 allocated data rows, formulas, and common presentation. Blank Account IDs give blank Source and Name. The empty configuration contains space for later account-specific rows.
- Confirm that changes to Account ID, Source, or Name display the warning-only protection prompt. Verify that the remaining data fields use normal owner editing. Category offers the category names from Categories, including the new paycheck entries and another category added in the test workbook. Type, Value, and Visibility offer their specified options and Required is a native checkbox. Line Item and Tags accept text. Confirm that Note accepts freeform text and can be left blank.
- Using synthetic Accounts entries, supply the IDs for a regular paycheck and bonus on representative setup rows. Confirm that Source and Name resolve independently for each ID, including for multiple rows with the same ID. Change Institution and Name for one account and confirm that its display labels follow those edits, its ID remains intact, and rows belonging to the other ID are unaffected. Exercise a reordered mapped column to confirm the lookups continue using Tab Layout. Copy a complete row and confirm the new row displays the same source labels with independent owner-input fields.
- Confirm that Categories includes all fourteen new entries with their specified groups and types, visible with empty notes. Verify the original starter set remains present, including the existing Paycheck and Taxes categories, and that Net Pay is available in the dropdown with its Income group and Transfer type.

The later income source creation story will verify default setup row contents, the addition of new blocks, and extension of the allocated space. The entry story will verify that the resulting configuration controls paystub entry and recording.
