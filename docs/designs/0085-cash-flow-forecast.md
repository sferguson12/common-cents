# Cash Flow Forecast

**Status** — Revised proposal for human review before implementation.

Related issue [#85 — Add a two-account cash flow forecast](https://github.com/sferguson12/common-cents/issues/85).

## Overview

The owner opens **Cash Flow Forecast**, selects a spending account and a savings account, and enters the number of days to look ahead. The settings show each account's reported balance, adjustment for outstanding past transactions, and starting balance. The table below shows daily activity, balances and the combined total. A line chart beside the table shows the spending balance over time. Negative spending and savings balances stand out, helping the owner decide when to transfer savings to spending before a payment is due.

The forecast uses one Common Cents report sheet. **Accounts** supplies account choices and identities, **Balance History** supplies the latest reported balance, and **Transactions** supplies outstanding Manual entries. **Tab Layout** maps logical data fields to their actual sheet columns. Google Sheets formulas in Cash Flow Forecast calculate the results from these sources. Only the dropdown choices and their account IDs occupy hidden columns on the report.

## Requirements and established behavior

- Provide independent, single-selection Spending Account and Savings Account controls, each offering any visible Asset account.
- Show Current Balance, Past Transactions and Starting Balance for each selected account.
- Forecast up to 90 days ahead, with one row per calendar date including today. Display Spending Activity, Spending Balance, Savings Activity, Savings Balance and Total.
- Display a spending balance line chart with an automatic vertical scale, and conditionally highlight spending and savings balances strictly below zero in the table. Update the table and chart when the settings or source data change.
- The owner clarified that the only financial inputs are the latest reported balance and Manual transactions awaiting matching. Past Transactions adjusts Starting Balance for entries dated before today. Entries dated today and later contribute to activity on their respective dates. This applies to every selected account, regardless of its Source.
- The owner approved a single report sheet with the formula relationships described below.
- The existing [reporting tab architecture](../reporting-tabs.md) lets a managed report own its layout and formulas. The report publishes no logical column mappings in Tab Layout.
- Transactions use stable Account IDs and signed amounts. Withdrawals and outgoing transfers are negative. Deposits and incoming transfers are positive. Future-dated Manual entries can represent planned payments. A Manual transaction awaiting matching has `flaggedForMatching: true` in its Metadata. Matching clears the flag and changes the retained row's Source to the imported source. [Transactions](0001-transactions-tab.md) · [Manual entry](0020-manual-transaction-entry.md) · [Matching](0017-match-manual-transactions.md)

The forecast projects recorded transactions. Creating recurring schedules, predicting unrecorded payments and initiating bank transfers are outside this issue.

## Report layout and controls

Use the sheet name **Cash Flow Forecast**, logical report ID `cash-flow-forecast`, placed immediately after **Balances** in the workbook's configured order. Use the established workbook font, report colors, date format and signed currency format with two decimal places.

| Range    | Content                                                                             |
| -------- | ----------------------------------------------------------------------------------- |
| A1:E1    | Merged title `CASH FLOW FORECAST`, left aligned                                     |
| F1       | Today's date, right aligned                                                         |
| A2:F2    | Blank spacing row                                                                   |
| A3       | Settings heading                                                                    |
| B3:C3    | Merged Account Selection heading                                                    |
| D3:F3    | Current Balance, Past Transactions, Starting Balance                                |
| A4       | Spending Account label                                                              |
| B4:C4    | Merged Spending Account dropdown                                                    |
| A5       | Savings Account label                                                               |
| B5:C5    | Merged Savings Account dropdown                                                     |
| D4:F5    | The three summary balances for each account                                         |
| A6:B6    | Forecast Days label in A6 and left-aligned numeric input in B6, default 45          |
| A7:F7    | Brief message when the report is waiting for valid settings or a recorded balance   |
| A8:F8    | Blank spacing row                                                                   |
| A9:F9    | Date, Spending Activity, Spending Balance, Savings Activity, Savings Balance, Total |
| A10:F100 | Up to 91 daily rows, today and 90 following days                                    |
| H2:N     | Spending Account Forecast line chart                                                |

Use the workbook's green accent background, header text color and 11-point font size across A1:F1, so the uppercase title and right-aligned date form one continuous header bar consistent with the other report tabs. Leave row 2 blank before the settings headings in row 3. Leave row 8 blank between the status and the table headings in row 9. Set each of columns B:F to a width of 100 pixels. Leave G as the gap between the table and chart. A:N are visible. Hide O:P, which contain the dropdown choice pairs. Apply alternating row banding to A10:F100 with `presentation.rowColors[0]` for the first row color and `presentation.rowColors[1]` for the second, matching the other report and data tabs. Use the Transaction Tracker's `#DCFCE7` input fill on both merged account dropdowns in B4:C5 and Forecast Days in B6. Conditionally format Spending Balance in C10:C100 and Savings Balance in E10:E100 using the configured negative amount text color when a cell's numeric value is less than zero. Display zero activity amounts as blank through number formatting. Zero balance values remain visible. [Apps Script conditional formatting](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder) · [Column visibility](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#hideColumns(Integer,Integer)>)

Both account dropdowns start blank, share a dynamically calculated options range, and reject values outside that range. B6 starts at 45 and accepts whole numbers from 1 to 90 through a native Sheets custom formula validation rule. [Apps Script data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

### Account choices and readiness

Use Accounts rows with `visibility = Show`, `class = Asset`, and a populated `accountId` and `name`. Both controls offer the same choices regardless of Type or Source. Display current account name and institution together, such as `Checking — Example Bank`, or only the name when institution is blank. The owner previously confirmed that the combination distinguishes accounts. Sort choices alphabetically and map the display label to the stable Account ID. Use the ID for balance and transaction lookups. [Transaction Tracker account labels](0073-transaction-tracker-category-account-filters.md#account-identity-and-labels)

Use a single formula at O2 to produce two columns, the label in O and corresponding Account ID in P. Both merged dropdowns, B4:C4 and B5:C5, use the O2:O values as their dropdown range. B4 and B5 hold the respective selected labels. The ID columns are hidden. The two roles must resolve to different IDs to avoid counting one balance twice in Total.

An eligible account with no balance history remains selectable. Its summary remains blank until a balance is recorded. An account whose current label or eligibility changes may need to be reselected. Fill the summary for each individually selected account with a reported balance, even while the other selection or Forecast Days is incomplete.

The local formula at A7 evaluates these conditions in order. The Date and other forecast columns and chart series remain empty while a message is displayed.

| Condition                                                      | Message or result                                |
| -------------------------------------------------------------- | ------------------------------------------------ |
| Either selection is blank or no longer resolves to an option   | Select a spending account and a savings account. |
| Both selections resolve to the same Account ID                 | Select two different accounts.                   |
| Either selected account has no recorded balance                | Record a balance for each selected account.      |
| Forecast Days is blank or outside the valid whole-number range | Enter Forecast Days from 1 to 90.                |
| Ready                                                          | A7 is empty and the forecast appears.            |

An actual numeric zero balance represents a valid recorded balance. A missing balance history record represents missing data. A mapped-source or formula failure surfaces as an error rather than a plausible zero, a flat forecast or an incomplete-selection message.

## Forecast calculations

### Source references

Use `COLUMN_REF(tab_id, column_id)` to resolve the source ranges through Tab Layout. The following logical fields supply the forecast data.

| Logical source    | Logical fields                                            |
| ----------------- | --------------------------------------------------------- |
| `accounts`        | `accountId`, `name`, `institution`, `class`, `visibility` |
| `balance-history` | `accountId`, `balance`                                    |
| `transactions`    | `accountId`, `date`, `amount`, `source`, `metadata`       |

For Current Balance, resolve the selected Account ID and take the Balance from its latest Balance History row. Balance History has an established newest-first Date and Time order. The first matching row is the latest, including when timestamps tie. **Date Added** and the Account's opening balance do not determine this value. This follows the existing [Balances calculation](0056-balances-report.md#balance-and-projection-rules).

A transaction qualifies for the forecast only when its Transaction Source is `Manual` and Metadata contains the top-level JSON boolean `flaggedForMatching: true`. Unflagged Manual transactions and imported transactions contribute nothing to its projections. Compare the transaction's Account ID to the selected ID and its populated Date to the report date or the applicable daily row. [Transactions matching metadata](0001-transactions-tab.md) · [Matching workflow](0017-match-manual-transactions.md)

### Formula relationships

The following table defines the calculations at their report positions. Perform the same calculation independently for each account. Formulas reference local controls and report result cells directly, and read source fields through `COLUMN_REF`.

| Field             | Report location | Calculation                                                                                                                                                            |
| ----------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Report date       | F1              | `=TODAY()`                                                                                                                                                             |
| Current Balance   | D4, D5          | Resolve B4 or B5 through the option list and use an exact lookup of the first matching Balance History balance.                                                        |
| Past Transactions | E4, E5          | Sum signed Amount where Account ID equals the selected ID, Source and Metadata satisfy the awaiting-matching predicate, and Date is populated and less than `TODAY()`. |
| Starting Balance  | F4, F5          | `=D4+E4` and `=D5+E5`, when the respective summary is available.                                                                                                       |
| Date              | A10             | Core formula: `=SEQUENCE($B$6+1,1,TODAY(),1)`. The ready-state guard allows it to run only when A7 is empty.                                                           |
| Spending Activity | B10             | For each date in A, sum qualifying signed Amount for the spending Account ID where the transaction Date equals that row's Date.                                        |
| Spending Balance  | C10             | Spending Starting Balance (F4) plus the cumulative Spending Activity through and including that date.                                                                  |
| Savings Activity  | D10             | For each date in A, sum qualifying signed Amount for the savings Account ID where the transaction Date equals that row's Date.                                         |
| Savings Balance   | E10             | Savings Starting Balance (F5) plus the cumulative Savings Activity through and including that date.                                                                    |
| Total             | F10             | Spending Balance plus Savings Balance on that row.                                                                                                                     |

Use the calendar today from Sheets in the workbook's time zone. Forecast Days counts the following days in addition to today, so 45 displays 46 dates and 90 displays 91. [Sheets TODAY](https://support.google.com/docs/answer/3092984) · [SEQUENCE](https://support.google.com/docs/answer/9368244) · [Workbook calculation settings](https://support.google.com/docs/answer/58515)

The past adjustment is the sum of still-outstanding transactions dated before today. Even when those dates precede the latest balance snapshot, the matching flag identifies them as amounts that have yet to be reflected in the reported balance. Applying them to Starting Balance keeps their effect in every future balance. Today's transactions belong to today's daily activity. This allocates each qualifying row to exactly one date bucket. Later transactions beyond the final forecast date are outside the displayed period.

For example, the reported spending balance is $1,000. The owner sends a $100 check dated today and records it as a Manual transaction flagged for matching. Today's activity is −$100, today's Spending Balance is $900, and the effect continues on subsequent dates. On the next report date, if the check remains unmatched, Past Transactions includes −$100 and Starting Balance is $900 for the same reported bank balance. If an additional outstanding $950 bill is due within the displayed period, the spending balance becomes −$50 on its date. A planned $200 transfer from savings before that bill offsets the spending shortfall, reduces savings by $200, and leaves Total unchanged when both transfer entries qualify.

### Native formula structure

Keep the formulas in the result cells described above. The source column arrays, selected Account IDs and qualifying-row flags are intermediate expressions within those formulas. This removes the need for separate forecast activity, balance and date calculation tables.

- Use an exact lookup in O:P to obtain each selected ID. Use an exact, first-to-last lookup in the mapped Balance History columns for D4 and D5, with an empty result for a missing ID or history record. [Sheets XLOOKUP](https://support.google.com/docs/answer/12405947)
- E4 produces the two Past Transactions values in E4:E5. Bind the mapped transaction columns and flags once with `LET`, then calculate the signed sum for each selected ID and dates before today. A valid empty set of transactions yields zero.
- A10 produces the owner's date sequence. B10 and D10 calculate Spending Activity and Savings Activity respectively, with one formula per output column. Each binds the mapped transaction columns and flags once, then applies the daily amount sum to each populated forecast date using `MAP`. The sum includes only qualifying rows whose Account ID and Date match the selection and that day. The conditional sum can use `SUMPRODUCT` on the aligned numeric amounts and boolean conditions, preserving the source errors. Keep blank dates outside the active range out of all forecast calculations. [LET](https://support.google.com/docs/answer/13190535) · [Sheets function list](https://support.google.com/docs/table/25273) · [SUMPRODUCT](https://support.google.com/docs/answer/3094294)
- C10 and E10 calculate running balances from their respective local Starting Balance and Activity columns using `SCAN`. Its initial value is Starting Balance and it returns the accumulated balance after each day's amount. F10 adds the corresponding Spending Balance and Savings Balance values. Each formula returns only the populated forecast dates' results. [SCAN](https://support.google.com/docs/answer/12569094)

Calculations use numeric values, including zero activity and balances. Guard the forecast formulas on A7 so they produce empty results until the report is ready. Use number formatting for zero activity instead of changing the numeric amount to text. The daily forecast columns each contain only one expanding formula, whose results retract when the number of forecast days shrinks.

### Shared matching calculation

The existing Balances formula calls the Apps Script custom function `BALANCE_ADJUSTMENTS` with seven mapped column arrays (Transactions Account ID, Source, Amount, Metadata and Accounts Account ID, Source, Visibility). It returns `Array<[string, number]>`, the summed signed flagged amounts per shown Plaid account across all dates, or `[["", 0]]` when there are none. That output supports the current [Balances report](0056-balances-report.md) and remains its existing contract. Cash Flow Forecast needs the qualifying-row predicate to calculate date-specific sums for either selected account. [Balances implementation](../../src/apps-script/server/BalancesReport.ts) · [Balances formula installation](../../src/apps-script/server/BalancesReportBootstrap.ts)

Move the existing exact Manual and top-level matching-flag predicate into a shared pure Apps Script function `isTransactionAwaitingMatching_(source, metadata): boolean`. The two inputs are spreadsheet scalars (`string`, `number`, `boolean` or `Date`). It returns true only for a `Manual` row whose Metadata contains the boolean `flaggedForMatching: true`. Preserve the existing balance adjustment treatment of blank, malformed, nested or non-boolean flag values. Both report calculations use this shared predicate.

Expose a generic Sheets custom function `AWAITING_MATCHING(transactionSources, metadata): boolean[][]`. It takes two aligned single-column arrays of spreadsheet scalars and returns one boolean per input row, in the same order, using the shared predicate. It has no account-selection, date or amount criteria. Balances continues to use its existing aggregation with the shared predicate. Cash Flow Forecast uses the new custom function once within the Past Transactions formula and once within each of the two daily activity formulas. Those native formulas use the row-aligned booleans in their own conditional sums. This keeps the formula logic visible and avoids calling Apps Script for every daily row or writing a transaction-sized range of flags. The functions depend only on their arguments and make no spreadsheet service or network calls.

Place the shared functions in `src/apps-script/server/shared/TransactionMatchingFlags.ts`. Use ordinary global function declarations as required by the server Apps Script build; the existing TypeScript configuration includes shared helper files. Keep the matching workflow's current parser, error behavior and workflow writes, and the existing transaction formatting. Existing-code changes for reuse are limited to the Balances predicate and its tests. [Source layout](../source-layout.md) · [Server TypeScript configuration](../../src/apps-script/server/tsconfig.json) · [Matching implementation](../../src/apps-script/server/MatchTransactions.ts)

Pass the mapped Source and Metadata ranges directly as arguments to `AWAITING_MATCHING`. The custom function does not depend on `TODAY()` or a forecast cell. Date calculations stay in native Sheets formulas. Google's documentation requires referenced inputs to trigger custom-function recalculation and sets a 30-second execution limit per call. Validate in the owner's workbook that the mapped range arguments through `COLUMN_REF` trigger recalculation and that the native formulas consume and aggregate the returned boolean array correctly. [Apps Script custom functions](https://developers.google.com/apps-script/guides/sheets/functions)

## Hidden columns and chart

The only hidden support data on Cash Flow Forecast is the account option range.

| Hidden range | Purpose                                                           |
| ------------ | ----------------------------------------------------------------- |
| O1:P         | Account label and Account ID, with one row per selectable account |

Native dropdown validation requires a cell range or literal list. The shared filtered option range lets both dropdowns update when Accounts changes. Allocate the greater of 100 rows or the current Accounts grid size and 16 columns when creating the report. Use open-ended O:P option and validation ranges. If the number of eligible accounts eventually grows beyond the report capacity, the owner can append report rows in Sheets. The date table stays limited to 91 rows; ledger or balance-history growth requires no report row expansion. This is consistent with the existing [Transaction Tracker grid expansion behavior](0072-transaction-tracker-report.md#recalculation-and-result-capacity). Account creation retains its existing responsibility for the Accounts table.

Create one embedded line chart titled **Spending Account Forecast**, anchored at H2 on the report. Set `titleTextStyle.fontName` to the workbook's configured `presentation.fontFamily` value when constructing the chart. Set `hAxis: { format: 'M/d/yyyy' }` followed by the direct `hAxis.textStyle.fontName` option, and `vAxis: { format: '$#,##0' }` followed by the direct `vAxis.textStyle.fontName` option. Both font options receive `presentation.fontFamily`. Setting each font after its axis format prevents a subsequent axis options assignment from overriding the text style. Use the configured `presentation.tabColors.activity` value for the spending balance line (series 0). Source ranges are A9:A100 for dates and C9:C100 for spending balance. Configure one header row and merge the source ranges by columns. Use a calendar date horizontal axis and a linear currency vertical axis with automatic bounds based on the plotted spending balances. Format the vertical axis labels as rounded dollar amounts with no decimal places, such as `$1,000` or `-$1,000`. The chart's scale shows the crossing when balances pass below zero. An entirely positive or entirely negative forecast can use the automatic scale of its plotted values. [Apps Script line chart builder](https://developers.google.com/apps-script/reference/spreadsheet/embedded-line-chart-builder) · [Google Charts line chart options](https://developers.google.com/chart/interactive/docs/gallery/linechart)

The chart reads the changing visible table results directly. It updates with account choices, date and source data. Verify live chart behavior, including an entirely positive or negative forecast and one that crosses zero. Verify that shrinking the forecast produces no extraneous dates or points. [Apps Script embedded chart builder](https://developers.google.com/apps-script/reference/spreadsheet/embedded-chart-builder) · [Sheets line charts](https://support.google.com/docs/answer/9142593)

## Bootstrap and data ownership

Declare Cash Flow Forecast in `src/apps-script/server/config/reports/cash-flow-forecast-definition.json` with 100 initial rows, 16 columns, and `internalSheets: []`. Add its ID and tab position in the workbook manifest with a new setup revision. The existing workbook definition schema supports an empty dependency list. Implement the report-specific installer in `CashFlowForecastReportBootstrap.ts` and register it after source formula installation in `SpreadsheetBootstrapEngine.ts`. [Workbook schema](../../src/apps-script/server/schema/workbook-definition.schema.json)

Follow the existing managed report creation lifecycle. When the sheet is created, size it using the current Accounts grid, install its header, account choices, controls, formulas, validation, presentation and single chart, then hide O:P. Record its one sheet ID in the existing bootstrap record. Existing sheets and their owner inputs retain their contents during initialization runs. The owner manages refreshing an existing development sheet. Use existing bootstrap failure reporting for Sheets service errors. [Reporting lifecycle](../reporting-tabs.md)

Financial data and calculated results stay in the owner's workbook. The report reads the mapped Accounts, Balance History and Transactions fields and writes only the new report during setup. Existing workbook permissions suffice. No external service, additional credential or financial data in diagnostic logs is needed.

## Review and implementation validation

The owner approved the one-sheet approach and formula relationships. The proposed implementation uses the current account identities, latest Balance History balance and Common Cents awaiting-matching predicate. Review the formula placement, hidden range-backed choices, and creation and grid-capacity behavior. The 45-day default, date horizon, account eligibility and distinct account roles remain the agreed report behavior. There are no outstanding requirements questions.

Use the project's colocated Vitest tests for the shared predicate, row-aligned function, formula construction and bootstrap. Preserve the existing `BALANCE_ADJUSTMENTS` tests and aggregation results. Verify report registration as a single sheet, creation-only setup, header title and date layout, local formula references, validation, initial grid capacity, hiding O:P, chart ranges and configured font options, and strictly negative Spending Balance and Savings Balance conditional formatting. Run the full suite after implementation.

Verify the actual formulas and chart in Google Sheets through normal development workflow.

- Initialize the single new sheet and confirm the uppercase title and right-aligned date share the green header bar, exactly one blank row separates the header from settings and one separates the status from the table headings, and the owner sees the settings, daily table and chart. Verify the merged Account Selection heading and dropdowns, the summary in D4:F5, the left-aligned Forecast Days value, and the configured input fill. Confirm both selectors use the same live list of visible Asset accounts and the selected IDs resolve the correct balance and transaction records. Verify hidden accounts and liabilities are excluded, an account with zero balance is valid, missing balance and selection states show the appropriate message, and selecting the same account twice is rejected by readiness.
- Confirm the newly created chart renders its title and horizontal and vertical axis labels in the workbook's configured font, with the configured axis formats and position.
- Verify the seven formula relationships in the mapping table, including a latest Balance History record after the outstanding transaction date. Use past, today, future, final forecast date and out-of-period transactions. Include multiple amounts on the same day, positive and negative amounts, unrelated accounts, imported rows, and Manual rows with missing, false, string or nested flags. Clear the matching flag through matching and confirm that entry ceases contributing.
- Check the outstanding check example as the report date moves forward. Its signed amount moves from today's activity to Past Transactions and continues in Starting Balance until matched. Check a planned transfer's opposing signed activity, the unchanged combined Total, and a future bill creating a negative spending balance.
- Test Forecast Days 1, 45 and 90, then shrink and expand the horizon. Reject 0, 91 and fractional input. Confirm correct daily balances and totals, negative formatting for both spending and savings balances with no red formatting at zero, and no dates or stale chart points beyond the chosen horizon. Check the chart scale for positive and negative forecasts and forecasts that cross zero, and test live updates after transaction or balance changes.
- Reorder a mapped source column and exercise a supported source sheet rename through Tab Layout. Verify the formulas follow the mapped sources and propagate actual source errors. Confirm choice expansion within report capacity and after adding report rows, and that transaction or balance history growth needs no report row changes. Confirm repeated initialization preserves existing report settings and unrelated financial data.
