# Restyle the Cash Flow Forecast tab

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#123 — Restyle the Cash Flow Forecast tab](https://github.com/sferguson12/common-cents/issues/123). Part of the [Styling overhaul epic (#121)](https://github.com/sferguson12/common-cents/issues/121).

## Overview

Use the implemented Balances report as the reference for the Cash Flow Forecast banner, grid and shared styles. The report starts at A1 with the application name and **Cash Flow Forecast** title on the left, the Common Cents logo on the right and a gold divider below the green banner. The date shown in the old banner is removed. The mockup guides the forecast layout below the banner, with settings and the daily table on the left and the spending balance chart aligned with the settings on the right.

The forecast remains a live Google Sheets report. The selected accounts, forecast horizon, balance history and unmatched Manual transactions drive the table and chart. The [existing cash flow design](0085-cash-flow-forecast.md) describes those calculations and controls.

## Requirements and constraints

- Follow the actual Balances implementation for the banner, right-side logo, application name, workbook palette, gold dividers and light report grid. The implementation takes priority where the mockup differs, including the mockup's charcoal frame and left-side logo. [Balances installer](../../src/apps-script/server/BalancesReportBootstrap.ts) · [Balances presentation definition](../../src/apps-script/server/config/reports/balances-definition.json)
- Remove the displayed header date and omit the **AS OF** label shown in the mockup. Retain the dates in the forecast table and the use of today's date in calculations.
- Keep the settings and six forecast fields in columns A:F with their existing widths. Keep the gap in G and extend the chart to the right edge of the banner at column N.
- Preserve the source lookups, eligible account choices, distinctions between spending and savings, 45-day default, allowed whole number from 1 through 90, readiness messages, calculations, number formats and chart behavior. Retain red text for strictly negative spending and savings balances.
- Keep the report ID, tab position, single-sheet structure and hidden account label and ID columns.

## Proposed layout

Keep the existing report columns and widths. The logo sits over the chart side of the banner. The forecast table starts in column A, with the same layout below the banner as before.

| Columns | Width in pixels | Purpose                                                          |
| ------- | --------------- | ---------------------------------------------------------------- |
| A       | 125             | Settings labels and forecast dates                               |
| B:F     | 100 each        | Account selection and summary above five forecast amount columns |
| G       | 24              | Gap between the settings and table area and the chart            |
| H:N     | 100 each        | Area for the embedded spending balance chart                     |
| O:P     | 100 each        | Hidden account labels and IDs used by the dropdowns              |

| Row    | A                  | B                 | C                | D                | E                 | F                | H:N                       |
| ------ | ------------------ | ----------------- | ---------------- | ---------------- | ----------------- | ---------------- | ------------------------- |
| 1      | Application name   |                   |                  |                  |                   |                  | Logo at the right         |
| 2      | Cash Flow Forecast |                   |                  |                  |                   |                  |                           |
| 3      | Spacer             |                   |                  |                  |                   |                  |                           |
| 4      | Settings           | Account Selection |                  | Current Balance  | Past Transactions | Starting Balance | Spending Account Forecast |
| 5      | Spending Account   | Spending dropdown |                  | Current balance  | Past activity     | Starting balance | Chart                     |
| 6      | Savings Account    | Savings dropdown  |                  | Current balance  | Past activity     | Starting balance |                           |
| 7      | Forecast Days      | 45                |                  |                  |                   |                  |                           |
| 8      | Readiness message  |                   |                  |                  |                   |                  |                           |
| 9      | Spacer             |                   |                  |                  |                   |                  |                           |
| 10     | Date               | Spending Activity | Spending Balance | Savings Activity | Savings Balance   | Total            |                           |
| 11–101 | Forecast date      | Spending activity | Spending balance | Savings activity | Savings balance   | Combined balance |                           |

The two-row banner adds one row to the existing layout. The 91 result rows accommodate today plus the maximum 90 future days. Set the configured report height to 101 rows. The installer still grows the grid to the Accounts grid size if that is larger, to provide room for the account choices in O:P.

### Banner and logo

- Apply the Balances banner treatment across A1:N2. Merge A1:N1 and A2:N2 separately, use row heights of 24 and 42 pixels, and make row 3 a 10-pixel spacer. Use the workbook font, dark green `accentBackground`, white `headerTextColor`, middle vertical alignment and thick bottom border in `accentBorderColor`. Render the left-aligned application name in 10-point bold and the title in 24-point bold.
- Write the Balances uppercase Application Name lookup in A1. It uses `COLUMN_REF("settings","setting")` and `COLUMN_REF("settings","value")` to look up the editable name through Tab Layout. Changes to the Settings value recalculate the brand line. Write `Cash Flow Forecast` in A2. Remove the former F1 date formula and its special formatting.
- Use the same locally bundled transparent PNG as Balances, `assets/images/common-cents-logo-small.png`. Use the generated `LOGO_PNG_BASE64` value for both installers, with one copy of the image bytes in the built Apps Script project. Update the build, declaration and consumers together.
- Insert the 48 × 48 pixel image over the cells with the existing Balances blob approach. Anchor it at N1 with 42 pixels of horizontal offset and 9 pixels of vertical offset. With N's 100-pixel width and the 66-pixel banner height, the image sits 10 pixels from the right edge and vertically centered, matching Balances. Set the same alternative text, `Common Cents logo`. [Apps Script Sheet.insertImage](https://developers.google.com/apps-script/reference/spreadsheet/sheet) · [OverGridImage](https://developers.google.com/apps-script/reference/spreadsheet/over-grid-image)

### Settings and forecast table

- Use the standard light grid with hidden gridlines and zero frozen rows and columns. Apply the existing dark teal `headerBackground`, white bold header text and thick gold bottom border to A4:F4 and A10:F10. Wrap those headings, with text left aligned and vertically centered.
- Merge B4:C4 for Account Selection and B5:C5 and B6:C6 for the two dropdowns. Keep the existing green editable cell fill on B5:C6 and B7. Left-align the Forecast Days value. Emphasize the Starting Balance amounts in F5:F6 with bold text while keeping their normal amount format and right alignment.
- Merge A8:F8 for the readiness message and keep row 9 as a 10-pixel spacer. Use the configured white and light slate row colors across the full A11:F101 detail range, including the Total column. Use bold text for Total values while retaining the shared row colors.
- Retain all data alignments and formats from the current report. Apply the existing red text rule to values under zero in C11:C101 and E11:E101.

## Formula and control placement

Move the forecast-specific setup by one row in `CashFlowForecastReportBootstrap.ts`. Update each formula, range, validation and chart source that references the moved cells together.

| Existing address | Proposed address | Purpose                                                                                   |
| ---------------- | ---------------- | ----------------------------------------------------------------------------------------- |
| B4, B5           | B5, B6           | Spending and savings selections, both validated against the existing O2:O dropdown source |
| B6               | B7               | Forecast Days, validated as an integer from 1 to 90                                       |
| D4, D5           | D5, D6           | Current balances for B5 and B6                                                            |
| E4:E5            | E5:E6            | Past Transactions formula anchored at E5 using B5:B6 and dates before today               |
| F4, F5           | F5, F6           | Starting balances calculated from current balance plus past transactions                  |
| A7               | A8               | Readiness formula using B5, B6 and B7                                                     |
| A10:A100         | A11:A101         | Dates starting today, based on B7 and A8                                                  |
| B10:B100         | B11:B101         | Spending activity for B5 on the dates in A11:A101                                         |
| C10:C100         | C11:C101         | Spending balance accumulation from F5 using B11:B101                                      |
| D10:D100         | D11:D101         | Savings activity for B6 on the dates in A11:A101                                          |
| E10:E100         | E11:E101         | Savings balance accumulation from F6 using D11:D101                                       |
| F10:F100         | F11:F101         | Combined total using C11:C101 and E11:E101                                                |
| O2:P             | O2:P             | Open-ended hidden label and account ID lookup ranges                                      |

All daily formulas continue to depend on the readiness cell, now A8. Keep the current account, balance and transaction lookup logic and the blank results when the forecast is unready or past the selected horizon. The date and past transaction formulas continue to use `TODAY()` directly.

Keep dates left aligned in A11:A101. Retain the existing two-decimal currency formats in D5:F6 and B11:F101, including blank display for zero spending and savings activity in columns B and D. Forecast amounts remain right aligned.

## Chart

Keep the existing `Spending Account Forecast` line chart. Move its anchor from H2 to H4 with zero pixel offsets so its top aligns with the settings header. Use A10:A101 for dates and C10:C101 for spending balances, including the existing single header row. Combine those ranges by columns so the chart follows the current visible forecast results.

Set the embedded chart's `width` option to 700 pixels and retain the existing height. With the anchor at H4, the seven 100-pixel columns H through N give the chart exactly the width needed to align its right edge with the banner. This fixed width matches the configured grid at initialization. [Apps Script EmbeddedChartBuilder](<https://developers.google.com/apps-script/reference/spreadsheet/embedded-chart-builder#setOption(String,Object)>) · [Google Charts line chart options](https://developers.google.com/chart/interactive/docs/gallery/linechart#configuration-options)

Retain the configured font and series color, calendar date and whole-dollar currency axis formats, automatic scaling and hidden legend. Keep the existing response to changed accounts, horizon and source data.

## Configuration and initialization

Use the [existing report initialization path](../reporting-tabs.md). Declare the report height, header and data rows, banding, banner and section styles, borders and row heights in `src/apps-script/server/config/reports/cash-flow-forecast-definition.json`. The shared presentation installer supports these properties. Keep the forecast formulas, merges, dropdown validation, image, chart and conditional formatting in the report installer. Advance the workbook manifest revision when implementing the approved design.

The project initializes this presentation using the normal clean workbook setup and existing reporting for spreadsheet service errors. Financial data and calculated results stay in the owner's spreadsheet. The report continues to use the existing logical source column references, locally bundled artwork and spreadsheet authorization.

## Decisions for review

The existing Balances implementation determines the title placement, logo, grid and colors. The mockup guides the placement of the forecast-specific sections and the removal of the date from the banner. This uses the shared presentation code and preserves the forecast's existing column layout. Review the resulting header and table/chart alignment after implementation. There are no unresolved functional requirements.

## Implementation validation

- Follow the project's test-first convention for behavior changes. Exercise the report installer to confirm the two merged title rows, logo placement, new settings and result addresses, dropdown validation, banding and gold borders, negative balance rules and chart anchor, width and ranges. Keep coverage that the build includes the bundled image and both report installers use it.
- Run workbook configuration validation and the full test suite after implementation.
- Inspect the forecast beside Balances in Google Sheets. Confirm the header starts at A1 with matching typography, palette and gold divider, a right-side logo and no header date or AS OF label. Check that the left table starts in column A and the forecast rows use the shared light banding. Verify that the chart starts at H4 level with Settings and its right edge aligns with the banner at the right edge of N. Change Application Name and verify that both banners respond.
- Exercise distinct and duplicate selections, missing selections or balances, valid 1-, 45- and 90-day horizons and invalid Forecast Days inputs. Check settings totals, daily activity, balances and combined balances, with today as the first date and all 91 rows available at the maximum.
- Verify that the chart continues to plot spending balances and responds to control and source changes. Check positive, negative and zero-crossing forecasts and expand and shrink the horizon. Confirm that red text still identifies negative individual balances in both forecast columns.
