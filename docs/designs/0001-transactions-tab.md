# Transactions tab structure and column purposes

**Status:** Proposal requiring human review and approval before implementation.

**Related issue:** [#1 — Design the Transactions tab](https://github.com/sferguson12/common-cents/issues/1)

## Objective and scope

Document the structure of the `Transactions` sheet and the purpose of each column. The workbook starts with a blank Transactions sheet: this design specifies headers and field meanings, not sample transactions or source records. Manual entry may include a future-dated transaction flagged for matching; Plaid and CSV imports still contain posted transactions. The matching workflow is documented in [Match manual transactions](0017-match-manual-transactions.md).

This design defines transaction sources and limits matching candidates to manually entered transactions. Manual entries may be future dated and can be flagged for matching in Metadata. Plaid and CSV imports supply posted transactions and retain their existing behavior. Matching rules and the separate review activity are documented in [Match manual transactions](0017-match-manual-transactions.md).

The approved Transactions structure and declarative column requirements are inputs to the `Transactions` tab definition in the JSON workbook configuration described by the [spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md). Unresolved schema or configuration details remain open; this document does not supply them by inventing a population workflow.

## Requirements and related designs

The initial Transactions schema has the 22 columns listed below. Plaid and CSV imports supply posted transactions; a manual row may have a future date for a planned bill and be flagged for later matching. An internal `Transaction ID` is distinct from external identity. `Statement Date` describes statement reconciliation, and two transaction rows may share a `Transfer ID` to represent the two sides of a transfer.

Use the [Settings tab design](0004-settings-tab.md) for how the `Hourly Rate` is configured and consumed by `Hours`. Use the [Categories tab design](0003-categories-tab.md) for category names and their relationship to `Transactions.Category`.

The [Tab Layout design](0005-tab-layout-tab.md) defines the location contract. The Transactions JSON definition owns its stable logical column identifiers and displayed header labels; bootstrap derives its Tab Layout rows from that definition. Apps Script resolves fields by logical ID through Tab Layout's fixed mapping table. Spreadsheet formulas use `COLUMN_REF`. Neither uses hardcoded data-column positions or displayed header labels as identifiers.

## Proposed sheet structure

Use one `Transactions` sheet as the canonical ledger, with headers in row 1 and transaction rows beginning at row 2. Keep one transaction per row. The initial column order below is a readable presentation order; it is not the identity of a field. The workbook begins without transaction rows.

### Header contract and logical references

The header labels in the table are the initial physical labels for the `Transactions` columns. Each column also has a stable logical identifier, distinct from its displayed header and physical position. The Transactions definition supplies both identifiers and headers; bootstrap uses them to add corresponding Tab Layout rows. Apps Script callers resolve fields from those mappings; spreadsheet formulas use `COLUMN_REF("transactions", columnId)`. Column reordering and supported physical renames follow the [Tab Layout design](0005-tab-layout-tab.md).

| Initial order | Column                | Purpose and meaning                                                                                                                                                                                                            |
| ------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1             | Date                  | Calendar date of the financial event. This is distinct from when the row was added.                                                                                                                                            |
| 2             | Description           | Concise, human-readable description of the transaction.                                                                                                                                                                        |
| 3             | Note                  | Additional explanatory text associated with the transaction.                                                                                                                                                                   |
| 4             | Category              | Optional category name. Its meaning and available names are defined by the Categories design.                                                                                                                                  |
| 5             | Amount                | Signed numeric amount in dollars. For asset accounts, debits are negative and credits positive. For liability accounts, charges are negative and payments positive.                                                            |
| 6             | Tags                  | Optional labels that support organizing or filtering transactions. Multiple tags are stored as comma-delimited values.                                                                                                         |
| 7             | Hours                 | Numeric hour value associated with the transaction and the current `Hourly Rate` in Settings. Calculation and refresh behavior are deferred to [issue #16](https://github.com/sferguson12/common-cents/issues/16).             |
| 8             | Account               | Readable account name associated with the transaction.                                                                                                                                                                         |
| 9             | Account #             | Account number copied from the associated account as stored, for readable account context. It may be masked or unmasked.                                                                                                       |
| 10            | Account ID            | Stable internal identifier of the associated account.                                                                                                                                                                          |
| 11            | Transaction ID        | Stable internal identity of this transaction row, independent of its position and external identity.                                                                                                                           |
| 12            | Source                | Current provenance of the transaction: `Manual` for a manually entered transaction, `Plaid` for a Plaid import, or `CSV` for a CSV import.                                                                                     |
| 13            | Source Transaction ID | External transaction identifier, when applicable; blank for manual entries before matching.                                                                                                                                    |
| 14            | Institution           | Readable name of the financial institution associated with the account.                                                                                                                                                        |
| 15            | Month                 | Calendar month used to group or report the transaction by `Date`, represented by that month's first day.                                                                                                                       |
| 16            | Week                  | Calendar week used to group or report the transaction by `Date`; weeks begin on Sunday.                                                                                                                                        |
| 17            | Check Number          | Check number associated with the transaction, when applicable. It is text so leading zeros can be retained.                                                                                                                    |
| 18            | Full Description      | Longer or more detailed description associated with the transaction, distinct from the concise `Description`.                                                                                                                  |
| 19            | Statement Date        | Ending date of the statement against which the transaction is reconciled. An empty value means no statement date is recorded.                                                                                                  |
| 20            | Transfer ID           | Shared identifier linking the two separate transaction rows that represent a transfer. Each row keeps its own `Transaction ID`.                                                                                                |
| 21            | Metadata              | Optional JSON structure for mutable workflow state and other defined supplemental attributes. Manual transaction matching uses `flaggedForMatching` and `rejectedTransactionIds` as described in the matching workflow design. |
| 22            | Date Added            | Calendar date associated with the transaction's addition to the ledger, distinct from the event date in `Date`.                                                                                                                |

## Field representation and relationships

Dates represent calendar dates, not times of day. `Date`, `Month`, `Week`, `Statement Date`, and `Date Added` should use native spreadsheet date values. `Amount` and `Hours` are numeric values. Identifiers, account numbers, and check numbers are text so their meaning does not depend on numeric formatting or leading zeros. Other descriptive fields are text.

`Month` and `Week` describe calendar periods derived from `Date`; Month uses the first day of its calendar month, and Week uses the Sunday on or before the date. Their purpose is to support period grouping and reporting.

`Transaction ID` identifies the internal ledger row. Current source values include `Manual`, `Plaid`, and `CSV`; matching treats any source other than `Manual` as a possible counterpart source. A manual entry has no external transaction identifier and leaves `Source Transaction ID` blank. Imported transactions may retain an external identifier in `Source Transaction ID`; it is separate from the internal `Transaction ID` and account relationship. During import, `(Source, Source Transaction ID)` may be used to detect a previously imported transaction. This pair is not a uniqueness constraint on ledger rows.

Only transactions whose current `Source` is `Manual` and whose Metadata has `flaggedForMatching: true` are eligible for matching. `Source` describes current provenance rather than an immutable record of the original entry method. Future-dated manual entries can represent planned bills; Plaid and CSV imports still supply posted transactions. Eligibility, candidate rules, source transitions, and field preservation are defined in [Match manual transactions](0017-match-manual-transactions.md).

These source names document transaction provenance without imposing a dropdown or allowed-value constraint on the Transactions sheet.

`Statement Date` represents statement reconciliation; no separate reconciliation-status attribute is needed. For imported transactions, `Source` and `Source Transaction ID` represent external transaction identity. Matching state is separate from external identity and belongs in `Metadata`. `Transfer ID` represents membership in a transfer. These attributes do not replace the transaction's own identity or event date.

## Assumptions and open decisions

- The initial schema is the 22 columns above. Imported transactions represent posted transactions. Manual entries can carry a future date and be flagged as planned transactions for the separate matching activity; they do not create a pending status or column.
- `Statement Date` is the reconciliation representation, and `Source` plus `Source Transaction ID` represent external identity when populated. Matching state is stored in `Metadata` as defined in [Match manual transactions](0017-match-manual-transactions.md).
- The initial column order is presentational. Stable logical identifiers and the mapping of logical identifiers to physical headers follow the Tab Layout design.
- How `Hours` is calculated and refreshed is deferred to [issue #16 — Design transaction Hours calculation and refresh behavior](https://github.com/sferguson12/common-cents/issues/16); the `Hourly Rate` setting is defined by the [Settings design](0004-settings-tab.md).
- `Tags` are comma-delimited when multiple values are present. Escaping commas within an individual tag remains undefined.
- Metadata properties beyond its established role for matching state remain open for the matching workflow design.

This proposal documents the sheet's structure and column intent only. Data-entry and data-population behavior, including CSV and Plaid flows, requires separate design work.
