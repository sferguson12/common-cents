# Paycheck entry and deduction tracking

**Status:** Proposal requiring human review and approval before implementation.

**Related issue:** [#96 — Define how paystub entry and deduction tracking should work](https://github.com/sferguson12/common-cents/issues/96), part of [epic #95](https://github.com/sferguson12/common-cents/issues/95).

The [Paycheck Design Guidance](0096-paycheck-design-guidance.md) and the owner's subsequent clarifications are the product requirements for this proposal. The design covers the entire feature so it can be divided into implementation stories after review.

## Objective and experience

The owner can record the details of an earnings statement (paystub), including gross earnings, taxes, benefits, and retirement contributions. Each employer and kind of paycheck can have its own entry form that reflects its paystub. The recorded details are available alongside other transactions for review in Common Cents.

The experience has three parts.

1. Under **Common Cents → Income → Add Income Source**, create a Paycheck account for an employer. Common Cents creates the account and its initial set of paycheck line items together.
2. Open the **Paycheck Setup** sheet to customize that account's line items, including which ones to show, which values are required, and how to categorize them. This is normally done once for an income source and revisited when its paystub changes.
3. Choose **Common Cents → Income → Enter Paycheck**, select the income source, and enter its paystub details in a banded table. A read-only Net Pay field at the top displays the take-home-pay amount in the default font color and updates as amounts are entered. Review the amount against the paystub and submit. Common Cents writes all of that paycheck's monetary line items as a contiguous group in Transactions, including Net Pay as the amount paid out of the Paycheck account. The amounts in that account sum to zero for the paycheck. The owner can then filter Transactions or use the Transaction Tracker to review the entries and deductions.

The actual deposit into a bank account and any contributions received in other financial accounts are separate transactions recorded through the normal import or manual entry workflows. Entering a paycheck records the paystub details only. An owner who tracks only the net deposit can continue using the existing Paycheck category on that deposit without establishing an income source.

## Requirements and design decisions

The issue establishes the goal of capturing and reviewing paystub details and deductions. The owner's guidance establishes the income source account, the editable setup sheet, the data-entry dialog, and the Transactions rows as the feature's shape. The owner clarified the following points during design review.

- Net Pay is a computed line item in the paycheck's account, with its own category of Type `Transfer`. Store the take-home-pay amount as a negative Amount to represent payment out of the paycheck account. This makes the paycheck group sum to zero. The actual receiving deposit is recorded separately, with no paired transaction, Transfer ID, or automatic matching created by Enter Paycheck.
- Pay Period, Period Start, and Period End are saved in the Gross Pay row's Metadata. They are contextual paystub details and carry no transaction amounts.
- Net Pay has a row in Paycheck Setup so it can supply a category and tags like the other currency line items. The entry dialog shows its computed take-home-pay magnitude in a read-only field with the default neutral font color, without negative styling or parentheses. Reject the submission with a validation error if deductions exceed gross earnings and the calculated Net Pay is negative.
- Paycheck Setup identifies the income source by Account ID. Account ID is application-owned, and Source and Name are derived from Accounts by that ID.
- Add Income Source validates the employer and account name pair on submission. If a Paycheck account already has that exact pair, the submission is blocked with a validation error before either sheet is written.

The proposed design below specifies how to fit these requirements into the existing workbook and Apps Script application. The owner can review the remaining design choices, including the details of input parsing and how the two dialogs handle failures, as part of approving the feature.

## Income sources

### Paycheck account type and class

Add `Paycheck` to the default Account Types catalog with class `Payor`. Extend its Class validation list to accept `Payor` alongside `Asset` and `Liability`. Accounts continues to derive Class from Type using its existing formula.

A Payor represents a source of earnings and withholds amounts reported on a paystub. It has no opening balance or statement balance. The Paycheck account can be used to filter monetary transactions by employer and account name, while its Class identifies it as outside the scope of balances and cash flow forecasting.

The account model uses the existing fields in Accounts. The new **Add Income Source** dialog has these controls.

| Control           | Behavior                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Account Name      | Required text, initially `Paycheck`. The owner can choose a name such as `Bonus` for a different kind of paystub from the same employer. |
| Institution       | Required text, initially empty, with `Employer Name` as the placeholder. This is the name of the paycheck's source.                      |
| Account #         | Optional text, retaining leading zeros if supplied.                                                                                      |
| Submit and Cancel | Follow existing account creation dialog conventions.                                                                                     |

The menu is a new **Income** submenu under **Common Cents**. Its first item is **Enter Paycheck**, followed by **Add Income Source**. Both dialogs use the existing initialization prerequisites and dialog framework.

The server fixes Source to `Manual` and Type to `Paycheck`. Neither appears as a control. Opening Balance Date and Opening Balance are left blank, and neither appears in the dialog. On successful creation, the account has the existing generated Account ID, derived Class `Payor`, Visibility `Show`, and Date Added using the workbook's current calendar date. Other optional account fields start empty.

### Creating the account and its setup

The dialog submits three text fields: `name`, `institution`, and `accountNumber` (empty when omitted). The server trims the required name and institution, validates them, and fixes the remaining account fields as described above. The same submission creates one Accounts row with a generated Account ID and appends a block of defaults in Paycheck Setup, writing that same Account ID to every row. Source and Name are derived from the new Accounts row. The default rows are listed in the next section. As with current account creation, resolve columns through Tab Layout and reuse account row allocation and writing behavior, with opening-balance handling adapted to this account type.

Each income source has its own Account ID. This identifies all of its setup rows and the generated transactions. For example, `Example Employer / Paycheck` and `Example Employer / Bonus` have different Account IDs and independent sets of line items. Another employer may also have an account named `Paycheck`. Because the setup reference is the ID, changing an employer or account name in Accounts recalculates its displayed Source and Name in Paycheck Setup. Subsequent paycheck submissions use the current account names, while Transactions retains the account details and descriptions recorded at each entry.

As part of validating an Add Income Source submission, the server checks the exact `(Institution, Name)` text pair against existing Paycheck accounts in Accounts before starting either write. If a Paycheck account already has that pair, return a validation failure to the dialog with the message **“A paycheck income source already exists for this employer and account name. Choose a different account name.”** Keep the entered values available for correction. This preserves distinct display names for accounts presented in the entry dialog. Paycheck Setup rows derive their names from Accounts, so duplicate-pair validation is performed against Accounts. The check applies only to the submitted pair, including when a previous creation attempt left a Paycheck account with a partial setup. A rejected submission preserves the existing account and setup and creates no new rows.

### Interaction with the existing account workflows

The new class and dedicated creation flow have the following consequences for the current application.

| Existing feature                                          | Behavior for Paycheck accounts                                                                                                                                                                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Add Account                                               | Paycheck creation is handled by Add Income Source, which creates the default setup and populates the paycheck account fields.                                                                                                                                                  |
| Plaid account creation and mapping                        | Exclude Paycheck from the type picker and existing account choices for mapping. The mapping operation must preserve the income source's fixed Manual provenance.                                                                                                               |
| CSV import                                                | The existing restriction to CSV accounts already excludes these Manual accounts.                                                                                                                                                                                               |
| Update Manual Balance and Reconcile Account               | Exclude Payor from the account choices and the corresponding balance-recording and reconciliation operations. A Payor has no balance or opening balance date to reconcile. The current selectors include Manual or visible accounts and would otherwise offer the new account. |
| Balances                                                  | Continue to show and total Asset and Liability accounts only. Restrict the backing selection to these classes as well as the existing eligibility rules.                                                                                                                       |
| Cash Flow Forecast                                        | The existing account selection already requires Class `Asset` and therefore excludes Payor.                                                                                                                                                                                    |
| Balance History and Balance History Tracker               | Paycheck entry and account creation produce no balance history rows. The balance operations that supply this history exclude Payor.                                                                                                                                            |
| Transactions, Add Manual Transaction, Transaction Tracker | Paycheck accounts remain available for transaction recording and review under the existing account visibility rules. The dedicated entry dialog is how the owner creates a complete paystub group.                                                                             |

The category and account classification changes are independent of transaction direction, matching, and transfer identity. Existing financial account creation, ordinary manual transactions, imports, transfers, balance operations, and statement reconciliation retain their established behavior for their existing account classes.

## Paycheck Setup

### Sheet schema

Create a visible, editable configuration sheet named **Paycheck Setup** with logical tab ID `paycheck-setup`. Add it to the workbook manifest in the configuration section of the workbook, with its own JSON tab definition and the existing common sheet presentation. It starts with headers, validations, and allocated space for rows. Creating an income source populates the corresponding defaults.

| Header     | Logical column ID | Ownership   | Meaning and representation                                                                                                                                                                                                                                                                              |
| ---------- | ----------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source     | `source`          | Formula     | Employer name, derived from Accounts Institution by Account ID. This differs from the Accounts Source field, which is `Manual`.                                                                                                                                                                         |
| Name       | `name`            | Formula     | Account name, derived from Accounts Name by Account ID.                                                                                                                                                                                                                                                 |
| Account ID | `accountId`       | Application | The internal ID of the income source's Accounts row, stored as text. All line items for one income source share this ID.                                                                                                                                                                                |
| Line Item  | `lineItem`        | Owner input | The field's label in the entry dialog and the line-item part of its transaction description. Text.                                                                                                                                                                                                      |
| Category   | `category`        | Owner input | Category name from Categories. Use the existing category dropdown convention. A monetary line item has a category.                                                                                                                                                                                      |
| Type       | `type`            | Owner input | List of `Income` or `Deduction`. Determines the signed transaction amount and the display of editable Currency inputs. Net Pay uses Deduction for its outflow amount, while its computed role determines its neutral display and excludes it from calculation inputs. Blank for Number and Date fields. |
| Value      | `value`           | Owner input | List of `Number`, `Date`, or `Currency`. Determines the kind of input offered and how its value is treated.                                                                                                                                                                                             |
| Required   | `required`        | Owner input | Checkbox. Checked for default line items.                                                                                                                                                                                                                                                               |
| Visibility | `visibility`      | Owner input | List of `Show` or `Hide`, following workbook convention.                                                                                                                                                                                                                                                |
| Tags       | `tags`            | Owner input | Optional comma-delimited text, using the existing Transactions representation.                                                                                                                                                                                                                          |

All ten columns are mapped via Tab Layout. Column order above is the initial presentation. Entry and seeding resolve the logical IDs to the current column positions using the established shared resolver. Follow existing workbook styling, validation, and text-format conventions. Like other managed and formula fields, Account ID, Source, and Name are marked non-editable in the schema and have warning-only protection. This follows the workbook's existing convention of marking application-owned content while preserving the owner's ability to edit the spreadsheet. [Apps Script warning-only protection](<https://developers.google.com/apps-script/reference/spreadsheet/protection#setWarningOnly(Boolean)>).

Source and Name each use a per-row `XLOOKUP` formula to find the row's Account ID in Accounts and return Institution and Name, respectively. Use `COLUMN_REF` to resolve the lookup and result columns and the current setup row's Account ID, following the existing Accounts Class formula pattern. With a blank Account ID, both display cells are blank. Clean initialization installs the formulas across allocated data rows. Account ID is the association used for operations, so the server does not depend on recalculation of either displayed name to find setup rows or construct transactions. [Google Sheets XLOOKUP](https://support.google.com/docs/answer/12405947).

When seeding a new account's defaults, append the block after the last row containing owner or application content outside the Source and Name formula columns. This follows the existing Accounts allocation rule for its Class formulas. Formula-only rows do not consume available setup space. Preserve partially populated rows and other owner content, including in unmapped columns, and extend the sheet if needed. Prepare the per-row formulas, validation, formatting, and warning-only protection for target rows beyond the allocated coverage. Leave existing formula cells in the target rows in place. Write the same Account ID to each new default row before writing its configured line-item fields, so partially populated line items retain their account association.

The owner can add a line item by copying a complete setup row for the desired Account ID and editing its owner-input fields. This carries its account association and lookup formulas with it. The owner can also remove line items, change their order, visibility, requirement, category, or tags, and customize the value kind and amount direction. To support the defined behavior, `Pay Date`, `Gross Pay`, and `Net Pay` have specific roles within an income source's setup (described below). The proposal uses their existing Line Item labels as the names that identify those roles. Their categories and tags can still be configured where applicable.

### Default categories

Add these default category entries to Categories during clean workbook initialization. All are initially visible with empty notes, consistent with the existing seed conventions. `Net Pay` has Group `Income` from the guidance and Type `Transfer` from the owner's clarification. The existing category schema allows this independent group and type combination.

| Group     | Type     | Categories                                                  |
| --------- | -------- | ----------------------------------------------------------- |
| Income    | Income   | Gross Pay                                                   |
| Income    | Transfer | Net Pay                                                     |
| Taxes     | Expense  | Social Security, Medicare, Federal Tax, State Tax, City Tax |
| Benefits  | Expense  | Medical, Dental, Vision, FSA, ESPP                          |
| Financial | Transfer | 401(k), HSA                                                 |

The existing Paycheck category (Income group, Income type) and Taxes category (Financial group, Expense type) coexist with these entries. The former supports simple net-deposit tracking without paystub detail. The latter remains available for general tax expenses.

### Default line items for each new income source

Each row has the new income source's Account ID and displays the derived Source and Name. Required starts checked on every row, including the two hidden rows. Tags starts empty. An empty category and type for a Number or Date row means the fields are informational and have no signed amount.

| Line Item       | Value    | Type      | Category        | Visibility |
| --------------- | -------- | --------- | --------------- | ---------- |
| Pay Period      | Number   |           |                 | Show       |
| Period Start    | Date     |           |                 | Show       |
| Period End      | Date     |           |                 | Show       |
| Pay Date        | Date     |           |                 | Show       |
| Gross Pay       | Currency | Income    | Gross Pay       | Show       |
| Social Security | Currency | Deduction | Social Security | Show       |
| Medicare        | Currency | Deduction | Medicare        | Show       |
| Federal Tax     | Currency | Deduction | Federal Tax     | Show       |
| State Tax       | Currency | Deduction | State Tax       | Show       |
| City Tax        | Currency | Deduction | City Tax        | Hide       |
| 401(k)          | Currency | Deduction | 401(k)          | Show       |
| Medical         | Currency | Deduction | Medical         | Show       |
| Dental          | Currency | Deduction | Dental          | Show       |
| Vision          | Currency | Deduction | Vision          | Show       |
| HSA             | Currency | Deduction | HSA             | Show       |
| FSA             | Currency | Deduction | FSA             | Show       |
| ESPP            | Currency | Deduction | ESPP            | Hide       |
| Net Pay         | Currency | Deduction | Net Pay         | Show       |

This includes the 17 default rows from the guidance, in their specified order, plus the required configured Net Pay row. The Net Pay row is last by default in Setup and consequently in the saved transaction group. In the entry dialog its computed value is displayed separately at the top. Moving its row within Setup changes its position in the saved group. The setup Type `Deduction` represents the direction of the Net Pay ledger amount, and its separate category Type stays `Transfer`. No new value in the Setup Type list is needed.

## Enter Paycheck

### Load the entry form

The first control selects a visible Account with Type `Paycheck`. Options show enough information to distinguish the account, using its name and employer. Selection uses Account ID. The server resolves that account, selects Paycheck Setup rows containing the matching Account ID, and supplies the form definition in sheet order. If no income source is available, the dialog explains that the owner must first use Add Income Source.

The form renders rows marked `Show`, omitting `Hide` rows entirely. The meaning of Required applies only to shown, editable values, so a hidden City Tax or ESPP line does not block entry even though its Required checkbox is checked. The top of the form displays one computed Net Pay control independent of the setup row's position. All other shown fields appear in their configured order.

The proposal gives the three designated rows these roles.

- `Pay Date` is a shown, required Date input. Its value supplies the transaction date for every row produced by this submission.
- `Gross Pay` is a shown, required Currency input with Type Income. Its transaction row also carries the paystub's non-currency details in Metadata.
- `Net Pay` is a shown Currency row with Type Deduction, representing the payment out of the source. Its value comes from calculation and is always included in the saved group. Its named role determines the computed field and neutral dialog display, independently of the styling of editable deductions. Its Required checkbox does not demand an editable value. Its category and tags come from its setup row.

These roles require one definition of each of these specific line items for the selected income source. If that source lacks a necessary role, entry cannot produce the intended records. Return a clear message identifying which definition is needed. Ordinary user customization of the other line items follows the column definitions above. Only the selected source's pertinent setup is read for the entry operation.

### Inputs and calculation

Use a banded table consistent with the workbook and the existing dialog styling. Each row contains the configured line-item label and an input appropriate for its Value type. Identify required inputs and give each input an accessible label. Paystub dates begin empty so the owner enters the dates from the statement.

- **Number:** A numeric input. The default Pay Period is an ordinal, entered as a positive whole number. Other Number fields accept finite numbers.
- **Date:** A calendar date input. The browser sends the date as `YYYY-MM-DD`. The server interprets it in the spreadsheet time zone and uses native date values for transaction date fields, following current manual transaction entry conventions.
- **Currency:** For editable line items, a text input that accepts a nonnegative dollar amount, including zero, to allow formatting with parentheses and currency symbols. Ordinary unformatted numbers and the formatted currency display are accepted. Income values display with the existing positive transaction color. Deduction values display in parentheses with the existing negative transaction color, regardless of whether the owner entered the amount as `125.00`, `-125.00`, or `(125.00)`. These three inputs produce the same deduction. Income accepts nonnegative values. Amounts must represent valid dollar-and-cent values, with at most two decimal places.

Calculate using integer cents for exact totals. For each shown editable Currency input, use its nonnegative magnitude and apply the direction from Type. Income contributes its positive magnitude and Deduction contributes its negative magnitude. The computed Net Pay row is excluded from these calculation inputs. Blank amounts contribute zero to the live preview, and invalid or missing required values prevent submission. An optional empty input is omitted from the saved group, while an explicitly entered zero is saved as a numeric zero.

**Net Pay** equals the sum of the signed amounts from all shown, entered monetary inputs, excluding its own row. This is the total income less the total deductions. The calculation includes additional configured earnings and deductions and ignores Number and Date fields. A hidden line contributes nothing.

When this remainder is nonnegative, display its take-home-pay magnitude at the top in a disabled currency input. Use the default neutral text color, with no minus sign or parentheses, even though the underlying payment is an outflow from the Paycheck account. Update this value as the owner enters amounts.

At submission, the server recomputes the remainder from validated inputs and negates it for the Net Pay transaction Amount. The Paycheck Setup Type `Deduction` conveys this direction. For a remainder of $1,500.00, the preview shows $1,500.00 and the saved Net Pay amount is −$1,500.00. The sum of the signed editable amounts plus the Net Pay Amount is zero. If the remainder is zero, save a numeric zero.

The owner requires a nonnegative take-home amount for submission. If entered deductions exceed entered income, show the message “Deductions exceed income. Check the paycheck amounts.” and leave the Net Pay preview without a valid amount until corrected. A negative remainder prevents submission because it cannot represent a positive take-home amount paid out by the income source.

The owner can compare this preview with the printed net pay before saving. The form provides validation errors near the corresponding controls or in its existing dialog status area. When a different account is selected, its own configuration and empty entry values replace the previous form.

### Submit the paycheck

Reuse the established Apps Script HTML dialog pattern. The client uses `google.script.run` to load income source options, load the selected source's setup, and submit the entry. The dialog contract uses the selected Account ID as a string. The setup response provides each shown line's physical setup row number, line-item label, Type (Income, Deduction, or empty for informational fields), Value kind, and Required boolean. Net Pay is identified by its defined line-item role and displayed as a computed value in neutral text, despite its Setup Type of Deduction.

The submission carries `accountId` and a `values` array of entries containing `setupRow` (number) and `value` (string). Send the entered value for each shown editable row, with an empty string representing a blank input. The client does not submit Net Pay as an editable value. The server owns validation and the ledger calculation, retrieves the setup for that Account ID, and uses the submitted row numbers to associate values with its configured rows. Its setup supplies the category, tags, label, required input, kind, and direction for each row. The operation filters setup by the selected Account ID and uses workbook mappings as authoritative. The associated Accounts row supplies Institution, Name, and Account # for transaction creation. The formula-derived Source and Name in setup are display fields. The submission includes no client-supplied transaction amounts with applied signs, account names, categories, tags, or computed total.

Before writing Transactions, the server confirms that the selected income source and the definitions required to record it are available, checks each shown required value for a value of the configured kind, parses entered optional values, and ensures each monetary row to be written has its configured category. Missing or malformed entry values are returned to the dialog with a specific message. It computes the Net Pay remainder from the validated inputs, applies the outflow sign for the saved Net Pay Amount, and constructs the complete set of rows for insertion. A negative remainder is a validation failure before any writes begin. The Submit control and account selector are disabled while submission is in progress to prevent accidental repeated submission or account changes during a save.

Apps Script's HTML service supports asynchronous calls between the browser dialog and server-side code using supported primitive values and objects. It does not accept JavaScript `Date` objects as call parameters or return values, so calendar date strings are used in the dialog contract. [Google Apps Script HTML service communication](https://developers.google.com/apps-script/guides/html/communication).

## Recording and reviewing a paycheck

### Transaction row representation

Use the existing Transactions schema. Each shown, entered Currency line, plus the computed Net Pay line, produces one Manual transaction row in that income source's Paycheck account. Number and Date rows supply context. No other sheet is needed to hold the entered paystub amounts.

| Transactions field                                                     | Paycheck value                                                                                                                                                      |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date                                                                   | Pay Date (native spreadsheet date).                                                                                                                                 |
| Description                                                            | `{Source} - {Line Item}`, including `{Source} - Net Pay`, where Source is the selected account's current Institution.                                               |
| Full Description                                                       | Same as Description, consistent with manual entry.                                                                                                                  |
| Category                                                               | Category from the corresponding Paycheck Setup row.                                                                                                                 |
| Amount                                                                 | Signed numeric dollar amount from the validated currency input. For Net Pay, the negative of the computed take-home amount (numeric zero if the remainder is zero). |
| Tags                                                                   | Tags from the corresponding Paycheck Setup row, blank if unspecified.                                                                                               |
| Account ID                                                             | The Account ID selected in the dialog and shared by the matching Paycheck Setup rows.                                                                               |
| Account, Account #, Institution                                        | Selected Accounts row's Name, Account #, and Institution respectively.                                                                                              |
| Transaction ID                                                         | A fresh internal UUID per row, from the existing ID-generation mechanism.                                                                                           |
| Source                                                                 | `Manual`.                                                                                                                                                           |
| Month                                                                  | First day of the month containing Pay Date.                                                                                                                         |
| Week                                                                   | Sunday on or before Pay Date.                                                                                                                                       |
| Date Added                                                             | Current calendar date in the workbook time zone when the paycheck is submitted.                                                                                     |
| Metadata                                                               | The Gross Pay row receives the paystub context described below. The other rows have empty Metadata.                                                                 |
| Note, Check Number, Source Transaction ID, Statement Date, Transfer ID | Blank on creation.                                                                                                                                                  |

A Category Type of `Transfer` is a categorization choice. Paycheck Setup Type determines the row's direction, and the Net Pay role determines its calculation and display. The established manual transaction design separates category type from the row's direction and transfer identity. The zero-sum Paycheck group uses this arithmetic to represent the distribution of gross earnings within a single income source. Paycheck entry does not invoke the paired transfer creation workflow. Thus the Transfer ID field is blank for all paycheck rows, including 401(k), HSA, and Net Pay. The transaction matching flag is also absent. The selected Paycheck account is used for every row, as directed by the owner.

### Paystub context in Metadata

The Gross Pay row stores the entered Pay Period number and Period Start and Period End dates as additional data in its existing JSON Metadata column. It has the monetary transaction's usual amount and fields as well. This preserves the paystub context without placing dates or ordinals in the numeric Amount column. Pay Date is already represented by the transaction Date on every row.

Use a `paycheck` metadata object containing an ordered `fields` array of the shown and entered Number and Date details other than Pay Date. Each field records its line-item label, value kind, and typed value. Numeric values are JSON numbers and calendar dates are `YYYY-MM-DD` strings in the workbook's calendar. For the default fields, the following example represents pay period 24.

```json
{
  "paycheck": {
    "fields": [
      { "lineItem": "Pay Period", "valueType": "Number", "value": 24 },
      { "lineItem": "Period Start", "valueType": "Date", "value": "2026-11-16" },
      { "lineItem": "Period End", "valueType": "Date", "value": "2026-11-29" }
    ]
  }
}
```

The same representation supports other Number or Date rows configured by the owner. An optional empty or hidden metadata field is omitted. This object extends the existing Metadata convention for defined supplemental attributes and is stored only on the Gross Pay row. The paystub context does not require changes to the existing matching metadata behavior or the Transactions column schema.

### Shared transaction insertion

Extend the current manual transaction entry capability so the paycheck operation can pass a prepared array of rows to a shared server-side insertion function. `ManualTransactionEntry.ts` already constructs complete rows, locates the date insertion point, and writes rows in mapped column groups. `shared/TransactionRows.ts` provides the row-insertion helper, including row formatting and validation handling. Extract and reuse the relevant common creation fields and insertion/write behavior for both manual transaction entry and the new paycheck entry. The manual form's positive nonzero amount input rule and paired-transfer construction remain specific to that form. A paycheck needs signed monetary rows and supports explicit zero inputs.

The insertion point uses the existing manual transaction ordering by date, most recent dates first and new rows before existing rows of the same date. Insert the full block at that point and write the mapped column ranges across all its rows. Within the block, monetary rows follow the physical order of Paycheck Setup rows for the selected Account ID, including the computed Net Pay row. A paycheck submission is one group of newly inserted consecutive rows. Each row has its own Transaction ID. The contiguous block and its shared account and date provide the requested grouped insertion; the feature does not require a separate persistent group identifier.

This preserves normal manual transaction behavior and avoids issuing one independent creation request per line item, which could reorder the paycheck or interleave it with other transactions. Resolve all needed mappings and prepare the complete row set before starting the write. Use the common literal text handling for owner-supplied strings, write native numeric/date values to their proper mapped columns, and avoid writing into unrelated, unmapped columns. Apps Script supports inserting multiple consecutive rows and writing rectangular value ranges. [Sheet row insertion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#insertRowsBefore(Integer,Integer)>) · [Range value writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>).

### Example and treatment of the deposit

For illustration, `Example Employer / Paycheck` has the following entered amounts. The other shown required deductions have explicit zero inputs in this example, and the hidden items are omitted. Zero rows are not expanded in the table.

| Description                    | Category    |      Amount |
| ------------------------------ | ----------- | ----------: |
| Example Employer - Gross Pay   | Gross Pay   |   $2,000.00 |
| Example Employer - Federal Tax | Federal Tax |   ($350.00) |
| Example Employer - 401(k)      | 401(k)      |   ($100.00) |
| Example Employer - Medical     | Medical     |    ($50.00) |
| Example Employer - Net Pay     | Net Pay     | ($1,500.00) |

The calculated take-home amount is $2,000.00 − $350.00 − $100.00 − $50.00 = $1,500.00. The dialog displays **$1,500.00** in the default neutral font color. The Net Pay row records the negative of that amount, categorized as Type Transfer, so the Paycheck account rows sum to $2,000.00 − $350.00 − $100.00 − $50.00 − $1,500.00 = $0.00. The real deposit, when imported or manually entered, belongs to its receiving bank account. The same separation applies to contributions recorded in the receiving retirement or HSA account. Enter Paycheck never creates these receiving account rows or matches them automatically.

Use the existing Transactions and Transaction Tracker account, group, category, date, and tag filters to review gross pay and withholding. For example, select the Paycheck account and the Taxes group to review the signed withholding amounts. Select the Paycheck account and Net Pay category to review its take-home payouts, represented as negative amounts. To review deposits received, filter to the receiving bank accounts instead. The existing Transaction Tracker summary adds the Amount of every visible result. A complete paystub group has a net sum of zero. If the bank deposit is among the results, the positive receiving amount is also included. Categorizing the receiving deposit as Net Pay is appropriate when recording the detailed paycheck, while the existing Paycheck category remains available for net-deposit-only tracking. If both the outflow and receiving deposit use the Net Pay category and equal amounts, aggregating that category across both accounts yields zero. No change is needed to the general transaction report. The account and category filters let the owner review each side separately, and future reports using category Type can distinguish these payments from Income-type rows.

## Operation outcomes and failure handling

Use the existing dialog success/error pattern, including the ability to correct a validation failure with the entered values still present. Both new operations return a `status` (`created`, `failed`, or `uncertain`) and a message. A successful income-source result includes the created Account ID, and a successful paycheck result includes the number of inserted rows. Treat successful Apps Script writes, with a final `SpreadsheetApp.flush()` for each of these new multi-step operations, as the success boundary. `flush()` applies pending spreadsheet changes. [Apps Script SpreadsheetApp.flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>).

| Situation                                                                                      | Expected outcome                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner cancels or closes the form before submitting                                             | No rows are written.                                                                                                                                                                                  |
| Account details or paystub input are missing or invalid                                        | Identify the input requiring attention. No data writes begin.                                                                                                                                         |
| Entered deductions exceed entered income                                                       | Display the specified Net Pay validation message and retain the dialog inputs for correction. No data writes begin.                                                                                   |
| A required tab mapping or selected income source's necessary setup is unavailable              | Explain the missing information that prevents the operation. No data writes begin.                                                                                                                    |
| Add Income Source encounters an existing Paycheck account with the same Institution/Name pair  | Return the duplicate-pair validation error before writing either sheet. Preserve the existing account and setup and retain the dialog inputs so the owner can correct the name.                       |
| Add Income Source completes                                                                    | Report success only after Accounts and the entire Paycheck Setup block have been written. Close the dialog with confirmation, following the account creation conventions.                             |
| Enter Paycheck completes                                                                       | Report success with the number of transaction rows created. Close the dialog with confirmation, following the manual entry conventions.                                                               |
| A service call fails before any data writes begin                                              | Report a failed operation and retain inputs so the owner can correct the problem or retry.                                                                                                            |
| A service call fails after row allocation or writing starts, or completion cannot be confirmed | Explain which operation may be incomplete and identify the relevant sheet(s) and intended rows when known. Keep the dialog's inputs available for review. Do not automatically retry or show success. |

Account creation and setup seeding span Accounts and Paycheck Setup. Prepare the writes for both before writing either. Append the Accounts row first, then its default setup block using that account's ID. A failure during the second part may leave the new account without all its setup rows. Any setup rows written retain their original Account ID. The duplicate-pair submission rule prevents another creation attempt with the same employer and account name while that Paycheck account exists. A newly created account receives a new ID and never takes ownership of partial rows belonging to a different ID. Spreadsheet operations are multi-step calls, so a group submission may also leave incomplete inserted rows if a write fails after insertion. For either operation, surface the uncertainty and direct the owner to review the affected records before attempting another submission. Do not erase or overwrite other owner data to attempt recovery. The application relies on the normal editable spreadsheet workflow to address those records. There is no automatic recovery procedure, duplicate-paystub detection, or concurrency mechanism in this proposal.

## Alternatives and tradeoffs

Issue #96 originally left the configuration method and entry workflow undecided. The guidance selects a sheet-backed configuration and a purpose-built entry dialog. Their tradeoffs can be evaluated against the alternatives.

| Option                                                   | Tradeoff and decision                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fixed paycheck dialog                                    | Simple for one standardized paystub but changes in employer deductions or bonus structure would require code changes. The owner needs control over the line items and categories, so an editable definition is preferred.                                                                                                                                                     |
| Setup wizard for configuring every line                  | Could expose the same choices through a separate interface, but creates additional editing and maintenance work alongside the spreadsheet. Paycheck Setup already gives the owner the needed controls, and the creation dialog supplies sensible starting rows.                                                                                                               |
| Dedicated paystub history or separate stored documents   | Could keep all detail separate from Transactions, but another ledger and reporting path would be needed to review withholding. The existing transaction fields support the requested line items, and Metadata preserves the contextual details. Choose Transactions as the record of entered monetary amounts.                                                                |
| Different entry transaction for every line               | Existing single-entry operations could be repeated manually, but that would require entering account, date, categories and descriptions repeatedly and would omit the live net-pay check. Use one dialog with a group insertion through shared transaction behavior.                                                                                                          |
| Paired transfers for Net Pay and contribution categories | Would require receiving account choices and linked counterpart transactions. The owner explicitly chose individual paystub rows with a negative Net Pay outflow and separate receiving account transactions. Use the single-row outflow representation to make the Paycheck account group sum to zero, without requiring account selection or linkage for the receiving side. |

## Security, privacy, and data ownership

Paystubs can disclose salaries, tax withholding and personal benefits. The feature runs locally within the owner's existing Google Sheets and container-bound Apps Script. All configuration and recorded details are saved to the owner's workbook. No paystub data, account numbers, or metadata are sent to Plaid, Cloud Run, or another external service as part of this feature. The existing current-spreadsheet and container UI permissions suffice.

As with current manual entry, pass textual values through the established literal-value handling when writing spreadsheet cells. Some spreadsheet value write methods interpret text beginning with `=` as a formula, so employer names, line item descriptions, categories and tags must be treated as text. The dialog likewise renders labels as text. [Apps Script Range value writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>).

Keep newly introduced logs and failure messages free of paystub amounts and account numbers. The UI can report the field, sheet, or row requiring the owner's attention. Use the existing workbook access model. The feature does not require another credential or permission.

## Summary of proposed choices for review

The owner's guidance and clarifications determine the end-to-end workflow, affected workbook definitions, categories, default configuration, Net Pay treatment, and paystub metadata placement. The following design details are proposed for review with the whole feature.

- Use the confirmed Account ID association for setup rows and ledger writing, with two formula-derived display columns and the existing warning-only managed-field protection. The separate duplicate employer/name check runs on Accounts during Add Income Source submission.
- Use `Income` as the submenu title and the specified action names for both dialogs.
- Place the Net Pay setup row last by default and use the existing Deduction type to describe its ledger direction. Treat its reserved computed role separately when calculating and displaying the positive, neutral take-home amount. Save the negative Amount. Keep Pay Date, Gross Pay and Net Pay as the named roles described above and require a usable definition for each when saving.
- Use consistent signed currency parsing in both client and server, calculate in cents, record explicit zero currency values and omit blank optional inputs. Reject a calculated negative remainder as required by the owner.
- Preserve the owner's ability to configure Number and Date line items using typed supplemental fields in the Gross Pay row's Metadata.
- Keep grouped insertion as an operation on contiguous rows. Use existing Transaction IDs and leave transfer linking and matching to their established workflows.

These choices resolve the identified gaps in the supplied guidance without introducing additional product workflows. Following approval, the feature can be split into implementation stories covering workbook definitions and account eligibility, creation and default seeding, entry form and calculation, grouped transaction insertion and metadata, and their integration. This proposal covers their shared behavior and dependencies; the owner will decide the precise story boundaries.

## Validation considerations

During implementation, use the existing test-first convention for TypeScript behavior and exercise outcomes through the affected server and dialog code. Configuration values themselves are defined in configuration files, so verification of configuration should focus on the resulting sheets and operation behavior.

- Clean initialization creates the editable setup sheet and mapped columns, default categories, and class/type catalog support. Confirm that the setup ID and formula-owned labels have warning-only protection, the labels derive from Accounts, and the owner-input fields have working dropdowns and checkboxes.
- Creating one regular paycheck account and a bonus account from the same employer produces separate default blocks, each containing its generated Account ID on every row. Opening balances are blank. Creating another employer's Paycheck account preserves both existing sources. Formula-only rows can be used for new defaults, while partially populated rows and unmapped owner content are preserved. If the allocated rows are exhausted, the new rows receive the same formulas, validations, formatting, and warning-only protection.
- Submitting an exact Institution/Name pair already used by a Paycheck account returns the specified validation error, retains inputs for correction, and writes nothing to either sheet.
- Renaming the account or employer in Accounts recalculates the setup labels while retaining its row association by ID. Copying a full setup row allows another line item to be configured for that income source. New paycheck submissions use the selected ID and current account details.
- The existing account operations and reports respect the Payor classification. Existing asset and liability accounts remain eligible for their usual workflows, and Paycheck accounts remain available for transaction review.
- Entry shows exactly the selected account's shown fields in order and places Net Pay first. Changing input values changes the total immediately. A positive take-home amount appears in the default neutral color without a minus sign or parentheses, and its display never uses editable deduction styling. Required hidden items do not block submission. Required blanks, invalid visible amounts or dates, and explicit zero values have the specified outcomes.
- All accepted deduction formats normalize to the same signed value. Client and server agree on the computed take-home amount, including additional income or deductions, zero and optional blank values, and subtraction with cents. Verify that the computed Net Pay row is excluded from the calculation inputs, the saved Net Pay amount is the negative of the take-home amount, and the sum of the complete paycheck block is zero. Deductions exceeding earnings generate the validation failure before any write.
- Submitting a paycheck inserts a single contiguous block of correctly ordered Manual rows, preserves neighboring transactions and unmapped columns even when mapped columns have been rearranged, uses the matching Account ID and selected Accounts row's details, and sets the correct pay-date month and Sunday-based week. Each editable amount and category comes from the corresponding configuration and entry. The computed Net Pay row has its negative amount and configured transfer-type category and tags. The three default context values appear in Gross Pay Metadata alone; the grouped rows have distinct Transaction IDs and empty Transfer IDs.
- A transaction writer or setup writer failure after writing begins produces the incomplete-operation message without reporting success or automatically replaying the request. Any partially written setup block remains associated by ID with its original account. A new account cannot take ownership of that block. Pre-write validation failures leave transaction and account data untouched.
- Review the completed flow in the Sheets UI, including the net-pay preview, row insertion, and filtering the resulting transactions by account and category. Confirm that the complete paystub sums to zero, receiving account transactions can be reviewed separately, and recording a paycheck adds no receiving-bank row, linked transfer, matching flag or balance-history records and requires no external service calls.

## Existing designs and technical references

- [Accounts tab](0002-accounts-tab.md) and [account types](0039-account-types.md) describe the existing account schema and catalog-based Class derivation.
- [Categories tab](0003-categories-tab.md) and [Transactions tab](0001-transactions-tab.md) describe categorization, numeric amounts, provenance, transaction identity, calendar grouping, and Metadata.
- [Manual account creation](0018-manual-account-creation.md) and [manual transaction entry](0020-manual-transaction-entry.md) define the existing dialog, literal text, and transaction logic conventions to reuse. The manual transaction design specifically permits category Type to be independent of transaction direction and transfer identity.
- [Tab Layout](0005-tab-layout-tab.md) and [spreadsheet bootstrap](0007-spreadsheet-bootstrap.md) describe logical column resolution and source-defined clean initialization.
- [Transaction Tracker](0072-transaction-tracker-report.md) and [its summary bar](0079-transaction-tracker-summary-bar.md) describe reviewing and totaling matching rows.
- [Balances report](0056-balances-report.md) and [cash flow forecast](0085-cash-flow-forecast.md) describe account class eligibility for financial account reports.
- Google Apps Script documentation linked above verifies the dialog transport, range writes, row insertion and flush behavior used by this design.
