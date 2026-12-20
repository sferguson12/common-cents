# Balances Sheet summary layout

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#82 — Improve the Balances Sheet summary layout](https://github.com/sferguson12/common-cents/issues/82).

## Overview

Give the Net Worth, Assets and Liabilities summaries two rows each, with **Current** and **Projected** headings centered directly above their respective balance values. Keep a blank row between Net Worth and the two class summaries, and another before the account groups.

The existing [Balances report](../reporting-tabs.md#balances-as-the-example) uses a hidden calculation sheet, **Calc:Balances**, to calculate current and projected account balances from Accounts, Balance History and Transactions. The visible **Balances** sheet sums those balances for each class, subtracts liabilities from assets to calculate Net Worth, and displays the individual accounts and their group totals. The new layout uses the same calculations and moves their visible results to the new rows. Sheets continues to recalculate the report as the source data changes.

## Requirements and established behavior

- Show `NET WORTH` and its `Current` and `Projected` labels in row 1, with the computed values in row 2.
- Add `Current` and `Projected` labels in row 4 above both class summaries. Show `ASSETS`, `LIABILITIES` and the class totals in row 5.
- Horizontally center all six Current and Projected labels within their individual cells.
- Use fixed row references to row 5 in both Net Worth formulas.
- Keep the existing account group headings, including their `Updated` text and balance subtotals, without adding Current or Projected labels to them.
- Retain the existing [balance and projection rules](0056-balances-report.md#balance-and-projection-rules), including each class's sign convention and the dynamic account inclusion, grouping and sorting behavior. The existing report displays the age of the latest balance as today, 1 day ago or N days ago.

## Proposed report layout

Use the existing nine columns with the following placement. Each cell shown separately in the table remains a separate spreadsheet cell. The two panels continue to occupy A:D and F:I, with E as their gap.

| Row | A                | B              | C             | D               | E   | F                | G              | H                 | I                   |
| --- | ---------------- | -------------- | ------------- | --------------- | --- | ---------------- | -------------- | ----------------- | ------------------- |
| 1   | NET WORTH        |                |               |                 |     |                  |                | Current           | Projected           |
| 2   |                  |                |               |                 |     |                  |                | Current net worth | Projected net worth |
| 3   |                  |                |               |                 |     |                  |                |                   |                     |
| 4   |                  |                | Current       | Projected       |     |                  |                | Current           | Projected           |
| 5   | ASSETS           |                | Current total | Projected total |     | LIABILITIES      |                | Current total     | Projected total     |
| 6   |                  |                |               |                 |     |                  |                |                   |                     |
| 7+  | Group or account | Updated or age | Current value | Projected value |     | Group or account | Updated or age | Current value     | Projected value     |

The balance descriptions in rows 2 and 5 represent numeric formula results, and row 7 onward represents the generated group and account rows. Apply the existing green accent background to all of A1:I2 and the existing header background to A4:D5 and F4:I5. Use the workbook's configured header text color, bold 11-point font and middle vertical alignment on those three ranges. Apply horizontal center alignment to H1:I1, C4:D4 and H4:I4. Preserve the left alignment of the three section titles, right alignment of monetary amounts, existing column widths, regular row heights, hidden gridlines and zero frozen rows. [Apps Script Range alignment and formatting](https://developers.google.com/apps-script/reference/spreadsheet/range)

## Formula placement and formatting

Install the six summary formulas in their new positions.

| Cell | Formula                                                         |
| ---- | --------------------------------------------------------------- |
| H2   | `=C$5-H$5`                                                      |
| I2   | `=D$5-I$5`                                                      |
| C5   | `=SUMIF('Calc:Balances'!C2:C,"Asset",'Calc:Balances'!F2:F)`     |
| D5   | `=SUMIF('Calc:Balances'!C2:C,"Asset",'Calc:Balances'!G2:G)`     |
| H5   | `=SUMIF('Calc:Balances'!C2:C,"Liability",'Calc:Balances'!F2:F)` |
| I5   | `=SUMIF('Calc:Balances'!C2:C,"Liability",'Calc:Balances'!G2:G)` |

The `$` preceding each Net Worth formula's row number keeps the class totals' row fixed when a formula is filled or copied, while the column reference remains relative. Filling H2 to the right produces the formula for I2. [Google Sheets absolute and relative references](https://support.google.com/docs/answer/3093308)

Move the two existing grouped panel formulas to A7 and F7. Each is an array formula that expands into four columns, producing the group headings, account rows and group spacers for its own class.

Move the presentation ranges that depend on the summary and detail row positions.

| Range                               | Presentation                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------- |
| H2:I2, C5:D5, H5:I5, C7:D and H7:I  | Existing currency number format `$#,##0.00;-$#,##0.00`                           |
| B7:B and G7:G                       | Existing relative age number format and right alignment                          |
| A7:D through the last allocated row | Group heading conditional formatting when `=AND($A7<>"",$B7="Updated")` is true  |
| F7:I through the last allocated row | Group heading conditional formatting when `=AND($F7<>"",$G7="Updated")` is true  |
| B7:B and G7:G                       | Existing red text conditional formatting for balance ages greater than five days |

Conditional formatting applies a style as cell values change. The group formatting rules use row 7 in their formulas because Sheets evaluates those rules relative to the first row of their applied ranges. This keeps group headings styled as groups and accounts move within either panel. The rules retain their existing header background, header text color and bold font. [Google Sheets conditional formatting](https://support.google.com/docs/answer/78413)

## Bootstrap, capacity and data ownership

Bootstrap is the workbook initialization process that creates reports and installs their formulas and formatting. Update the existing feature-specific installer in `src/apps-script/server/BalancesReportBootstrap.ts` to create the layout described above. Align every visible report range with the new summary and detail start rows, including the conditional formatting ranges and their formulas. Keep the calculation sheet's layout, formulas and custom function inputs in their existing positions.

Increase the initial report allocation in `config/reports/balances-definition.json` from 110 to 112 rows, preserving the previous 106 rows available for detail output after the fixed summary area grows by two rows. Keep the nine columns and the 51-row, 11-column Calc:Balances sheet. Advance the workbook revision in `config/workbook-definition.json` and update the Balances layout description in `docs/reporting-tabs.md`.

Use the established [report installation lifecycle](../reporting-tabs.md#updating-an-installed-report). Bootstrap installs the changed layout when it creates the visible report. During development, the owner can recreate the report and its helper using the existing workflow for selected report sheets. A revision change alone does not refresh an existing report. This follows the project's policy of installing the current design directly without migration machinery.

Report installation writes to the report and its declared calculation sheet. Accounts, Balance History and Transactions remain the source of financial data, accessed through their logical column mappings in Tab Layout. Keep both report sheets out of Tab Layout's column mappings. Existing bootstrap failure reporting applies to service write failures before the completion record is saved. The report retains its existing handling of empty account sets and calculation errors.

All calculations stay within the owner's spreadsheet and its bound Apps Script. This layout change requires no additional permissions, external services or source data writes.

## Decisions for human review

The proposed cell positions and header presentation follow the layout requested in #82. Applying the existing two colors across both rows of each summary makes the headings and their values visually coherent. Installing the new positions directly in the existing report installer keeps responsibility for this report's formulas and styling together. The two extra allocated rows preserve detail capacity at the cost of 18 additional spreadsheet cells.

No material requirements questions remain open. The proposed range placement, two-row styling and grid allocation require human approval before implementation.

## Validation considerations

- Follow the test-first convention for TypeScript changes. Update the colocated `BalancesReportBootstrap.spec.ts` to cover the exact label positions and values, centered label ranges, both fixed-row Net Worth formulas, the four relocated class formulas, the panel anchors, and the moved currency and age formats. Verify the three summary style ranges and that each group formatting rule starts on row 7 and refers to that row in its custom formula. Check the two stale balance rule ranges and initial report capacity. Run the full test suite after implementation.
- Verify the layout in Google Sheets through the established report creation workflow. Confirm the labels are individually centered, values right-aligned, the two-row bars correctly styled and the spacers blank. Confirm account group headings retain their existing appearance. Use a fixture with different current and projected totals on both sides to check each Net Worth value is the corresponding Assets total minus the Liabilities total.
- Check the first and subsequent group headings, an account with a balance updated more than five days ago, and a report with an empty panel. Change a source balance or a matching flag and confirm the account results, subtotals and Net Worth recalculate in their new locations.
