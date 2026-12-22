# Paycheck accounts and Payor eligibility

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#103 — Support Paycheck accounts and Payor eligibility](https://github.com/sferguson12/common-cents/issues/103), part of [epic #95](https://github.com/sferguson12/common-cents/issues/95).

## Objective and scope

A paycheck account represents an employer as a source of earnings and deductions. It gives paystub transactions an Account ID for recording and review. An employer has no account balance to update, reconcile or include in net worth. The new account type `Paycheck` belongs to the account class `Payor`, which distinguishes these income sources from financial accounts of class `Asset` or `Liability`.

This story establishes the account foundation for Add Income Source. Subsequent stories will create the income source account together with its Paycheck Setup rows, add the default paycheck categories, and provide the Enter Paycheck dialog and grouped transaction recording. Those workflows are described in the [paycheck feature design](0096-paycheck-entry-and-deduction-tracking.md).

The issue requires clean initialization to support the new type and class, existing workflows and reports to respect account eligibility, and transaction entry and review to continue supporting paycheck accounts. The feature design also reserves creation of paycheck accounts for Add Income Source and fixes their Source to `Manual`. During design review, the owner confirmed that the Add Account dialog must exclude Paycheck and that CSV import must require an account with Source `CSV`. The owner also approved an editable Managed flag on Account Types to distinguish the types of accounts managed through the ordinary Common Cents account lifecycle. Use this flag wherever an existing operation determines financial account eligibility by checking for Asset or Liability.

## Account classification

The **Account Types** sheet defines the class and management eligibility of every account type. Add a column with logical ID `managed` and header **Managed** to the default catalog in `config/tabs/account-types-definition.json`. Use an owner-input checkbox with native boolean values (`true` and `false`), centered in a 100-pixel-wide column with checkbox validation throughout the allocated data rows. Seed the flag as checked for every existing Asset and Liability type and unchecked for the new Paycheck type. The following examples illustrate the resulting catalog.

| Type        | Class     | Managed   |
| ----------- | --------- | --------- |
| Checking    | Asset     | Checked   |
| Credit Card | Liability | Checked   |
| Paycheck    | Payor     | Unchecked |

Extend the existing Class dropdown to offer `Asset`, `Liability` and `Payor`. Retain the other default types and their classes. The **Accounts** sheet's Type column uses the full Account Types catalog for spreadsheet data validation, including `Paycheck`, so the sheet can hold accounts created by Add Income Source. Class remains a formula field. The existing `XLOOKUP` formula looks up the selected Type and returns its Class from Account Types, so it already derives Payor for Paycheck. `COLUMN_REF` resolves source fields through Tab Layout, the workbook's registry of sheet names and column positions. No additional account columns or class parameter on the account creation requests are needed. See the [account types design](0039-account-types.md) and [Google Sheets XLOOKUP reference](https://support.google.com/docs/answer/12405947).

Managed identifies account types eligible for the ordinary account management lifecycle, including account creation, Plaid mapping, balance recording and reconciliation. The account type's Class continues to determine its financial classification. The owner may configure two types of the same class with different Managed values. The Add Account dialog offers and creates only types with Managed checked. Paycheck is excluded by its default unchecked value. Add Income Source is the dedicated creation workflow for Paycheck accounts.

Keep Managed exclusively in Account Types. Each server operation that needs this eligibility rule resolves the mapped `type` and `managed` catalog fields and uses a shared reader that returns the nonblank type names with Managed equal to boolean `true`, in catalog order. When the operation selects an existing account, resolve its mapped Accounts `type` and check membership in that list. The catalog remains the sole source of this eligibility decision. Reading it once per operation avoids introducing a corresponding Accounts column, row formulas and associated row initialization changes. For a native report formula, resolve eligibility directly from the catalog through the existing `COLUMN_REF` mechanism.

Advance the workbook manifest revision for the updated initialization definition. The future Add Income Source operation will create an account with Type `Paycheck`, Source `Manual`, and blank Opening Balance Date and Opening Balance. The existing account Class formula will calculate Payor. In this story, a test fixture can represent such an account to exercise eligibility before that creation dialog exists.

## Eligibility across existing workflows

Use the catalog's Managed value to decide whether an account is eligible for workflows that manage ordinary accounts and their balances. Continue applying the operation's source, visibility, association and other requirements. Add Income Source will use the specific Type `Paycheck` when creating income sources. CSV import uses Source to determine account eligibility, along with its existing profile and visibility conditions.

| Workflow                             | Eligibility and behavior                                                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add Account                          | Managed types only. Paycheck is unchecked in the default catalog. The dialog asks for an opening balance and date.                                    |
| Create Account in Plaid mapping      | Managed types only.                                                                                                                                   |
| Map Plaid account to existing row    | Managed accounts only. Existing provider association rules continue to apply.                                                                         |
| Update Manual Balance                | Managed accounts only, with Source Manual or CSV and Visibility Show as before.                                                                       |
| Reconcile Account                    | Managed accounts only, with the existing visible account and statement requirements.                                                                  |
| Balances                             | Managed accounts only, shown and with recorded balance history as before.                                                                             |
| Cash Flow Forecast                   | Eligible Asset accounts only, already enforced.                                                                                                       |
| Balance History and its Tracker      | Continue to use recorded balance history. Income source creation and paycheck entry will create no history rows.                                      |
| Add Manual Transaction               | Retain all classes in the existing visible account selector, including transfer account choices.                                                      |
| Transactions and Transaction Tracker | Paycheck transactions participate in the existing ledger, filters and totals. Transaction Tracker derives account choices from recorded transactions. |
| CSV import                           | Accounts with Source CSV only, subject to the existing visibility and import profile requirements.                                                    |

For example, the owner may record ordinary manual transactions against `Example Employer / Paycheck` with Class Payor and Visibility Show. The account will be available in the transaction entry dialog and its recorded entries can be found with the Transaction Tracker account filter. In the same workbook, a Checking account remains available for balance updates, reconciliation and forecast, according to its existing eligibility rules.

### Creating and mapping managed accounts

Both Add Account and the Create Account action in Map Plaid Accounts call `getAccountTypes()` in `AccountCreation.ts`. Use the shared reader for the catalog's mapped `type` and `managed` columns. Retain the dialog contract of a string array of type labels in catalog order. The Accounts sheet Type dropdown continues to offer the full catalog.

Use the same managed-type eligibility rule in `createManualAccount` (which handles Add Account submissions for Manual and CSV accounts) and `createPlaidAccount` when validating the submitted type against the catalog. Perform this validation before allocating or preparing an Accounts row, including when the submitted type comes from a direct request. A submitted unchecked type, including Paycheck in the default catalog, receives a `failed` result with a clear account-type eligibility message and creates no account. The existing dialog handling retains the entered values for correction. The account creation payloads, opening balance requirements and account writes remain as defined today.

For mapping to an existing account, `getPlaidMappingAccounts` in `PlaidAccountMapping.ts` loads Accounts rows and prepares the list of registered accounts that have no provider association. Read the mapped Accounts `type` field and restrict the available mapping targets to types whose catalog Managed flag is checked. Preserve the existing account count, label formatting, provider mapping display and association checks. If there are registered accounts with no eligible mapping target, the existing dialog message offers the Create Account action.

Apply the same Managed condition to the selected target row's Type in `savePlaidAccountMapping` before its source fields are written. An unchecked target returns `failed` with a message explaining that only managed accounts may be mapped. This protects the income source's Manual provenance and provider fields from the mapping operation. The four-field source write and existing failure handling still apply. Plaid transaction and balance imports select accounts using their recorded Plaid associations, so excluding Paycheck from creation and mapping keeps income sources outside those import routes. Existing association rules continue to determine import eligibility.

### Manual balances and reconciliation

In `ManualBalanceEntry.ts`, resolve the Type of each account in `getManualBalanceEntryOptions` against the managed types from the catalog, along with the current source, visibility and identity conditions. The returned account option's `class` field is a string containing its configured class for display. The balance recording entry point calls the Balance History writer in `BalanceHistory.ts`. Apply the Managed condition in its manual account validation, using the selected Accounts row's mapped Type and the catalog. Reject an unchecked type before choosing an insertion row or writing Balance History. The existing date, amount, Manual or CSV source and visibility rules still apply.

In `AccountReconciliation.ts`, filter the options returned by `getReconciliationOptions` by each account's mapped Type and its Managed flag in the catalog, before reading opening balance details or preparing a prior statement summary for an account. Both `prepareReconciliation` and `confirmReconciliation` must apply the same Managed condition when resolving the selected account. Reject an unchecked type with a clear eligibility message before computing a statement or changing Transactions or Reconciliation History. Distinguish an ineligible account from a missing or hidden account. The options' `accountClass` field is a string containing the configured class. The options and submission keep their existing fields.

Reconciliation still needs Class for the statement calculation. Add the signed transaction amounts to an asset's opening balance and subtract them for a liability, consistently in the dialog and on the server. Keep the prepared statement's `accountClass` contract as `Asset | Liability` for these calculations. If a managed class has no defined reconciliation calculation, preparation and confirmation report that the calculation is unsupported for that class before any reconciliation writes. A future class can enter the generic eligibility checks through its catalog flag. Its reconciliation arithmetic requires a defined calculation before a statement can be reconciled.

### Balances and Cash Flow Forecast

**Balances** reads its account list and amounts from the hidden calculation sheet `Calc:Balances`. Restrict its underlying account selection in `BalancesReportBootstrap.ts` to managed accounts with an ID, Visibility Show and an entry in Balance History.

The existing `MAP` eligibility calculation iterates over mapped account IDs and visibility values. Use the corresponding mapped Accounts Type range and look up each Type in the mapped Account Types `type` range using `XLOOKUP` to retrieve the corresponding catalog `managed` value. Require the looked-up value to be true, returning false if the type has no catalog match. Keep the existing history-presence and visibility conditions and the blank result behavior when there are no eligible accounts. `MAP` accepts multiple aligned ranges, making this a direct extension of the native spreadsheet formula. [Google Sheets MAP reference](https://support.google.com/docs/answer/12568985)

For an eligible account, continue calculating the most recent recorded balance and the existing projected amount using its Class for the direction of adjustments. The `BALANCE_ADJUSTMENTS` calculation uses shown Plaid accounts, so the established Manual source of a paycheck account already excludes it from those adjustments. The report's Asset and Liability panels and net worth totals continue to use Class for grouping and calculations. Including another managed class in the backing account selection requires no change to the eligibility formula. Any new class-specific projection, report grouping or net worth treatment requires a separate decision when that class is introduced.

**Cash Flow Forecast** already selects shown accounts with a nonblank ID and name whose Class is exactly Asset. Keep that condition. **Balance History Tracker** derives choices and results from historical balance rows instead of the account catalog. Preventing paycheck balances through the financial account workflows means Payor adds no balance history observations or filter options through normal use.

### Transaction entry, review and CSV import

The manual transaction account choice list already filters by visibility and account identity without filtering by class or source. Preserve this selection rule. Transaction Tracker reads Account ID, Account and Institution snapshots from Transactions, so it supports the paycheck entries using the existing account filter, regardless of the current account's classification. Preserve these history-based review rules and the existing transaction amount sign and transfer behavior.

The owner confirmed that accounts must have Source `CSV` to participate in CSV import, in addition to the existing visibility and import profile requirements. This enforces the eligibility rule described in the paycheck feature design. Add Income Source will create Paycheck accounts with Source `Manual`, which excludes them from CSV import even if a profile is configured for them.

In `CsvImport.ts`, add the mapped Accounts `source` column to the layout resolution and row reads in `getCsvImportOptions`. Include only accounts whose Source is exactly `CSV`, Visibility is `Show`, Name is nonblank and Account ID has a configured profile. The existing CSV Imports sheet configuration, account labels, sorting and dialog response contract continue to apply.

Both CSV preview and import call `prepareCsvImport_` to resolve the selected account and its profile. Add the mapped `source` column to its Accounts layout resolution and row read. Require Source `CSV` when validating the selected account alongside the existing visibility check, before reading its configured profile or preparing transaction rows. If Source is ineligible, return the existing failure response with a message such as “Select an available CSV account.” Preview returns no rows and disables import. Import reports failure with zero inserted rows and performs no transaction writes. Eligible accounts proceed through the existing profile validation, CSV parsing, duplicate detection and insertion rules. See the [CSV import design](0019-csv-transaction-import.md).

## Data ownership, contracts and failure handling

Eligibility decisions use Account Types and the selected Accounts rows in the owner's workbook. Use the existing logical field resolver for the catalog read and the Accounts Type field. These decisions occur when the application offers choices and when it carries out the requested management operation. Using the same shared managed-type reader in both places prevents a submitted account or type outside that operation's scope from causing a write. The client need only submit the same account type or account ID as before. The server obtains the current eligibility from the owner's catalog. The request contracts remain unchanged and the class display and calculation response fields use the types described above.

If the account or type is ineligible, the existing dialog error path reports that outcome before application data writes begin. Ordinary read, validation and service errors use the corresponding existing failure paths, including their current uncertain write behavior. The design adds no new external service calls or credentials. Account and paycheck data remain in the owner's spreadsheet, and the Plaid mapping restrictions preserve an income source's Manual provenance. All source-definition changes apply to clean initialization.

## Decisions for review

- Use the owner's approved Managed flag for the general account management eligibility rule. The flag independently describes each account type, and the default catalog marks all Asset and Liability types as managed and Paycheck as unchecked. Future managed classes can use the same generic eligibility gates. The existing class-specific calculations and report groupings retain their meanings. Reserve Paycheck account creation for the dedicated Add Income Source workflow.
- Store Managed only in Account Types. A shared catalog reader and a native spreadsheet lookup give each operation the current eligibility without adding formula maintenance to the Accounts schema.
- Keep manual transaction entry and history-based reviews general so that the new account classification remains useful for recording and reviewing earnings and deductions.
- Enforce the owner's confirmed Source CSV requirement in both CSV import options and server-side preparation. Paycheck accounts are excluded by their Manual source. CSV accounts with a configured profile retain their import behavior, subject to the existing visibility and other import requirements.
- Apply Managed at the balance calculation's account-selection step so unchecked types stay outside the report's backing results. Continue calculating and grouping account balances according to Class.

No material requirements questions remain open. The Managed flag and Source CSV requirement are confirmed by the owner. The overall proposal remains subject to human review before implementation. Future classes will need any applicable class-specific calculation and reporting decisions.

## Validation considerations

Follow the project's test-first convention for behavior changes. Use the existing colocated Vitest specs and exercise the application operations with representative Asset, Liability and Payor accounts. Include two types of the same Class, one with Managed checked and one unchecked, so the tests establish that the catalog flag controls eligibility independently of Class. Verify the following outcomes.

- The Add Account dialog and Plaid Create Account action offer checked types in catalog order, including custom managed types. Neither offers Paycheck or the unchecked type of the same financial class. Both server account-creation operations reject direct submissions of unchecked types before account allocation or writing. Successful creation and the existing opening balance behavior continue to work.
- Plaid mapping options exclude unchecked types even when their provider fields are blank. Attempting to save a mapping to an unchecked type returns a failure and leaves its source fields and other account data untouched. Mapping eligible accounts and creating and mapping a managed account work as before.
- Manual balance options and reconciliation options omit accounts with unchecked types. Such an account ID fails in the balance writer and both reconciliation preparation and confirmation, leaving Balance History, Transactions and Reconciliation History unchanged. Exercise successful manual balance recording and reconciliation for managed Asset and Liability accounts with their established signs and visibility rules.

Verify clean initialization and worksheet behavior in a Google Sheets test workbook, whose native formula engine executes the report calculations. The owner can exercise the Managed flag against ordinary account types before Add Income Source is available.

- Account Types contains the new Paycheck row, and its Class validation offers Payor. Managed is an editable checkbox, checked for the default Asset and Liability types and unchecked for Paycheck. Ordinary accounts derive their configured Class as before.
- Create test accounts of two types in the same class and record balances for both. Clear one type's Managed checkbox in Account Types. Confirm that the unchecked type disappears from the ordinary account creation choices, and that its account disappears from the available managed-account choices and the Balances backing results, even with recorded balance history. The account of the checked type remains eligible. The visible panels and net worth totals reflect the remaining managed Asset and Liability accounts. With zero eligible accounts, the report uses its existing empty state. Cash Flow Forecast retains its existing Asset-only eligibility rule.
- Confirm that Balance History Tracker continues to review recorded financial account observations. Verify manual Paycheck account transaction entry and review, derived Payor class and the exclusion of the Paycheck account from management workflows in Google Sheets once Add Income Source provides a way to create that account.

Run `npm run config:validate` for the source definitions and `npm test` for the full test suite after implementation.
