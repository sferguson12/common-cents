# Transaction Tracker summary bar

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#79 — Show a summary bar above Transaction Tracker results](https://github.com/sferguson12/common-cents/issues/79), part of the [Transaction Tracker epic #71](https://github.com/sferguson12/common-cents/issues/71).

## Overview

Add two summary rows immediately above the Transaction Tracker result headers. The first row shows the effective date range and the **Total Amount** label. The second shows the matching transaction count and the currency total, directly above the Amount column.

The existing report already calculates the effective date boundaries on its hidden **Calc:Transaction Tracker** sheet and produces a list of matching transactions on the visible report. The new summary formulas read those date boundaries and the Date and Amount columns of that result list. When the owner changes criteria or source transactions, Sheets recalculates the result list and its summary together.

## Requirements and established behavior

- Show the effective date range using formatted start and end dates separated by `through`, as specified in #79.
- Show the number of matching transactions and the sum of their Amount values.
- Place the Total Amount label and currency value in the Amount column above its header. Use the workbook's usual header styling, including its header font color.
- The existing [report](0072-transaction-tracker-report.md), [category and account filters](0073-transaction-tracker-category-account-filters.md), [description, note and amount filters](0074-transaction-tracker-description-note-amount-filters.md), and [tag filter](0075-transaction-tracker-tag-filter.md) establish the combined selection criteria, inclusive date boundaries, and one result row per matching transaction. Dates are native Sheets dates. Amounts are signed numbers in dollars.
- The report's effective date range comes from the criteria. All dates, or a blank Time range when another criterion is active, means unrestricted dates. The existing criteria state distinguishes inactive criteria, invalid criteria and a valid search.
- In a follow-up to #79, the owner requested the existing red and green Amount formatting on the Transaction Tracker result column.

The layout and summary behavior below are proposed for approval.

## Report layout

Keep the existing title, criteria and help text above the two summary rows. The resulting nine-column layout is as follows.

| Range | Content                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------ |
| A1:I1 | Report title                                                                                     |
| A2:I5 | Existing criteria and date order controls                                                        |
| A6:I6 | Existing help text                                                                               |
| A7:F7 | Merged effective date range, formula in A7                                                       |
| G7    | Total Amount label                                                                               |
| A8:F8 | Merged matching transaction count, formula in A8                                                 |
| G8    | Signed currency total                                                                            |
| H7:I8 | Blank, with the same summary background                                                          |
| A9:I9 | Existing Date, Description, Group, Category, Institution, Account, Amount, Tags and Note headers |
| A10:I | Matching transactions or the existing message                                                    |

For example, a report with a selected date range and 125 matching transactions appears as follows, using illustrative values.

| A–F (merged)                 |   G (Amount) | H–I |
| ---------------------------- | -----------: | --- |
| 10/1/2026 through 12/31/2026 | Total Amount |     |
| 125 matching transactions    |    $8,432.19 |     |

Use the existing workbook header background and header text color from the presentation configuration across A7:I8. Apply the report's bold, 11-point header font and middle vertical alignment. Center the merged date range and count. Align the Total Amount label with the Amount header and right-align the total value. The total retains the header text color for positive, negative and zero values. Use the existing currency format `$#,##0.00;-$#,##0.00` on G8, as on the result Amount column. Sheets number formatting keeps the total numeric while displaying the dollar sign and two decimal places. [Date and number formats](https://developers.google.com/workspace/sheets/api/guides/formats)

Freeze rows 1–9 so the controls, summary and result headers remain visible while scrolling. Move result banding to A9:I and the date and currency formats to A10:A and G10:G respectively. Keep the two summary rows at ordinary header height and retain the existing column order and widths. [Apps Script Range reference](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Apps Script Sheet reference](https://developers.google.com/apps-script/reference/spreadsheet/sheet)

Apply the Transactions tab's Amount color convention to the open-ended result range G10:G. Conditional formatting lets Sheets set the text color according to each cell's value as the report results change. Positive amounts use `presentation.transactionColors.positiveAmountText` (green), negative amounts use `presentation.transactionColors.negativeAmountText` (red), and zero and blank amounts retain the normal report text color. Use two rules with strict numeric comparisons against zero (`whenNumberGreaterThan(0)` and `whenNumberLessThan(0)`). The Total Amount value in G8 retains its header text color. [Apps Script ConditionalFormatRuleBuilder reference](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder)

## Summary calculations

The report's native array formula (a formula that fills a rectangular range with its results) moves from A8 to A10. It continues to read source columns through the logical mappings in **Tab Layout**, combine all active criteria and return matching transactions in the selected date order. Each result has one populated Date and its signed Amount. When there are no results to display, the existing formula returns a single row with its message in Description and empty Date and Amount cells.

Use three native Sheets formulas for the summary.

1. **Effective date range (A7).** Read the criteria state from `'Calc:Transaction Tracker'!$B$2` and the effective From and To values from `'Calc:Transaction Tracker'!$B$4` and `'Calc:Transaction Tracker'!$B$5`. Display a blank when the state is other than `ready`. When ready and both bounds are blank, display `All dates`. Otherwise combine the two dates using `TEXT(from, dateFormat)&" through "&TEXT(to, dateFormat)`, where `from` and `to` refer to the existing helper cells. Use the current report date format, `m/d/yyyy`, for `dateFormat`. Reuse the report's date format value in bootstrap for the inputs, result dates and summary formula. The date range represents the selected period even when its first or last day has no matching transactions. [Sheets TEXT](https://support.google.com/docs/answer/3094139)
2. **Matching transaction count (A8).** When the criteria state is `ready`, count the native date values with `COUNT(A10:A)` and display the number followed by ` matching transactions` (singular for one). Use a thousands separator for larger counts. Sheets represents dates numerically, so this includes every matching result row and skips the empty Date cell in a no-match message. Repeated dates count separately. Display a blank for inactive or invalid criteria. [Sheets COUNT](https://support.google.com/docs/answer/3093620) · [Sheets date values](https://developers.google.com/workspace/sheets/api/guides/formats#about_date_time_values)
3. **Total Amount (G8).** When the criteria state is `ready`, use `SUM(G10:G)` to add the matching signed amounts. Display a blank for inactive or invalid criteria. A ready report with no matches has numeric zero as its total. Leave the value numeric and apply the currency number format to its cell. [Sheets SUM](https://support.google.com/docs/answer/3093669)

The count and total refer to the open-ended result columns, covering new rows when the owner expands the report and updating as the result list grows or shrinks. Their references start below all the headers, avoiding a circular reference. The result formula depends on the criteria and source data, independently of the summary formulas.

For ready criteria, propagate an error at the result formula's starting cell A10 into the count and total. This prevents an unavailable result set from displaying a misleading zero, for example when the result array exceeds the allocated grid. Use Sheets `ISERROR` and `IF` to select the error value when A10 contains a formula error. Errors in the Amount calculation itself also remain visible in the total. The effective date range continues to describe a valid selection. [Sheets ISERROR](https://support.google.com/docs/answer/3093349)

### Summary states

| Criteria and results                                         | Date range                   | Matching count          | Total Amount value |
| ------------------------------------------------------------ | ---------------------------- | ----------------------- | ------------------ |
| No active criteria                                           | Blank                        | Blank                   | Blank              |
| Missing or reversed Custom dates, or reversed amount bounds  | Blank                        | Blank                   | Blank              |
| Valid bounded range                                          | Formatted From through To    | Count of matching rows  | Signed sum         |
| All dates, or another active criterion with Time range blank | All dates                    | Count of matching rows  | Signed sum         |
| Valid criteria with no matches                               | Formatted range or All dates | 0 matching transactions | $0.00              |

For instance, if three transactions on the same date have amounts of -$20.00, $5.00 and $0.00, the summary shows three matching transactions and -$15.00. Sorting does not change the summary. Clearing the last active criterion restores the current select-criteria message and clears the three summary values. Correcting invalid criteria restores the summary when the report becomes ready.

## Bootstrap and data ownership

Extend `TransactionTrackerReportBootstrap.ts` to install the two summary rows, their formulas and presentation when creating the visible report. Update the fixed header row count from seven to nine. Derive the help row from its own position (row 6), since it now sits three rows above the result headers. Derive the result formula, banding, aggregate column references, numeric formats, frozen rows and capacity calculation from the new result positions.

Install the two Amount conditional formatting rules during creation of the visible report, using the result start row and the workbook's configured colors. This follows the existing creation lifecycle.

Update `config/reports/transaction-tracker-definition.json` to 5,009 rows. Preserve the existing rule that the report has space for the larger of 5,000 result rows or the allocated Transactions data rows, plus the nine rows above results. The existing helper sheet layout and effective date formulas suffice. Advance the workbook revision in `config/workbook-definition.json`.

Follow the [existing report bootstrap lifecycle](../reporting-tabs.md#updating-an-installed-report). Bootstrap sets up a newly created visible report. During development the owner can recreate both report sheets through the established bootstrap workflow. A workbook revision change alone does not install a new layout on an existing report. Bootstrap service failures follow the existing failure reporting.

The summary uses the report's derived output, which occupies the area below its result headers. That area is reserved for the report formula's expansion. The owner can add rows at the bottom as described by the existing help text. This change requires no ledger writes, additional permissions, or external services. The data remains in the owner's workbook under its existing sharing and Apps Script permissions.

## Decisions for human review

The proposed layout uses two additional frozen rows to retain the summary directly above the results. The date display uses the existing report format and its effective criteria boundaries. Showing All dates explicitly describes the unbounded search, while leaving values blank for inactive or invalid criteria distinguishes those states from a completed search with zero results.

Reading the displayed result columns keeps one matching calculation for both the list and its aggregates. A separate formula that recalculates the source criteria and sums the ledger would repeat the matching logic and increase the work required each time the criteria change. The chosen design adds only two open-ended column aggregates and does not increase the helper sheet's size.

The proposed result Amount colors reuse the workbook palette and the existing conditional formatting mechanism so the signs of the individual results are recognizable as the report recalculates. The summary total remains part of the header styling.

No material requirements questions remain open. The proposed layout, date and count wording, empty-state behavior and result Amount formatting require human approval. Formula behavior and presentation in the deployed workbook need validation during implementation.

## Validation considerations

Follow the repository's test-first convention for TypeScript changes. Extend the colocated bootstrap and formula construction tests to cover the summary ranges and merges, formulas' effective date and state references, count and sum of the correct open-ended output ranges, currency formatting and header text color, new help and result positions, date formatting, banding, frozen rows, default and enlarged result capacity, and the existing creation-only lifecycle. Verify that the existing selection and result formula still uses the same fields, matching rules and sort order. Run the full test suite after implementation.

Cover installation of both Amount conditional formatting rules, their strict sign comparisons, the configured text colors and the result-only G10:G range.

Verify the native formulas and presentation in Google Sheets.

- Exercise preset and Custom date ranges, including a single-day Custom range, and confirm the summary uses the effective boundaries and current date format. Test explicit All dates and a blank Time range with another criterion active.
- Change the existing report criteria and underlying transaction data, including Tag. Confirm both aggregates track the result rows, including a transition from many matches to one, to no matches, and back to many. Include duplicate dates, zero amounts, and mixed positive and negative amounts, and confirm the signs, currency symbol and decimal display.
- Check the inactive and invalid criteria states, a valid search with an empty ledger, and ordinary no-match behavior. Confirm that the range label, count and total follow the summary-state table. Verify that result errors appear in the count and total.
- Confirm the summary layout, header styling, frozen rows and vertical alignment of the total above Amount, with the existing controls and result fields accessible. Confirm totals and counts remain correct when changing sort order and after adding result grid rows.
- Confirm positive and negative result amounts use the configured green and red text colors, including after the result set changes and the grid expands. Verify the default text color for zero amounts and the header text color for the total.
