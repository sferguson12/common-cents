# Record detailed paycheck transactions as a group

**Status** — Proposal requiring human review and approval before implementation.

**Related issue** — [#105 — Record detailed paycheck transactions as a group](https://github.com/sferguson12/common-cents/issues/105), part of [epic #95](https://github.com/sferguson12/common-cents/issues/95).

## Objective and scope

Record one paystub in one server request. The owner can review the earnings, deductions and take-home pay in Transactions using the existing Transaction Tracker. Every monetary row uses the selected income source's Paycheck account, and the total of the rows created for that paystub is zero.

This story implements the server portion of the [paycheck feature design](0096-paycheck-entry-and-deduction-tracking.md). It depends on [#103 — Paycheck accounts and Payor eligibility](0103-paycheck-accounts-and-payor-eligibility.md), [#104 — Paycheck Setup and categories](0104-paycheck-setup-and-categories.md), and [#107 — Add Income Source](0107-add-income-source.md). The current application contains their account type, setup sheet and income source creation capability. The entry dialog and its live preview belong to [#106](https://github.com/sferguson12/common-cents/issues/106).

The complete workflow starts with an established income source and its customized Paycheck Setup rows.

1. The dialog asks the server for available income sources and presents their account names and employers. Selecting an account requests its visible setup fields using Account ID.
2. The owner enters the paystub values and submits the selected Account ID and editable field values. The server reads the selected account and its setup again, validates the entries, and calculates Net Pay.
3. The server constructs all the new transaction rows and inserts them as one contiguous block in the Transactions sheet, in date order relative to existing transactions and setup order within the block.
4. A successful save reports the number of rows created. The owner can review the recorded paycheck in the existing transaction views. The actual deposit and any contributions received by other accounts are recorded separately through the established transaction workflows.

## Established requirements and constraints

Issue #105 and the epic establish the following behavior.

- Use visible accounts of Type `Paycheck`, and associate their setup rows and submitted transactions by the stable Account ID. Use the configured shown fields in sheet order.
- Validate required entries and their configured kinds. Hidden fields contribute neither required inputs nor transaction or metadata values. Blank optional fields are omitted, and explicit monetary zeros are recorded.
- Apply the direction from Paycheck Setup Type. Calculate in integer cents, excluding Net Pay itself, and reject a negative take-home amount before writing. Save Net Pay as a negative outflow, or numeric zero when the remainder is zero.
- Write a single contiguous group through shared manual transaction insertion behavior. Preserve neighboring rows, their order and unmapped owner data.
- Store entered Number and Date context only in the Gross Pay row's Metadata. Use the existing Transactions schema, including an individual new Transaction ID for every row.
- Record paystub details with Source `Manual`, empty Transfer IDs and no matching flag. The operation creates no receiving-account transaction or balance history record.
- Prepare the whole transaction group before writing. Treat successful writes and a final `SpreadsheetApp.flush()` as completion. Return only `created` or `failed`. Distinguish failures before writing from potentially incomplete writes in the failure message, as clarified by the owner.
- Preserve existing manual deposit, withdrawal and paired-transfer behavior.

The account and setup definitions from the dependent stories supply the needed information. Paycheck Setup's Source and Name are formula-derived labels. Its additional Note column is for the owner's configuration notes, so the transaction Note remains blank as specified in the epic. The entry operation uses the configured labels and categories, including any owner-defined earnings or deductions. It has no dependency on the set of default deductions seeded by Add Income Source.

The following sections propose the server contracts and implementation boundaries for these requirements.

## Read income sources and setup

Add the paycheck entry server operations in `PaycheckEntry.ts` under `src/apps-script/server/`, using the existing global Apps Script function conventions. The future HTML dialog calls them through `google.script.run`, the asynchronous interface for sending requests to the container-bound script. The read operations return strings, booleans, numbers and arrays or objects of these types, which the interface supports. Date inputs will use calendar strings because the interface cannot transfer JavaScript Date objects. [Apps Script dialog communication](https://developers.google.com/apps-script/guides/html/communication).

### Available accounts

Provide `getPaycheckEntryOptions()` with the following response.

```ts
type PaycheckEntryOptions = {
  accounts: Array<{ id: string; label: string }>;
};
```

Resolve Accounts through `resolveTabLayout_`, using the logical fields `accountId`, `name`, `institution`, `type` and `visibility`. Tab Layout maps logical identifiers to actual tab names and column positions. Select rows with `type` equal to `Paycheck`, `visibility` equal to `Show`, and a nonblank Account ID and name. Follow the existing manual account-choice convention for the label, such as `Paycheck — Example Employer`, ordered by account name and then employer. Return an empty list when there are no choices. The Add Income Source workflow already creates distinct employer and account name pairs. Account numbers stay on the server.

Account eligibility is specific to paycheck entry. The Managed catalog flag established by #103 governs ordinary account management operations. Paycheck entry includes eligible Paycheck accounts irrespective of that flag or the catalog's Class value.

### Selected account's fields

Provide `getPaycheckSetup(accountId: string): PaycheckSetupField[]`.

```ts
type PaycheckSetupField = {
  setupRow: number;
  lineItem: string;
  type: "" | "Income" | "Deduction";
  valueType: "Number" | "Date" | "Currency";
  required: boolean;
};
```

Resolve the selected Accounts record by its ID and apply the available-account eligibility rule. Resolve `paycheck-setup` via Tab Layout with the mapped `accountId`, `lineItem`, `type`, `value`, `required` and `visibility` fields. Traverse data rows from row 2 in physical sheet order and select those with the matching Account ID. Include each `Show` row in the response, including the computed Net Pay definition. Supply its absolute sheet row number as `setupRow`, so the later submission can identify a field even if two ordinary line items share a label. Other accounts' setup values are outside this operation's scope. The client needs neither category nor tags to render the form.

Use the same setup interpretation for both loading and saving. The epic defines three reserved line item names, matched exactly within the selected account's setup. A usable configuration has one definition of each.

| Line Item | Required definition               | Use                                                      |
| --------- | --------------------------------- | -------------------------------------------------------- |
| Pay Date  | Shown, required, Date, blank Type | Date of every saved transaction                          |
| Gross Pay | Shown, required, Currency, Income | Gross earnings and the row that stores metadata          |
| Net Pay   | Shown, Currency, Deduction        | Computed amount and its configured position in the group |

Net Pay's Required checkbox does not require an entered value. The named role tells the eventual client to display the computed control separately at the top, regardless of physical setup order. Other shown fields use their configured value kind and direction, with a blank Type for informational fields. Require the information needed to describe each shown field in the response, including its label, supported Value kind, corresponding Type and Required boolean. If a required role is missing, repeated or unusable, report which definition prevents entry. This is a prerequisite for generating the intended paycheck records. Hidden ordinary fields require no entry validation.

Read-only calls can use the existing dialog failure handler for missing mappings, an unavailable account, an unusable required definition or service errors. Keep error messages specific to the information the owner needs to supply. Neither call writes spreadsheet data.

## Validate a paycheck submission

### Request and result

Provide `createPaycheck(input: PaycheckEntryInput): PaycheckEntryResult`.

```ts
type PaycheckEntryInput = {
  accountId: string;
  values: Array<{ setupRow: number; value: string }>;
};

type PaycheckEntryResult =
  | { status: "created"; message: string; inserted: number }
  | { status: "failed"; message: string };
```

The client sends a string for each shown editable field, with an empty string for a blank entry. Net Pay is calculated by the server. The request carries no prepared transaction records, account snapshots, categories, tags or signed totals. An `inserted` count is present only on confirmed success. The two result statuses follow the owner’s clarification. Every unsuccessful submission returns `failed`, with a message that distinguishes a failed preparation from a potentially incomplete write.

Require a nonblank Account ID string and an array of entry objects with an integer sheet row number of at least 2 and a string value. Find the selected eligible account and reread its setup. Resolve the extra Accounts `accountNumber` field and Paycheck Setup `category` and `tags` fields needed for saving. Use the current account's Name, Institution and Account # for all rows. Interpret submitted values by their physical setup row number. Reject ambiguous repeated entry references and references outside the selected account's shown editable fields, including Net Pay. Then iterate the selected setup in its sheet order, checking required values even if the request omitted them. A missing or blank optional entry contributes no value. This uses the current configured fields and does not require a separate saved snapshot of the setup.

### Parse the editable values

Trim surrounding whitespace when interpreting the input. For shown editable fields, a required blank or an invalid nonblank value fails the submission with a message identifying the line item. Required zero is a valid value for kinds that accept zero.

| Value kind | Proposed parsing behavior                                                                                                                                                                                                                                                                                                                                                                                |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Number     | Parse a complete finite decimal number, allowing a sign and exponent where applicable. Pay Period, when configured as Number, must be a positive whole number. Other Number inputs may contain fractions or negative values.                                                                                                                                                                             |
| Date       | Require a real calendar date in `YYYY-MM-DD` form. Reject an impossible date such as `2026-02-30`. Pay Date supplies the ledger date. Keep the other entered dates as calendar strings for Metadata.                                                                                                                                                                                                     |
| Currency   | Accept plain dollars and cents or conventional dollar formatting, with an optional dollar symbol and correctly placed thousands separators. Accept up to two fractional digits, including a leading decimal point such as `.50`. Deduction inputs may use an unsigned magnitude, a leading minus, or parentheses. Income inputs accept nonnegative amounts. Validate the entire input before conversion. |

For example, `125`, `125.00`, `-125.00` and `($125.00)` all represent a magnitude of 12,500 cents for a Deduction. `1,234.56` and `$1,234.56` both represent 123,456 cents for Income. Reject extra fractional digits, malformed grouping, unbalanced parentheses and trailing text. An income written as a negative amount or with deduction parentheses fails validation.

Convert Currency directly from validated dollar and fraction digits to whole cents, padding one fractional digit with a zero. Use signed integer cents throughout parsing and summation. Reject an amount or running total outside JavaScript’s safe integer range to preserve exact cent arithmetic. Apply a positive sign for Income and a negative sign for Deduction, independent of the category's Type. Convert to numeric dollars only when constructing the Transactions Amount cells. Keep these paycheck parsing and calculation rules separate from the existing manual transaction amount parser, which serves a positive nonzero input workflow. The future dialog in #106 will follow the same rules for its preview.

Use the current workbook's time zone for ledger dates. Validate calendar dates before converting Pay Date with `Utilities.parseDate`. The shared manual row creation behavior already derives the first of the month, the Sunday on or before the transaction date, and the calendar date of the submission in that time zone. [Apps Script Utilities](https://developers.google.com/apps-script/reference/utilities/utilities).

### Calculate Net Pay

Sum the signed cents of every shown, entered Currency input, excluding Net Pay. This includes any additional configured earnings or deductions. Number and Date fields only supply context, and hidden fields and optional blanks contribute nothing. If the remainder is negative, return a `failed` result with the epic's message **“Deductions exceed income. Check the paycheck amounts.”** before any write.

For a nonnegative remainder, add the computed Net Pay row with Amount equal to the negative of that remainder in dollars. Use numeric zero if the remainder is zero. For example, gross earnings of $1,000.50 plus additional income of $25, less $200.25 tax and $100 in benefits, result in Net Pay of $725.25. The corresponding ledger amounts are +$1,000.50, +$25, −$200.25, −$100 and −$725.25, summing to zero.

Before preparing the transaction group, require a nonblank configured category for each monetary row to be written, including Gross Pay, any explicit zero amounts and Net Pay. Copy the configured category and tags as text. Paycheck Setup already supplies a category dropdown with the workbook's editable category convention. The entry operation uses those configured values without restricting them to visible categories or inspecting the category catalog's Type. Category Type describes classification, while Paycheck Setup Type supplies direction. Number and Date entries require no category.

## Construct the transaction group

Generate one row for each shown and entered Currency item plus the calculated Net Pay row. Use the rows' order in Paycheck Setup for the selected Account ID, including Net Pay at its configured position. All informational entries contribute context only.

Use the existing Transactions logical fields as follows.

| Fields                                                                      | Value                                                                                                                                         |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `date`, `month`, `week`, `dateAdded`                                        | Pay Date, first day of its month, Sunday on or before it, and current workbook-local calendar date, respectively, as native spreadsheet dates |
| `description`, `fullDescription`                                            | `{Institution} - {Line Item}`, using the current Accounts Institution and setup label, including `Net Pay`                                    |
| `category`, `tags`                                                          | Values from the corresponding setup row, with blank tags if unspecified                                                                       |
| `amount`                                                                    | Signed numeric dollars, with computed Net Pay representing the outflow                                                                        |
| `accountId`, `account`, `accountNumber`, `institution`                      | Selected Account ID and current account snapshot from Accounts, preserving the account number as text                                         |
| `transactionId`                                                             | A new UUID per transaction using `Utilities.getUuid()`                                                                                        |
| `source`                                                                    | `Manual`                                                                                                                                      |
| `metadata`                                                                  | Paystub context JSON on Gross Pay, blank on the others                                                                                        |
| `note`, `checkNumber`, `sourceTransactionId`, `statementDate`, `transferId` | Blank                                                                                                                                         |

Each row has the same account and Pay Date. The contiguous block gives the requested grouping. The transaction schema requires no new group identifier. Categories such as Net Pay and retirement contributions can have category Type Transfer. Their rows remain individual paystub records with blank Transfer ID, and no paired transfer creation or matching flag is invoked. Receiving account transactions are separate records.

### Gross Pay Metadata

Use the existing JSON Metadata column with the epic's structure. Include every shown and entered Number or Date field except Pay Date, in setup order. Each record contains the configured line item label, its Value kind, and its typed value. JSON numbers store Number values and calendar strings store Date values.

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

Represent the `fields` members as a discriminated union of Number with `value: number` and Date with `value: string`. Store the serialized object only in the Gross Pay transaction, even when the setup places Gross Pay in the middle of the block. Omit blank optional and hidden context entries, preserve entered numeric zero, and use an empty `fields` array if there is no entered context beyond Pay Date. The existing matching code recognizes flagged manual transactions through the `flaggedForMatching` property. This metadata has only the `paycheck` property.

## Share manual transaction creation and insertion

`ManualTransactionEntry.ts` already builds fully populated manual transaction rows, finds the date insertion point and writes disjoint groups of mapped columns. `shared/TransactionRows.ts` provides the physical row insertion helper used by manual entry and other transaction writers.

Extract the common manual row representation, calendar date derivation, account snapshot fields, provenance and per-row Transaction ID generation into a shared server helper. Keep manual form validation, matching flag selection, check handling and paired-transfer construction in the existing manual entry operation. Both callers can supply their already determined signed numeric amounts, descriptions, categories, tags, metadata and transfer information. The common row construction accepts zero and signed amounts, as required by the paycheck operation.

Extract the existing manual insertion placement and mapped range writing into the shared manual transaction capability. Both entry operations pass their complete, ordered array of rows and use the same insertion flow.

1. Resolve all required Transactions mappings through `resolveTabLayout_` and prepare the mapped column groups and value matrices for the entire batch. Use `literalValue_` on text cells, as in the existing manual writer. Keep date and amount cells typed as dates and numbers.
2. Find the insertion row by reading the mapped Date column in chunks, starting at row 2. Use the first existing date equal to or older than Pay Date. Preserve the established handling of native dates, parseable text dates and blank cells. If there is no such date, insert after the last used row. The same-date rule puts the new group before existing same-date entries.
3. Insert as many full, consecutive sheet rows as the group needs using `insertTransactionRows_`. Preserve its existing formatting and data validation behavior at the top of Transactions. Inserting physical rows shifts existing transactions and neighboring owner data intact, and works when the sheet has exhausted its allocated blank rows.
4. Write the prepared batch into the inserted rows. Group adjacent mapped columns into rectangular `setValues` ranges and leave unmapped columns outside those ranges. All rows of the group are written in their prepared order. Google Sheets supports inserting multiple rows at once and writing a matrix of values to a range. [Apps Script Sheet row insertion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#insertRowsBefore(Integer,Integer)>). [Apps Script Range value writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>).

Resolve the target tab, date position, row count and complete write matrices before invoking the first mutating service call. This allows the paycheck operation to distinguish preparation failures from failures during insertion and subsequent writes. Preserve the existing ordinary manual entry contract, date ordering, matching flag behavior and incoming-row-first order of a paired transfer. CSV and Plaid retain their existing import-specific placement and row construction behavior and their use of the lower-level insertion helper.

This extraction reuses the behavior that both entry workflows need. Calling `createManualTransaction` repeatedly would apply manual-only amount validation and separate insertion requests to a single paystub, reversing the order of same-date insertions and losing the requested group preparation and shared failure outcome.

## Operation outcomes

The paycheck server owns the result of the multi-step save. Track whether the first mutating call has been attempted. After the shared insertion and all mapped writes succeed, call `SpreadsheetApp.flush()` and return the confirmed count. The flush applies pending spreadsheet updates. [Apps Script SpreadsheetApp.flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>).

| Situation                                                                                                                            | Result                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invalid or missing inputs, unavailable account or necessary setup, missing mapping, negative remainder, or other preparation failure | `failed`, with the problem described. No transaction data or rows have been changed.                                                                                                                 |
| All insertion, formatting, validation and value write calls complete, including the final flush                                      | `created`, with a message such as “Paycheck added.” and `inserted` equal to the number of rows in the prepared group.                                                                                |
| Failure once row insertion has been attempted, through completion of the flush                                                       | `failed`. Explain that the paycheck may be incomplete. Identify the mapped Transactions sheet name and the intended row range when known, and direct the owner to review it before submitting again. |

The group save has multiple service calls, so a failure during the write may leave inserted rows or partial values. Return `failed` with an incomplete-operation message even when the first row insertion call itself throws. A transport failure after submission, including a lost reply, requires the future client to show incomplete-operation guidance because it cannot determine the write outcome. The #106 dialog will keep the entered values available for correction or review. Successful service calls and the required flush define completion. There is no readback, automatic replay, rollback or duplicate-paystub detection.

## Data ownership and protection

The server reads and writes only the owner's workbook through its bound Apps Script. Transaction data includes salary, benefits and account details, so keep the operation within the existing spreadsheet permissions. No extra authorization scope or external service is needed, and paystub details do not travel to Plaid or Cloud Run.

Use the shared literal text handling for descriptions, categories, tags, and account text. Spreadsheet value setters can interpret strings beginning with `=` as formulas, so preserve these as cell text. Keep paystub values and account numbers out of diagnostics and logs. The existing eligibility and mapped range behavior protect unrelated records. One owner operates one workbook session, and the operation uses the current selected account and setup without additional coordination mechanisms.

## Decisions for review

The proposed server contracts follow the existing dialog call pattern and the epic's Account ID and setup-row association. They supply the future dialog with only its required field information and keep transaction creation under the server's control. The current mapped schema supports the complete feature. The general manual transaction insertion path provides placement and preservation of neighboring owner rows, while the paycheck-specific preparation supplies the distinct arithmetic and metadata. The failure message distinguishes a potentially incomplete group from a validation rejection.

The owner confirmed the same two-status result convention as Add Income Source in #107. The `failed` result covers validation failures, preparation failures and write failures. The parsing details and operation contracts described here are proposed for approval. No material requirements questions remain open.

## Validation considerations

Follow the project's test-first convention and add colocated behavioral tests for the new server operations and shared manual behavior. Exercise real operation inputs and simulated spreadsheet effects, including the following cases.

- Account options return shown Paycheck accounts with distinguishable names, excluding hidden and other account types. Setup reads use the selected Account ID, physical row numbers and sheet order, including custom items, excluding hidden rows and other accounts' rows. Show that renamed tabs and reordered mapped columns work, and that formula-derived labels are unnecessary for entry.
- Submit against unavailable or ineligible accounts, missing required definitions, required blanks, invalid dates, invalid numbers or currency, absent categories on recorded monetary rows, and malformed submitted references. Confirm rejection before row insertion or data writes. Exercise required hidden rows and blank optional inputs to establish that they do not prevent entry.
- Exercise gross income plus custom income and deductions, the supported currency formats, rejection of fractional cents, explicit zero, exact zero take-home and negative calculated take-home. Assert the signed saved amounts and zero sum in cents, including computed Net Pay at its configured position. Confirm a negative remainder returns the specified validation message.
- Verify snapshots from the selected Accounts row, preserved account number text, descriptions, categories and tags from configuration, each distinct Transaction ID, Manual source, workbook-local Date Added, and Month and Week for Pay Date across calendar boundaries. Confirm no matching flags, paired transfer, receiving-account entry or balance-history write.
- Verify Gross Pay Metadata for the default context and additional configured Number and Date fields, including zero, omitted blanks and hidden fields. Verify all other rows have empty Metadata.
- Exercise shared insertion in an empty sheet, at the top for a newer Pay Date, before same-date entries, between date groups and after existing rows. Confirm contiguous placement, setup order, retention of existing row values and notes, preservation of unmapped owner data, and existing formatting and validation handling. Confirm the group can be inserted when no allocated blank rows remain.
- Exercise failures before insertion, during row insertion, during a mapped value write and at flush. Confirm each failure returns `failed`, with a message distinguishing preparation failures from potentially incomplete writes and identifying the intended sheet and row range for the latter. Confirm the operation returns `created` only after flush returns. Verify no later write or automatic retry following an error.
- Run the existing manual transaction behavioral specs for withdrawals, deposits and transfers, including positive-only amount validation, signed amounts, same-date placement, transfer ordering and linkage, matching metadata and literal text. Run `npm run typecheck:apps-script`, `npm run lint` and `npm test` after implementation.

The end-to-end dialog interaction, live preview agreement and review of the resulting paycheck through Transaction Tracker belong to #106's integration validation.
