# Remove transaction Hours and Hourly Rate

**Status** — Proposal requiring human review and approval before implementation.

[GitHub issue #42](https://github.com/sferguson12/common-cents/issues/42)

## Workflow and scope

The owner has abandoned the plan to calculate working hours from transaction amounts. This story removes the remaining workbook fields and application references. The build packages the revised workbook definition. On fresh setup, Initialize creates a Transactions ledger without an Hours column and a Settings tab without an Hourly Rate row. Manual entry and CSV and Plaid imports then write to the smaller ledger using the remaining column mappings. Transaction matching continues to use the Matching Date Range setting. [Abandoned design](0016-transaction-hours.md) · [Spreadsheet bootstrap](0007-spreadsheet-bootstrap.md)

Issue #42 requires removal from the current product, including its workbook configuration, application code, test fixtures, and active documentation. It preserves the abandoned proposal as historical context and excludes migration of earlier workbooks.

## Proposed design

### Workbook definition and setup

- Remove the `hours` column from the Transactions definition. Keep the remaining fields in their configured order, with Tags followed by Account. The new ledger has 21 managed columns. Initialize derives Tab Layout entries from the definition, so a fresh workbook gets no `transactions.hours` entry. Tab Layout remains the registry that maps logical field names to physical spreadsheet columns. [Transactions definition](../../src/apps-script/server/config/tabs/transactions-definition.json) · [Tab Layout](0005-tab-layout-tab.md)
- Keep the existing Transaction ID cell validation. In the fresh layout, Transaction ID moves from column K to J. Update the references inside the existing custom validation formula so it checks column J while retaining its blank and unique ID behavior over the same row range. Its installation target remains the logical `transactionId` field. This is the one positional reference affected by the column removal in the current Transactions definition. [Apps Script custom data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder#requireformulasatisfiedformula) · [Sheets COUNTIF](https://support.google.com/docs/answer/3093480)
- Remove the Hourly Rate setting definition, which includes its description, currency format, and numeric validation. Remove its two warning protections for the Setting and Description cells. Keep the three Settings columns, the name uniqueness rule, and the Matching Date Range row with its initial value of 30, validation, whole number format, and warning protections. Matching Date Range becomes the first configured setting and is still resolved by name. [Settings definition](../../src/apps-script/server/config/tabs/settings-definition.json) · [Settings validation installer](../../src/apps-script/server/bootstrap/Validations.ts)
- Advance the workbook manifest revision and regenerate the packaged definition through the existing build. The source configuration already contains no Hours calculation or array formula, so removing the column and setting definitions and their dependents is sufficient. The format of the workbook configuration stays the same. [Workbook manifest](../../src/apps-script/server/config/workbook-definition.json) · [Definition build](../../scripts/build-workbook-definition.mjs)

### Application and documentation

| Area                 | Change                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manual entry         | Remove the field from the internal row type, mapping request, and blank assignment. Keep the existing grouped writes for mapped fields. The dialog continues to accept withdrawals, deposits, and transfers through its existing contract.                                                                                                                                        |
| CSV and Plaid import | Remove the field from the Transactions mapping lists. Keep the existing batch writes using the sheet width and mapped positions. On a fresh ledger there is no placeholder for the removed column. Preserve date placement, source identifiers, and existing failure reporting. Plaid continues to acknowledge the batch after its spreadsheet writes and flush succeed.          |
| Settings access      | Remove `SettingName.HourlyRate`. Keep lookup and update by the full name `Matching Date Range`, including the current handling of missing and ambiguous names. Matching reads and saves the same value.                                                                                                                                                                           |
| Documentation        | Update the Transactions, Settings, and bootstrap designs and the matching, manual entry, CSV, and Plaid designs that refer to the feature. Adjust the Transactions column count and order, remove the obsolete field and setting examples, and remove links presenting issue #16 as planned work. Retain the abandoned design and its link to issue #42 as the historical record. |

[Manual entry](../../src/apps-script/server/ManualTransactionEntry.ts) · [CSV import](../../src/apps-script/server/CsvImport.ts) · [Plaid import](../../src/apps-script/server/PlaidTransactions.ts) · [Shared Settings access](../../src/apps-script/server/shared/Settings.ts)

## Data ownership and tradeoffs

Removing the definitions at their source gives new workbooks one current schema and lets transaction writes use the existing mapping and batching paths. Updating the validation reference addresses the column shift in the existing rule. Fresh setup applies the new schema. For an existing sheet, Initialize follows its current rules for additions and schema updates, which preserve existing cells and exclude deleting managed columns or settings. It continues to report the affected tab and operation if a service call fails. [Bootstrap update boundaries](0007-spreadsheet-bootstrap.md#existing-tabs-and-schema-updates)

Financial data continues to live in the owner's workbook. The change drops a place to enter earnings information on new workbooks. The removal introduces no service, permission, cloud payload, or process that reads or clears previously entered earnings or ledger data.

## Validation for implementation

- Build the packaged workbook definition and check that it has 21 managed Transactions columns and still includes Matching Date Range. Check that the removed definitions leave no formula, validation, protection, or mapping entries in fresh setup.
- Initialize a fresh synthetic workbook. Verify Tags is followed by Account and Tab Layout resolves the remaining columns. Check that the existing Transaction ID validation targets Transaction ID in column J. Verify Matching Date Range starts at 30, retains its whole number validation and warning protections, and can be read and changed by name.
- Update the existing manual, CSV, and Plaid fixtures to represent the smaller schema. Keep coverage for the mapped values, including fields whose positions move, and existing write and failure behavior. Replace the removed rate in generic Settings fixtures with synthetic data while retaining coverage of seeding, lookup, missing and ambiguous names, and value updates. Run the relevant specs, full suite, and Apps Script type check.
- Check application sources, tests, and active documentation for references to the removed fields or to issue #16 as planned work. The abandoned proposal and this removal record document the historical feature.

The plan assumes the project's established fresh workbook scope. No open decisions remain beyond approval of this proposal.
