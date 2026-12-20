# Transaction Tracker category and financial account filters

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#73 — Filter transactions by category and financial account](https://github.com/sferguson12/common-cents/issues/73), part of the [Transaction Tracker epic #71](https://github.com/sferguson12/common-cents/issues/71).

## Overview

The owner can select a Category Group, Category, Institution or Account on the existing **Transaction Tracker** tab. For example, selecting Food and a checking account shows food transactions for that account across all dates. Selecting Last month narrows those results further. Clearing any of the controls removes its restriction.

Google Sheets formulas in **Calc:Transaction Tracker**, the report's hidden calculation sheet, provide the dropdown choices and interpret the selected account. The existing result formula applies the selected criteria together, looks up current category details for matching transactions and sorts the result. Changes to source values and criteria update the report through native Sheets calculations.

## Requirements and established behavior

- Issue #73 requires four additional criteria that combine with existing report criteria. Account choices include all accounts, including hidden accounts. Selecting an account must identify it unambiguously even when names are duplicated.
- The owner clarified that Institution and Account choices both come from populated Transactions rows across all sources, including Manual, CSV and historical snapshots. Institution choices cover the names recorded on those rows. Account choices cover the distinct Account IDs represented in the ledger, including hidden accounts. Institutions and accounts without recorded transactions contribute no choices. This clarifies the selectable values for this story in the epic and issues #72 and #73.
- The owner confirmed that distinct accounts do not share the same account name and institution. Their combined display names are sufficient for the visible account choices, with Account IDs kept in the internal calculation.
- The [Transaction Tracker baseline](0072-transaction-tracker-report.md) uses live Sheets formulas, includes transactions regardless of source, account visibility and category visibility, and displays nine result columns with date sorting. It anticipates allowing a blank time range when another criterion is selected. Its current implementation only activates the report when a time range is selected.
- The [Categories schema](0003-categories-tab.md) defines category names as case-insensitive keys. A category belongs to its current group, and a deleted category leaves its original name on transactions.
- The [Accounts schema](0002-accounts-tab.md#account-identity-and-transaction-relationship) establishes Account ID as a stable internal identifier. The account and institution display names on each transaction are the values recorded at the time of entry or import.

The proposed behavior below addresses #73 on the existing report. Description, note and amount filtering belong to #74, and tag filtering belongs to #75.

## Report layout and controls

Extend the criteria area by one row. Keep the report's nine-column grid and use the existing date controls and styling. Allocate an initial capacity of 5,000 result rows below the five title, criteria, help and header rows. The new dropdowns are single-select, initially blank. Each can be cleared independently. The available options do not depend on any of the other selected criteria.

| Range                      | Content                                                                   |
| -------------------------- | ------------------------------------------------------------------------- |
| A1:I1                      | Report title                                                              |
| A2:B2, C2:D2, E2:F2, G2:H2 | Existing Time range, From, To and Date order controls                     |
| A3:B3                      | Group label and dropdown                                                  |
| C3:D3                      | Category label and dropdown                                               |
| E3:F3                      | Institution label and dropdown                                            |
| G3, H3:I3                  | Account label in G3 and dropdown in merged H3:I3                          |
| A4:I4                      | Help explaining optional criteria, custom dates and result grid expansion |
| A5:I5                      | Existing nine result headers                                              |
| A6:I                       | The result array or message                                               |

Freeze rows 1–5. Set each of rows 1–3 to a height of 30 pixels and vertically center every cell in A1:I3. Keep the report's existing field formats, column widths and styling for its labels, controls and results.

Show gridlines on the Transaction Tracker tab. Apply the workbook's alternating row colors to the results table, from its header in row 5 through the last allocated row in columns A:I. Use the existing workbook header color for row 5.

Use the existing Apps Script pattern of range-backed data validation (`requireValueInRange`) with a visible dropdown and rejection of invalid entries. The four controls B3, D3, F3 and H3 reference the helper's open-ended ranges D2:D, E2:E, F2:F and G2:G respectively. The Account selection is stored in H3, the first cell of the merged range H3:I3. This lets the choices come from calculated cells and avoids installing a new validation rule whenever the source changes. The owner clears a cell to remove its criterion. [Sheets dropdowns](https://support.google.com/docs/answer/186103) · [Apps Script data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

## Filter choices and matching rules

The following contracts are proposed for the four filters. Show choices in alphabetical order, omit blank values and include choices even if the other criteria would produce no results. Use full, literal text matches for names and groups, ignoring case and preserving whitespace. Names containing characters such as `*` and `?` retain their literal meaning. For group and institution choices, collapse case variants into one option using the first encountered spelling. Category names are already unique without regard to case.

| Filter         | Available choices                                                                                                                       | Condition for a matching transaction                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Category Group | Distinct nonblank groups assigned to named categories in Categories, including hidden categories                                        | Its stored category name identifies a current category assigned to the selected group |
| Category       | Current nonblank category names in Categories, including hidden categories                                                              | Its stored category name equals the selected category name                            |
| Institution    | Distinct nonblank institution names on populated Transactions rows, across all sources and account visibility                           | The institution name recorded on that transaction equals the selected name            |
| Account        | One option for each distinct nonblank Account ID on populated Transactions rows, including transactions from hidden and closed accounts | Its `transactions.accountId` equals the selected account's stable ID                  |

The Institution filter includes an old institution name as long as a transaction retains that name. An institution with a connection or an account but no recorded transaction does not contribute an option. Selecting Institution together with Account can distinguish transactions at different institutions in the history of one account.

Category Group uses the current Categories registry, so moving a category into another group changes which transactions match each group. A transaction with no category or a deleted category has no current group. Its displayed category text remains available in results allowed by other criteria. The Category dropdown offers current registry names. This proposal does not introduce separate selections for uncategorized or deleted-category transactions.

### Account identity and labels

Derive one option for each distinct Account ID from ledger rows with a populated Date and nonblank Account ID. Use the Account and Institution snapshots from the first such row for that ID in ledger order as the visible label, for example, `Checking — Example Bank`. Omit blank display fields and their separator, so an account named `Cash` with no institution appears as `Cash`. Choosing the first recorded snapshot gives a deterministic label without sorting the history by date, and later appended transactions do not change existing labels. The label represents recorded transaction context, which may differ from current account details. All choices come from Transactions, so an account's visibility, closure or removal from Accounts has no effect on the option while the ledger retains its ID.

The account name and institution together distinguish accounts that have the same name at different institutions. The native dropdown stores only that display label, and the hidden calculation sheet pairs it with the internal Account ID. Resolve the selected label through that mapping once, then compare transactions using the ID. All transactions bearing the selected ID match the Account condition, including those recorded under different account or institution names. Keep each transaction's own historical Account and Institution values in the result columns. Account numbers and provider account IDs are unnecessary.

A blank account selection imposes no restriction. If an account label no longer exists because the representative transaction changed or the ledger no longer contains that ID, the old selection matches no transactions until the owner clears or reselects it. In particular, an unresolved account choice cannot match transactions with a blank ID. Changing a choice list does not require rewriting the owner's selected cells.

## Criteria state and date behavior

Extend the existing readiness calculation on Calc:Transaction Tracker to consider Time range and all four new control cells. Keep the existing messages and the precedence of the Custom date checks.

| Criteria state                                | Behavior                                                                                                                     |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| All five filter controls blank                | `none` — Show `Select criteria to see transactions.` Date order or retained From/To values alone do not activate the report. |
| Custom selected, either endpoint missing      | `missing-custom-dates` — Show `Enter both custom dates.`                                                                     |
| Custom selected, start after end              | `reversed-custom-dates` — Show `From must be on or before To.`                                                               |
| Any new filter selected, Time range blank     | `ready` — Unrestricted dates, with all selected criteria applied. Ignore retained custom dates.                              |
| All dates, a preset, or valid Custom selected | `ready` — Apply the existing date behavior and the selected new criteria.                                                    |
| Ready with no matching rows                   | Show `No matching transactions.`                                                                                             |

The effective date bounds in B4:B5 of the helper are both blank when Time range is blank, including when another selected filter makes the report ready. This lets the existing date condition treat those dates as unrestricted. Date sorting remains independent of criteria. Blank Date order means newest first. Preserve the baseline inclusive date boundaries, same-day ordering by original ledger row and explicit **All dates** selection. Clearing the final active criterion restores the initial prompt.

## Calculation architecture

Follow the [reporting tab architecture](../reporting-tabs.md) already used by Transaction Tracker. Source table columns are obtained from **Tab Layout**, which maps logical field names to spreadsheet locations. The existing `COLUMN_REF` named function reads those mapped ranges. References between the report and its calculation sheet use their fixed report-specific cell layout.

### Hidden calculation sheet

Extend the existing helper `calc-transaction-tracker` within the report definition. Keep its A1:B5 date and readiness calculations at their current locations. Add the selected account lookup and the four choice lists in the following reserved areas.

| Range | Derived data                                                              | Mapped source fields or inputs                                                                    |
| ----- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A6:B6 | Selected Account ID, blank when unset or the choice cannot be resolved    | Account control H3 and G:H mapping                                                                |
| D1:D  | Category Group heading and distinct group choices from row 2              | `categories.category`, `categories.group`                                                         |
| E1:E  | Category heading and choices from row 2                                   | `categories.category`                                                                             |
| F1:F  | Institution heading and distinct institution choices from row 2           | `transactions.date`, `transactions.institution`                                                   |
| G1:H  | Account label and Account ID headings, aligned choices and IDs from row 2 | `transactions.date`, `transactions.accountId`, `transactions.account`, `transactions.institution` |

Use native formulas to filter populated source entries, derive distinct options using the matching rules above, and sort the lists. For groups and institutions, derive distinct lowercase names and look up the first corresponding original spelling for each name. For accounts, derive the distinct IDs from eligible transaction rows, then look up the first corresponding eligible row's display snapshots for each ID. Keep each account label paired with its ID when sorting the two-column array. The helper stores one row per ID and reads the ledger's mapped columns directly. An empty source produces a blank list. Count eligible values or otherwise explicitly handle an empty source before invoking `FILTER`, which returns an error when no rows match. Avoid swallowing source or formula errors. Exact lookup mode can resolve the selected label without interpreting wildcard characters. [Sheets FILTER](https://support.google.com/docs/answer/3093197) · [UNIQUE](https://support.google.com/docs/answer/10522653) · [SORT](https://support.google.com/docs/answer/3093150) · [XLOOKUP](https://support.google.com/docs/answer/12405947)

Allocate the helper with eight columns and initially 251 rows, enough for the default 250 category data rows and up to 250 distinct institution names and 250 distinct Account IDs. If the Categories grid is already larger when the helper is created, size the helper to accommodate its allocated rows. The account and institution choice lists grow with the number of distinct IDs and names in Transactions. Their space requirements are independent of the number of transactions for each account or institution. If a choice list exceeds its space, the owner can add rows to the helper. Its open-ended validation references should continue to cover the lists. Verify that behavior in Sheets.

### Result calculation

Keep one native array formula on the visible report, now anchored at A6. Extend the existing formula construction functions in `TransactionTrackerReportBootstrap.ts` as follows.

1. Read the expanded criteria state and return the existing single-row prompt when the report is awaiting criteria or custom dates. Evaluate the transaction selection and sort within the ready branch.
2. Bind the mapped source columns already used by the report, including the two Categories columns, and add `transactions.accountId` for the Account condition. Use `LET` to reuse intermediate expressions. Resolve the current set of normalized category names belonging to the selected Category Group once from the Categories registry when the group filter is active. An empty set matches no transactions.
3. Build one row selection mask, a true/false decision for each ledger row. A row passes only when its Date is populated and it satisfies the date condition and every active new criterion. An unset filter contributes true. Check group membership using the current set of category names, category and institution using literal comparisons, and account using the resolved ID. Use exact membership lookup to avoid wildcard interpretation. The active account condition requires a nonblank resolved ID. `MAP` can extend the current row-wise calculation to consume the aligned Date, Category, Institution and Account ID columns. Category Group membership does not require enriching every transaction with its group before filtering.
4. Count matching rows using the combined mask, and use the result to choose between the no-matches message and a single `FILTER` of the source rows. For matching rows, retain the existing category display/group resolution and date sorting, including the original source row number as the secondary sort key. Project only the nine existing result fields. Account ID is a filter input and does not need to be included in the result array.

This keeps the transaction result calculation in one array, with category and account lookups performed at the smallest useful scale. The institution and account option lists read their mapped transaction columns even while the report is waiting for criteria. Calculate the distinct values and the representative snapshots once per option list, with no transaction-sized staging area. Sort the compact option lists. Keep source references open-ended to incorporate new ledger rows. Confirm acceptable recalculation with a representative ledger. [Sheets LET](https://support.google.com/docs/answer/13190535) · [MAP](https://support.google.com/docs/answer/12568985)

## Bootstrap, data ownership and failure behavior

Update `transaction-tracker-definition.json` to declare a visible grid of 5,005 rows and nine columns and the expanded helper grid. Preserve the existing report registration and placement in `workbook-definition.json`, and advance its revision. During report creation, allocate the larger of 5,000 result rows or the currently allocated Transactions data rows (excluding its header), plus the five rows above report results. Follow the baseline approach in which the owner can expand the report manually when more rows match than will fit.

Install the layout, validations and formulas through the existing report-specific bootstrap module. The helper is populated when created, and validations refer to its ranges when the visible report is created. Keep both sheets as report dependencies without table mappings. Under the existing managed sheet lifecycle, a workbook revision change alone does not rewrite an existing report or helper. The current project has no previously initialized user spreadsheets requiring migration. During development, the owner can recreate the two report sheets using the existing bootstrap workflow when exercising the changed design.

The report and its calculation sheet remain inside the owner's spreadsheet under its existing sharing permissions. The derived choice lists use current Categories values and the account and institution snapshots in Transactions. Formula installation writes only the report and helper's owned ranges. Recalculation reads the source tables and never changes their data. No credentials, account numbers, external requests, cloud services or additional OAuth permissions are needed. Hiding the helper is a presentation choice.

Keep formula errors visible in the affected cells, including source mapping errors and insufficient array expansion space. A valid empty selection produces the normal no-matches message. Bootstrap service failures continue through the existing failure reporting. No additional workbook audits or automatic repair are required.

## Decisions for human review

The owner has chosen the source scope for both the institution and account choices and confirmed the account name and institution label can identify each account. Review the proposed independent single-select filters, case-insensitive literal name and group matching, current registry options for categories, and the account label format using the first recorded Account and Institution snapshots. The mapping uses one label per ID and may require reselection if the representative snapshot changes. Review the proposed helper and result grid expansion behavior alongside the existing report expansion convention. These design decisions require approval before implementation.

## Validation considerations

Implementation should extend the colocated Vitest bootstrap and formula-construction specs following the repository's test-first convention. Verify the configuration, 30-pixel heights for rows 1–3, middle vertical alignment across A1:I3, control locations and validation ranges, the merged Account control H3:I3, helper calculations, aligned account label mapping, readiness rules, logical source references and result formula structure. Verify that the visible grid has 5,005 rows at default sizing and grows at creation if Transactions has more than 5,000 allocated data rows. Ensure there is still one combined transaction mask, one result filter and the same nine-field projection. Run the full test suite after implementation.

Verify the following in Google Sheets, whose formula engine and native dropdown interactions are outside Vitest's execution environment.

- Each new filter works without a date selection. All four intersect with each other and with explicit date criteria. Clearing filters, selecting All dates, changing date order and entering missing or reversed custom dates have the specified behavior.
- Hidden category choices and account choices represented by transactions from hidden or closed accounts are available. Category names and groups with case variants or wildcard characters match according to the literal comparison rules. Moving a category changes its group filter results. Transactions with blank or unresolved categories still appear when other criteria allow them.
- An empty ledger and empty category registry produce usable blank option lists as applicable. An institution from Manual or CSV entries and an old institution snapshot appear among the choices. Institution names that differ only in case produce one option, which matches both spellings. Adding transactions and categories updates the corresponding choice lists. Accounts and institutions with no transactions contribute no option, and an empty Accounts registry does not affect ledger-based choices.
- Accounts named Checking at different institutions have distinguishable labels containing their recorded names and institutions without displaying Account IDs. An account with a blank institution uses its recorded name alone. Multiple transactions with the same Account ID, even with different display names, produce one choice using the first eligible ledger row's snapshots. A later appended transaction does not change that label. Each choice retrieves only transactions bearing its Account ID, including transactions with different historical account and institution names. Rows with no Date or no Account ID contribute no account choice. Reselecting when the representative snapshot changes works, and a stale account selection cannot match a missing account ID.
- Result sorting, same-day row order, amounts, blank values and source display snapshots retain their baseline behavior. No-match and source-error cases remain distinguishable. Source column moves supported through Tab Layout continue to work. Confirm representative history performance and both visible result and helper choice list expansion, including dropdown options added beyond the initial helper grid.
