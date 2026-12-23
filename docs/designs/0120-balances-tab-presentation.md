# Improve the visual style of the Balances tab

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#120 — Improve the visual style of the Balances tab](https://github.com/sferguson12/common-cents/issues/120).

## Overview

Use **Balances** to explore a new visual style for Common Cents tabs, based on the owner's mockup. Add a prominent Account Balances title banner, give Net Worth its own prominent summary bar, and establish a visual hierarchy between class summaries, account group headings and individual account rows. Evaluate the resulting Balances tab before applying the style to other tabs.

The [current Balances report](../reporting-tabs.md#balances-as-the-example) uses a hidden **Calc:Balances** sheet to calculate current and projected balances. The visible report presents Net Worth, the Assets and Liabilities class totals, and dynamically grouped accounts. The proposed presentation moves these results down to accommodate the new title banner and retains their existing calculations.

## Requirements and constraints

- Apply the new style to Balances first. Use the supplied mockup as a guide to its visual structure and hierarchy. The precise colors may differ from the mockup.
- Retain the existing workbook header and accent colors where suitable. Introduce a slightly lighter secondary accent for the Net Worth bar and a light secondary background with dark text for account group headings.
- Add a gold bottom border to the title banner and both class summaries, as shown in the mockup.
- Retain the existing account row banding colors, column widths and horizontal alignments. In particular, the Current and Projected labels remain centered above their individually aligned amounts. The mockup's column alignment is outside the requirements.
- Include a temporary logo placeholder in the title banner. The owner has a logo image that may need revisions. Its final artwork, positioning and integration will be decided separately.
- Preserve the existing balance and projection rules, number formats, dynamic grouping and sorting, account inclusion, and stale balance highlighting.

## Proposed visual style

Continue to use the workbook's Overpass font and existing palette. The following colors establish the hierarchy for the first iteration and are proposals for visual review.

| Element                | Background                    | Text               | Additional styling                                |
| ---------------------- | ----------------------------- | ------------------ | ------------------------------------------------- |
| Title banner           | `#166534` existing            | `#FFFFFF` existing | Gold bottom border, large title                   |
| Net Worth              | `#1F7A45` new                 | `#FFFFFF` existing | Larger, bold label and amounts                    |
| Assets and Liabilities | `#164E63` existing            | `#FFFFFF` existing | Bold class titles and amounts, gold bottom border |
| Account group headings | `#D9E8EC` new                 | `#164E63` existing | Bold group labels and subtotals                   |
| Account rows           | `#FFFFFF`, `#F1F5F9` existing | `#1F2937` existing | Existing banding and detail formatting            |

Use `#D9AA47` for the new gold border accent. Apply a medium solid border along the bottom edge of each specified banner, using the Apps Script range border API. [Apps Script Range formatting](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Border styles](https://developers.google.com/apps-script/reference/spreadsheet/border-style)

Retain the current light appearance of empty space and group spacers for the first iteration. The mockup also shows a dark charcoal canvas behind the panels, including the empty parts of each panel and their gutter. Adopting that treatment would require a decision about the color and how banding should interact with empty rows. Defer that decision until visual review of the initial layout.

## Proposed report layout

Keep the existing nine columns and their widths. Assets occupy A:D, Liabilities occupy F:I, and E remains the 20-pixel gap. Add three rows ahead of the current summary area to accommodate the two-row title banner and its spacer.

| Row | A                   | B              | C             | D               | E   | F                | G              | H                 | I                   |
| --- | ------------------- | -------------- | ------------- | --------------- | --- | ---------------- | -------------- | ----------------- | ------------------- |
| 1   | [Logo] COMMON CENTS |                |               |                 |     |                  |                |                   |                     |
| 2   | Account Balances    |                |               |                 |     |                  |                |                   |                     |
| 3   |                     |                |               |                 |     |                  |                |                   |                     |
| 4   | NET WORTH           |                |               |                 |     |                  |                | Current           | Projected           |
| 5   |                     |                |               |                 |     |                  |                | Current net worth | Projected net worth |
| 6   |                     |                |               |                 |     |                  |                |                   |                     |
| 7   |                     |                | Current       | Projected       |     |                  |                | Current           | Projected           |
| 8   | ASSETS              |                | Current total | Projected total |     | LIABILITIES      |                | Current total     | Projected total     |
| 9   |                     |                |               |                 |     |                  |                |                   |                     |
| 10+ | Group or account    | Updated or age | Current value | Projected value |     | Group or account | Updated or age | Current value     | Projected value     |

The balance descriptions in rows 5 and 8 represent numeric formula results. The detail rows starting at row 10 expand independently in the two panels.

- Merge A1:I1 and A2:I2 separately for the brand line and report title. Left-align the text and use approximately 10-point regular type for the brand and 24-point bold type for the title. The temporary `[Logo]` text beside the brand is sufficient for evaluating the layout without an additional spreadsheet column. Use row heights of 24 and 42 pixels respectively.
- Apply the title background across A1:I2 and the gold border below it. Separate the title and the Net Worth bar with row 3, approximately 10 pixels high.
- Apply the lighter green background across A4:I5. Merge A4:G5 for the left-aligned Net Worth label, vertically centered across the two rows. The Current and Projected labels at H4:I4 remain individual, centered 11-point cells. Use approximately 18-point bold type for the Net Worth label and H5:I5 amounts. Allow row heights of 24 and 32 pixels for rows 4 and 5.
- Keep row 6 as a spacer. Give A7:D8 and F7:I8 their existing dark teal background, 11-point white header text and gold bottom borders. Retain the individual centered labels in C7:D7 and H7:I7 above their respective amounts. Keep row 9 as the spacer before account groups. Use approximately 10-pixel heights for rows 6 and 9.
- Apply the new light group heading background and dark teal text through the existing conditional formatting rules. Account group rows move as accounts are added or regrouped, so the group heading style must follow the generated row rather than a fixed address.
- Retain the existing row height and font size for account detail, keep gridlines hidden, and leave frozen rows and columns set to zero.

## Formula placement and presentation ranges

Move the summary formulas to their new rows.

| Cell | Formula                                                         |
| ---- | --------------------------------------------------------------- |
| H5   | `=C$8-H$8`                                                      |
| I5   | `=D$8-I$8`                                                      |
| C8   | `=SUMIF('Calc:Balances'!C2:C,"Asset",'Calc:Balances'!F2:F)`     |
| D8   | `=SUMIF('Calc:Balances'!C2:C,"Asset",'Calc:Balances'!G2:G)`     |
| H8   | `=SUMIF('Calc:Balances'!C2:C,"Liability",'Calc:Balances'!F2:F)` |
| I8   | `=SUMIF('Calc:Balances'!C2:C,"Liability",'Calc:Balances'!G2:G)` |

Move the existing grouped panel formulas from A7 and F7 to A10 and F10. Retain their four-column outputs and the values used to identify group headings and account rows.

Move all presentation ranges that depend on the previous summary or detail row positions.

| New range                            | Presentation                                                            |
| ------------------------------------ | ----------------------------------------------------------------------- |
| H4:I4, C7:D7, H7:I7                  | Centered Current and Projected labels                                   |
| H5:I5, C8:D8, H8:I8, C10:D and H10:I | Existing currency format `$#,##0.00;-$#,##0.00`                         |
| B8:B and G8:G                        | Existing right alignment                                                |
| B10:B and G10:G                      | Existing relative age number format and stale balance red text rule     |
| A11:I                                | Existing banding colors and starting position relative to detail output |
| A10:D through the last allocated row | Light group heading format when `=AND($A10<>"",$B10="Updated")` is true |
| F10:I through the last allocated row | Light group heading format when `=AND($F10<>"",$G10="Updated")` is true |

The group conditional formatting formulas start at row 10 because their row references are relative to the first row of the applied ranges. The two detail panels continue to recalculate and resize their output within the report's existing capacity. [Google Sheets conditional formatting](https://support.google.com/docs/answer/78413)

## Bootstrap and configuration

Install the layout through the existing report initialization path. Keep report-specific labels, merges, formulas and conditional formatting in `src/apps-script/server/BalancesReportBootstrap.ts`. Continue to use the shared `src/apps-script/server/bootstrap/Presentation.ts` installer for static formatting configured in `src/apps-script/server/config/reports/balances-definition.json`.

Add `secondaryAccentBackground`, `secondaryHeaderBackground` and `accentBorderColor` palette entries to the workbook presentation in `src/apps-script/server/config/workbook-definition.json`. This extends the current color scheme and allows the Balances configuration and its group formatting rules to refer to the same colors. Extend the presentation types in `src/apps-script/server/bootstrap/BootstrapTypes.ts`, color resolution in `Presentation.ts`, and the validation definitions in `src/apps-script/server/schema/workbook-definition.schema.json` to recognize the new entries. Extend configured report range styles with a `bottomBorder` color that uses the medium solid style for the three fixed banner ranges. Only the Balances report uses the new style in this iteration.

Set the configured detail start row to 10 and increase the visible grid from 112 to 115 rows. This preserves its 106 rows of detail capacity after the nine fixed rows at the top. The hidden Calc:Balances grid and calculation formulas retain their current layout. Advance the workbook definition revision and update the current Balances report description in `docs/reporting-tabs.md` as part of implementation.

The layout change writes only to the newly created report through the existing bootstrap lifecycle. The underlying Accounts, Balance History and Transactions data stays in the owner's spreadsheet and continues to be read through the existing logical column mappings. The new presentation requires no additional permissions or external services.

## Logo integration

An actual logo can be embedded later as an image that floats over the spreadsheet cells. When the final image is ready, the proposed approach is to bundle the owner's image file as part of the Apps Script build, for example as PNG bytes or a base64 representation decoded at runtime. Create an Apps Script blob with `Utilities.newBlob`, then pass it to `Sheet.insertImage(blob, column, row, offsetX, offsetY)` during report creation. The return value is an `OverGridImage` that supports pixel offsets, width, height and alternative text. Google documents a 2 MB limit for the inserted blob. [Utilities.newBlob](https://developers.google.com/apps-script/reference/utilities/utilities) · [Sheet.insertImage](https://developers.google.com/apps-script/reference/spreadsheet/sheet) · [OverGridImage](https://developers.google.com/apps-script/reference/spreadsheet/over-grid-image)

This approach allows the logo to sit beside the title independently of the report's column widths. It uses locally bundled image bytes and the existing spreadsheet permissions, without needing to host the image at a public URL or request Drive access. The exact asset, build-time embedding, title spacing and image dimensions will be resolved when the owner supplies the final logo. For this iteration the text placeholder represents the future logo, and no image loading or asset packaging is introduced.

## Decisions for human review

- Review the proposed hierarchy, color choices and title sizing in the layout. The exact shades, sizes and spacings are suggested starting points for visual iteration.
- Decide after inspecting the first result whether to adopt the mockup's dark canvas behind the panels and between groups. The recommended initial presentation keeps the current blank areas and banding treatment.
- Confirm the final logo artwork and how it fits beside the brand and title in a later iteration.

The choice to try this styling on Balances before extending it to other tabs is an established requirement. The proposed implementation choices require human approval before implementation begins.

## Validation considerations

- Follow the test-first convention for TypeScript changes. Exercise the report installer with the proposed layout, checking the moved labels, formulas, panel anchors, presentation effects, conditional formatting rules, border applications and retained column alignment. Test shared presentation code that consumes any newly introduced style properties through its effects. Run the full test suite after implementation.
- Inspect the Balances report with representative Assets and Liabilities accounts, at least two account groups, different current and projected balances, and an aged balance. Confirm the title, Net Worth bar, class summaries, gold borders, group heading contrast, existing banding and column alignments match the design.
- Check an empty panel and changes to account grouping. Confirm each group heading keeps its new style as it moves and that the existing subtotal and Net Worth calculations continue to produce the corresponding results.
