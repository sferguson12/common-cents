# Transaction Tracker tag filter

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#75 — Add tag options and filtering](https://github.com/sferguson12/common-cents/issues/75), part of the [Transaction Tracker epic #71](https://github.com/sferguson12/common-cents/issues/71).

## Overview

The owner can select a Tag on Transaction Tracker to see transactions carrying that tag. For example, choosing `Vacation` and Last year shows last year's transactions tagged Vacation. Choosing Vacation by itself searches all dates. The other criteria and date sorting continue to work as they do today.

The existing hidden **Calc:Transaction Tracker** sheet derives an alphabetical list of individual tags from the entire Transactions Tags column. The visible report's Tag dropdown reads those choices. The report checks the selected tag against each transaction's comma-delimited Tags value together with its other criteria. Native Google Sheets formulas update the choices and results as the owner edits the ledger or report criteria.

## Requirements and established behavior

- Issue #75 requires a distinct tag choice list from the mapped Transactions Tags column across the full ledger. The choices are independent of other selected criteria, transaction source and account visibility.
- The owner confirmed that a Tags cell contains values separated by commas, with optional spaces around the values. Parse individual values and trim their surrounding spaces. The existing [Transactions schema](0001-transactions-tab.md) leaves comma escaping undefined.
- Tag is an optional, single-select criterion. A transaction matches when it carries the selected individual tag. All active criteria must be satisfied. A Tag selection with Time range blank activates results across all dates. Clearing the selection removes that restriction and clearing the final active criterion restores the current prompt.
- Preserve the existing nine result fields, original Tags text, date sorting with original ledger order for equal dates, and messages for incomplete or reversed Custom dates and reversed amount bounds. Transaction Tracker uses a nonblank Date to identify a populated transaction row.
- The owner confirmed that Transaction Tracker can serve the former tag report's purpose. Derive the list locally on its calculation sheet. The reusable tag function mentioned in the original epic #71 is no longer a requirement of #75.
- Follow the existing live report design, including logical source column references, one result calculation, and a hidden sheet holding compact derived lists. See [reporting tabs](../reporting-tabs.md), [Transaction Tracker](0072-transaction-tracker-report.md), [category and financial account filters](0073-transaction-tracker-category-account-filters.md), and [description, note and amount filters](0074-transaction-tracker-description-note-amount-filters.md).

## Report layout and controls

Use the available space next to the amount bounds on row 5 of the current report. The nine-column grid, existing criteria addresses, seven frozen rows, help row and result positions remain as implemented.

| Range | Content                                     |
| ----- | ------------------------------------------- |
| A1:I4 | Existing title and criteria                 |
| A5:D5 | Existing Amount >= and Amount <= controls   |
| G5    | Tag label                                   |
| H5:I5 | Merged Tag dropdown, selection stored in H5 |
| A6:I6 | Existing help text                          |
| A7:I7 | Existing nine result headers                |
| A8:I  | Results or message                          |

Apply the existing label style to G5 and green input style to H5:I5. Keep row 5 at its current height with middle vertical alignment. Format the dropdown as plain text to preserve tag spelling, including numeric-looking values. The selection starts blank.

Use a native range-backed dropdown, following the existing Group and Institution controls. Build the validation with `requireValueInRange` referencing the open-ended range I2:I on Calc:Transaction Tracker. Show the dropdown and reject entries outside the list. The owner can clear H5 to remove the criterion. The range reference allows the options to grow as tags are added. [Apps Script data validation builder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

If source edits remove a selected value from the available choices, leave the response to Sheets' ordinary data validation behavior and the owner.

## Tag parsing and matching rules

The confirmed delimiter and trimming rules establish how to separate the tags. The following additional rules are proposed for human review. They use the same case-insensitive identity and first encountered spelling as the existing Group and Institution options.

- Treat every comma as a separator. A comma within an individual tag is outside the proposed storage contract. Quoting and escaping are unnecessary for the confirmed comma-delimited set.
- Remove ordinary spaces at the beginning and end of each parsed value. Preserve spaces within the value, including consecutive spaces, and preserve other characters. Ignore blank cells and empty values remaining after trimming, including values containing only spaces.
- Compare tags as whole literal text values, ignoring case. Characters such as `*`, `?` and `[` have their ordinary text meaning.
- Provide one option per distinct trimmed tag, disregarding case. Use the first encountered trimmed spelling in ledger row order, reading each row's values from left to right. Sort those display values alphabetically using the existing Sheets sorting convention. A single tag contributes at most one option even if repeated in a transaction or across transactions.

For example, the following values in successive Tags cells illustrate the proposed rules.

| Stored Tags text                    | Individual values after trimming        |
| ----------------------------------- | --------------------------------------- |
| `Food, travel , home`               | `Food`, `travel`, `home`                |
| `seafood,FOOD, ,food`               | `seafood`, `FOOD`, `food`               |
| `travel, Home office, Home  office` | `travel`, `Home office`, `Home  office` |

The choices contain six distinct values, including both `Home office` and `Home  office` with their different internal spacing. Selecting Food matches the first and second rows, including the second row's uppercase spelling. Selecting seafood matches the second row only. The displayed report retains each transaction's complete original Tags cell, including its original commas and spaces.

## Calculation architecture

**Tab Layout** maps logical fields to their current spreadsheet locations. The existing `COLUMN_REF("transactions","tags")` named function returns the mapped source column range. Both calculations below use that reference, so moving the source column through Tab Layout continues to work. The report already reads this field for display.

### Tag choices on the hidden sheet

Append column I to the eight-column Calc:Transaction Tracker grid. Keep the existing criteria calculations in A1:B6, separator column C, Group choices in D, Category choices in E, Institution choices in F, and aligned Account labels and IDs in G:H.

Install one native array formula, a formula returning multiple cells from a single starting cell, at I1. It returns a Tag heading followed by one row per distinct, nonempty tag. Include I1 in the choice heading style.

The formula derives choices in these stages.

1. Read the full mapped Tags range and take the nonempty source cells in ledger order. Handle an empty source before filtering.
2. Split each of those cells on the comma. Use `SPLIT` on the array of source values with `ARRAYFORMULA` and flatten the resulting fragments into a single temporary column in row order using `TOCOL`, ignoring blank padding while preserving genuine source errors. Preserve numeric-looking tokens as text. One way to avoid automatic value conversion during splitting is to prepend a fixed nonnumeric text prefix to each fragment before splitting, then remove that added prefix from each fragment. This keeps, for example, the stored text `001` distinct from `1`.
3. Trim only the leading and trailing ordinary spaces, using a fixed `REGEXREPLACE` pattern such as `^ +| +$`. Sheets' `TRIM` also collapses repeated interior spaces, which would change tag identity. Discard empty tokens. If all tokens are empty, return the heading with a blank choice row.
4. Derive distinct lowercase keys with `LOWER` and `UNIQUE`. For each key, resolve its first original trimmed spelling with an exact `XLOOKUP`, following the existing option formula approach. Sort the resulting display list and return it below the heading.

All intermediate arrays stay inside the formula. Only the final compact choice list occupies helper cells. Avoid concatenating the full ledger into one large text value. Validate the range split, padding behavior, and text preservation in Google Sheets during implementation. Google documents that `MAP` must return a single value per input, so mapping each source cell directly to its variable-length split array is unsuitable. [SPLIT](https://support.google.com/docs/answer/3094136) · [ARRAYFORMULA](https://support.google.com/docs/answer/3093275) · [TOCOL](https://support.google.com/docs/answer/13187258) · [REGEXREPLACE](https://support.google.com/docs/answer/3098245) · [TRIM](https://support.google.com/docs/answer/3094140) · [UNIQUE](https://support.google.com/docs/answer/10522653) · [XLOOKUP](https://support.google.com/docs/answer/12405947) · [SORT](https://support.google.com/docs/answer/3093150) · [MAP](https://support.google.com/docs/answer/12568985)

The helper starts with 251 rows and grows at creation to accommodate the existing Categories grid rule. It has initial space for 250 distinct tags. Its required output size depends on the number of distinct tags, regardless of transaction history length or the total number of tag occurrences. If the choice list exceeds the helper's available rows, the owner can add rows to the helper, following the existing option list convention. The open-ended validation range should continue to cover the expanded list.

### Criteria readiness

Extend the existing readiness formula in B2 on Calc:Transaction Tracker. A nonempty Tag selection is another active criterion.

| Condition in evaluation order                                 | State                    | Visible behavior                                         |
| ------------------------------------------------------------- | ------------------------ | -------------------------------------------------------- |
| Custom selected and either date missing                       | `missing-custom-dates`   | Enter both custom dates.                                 |
| Custom selected and From is after To                          | `reversed-custom-dates`  | From must be on or before To.                            |
| Both amount bounds entered and lower exceeds upper            | `reversed-amount-bounds` | Lower amount must be less than or equal to upper amount. |
| All criteria inactive, including Tag                          | `none`                   | Select criteria to see transactions.                     |
| One or more active criteria and valid dates and amount bounds | `ready`                  | Matching transactions or No matching transactions.       |

Date order and custom date values retained with Time range blank continue to have no effect on readiness. Retain the effective date formulas in B4:B5. They leave the date boundaries blank when Time range is blank, including when Tag alone activates the report.

### Transaction results

Extend the existing native result array formula at A8, installed by `TransactionTrackerReportBootstrap.ts`. The formula continues to read the helper readiness state and only performs the result calculations in the ready branch.

Read the selected tag from H5 and normalize it to lowercase once. The current formula already binds the mapped Tags column. Add that column to the aligned `MAP` inputs used to calculate the combined row selection mask. Each row must have a populated Date and satisfy every active criterion, including Tag. Blank Tag contributes true for every row.

For an active Tag, one way to implement the whole-value comparison without building a separate array for every transaction is to frame the source text with commas on both ends, then replace each comma and its adjacent ordinary spaces with a single comma using the fixed regular expression ` *, *`. This normalization is equivalent to splitting and trimming the individual tags for the membership check. The first and last tag now have the same boundaries as every other tag. Use the lowercase comparison text and check for the selected tag surrounded by commas. For example, `seafood, food ,home` becomes `,seafood,food,home,` for comparison.

Use literal `SUBSTITUTE` and a length comparison, consistent with the existing Description and Note filters. Removing the first occurrence of the framed tag makes the comparison string shorter only when an entire tag matches. The selected tag is text in this calculation, never a regular expression. A nonempty selection cannot match a blank or whitespace-only Tags cell. The original Tags value remains in the existing source array. [REGEXREPLACE](https://support.google.com/docs/answer/3098245) · [SUBSTITUTE](https://support.google.com/docs/answer/3094215)

Retain the current single filtered result array, current category and group resolution for matching rows, and date sort with original source row as the secondary key. A transaction contributes one result row even if it carries the selected tag more than once. The final nine-column projection remains Date, Description, Group, Category, Institution, Account, Amount, Tags and Note.

## Bootstrap, data ownership and failure behavior

Update the internal sheet declaration in `transaction-tracker-definition.json` to nine columns. The visible sheet still has nine columns and 5,007 rows by default. At creation, its result capacity remains the larger of 5,000 transactions or the allocated Transactions data rows, plus seven rows above the results.

Advance the workbook revision in `workbook-definition.json`. Extend the existing report bootstrap module to install the new option formula when creating the internal sheet, and the control, validation, styling and updated result formula when creating the visible report. Keep readiness in the helper. The existing managed sheet lifecycle only installs formulas and presentation when their respective sheets are created. During development, recreate both report sheets through the existing bootstrap workflow to exercise this design. A revision change alone does not rewrite existing report sheets.

All calculations use the existing workbook and its sharing and Apps Script permissions. Bootstrap writes only the report's and calculation sheet's owned areas. Recalculation reads the owner's transaction and category data and produces derived values. It never modifies the ledger or interprets tag text as a generated formula. The feature requires no new authorization scopes, external services, persisted tag registry or transaction table changes.

An empty tag list is a normal condition. Report feedback continues to distinguish invalid criteria from no matching transactions. Leave genuine formula errors, source mapping errors and insufficient array expansion space visible in the affected cells. Bootstrap service failures follow existing failure reporting. The owner can expand allocated report and helper grids as needed.

## Decisions for human review

The issue and owner establish comma separation, space trimming, exact tag membership, a local calculation sheet choice list and integration with all existing criteria. The owner specified the G5/H5:I5 layout. Approval is needed for the proposed case-insensitive tag identity, first encountered display spelling, alphabetical choice order, ignoring empty segments, treatment of commas as unconditional delimiters, preserving internal spaces, and the I1:I calculation sheet layout. Case-sensitive identity would preserve separate options for case variants at the cost of a longer choice list and different behavior from the existing Group and Institution controls. The proposed rules favor consistency with those controls.

Using native formulas follows the existing live Transaction Tracker approach and keeps parsing local to the report. The option formula must handle the variable number of tags on each transaction and has an intermediate array whose size grows with tagged rows and their tag counts. Its performance and formula behavior need confirmation with representative ledger data. A separate Apps Script report calculation or reusable tag function adds another calculation path without an established cross-report requirement.

The original epic #71 still mentions reusable tag list generation. The owner's clarification and the updated #75 establish that reuse is unnecessary. The epic wording can be reconciled separately with the owner's approval.

## Validation considerations

Follow the repository's test-first convention. Extend the colocated Vitest bootstrap and formula construction specs to cover the new control and merge, plain text format, range-backed validation, option heading and mapped source reference, hidden grid sizing and existing visible result capacity. Verify the criteria state includes Tag with the existing validation precedence, the result mask accepts aligned Tags input and uses literal membership, the existing result projection and sort remain intact, and setup follows the current creation-only lifecycle. Run the full test suite after implementation.

Verify actual formulas and dropdown behavior in Google Sheets.

- Confirm choice derivation from multiple tags per cell, optional adjacent spaces, leading and trailing spaces, duplicates within and across transactions, case variants, internal repeated spaces, numeric-looking values, and punctuation. Include empty cells, consecutive or trailing separators, space-only tokens and an entirely empty Tags column. Confirm tags retain their literal spelling under the proposed comparison and display rules.
- Test Tag alone without Time range, exact membership of first, last, middle and sole tags, and combinations with all existing criteria. Include `food` versus `seafood`, wildcard-like characters, and `001` versus `1`. Clearing Tag removes its restriction. Clearing the last active criterion restores the prompt. Date and amount errors retain their existing precedence even when Tag is selected.
- Confirm choices include tags across all ledger sources and account visibility independently of selected filters. Adding, editing and removing ledger tags updates choices and results automatically through the existing live formulas and dropdown validation. Verify normal no-match states, original Tags display, both date sort orders and same-date ledger order.
- Confirm moved source column mappings, representative ledger recalculation performance, and a large tag choice list that needs more than the initial helper grid, including dropdown coverage after adding rows. Confirm source and expansion errors remain visible.
