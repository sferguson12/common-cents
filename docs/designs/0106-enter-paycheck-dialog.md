# Provide the Enter Paycheck dialog

**Status** — Proposal requiring human review and approval before implementation.

**Related issue** — [#106 — Provide the Enter Paycheck dialog](https://github.com/sferguson12/common-cents/issues/106), part of [epic #95](https://github.com/sferguson12/common-cents/issues/95).

## Objective and scope

Complete the entry workflow from the [paycheck feature design](0096-paycheck-entry-and-deduction-tracking.md). The owner can enter the details of a paystub using a form specific to an income source, compare the calculated Net Pay against the actual paystub, and save the details in Transactions for review.

The workflow uses the capabilities established by [#107 — Add Income Source](0107-add-income-source.md) and [#105 — Record detailed paycheck transactions as a group](0105-record-paycheck-transactions.md).

1. Create an income source with Add Income Source and customize its rows in Paycheck Setup.
2. Choose **Common Cents → Income → Enter Paycheck** and select that income source. The dialog loads its visible fields and presents them in a banded table, with calculated Net Pay at the top.
3. Enter earnings, deductions and paystub context. The dialog updates the take-home amount as the owner types and validates the entries on submission.
4. Submit the values to the existing paycheck entry server operation. It validates them again and calculates and records the complete group of transactions for the source.
5. Review the confirmed row count, close the dialog and review earnings and deductions in the Transaction Tracker. Record the actual receiving deposit separately through the ordinary transaction workflow.

This story adds the dialog, connects the menu and server operations, and verifies the complete workflow. The existing server operation owns transaction construction and writes. Accounts, Paycheck Setup, Categories, Transactions and the reports already provide the data model for this feature.

## Established requirements and constraints

- Enter Paycheck appears immediately above Add Income Source in the Income submenu. The owner selects a visible Paycheck account by its Account ID.
- Display only the selected source's shown setup fields, in sheet order except for the computed Net Pay row at the top. Use the configured field kinds and Required checkboxes. The configuration is editable in Paycheck Setup and can differ between income sources.
- Income amounts appear in the Transactions positive amount color. Deduction amounts appear in parentheses and the Transactions negative amount color. Unsigned, minus-prefixed and parenthesized deduction amounts represent the same magnitude.
- Net Pay is a computed, disabled currency control in neutral text. It displays the nonnegative take-home amount and updates as the owner enters amounts. A negative calculation prevents submission and produces the message “Deductions exceed income. Check the paycheck amounts.”
- Blank optional fields are omitted from the recorded data. Explicit monetary zeros are included. Hidden fields, including those marked Required, do not participate in entry, calculation or saving.
- The browser and server agree on currency parsing and the calculation in integer cents. The server uses the configured directions and categories to record the group, including a Net Pay outflow that makes the sum zero.
- Validation and failed saves retain the entered values. A successful save reports the number of rows created and offers Close. A potentially incomplete save reports the uncertainty and directs the owner to review the affected transactions before submitting again.

The owner clarified the save result contract in #105. There are two statuses, `created` and `failed`, with the failure message explaining when a write may be incomplete. This story uses that contract for the uncertain operation outcome requested by issue #106.

## Proposed dialog and menu integration

Create a dialog named `PaycheckEntryDialog` in `src/apps-script/client/dialogs/PaycheckEntryDialog/`. Follow the existing HTML, TypeScript, SCSS and colocated Vitest specification conventions in [source layout](../source-layout.md). The existing client build discovers dialog directories and bundles their assets. Use the shared dialog fonts and styles and scope additional styles to the dialog's root class.

In `SpreadsheetBootstrap.ts`, register Enter Paycheck as the first action in the Income submenu. Provide `showPaycheckEntryDialog()` in `PaycheckEntry.ts` using the existing `showDialogOrInitializationRequired_` helper. This opens a modal dialog titled Enter Paycheck when initialization has completed and uses the existing initialization prerequisite dialog otherwise.

Present an Income Source selector, a two-column table of line-item labels and inputs, and a footer containing the status area, Cancel and Submit. Use alternating white and subtle gray rows from the existing workbook presentation. The table can scroll to accommodate sources with many fields. Keep Net Pay at its top and visible when scrolling through the editable fields. Use the existing dialog conventions for typography, focus and error messages.

For example, a source with a subset of its configured rows shown could have the following filled form. The displayed order of the editable fields comes directly from the source's setup.

| Line item    | Example value     |
| ------------ | ----------------- |
| Net Pay      | $1,500.00         |
| Pay Period   | 24                |
| Period Start | November 16, 2026 |
| Period End   | November 29, 2026 |
| Pay Date     | November 29, 2026 |
| Gross Pay    | $2,000.00         |
| Federal Tax  | ($350.00)         |
| Medical      | ($100.00)         |
| 401(k)       | ($50.00)          |

Net Pay represents the amount received by the owner. The negative sign in the recorded transaction is applied by the server, so the dialog uses ordinary neutral currency formatting for that control.

### Loading the form

Use the existing `google.script.run` interface to call the server from the HTML dialog. The calls are asynchronous, with success and failure callbacks. Disable the account selector and Submit during the initial options request. Leave the selector on an empty prompt until the owner selects an option. If no accounts are returned, explain that the owner needs to use Add Income Source first. If the options request fails, show the error and offer Cancel. Leave Submit unavailable until the selected source's setup is loaded successfully. [Apps Script HTML service communication](https://developers.google.com/apps-script/guides/html/communication).

Changing the source discards the previous form and entries, clears the previous status, and requests the new setup by Account ID. Selecting the empty prompt clears the table and disables Submit. Disable source selection during a setup request so only one setup load is in progress. On success, render the returned rows, displaying Net Pay separately at the top and the other rows in their returned order. Begin editable values empty, including all dates. When the request fails, show the server's explanation, restore source selection to the empty prompt and keep submission unavailable. The owner can then select the same or another source. An account with missing or unusable reserved definitions cannot be loaded for entry. Those definitions are validated by the existing server read operation.

Identify editable controls using `setupRow`, the physical row number returned by the server. This makes labels accessible and permits two configurable line items to have the same name without ambiguity. Render all owner-defined option labels and line-item names as text. Show a visible indication for each required editable control and set its form validation requirement accordingly. Net Pay is computed regardless of the Required checkbox on its setup definition.

### Server contracts

Reuse the three public functions implemented in `PaycheckEntry.ts`. The types below summarize their existing request and response contracts.

```ts
type PaycheckEntryOptions = {
  accounts: Array<{ id: string; label: string }>;
};

type PaycheckSetupField = {
  setupRow: number;
  lineItem: string;
  type: "" | "Income" | "Deduction";
  valueType: "Number" | "Date" | "Currency";
  required: boolean;
};

type PaycheckEntryInput = {
  accountId: string;
  values: Array<{ setupRow: number; value: string }>;
};

type PaycheckEntryResult =
  | { status: "created"; message: string; inserted: number }
  | { status: "failed"; message: string };
```

| Function                                    | Role                                                                                                            |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `getPaycheckEntryOptions()`                 | Returns available accounts as `PaycheckEntryOptions`, with display labels combining account name and employer.  |
| `getPaycheckSetup(accountId: string)`       | Returns a `PaycheckSetupField[]` of shown fields in their configured order, including the Net Pay definition.   |
| `createPaycheck(input: PaycheckEntryInput)` | Returns a `PaycheckEntryResult` after validating the submission and attempting to insert the transaction group. |

The first two functions read the necessary sheets through Tab Layout, which maps logical fields to their configured columns. Eligibility and setup interpretation remain server responsibilities. In particular, Pay Date, Gross Pay and Net Pay are reserved line-item names with the required definitions from #105. The dialog recognizes Net Pay by its exact line-item name.

## Input behavior and calculation

### Editable controls

Use the configured `valueType` to choose the input. A blank field remains blank until the owner enters a value. Required fields must be entered before submitting, even when the entered value is zero.

| Kind     | Control and validation                                                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Number   | Numeric input. Pay Period accepts a positive whole number. Other Number fields accept finite decimal numbers, including negative or fractional values.                               |
| Date     | Native date input, sent as a calendar string in `YYYY-MM-DD` form. Require a real date, with no default date or time-of-day conversion in the browser.                               |
| Currency | Text input with a decimal keyboard hint. Right-align the value, accept unformatted and formatted amounts under the rules below, and use the configured Type for direction and color. |

For Number inputs, use a minimum of 1 and a step of 1 for Pay Period. Permit arbitrary decimal steps for other Number fields. Native form validation handles empty required fields and malformed native inputs, including bad number or date input even when a field is optional. Additionally apply the #105 parsing rules for complete finite decimals (including exponent notation), Pay Period's positive integer requirement and real calendar dates. [HTML number inputs](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/number), [HTML date inputs](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/date).

### Currency parsing and presentation

Use the monetary input rules established by #105, matching `parsePaycheckCurrency_` in the existing server code. Trim outer whitespace, accept dollar and cent digits with an optional dollar symbol and conventional comma grouping, and allow up to two fractional digits, including a leading decimal point such as `.50`. A Deduction accepts the unsigned magnitude, a leading minus sign, or enclosing parentheses. Income accepts unsigned amounts exclusively.

On leaving an editable currency control, format each valid nonblank input as dollars with comma grouping and two cent digits. Apply parentheses for a Deduction and currency color according to its configured direction. Preserve blank inputs and preserve invalid text so the owner can correct it. The parser accepts its own formatted output, so both the normalized value and the original accepted form can be submitted to the server. Formatting on blur allows the owner to type a complete value without the input being reformatted on every keystroke.

| Direction | Accepted input examples                   | Normalized display | Cents used in calculation |
| --------- | ----------------------------------------- | ------------------ | ------------------------- |
| Income    | `1234.56`, `$1,234.56`                    | $1,234.56          | 123456                    |
| Deduction | `125`, `-125.00`, `(125.00)`, `($125.00)` | ($125.00)          | -12500                    |
| Deduction | `.50`, `-0.50`                            | ($0.50)            | -50                       |
| Income    | `0`, `$0.00`                              | $0.00              | 0                         |
| Deduction | `0`                                       | ($0.00)            | 0                         |

Reject malformed comma grouping, unbalanced parentheses, a minus sign inside deduction parentheses, extra fractional digits, trailing text and negative-form Income inputs. Parse the validated digits directly into integer cents and enforce the same safe integer limits for amounts and the running total as the server. Display formatting must preserve the parsed cents, including when normalizing an input for submission.

Match the positive and negative amount text colors from the workbook presentation's `transactionColors` in `workbook-definition.json` (currently `#15803D` and `#DC2626`). These are the colors used for transaction amounts and differ from the shared dialog status colors. Use the default shared text color for the computed Net Pay field, including its disabled state.

### Live Net Pay

On each currency input event, recalculate in the browser using the editable Currency rows in their configured order. Convert each nonblank valid amount to integer cents and apply a positive sign for Income and a negative sign for Deduction. Blank fields contribute zero to the preview. Exclude the computed Net Pay field and the informational Number and Date fields. The browser input event supports this immediate recalculation while the owner types. [HTML input event](https://developer.mozilla.org/en-US/docs/Web/API/Element/input_event).

For a valid nonnegative total, display the magnitude in the disabled Net Pay input, formatted as ordinary currency with two decimal places. A zero total displays `$0.00`. If any entered currency amount is invalid, or the running total is outside the supported range, clear the preview until the amount is corrected and report the invalid field. If the resulting total is negative, clear the preview and display the required deductions-exceed-income message. Clear the live calculation error when corrected. Missing required fields, invalid optional entries and an invalid or negative remainder all prevent submission. The preview can still show a partial nonnegative calculation while required fields remain blank.

In the example, the calculation is 200,000 − 35,000 − 10,000 − 5,000 = 150,000 cents. The dialog displays $1,500.00 and the server will record Net Pay as −$1,500.00. Additional configured Income or Deduction rows automatically participate in the same calculation.

### Agreement between browser and server

Keep the preview local so entering amounts does not involve a network round trip on each keystroke. The browser's parser and summation behavior must match #105's existing server implementation. The project builds the server as global Apps Script files and the client as browser bundles. For this story, implement the small, pure client-side parsing and calculation functions within the dialog and verify their agreement with the actual server behavior using the same representative input cases in tests. This preserves the existing builds and the server's transaction preparation and validation behavior. The tradeoff is that future changes to the monetary parsing rules must update both sides and their agreement tests.

## Submission and operation outcomes

On Submit, check native form validity, required entries and the parsing rules for every shown editable field. Recalculate from the current inputs in the same order used for the preview. A validation failure identifies the field or the negative remainder, preserves the form and makes no save request.

Construct the `PaycheckEntryInput` using the selected ID and a string value for each shown editable field, including blank optional entries as empty strings. Exclude Net Pay. In particular, the request carries neither categories nor tags, client-applied signed amounts, account snapshots or a calculated total. The server reads the current account and setup, validates the entry and determines all values to write. Currency signs and the computed Net Pay transaction belong to that server operation. Number and Date context goes into Gross Pay Metadata and Pay Date determines the ledger date, as defined in #105. The server also controls the group's placement, ordering and row count.

While `createPaycheck` is pending, disable Submit, the selector, editable inputs and Cancel. This prevents repeated submission within the dialog and keeps the submitted values available for review. The form handles each outcome using the existing Add Income Source status and button conventions.

| Outcome                                                            | Dialog behavior                                                                                                                                                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Owner cancels before submission                                    | Close the dialog. No data has been written.                                                                                                                                                             |
| Client-side validation fails                                       | Display the specific validation message, preserve the inputs and allow correction.                                                                                                                      |
| Server returns `failed`                                            | Display its message, retain the inputs and restore controls. For a potentially incomplete save, the message identifies the affected mapped sheet and intended rows when known and directs review first. |
| Submission request loses its reply or invokes the failure callback | Report that the paycheck may be incomplete and direct the owner to review Transactions before submitting again. Restore controls with all entered values present.                                       |
| Server returns `created`                                           | Display the confirmation message and `inserted` row count. Keep the form available for review in a completed state with entry controls and Submit disabled. Offer Close in place of Cancel.             |

The submission failure callback cannot determine whether the server finished writing, so it uses incomplete-operation guidance even if the reported transport error appears to be a connection problem. Keep the save result visible in the dialog status area while the owner reviews or corrects values. Present field and live Net Pay errors near the relevant controls so recalculating the preview does not remove the review guidance. There is no automatic resubmission. The server's successful write calls and final `SpreadsheetApp.flush()` remain the completion boundary. Close uses the existing `google.script.host.close()` dialog mechanism. [Apps Script HTML service communication](https://developers.google.com/apps-script/guides/html/communication).

## Security, privacy and data ownership

The paystub values are entered in the owner's container-bound Apps Script dialog and sent to that script's existing save function. Financial data stays within the existing spreadsheet workflow. The options response includes only Account IDs and display labels, while the setup response provides the fields needed for entry. Account numbers, categories and tags are obtained by the server when needed to construct transactions. Use text rendering for all labels and status messages. Keep paystub amounts and account numbers out of new logs and service failure messages. Continue to use the existing workbook authorization and server-side literal-value handling for data written into Sheets.

## Review decisions

The proposed choices for this story are the dialog layout, formatting editable currency values on blur, serializing source loads through the disabled selector, using local preview functions with agreement tests, and showing confirmed completion with a Close action consistent with Add Income Source. These details support the issue and the existing feature and server designs. No material requirements questions remain open.

## Validation considerations

Use the project's test-first convention to exercise behavior in a colocated dialog spec, update the relevant menu and server integration specs, and run the full suite. Cover the following outcomes.

- The Income submenu invokes Enter Paycheck before Add Income Source and the modal opens through the initialization prerequisite.
- Loading, selecting, switching and failing to load a source update the actual controls and prevent premature submission. An empty account list explains how to add a source. A reordered setup with Net Pay in another position displays Net Pay first, renders editable fields in setup order, and gives each field the configured kind and requirement. Changing accounts replaces all entered values. Duplicate ordinary line-item labels retain separate row associations.
- Enter equivalent deduction representations through input and blur events and check that each produces the same formatted magnitude and live Net Pay. Include grouping, decimal cents, explicit zero and input correction. Test a blank optional field, invalid entered optional amounts, missing required fields, invalid dates and invalid Pay Period values. Check that non-currency inputs have no effect on the total. Include additional earnings and deductions and a Net Pay definition positioned ahead of some of those fields.
- Exercise the client and actual server parsing and calculation behavior with the same accepted and rejected currency inputs, exact-cent arithmetic (for example, 0.30 less 0.10 and 0.20), safe integer limits, zero take-home and a negative remainder. Verify the valid preview agrees with the magnitude of the saved Net Pay row. Negative take-home prevents the client request, and the server independently rejects a negative remainder before writing.
- Submit from the dialog and inspect the actual request and controls. Only the selected ID and strings associated with editable setup rows are sent. Failed results, including potentially incomplete writes, and a lost response retain inputs and show the appropriate message. Confirmed success displays the count and disables further saves. Cancellation and repeated Submit events while a save is pending cause no additional writes.

For end-to-end verification, use a clean test workbook with synthetic paystub and receiving account data. This exercises the complete feature across its dependent stories.

1. Create an income source, customize its setup by hiding some default required deductions and adding a visible earning or optional deduction, and select it in Enter Paycheck. Confirm the custom fields and order, stripe presentation, required indicators, income and deduction text colors, and neutral computed Net Pay while entering data.
2. Enter a paystub with a known take-home amount, verify the preview, and submit it. Confirm the success count matches the number of entered Currency rows plus Net Pay.
3. Review the new group in Transactions and filter the Transaction Tracker by source account and pay date. Confirm the gross earnings, deduction amounts, Net Pay outflow, categories, tags, paystub Metadata and zero total. Check the order and that the ordinary monetary rows have distinct transaction IDs and empty Transfer IDs.
4. Record the actual receiving deposit separately using the existing Add Manual Transaction workflow and receiving bank account. Confirm this yields a separate positive bank transaction, independent of the zero-sum Paycheck group, and that saving the paystub itself created no receiving deposit, matched transfer or balance history entry.

This verification completes the acceptance criteria in issue #106 alongside the automated dialog behavior tests and the full test suite.
