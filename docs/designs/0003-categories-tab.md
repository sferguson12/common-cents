# Categories tab structure and column purposes

**Status:** Proposal requiring human review and approval before implementation. The five-column schema, category lifecycle decisions, and starter set supplied by the user are established design inputs; spreadsheet presentation and implementation remain separate concerns.

**Related issue:** [#12 — Design the Categories tab](https://github.com/sferguson12/common-cents/issues/12)

## Objective and scope

Document the content and purpose of the `Categories` sheet and its relationship to transaction categorization. This proposal describes what a category represents and what its attributes mean. It does not specify how category values are entered, maintained, or presented as choices in the spreadsheet.

The approved Categories structure, declarative column requirements, and compact starter set are inputs to the `Categories` tab definition in the JSON workbook configuration described by the [spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md). Users may customize or delete these default rows after setup.

## Requirements and related designs

The user's Categories Schema establishes these decisions:

- The initial schema has exactly five columns: `Category`, `Group`, `Type`, `Visibility`, and `Note`.
- Category names are user-defined natural keys, unique without regard to case. There is no separate Category ID.
- `Transactions.Category` stores the category name itself, connecting a transaction to its category by name.
- Users may delete categories even when transactions refer to them. The stored transaction text remains; the deleted name no longer identifies a current category.
- Groups are freeform user-defined text, with no separate group registry or identifier.
- Type is `Income`, `Expense`, or `Transfer`. Visibility is `Show` or `Hide`. Type, Group, and Visibility are independent attributes.
- Hiding a category affects its presentation in applicable reports; it does not remove or modify transaction data.
- The schema has no outstanding category-field decisions.

The [Transactions design](0001-transactions-tab.md) defines `Category` as the optional category name on a transaction. The [Accounts design](0002-accounts-tab.md) is a separate registry. The [Tab Layout design](0005-tab-layout-tab.md) defines the logical reference contract. The Categories JSON definition owns its logical column identifiers and displayed headers; bootstrap derives the mapping rows from it. Apps Script resolves fields through Tab Layout's fixed mapping table; spreadsheet formulas use `COLUMN_REF`.

## Proposed sheet structure

Use one `Categories` sheet as the canonical registry, with headers in row 1 and one category per data row beginning at row 2. The column order below is a readable presentation order, not the identity of a field. Resolve mapped fields by logical IDs according to the [Tab Layout design](0005-tab-layout-tab.md); do not make physical column letters or displayed headers into logical identifiers.

| Initial order | Column     | Purpose and meaning                                                                                                           |
| ------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1             | Category   | User-defined category name and natural key. Names are unique without regard to case; the stored spelling is the display name. |
| 2             | Group      | Optional freeform text grouping related categories for report aggregation. It is not a separate registry or identity.         |
| 3             | Type       | Classification of the category as `Income`, `Expense`, or `Transfer`.                                                         |
| 4             | Visibility | `Show` or `Hide` value describing whether the category is shown in applicable reports.                                        |
| 5             | Note       | Optional text describing the intended use or meaning of the category.                                                         |

Category, Group, Type, Visibility, and Note are distinct concepts. A category name identifies the category; Group organizes categories; Type classifies them; Visibility describes their report presentation; Note provides context. None of the latter four values is part of category identity.

## Default starter set

Bootstrap adds the following initial categories to a new workbook. `Note` is blank and `Visibility` is `Show` for every row. The category name is the natural key used to identify each category and avoid duplicates during initialization and additive updates.

| Category          | Group          | Type     |
| ----------------- | -------------- | -------- |
| Paycheck          | Income         | Income   |
| Interest          | Income         | Income   |
| Other Income      | Income         | Income   |
| Housing           | Home           | Expense  |
| Utilities         | Home           | Expense  |
| Groceries         | Food           | Expense  |
| Dining Out        | Food           | Expense  |
| Transportation    | Transportation | Expense  |
| Healthcare        | Health         | Expense  |
| Insurance         | Health         | Expense  |
| Personal Care     | Personal       | Expense  |
| Household         | Home           | Expense  |
| Shopping          | Personal       | Expense  |
| Entertainment     | Lifestyle      | Expense  |
| Travel            | Lifestyle      | Expense  |
| Education         | Lifestyle      | Expense  |
| Childcare         | Family         | Expense  |
| Pets              | Family         | Expense  |
| Gifts & Donations | Family         | Expense  |
| Taxes             | Financial      | Expense  |
| Fees              | Financial      | Expense  |
| Other Expense     | Other          | Expense  |
| Transfer          | Transfers      | Transfer |

## Category identity and transaction relationship

`Transactions.Category` contains the category's name rather than a separate Category ID. The name is the relationship between a transaction and the current category definition. Matching is case-insensitive, while the category's stored spelling supplies its display form.

Category names have no separate identity history or rename mechanism. Deleting a category does not clear or rewrite transaction values that contain its name; those values remain stored but no longer match a current category definition. Reusing the same name makes those values refer to the category with that name again.

Visibility does not affect the meaning of existing transaction values. A hidden category remains a category, and hiding it does not remove, recategorize, or otherwise change transactions. The applicable reports determine how hidden categories appear and contribute to reporting.

## Reporting meaning

Reports may use `Transactions.Category` to find the category's current Type, Group, and Visibility. Type describes the category classification, Group supports aggregation, and Visibility controls presentation. The three attributes do not imply one another: a `Transfer` category does not create a transaction's `Transfer ID`, and Visibility does not change transaction data.

Report designs remain responsible for their own calculations and for deciding how to present missing category references, empty groups, or hidden categories. This document defines no report formulas or category-entry behavior.

## Assumptions and boundaries

- The five columns above are the complete initial category schema. There is no Category ID, Group registry, alias field, or category-history field.
- Category names are user-defined and case-insensitively unique. No additional name normalization is defined here.
- Category deletion leaves transaction text intact, so the text can outlive the category definition it once referred to.
- Users may edit or delete starter categories and add their own. Bootstrap preserves edits to completed starter rows and does not recreate a starter row that a user later deleted.
- Data-entry, category maintenance, spreadsheet validation, and dropdown presentation beyond this starter set are outside this design. Those mechanics must preserve the meanings and relationships documented here.
- The [bootstrap and presentation design](0007-spreadsheet-bootstrap.md) addresses shared workbook setup and presentation; this category design does not duplicate those decisions.

This proposal focuses on category content, field purpose, the default starter set, and the rationale for its relationship to transactions and reporting.
