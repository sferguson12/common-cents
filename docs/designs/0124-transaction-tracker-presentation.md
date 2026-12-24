# Restyle the Transaction Tracker tab

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#124 — Restyle the Transaction Tracker tab](https://github.com/sferguson12/common-cents/issues/124), part of the [Styling overhaul epic (#121)](https://github.com/sferguson12/common-cents/issues/121).

## Overview

Use the implemented Balances report as the reference for the Transaction Tracker banner and shared styles. The banner shows the application name and **Transaction Tracker** title on the left and the Common Cents logo on the right. A gold divider separates it from the report body. The banner, search criteria and results start at the same left edge. The charcoal canvas frames the report body as specified in #124. Below the criteria and help message, a green summary places **Total Amount** above the Amount column, followed by a dark teal result header and alternating light result rows.

Transaction Tracker is a live Google Sheets report. The owner selects criteria in the visible tab. A hidden **Calc:Transaction Tracker** sheet calculates the effective dates, selection state and dropdown choices. A formula in the visible report reads these criteria and the source Transactions and Categories tables and fills the result area. The summary formulas read the report's effective date range and result values. Changing the layout requires moving the controls, formulas and formatting together so that the report continues to recalculate as it does today.

## Requirements and constraints

- Follow the actual Balances implementation for the banner, right-side logo, Application Name setting, workbook palette and gold dividers. Where shared details differ, Balances takes priority over the mockup. [Balances installer](../../src/apps-script/server/BalancesReportBootstrap.ts) · [Balances presentation definition](../../src/apps-script/server/config/reports/balances-definition.json)
- Keep the charcoal canvas specified in #124 and align the banner and report body at the same left edge with no padding column between them and the canvas. Use the mockup to guide the arrangement of criteria and results.
- Keep the existing Time range, From and To, Date order, Group, Category, Institution, Account, Description, Note, Has Note, amount bounds and Tag controls. Preserve their choices, defaults, validations, matching and sorting logic.
- Keep the existing nine displayed fields, column widths, alignments, date and two-decimal currency formats, summary calculations, conditional Amount text colors, empty and invalid criteria messages, source lookups, and result capacity. Keep the criteria, summary and result headers visible during vertical scrolling.
- Retain the existing report and internal sheet IDs, workbook tab order, data model and logical source-column references.

The proposed colors, cell addresses and sizes below specify the presentation for review. This work is limited to the report presentation and the corresponding formula reference changes.

## Proposed visual style

Use the configured Overpass font. Reuse the Balances title, summary, header and detail colors. The charcoal frame is local to Transaction Tracker.

| Element           | Background                                    | Text                                        | Additional styling                                         |
| ----------------- | --------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------- |
| Outer canvas      | `#333333`                                     |                                             | Narrow charcoal margins                                    |
| Title banner      | `accentBackground` (`#166534`)                | `headerTextColor` (white)                   | Thick gold bottom border                                   |
| Criteria labels   | `secondaryHeaderBackground` (`#D9E8EC`)       | `headerBackground` (`#164E63`)              | Bold, 11-point                                             |
| Editable criteria | `#DCFCE7` (existing input fill)               | `textColor` (`#1F2937`)                     | Native dropdowns, date inputs and checkbox as applicable   |
| Help text         | White                                         | `#6B7280`                                   | Small italic text                                          |
| Summary           | `secondaryAccentBackground` (`#1F7A45`)       | `headerTextColor`                           | Bold, Total Amount aligned above Amount                    |
| Result header     | `headerBackground`                            | `headerTextColor`                           | Bold, 11-point, thick gold bottom border                   |
| Result rows       | Configured `rowColors` (`#FFFFFF`, `#F1F5F9`) | `textColor` and existing Amount sign colors | Existing alternating row backgrounds and numeric alignment |

Use the configured `accentBorderColor` (`#D9AA47`) and the shared presentation installer's thick solid bottom border for the title banner and table header. Hide gridlines so the colored regions and blank spaces form the visible structure. Keep unused positions in the criteria area white. Style the help text as a single readable line and give the result prompt the mockup's muted italic treatment when the report displays a message. Descriptions in actual transaction rows use their ordinary text style.

## Report layout

Declare 11 physical columns in the report definition. The nine existing result columns shift one column to the right as a contiguous group, between the two charcoal canvas columns. The banner, controls, summary and table span the same nine columns. The result field order and widths stay the same.

| Columns | Width in pixels | Purpose               |
| ------- | --------------- | --------------------- |
| A       | 12              | Left charcoal margin  |
| B       | 100             | Date                  |
| C       | 300             | Description           |
| D:E     | 150 each        | Group, Category       |
| F:G     | 200 each        | Institution, Account  |
| H       | 110             | Amount                |
| I       | 150             | Tags                  |
| J       | 250             | Note                  |
| K       | 12              | Right charcoal margin |

The following table specifies the four criteria rows and their labels and inputs. The account, note and tag inputs span multiple cells as they do in the current report.

| Row | Label          | Input | Label       | Input | Label          | Input | Label         | Input |
| --- | -------------- | ----- | ----------- | ----- | -------------- | ----- | ------------- | ----- |
| 5   | B5 Time range  | C5    | D5 From     | E5    | F5 To          | G5    | H5 Date order | I5    |
| 6   | B6 Group       | C6    | D6 Category | E6    | F6 Institution | G6    | H6 Account    | I6:J6 |
| 7   | B7 Description | C7    | D7 Note     | E7:G7 |                |       | H7 Has Note   | I7    |
| 8   | B8 Amount ≥    | C8    | D8 Amount ≤ | E8    |                |       | H8 Tag        | I8:J8 |

Lay out the report vertically as follows. The proposed starting dimensions follow the two-row Balances title and retain the existing criteria row heights.

| Row or range | Content                                              | Height in pixels       |
| ------------ | ---------------------------------------------------- | ---------------------- |
| A1:K1        | Charcoal top margin                                  | 12                     |
| B2:J3        | Title banner, including logo and two lines of text   | 24, 42                 |
| B4:J4        | White space below the gold divider                   | 10                     |
| B5:J8        | Criteria                                             | 30 each                |
| B9:J9        | Merged help message                                  | 24                     |
| B10:J11      | Two summary rows                                     | 24, 32                 |
| B12:J12      | White separation between summary and column headings | 10                     |
| B13:J13      | Result column headings                               | 30                     |
| B14:J        | Result rows or result prompt                         | Existing detail height |

Fill A1:K1, A2:A and K2:K with charcoal. Use a white base in B4:J12 before applying the criteria and summary fills. Apply row banding to B13:J, including the header. The white report and charcoal side margins continue down the result grid. This keeps the result area open for additional rows.

Set `headerRow` to 13, `dataRows.start` to 14, `frozenHeaderRows` to 13 and `frozenColumns` to zero. The Date and Amount formats and alignments apply to B14:B and H14:H respectively. Keep the existing result header alignments. Freeze the additional rows so all the existing controls and report headings remain accessible while reviewing a long result set. Check the resulting frozen area during visual review because the banner takes more vertical space.

### Title and logo

Use the implemented Balances branding mechanism. Merge B2:J2 and B3:J3 separately. In B2, display the uppercase value of the `Application Name` setting using the same lookup through `COLUMN_REF("settings","setting")` and `COLUMN_REF("settings","value")` as Balances. In B3, display `Transaction Tracker`. Use left and middle alignment, with a bold 10-point application name and bold 24-point title. The workbook's configured initial application name is `Common Cents`, and the displayed name responds to edits in Settings.

Place the same 48 × 48 pixel Common Cents logo at the right end of the banner, 10 pixels from the right edge and vertically centered, matching Balances. Anchor it to J2 with a 192-pixel horizontal offset in that 250-pixel column and a 9-pixel vertical offset in the 66-pixel banner. Set the alternative title and description to `Common Cents logo`. Use the existing image insertion approach with a binary blob and pixel offsets. [Apps Script image insertion](https://developers.google.com/apps-script/reference/spreadsheet/sheet) · [OverGridImage](https://developers.google.com/apps-script/reference/spreadsheet/over-grid-image)

Reuse `assets/images/common-cents-logo-small.png`, which the build already embeds into the Apps Script server bundle. Use the shared `LOGO_PNG_BASE64` global. A single embedded image serves the reports.

## Formula and control placement

The visible sheet's row and column changes require coordinated edits in the report installer and its hidden helper's formulas. The helper's own cell positions stay the same. The following mapping covers all visible inputs used by the report calculations.

| Purpose                       | Existing input | Proposed input |
| ----------------------------- | -------------- | -------------- |
| Time range                    | B2             | C5             |
| From and To                   | D2, F2         | E5, G5         |
| Date order                    | H2             | I5             |
| Group, Category, Institution  | B3, D3, F3     | C6, E6, G6     |
| Account                       | H3             | I6             |
| Description, Note             | B4, D4         | C7, E7         |
| Has Note                      | H4             | I7             |
| Amount lower and upper bounds | B5, D5         | C8, E8         |
| Tag                           | H5             | I8             |

Apply the existing control validations and formats at their proposed addresses. The merged inputs use their top-left cells for formula references. Date order initially shows `Newest first` and Has Note begins unchecked. Use the same hidden selection ranges `D2:D`, `E2:E`, `F2:F`, `G2:G` and `I2:I` for the Group, Category, Institution, Account and Tag dropdowns respectively. Retain the current date, text, checkbox and numeric bounds validation, including the numeric validation formula referencing each new bound cell.

Keep `Calc:Transaction Tracker` in its existing role. Its B2 criteria state formula reads the moved visible inputs. Its B3 Today value is independent of the visible layout. Its B4 and B5 effective date formulas use the Time range input at C5 and Custom date cells at E5 and G5. Its B6 account ID lookup reads I6. The source option formulas, helper grid and criteria state values are unchanged.

The shared `reportDateBoundaryFormulas_` in `ReportDateRangeFormulas.ts` currently hardcodes the visible Time range cell B2 in both boundary formulas. Give that helper an explicit Time range cell parameter, separate from the helper's state and Today cell parameters. Transaction Tracker passes `$C$5` for the Time range and `$E$5` and `$G$5` for the custom endpoints. Balance History Tracker supplies its visible input addresses, currently `$B$2`, `$D$2` and `$F$2`. Both callers keep the helper state and Today references `$B$2` and `$B$3` within their respective calculation sheets. This preserves the shared date semantics across reports without introducing report-specific date calculations.

Move the result array formula from A10 to B14. It still emits exactly nine columns and reads the moved criteria and the same source data through `COLUMN_REF`. Update its sort, text, checkbox, amount and selected-option references to the mapped cells above, preserving the existing absolute references where appropriate. Keep the current messages in the Description field, now C14, for inactive criteria, invalid criteria and valid searches without matches. A conditional formatting rule on C14 can use `AND($B14="",$C14<>"")` to give those messages muted italic text. Real result rows always include a date, and so retain normal description styling. [Apps Script conditional formatting](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder)

### Help and summary

Move the help formula to B9 and reference C5 when deciding whether to show the instruction to enter both custom dates. Apply the muted italic help style to the merged B9:J9 range using Apps Script's range font styling. [Apps Script Range formatting](https://developers.google.com/apps-script/reference/spreadsheet/range)

Merge B10:G10 and B11:G11 separately for the existing calculated date range and lower status formula. Move those formulas from A7 and A8 to B10 and B11, updating the status formula's reference to the result anchor B14. Keep the existing date format, centered alignment and criteria state handling. Apply the summary fill to the full B10:J11 range.

Put the `Total Amount` label in H10 and move the existing total formula from G8 to H11. It reads the same readiness state and calculates its signed amount from H14:H when ready, with its existing error handling referring to B14. Keep the total numeric and right-aligned with the existing two-decimal currency format. The total label is aligned with the Amount result heading, and the value uses the 14-point bold styling of the Balances summary amounts. Keep the summary text white for all amounts. Apply the existing positive and negative Amount conditional formatting rules to H14:H only.

The open-ended result and aggregate ranges preserve the operation of the report as its results grow or shrink. A1 notation such as `H14:H` represents a column from the specified starting row onward. [Google Sheets A1 notation](https://developers.google.com/workspace/sheets/api/guides/concepts#cell)

## Configuration and initialization

Use the [existing report initialization architecture](../reporting-tabs.md).

- Update `src/apps-script/server/config/reports/transaction-tracker-definition.json` with the 11-column grid, proposed headings and data start, range styles, row heights, gridline and freeze settings, banding range and borders. The existing schema and presentation installer accept the required layout and colors. The two canvas columns have no data headings or input controls.
- Set the initial row count to 5,013. Retain the current capacity rule in `TransactionTrackerReportBootstrap.ts`, using the larger of 5,000 and the allocated Transactions data row count, plus the 13 rows above the results. The installer sizes the visible grid before formatting it. The hidden helper's capacity and initial setup remain as today.
- Keep report-specific merges, label and formula writes, validations, help italic styling, image placement and conditional formatting in `TransactionTrackerReportBootstrap.ts`. Use the shared presentation installer for the configured static styles. No new layout engine or configuration language is required.
- Update the shared date-range helper and its two callers as described above. Advance the workbook definition revision and document the new Transaction Tracker presentation in `docs/reporting-tabs.md` during implementation.

The new layout is installed through clean workbook initialization. Ordinary Sheets service failures follow the existing bootstrap failure reporting. Keep all source data access within the current workbook and logical mappings. The report's formula output occupies its dedicated result area, with no changes to the ledger or other source tables. The Settings lookup and local logo require the existing sheet access, and the design adds no external image hosting, services, credentials or authorization scopes.

## Decisions for human review

Compare the banner, right-side logo and shared colors directly with Balances. Review the alignment of the banner and report, the charcoal canvas required by #124 and the space occupied by the frozen rows. The continuous result area preserves room for additional results.

No unresolved report behavior requirements remain. The visual choices and layout proposal require approval before implementation.

## Implementation validation

- Follow the project's test-first convention for TypeScript behavior changes. Exercise the report installer to verify the new positions, merges, control validations, settings formula, branding image, result capacity, banding and conditional formatting effects. Confirm that only the nine result columns contain result headings and that result formatting and formula anchors start at row 14. Cover the relocated Time range argument in the shared date helper while retaining the Balance History Tracker's current behavior. Use behavioral tests of the installer and spreadsheet effects rather than assertions against static JSON or formula source text.
- Run workbook configuration validation and the complete test suite after implementation.
- Compare the rendered banner and shared styles with Balances. Check the right-side logo, gold accents, aligned left edges with no padding, charcoal canvas, criteria label and input contrast, summary, header and result bands. Use the mockup for the arrangement of Tracker-specific controls and results. Inspect the initial prompt, active search and results with long descriptions and notes, and confirm the freeze behavior while scrolling. Change Application Name in Settings and check the banner updates.
- Exercise the preset and Custom date ranges, both sort orders, every existing criterion individually and in combination, invalid dates and amount bounds, clearing criteria, and a valid search with no matches. Check that the options come from the same source data and that the result fields and current summary behavior are preserved.
- Verify signed positive, negative and zero results, retained date and currency formats, recalculation of the total, and visible result errors. Confirm that the amount sign colors apply only to the result cells and that prompts receive their muted styling without changing actual descriptions. Check result sets approaching the allocated capacity and an enlarged Transactions grid, and ensure the moved array has the full nine-column output area.
