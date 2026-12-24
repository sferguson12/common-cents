# Restyle the Balance History Tracker tab

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#125 — Restyle the Balance History Tracker tab](https://github.com/sferguson12/common-cents/issues/125). Part of the [Styling overhaul epic (#121)](https://github.com/sferguson12/common-cents/issues/121).

Visual reference [owner's mockup](https://github.com/sferguson12/common-cents/issues/125#issuecomment-8009618632).

## Overview

Follow the [implemented Balances presentation](0120-balances-tab-presentation.md) for the Balance History Tracker. The report starts in column A with a two-row green banner and a gold bottom border. The application name and report title are left-aligned, and the bundled Common Cents logo sits at the far right. Below the banner, the existing criteria, status message, Average Balance summary and banded history table occupy the six report columns.

The owner confirmed that the Balances implementation governs shared presentation. The mockup guides the visual hierarchy of the Tracker's filters, summary and results. Use Balances' light blank areas and full-width banner. The Tracker's grid has no margin columns, dark canvas or added left padding.

The owner selects criteria in the report. The hidden **Calc:Balance History Tracker** sheet interprets those controls and supplies the filter choices. A spreadsheet formula reads Balance History and displays the matching observations for the selected frequency. The summary shows the effective date range, result count and average balance. The new header moves these controls and formulas down together.

## Requirements and constraints

- Reuse the implemented Balances banner layout, configured Application Name setting, bundled artwork, palette, typography and gold accents.
- Keep Time range, From, To, Account, Class, Type, Institution and Frequency in their existing columns. Preserve the available choices, validation, defaults and readiness and error messages. Daily remains the initial frequency.
- Retain the six result fields, their order, widths, alignment, date format, two-decimal currency format, capacity and visible headings during scrolling. Preserve the existing date ranges, historical account identity, latest observation per account and period, result ordering, count and average. See the [original report](0089-balance-history-tracker-report.md), [filter design](0090-balance-history-tracker-filters.md) and [frequency design](0091-balance-history-tracker-frequencies.md).

## Proposed layout and styling

Keep columns A:F and their existing widths of 100, 200, 150, 100, 100 and 160 pixels. Keep gridlines hidden as on Balances. Use the configured Overpass font and light treatment for unused cells.

| Row | A                       | B        | C           | D        | E    | F               |
| --- | ----------------------- | -------- | ----------- | -------- | ---- | --------------- |
| 1   | Application name        |          |             |          |      |                 |
| 2   | Balance History Tracker |          |             |          |      |                 |
| 3   |                         |          |             |          |      |                 |
| 4   | Time range              | Dropdown | From        | Date     | To   | Date            |
| 5   | Account                 | Dropdown | Class       | Dropdown | Type | Dropdown        |
| 6   | Institution             | Dropdown |             |          |      |                 |
| 7   | Frequency               | Daily    |             |          |      |                 |
| 8   | Status message          |          |             |          |      |                 |
| 9   | Effective date range    |          |             |          |      | Average Balance |
| 10  | Matching entry count    |          |             |          |      | Average amount  |
| 11  |                         |          |             |          |      |                 |
| 12  | Date                    | Account  | Institution | Class    | Type | Balance         |
| 13+ | Result date             | Account  | Institution | Class    | Type | Balance         |

### Banner

Merge A1:F1 and A2:F2 separately, as Balances does for its two title rows. Apply `accentBackground` and white `headerTextColor` across A1:F2, with the existing thick `accentBorderColor` bottom border. Use the Balances heights of 24 and 42 pixels and the same middle vertical alignment. Put the uppercase Application Name formula in A1 at 10-point bold and the literal `Balance History Tracker` title in A2 at 24-point bold. Both use ordinary left alignment in column A. The formula uses the existing `COLUMN_REF` lookup in Settings so edits to the application name flow through to the banner. Row 3 is a 10-pixel white spacer.

Use the same transparent `common-cents-logo-small.png` bytes already embedded for Balances. The build exposes these bytes as `LOGO_PNG_BASE64`. Use the same Apps Script blob insertion approach and the same `Common Cents logo` alternative title and description. Anchor the image in F1 at 48 × 48 pixels with a vertical offset of 9 pixels. F is 160 pixels wide, so the horizontal offset is 102 pixels for the same 10-pixel right inset as Balances. Retain one copy of the image in the build. [Apps Script image insertion](https://developers.google.com/apps-script/reference/spreadsheet/sheet) · [OverGridImage](https://developers.google.com/apps-script/reference/spreadsheet/over-grid-image)

### Criteria, summary and results

- Retain the 30-pixel criteria rows. Use the Balances light `secondaryHeaderBackground` and bold `headerBackground` text on the label cells A4, C4, E4, A5, C5, E5, A6 and A7. Keep the Tracker's existing `#DCFCE7` input fill on B4, D4, F4, B5, D5, F5, B6 and B7. Center labels and inputs vertically.
- Merge A8:F8 for the existing status message. Keep the message on the light report background with the workbook body text style, and retain automatic resizing for the status row.
- Use the Balances Net Worth bar pattern for A9:F10. Apply `secondaryAccentBackground` with white bold text and use 24- and 32-pixel rows. Merge A9:E9 and A10:E10 separately for the centered effective range and count. Keep the Average Balance label and amount right-aligned in F9 and F10. Give the amount the same 14-point emphasis as Balances and retain the Tracker's two-decimal currency format.
- Use a 10-pixel white spacer in row 11. Put the existing six headings in A12:F12 at the current 30-pixel height. Use dark teal `headerBackground`, bold white header text and the thick gold bottom border used for the Balances class headings. Continue native row banding from A12:F with the header enabled and the configured white and slate detail stripes.
- Freeze the first 12 rows and keep zero frozen columns. The Tracker already freezes its criteria and headings, so carry that behavior forward to the new header position.

## Formula and control placement

Only the row positions of the visible report controls and results move. Keep the hidden calculation sheet's ranges and formula destinations.

| Current address | Proposed address | Purpose                                                              |
| --------------- | ---------------- | -------------------------------------------------------------------- |
| B2              | B4               | Time range                                                           |
| D2, F2          | D4, F4           | From and To date inputs                                              |
| B3              | B5               | Account, choice range G2:G on the calculation sheet                  |
| D3, F3          | D5, F5           | Class and Type, choice ranges D2:D and E2:E on the calculation sheet |
| B4              | B6               | Institution, choice range F2:F on the calculation sheet              |
| B5              | B7               | Frequency, with Daily, Weekly, Monthly, Quarterly and Annually       |
| A6              | A8               | Status formula                                                       |
| A7, A8          | A9, A10          | Effective date range and matching entry count                        |
| F7, F8          | F9, F10          | Average Balance label and amount                                     |
| A9:F9           | A12:F12          | Result headings                                                      |
| A10:F           | A13:F            | Six-column result formula anchored at A13                            |

Update the existing criteria state formula on the hidden sheet to read B4, D4, F4, B5, D5, F5, B6 and B7 on the visible report. Keep the established state values and their order. Today stays at helper B3. The helper's effective From and To remain in B4 and B5. Its Account ID lookup in B6 reads the visible Account selection at B5, using the same historical choice list.

The shared `reportDateBoundaryFormulas_` currently assumes Time range is in B2. Give it the visible Time range address as an argument and use it for the blank check and preset selection in both formulas. Balance History Tracker passes `$B$4` for Time range and `$D$4` and `$F$4` for the Custom endpoints. Keep the helper state and Today references at `$B$2` and `$B$3` on the calculation sheet. The Transaction Tracker caller passes the control address for its own layout, currently `$B$2`. Reuse the explicit address parameter if the [Transaction Tracker restyle proposal](0124-transaction-tracker-presentation.md) implements it first.

The result formula reads the relocated account, class, type, institution and frequency inputs. Its mapped `COLUMN_REF` source fields, filtering, grouping, latest observation selection and sorting retain their existing behavior. Point the status, count and average formulas at A13 for the result error check, A13:A for the date count and F13:F for the arithmetic mean. Keep the current distinctions between missing criteria, incomplete or reversed custom dates, no matches, and unavailable results. A ready report with no matches shows zero entries and a blank average.

## Configuration and initialization

Update `balance-history-tracker-definition.json` with the row positions and static styles. Set the header row to 12 and data start to 13. Retain the existing physical columns and use the shared presentation installer for formatting, banding, heights, gridlines and freezing. Install the title, image, merges, controls and formulas in `BalanceHistoryTrackerReportBootstrap.ts` through the existing clean initialization path.

Set the initial report size to 5,012 rows. Allocate at least the greater of 5,000 result rows or the number of allocated Balance History data rows, in addition to the 12 fixed rows. Use the configured data start to calculate the fixed row count. Keep the calculation sheet, report identity and source mappings in their current roles. Advance the workbook definition revision and record the new layout in [Reporting tabs](../reporting-tabs.md) during implementation.

The shared presentation follows Balances while the Tracker keeps its own criteria, summary values and scrolling behavior. Formatting and report setup write only their own cells on the generated report and calculation sheets. Source history and settings remain in the owner's spreadsheet and are read through the existing mappings. The local logo uses existing spreadsheet permissions. Ordinary Apps Script service errors follow the current bootstrap failure path.

## Review and implementation validation

Review the rendered Tracker beside Balances to confirm consistent banner typography, logo size and right inset, gold accents, summary treatment and light blank areas. Compare the Tracker's criteria, summary and results hierarchy with the mockup. No functional decisions remain open.

During implementation:

- Update the colocated bootstrap spec before changing TypeScript. Verify the installed controls and validations, Daily default, helper initialization, and capacity with both a small and a larger Balance History grid. Exercise both reports that use the shared time range helper.
- Initialize a synthetic workbook and check the A1:F2 banner, Settings-driven application name, right logo and ordinary left alignment. Confirm the status is readable, the criteria and headings stay frozen, the report uses the shared colors and the date and currency values keep their current display.
- Validate blank criteria, presets, filter-only criteria, Custom dates, all five frequencies, grouping, result ordering, empty results, zero and negative balances, and formula errors. Check the effective range, result count and average against the displayed rows.
- Run the configuration validator, colocated specs and full `npm test` suite after implementation.
