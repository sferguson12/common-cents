# Balance History Tracker weekly, monthly, quarterly and annual views

**Status** — Approved for implementation.

Related issue [#91 — Add monthly, quarterly, and annual balance history views](https://github.com/sferguson12/common-cents/issues/91), part of the [Balance History Tracker epic #88](https://github.com/sferguson12/common-cents/issues/88).

## Overview

The owner selects a Time range, any combination of Account, Class, Type and Institution filters, and a Frequency in the existing **Balance History Tracker** report. Daily shows the latest recorded balance for each account on each matching day. Weekly, Monthly, Quarterly and Annually show the latest matching recorded balance for each account in each calendar week, month, quarter or year, respectively.

For example, when reviewing a year at Monthly frequency, an account with a January 29 balance and no later January balance displays that January 29 entry. Its Date, Account, Institution, Class, Type and Balance all come from that entry in **Balance History**. An account with no observation in February contributes no February row. The summary shows the selected date range and the count and average of the actual displayed rows. Results update through Google Sheets formulas when the owner changes criteria or recorded balances change.

Balance History stores Month, Week, Quarter and Year as dates representing the start of their periods. The report chooses the stored Date, Week, Month, Quarter or Year column according to Frequency. Each distinct combination of Account ID and the selected period receives its own result row if it has a matching observation.

## Requirements and established behavior

- Issue #91 requires Monthly, Quarterly and Annually alongside Daily in the Frequency input. Define representative entries for each account and period, including observations sharing a date, missing period-end observations, partial periods and displayed dates. Apply Time range and filters, and keep the summary consistent with the results.
- The owner also approved Weekly frequency using the stored Sunday-start Week field. Weekly uses the same account-based selection, date boundaries, filters and reporting behavior as the other frequencies. Its implementation is confined to the report's dropdown and calculations, using the established Balance History schema and writer.
- The [Balance History Tracker foundation](0089-balance-history-tracker-report.md) establishes the six visible columns, calendar date semantics, inclusive dates, selected date range summary and Daily selection rule. The latest stored Time wins for entries on the same day, with the lowest Balance History row number breaking equal-time ties. The Date shown comes from the chosen entry.
- The [Balance History Tracker filters](0090-balance-history-tracker-filters.md) establish filtering before representative selection. Account matches by stable Account ID, and the other filters match the historical fields of each individual entry. Options derive from the full Balance History independently of all selections.
- Both report fields and filter options must continue to use Balance History as the only data source. The report uses the existing [reporting tab architecture](../reporting-tabs.md) and logical column mappings in Tab Layout.
- The owner approved storing Quarter and Year in Balance History, placing Month, Week, Quarter and Year immediately before Date Added and hiding all four period columns. Keep all other columns in their existing relative order. The application will populate all four period fields on future history entries.
- The owner requires a selected Frequency, a status message when Frequency is cleared, and a blank status cell when valid criteria produce report rows. Status messages omit instructions about adding rows.

The implementation scope covers the baseline workbook schema and initial setup, ongoing history writes and report calculations.

## Established Balance History schema and writes

The [Balance History tab definition](../../src/apps-script/server/config/tabs/balance-history-definition.json) specifies the following column order and visibility for initial workbook setup.

| Columns | Headers                                                                                                   | Visibility |
| ------- | --------------------------------------------------------------------------------------------------------- | ---------- |
| A–K     | Date, Time, Account, Account #, Account ID, Balance ID, Institution, Balance, Type, Class, Account Status | Visible    |
| L–O     | Month, Week, Quarter, Year                                                                                | Hidden     |
| P       | Date Added                                                                                                | Visible    |

The logical fields `quarter` and `year` have headers `Quarter` and `Year`, application ownership, 100-pixel widths, left alignment and `m/d/yyyy` number format, consistent with Month and Week. The `hiddenColumns` configuration contains `month`, `week`, `quarter`, `year`. All four period fields contain native spreadsheet dates stored as whole day numbers. [Sheets date and time values](https://developers.google.com/workspace/sheets/api/guides/formats#about_date_and_time_values)

Normal initial workbook setup creates the defined columns, applies the configured visibility and generates their Tab Layout mapping rows from the definition, including `balance-history` / `quarter` / `Quarter` and `balance-history` / `year` / `Year`, with the configured physical tab name and the normal Column Index, Column Letter and Reference formulas. Tab Layout resolves every field through its configured header, including Month and Week. The writers and report use those logical mappings independently of physical column positions and visibility. See [Tab Layout](0005-tab-layout-tab.md) and the [spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md).

The history writer computes every period from the balance observation's recorded Date using the calendar conventions established in the [Balance History design](0047-balance-history-tab.md). The common history writer converts the timestamp into the spreadsheet's local calendar date and a separate Time, and calculates the period fields from that date.

| Logical field | Stored value                                                                                 | Example for Date `12/19/2026` |
| ------------- | -------------------------------------------------------------------------------------------- | ----------------------------- |
| `month`       | First day of the observation's calendar month                                                | `12/1/2026`                   |
| `week`        | Sunday on or before the observation's date                                                   | `12/13/2026`                  |
| `quarter`     | First day of its calendar quarter (January 1, April 1, July 1 or October 1 of the same year) | `10/1/2026`                   |
| `year`        | January 1 of the observation's calendar year                                                 | `1/1/2026`                    |

The shared `createBalanceHistoryValues_` function and `balanceHistoryDateSerial_` in [BalanceHistory.ts](../../src/apps-script/server/BalanceHistory.ts) calculate and store the derived dates. For a one-based month `m`, the first month of the quarter is `1 + 3 × floor((m − 1) / 3)`. The builder prepares numeric date values before inserting or writing the new row. `BALANCE_HISTORY_COLUMNS` includes the new period fields in logical mapping resolution and writes. Both `recordBalanceHistory_` (individual entries, including Manual Balance Entry) and `recordPlaidBalanceHistoryBatch_` (Plaid balance imports) use the common builder and its standard row insertion, formatting, ordering and failure behavior. The writers resolve hidden columns by logical ID and populate them exactly as visible columns. The batch writer writes only mapped cells. Date Added reflects when the record was added. Month, Week, Quarter and Year describe the balance observation date. Weekly relies on the existing Week calculation and introduces no new schema fields or writer behavior.

## Proposed selection rules

Extend the dropdown in B5 to contain `Daily`, `Weekly`, `Monthly`, `Quarterly` and `Annually`, in that order. Default to Daily on creation. A cleared Frequency makes the report incomplete and requires the owner to select a frequency before results can appear. Continue using single-selection data validation with invalid choices rejected. Frequency alone does not activate the report. [Apps Script DataValidationBuilder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

Use calendar periods in the spreadsheet's time zone, based on each entry's stored Date. The selected Time range restricts the eligible observations before their periods are determined.

| Frequency | Group entries for each Account ID by                                                    | Mapped field |
| --------- | --------------------------------------------------------------------------------------- | ------------ |
| Daily     | Calendar day                                                                            | `date`       |
| Weekly    | Stored Week date                                                                        | `week`       |
| Monthly   | Calendar month and year                                                                 | `month`      |
| Quarterly | Calendar quarter and year (January–March, April–June, July–September, October–December) | `quarter`    |
| Annually  | Calendar year (January 1 through December 31)                                           | `year`       |

For every account and period with matching entries, choose exactly one entry using the following precedence.

1. Latest recorded Date in the period.
2. Latest recorded Time on that Date.
3. Lowest original source row number among entries with the same Date and Time, matching the existing Daily rule. The normal history writer places newer equal-timestamp entries before earlier ones.

This rule uses the recorded balance date and time. Date Added plays no part in selection. Account ID identifies the account even when its recorded display name, institution or classification changes. Each selected entry supplies all six visible fields, so the report preserves its historical context and its signed balance, including zero.

The end of each calendar period is the natural target of the selection. If matching observations exist on the period's final day, the latest one on that day wins. Otherwise choose the latest eligible observation recorded earlier within that period. Omit periods with no matching observation for that account, including when older history exists. The report samples recorded balances and does not carry forward values from earlier periods, interpolate missing balances or average balances within each period to construct its representative value.

Partial periods at either end of a selected Time range are eligible. For example, a Custom range of January 15 through March 20 allows a January observation only on or after January 15 and a March observation only on or before March 20. Monthly can return one entry for each of January, February and March, and Quarterly can return one entry for that portion of the first quarter. Existing Time range boundaries remain inclusive for every frequency and apply to each observation's actual Date before grouping, including the complete calendar boundaries of the This month, This quarter and This year presets.

Display the selected entry's actual Date using the existing date format. That date may differ between accounts in the same period. A synthetic period-end date would suggest that a balance was observed on a day for which no balance was recorded. Sort displayed results by actual Date descending and original source row number ascending, as in the existing Daily view.

Apply all filters before choosing the representative entry. For example, assume an account has a Savings entry on March 20 and a Checking entry on March 31. Monthly with the Savings Type selected returns March 20, because it is the latest eligible entry for that account in March. Clearing Type permits the March 31 entry to win. An Account selection still includes the account's older historical names through its Account ID.

## Example

Suppose the owner selects Custom, January 15 through April 15, 2026, with both accounts included. The following is an illustrative subset of Balance History, in source sheet order. Account A and Account B denote two distinct Account IDs.

| Source row | Date      | Time  | Account | Balance |
| ---------- | --------- | ----- | ------- | ------: |
| 2          | 4/30/2026 | 5 PM  | A       |    $900 |
| 3          | 4/12/2026 | 9 AM  | A       |    $250 |
| 4          | 3/31/2026 | 6 PM  | A       |    $200 |
| 5          | 3/31/2026 | 6 PM  | A       |    $190 |
| 6          | 3/31/2026 | 9 AM  | A       |    $175 |
| 7          | 3/27/2026 | 10 AM | B       |      $0 |
| 8          | 3/10/2026 | 9 AM  | A       |    $100 |
| 9          | 1/20/2026 | 9 AM  | A       |     $80 |
| 10         | 1/10/2026 | 9 AM  | B       |     $50 |

| Frequency | Selected source rows, in display order | Entry count | Average Balance |
| --------- | -------------------------------------- | ----------: | --------------: |
| Daily     | 3, 4, 7, 8, 9                          |           5 |         $126.00 |
| Weekly    | 3, 4, 7, 8, 9                          |           5 |         $126.00 |
| Monthly   | 3, 4, 7, 9                             |           4 |         $132.50 |
| Quarterly | 3, 4, 7                                |           3 |         $150.00 |
| Annually  | 3, 7                                   |           2 |         $125.00 |

Row 4 wins the equal-time tie and has a later Time than row 6. Row 7 displays March 27 and a real zero balance. February has no matching observations. The April 30 and January 10 entries fall outside the Time range, so they are excluded even in Annual frequency. The displayed date range summary is `1/15/2026 through 4/15/2026` for each frequency.

For Weekly, suppose Account A has matching observations on December 14 and 16 and Account B has a matching observation on December 17, all with stored Week `12/13/2026`. The report shows two rows: Account B on December 17 and Account A on December 16. Each Account ID and stored Week pair has its own representative.

## Calculation architecture

Extend the existing `installBalanceHistoryTrackerReport_` and `balanceHistoryTrackerFormula_` in [BalanceHistoryTrackerReportBootstrap.ts](../../src/apps-script/server/BalanceHistoryTrackerReportBootstrap.ts). Keep the layout, including the visible result formula in A10 and the hidden **Calc:Balance History Tracker** sheet. The existing helper supplies criteria state, effective From and To dates, resolved Account ID and filter choice lists. Frequency requires only the visible B5 cell. Use the normal header styling for both header ranges A1:B1 and D1:H1 on the calculation sheet. Column C remains a spacer. The report reads the stored period fields from Balance History and needs no extra helper columns or sheets.

The result formula already uses `COLUMN_REF`, the Sheets named function that resolves a tab and field ID to a source column using Tab Layout. Preserve its mapped inputs from `balance-history` (`date`, `account`, `institution`, `class`, `type`, `balance`, `accountId`, `time`, `month`, `quarter` and `year`) and original source row numbers. Add the mapped `week` input. These ranges include every source data row, including the hidden period columns. A single native array formula produces all six returned columns and expands into the result cells below A10.

Reuse the existing selection calculation with one grouping operation for all frequencies.

1. If the criteria state is incomplete, including a blank Frequency, return an empty result. Otherwise read Frequency from B5 and evaluate the existing combined filter and inclusive date conditions against the actual observation Date. Count the rows that match these conditions. If none match, return an empty result.
2. Assemble the aligned source fields in one array. Use the following internal column order: Date (1), Account (2), Institution (3), Class (4), Type (5), Balance (6), Account ID (7), Time (8), original source row number (9), Month (10), Quarter (11), Year (12), Week (13). These are positions inside the calculation array, independent of the source sheet's physical column order. Appending Week preserves the other frequency indexes. Filter all these fields together to preserve row identity. Select the internal period column index once from Frequency using `SWITCH`, with `Daily` = 1, `Weekly` = 13, `Monthly` = 10, `Quarterly` = 11 and `Annually` = 12. The selected index is a single number, so the formula can read each row's stored period through that index directly.
3. Sort matching entries by Account ID ascending, Date descending, Time descending and original source row number ascending. Each account's entries are together in chronological order, so the rows in each period are contiguous and the preferred representative is first. The stored period fields have the same calendar order as Date.
4. Produce a mask with one value per sorted row, using `MAP` over row positions `SEQUENCE(ROWS(sorted))`. Keep the first row. For each later row, compare the Account ID in internal column 7 and the selected period value with those same two fields on the preceding row, using `INDEX` with the row position and column index. Keep the row if either value differs. This means an account ID change always begins a new group, even when the period is identical. Pass the full mask to `FILTER(sorted,keep)` to retain exactly the latest row for every distinct pair of Account ID and period start date. No concatenated array key or separate array of computed periods is needed.
5. Sort the selected entries by Date descending and source row number ascending, then return the first six source fields. This keeps temporary calculation values out of the visible grid.

Use the existing `LET`, `FILTER`, `SORT`, `MAP` and `INDEX` formula approach. `LET` names intermediate arrays for reuse. `MAP` evaluates the keep calculation for each position and returns exactly one scalar flag per input position. The selection needs one sort of the matching rows and one adjacent comparison pass before the final display sort. The formula can evaluate against open-ended mapped ranges as existing reports do. [Sheets LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197) · [SORT](https://support.google.com/docs/answer/3093150) · [MAP](https://support.google.com/docs/answer/12568985) · [INDEX](https://support.google.com/docs/answer/3098242)

For example, if five different Account IDs have observations on the same date in December, all five observations remain in the results at every frequency, assuming each observation matches the filter criteria. A new observation for one of those accounts later in December replaces that account's representative at Monthly frequency. The other four representatives remain.

## Summary, status and capacity

The existing summary already derives its count and average directly from the visible result, allowing it to describe any frequency.

- A7 displays the effective selected Time range, with `All dates` when unbounded. As established in issue #89, it describes the scope of the search even when the first or last selected day has no representative observation. Switching frequency changes the sampling within this scope.
- A8 counts the actual displayed native dates in A10:A. Count each representative row once, including rows with a zero balance.
- F8 calculates the arithmetic mean of the numeric balances in F10:F. Each displayed representative carries equal weight, including zero and negative balances. Changing Frequency may change the number of displayed observations and their mean.
- A6 displays `Select a frequency to see balance history.` when Frequency is blank. The criteria state is `missing-frequency`, so results and summaries are empty. Frequency alone does not activate the report. When Custom is selected, missing or reversed dates prevent results even if other filters are selected. Any selected account, class, type or institution can activate an unbounded report when Time range is blank and Frequency is selected. A ready report with matches leaves A6 blank. A ready report with no matches shows `No matching balance entries.`, a zero count and a blank average. Formula errors use `Results unavailable. Check the results table.` and remain visible in the count and average. Status messages omit instructions about adding rows.

[Sheets COUNT](https://support.google.com/docs/answer/3093620) · [AVERAGE](https://support.google.com/docs/answer/3093615)

Each additional frequency produces at most as many rows as Daily for the same criteria. The existing report capacity, result area, date and currency formats, and row styling are sufficient. The original hidden sheet continues to calculate the filter choices from the entire history independently of the Frequency.

## Decisions, tradeoffs and data ownership

- Latest eligible observation within the period gives the owner a period-ending view using actual recorded data. Requiring an exact period-end observation would discard useful balances. Carrying earlier balances into empty periods would report an assumed balance without a matching observation. Showing the actual date makes the observation's age visible.
- The existing Daily tie rule avoids arbitrary duplicate selection and makes the new frequencies consistent with Daily. Grouping by ID preserves distinct accounts and historical labels. Applying filters before grouping means a displayed balance can be earlier than another recorded balance for the same account when the later entry falls outside the criteria.
- Storing Quarter and Year alongside the existing Month and Week uses the existing common history writer to calculate the two new values once. The report chooses a stored calendar field rather than recomputing dates for each selected history row. This simplifies grouping and makes the period values available for inspection. It adds two fields to each new history entry, with the assumption that the derived dates remain consistent with Date. The owner can edit history cells directly. This design introduces no auditing or repair of those edits.
- The native result formula selects all five frequencies using one shared algorithm. Weekly reuses the Week column already populated by the shared balance writer. Separate per-frequency formulas or stored summary tables would repeat calculations or introduce synchronizing writes. The owner retains source data in Balance History, and the report only reads mapped ranges and its existing controls, using the bound spreadsheet and its current permissions. There are no new APIs, services, credentials or external financial data transfers.

The design relies on the previously established Balance History date, time and account identity conventions. The owner approved the stored period columns, their order and visibility, and the new logical mappings. Each group uses Account ID and the selected stored period value. The earlier report requirements establish the meaning of the selected date range summary. Verification of the calculated grouping in Google Sheets remains necessary.

## Implementation validation

- Keep the established schema and `BalanceHistory.spec.ts` checks passing. They cover the exact configured order, four hidden period fields and logical IDs and formats, period fields derived from the observation Date on individual entries and Plaid batch imports, logical mapping resolution and ordinary service failure behavior.
- Check initial setup on a synthetic empty workbook. Verify the exact source layout, mapping records for all fields including Quarter and Year and their Column Index, Column Letter and Reference formulas, and the four hidden period columns.
- Extend `BalanceHistoryTrackerReportBootstrap.spec.ts` before changing implementation. Verify B5 includes all five exact options with Daily as the initial value, the result formula references B5, includes the mapped Week field, and filters before grouping. Verify the complete mapped source fields, the scalar internal period index (including Weekly = 13), date/time/source-row ordering, one keep flag per sorted row, both account and period comparisons, output columns and formula construction.
- In Google Sheets, use illustrative Balance History data with the stored period fields populated. Reproduce the examples above and verify the five distinct accounts with the same observation Date produce five rows for each frequency. Add a later matching observation for just one account and confirm Monthly and Weekly each replace only that account's row in the corresponding populated period. Verify Daily remains consistent, a cleared frequency prompts for selection and suppresses the report, and valid results leave A6 blank. For each frequency, compare the selected full rows, dates, ordering, count and average with expected values.
- Exercise exact period-end observations, missing period-end observations, incomplete current periods, a Custom range cutting through both endpoint periods, a single date and a period with no observations. Verify an earlier out-of-range balance cannot appear. Include December and January from separate years, quarter transitions, and a leap-year February to confirm calendar grouping, including repeated month/quarter numbers in different years.
- Verify Weekly selects the latest matching observation for each distinct Account ID and stored Week date, including multiple observations for the same account and distinct accounts sharing that Week date.
- Exercise same-date differing times and identical date/time ties from manual and Plaid history, two Account IDs with the same display name, historical account renames, zero and signed balances, and blank historical institution values. Verify the latest qualifying entry supplies each displayed field.
- Verify every filter separately and in combination, including a later entry that does not match but an earlier entry in the same period that does. Confirm filter choices remain independently sourced from history, and an Account selection uses ID across names. Verify that frequency changes retain selected criteria and that source changes recalculate results.
- Verify blank criteria, filter-only criteria, All dates, incomplete and reversed Custom dates, zero matches, a genuine zero average, and result expansion errors. Confirm valid selections keep their effective date summary and all summaries describe the current sampled output. Confirm logical mappings still work when source columns move.
- Run the colocated spec and full `npm test` suite after implementation, and verify the calculated behavior in Sheets, since formula-construction unit tests do not evaluate native Sheets formulas.
