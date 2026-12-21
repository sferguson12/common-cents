# Balance History Tracker report

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#89 — Create the Balance History Tracker report](https://github.com/sferguson12/common-cents/issues/89), part of the [Balance History Tracker epic #88](https://github.com/sferguson12/common-cents/issues/88).

## Overview

The owner opens **Balance History Tracker**, selects a Time range, and sees historical balances in a striped table. The selected date range, number of displayed entries, and average balance appear immediately above the table headers. The Frequency input starts at Daily.

The report reads the existing **Balance History** table. Each entry there contains a balance and the account details captured when it was recorded. For every account and calendar day in the selected range, the report displays the latest entry recorded for that day. Google Sheets formulas update the historical results when the owner changes criteria or new balances are recorded. A small hidden calculation sheet resolves the selected dates. The visible report contains the controls, status message, summary, and result table.

This story establishes the report and its daily view. The remaining stories add Class, Type, Institution and Account filters ([#90](https://github.com/sferguson12/common-cents/issues/90)), and Monthly, Quarterly and Annually frequencies ([#91](https://github.com/sferguson12/common-cents/issues/91)).

## Requirements and established conventions

- Provide one visible Balance History Tracker tab, with Date, Account, Institution, Class, Type and Balance in that order. Align Date left. All six result fields come from Balance History.
- Offer the same nine Time range choices and date boundary behavior as Transaction Tracker. Keep From and To date inputs permanently visible to its right, including when Custom is unselected.
- Include a Frequency input set to Daily and a status message row between the criteria and the results table. The owner clarified during design that Daily shows only the latest balance entry for each account and calendar day.
- Use the configured alternating row colors and the input styling from existing reports.
- Show the selected date range, count of displayed balance entries and average displayed balance in the header area. Position the average above Balance.
- Follow the existing [reporting tab architecture](../reporting-tabs.md), [Transaction Tracker report](0072-transaction-tracker-report.md), [Transaction Tracker summary](0079-transaction-tracker-summary-bar.md), and [Balance History data model](0047-balance-history-tab.md).

The proposed layout follows the Transaction Tracker screenshot in the [issue's example comment](https://github.com/sferguson12/common-cents/issues/89#issuecomment-7900618730). The acceptance criteria establish the result column order and summary placement for the new report.

## Report layout

| Range | Content                                                     |
| ----- | ----------------------------------------------------------- |
| A1:F1 | Merged report title, `BALANCE HISTORY TRACKER`              |
| A2:B2 | Time range label and dropdown, initially blank              |
| C2:D2 | From label and custom start date, initially blank           |
| E2:F2 | To label and custom end date, initially blank               |
| A3:B3 | Frequency label and dropdown, initially `Daily`             |
| A4:F4 | Merged status message, formula in A4                        |
| A5:E5 | Merged selected date range, formula in A5                   |
| F5    | Average Balance label                                       |
| A6:E6 | Merged displayed entry count, formula in A6                 |
| F6    | Average balance, formula formatted as currency              |
| A7:F7 | Date, Account, Institution, Class, Type and Balance headers |
| A8:F  | Calculated result rows                                      |

Show gridlines as in Transaction Tracker. Use the workbook font, report title accent and header colors. Set the title, control labels, summary and table headers to bold 11-point text, and give the title, criteria and summary rows the same 30-pixel height used by Transaction Tracker. Use the same light green input fill (`#DCFCE7`) for B2, D2, F2 and B3. Add single-select dropdown validation to B2 and B3, with Daily as the only frequency choice at this stage. The calculation always uses the Daily rule in this story, including if Frequency is cleared. Use date validation on D2 and F2. Reject invalid entries through existing Sheets validation conventions. [Apps Script DataValidationBuilder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

Center the date range and count. Right-align the average above the Balance column. Keep the Date and text result columns left-aligned and the Balance column right-aligned. Display dates as `m/d/yyyy` and balances and average as `$#,##0.00;-$#,##0.00`, preserving native numeric values and signs. Start with the matching Balance History column widths (100, 200, 150, 100, 100, 100 pixels), increasing Balance to 120 pixels to accommodate the summary label and currency values. Freeze rows 1–7 and apply configured header color and alternating row banding to A7:F, with row 7 as the banding header. [Apps Script Range reference](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Sheets date and number formats](https://developers.google.com/workspace/sheets/api/guides/formats)

For example, with a valid selected date range and three result rows, the two summary rows display the following illustrative values.

| A–E (merged)                 |     F (Balance) |
| ---------------------------- | --------------: |
| 10/1/2026 through 12/31/2026 | Average Balance |
| 3 matching balance entries   |         $175.00 |

## Time range and status

Date selection follows the current Transaction Tracker. A preset resolves the effective date boundaries automatically. Custom uses the visible From and To inputs. Both input cells stay in row 2 for all choices. Switching from Custom to a preset or All dates ignores any previously entered custom dates and retains them for a return to Custom; the summary displays the effective selected range. Blank Time range initially prompts the owner to choose a range. Daily is a result setting and does not activate the date search by itself.

The query compares against the stored Balance History Date, which is the calendar date in the spreadsheet's time zone. Use the following inclusive boundaries, calculated from `TODAY()` and the existing Sheets calculation settings.

| Time range     | From                                   | To                                    |
| -------------- | -------------------------------------- | ------------------------------------- |
| Last 12 months | `EDATE(today,-12)+1`                   | Today                                 |
| Last month     | First day of previous calendar month   | Last day of previous calendar month   |
| Last quarter   | First day of previous calendar quarter | Last day of previous calendar quarter |
| Last year      | January 1 of previous calendar year    | December 31 of previous calendar year |
| This month     | First day of current calendar month    | Last day of current calendar month    |
| This quarter   | First day of current calendar quarter  | Last day of current calendar quarter  |
| This year      | January 1 of current calendar year     | December 31 of current calendar year  |
| Custom         | Entered From date                      | Entered To date                       |
| All dates      | Unbounded                              | Unbounded                             |

Calendar quarters are January–March, April–June, July–September and October–December. Current month, quarter and year include their entire calendar periods. For example, Last quarter on August 15, 2026 selects April 1 through June 30, 2026. Relative ranges recalculate when Sheets recalculates the current date. [EDATE](https://support.google.com/docs/answer/3092974) · [EOMONTH](https://support.google.com/docs/answer/3093044) · [TODAY](https://support.google.com/docs/answer/3092984)

Proposed states for the criteria, result, summary and live message in row 4 follow. A valid Custom range requires both dates, and From equal to To is a valid single day.

| State                                 | Status message                                                                             | Results       | Range summary  | Count                      | Average         |
| ------------------------------------- | ------------------------------------------------------------------------------------------ | ------------- | -------------- | -------------------------- | --------------- |
| No Time range selected                | Select a Time range to see balance history.                                                | Empty         | Blank          | Blank                      | Blank           |
| Custom missing either date            | Enter both custom dates.                                                                   | Empty         | Blank          | Blank                      | Blank           |
| Custom From after To                  | From must be on or before To.                                                              | Empty         | Blank          | Blank                      | Blank           |
| Valid range, no matching entries      | No matching balance entries.                                                               | Empty         | Selected range | 0 matching balance entries | Blank           |
| Valid range with entries              | For Custom, enter both dates. Add rows at the bottom if results exceed the available grid. | Matching rows | Selected range | Displayed row count        | Arithmetic mean |
| Valid range, result calculation error | Results unavailable. Check the results table. Add rows at the bottom if needed.            | Sheets error  | Selected range | Sheets error               | Sheets error    |

For All dates, show `All dates` in place of the formatted From-through-To summary. Empty results have no average, since zero would describe an actual numeric balance. Keep the row 4 status separate from the result area, so messages never count as balance entries. Source or formula failures remain distinguishable from an empty selection.

## Source and calculation architecture

Read the logical field ranges through `COLUMN_REF`, the existing Sheets named function that resolves source columns using **Tab Layout**'s stable tab and column IDs. All fields have the same source row positions and refer to the open-ended data ranges below the Balance History header. Use the following mappings.

| Result          | Balance History column ID | Value                                           |
| --------------- | ------------------------- | ----------------------------------------------- |
| A — Date        | `date`                    | Recorded balance calendar date                  |
| B — Account     | `account`                 | Recorded account name                           |
| C — Institution | `institution`             | Recorded institution, including blank           |
| D — Class       | `class`                   | Recorded class                                  |
| E — Type        | `type`                    | Recorded type                                   |
| F — Balance     | `balance`                 | Recorded signed numeric balance, including zero |

Also read `balance-history.accountId` and `balance-history.time` for daily selection. Account ID is the stable account identifier, so accounts with identical display names stay distinct and an account retains its identity after a name change. Time is the stored local time of day. Keep these fields internal to the calculation.

Read historical values directly, including values from closed or currently hidden accounts. Renaming or reclassifying an account in Accounts leaves the report's historical context intact. Blank Date rows represent unused allocated cells. Each displayed row contains a native Sheets date and a numeric balance. Preserve blank stored display fields as blank.

### Resolve the selected range

Declare a hidden sheet `Calc:Balance History Tracker` with logical ID `calc-balance-history-tracker`. Install a five-row, two-column calculation area matching the existing Transaction Tracker arrangement.

| Cell  | Value                                                                                   |
| ----- | --------------------------------------------------------------------------------------- |
| A1:B1 | Calculation and Value headers                                                           |
| A2:B2 | Criteria state, one of `none`, `missing-custom-dates`, `reversed-custom-dates`, `ready` |
| A3:B3 | Today, from `TODAY()`                                                                   |
| A4:B4 | Effective From, native date or blank                                                    |
| A5:B5 | Effective To, native date or blank                                                      |

When the criteria state is ready, B4 and B5 contain the selected effective dates, or both are blank for All dates. When the state is anything else, both bounds are blank. Share the existing date choices and date boundary formula construction between the trackers, parameterized by the report's date control references and each helper's state and Today cells. Keep the criteria state formula report-specific because Transaction Tracker also evaluates other controls. Reuse the existing Transaction Tracker formula and behavior tests for the shared calculation. This prevents two independently maintained definitions of the same required date ranges.

### Produce the visible rows

A single native Sheets array formula at A8 produces the six result columns. An array formula expands into as many adjacent rows as required, and contracts as the criteria change. Keep the result calculation separate from the status and summary formulas, with all permanent controls and text above its start cell. [Sheets array formulas](https://support.google.com/docs/answer/3093275)

1. Read the hidden sheet's criteria state and effective date bounds. While the state is other than ready, return an empty string at A8. The status formula explains the required input.
2. In the ready branch, bind the mapped source columns with `LET`, which allows each range to be evaluated once and reused. Construct one numeric row-selection mask that includes populated Date rows and, for a bounded range, restricts them to the inclusive boundaries. All dates applies only the populated-Date condition.
3. If the mask has no matching rows, return an empty string at A8. Otherwise apply `FILTER` to select the matching rows as a unit. Count the mask first to distinguish a valid empty result from other formula errors, since `FILTER` otherwise returns an error when no rows match.
4. Group the matching rows by Date and Account ID by sorting those fields together. Within each group, sort by Time descending and original source row number ascending (lowest row number first). Retain the first row of each group. The first sorted row is always retained, and subsequent rows are retained exactly when their Date or Account ID differs from the preceding row's. This adjacent comparison avoids looking up or scanning all of the history again for every selected account and day. Apply this selection to the full matching rows, so each displayed field comes from the same selected entry.
5. Sort the selected entries by Date descending and original source row number ascending. Return the six requested columns, excluding the temporary selection and sorting fields. The newest-first presentation matches the default of Transaction Tracker and Balance History.

[Sheets LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197) · [SORT](https://support.google.com/docs/answer/3093150)

### Daily selection rule

The owner confirmed that Daily displays one entry per Account ID and recorded Date. Use the entry with the latest stored Time for that date. For equal Times, select the entry with the lowest Balance History source row number (closest to the top of the sheet). The existing history writer inserts a new entry before older or equal timestamps, and manual entries store a Time of zero, so this tie rule chooses the most recently recorded entry among equal timestamps in the normal history order. Date Added plays no part in selection. The displayed Date is the selected entry's stored Date. Days without an entry produce no result row.

For example, if account A has balances of $500 at 9 AM and $600 at 5 PM on October 1, and account B has a balance of $100 at 9 AM on October 1, the Daily view for October 1 contains two rows ($600 and $100). The summary counts two entries and averages them to $350.00. If account A has another balance on October 2, that date has its own result row.

Later stories can extend the same row-selection calculation with Balance History filters and representative selection for other frequencies. Their separate designs define choice lists and sampling behavior. All per-entry calculations remain inside the visible report's array formula. The hidden sheet holds only the fixed criteria calculation cells.

### Calculate the status and summary from displayed results

Use native Sheets formulas to keep the status and summary in sync with the actual output. Reference the criteria state and effective bounds in the helper, and the visible result columns A8:A and F8:F. The result formula depends on the helper and the source, so there is no circular dependency with these cells.

- A5 displays the formatted effective From and To separated by `through`, or `All dates` for unbounded criteria. It stays blank until the criteria are ready. The label describes the selected time range even when its first or last day has no recorded balance.
- A6 counts the native Date values using `COUNT(A8:A)`. Every displayed balance entry contributes one to this count. Use `#,##0` to format the number and append ` matching balance entry` or ` matching balance entries` as appropriate.
- F6 uses `AVERAGE(F8:F)` for a ready report with at least one row. The result is the arithmetic mean of the displayed, signed balance amounts, each with equal weight, including zero. Leave it numeric and apply the currency format. For instance, three displayed balances of $600, -$75 and $0 produce a mean of $175.00. A report spanning multiple accounts averages the displayed entries together.
- A4 uses the criteria state, the result error at A8 and the count of displayed dates to show the corresponding status text from the state table. The status uses the actual result availability.

A6 and F6 remain blank for incomplete criteria. If the ready result anchor A8 has a formula error, propagate that error value into both aggregates. Otherwise the count can legitimately be zero, in which case the average is blank. Errors in the average calculation itself also remain visible. This avoids displaying a misleading count or average when a result array cannot expand. [Sheets COUNT](https://support.google.com/docs/answer/3093620) · [AVERAGE](https://support.google.com/docs/answer/3093615)

## Bootstrap, capacity and data ownership

Add a report definition `src/apps-script/server/config/reports/balance-history-tracker-definition.json` with ID `balance-history-tracker`, visible name `Balance History Tracker`, report tab color, six columns and 5,007 initial rows. Declare the internal helper with five rows, two columns and the internal tab color. Register the new report in the workbook manifest's `reportDefinitions` and `tabOrder` immediately after Balance History, and advance its revision. The existing fresh-workbook tab ordering applies.

Use a dedicated `BalanceHistoryTrackerReportBootstrap.ts` module, registered by `SpreadsheetBootstrapEngine.ts` after the normal source column mapping and formula installation. Install the visible report's layout, validations, formulas and formatting when that sheet is created. Install the helper formulas when its sheet is created. Follow the [existing report bootstrap lifecycle](../reporting-tabs.md#how-bootstrap-creates-a-report), including registering and hiding the helper. Reports and their internal calculation sheets do not receive source table mappings. Preserve existing criteria and owner content on unrelated initialization runs. Service failures during setup follow the existing bootstrap failure reporting.

The initial visible grid follows Transaction Tracker's convention. Allocate the larger of 5,000 data rows or the current Balance History allocated data rows, plus the seven rows of controls and headings. The formula has no imposed result limit. As the source grows, the visible grid can grow independently through the normal Sheets row controls. If the result needs more space than the current grid allows, a Sheets expansion error appears in the report. The owner can append rows at the bottom to display the full result. Open-ended result formatting and summaries cover the expanded grid. The five calculation rows remain independent of the balance history size.

All financial data and derived report values remain within the owner's workbook under its existing sharing and Apps Script permissions. Hiding the calculation sheet is a presentation choice. The calculation reads the required Balance History fields and writes no source data. Bootstrap installs formulas and presentation on the newly created report and helper. The result area is reserved for the calculated array and its expansion. The calculation uses historical spreadsheet values directly. It requires no account numbers, credentials, cloud services, external calls or additional OAuth scopes.

## Decisions and tradeoffs for review

- Use live native Sheets formulas and a small shared criteria calculation approach, matching Transaction Tracker. This keeps the display current as criteria and balance history change. A separate menu action to regenerate the report would require another user action after each change.
- Calculate summary values from the actual displayed rows. This avoids repeating the selection and sorting logic for the summary and keeps its count and average consistent when later filters and frequencies are added.
- Use a dedicated status row with a blank result area for incomplete criteria or no matches. A fixed status row remains visible while scrolling and keeps all result rows numeric in the Date and Balance fields.
- Size the report using the existing allocation convention and allow normal Sheets grid growth. Larger histories may require occasional manual expansion, and the design depends on acceptable formula recalculation performance with representative history sizes.
- The latest-entry-per-account-per-day requirement uses an explicit grouping and time-order calculation. Adjacent comparisons of sorted groups preserve the selected entry and avoid repeated source scans. Selecting the lowest source row number resolves timestamp ties consistently with the existing history insertion order.

No material requirements questions remain open. The proposed layout, initial blank Time range, newest-first ordering, equal-time tie rule and blank average for zero displayed entries require approval with the design.

## Validation considerations

During implementation, follow the repository's test-first convention and extend colocated bootstrap and formula construction specs. Verify the workbook manifest and creation-only installation, the six ordered headers, criteria and status cells, all date choices, default Daily selection, input validation and styling, Date and Balance alignment and formats, banding, summary location, frozen rows, initial and enlarged grid dimensions, helper size, and the mapped source references. Confirm that both trackers retain identical range boundaries, and that the current Transaction Tracker criteria behavior remains intact. Run the full test suite after implementation.

Confirm the formulas and layout in Google Sheets during implementation validation, since Vitest does not execute the native Sheets formula engine.

- Exercise all Time range choices, including the first and last dates of each period, month and quarter transitions, a leap day, a single-day Custom range, missing or reversed dates, and switching between Custom and presets. Confirm From and To remain visible and the summary describes the effective period.
- Use a history containing multiple accounts, repeated dates, duplicate display fields, positive, negative and zero balances, blanks in optional text fields, and historically closed and renamed accounts. Confirm that the latest stored Time wins per Account ID and Date, and that the entry with the lowest source row number (closest to the top) wins an equal-time tie, including repeated manual entries. Test a single matching row, a name shared by two Account IDs, account metadata changes within a day, and a day without any observation. Check that the Date and each display field belong to the selected entry, and that the displayed entry count and arithmetic average reflect only the selected rows.
- Exercise blank criteria and a valid range over an empty ledger. Change a selection from many results to one, to none, and back to many. Confirm that the status and summary follow the state table, including blank average for no results and numeric zero when the displayed balances average to zero.
- Add Balance History entries, update the logical mappings after moving source columns, and confirm results recalculate with historical values. Verify no writes to Balance History, Accounts or unrelated owner ranges. Confirm the report remains intact during unrelated initialization.
- Exercise a result larger than the allocated grid and an ordinary formula error. Confirm that errors stay visible and that adding rows at the bottom restores complete results, banding and aggregates. Evaluate recalculation with a representative long history.
