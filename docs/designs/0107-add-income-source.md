# Add Income Source

**Status** — Proposal requiring human review and approval before implementation.

**Related issue** — [#107 — Add Income Source and initialize its paycheck setup](https://github.com/sferguson12/common-cents/issues/107), part of [epic #95](https://github.com/sferguson12/common-cents/issues/95).

## Objective and scope

Create an income source from one dialog. For example, the owner can add `Example Employer / Paycheck` for regular pay and `Example Employer / Bonus` for a different kind of earnings statement. Each income source receives its own account and a complete starting configuration in Paycheck Setup that the owner can then customize.

This story implements the creation portion of the [paycheck feature design](0096-paycheck-entry-and-deduction-tracking.md). It depends on [#103 — Paycheck accounts and Payor eligibility](0103-paycheck-accounts-and-payor-eligibility.md) and [#104 — Paycheck Setup and categories](0104-paycheck-setup-and-categories.md). Those stories establish the workbook definitions and account eligibility rules. Both definitions are present in the current source. In particular, #103 introduced the Managed flag on Account Types and #104 added a Note column to Paycheck Setup, beyond the original epic schema.

The feature uses the following workflow.

1. Choose **Common Cents → Income → Add Income Source** and enter an account name, employer and optional account number.
2. Submit the form. The server validates the details, checks for an existing Paycheck account with that employer and account name, and determines where to append the new records in both sheets.
3. Common Cents creates a Paycheck account in Accounts, then appends 18 default line items in Paycheck Setup. Every line item refers to the same generated Account ID. Paycheck Setup's formulas display the employer and account name from Accounts.
4. After confirmation, the owner can close the dialog and edit Paycheck Setup, including deductions, categories, requirements and visibility, for the new income source.

The scope ends with account creation and setup. Enter Paycheck, its calculations, and writing paystub transactions belong to later stories. Account creation produces neither transactions nor balance history rows.

## Requirements and proposed dialog

Issue #107 requires the creation dialog, the account with its specified values, all 18 ordered defaults, exact duplicate-pair validation before either sheet is written, safe row allocation and preparation, failure reporting, and behavioral tests. The epic establishes the field values, the association by Account ID and the failure behavior. The owner clarified that the operation result has only `created` and `failed` statuses and that the Account ID is written together with the other setup values. This document proposes how to implement those requirements using the existing Apps Script application.

Add the Income submenu in `SpreadsheetBootstrap.ts` using the existing spreadsheet menu pattern. It initially contains **Add Income Source**. The later entry story places **Enter Paycheck** above it. Use `showDialogOrInitializationRequired_` so the existing initialization prerequisite applies. Implement a modal dialog named `AddIncomeSource` using the shared styles and build conventions in [Source layout](../source-layout.md).

| Control           | Initial value and behavior                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------- |
| Account Name      | Required text, initially `Paycheck`. The owner can replace it with `Bonus` or another name. |
| Institution       | Required text, initially empty, with the placeholder `Employer Name`.                       |
| Account #         | Optional text, initially empty. Preserve the submitted text, including leading zeros.       |
| Submit and Cancel | Use the existing account creation dialog controls and status area.                          |

Source, Type, Class and the opening balance fields are determined by the server or the existing account formula. They are absent from the form. The dialog requires no account-type selector or catalog-loading call.

Use the existing `google.script.run` mechanism, which sends a request asynchronously from the HTML dialog to the bound Apps Script server. Submit one request after local required-field validation. Disable Submit and Cancel while the request is pending and show progress in the dialog. Cancel before submission closes the dialog without a write. On confirmed creation, show an explicit success message, disable further submission from that completed form, and let the owner acknowledge it with Close. On failure, keep the form inputs available and show the returned message. If writing may have begun, direct the owner to review the affected records before submitting again. [Apps Script dialog communication](https://developers.google.com/apps-script/guides/html/communication).

### Request and result

Use a dedicated server function `createIncomeSource` and a matching client contract. The only request data is the three form strings. An omitted account number is represented by an empty string. The result follows the existing account creation response convention with two statuses, `created` and `failed`.

```ts
type IncomeSourceInput = {
  name: string;
  institution: string;
  accountNumber: string;
};

type IncomeSourceResult =
  | { status: "created"; message: string; id: string }
  | { status: "failed"; message: string };
```

`id` is the new Account ID on success. A `failed` result covers every unsuccessful operation. Its message distinguishes validation or preparation failures before either sheet is changed from failures after writing may have begun. In the latter case, the message explains that creation may be incomplete and identifies which sheets and rows to review when known. The client reports a lost response as a failure with incomplete-operation guidance because it cannot determine where the server stopped.

## Creating the income source

### Validate and prepare both writes

The server validates that the submitted fields are strings, trims the outer whitespace from Name and Institution, and requires both to be nonempty. Reuse the existing text validation and literal-value helpers. Account # stays as entered. The server selects `Manual` and `Paycheck` regardless of the submitted details.

Resolve the Accounts, Account Types and Paycheck Setup fields used by this operation through `resolveTabLayout_`. Tab Layout is the workbook's registry connecting logical field IDs to current sheet names and column positions. Also resolve `categories.category` for the setup category dropdown. Use the existing account writer's mapped fields and the eleven logical IDs from the Paycheck Setup definition. The current mapping is authoritative, including when columns are rearranged or the sheet is renamed. Formula display values and physical column order play no part in deciding which Account ID to write.

The Add Account and Plaid creation flows currently validate against the set of types with Managed checked. Income source creation is the dedicated path for `Paycheck`, whose default Managed flag is unchecked. Use the full Account Types Type catalog to confirm the fixed type is available for its existing cell validation. Class is derived from that catalog by the existing Accounts formula. Checking the Managed flag is reserved for the ordinary management workflows established in #103.

Read the mapped Accounts `type`, `institution` and `name` values to look for an existing row with Type exactly `Paycheck` and an exact Institution and Name match with the trimmed request strings. The comparison is case-sensitive. Include hidden accounts and accounts with incomplete setup. A pair used by another account type is irrelevant to this check. The epic specifies the following rejection message.

> A paycheck income source already exists for this employer and account name. Choose a different account name.

Return that validation failure before allocating rows or preparing cells on either sheet. The owner can create different account names for one employer, or the same account name for different employers. There is no need to scan Paycheck Setup for duplicates because that sheet derives both display labels from Accounts.

For an eligible submission, prepare the following in memory before beginning changes to either sheet.

- Determine the destination account row and the destination 18-row setup block using the allocation rules below. Determine the number of physical rows to add to each sheet, if any.
- Generate one Account ID, a UUID (universally unique identifier), with the existing `Utilities.getUuid()` convention. Build the account values, including the Date Added using the workbook's current calendar day, and every default setup row with that ID.
- Resolve the setup formula, validation, presentation and warning definitions used to initialize the target rows. The existing build includes the assembled workbook definition in the bound script as `WORKBOOK_DEFINITION_JSON`. Use its Paycheck Setup rules and workbook presentation defaults for this purpose. Prepare the category validation against the mapped open-ended category range and the other data validation rules in memory.

If required mappings, the account type, input details or preparation are unavailable, report a failure before either sheet is changed. Use the initialized category definitions from #104. Creation does not edit the category catalog or audit its owner-defined entries.

### Account row

Reuse the existing account creation logic in `AccountCreation.ts` to compute the Date Added serial, allocate the append row, prepare Type and Class cells and write mapped account values. The account writer currently requires an opening balance date and amount for Manual, CSV and Plaid creation. Share the common identity, provenance and date-added row construction with the income source flow, and let those existing ordinary creation paths prepare their required opening balance fields independently.

| Accounts field                                                                                   | Created value                                                                                  |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Name, Institution                                                                                | Trimmed submitted values                                                                       |
| Account #                                                                                        | Submitted text or blank                                                                        |
| Account ID                                                                                       | New generated UUID, stored as text                                                             |
| Source                                                                                           | `Manual`                                                                                       |
| Type                                                                                             | `Paycheck`                                                                                     |
| Class                                                                                            | Formula-derived `Payor`                                                                        |
| Visibility                                                                                       | `Show`                                                                                         |
| Date Added                                                                                       | Date at submission in the workbook time zone, using the existing Sheets date serial convention |
| Opening Balance Date, Opening Balance                                                            | Blank                                                                                          |
| Note, Group, Source Connection ID, Source Account ID, Source Account Type, Closed Date, Metadata | Blank                                                                                          |

Maintain the Accounts Type validation against the complete Account Types catalog, as currently implemented by `prepareAccountTypeCell_`, and keep the existing Class formula in place or install it in a newly allocated account row. Use the established text and date formats for the newly written account fields, including plain text for Account # and Account ID even if the physical row must be added. The blank opening balance fields require no date parsing or numeric balance conversion. See [manual account creation](0018-manual-account-creation.md) and [Apps Script Utilities](https://developers.google.com/apps-script/reference/utilities/utilities).

### Default setup rows

The default line items are a fixed ordered list for the Add Income Source operation, defined once in its server-side code. Use a separate entry in that list for each line item, with the Value, Type, Category and Visibility shown below. Each row also has the new Account ID, Required set to boolean `true` (a checked checkbox), and empty Tags and Note. All displayed Source and Name cells are formulas from #104. Both hidden line items start with Required checked, as specified in the epic.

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

Type here is the setup line item's direction. It is blank together with Category for the four informational fields. For example, Net Pay has setup Type `Deduction` while the category Net Pay has Type `Transfer`, as established in #104. Every new block is seeded from the same list independently of any customized setup rows already in the workbook.

## Row allocation and sheet preparation

### Choose append positions

Both sheets start with headers in row 1 and allocated data rows from row 2. These may have formula cells even when no accounts or setup entries have been added. A formula alone in Accounts Class or Paycheck Setup Source/Name does not consume a row for this purpose. Allocate an account row and an entire contiguous setup block after the last occupied row of each sheet. Never fill gaps in earlier data.

Share the existing Accounts append-position scan with the setup allocator. Separate the scan from physical row insertion, because the current `nextAccountRow_` can insert rows as part of finding the position. The scan reads the values and formulas in the used portion of each sheet, including unmapped columns. Ignore only the mapped formula columns named above. For all other columns, either a nonempty value or a formula counts as content, even if the formula displays a blank or the value is zero or boolean false. A blank Required cell with checkbox validation is available space. The #104 initializer applies a checkbox rule without filling it with false values. Apply that same rule with `setDataValidation` when extending the setup, since `insertCheckboxes()` fills the range with false values. [Apps Script Range reference](https://developers.google.com/apps-script/reference/spreadsheet/range) and [DataValidationBuilder reference](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder).

This preserves earlier rows containing only a Note, a partially entered line item, another Account ID or content in a column the application does not manage. The new Account ID is never assigned to previously populated setup rows. Spreadsheet row allocation relies on the actual occupied tail of the sheet rather than a count of configured items for any one employer.

For example, Paycheck Setup starts with 50 allocated data rows (sheet rows 2–51). With no custom rows, the first two income sources use rows 2–19 and 20–37. The third uses rows 38–55. Add four physical rows after row 51 for that submission. If the owner adds a note or additional line item on row 45 before the third creation, the next block starts at row 46. This follows the last-content rule even though rows 38–44 are available blank space.

### Prepare the new setup block

Once the account row is written, append only the additional physical setup rows the block requires, using `getMaxRows()` and `insertRowsAfter()`. Reuse existing workbook definition rules through small helpers that apply them to specific mapped data ranges, including the shared validation construction where applicable. The initialization routines currently target a whole newly created sheet. This operation needs explicit destinations for the new block and must preserve the other rows and columns.

- Keep the existing Source and Name formulas in the destination rows. Install the declared per-row R1C1 formulas where the new rows need them. An R1C1 formula uses row and column references, and the configured formulas use `COLUMN_REF` to look up the mapped Account ID and account labels. Their results are calculated by the sheet. The writer supplies the ID and never needs to read those results.
- Prepare the new account's setup block with the declared Category open-range dropdown, the Type, Value and Visibility dropdowns, and the Required checkbox. The latter holds native boolean values. Apply the data-row font, text color, horizontal alignment and Account ID text format from the same workbook and tab definitions used at initialization. The preparation is scoped to the rows being populated and the mapped columns.
- Extend the existing sheet row banding through the last target row as needed, retaining its existing column footprint and colors. Banding is the alternating row coloring applied during initialization. Use the existing banding range and its `setRange` operation to include the additional rows.
- For each of Source, Name and Account ID, ensure the new target rows are covered by the declared warning-only range protection. Reuse and extend the existing managed warning range where necessary, using its definition ID and mapped column. Apply the warning to any additional target rows that need its coverage. The warning allows the owner to edit or copy the protected cells after acknowledgement. The other eight columns use ordinary owner editing.

Apply formulas and data controls by logical column mapping rather than the original positions in the definition. Reuse the existing allocated coverage and extend it through the new block where necessary. The operation may inspect existing coverage relevant to those target rows, including the banding and managed warning endpoints. There is no separate allocation registry. The rest of the sheet, including earlier setup values, pre-existing labels, headers, and unmanaged columns, is outside the operation's writes. [Apps Script Sheet reference](https://developers.google.com/apps-script/reference/spreadsheet/sheet), [Banding reference](https://developers.google.com/apps-script/reference/spreadsheet/banding) and [Protection reference](https://developers.google.com/apps-script/reference/spreadsheet/protection).

### Write order and completion

After all pre-write preparation succeeds, carry out the following sequence.

1. Ensure there is room for the account row, prepare the required account cells and write its values to Accounts. Reuse the ordinary account row writer and pass in the fixed Paycheck account values.
2. Allocate any additional setup rows and prepare the new block as described above.
3. Write the Account ID and the eight owner-input fields as grouped values across all 18 setup rows. Use the resolved positions of the nine writable columns to build the rectangular value ranges. With the default column layout, these fields form one contiguous range and can be written in one `setValues` call. When they are rearranged, group adjacent writable columns into contiguous runs and write each run across the 18 rows. This preserves Source and Name formulas and all unmapped columns.
4. Call `SpreadsheetApp.flush()` to apply pending spreadsheet changes. Return `created` with the new ID and a message such as “Income source added.” Successful service calls, including the flush, are the completion boundary. No readback of account rows, setup values, or formulas is needed to establish success. [Apps Script flush reference](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>).

## Failure behavior

The operation writes the account followed by its setup using separate Apps Script service calls. If setup writing fails, the Accounts row and incomplete setup data may remain. Prepare both destinations before starting mutations to avoid failures that could be discovered during validation. Mark the operation as having started immediately before its first attempted spreadsheet mutation, including row insertion or cell preparation.

| Outcome                                                                                                | Server and dialog behavior                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Required fields invalid, duplicate employer/name pair, missing prerequisite, or preparation fails      | Return `failed` with the validation or preparation message. For a service failure during preparation, explain that neither sheet was changed. Keep the inputs for correction or retry.      |
| Account and complete setup block are written and flush completes                                       | Return `created` and confirm success in the dialog.                                                                                                                                         |
| A service call fails after mutation starts, including a failure of setup preparation, writing or flush | Return `failed` with a message explaining that creation may be incomplete. Identify the relevant sheet names and intended row or row range when known. Retain the dialog values for review. |
| The dialog receives a server-call failure without a result                                             | Report failure with a message explaining that creation may be incomplete. Ask the owner to review Accounts and Paycheck Setup before submitting again. Retain the inputs.                   |

For example, after an error writing the third setup block, return `failed` with the message “Income source creation failed and may be incomplete. Review Accounts row 4 and Paycheck Setup rows 38–55 before submitting again.” Use the actual mapped sheet names and intended row range. The dialog reports every failed operation as a failure and never retries automatically. The owner can inspect the affected records and decide how to address them through normal spreadsheet editing. The operation does not erase partially written rows or attempt automatic rollback or repair.

If the account has already been created with the submitted pair, a later submission with that pair is rejected by the same pre-write duplicate rule, even if its setup is incomplete. A different new income source receives another UUID and appends its own block after existing content, including any partially populated rows left by a failed operation. This follows the owner's sole-session model and the epic's approach to partial failure.

## Data ownership and privacy

The client and server run in the owner's existing container-bound Apps Script, meaning a script attached to the workbook. Account details and setup configuration stay in the workbook and the dialog request. The existing spreadsheet and UI permissions cover these operations. They require no external service, new credentials, or permissions.

Use the established `literalValue_` helper when writing text and display status messages as text. Spreadsheet range writes can interpret strings beginning with `=` as formulas. Literal handling preserves a submitted employer or account name beginning with that character. Store IDs and account numbers using plain text format. Keep submitted account numbers and financial details out of logs and failure messages. Report validation feedback, the affected sheet and row, or the operation phase as needed. [Apps Script Range value writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>).

## Design choices for review

- Use a dedicated fixed-type dialog and submission path. The ordinary account creation flow expects a managed type and opening balance details. Share its account row operations while letting each creation path enforce its own requirements.
- Seed the whole default block from one ordered server-side list for every new Account ID. Derive labels and cell controls from the workbook definition. This keeps line-item defaults independent of prior income sources and prevents the formulas and controls for extended rows from drifting from clean initialization.
- Allocate after the last occupied row, reusing prepared blank rows and growing only as needed. This is consistent with Accounts and preserves both custom line items and incomplete records. Filling earlier holes could split the new block or place it among another income source's configuration.
- Prepare both destinations, write the account and the grouped setup values, and report all failures with a message appropriate to the phase where creation stopped. A more involved cross-sheet recovery procedure would require modifying partially written owner records. The epic chooses explicit failure reporting and review of those records in the editable spreadsheet.

The issue, epic and dependency designs resolve the material product requirements. The specific dialog confirmation behavior, shared allocation helper, row preparation and response message details are proposals for review. No additional product decisions are required before reviewing this design.

## Validation considerations

Follow the project's test-first convention for TypeScript behavior. Use colocated Vitest dialog and server specs and run the full suite after implementation (`npm test`), as issue #107 requires. Exercise the application operations and their effects.

- Menu and dialog behavior — Opening the action uses the initialization prerequisite. The submitted payload contains only the three text fields. Empty required inputs prevent submission, optional Account # is preserved, pending submission disables repeated clicks, cancellation writes nothing, and confirmed success offers Close. Every failed result retains inputs and shows the appropriate message. A lost server response is reported as a failure with guidance to review both sheets.
- Account creation — Create regular and bonus Paycheck accounts for one employer and regular pay for a second employer. Confirm UUID association, literal text and leading zeros, Source Manual, Type Paycheck, formula-derived Class, Visibility Show, blank opening balance fields and other optional cells, and workbook-local Date Added. Exercise ordinary account creation after extracting the shared helper, including its existing opening balance and managed-type requirements.
- Duplicate and validation behavior — Submit the same trimmed pair against an existing Paycheck account, including hidden and partially configured accounts. Assert the exact error and that neither sheet is mutated, including row insertion or cell preparation. A pair used by a different type does not block creation. Verify the exact case-sensitive comparison, missing required inputs, missing mappings, and preparation errors before any writes.
- Setup block — For each successful creation, verify 18 consecutive rows in the required order, with the same new Account ID, correct configured values, checked Required on every row, and blank Tags and Note. Verify that hidden defaults and Net Pay have their specified values. Confirm that the Account ID and other setup values are written in one grouped range when the writable columns are contiguous. Exercise rearranged columns to verify that grouped writes preserve formula cells and unmapped columns. Confirm that formulas remain in place and previous setups and unrelated rows are preserved. These checks exercise the seeding behavior and the resulting sheet writes.
- Allocation and growth — Exercise formula-only rows, an unfilled Required checkbox, used rows containing just a Note or Account ID, a formula returning an empty string outside a derived label column, explicit false and zero values, and unmapped content. Exercise mapped columns in a different order and logical tab names mapped to renamed sheets. Create enough blocks to exceed the initial allocation. Verify exact destination, insert deficit, correct formulas, validations and formatting, extended banding and warning coverage, and preservation of unmapped and earlier data.
- Service failures — Simulate errors in initial reads, account allocation or preparation, account writes, setup row extension or preparation, grouped setup value writes, and final flush. Confirm that every simulated error returns `failed`. Check that the message distinguishes a failure before mutation from a possible incomplete write, identifying affected sheets and rows when known. Verify that success is returned only after all writes and flush finish, and that failure handling preserves existing content and does not automatically replay the operation or perform readback verification.

In a newly initialized Google Sheets test workbook, the native spreadsheet formula engine and UI can also validate the real controls. Create the regular and bonus sources, then create sufficient additional sources to extend Paycheck Setup. Confirm both formula labels derive correctly from Accounts, including after renaming one account. Check that the new rows have the same dropdowns, checkbox, warning prompts, text format and banded appearance as the earlier rows, and that the owner can edit or copy complete setup rows independently for each source. Verify the Paycheck account retains the eligibility behavior defined in #103 and can participate in transaction entry and review. The operation creates no balance history or transaction records.
