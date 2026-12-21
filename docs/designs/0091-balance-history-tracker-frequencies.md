# Balance History Tracker monthly, quarterly and annual views

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#91 — Add monthly, quarterly, and annual balance history views](https://github.com/sferguson12/common-cents/issues/91), part of the [Balance History Tracker epic #88](https://github.com/sferguson12/common-cents/issues/88).

## Overview

The owner selects a Time range, any combination of Account, Class, Type and Institution filters, and a Frequency in the existing **Balance History Tracker** report. Daily shows the latest recorded balance for each account on each matching day. Monthly, Quarterly and Annually will show the latest matching recorded balance for each account in each calendar month, quarter or year, respectively.

For example, when reviewing a year at Monthly frequency, an account with a January 29 balance and no later January balance displays that January 29 entry. Its Date, Account, Institution, Class, Type and Balance all come from that entry in **Balance History**. An account with no observation in February contributes no February row. The summary shows the selected date range and the count and average of the actual displayed rows. Results update through Google Sheets formulas when the owner changes criteria or recorded balances change.

## Requirements and established behavior

- Issue #91 requires Monthly, Quarterly and Annually alongside Daily in the Frequency input. Define representative entries for each account and period, including observations sharing a date, missing period-end observations, partial periods and displayed dates. Apply Time range and filters, and keep the summary consistent with the results.
- The [Balance History Tracker foundation](0089-balance-history-tracker-report.md) establishes the six visible columns, calendar date semantics, inclusive dates, selected date range summary and Daily selection rule. The latest stored Time wins for entries on the same day, with the lowest Balance History row number breaking equal-time ties. The Date shown comes from the chosen entry.
- The [Balance History Tracker filters](0090-balance-history-tracker-filters.md) establish filtering before representative selection. Account matches by stable Account ID, and the other filters match the historical fields of each individual entry. Options derive from the full Balance History independently of all selections.
- Both report fields and filter options must continue to use Balance History as the only data source. The report uses the existing [reporting tab architecture](../reporting-tabs.md) and logical column mappings in Tab Layout.

## Proposed selection rules

Extend the dropdown in B5 to contain `Daily`, `Monthly`, `Quarterly` and `Annually`, in that order. Default to Daily, and interpret a cleared Frequency as Daily, consistent with its current behavior. Continue using single-selection data validation with invalid choices rejected. Frequency alone does not activate the report. [Apps Script DataValidationBuilder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

Use calendar periods in the spreadsheet's time zone, based on each entry's stored Date. The selected Time range restricts the eligible observations before their periods are determined.

| Frequency | Group entries for each Account ID by                                                    |
| --------- | --------------------------------------------------------------------------------------- |
| Daily     | Calendar day                                                                            |
| Monthly   | Calendar month and year                                                                 |
| Quarterly | Calendar quarter and year (January–March, April–June, July–September, October–December) |
| Annually  | Calendar year (January 1 through December 31)                                           |

For every account and period with matching entries, choose exactly one entry using the following precedence.

1. Latest recorded Date in the period.
2. Latest recorded Time on that Date.
3. Lowest original source row number among entries with the same Date and Time, matching the existing Daily rule. The normal history writer places newer equal-timestamp entries before earlier ones.

This rule uses the recorded balance date and time. Date Added plays no part in selection. Account ID identifies the account even when its recorded display name, institution or classification changes. Each selected entry supplies all six visible fields, so the report preserves its historical context and its signed balance, including zero.

The end of each calendar period is the natural target of the selection. If matching observations exist on the period's final day, the latest one on that day wins. Otherwise choose the latest eligible observation recorded earlier within that period. Omit periods with no matching observation for that account, including when older history exists. The report samples recorded balances and does not carry forward values from earlier periods, interpolate missing balances or average balances within each period to construct its representative value.

Partial periods at either end of a selected Time range are eligible. For example, a Custom range of January 15 through March 20 allows a January observation only on or after January 15 and a March observation only on or before March 20. Monthly can return one entry for each of January, February and March, and Quarterly can return one entry for that portion of the first quarter. This also applies to an incomplete current month, quarter or year and to a rolling Last 12 months range. Existing Time range boundaries remain inclusive, including the complete calendar boundaries of the This month, This quarter and This year presets.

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
| Monthly   | 3, 4, 7, 9                             |           4 |         $132.50 |
| Quarterly | 3, 4, 7                                |           3 |         $150.00 |
| Annually  | 3, 7                                   |           2 |         $125.00 |

Row 4 wins the equal-time tie and has a later Time than row 6. Row 7 displays March 27 and a real zero balance. February has no matching observations. The April 30 and January 10 entries fall outside the Time range, so they are excluded even in Annual frequency. The displayed date range summary is `1/15/2026 through 4/15/2026` for each frequency.

## Calculation architecture

Extend the existing `installBalanceHistoryTrackerReport_` and `balanceHistoryTrackerFormula_` in [BalanceHistoryTrackerReportBootstrap.ts](../../src/apps-script/server/BalanceHistoryTrackerReportBootstrap.ts). Keep the layout, including the visible result formula in A10 and the hidden **Calc:Balance History Tracker** sheet. The existing helper supplies criteria state, effective From and To dates, resolved Account ID and filter choice lists. Frequency requires only the visible B5 cell. No additional helper columns, sheets, stored period fields or source write operations are needed.

The result formula already uses `COLUMN_REF`, the Sheets named function that resolves a tab and field ID to a source column using Tab Layout. Preserve its eight mapped inputs from `balance-history` (`date`, `account`, `institution`, `class`, `type`, `balance`, `accountId` and `time`) and original source row numbers. A single native array formula produces all six returned columns and expands into the result cells below A10.

Reuse the existing selection calculation with one grouping operation for all frequencies.

1. If the existing criteria state is incomplete, return an empty result. Otherwise read Frequency from B5 and evaluate the existing combined filter and inclusive date conditions. Count the rows that match these conditions. If none match, return an empty result. Select all the matching fields together to preserve row identity.
2. Sort matching entries by Account ID ascending, Date descending, Time descending and original source row number ascending. This places the entries for each account together and orders all entries in each calendar period from the preferred representative onwards.
3. For each sorted entry, calculate an internal period identifier from its Date using the selected Frequency. Use the Date itself for Daily and the first calendar day of the corresponding month, quarter or year for the other choices. For a stored date `d`, these identifiers can be calculated with `DATE(YEAR(d),MONTH(d),1)`, `DATE(YEAR(d),1+3*INT((MONTH(d)-1)/3),1)` and `DATE(YEAR(d),1,1)` respectively. They are used only to determine membership in a period. Calculating the identifiers after filtering avoids assigning periods to unused source rows.
4. Retain the first sorted entry and any entry whose Account ID or period identifier differs from that of the preceding entry. Dates within each account are chronological, so each group is contiguous. Adjacent comparison selects exactly the first row of every account and period group, including when only one result exists.
5. Sort the selected entries by Date descending and source row number ascending, then return the first six source fields. This keeps temporary calculation values out of the visible grid.

Use the existing `LET`, `FILTER`, `SORT` and `MAP` formula approach. `LET` names intermediate arrays for reuse. `MAP` can derive a single period identifier for each sorted Date and a single keep flag for each position, so the selection requires one sort of the matching rows and one adjacent comparison pass before the existing final display sort. There is no repeated search of the full history for each account and period. The formula can evaluate against open-ended mapped ranges as existing reports do. [Sheets LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197) · [SORT](https://support.google.com/docs/answer/3093150) · [MAP](https://support.google.com/docs/answer/12568985) · [DATE](https://support.google.com/docs/answer/3092969) · [YEAR](https://support.google.com/docs/answer/3093061) · [MONTH](https://support.google.com/docs/answer/3093052) · [INT](https://support.google.com/docs/answer/3093490)

## Summary, status and capacity

The existing summary already derives its count and average directly from the visible result, allowing it to describe any frequency.

- A7 displays the effective selected Time range, with `All dates` when unbounded. As established in issue #89, it describes the scope of the search even when the first or last selected day has no representative observation. Switching frequency changes the sampling within this scope.
- A8 counts the actual displayed native dates in A10:A. Count each representative row once, including rows with a zero balance.
- F8 calculates the arithmetic mean of the numeric balances in F10:F. Each displayed representative carries equal weight, including zero and negative balances. Changing Frequency may change the number of displayed observations and their mean.
- A6 keeps the existing status behavior. Frequency alone does not activate the report. When Custom is selected, missing or reversed dates prevent results even if other filters are selected. Any selected account, class, type or institution can activate an unbounded report when Time range is blank. A ready report with no matches shows the existing empty message, a zero count and a blank average. Formula errors, including insufficient space for the calculated result, use the existing error message and remain visible in the count and average.

[Sheets COUNT](https://support.google.com/docs/answer/3093620) · [AVERAGE](https://support.google.com/docs/answer/3093615)

Each additional frequency produces at most as many rows as Daily for the same criteria. The existing report capacity, result area, date and currency formats, and row styling are sufficient. The original hidden sheet continues to calculate the filter choices from the entire history independently of the Frequency.

## Decisions, tradeoffs and data ownership

- Latest eligible observation within the period gives the owner a period-ending view using actual recorded data. Requiring an exact period-end observation would discard useful balances. Carrying earlier balances into empty periods would report an assumed balance without a matching observation. Showing the actual date makes the observation's age visible.
- The existing Daily tie rule avoids arbitrary duplicate selection and makes the new frequencies consistent with Daily. Grouping by ID preserves distinct accounts and historical labels. Applying filters before grouping means a displayed balance can be earlier than another recorded balance for the same account when the later entry falls outside the criteria.
- The native result formula can select all four frequencies using one shared algorithm. Separate per-frequency formulas or stored summary tables would repeat calculations or introduce synchronizing writes. The owner retains source data in Balance History, and the report only reads mapped ranges and its existing controls, using the bound spreadsheet and its current permissions. There are no new APIs, services, credentials or external financial data transfers.

The proposal relies on the previously established Balance History date, time and account identity conventions. The sampling rules, actual Date presentation and partial-period behavior above are the decisions submitted for human approval. The earlier report requirements establish the meaning of the selected date range summary. No further unresolved decisions are required for this scope.

## Implementation validation

- Extend `BalanceHistoryTrackerReportBootstrap.spec.ts` before changing implementation. Verify B5 includes all four exact options with Daily as the initial value, the result formula references B5, and the formula filters before grouping. Verify mapped source fields, date/time/source-row ordering, correct frequency keys, adjacent account and period comparisons, output columns and formula construction.
- In Google Sheets, populate illustrative Balance History entries and reproduce the example above for each frequency. Verify Daily is unchanged and a cleared frequency behaves as Daily. For each frequency, compare the selected full rows, dates, ordering, count and average with expected values.
- Exercise exact period-end observations, missing period-end observations, incomplete current periods, a Custom range cutting through both endpoint periods, a single date and a period with no observations. Verify an earlier out-of-range balance cannot appear. Include December and January from separate years, quarter transitions, and a leap-year February to confirm calendar grouping, including repeated month/quarter numbers in different years.
- Exercise same-date differing times and identical date/time ties from manual and Plaid history, two Account IDs with the same display name, historical account renames, zero and signed balances, and blank historical institution values. Verify the latest qualifying entry supplies each displayed field.
- Verify every filter separately and in combination, including a later entry that does not match but an earlier entry in the same period that does. Confirm filter choices remain independently sourced from history, and an Account selection uses ID across names. Verify that frequency changes retain selected criteria and that source changes recalculate results.
- Verify blank criteria, filter-only criteria, All dates, incomplete and reversed Custom dates, zero matches, a genuine zero average, and result expansion errors. Confirm valid selections keep their effective date summary and all summaries describe the current sampled output. Confirm logical mappings still work when source columns move.
- Run the colocated spec and full `npm test` suite after implementation, and verify the calculated behavior in Sheets, since formula-construction unit tests do not evaluate native Sheets formulas.
