# Restyle the Transaction Tracker tab

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#124 — Restyle the Transaction Tracker tab](https://github.com/sferguson12/common-cents/issues/124), part of the [Styling overhaul epic (#121)](https://github.com/sferguson12/common-cents/issues/121).

## Overview

Use the implemented Balances report as the reference for the Transaction Tracker banner and shared styles. The banner shows the application name and **Transaction Tracker** title on the left and the Common Cents logo on the right. A gold divider separates it from the report body. The banner, search criteria and results start at the same left edge. Below the criteria and help message, a green summary places **Total Amount** above the Amount column, followed by a dark teal result header and alternating light result rows.

Transaction Tracker is a live Google Sheets report. The owner selects criteria in the visible tab. A hidden **Calc:Transaction Tracker** sheet calculates the effective dates, selection state and dropdown choices. A formula in the visible report reads these criteria and the source Transactions and Categories tables and fills the result area. The summary formulas read the report's effective date range and result values. Changing the layout requires moving the controls, formulas and formatting together so that the report continues to recalculate as it does today.

## Requirements and constraints

- Follow the actual Balances implementation for the banner, right-side logo, Application Name setting, workbook palette and gold dividers. Where shared details differ, Balances takes priority over the mockup. [Balances installer](../../src/apps-script/server/BalancesReportBootstrap.ts) · [Balances presentation definition](../../src/apps-script/server/config/reports/balances-definition.json)
- Use the light grid from Balances. Remove the dark frame, top margin row and both side margin columns from the earlier proposal. Start the banner at A1 and use the full width of A:I with no added left padding. The owner clarified that the dark surround belongs to the screen capture. This supersedes the canvas wording in #124. Use the mockup to guide the arrangement of criteria and results.
- Keep the existing Time range, From and To, Date order, Group, Category, Institution, Account, Description, Note, Has Note, amount bounds and Tag controls. Preserve their choices, defaults, validations, matching and sorting logic.
- Keep the existing nine displayed fields, column widths, alignments, date and two-decimal currency formats, summary calculations, conditional Amount text colors, empty and invalid criteria messages, source lookups, and result capacity. Let the entire report scroll together, as in Balances.
- Retain the existing report and internal sheet IDs, workbook tab order, data model and logical source-column references.

The proposed colors, cell addresses and sizes below specify the presentation for review. This work is limited to the report presentation and the corresponding formula reference changes.

## Proposed visual style

Use the configured Overpass font. Reuse the Balances title, summary, header and detail colors.

| Element           | Background                                    | Text                                        | Additional styling                                         |
| ----------------- | --------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- |
| Title banner      | `accentBackground` (`#166534`)                | `headerTextColor` (white)                   | Thick gold bottom border                                   |
| Criteria labels   | `secondaryHeaderBackground` (`#D9E8EC`)       | `headerBackground` (`#164E63`)              | Bold, 11-point                                             |
| Editable criteria | `#DCFCE7` (existing input fill)               | `textColor` (`#1F2937`)                     | Native dropdowns, date inputs and checkbox as applicable   |
| Help text         | White                                         | `#6B7280`                                   | Small italic text                                          |
| Summary           | `secondaryAccentBackground` (`#1F7A45`)       | `headerTextColor`                           | Bold, Total Amount aligned above Amount                    |
| Result header     | `headerBackground`                            | `headerTextColor`                           | Bold, 11-point, thick gold bottom border                   |
| Result rows       | Configured `rowColors` (`#FFFFFF`, `#F1F5F9`) | `textColor` and existing Amount sign colors | Existing alternating row backgrounds and numeric alignment |

Use the configured `accentBorderColor` (`#D9AA47`) and the shared presentation installer's thick solid bottom border for the title banner and table header. Hide gridlines so the colored regions and blank spaces form the visible structure. Keep unused positions in the criteria area white. Style the help text as a single readable line and give the result prompt the mockup's muted italic treatment when the report displays a message. Descriptions in actual transaction rows use their ordinary text style.

## Report layout

Use the existing nine columns for the banner, controls, summary and table. Only the row positions change.

| Columns | Width in pixels | Purpose              |
| ------- | --------------- | -------------------- |
| A       | 100             | Date                 |
| B       | 300             | Description          |
| C:D     | 150 each        | Group, Category      |
| E:F     | 200 each        | Institution, Account |
| G       | 110             | Amount               |
| H       | 150             | Tags                 |
| I       | 250             | Note                 |

The following table specifies the four criteria rows and their labels and inputs. The account, note and tag inputs span multiple cells as they do in the current report.

| Row | Label          | Input | Label       | Input | Label          | Input | Label         | Input |
| --- | -------------- | ----- | ----------- | ----- | -------------- | ----- | ------------- | ----- |
| 4   | A4 Time range  | B4    | C4 From     | D4    | E4 To          | F4    | G4 Date order | H4    |
| 5   | A5 Group       | B5    | C5 Category | D5    | E5 Institution | F5    | G5 Account    | H5:I5 |
| 6   | A6 Description | B6    | C6 Note     | D6:F6 |                |       | G6 Has Note   | H6    |
| 7   | A7 Amount ≥    | B7    | C7 Amount ≤ | D7    |                |       | G7 Tag        | H7:I7 |

Lay out the report vertically as follows. The proposed starting dimensions follow the two-row Balances title and retain the existing criteria row heights.

| Row or range | Content                                              | Height in pixels       |
| ------------ | ---------------------------------------------------- | ---------------------- |
| A1:I2        | Title banner, including logo and two lines of text   | 24, 42                 |
| A3:I3        | White space below the gold divider                   | 10                     |
| A4:I7        | Criteria                                             | 30 each                |
| A8:I8        | Merged help message                                  | 24                     |
| A9:I10       | Two summary rows                                     | 24, 32                 |
| A11:I11      | White separation between summary and column headings | 10                     |
| A12:I12      | Result column headings                               | 30                     |
| A13:I        | Result rows or result prompt                         | Existing detail height |

Use a white base in A3:I11 before applying the criteria and summary fills. Apply row banding to A12:I, including the header. Keep the first result row white and alternate with the configured light gray.

Set `headerRow` to 12 and `dataRows.start` to 13. Set both `frozenHeaderRows` and `frozenColumns` to zero. Apply the Date and Amount formats and alignments to A13:A and G13:G respectively. Keep the existing result header alignments. The banner, criteria, summary and headings scroll out of view with the results.

### Title and logo

Use the implemented Balances branding mechanism. Merge A1:I1 and A2:I2 separately. In A1, display the uppercase value of the `Application Name` setting using the same lookup through `COLUMN_REF("settings","setting")` and `COLUMN_REF("settings","value")` as Balances. In A2, display `Transaction Tracker`. Use left and middle alignment, with a bold 10-point application name and bold 24-point title. The workbook's configured initial application name is `Common Cents`, and the displayed name responds to edits in Settings.

Place the same 48 × 48 pixel Common Cents logo at the right end of the banner, 10 pixels from the right edge and vertically centered, matching Balances. Anchor it to I1 with a 192-pixel horizontal offset in that 250-pixel column and a 9-pixel vertical offset in the 66-pixel banner. Set the alternative title and description to `Common Cents logo`. Use the existing image insertion approach with a binary blob and pixel offsets. [Apps Script image insertion](https://developers.google.com/apps-script/reference/spreadsheet/sheet) · [OverGridImage](https://developers.google.com/apps-script/reference/spreadsheet/over-grid-image)

Reuse `assets/images/common-cents-logo-small.png`, which the build already embeds into the Apps Script server bundle. Use the shared `LOGO_PNG_BASE64` global. A single embedded image serves the reports.

## Formula and control placement

Move the controls and their references together. The mapping compares the original Tracker layout before the restyle with the proposed positions. The hidden calculation sheet keeps its own cell positions.

| Purpose                       | Original input | Proposed input |
| ----------------------------- | -------------- | -------------- |
| Time range                    | B2             | B4             |
| From and To                   | D2, F2         | D4, F4         |
| Date order                    | H2             | H4             |
| Group, Category, Institution  | B3, D3, F3     | B5, D5, F5     |
| Account                       | H3             | H5             |
| Description, Note             | B4, D4         | B6, D6         |
| Has Note                      | H4             | H6             |
| Amount lower and upper bounds | B5, D5         | B7, D7         |
| Tag                           | H5             | H7             |

Apply the existing control validations and formats at their proposed addresses. The merged inputs use their top-left cells for formula references. Date order initially shows `Newest first` and Has Note begins unchecked. Use the same hidden selection ranges `D2:D`, `E2:E`, `F2:F`, `G2:G` and `I2:I` for the Group, Category, Institution, Account and Tag dropdowns respectively. Retain the current date, text, checkbox and numeric bounds validation, including the numeric validation formula referencing each new bound cell.

Keep `Calc:Transaction Tracker` in its existing role. Its B2 criteria state formula reads the moved visible inputs. Its B3 Today value is independent of the visible layout. Its B4 and B5 effective date formulas use the Time range input at B4 and Custom date cells at D4 and F4. Its B6 account ID lookup reads H5. The source option formulas, helper grid and criteria state values are unchanged.

Pass the visible Time range and Custom endpoints to the existing `reportDateBoundaryFormulas_` in `ReportDateRangeFormulas.ts`. Transaction Tracker supplies `$B$4`, `$D$4` and `$F$4` respectively. The helper state and Today references are `$B$2` and `$B$3` on the calculation sheet. Each report supplies its own visible addresses, so the shared date calculations work with both Tracker layouts.

Anchor the nine-column result array at A13. It reads the moved criteria and the same source data through `COLUMN_REF`. Update its sort, text, checkbox, amount and selected-option references to the mapped cells above, preserving the existing absolute references where appropriate. Keep the current messages in the Description field, now B13, for inactive criteria, invalid criteria and valid searches without matches. A conditional formatting rule on B13 can use `AND($A13="",$B13<>"")` to give those messages muted italic text. Real result rows always include a date, and so retain normal description styling. [Apps Script conditional formatting](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder)

### Help and summary

Move the help formula to A8 and reference B4 when deciding whether to show the instruction to enter both custom dates. Apply the muted italic help style to the merged A8:I8 range using Apps Script's range font styling. [Apps Script Range formatting](https://developers.google.com/apps-script/reference/spreadsheet/range)

Merge A9:F9 and A10:F10 separately for the effective date range and lower status formula. Place those formulas in A9 and A10, updating the status formula's reference to the result anchor A13. Keep the existing date format, centered alignment and criteria state handling. Apply the summary fill to the full A9:I10 range.

Put the `Total Amount` label in G9 and the total formula in G10. It reads the same readiness state and calculates its signed amount from G13:G when ready, with its existing error handling referring to A13. Keep the total numeric and right-aligned with the existing two-decimal currency format. The total label is aligned with the Amount result heading, and the value uses the 14-point bold styling of the Balances summary amounts. Keep the summary text white for all amounts. Apply the existing positive and negative Amount conditional formatting rules to G13:G only.

The open-ended result and aggregate ranges preserve the operation of the report as its results grow or shrink. A1 notation such as `G13:G` represents a column from the specified starting row onward. [Google Sheets A1 notation](https://developers.google.com/workspace/sheets/api/guides/concepts#cell)

## Configuration and initialization

Use the [existing report initialization architecture](../reporting-tabs.md).

- Update `src/apps-script/server/config/reports/transaction-tracker-definition.json` with the nine-column grid, proposed headings and data start, range styles, row heights, gridline and freeze settings, banding range and borders. The existing schema and presentation installer accept the required layout and colors.
- Set the initial row count to 5,012. Retain the current capacity rule in `TransactionTrackerReportBootstrap.ts`, using the larger of 5,000 and the allocated Transactions data row count, plus the 12 rows above the results. The installer sizes the visible grid before formatting it. The hidden helper's capacity and initial setup remain as today.
- Keep report-specific merges, label and formula writes, validations, help italic styling, image placement and conditional formatting in `TransactionTrackerReportBootstrap.ts`. Use the shared presentation installer for the configured static styles. No new layout engine or configuration language is required.
- Update the Transaction Tracker call to the shared date-range helper. Advance the workbook definition revision and document the new Transaction Tracker presentation in `docs/reporting-tabs.md` during implementation.

The new layout is installed through clean workbook initialization. Ordinary Sheets service failures follow the existing bootstrap failure reporting. Keep all source data access within the current workbook and logical mappings. The report's formula output occupies its dedicated result area, with no changes to the ledger or other source tables. The Settings lookup and local logo require the existing sheet access, and the design adds no external image hosting, services, credentials or authorization scopes.

## Decisions for human review

Compare the banner, right-side logo and shared colors directly with Balances. Review the alignment of the banner and table and the space available for transactions when scrolling.

No unresolved report behavior requirements remain. The visual choices and layout proposal require approval before implementation.

## Implementation validation

- Follow the project's test-first convention for TypeScript behavior changes. Exercise the report installer to verify the new positions, merges, control validations, settings formula, branding image, result capacity, banding and conditional formatting effects. Verify that the installer sets zero frozen rows and columns. Confirm the nine headings span A12:I12, the result formula starts at A13 and its formatting covers A13:I. Check the moved Time range and Custom date references in the shared date helper. Use behavioral tests of the installer and spreadsheet effects rather than assertions against static JSON or formula source text.
- Run workbook configuration validation and the complete test suite after implementation.
- Compare the rendered banner and shared styles with Balances. Confirm the banner starts at A1, the report fills A:I without a frame or padding, and the logo has the same right inset as Balances. Check the gold accents, light blank areas, criteria label and input contrast, summary, header and result bands. Use the mockup for the arrangement of Tracker-specific controls and results. Inspect the initial prompt, active search and results with long descriptions and notes. Scroll down past row 12 and confirm the entire header area moves out of view. Change Application Name in Settings and check the banner updates.
- Exercise the preset and Custom date ranges, both sort orders, every existing criterion individually and in combination, invalid dates and amount bounds, clearing criteria, and a valid search with no matches. Check that the options come from the same source data and that the result fields and current summary behavior are preserved.
- Verify signed positive, negative and zero results, retained date and currency formats, recalculation of the total, and visible result errors. Confirm that the amount sign colors apply only to the result cells and that prompts receive their muted styling without changing actual descriptions. Check result sets approaching the allocated capacity and an enlarged Transactions grid, and ensure the moved array has the full nine-column output area.
