# Net Worth Tracker

**Status** — Proposal requiring human review and approval before implementation.

[Issue #137 — Create a Net Worth Tracker report](https://github.com/sferguson12/common-cents/issues/137)

## How the report works

Choose an **End Date** and a **Period Unit** on one **Net Worth Tracker** tab. The report shows net worth on that date and a line chart of Assets, Liabilities and Net Worth. Below the chart, each column represents one period. Read down a column to see the change in net worth, the two class totals, the groups within each class and the accounts that make up each group.

For each period the report sets a **cutoff**, the last date it can use for that column. It finds each account's latest recorded balance through that date. The same balances feed the account rows, subtotals, chart and headline. Changing either selection or a source balance recalculates the report in Google Sheets.

## Requirements and approved decisions

- Issue #137 requires Week, Month, Quarter and Year, with up to 12 intervals ending at the selected date. Shorter histories show only the periods for which data exists.
- The graph sits above the supporting detail. The detail shows net worth, percentage change, class totals, grouped subtotals and individual balances. Use the example's hierarchy and the [Balance History Tracker presentation](0125-balance-history-tracker-presentation.md).
- The owner approved carrying balances forward. If savings last recorded $1,000 in January and has no February observation, February still includes $1,000. This applies even when the last observation predates the displayed window.
- The owner approved the calendar boundaries and cutoffs below. Use the existing latest-entry rule for each account and the established sign convention for liabilities. [Balance History Tracker frequencies](0091-balance-history-tracker-frequencies.md) · [Balances](0056-balances-report.md)
- Hidden accounts are excluded throughout the report. Current Class and Group edits apply across the displayed history.
- End Date defaults to today and Period Unit defaults to Month.
- Show balances to the nearest dollar and percentage changes to one decimal place. Use full precision for calculations. An increase in net worth produces a positive percentage change, including when the starting value is negative.

The layout and calculation approach below describe how to implement these decisions.

## Periods and account selection

Use calendar periods in the spreadsheet's time zone. Count the period containing End Date as one of the 12. Its cutoff is End Date itself. For each earlier period use its last calendar day. Show the cutoffs from oldest to newest. [Sheets date values](https://developers.google.com/workspace/sheets/api/guides/formats) · [WEEKDAY](https://support.google.com/docs/answer/3092985) · [EOMONTH](https://support.google.com/docs/answer/3093044)

| Period Unit | Calendar boundaries                 | Cutoffs ending December 28, 2026, newest first |
| ----------- | ----------------------------------- | ---------------------------------------------- |
| Week        | Sunday through Saturday             | Dec 28, Dec 26, Dec 19                         |
| Month       | First through last day of the month | Dec 28, Nov 30, Oct 31                         |
| Quarter     | Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec  | Dec 28, Sep 30, Jun 30                         |
| Year        | January 1 through December 31       | Dec 28, Dec 31, 2025 and Dec 31, 2024          |

For example, 12 quarters ending December 28, 2026 start with the March 31, 2024 cutoff. The December 2026 column includes only observations through December 28. The report uses actual cutoff dates as headings so the partial period is visible.

Use the account roster from **Accounts** as in Balances. Include accounts marked **Show** with at least one balance dated on or before End Date. This includes closed accounts and recorded zeros. Exclude **Hide** and accounts with no qualifying history. Use the current Name, Class and Group for all columns so each account has a consistent place in the table. A blank Group appears as **Ungrouped**. An edit to Visibility or Class can change past totals. Renaming or regrouping changes the labels or subtotals. Balance History records Class and Type but has no Group field. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Balance History definition](../../src/apps-script/server/config/tabs/balance-history-definition.json)

Start with the 12 candidate cutoffs and omit those earlier than the first qualifying observation across the included accounts. If there are none, show the empty state. Keep every subsequent period, including periods without new observations.

For each **Account ID**, select the latest recorded **Date** on or before the cutoff. Apply the same rule as Balance History Tracker when that date has multiple entries. The latest stored **Time** wins. If Date and Time both match, take the entry with the lowest original Balance History row number. Date Added plays no part. Account ID keeps accounts with identical names distinct. [Daily selection rule](0089-balance-history-tracker-report.md) · [Period selection rule](0091-balance-history-tracker-frequencies.md)

Leave the account cell blank before its first balance. Display a recorded zero as $0. Carry the last recorded amount through later cutoffs until a newer observation replaces it, including after closure. A closing balance of zero therefore removes the account's contribution without erasing its history. Use recorded balances only. Opening balances, transaction activity and projected adjustments are outside the calculation.

## Totals and change

Sum the account cells within each group and within each class. Count each account once. Leave a group subtotal blank until its first account has a balance. An empty class has a zero total in a populated period. Preserve the recorded signs. Positive liabilities are amounts owed and negative liabilities are credits. **Net Worth** equals **Assets minus Liabilities**.

For each period after the first displayed one, calculate **% Change** as (current net worth − prior net worth) ÷ |prior net worth|, using the immediately preceding period. Moving from −$100 to −$50 gives +50.0%. Moving from −$100 to $50 gives +150.0%. Leave the first change and any change from a zero baseline blank. Use the full amounts before display rounding.

For example, the owner selects February 20 with Month as the unit. Savings recorded $1,000 in January and had no February update. A card first recorded $100 owed on February 10. There is no earlier history.

| Detail          |     Jan 31 |     Feb 20 |
| --------------- | ---------: | ---------: |
| **Net Worth**   | **$1,000** |   **$900** |
| % Change        |            |     −10.0% |
| **Assets**      | **$1,000** | **$1,000** |
| Banking         |     $1,000 |     $1,000 |
| Savings         |     $1,000 |     $1,000 |
| **Liabilities** |     **$0** |   **$100** |
| Credit Cards    |            |       $100 |
| Card            |            |       $100 |

The headline reads $900. The chart plots the three bold totals for each date. A card credit of $100 would produce liabilities of −$100 and net worth of $1,100.

## Layout and controls

Use columns A:M, with a 260-pixel label column and twelve 120-pixel period columns. Fill from B toward M, leaving unused columns blank. Use Overpass, hidden gridlines, the configured report colors and the shared green banner with its gold border. Follow the [Balance History Tracker layout](0125-balance-history-tracker-presentation.md) and [Balances group styles](0120-balances-tab-presentation.md).

| Location      | Content                                                                                                                                                      |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1:M2         | Uppercase Application Name from Settings above **Net Worth Tracker**, with the bundled Common Cents logo at the right.                                       |
| Row 3         | White spacer.                                                                                                                                                |
| Row 4         | **End Date** in A4 with input B4. **Period Unit** in C4 with dropdown D4. Show the period count and unit at the right, for example **6 quarters available**. |
| A5:M5         | Status message.                                                                                                                                              |
| Rows 6–7      | Green summary bar with **Net Worth as of** and the selected date on the left, and the last net worth on the right.                                           |
| A8:M17        | **Net Worth Over Time** line chart. Reserve enough height for the chart and legend.                                                                          |
| Row 18        | **Period Ending** and the cutoff dates.                                                                                                                      |
| Rows 19–20    | **Net Worth** and **% Change**.                                                                                                                              |
| Row 21 onward | **Assets** then **Liabilities**, each followed by its groups and their accounts.                                                                             |

Freeze rows 1–5 to keep the controls and status visible while scrolling. Use the Tracker's light label cells and green input fill. Start with today's date in the spreadsheet and **Month**. The date picker accepts a calendar date and the dropdown accepts only the four period units. A selected date stays in place until edited. [Date and list validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder) · [TODAY](https://support.google.com/docs/answer/3092984)

Use dark teal class headings with white bold text and gold dividers. Give group headings the light teal treatment and bold subtotals. Sort groups alphabetically within each class, then account names within each group, using Account ID to break name ties. Indent account labels and stripe the account rows. Use the Tracker's `m/d/yyyy` dates. Right-align signed currency and show the headline, totals, subtotals and account amounts to the nearest dollar, as on Balances. Show percentages to one decimal place and use the configured negative amount color for declines. Format generated headings by row type so the styling follows groups as they move. [Conditional formatting](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder)

Use a native Sheets line chart with dates on the horizontal axis and one automatically scaled dollar axis. Display whole dollars on the axis and in point labels while plotting the full values. Show a right-side legend for Assets in green, Liabilities in red and Net Worth in blue using the workbook palette. Show points so a single period is visible. Keep the title independent of the unit and put the actual count and unit beside the controls. Use the existing [Cash Flow Forecast chart setup](../../src/apps-script/server/CashFlowForecastReportBootstrap.ts) as the placement pattern. [Apps Script line chart](https://developers.google.com/apps-script/reference/spreadsheet/embedded-line-chart-builder)

## Calculation and setup

Add `net-worth-tracker` after Balance History Tracker in the workbook manifest. Define the report and hidden **Calc:Net Worth Tracker** sheet in `net-worth-tracker-definition.json`. Register a dedicated installer in the clean workbook setup path and advance the workbook definition revision. Follow the [reporting tab architecture](../reporting-tabs.md) for static formatting, formula installation and sheet ownership.

The hidden sheet holds intermediate results for the report. Read the source columns through `COLUMN_REF`, which resolves logical fields using the workbook's Tab Layout mappings. Use Accounts `accountId`, `name`, `class`, `group`, `visibility` and Balance History `accountId`, `date`, `time`, `balance`. Use Settings `setting` and `value` for the banner. Neither report sheet needs its own Tab Layout entries.

| Calculation range | Responsibility                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------- |
| A1:B5             | Selection state, first qualifying date, count and calculation status.                                 |
| D1:G13            | One header row and up to 12 rows of cutoff, Assets, Liabilities and Net Worth in chronological order. |
| J1:M13            | Chart headers and the same summary rows when the report is ready.                                     |
| A16:P             | One row per included account with ID, Name, Class, Group and up to 12 numeric balance cells.          |

1. Derive the candidate cutoffs from the controls. Filter observations through End Date for the shown account IDs. Sort by Account ID, Date descending, Time descending and original row ascending. Bind the sorted inputs once in the account calculation. For each account and active cutoff take the first qualifying amount from that ordering. Include earlier observations in the search even when the first displayed period starts later. [LET](https://support.google.com/docs/answer/13190535) · [SORT](https://support.google.com/docs/answer/3093150) · [MAKEARRAY](https://support.google.com/docs/answer/12569202)
2. Calculate the cutoffs in D2:D13 independently of the account matrix. The matrix reads these dates. Derive class totals and net worth in E2:G13 from the matrix. Use the same dates and totals for the visible headings, summary and headline. Leave unused rows without dates or amounts.
3. Generate the detail from the account matrix, using the class totals from the summary. Emit the two class rows, each group subtotal and the corresponding account rows in one expanding result. Use a hidden column N for row type so conditional formatting can distinguish class, group and account rows even when their labels match. Leave unused period cells blank.

4. Use the visible status to gate the chart source. When the report is ready, show the populated D2:G13 results in J2:M13. The chart reads J1:M13 with one header row and includes hidden source dimensions. This keeps a detail error from leaving a valid-looking chart on screen. [Embedded chart ranges and hidden dimensions](https://developers.google.com/apps-script/reference/spreadsheet/embedded-chart-builder)

Use native formulas so control and source changes update the existing chart and table together. One account matrix avoids a separate history search for every chart series and subtotal. Its output grows with account count, while the history can grow independently. Size the calculation sheet for at least the allocated Accounts data rows plus 15 fixed rows. Size the report for at least 20 fixed rows, two class rows and twice the allocated Accounts data rows, allowing one group per account. Keep the configured minimum grid sizes when larger.

## Empty results, failures and ownership

Prompt for a missing or invalid End Date or Period Unit. With valid selections and no qualifying history, show **No balance history through the selected end date.** Suppress the headline amount, chart points, dates and detail in these states. With results, leave the status blank.

Distinguish formula or capacity errors from empty history. Check the calculation ranges and the expanding detail at A21 for errors before displaying the headline and chart. If a result cannot fit, identify the affected sheet in the status and suggest adding rows there. For other calculation errors show **Net worth unavailable. Check the report calculations.** The detail and its inputs depend on the selection and calculation state alone. The visible status reads their results, so it can hide the headline and plotted values without creating a circular reference.

Setup writes only to the new report and its calculation sheet. Use the existing bootstrap failure path for spreadsheet service errors. The financial data and chart stay in the owner's spreadsheet under the existing permissions. The report needs no external service, new credentials or copies of the underlying history.

## Validation plan

- Confirm that a new report starts with today's date in the spreadsheet's time zone and Month selected.
- Exercise every unit across calendar boundaries, including a Sunday, leap day, quarter boundary and year change. Verify partial final periods, exactly 12 cutoffs, shorter history and no history through End Date.
- Check pre-window balances, missing observations, several observations on a date, exact ties, a later entry on the same day as End Date and an entry dated after End Date. Confirm missing amounts stay blank and recorded zeros remain visible.
- Hide an account and confirm that its row and contribution disappear from all periods. Change a shown account's Class and Group and verify that the full history moves to the new section and all affected totals update. Exercise closed and ungrouped accounts, identical names, repeated group names across classes and a liability credit.
- Check both negative starting values in the examples, a decline, a zero baseline and the first displayed period. Use fractional balances to confirm that the displayed amounts round to whole dollars and percentages to one decimal place. Reconcile account rows, subtotals, class totals, changes, headline and plotted points using the unrounded values.
- Verify a single point, then switch from 12 to fewer periods and to an empty result. Check that outdated dates and values disappear. Move a mapped source column and change an account's group. Check that the chart and detail update together.
- Verify the installed controls, chart source, capacity and failure states in the colocated bootstrap spec. Review the rendered report beside Balance History Tracker. Check formula structure after interpolation and run the configuration validator and full test suite during implementation.
