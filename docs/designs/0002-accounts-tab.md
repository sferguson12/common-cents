# Accounts tab structure and column purposes

**Status:** Proposal requiring human review and approval before implementation.

**Related issue:** [#11 — Design the Accounts tab](https://github.com/sferguson12/common-cents/issues/11)

## Objective and scope

Document the structure of the `Accounts` sheet, the purpose of its columns, and its relationship to transaction account fields. This design describes what account information belongs in the registry and what that information means.

It does not describe how accounts are entered or maintained, or how external accounts are linked or synchronized. Plaid integration and manual account maintenance require separate design work. Balances, synchronization history, and account-type-specific financial configuration belong outside this registry.

The approved Accounts structure and declarative column requirements are inputs to the `Accounts` tab definition in the JSON workbook configuration described by the [spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md). Unresolved schema or configuration details remain open; this design does not define account-population workflows to fill them.

## Requirements and related designs

The initial Accounts schema has the 15 columns listed below. `Account ID` is the stable internal identity of an account, independent of its name and external provider identity. `Source` uses the same values as `Transactions.Source` (`Manual`, `Plaid`, or `CSV`) to identify the method used for that account's transaction data. `Source Connection ID` and `Source Account ID` identify the provider connection and account within that connection when applicable. `Type`, `Class`, and `Group` have distinct meanings.

The [Transactions design](0001-transactions-tab.md) defines `Account ID`, `Account`, `Account #`, and `Institution` on each transaction. Its display fields represent snapshots associated with the transaction; the stable relationship is `Account ID`. The [Tab Layout design](0005-tab-layout-tab.md) defines the logical reference contract. The Accounts JSON definition owns its logical column identifiers and displayed headers; bootstrap derives the mapping rows from it. Spreadsheet formulas use `COLUMN_REF`; Apps Script resolves fields through the fixed Tab Layout mapping table.

## Proposed sheet structure

Use one `Accounts` sheet as the canonical account registry, with headers in row 1 and one account per data row beginning at row 2. The initial column order below is a readable presentation order, not the identity of a field. Resolve mapped fields by logical IDs through the [Tab Layout design](0005-tab-layout-tab.md); do not make physical column letters or displayed headers into logical identifiers.

| Initial order | Column               | Purpose and meaning                                                                                                                                                                                                                                                   |
| ------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1             | Name                 | Human-readable account name. Names need not be unique and are not account identity.                                                                                                                                                                                   |
| 2             | Account #            | Optional account-number text. Plaid-provided values are expected to be masked as returned for display; manual entry may contain any user-provided value, including an unmasked number. The application does not enforce masking.                                      |
| 3             | Account ID           | Stable, unique internal identifier for the account. It remains the same when account details or external associations change.                                                                                                                                         |
| 4             | Institution          | Optional human-readable financial institution name. It is descriptive, not account identity.                                                                                                                                                                          |
| 5             | Source               | Select `Manual` for manually entered transaction data, `Plaid` for Plaid-synced data, or `CSV` for transactions imported from a provider's CSV file. Uses the same values and meaning as `Transactions.Source`.                                                       |
| 6             | Type                 | User-defined description of the kind of financial account, such as checking, savings, IRA, 401(k), credit card, or loan. It has no fixed allowed-value list, enum validation, or application logic.                                                                   |
| 7             | Class                | User-selected classification of the account as `Asset` or `Liability`. Bootstrap does not set a default or infer it from Type.                                                                                                                                        |
| 8             | Group                | Optional user-defined text grouping of accounts for organization or reporting. It has no enum or list validation and no application logic.                                                                                                                            |
| 9             | Visibility           | `Show` or `Hide` presentation setting for the account.                                                                                                                                                                                                                |
| 10            | Source Connection ID | Optional identifier for the provider connection associated with the account, such as a Plaid Item ID. For CSV imports, this may identify a persistent import profile when one exists; otherwise it is blank. It is not the source name (`Manual`, `Plaid`, or `CSV`). |
| 11            | Source Account ID    | Optional account identifier from the provider connection, such as a Plaid account ID. It is distinct from the internal `Account ID`.                                                                                                                                  |
| 12            | Closed Date          | Optional calendar date representing when the account closed. An empty value represents an account with no recorded closure date.                                                                                                                                      |
| 13            | Date Added           | Calendar date associated with the account's addition to the Common Cents registry.                                                                                                                                                                                    |
| 14            | Note                 | Optional explanatory text about the account.                                                                                                                                                                                                                          |
| 15            | Metadata             | Optional JSON text for defined supplemental account attributes that do not belong in the canonical columns. It is not a place for balances or synchronization history.                                                                                                |

Names and institution labels are descriptive fields, not identifiers. Store account IDs and Account # values as text so their meaning is not tied to numeric formatting. Plaid values are expected to contain the provider's masked display value; manually maintained values are stored as supplied by the user and are not guaranteed to be masked. `Closed Date` and `Date Added` represent calendar dates, not times of day. When metadata is used, its fields need defined meaning and ownership.

`Source` is distinct from `Type`: `Source` uses the same `Manual`, `Plaid`, and `CSV` values as `Transactions.Source`, while `Type` is user-defined account-kind text. `Class` remains a separate user-selected `Asset` or `Liability` value.

`Source` records the transaction-data method associated with the account; each transaction's `Transactions.Source` records that transaction's own provenance. For a manually created account, the initial value is `Manual`. A Plaid connection ID identifies the Plaid Item, while `Source Account ID` identifies the particular account under that connection. A CSV connection ID is only populated when a persistent import profile has an identifier. Valuation history and balance reporting remain outside the Accounts registry.

## Account identity and transaction relationship

`Account ID` is the stable internal reference to an account. It is independent of Name, Account #, Institution, Source, Source Connection ID, and Source Account ID. The external connection/account identifiers do not replace or define internal identity. Their uniqueness scope remains unresolved; it is not settled by this account schema.

| Accounts field | Transactions field | Meaning of the relationship                                                    |
| -------------- | ------------------ | ------------------------------------------------------------------------------ |
| Account ID     | Account ID         | Stable relationship between a transaction and its account.                     |
| Name           | Account            | Readable account-name context for the transaction.                             |
| Account #      | Account #          | Account-number display context, which may be provider-masked or user-supplied. |
| Institution    | Institution        | Readable financial-institution context.                                        |

The transaction display fields are snapshots associated with a transaction, while `Account ID` is the durable account relationship. Changes to current account details do not change the meaning of the transaction's stored display context. This model does not keep a separate history of account-name, account-number, or institution changes.

## Data outside the Accounts registry

The registry describes account identity and current descriptive/classification details. It does not contain:

- Opening or historical balances, which belong to balance history.
- Current balances, which belong to balance reporting.
- Credit limits, interest rates, or other account-type-specific financial configuration.
- A last-synchronized value or provider synchronization history.

These boundaries keep the account registry focused on account information and leave balance, reporting, and provider concerns to their respective designs.

## Assumptions and open decisions

- The 15 columns above are the initial schema. The design adds no speculative provider, balance, or lifecycle columns.
- `Source` is selected from `Manual`, `Plaid`, and `CSV`, with list validation, using the same values as `Transactions.Source`.
- `Source Connection ID` and `Source Account ID` are optional provider identifiers. Plaid's connection identifier is its Item ID; the account identifier is the Plaid account ID. CSV may have a persistent import-profile identifier; it is blank when no such profile exists.
- `Type` and `Group` are user-defined text and receive no enum/list validation or application logic.
- `Class` is selected by the user as `Asset` or `Liability`; bootstrap applies no default and does not infer it from Type. Any Plaid-derived Class suggestion flow is outside this design.
- The uniqueness scope and lifecycle semantics for the optional external identity pair remain unresolved and belong to a later provider-integration design.
- How account details are manually maintained and how external accounts are linked or synchronized are out of scope here.

This proposal focuses on account content, field meaning, and rationale. It does not specify registration, editing, provider-linking, synchronization, validation, or data-population procedures.
