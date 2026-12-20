# Cash Flow Forecast

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#85 — Add a two-account cash flow forecast](https://github.com/sferguson12/common-cents/issues/85).

## Overview

The owner opens **Cash Flow Forecast**, selects a spending account and a savings account, and enters the number of days to look ahead. The report shows each account's recorded balance, adjustments for past transactions, and starting balance. Below the settings, one row per calendar day shows the projected activity and balances of both accounts and their combined balance. A line chart beside the table shows the same spending balance, including a zero reference. Negative spending balances stand out in the table.

The owner can use the report to identify when a planned payment will exceed available spending funds. If a transfer is needed, the existing Add Transaction workflow can record the planned transfer, with one signed transaction per account. The forecast then displays its effect when the transfer qualifies under the forecast's transaction rules.

The workbook already has the data needed to forecast recorded upcoming payments. **Accounts** identifies the accounts, **Balance History** supplies balance snapshots, and **Transactions** includes future-dated manual entries for planned bills. **Tab Layout** maps logical data fields to their actual sheet columns. The proposed report uses this mapping and native Sheets calculations so changes to the controls and underlying data update the table and chart. One hidden calculation sheet supports the report.

## Requirements and established behavior

- Provide independent, single-selection controls for the spending account and savings account and a **Forecast Days** setting limited to 90 days.
- Show **Current Balance**, **Past Transactions**, and **Starting Balance** for the selected accounts.
- Display a dated table with **Spending Activity**, **Spending Balance**, **Savings Activity**, **Savings Balance**, and **Total** through the selected forecast period.
- Display a line chart of projected spending balances with zero visible for comparison. Apply conditional formatting to spending balance cells strictly below zero.
- Update both the table and chart when selections or the forecast period change.
- The owner clarified that both account selectors offer any visible Asset account. Forecast calculations use only the latest reported balance and manually entered transactions that are still flagged for matching. These transactions represent amounts that have yet to be reflected in the reported balance. Transactions dated before the report date adjust Starting Balance, while transactions dated on or after the report date contribute to activity on their respective days. This applies to both selected accounts across account sources.
- The [reporting tab architecture](../reporting-tabs.md) uses a managed visible report and, when needed, a hidden calculation sheet. Neither publishes logical column mappings in Tab Layout.
- Transactions use a stable Account ID. Negative amounts represent money leaving an account and positive amounts represent money arriving. Future-dated Manual transactions may represent planned bills. Manual entries can have `flaggedForMatching: true` in their Metadata. Plaid and CSV imports represent posted transactions. Matching clears the flag and changes the retained Manual row's Source to the imported source. [Transactions](0001-transactions-tab.md) · [Matching](0017-match-manual-transactions.md) · [Manual entry](0020-manual-transaction-entry.md)
- The existing [Balances report](0056-balances-report.md#balance-and-projection-rules) uses the latest Balance History entry for Current Balance. It adjusts a Plaid account's projection using still-flagged Manual transactions regardless of date. Manual and CSV accounts have projected balances equal to the recorded balance in that report.

This issue covers projection of recorded transactions. Creating recurring bill schedules, predicting unrecorded spending, calculating transfer amounts automatically, and initiating bank transfers are outside its scope.

## Report layout and controls

Use the visible sheet name **Cash Flow Forecast**, logical report ID `cash-flow-forecast`, and place it immediately after **Balances** in the workbook's configured tab order. The layout follows the supplied screenshot, with the settings and table on the left and the spending forecast chart on the right. Use the workbook's existing font, colors, date format and signed currency format with two decimal places.

| Range     | Content                                                                               |
| --------- | ------------------------------------------------------------------------------------- |
| A1:F1     | Report title                                                                          |
| A2:F2     | Today's date, from the workbook's calendar                                            |
| A4:B4     | Settings heading                                                                      |
| C4:E4     | Current Balance, Past Transactions, Starting Balance headings                         |
| A5:B5     | Spending Account label and dropdown                                                   |
| A6:B6     | Savings Account label and dropdown                                                    |
| C5:E6     | The three balance summary values for each account                                     |
| A7:B7     | Forecast Days label and numeric input, default 45                                     |
| A8:F8     | Short prompt when account selection, balance history, or forecast days are incomplete |
| A10:F10   | Date, Spending Activity, Spending Balance, Savings Activity, Savings Balance, Total   |
| A11:F101  | Up to 91 dated rows (today and 90 following days)                                     |
| H4 onward | Spending Account Forecast line chart                                                  |

Leave G as a gap between the table and chart. Allocate 101 rows and 14 columns for the visible report. Size B for account names and the balance columns for their wrapped headings and numeric values. Use the existing report heading style, clear entry-cell styling on B5:B7, and the transaction negative amount text color on C11:C101 through a number-less-than-zero conditional formatting rule. Spending Activity and Savings Activity show signed daily amounts with zero displayed as a blank; zero balances remain visible. Use the workbook's existing alternating row colors for the table. [Apps Script conditional formatting](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder)

Use native range-backed dropdowns for B5 and B6, with a visible dropdown arrow and rejection of values outside their shared option list. Both start blank. Require B7 to be a whole number from 1 to 90 with a custom data validation formula and reject invalid entries, including fractional days. Clearing the input leaves the report waiting for a valid number. [Apps Script data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

### Account choices

Use current Accounts rows with `Visibility = Show`, Class `Asset`, and a populated Account ID and name. The same options are available in both selectors, regardless of the account's Type or Source. The two roles must resolve to different Account IDs so the combined total represents two accounts. The existing account registry distinguishes account Type from Class and supports owner-defined types. [Account Types](0039-account-types.md)

Display current account name and institution together, such as `Checking — Example Bank`, or just the name when institution is blank. The owner has confirmed for the [Transaction Tracker account selector](0073-transaction-tracker-category-account-filters.md#account-identity-and-labels) that the combination distinguishes accounts. Sort each list alphabetically and map the selected label to its stable Account ID in the calculation sheet. Use that ID when reading balance and transaction rows. Account numbers and external provider identifiers are unnecessary.

An account can have no balance history when first registered. Keep it selectable and explain that a balance must be recorded before its forecast can be calculated. An account that loses eligibility or whose current label changes may have to be reselected. The calculation recognizes an unresolved selection and does not treat it as an account with a zero balance. Native dropdown choices update automatically when the source choices change.

Fill the balance summary for an individually selected account with balance history. Evaluate the following display states in order. While waiting, leave the daily results and chart data empty and show the corresponding message at A8. An empty Transactions ledger with valid settings and balances yields a flat forecast.

| Condition                                                        | Message or result                                |
| ---------------------------------------------------------------- | ------------------------------------------------ |
| Either selector is blank or no longer resolves to a choice       | Select a spending account and a savings account. |
| Both selectors resolve to the same Account ID                    | Select two different accounts.                   |
| Either selected account has no balance history                   | Record a balance for each selected account.      |
| Forecast Days is blank or outside the allowed whole-number range | Enter Forecast Days from 1 to 90.                |
| Ready                                                            | Show daily results and chart, with no message.   |

## Balance and date calculations

Use the latest Balance History row for the selected Account ID, following the existing newest-first Date and Time ordering. Use its stored Balance as Current Balance, including a numeric zero. Its Date Added has no effect. The opening balance in Accounts serves the separate statement reconciliation workflow and does not replace a missing Balance History entry. [Balance History](0047-balance-history-tab.md)

Use today's date from `TODAY()` in Sheets, under the workbook's existing time zone and recalculation settings. Forecast Days is the number of calendar days after today to include. Thus 45 displays today through today plus 45 days, and 90 displays 91 rows including today. Days are in ascending date order, even if no qualifying transactions exist on a day. [Sheets TODAY](https://support.google.com/docs/answer/3092984) · [Spreadsheet calculation settings](https://support.google.com/docs/answer/58515)

### Transaction inclusion

The forecast starts from the latest reported bank balance and accounts for manually entered transactions that have yet to be matched. They represent amounts that are still outstanding and have yet to be reflected in that balance. Apply the same rule to every selected account. Its account Source has no effect on forecast eligibility.

| Transaction date                                | Calculation                                                           |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| Before today                                    | Add its signed Amount to Past Transactions to adjust Starting Balance |
| Today through the last forecast date, inclusive | Add its signed Amount to the account's Daily Activity on that date    |
| After the last forecast date                    | Outside the current forecast                                          |

Every qualifying row follows one branch of the table. **Past Transactions** is the sum of outstanding amounts dated before today. Although those events precede the report date, they affect the forward-looking forecast because the money has yet to arrive in or leave the reported account balance. Include them in Starting Balance so their effect carries forward from the first day shown. Use the matching flag to identify outstanding transactions, including when the transaction date precedes the latest balance snapshot. The owner's matching workflow determines when an entry stops contributing. The report uses the recorded balance as supplied and assumes that flag identifies amounts that remain outstanding.

The flag means that Metadata contains the top-level JSON boolean `flaggedForMatching: true` on a row with Source `Manual`. Blank or malformed Metadata, a string value, a nested property, and unrelated text do not qualify. This follows the matching predicate used in the existing balance adjustment calculation. Include only entries belonging to the selected Account ID with a populated transaction date in the relevant date range. A day's activity is the net signed total of all qualifying transactions on that date. Both transfer legs are counted independently by their account IDs and signed amounts.

For each account, Starting Balance equals Current Balance plus Past Transactions. The row for today applies today's Daily Activity to Starting Balance. Each following day's balance equals the previous day's balance plus that day's Daily Activity. Total is the sum of that day's Spending Balance and Savings Balance. The underlying activity and balance calculations stay numeric. On a day with no qualifying activity, the balance carries forward.

For example, the reported spending balance is $1,000. The owner sends a check for $100 dated today, records it as a Manual transaction flagged for matching, and expects it to be cashed in a few weeks. Today's Spending Activity is −$100, and today's Spending Balance is $900. Following forecast days carry that effect forward. On the next report date, if the check remains unmatched, Past Transactions includes −$100 and Starting Balance is $900 for the same reported bank balance. The check's effect therefore continues in the forecast even though its transaction date has passed.

If a future bill of $950 is also recorded and awaits matching, the spending balance becomes −$50 on the bill's date. A planned $200 transfer from savings on an earlier date increases spending by $200 and decreases savings by $200 on that earlier date. The combined total stays unchanged by the transfer if both legs qualify. The table calculates an end-of-day balance using calendar dates because Transactions does not store event times.

## Calculation architecture

The source table fields used by the proposed calculation are read through the existing `COLUMN_REF(tab_id, column_id)` Sheets named function. Tab Layout provides the actual ranges. Use the following logical fields.

| Logical table     | Logical columns                                           |
| ----------------- | --------------------------------------------------------- |
| `accounts`        | `accountId`, `name`, `institution`, `class`, `visibility` |
| `balance-history` | `accountId`, `balance`                                    |
| `transactions`    | `accountId`, `date`, `amount`, `source`, `metadata`       |

Use a hidden sheet named **Calc:Cash Flow Forecast**, logical ID `calc-cash-flow-forecast`. Its ranges hold the option lists, resolved selections, calculated balances, and chart data. A formula can produce an array of values in adjacent empty cells, which allows a shorter forecast to leave unused dates blank without removing sheet rows. [Sheets array formulas](https://support.google.com/docs/answer/3093275)

| Range  | Content                                                                                                                                |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| A1:B   | Account label and ID choices shared by both selectors                                                                                  |
| D1:H3  | Role, resolved Account ID, Current Balance, Past Transactions, Starting Balance for each selected account                              |
| J1:K4  | Report readiness state, today and effective Forecast Days                                                                              |
| M1:O93 | Date or Past label, Spending Activity and Savings Activity. Row 2 holds past adjustments, rows 3–93 hold up to 91 daily activity rows. |
| Q1:S92 | Chart date, spending balance, zero reference series, up to 91 data rows                                                                |

Allocate at least 93 rows or the current Accounts grid size, whichever is larger, and 19 columns. As the Accounts registry grows, its options area may need additional rows. No helper grid growth is needed for transaction or balance-history growth. The report and helper are independent of ledger row count. Follow the project rule to calculate only at the required reporting level, daily activity and balances for two accounts. Do not create a sheet area containing individual source transaction rows.

### Shared matching calculation

Balances already has a bound Apps Script custom function, `BALANCE_ADJUSTMENTS`, called by a Sheets formula in `Calc:Balances!J2`. It accepts seven mapped column ranges (Transactions Account ID, Source, Amount, Metadata, and Accounts Account ID, Source, Visibility). It selects shown Plaid accounts, parses transaction Metadata to identify outstanding Manual transactions, and returns the sum of their signed amounts for each account across all dates. That aggregate supplies Balances with account-level adjustments. The forecast needs the same matching predicate but applies its own account selection and date calculations to individual qualifying rows. [Balances implementation](../../src/apps-script/server/BalancesReport.ts) · [Balances formula installation](../../src/apps-script/server/BalancesReportBootstrap.ts)

Extract the existing Source and Metadata predicate into a shared pure Apps Script function `isTransactionAwaitingMatching_`. It accepts the Source and Metadata cell values as spreadsheet scalars (`string`, `number`, `boolean`, or `Date`) and returns a boolean. It returns true only for Source `Manual` and a top-level JSON boolean `flaggedForMatching: true`, using the existing balance adjustment parser's treatment of blank, malformed, and nonqualifying metadata. Both report calculations use this single predicate.

| Function                                              | Input and output                                                                                                                                                                                            | Consumer                                                                                   |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `isTransactionAwaitingMatching_(source, metadata)`    | Two cell values to one boolean                                                                                                                                                                              | Shared predicate used by both functions below                                              |
| Existing `BALANCE_ADJUSTMENTS`                        | Seven mapped column arrays to `Array<[string, number]>`, containing Account ID and summed signed amount for the qualifying shown Plaid accounts. Retain the existing `[["", 0]]` result for no adjustments. | Balances, preserving its installed formula and aggregation contract                        |
| New `AWAITING_MATCHING(transactionSources, metadata)` | Two aligned single-column arrays of spreadsheet scalars to `boolean[][]`, with one boolean in each input row's position                                                                                     | Cash Flow Forecast and other Sheets formulas that need outstanding transaction eligibility |

The new custom function evaluates the shared predicate for each input row and preserves row order, including false for nonqualifying rows. Account eligibility, transaction dates, amounts, and aggregation remain the responsibility of its caller. Balances continues its existing per-account aggregation and calls the shared predicate inside that calculation. Cash Flow Forecast calls `AWAITING_MATCHING` once with the mapped Transactions Source and Metadata columns and consumes its array inside the native aggregation formula. Neither calculation needs a separate sheet range containing the boolean array. Both functions operate on their supplied values without spreadsheet service calls or network requests. [Apps Script custom functions](https://developers.google.com/apps-script/guides/sheets/functions)

Place the shared predicate and `AWAITING_MATCHING` in `src/apps-script/server/shared/TransactionMatchingFlags.ts`. This follows the existing source layout for reusable server helpers. The Apps Script server build already compiles all server TypeScript source files, including shared helpers, into `dist/apps-script/server/`. Use ordinary global function declarations without ES module imports or exports so the existing build includes the new file and exposes `AWAITING_MATCHING` to the workbook. The deployment package uses `dist/apps-script/` as its root, so this needs no build or packaging changes. [Source layout](../source-layout.md) · [Server TypeScript configuration](../../src/apps-script/server/tsconfig.json) · [Build and deployment scripts](../../package.json)

Limit the existing-code change to reusing the shared predicate in `BalancesReport.ts` and updating its tests as needed. The transaction matching workflow in `MatchTransactions.ts` has its own metadata parsing and error behavior. Preserve that workflow, the manual entry metadata representation, and the existing transaction formatting behavior. [Matching implementation](../../src/apps-script/server/MatchTransactions.ts)

### Daily calculation

Native Sheets formulas derive the two selected account IDs and look up the latest recorded balances. The readiness state is based on the resolved IDs, both current balances having history entries, and a valid day count. The aggregate formula starting at M2 finds the past adjustment for each resolved account independently, then emits daily activity rows when the report is ready. Bind mapped columns and the matching flags once with `LET` so the past and daily calculations can reuse those intermediate arrays. Keep date comparisons and generation of the forecast dates in native Sheets formulas. This allows `TODAY()` to participate in Sheets recalculation independently of the custom function. [LET](https://support.google.com/docs/answer/13190535) · [SEQUENCE](https://support.google.com/docs/answer/9368244)

The account summary adds the past adjustment from row 2 of the aggregate to each account's Current Balance. The visible settings read the calculated two-account summary. The visible table reads the date and daily activity array, applies running sums of the daily activity from each Starting Balance to produce the two balance columns, and adds those balance columns to produce the combined Total. Use numeric activity in the calculation and number formatting to display zero activity as a blank. Return only the selected period's dated rows. Treat a valid absence of transactions as zero activity, and surface formula and mapped-source failures as errors. [SCAN running sums](https://support.google.com/docs/answer/12569094)

The proposed custom-function input and output arrays are in memory for formula evaluation. Google's documentation requires direct referenced inputs for custom-function recalculation and sets an execution limit of 30 seconds per call. Validate that the mapped range arguments recalculate correctly through `COLUMN_REF` and that the native formula consumes the flag array without expanding into a transaction-sized sheet range. The calculation method needs verification in Google Sheets. The helper follows the existing report's source mapping convention and introduces no transaction copy or periodic script trigger. [Custom-function arguments and return values](https://developers.google.com/apps-script/guides/sheets/functions#arguments)

### Chart

Create one native embedded line chart titled **Spending Account Forecast** on the visible sheet, anchored at H4. Use the chart data in Q:S of the helper. Each row references exactly the date and spending balance from the visible table. Add a constant zero series for those dates so the zero line stays visible even when every spending balance has the same sign. Style it as a neutral reference line and distinguish the spending balance series. Use a calendar date horizontal axis and a currency vertical axis with linear scaling and automatic bounds that include both series.

Bootstrap configures one header row and the complete bounded chart data range Q1:S92. Use the chart builder's `SHOW_BOTH` hidden-dimension strategy, which includes hidden source rows and columns. The chart's source formula produces only populated forecast dates, their numeric balances, and zeros for those dates. Outside the active horizon there are empty data cells. The chart should show only the selected period, with no artificial zero balance or phantom date when the horizon shrinks. Verify in Sheets that the embedded chart uses the changing populated range correctly, including when the calculation sheet is hidden. [Apps Script line chart builder](https://developers.google.com/apps-script/reference/spreadsheet/embedded-line-chart-builder) · [Apps Script chart hidden dimensions](https://developers.google.com/apps-script/reference/charts/chart-hidden-dimension-strategy) · [Google Sheets line charts](https://support.google.com/docs/answer/9142593)

Using a zero data series avoids relying on automatic axis scaling to include zero. Using live chart source formulas avoids rebuilding the chart when the owner selects new accounts, edits transactions, or changes Forecast Days.

## Bootstrap and data ownership

Declare the report and its internal calculation sheet in `src/apps-script/server/config/reports/cash-flow-forecast-definition.json`. Add the report ID and tab position in `workbook-definition.json` with a new setup revision. Follow the established workbook setup, also called bootstrap. Add a feature-specific installer in `CashFlowForecastReportBootstrap.ts` and register it in `SpreadsheetBootstrapEngine.ts` after ordinary source formula installation. Use the shared `AWAITING_MATCHING` function described above. Keep the existing configuration schema and report-specific layout ownership.

Follow Transaction Tracker's creation behavior. Install the calculation layout only when its sheet is created and install the report layout, initial settings, formulas, formats, validation and single chart only when the visible sheet is created. The chart is inserted through the existing Apps Script spreadsheet service. Existing sheets, including the owner's report inputs and chart, retain their contents on unrelated initialization runs. Bootstrap records both new sheet IDs in its existing setup record and uses its existing failure reporting if a write or chart creation fails. [Existing reporting lifecycle](../reporting-tabs.md) · [Apps Script chart insertion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#insertChart(EmbeddedChart)>)

Financial data and calculated results stay within the owner's workbook. The hidden calculation sheet uses the workbook's existing access permissions. The feature needs no cloud calls, additional credentials, new spreadsheet permissions, or financial data in diagnostic logs. Its writes are limited to creation of the new report and calculation layout and the ordinary managed workbook configuration. It reads the existing Accounts, Balance History and Transactions tables without changing their financial records.

## Review decisions and implementation validation

The owner clarified account eligibility and the transaction inclusion rule during this design. Review the proposed 45-day default, inclusion of today plus the selected number of following days, distinct account selections, account selection behavior when a balance has yet to be recorded, and the proposed report layout and calculation architecture. The design assumes the existing schemas, date conventions and matching workflows remain in effect. There are no remaining requirement questions.

Unit-test report formula construction and bootstrap setup using the project's colocated Vitest conventions. Cover report registration, creation-only setup, dropdown validation, chart source and positioning, formatting for a strictly negative Spending Balance and the bounded grid. Test shared predicate and `AWAITING_MATCHING` behavior, including exact boolean flag parsing, transaction Source selection and row alignment. Confirm that the existing `BALANCE_ADJUSTMENTS` tests still verify the same account eligibility, signed sums and empty result using the shared predicate. Run the full suite after implementation.

Verify the native calculations and chart in the owner's workbook through the normal development workflow.

- Start with no accounts, then add visible Asset accounts of different types and sources, plus hidden accounts and liabilities. Confirm the same eligible choices in both selectors, that choices change as accounts change, IDs select the correct history and ledger rows, and a genuine zero history balance is accepted. Check missing balances, blank selections and selection of the same account twice.
- Exercise the confirmed transaction eligibility rules with past, today, tomorrow and final-horizon dates, positive and negative amounts, several transactions on the same date, and an unrelated account. Include Manual rows with absent or false flags, imported rows and rows whose flag is a string or a nested property. Verify only flagged Manual rows contribute and each amount enters exactly one date bucket, regardless of the account Source. Confirm a matched transaction stops contributing after the flag is cleared.
- Check the outstanding check example as the report date moves forward. Confirm its adjustment moves from today's activity to Past Transactions and continues in Starting Balance while the check remains flagged, even if a newer reported balance was recorded in the interim.
- Use a recorded transfer between the selected accounts and confirm its opposing signed effects and unchanged combined Total. Use a bill that produces a negative spending balance and check the highlighted cells and chart crossing zero. Check zero itself and an all-positive or all-negative forecast, including no activity.
- Exercise Forecast Days values 1, 45 and 90, shrink the horizon and expand it again, and reject 0, 91 and fractional values. Confirm the number and dates of rows, no stale results or chart points beyond the selected period, and chart behavior with the hidden calculation sheet. Change account choices and edit qualifying transactions or balance snapshots and confirm the same live table and chart update.
- Reorder mapped source columns and exercise a supported source tab rename through Tab Layout. Verify both selectors and forecast quantities still follow the mapped sources. Confirm growth in Transactions and Balance History never requires adding helper rows, while the option lists remain usable as accounts are added.
