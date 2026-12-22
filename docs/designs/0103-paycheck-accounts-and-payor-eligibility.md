# Paycheck accounts and Payor eligibility

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#103 — Support Paycheck accounts and Payor eligibility](https://github.com/sferguson12/common-cents/issues/103), part of [epic #95](https://github.com/sferguson12/common-cents/issues/95).

## Objective and scope

A paycheck account represents an employer as a source of earnings and deductions. It gives paystub transactions an Account ID for recording and review. An employer has no account balance to update, reconcile or include in net worth. The new account type `Paycheck` belongs to the account class `Payor`, which distinguishes these income sources from financial accounts of class `Asset` or `Liability`.

This story establishes the account foundation for Add Income Source. Subsequent stories will create the income source account together with its Paycheck Setup rows, add the default paycheck categories, and provide the Enter Paycheck dialog and grouped transaction recording. Those workflows are described in the [paycheck feature design](0096-paycheck-entry-and-deduction-tracking.md).

The issue requires clean initialization to support the new type and class, existing workflows and reports to respect account eligibility, and transaction entry and review to continue supporting paycheck accounts. The feature design also reserves creation of paycheck accounts for Add Income Source and fixes their Source to `Manual`. During design review, the owner confirmed that the Add Account dialog must create only Asset and Liability accounts and must exclude Paycheck, and that CSV import must require an account with Source `CSV`. This proposal defines how the existing application will enforce those eligibility rules.

## Account classification

The **Account Types** sheet defines the class of every account type. Add the following row to the existing default catalog in `config/tabs/account-types-definition.json`.

| Type     | Class |
| -------- | ----- |
| Paycheck | Payor |

Extend the existing Class dropdown to offer `Asset`, `Liability` and `Payor`. Retain the other default types and their classes. The **Accounts** sheet's Type column uses the full Account Types catalog for spreadsheet data validation, including `Paycheck`, so the sheet can hold accounts created by Add Income Source. Class remains a formula field. The existing `XLOOKUP` formula looks up the selected Type and returns its Class from Account Types, so it already derives Payor for Paycheck. `COLUMN_REF` resolves source fields through Tab Layout, the workbook's registry of sheet names and column positions. No additional account columns or class parameter on the account creation requests are needed. See the [account types design](0039-account-types.md) and [Google Sheets XLOOKUP reference](https://support.google.com/docs/answer/12405947).

The **Add Account** dialog has its own eligibility rule. It offers and creates only account types whose catalog Class is `Asset` or `Liability`. `Paycheck` is excluded from the dialog because it has Class `Payor`. Add Income Source is the dedicated creation workflow for Paycheck accounts.

Advance the workbook manifest revision for the updated initialization definition. The future Add Income Source operation will create an account with Type `Paycheck`, Source `Manual`, and blank Opening Balance Date and Opening Balance. The existing account Class formula will calculate Payor. In this story, a test fixture can represent such an account to exercise eligibility before that creation dialog exists.

## Eligibility across existing workflows

Use Class to determine whether an account represents a financial balance. Workflows that manage financial accounts and balances are eligible for `Asset` and `Liability` accounts, subject to their existing source, visibility, association and other operation-specific conditions. Add Income Source will use the specific Type `Paycheck` when creating income sources. CSV import uses Source to determine account eligibility, along with its existing profile and visibility conditions.

| Workflow                             | Class eligibility and behavior                                                                                                                        |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add Account                          | Asset and Liability types only. Paycheck is excluded from account creation. The dialog asks for an opening balance and date.                          |
| Create Account in Plaid mapping      | Financial types only.                                                                                                                                 |
| Map Plaid account to existing row    | Financial accounts only. Existing provider association rules continue to apply.                                                                       |
| Update Manual Balance                | Financial accounts only, with Source Manual or CSV and Visibility Show as before.                                                                     |
| Reconcile Account                    | Financial accounts only, with the existing visible account and statement requirements.                                                                |
| Balances                             | Financial accounts only, shown and with recorded balance history as before.                                                                           |
| Cash Flow Forecast                   | Eligible Asset accounts only, already enforced.                                                                                                       |
| Balance History and its Tracker      | Continue to use recorded balance history. Income source creation and paycheck entry will create no history rows.                                      |
| Add Manual Transaction               | Retain all classes in the existing visible account selector, including transfer account choices.                                                      |
| Transactions and Transaction Tracker | Paycheck transactions participate in the existing ledger, filters and totals. Transaction Tracker derives account choices from recorded transactions. |
| CSV import                           | Accounts with Source CSV only, subject to the existing visibility and import profile requirements.                                                    |

For example, the owner may record ordinary manual transactions against `Example Employer / Paycheck` with Class Payor and Visibility Show. The account will be available in the transaction entry dialog and its recorded entries can be found with the Transaction Tracker account filter. In the same workbook, a Checking account remains available for balance updates, reconciliation and forecast, according to its existing eligibility rules.

### Creating and mapping financial accounts

Both Add Account and the Create Account action in Map Plaid Accounts currently call `getAccountTypes()` in `AccountCreation.ts`. Read the catalog's mapped `type` and `class` columns and return only the types whose class is Asset or Liability. Retain the dialog contract of a string array of type labels in catalog order. This leaves the full catalog available for the Accounts sheet Type dropdown while keeping the balance-requiring creation forms limited to financial types.

Use the same financial-type eligibility rule in `createManualAccount` (which handles Add Account submissions for Manual and CSV accounts) and `createPlaidAccount` when validating the submitted type against the catalog. Both server operations accept only Asset and Liability types. Perform this validation before allocating or preparing an Accounts row, including when the submitted type comes from a direct request. A submitted Paycheck type receives a `failed` result with a clear account-type eligibility message and creates no account. The existing dialog handling retains the entered values for correction. The account creation payloads, opening balance requirements and financial account writes remain as defined today.

For mapping to an existing account, `getPlaidMappingAccounts` in `PlaidAccountMapping.ts` loads Accounts rows and prepares the list of registered accounts that have no provider association. Add the mapped `class` field to the account data read and restrict the available mapping targets to Asset and Liability. Preserve the existing account count, label formatting, provider mapping display and association checks. If the workbook contains only Payor accounts, there are registered accounts but none available to map, so the existing dialog message offers the Create Account action.

Apply the same financial account condition to the selected target row in `savePlaidAccountMapping` before its source fields are written. A Payor target returns `failed` with a message explaining that only financial accounts may be mapped. This protects the income source's Manual provenance and provider fields from the mapping operation. The four-field source write and existing failure handling for financial accounts still apply. Plaid transaction and balance imports select accounts using their recorded Plaid associations, so excluding Payor from creation and mapping keeps income sources outside those import routes.

### Manual balances and reconciliation

In `ManualBalanceEntry.ts`, include the financial account condition in `getManualBalanceEntryOptions` along with the current source, visibility and identity conditions. The returned account option's `class` field is `Asset | Liability`. The balance recording entry point calls the Balance History writer in `BalanceHistory.ts`. Apply the class condition in its manual account validation, using the selected Accounts row and its existing mapped Class value. Reject a Payor submission before choosing an insertion row or writing Balance History. The existing date, amount, Manual or CSV source and visibility rules still apply.

In `AccountReconciliation.ts`, filter the options returned by `getReconciliationOptions` to financial accounts, before reading opening balance details or preparing a prior statement summary for an account. Both `prepareReconciliation` and `confirmReconciliation` must apply the same class condition when resolving the selected account. Reject a Payor with a clear eligibility message before computing a statement or changing Transactions or Reconciliation History. Preserve the existing response contracts and distinguish an ineligible account from a missing or hidden account.

The current reconciliation implementation defaults every class other than Liability to Asset. The eligible reconciliation class is now explicitly `Asset | Liability`, obtained from the selected account's Class. The existing calculation adds signed transaction amounts to an asset's opening balance and subtracts them for a liability. Payor is outside that calculation. The dialog's existing two-value class contract continues to describe every eligible account.

### Balances and Cash Flow Forecast

**Balances** reads its account list and amounts from the hidden calculation sheet `Calc:Balances`. The current report has separate Asset and Liability panels, but the underlying account calculation selects any shown account with an ID and an entry in Balance History. Restrict that underlying selection in `BalancesReportBootstrap.ts` to Asset or Liability.

The existing `MAP` eligibility calculation iterates over mapped account IDs and visibility values. Add the corresponding mapped Class range to the calculation and require Class = Asset or Class = Liability in each row's eligibility decision. Keep the existing history-presence and visibility conditions and the blank result behavior when there are no eligible accounts. `MAP` accepts multiple aligned ranges, making this a direct extension of the current native spreadsheet formula. [Google Sheets MAP reference](https://support.google.com/docs/answer/12568985)

For an eligible account, continue calculating the most recent recorded balance and the existing projected amount. The `BALANCE_ADJUSTMENTS` calculation uses shown Plaid accounts, so the established Manual source of a paycheck account already excludes it from those adjustments. The existing panels and net worth totals operate over the eligible account results and require no changes to their calculations or layout.

**Cash Flow Forecast** already selects shown accounts with a nonblank ID and name whose Class is exactly Asset. Keep that condition. **Balance History Tracker** derives choices and results from historical balance rows instead of the account catalog. Preventing paycheck balances through the financial account workflows means Payor adds no balance history observations or filter options through normal use.

### Transaction entry, review and CSV import

The manual transaction account choice list already filters by visibility and account identity without filtering by class or source. Preserve this selection rule. Transaction Tracker reads Account ID, Account and Institution snapshots from Transactions, so it supports the paycheck entries using the existing account filter, regardless of the current account's classification. Preserve these history-based review rules and the existing transaction amount sign and transfer behavior.

The owner confirmed that accounts must have Source `CSV` to participate in CSV import, in addition to the existing visibility and import profile requirements. This enforces the eligibility rule described in the paycheck feature design. Add Income Source will create Paycheck accounts with Source `Manual`, which excludes them from CSV import even if a profile is configured for them.

In `CsvImport.ts`, add the mapped Accounts `source` column to the layout resolution and row reads in `getCsvImportOptions`. Include only accounts whose Source is exactly `CSV`, Visibility is `Show`, Name is nonblank and Account ID has a configured profile. The existing CSV Imports sheet configuration, account labels, sorting and dialog response contract continue to apply.

Both CSV preview and import call `prepareCsvImport_` to resolve the selected account and its profile. Add the mapped `source` column to its Accounts layout resolution and row read. Require Source `CSV` when validating the selected account alongside the existing visibility check, before reading its configured profile or preparing transaction rows. If Source is ineligible, return the existing failure response with a message such as “Select an available CSV account.” Preview returns no rows and disables import. Import reports failure with zero inserted rows and performs no transaction writes. Eligible accounts proceed through the existing profile validation, CSV parsing, duplicate detection and insertion rules. See the [CSV import design](0019-csv-transaction-import.md).

## Data ownership, contracts and failure handling

Eligibility decisions use the account catalog and the selected Accounts rows in the owner's workbook. Use the existing logical field resolver for any additional reads. These decisions occur when the application offers choices and when it carries out the requested financial operation. Using the same eligibility condition in both places prevents a submitted account or type outside that operation's scope from causing a write. The existing requests and response structures suffice. A simple shared financial-class predicate can keep the TypeScript rules consistent, while preserving each operation's other conditions.

If the account or type is ineligible, the existing dialog error path reports that outcome before application data writes begin. Ordinary read, validation and service errors use the corresponding existing failure paths, including their current uncertain write behavior. The design adds no new external service calls or credentials. Account and paycheck data remain in the owner's spreadsheet, and the Plaid mapping restrictions preserve an income source's Manual provenance. All source-definition changes apply to clean initialization.

## Decisions for review

- Use class-based eligibility for financial workflows. This follows the meaning of Asset, Liability and Payor across the account catalog, including custom financial account types, and avoids repeating a special list of excluded type names. Reserve Paycheck account creation for the dedicated Add Income Source workflow.
- Keep manual transaction entry and history-based reviews general so that the new account classification remains useful for recording and reviewing earnings and deductions.
- Enforce the owner's confirmed Source CSV requirement in both CSV import options and server-side preparation. Paycheck accounts are excluded by their Manual source. CSV accounts with a configured profile retain their import behavior, subject to the existing visibility and other import requirements.
- Limit balance calculation eligibility at the account-selection step. This keeps Payor outside the balance report's backing results as well as its visible panels.

No material requirements questions remain open. The Source CSV requirement is confirmed by the owner. The overall proposal remains subject to human review before implementation.

## Validation considerations

Follow the project's test-first convention for behavior changes. Use the existing colocated Vitest specs and exercise the application operations with representative Asset, Liability and Payor accounts, including a custom catalog type with a financial class. Verify the following outcomes.

- The Add Account dialog and Plaid Create Account action offer only Asset and Liability types, including custom financial types. Neither offers Paycheck. Both server account-creation operations reject a direct Paycheck submission before account allocation or writing. Financial account creation and the existing opening balance behavior continue to work.
- Plaid mapping options exclude Payor even when its provider fields are blank. Attempting to save a mapping to a Payor row returns a failure and leaves its source fields and other account data untouched. Mapping the remaining eligible accounts and creating and mapping a financial account work as before.
- Manual balance options and reconciliation options omit Payor. A submitted Payor account ID fails in the balance writer and both reconciliation preparation and confirmation, leaving Balance History, Transactions and Reconciliation History unchanged. Exercise successful manual balance recording and reconciliation for Asset and Liability accounts with their established signs and visibility rules.
- A visible Paycheck account remains available to manual transaction entry. Saving a transaction for that account produces the normal ledger row with its Account ID and display details. Hidden accounts follow the existing selection behavior.
- CSV import options include visible financial accounts with Source CSV and configured profiles. Accounts with Source Manual or Plaid are excluded even if they have configured profiles, including a Paycheck account with Source Manual. Calling preview or import with an ineligible account ID returns a failure and leaves Transactions untouched. Exercise successful preview and import with a visible CSV account and a valid profile, and the existing visibility and profile validation failures.

During implementation, verify clean initialization and worksheet behavior in Google Sheets, whose native formula engine executes the report calculations.

- Account Types contains the new row and its Class validation offers Payor. Choosing Paycheck as an Accounts Type calculates Payor through the existing Class formula. An ordinary account still derives its configured class.
- Use a mixed set of account and balance history fixtures to confirm that the Balances backing calculation excludes Payor by class, including a fixture with a balance history row to exercise the class rule independently of history presence. The visible panels and net worth totals include the intended Asset and Liability accounts. With zero eligible accounts, the report remains in its existing empty state. Cash Flow Forecast offers only eligible Asset accounts.
- Confirm that Balance History Tracker continues to review recorded financial account observations and Transaction Tracker can select and total recorded paycheck transactions by account and category.

Run `npm run config:validate` for the source definitions and `npm test` for the full test suite after implementation.
