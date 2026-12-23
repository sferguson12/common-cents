# Improve the visual style of the Balances tab

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#120 — Improve the visual style of the Balances tab](https://github.com/sferguson12/common-cents/issues/120).

## Overview

Use **Balances** to explore a new visual style for Common Cents tabs, based on the owner's mockup. Add a prominent Account Balances title banner, give Net Worth its own prominent summary bar, and establish a visual hierarchy between class summaries, account group headings and individual account rows. Evaluate the resulting Balances tab before applying the style to other tabs.

The [current Balances report](../reporting-tabs.md#balances-as-the-example) uses a hidden **Calc:Balances** sheet to calculate current and projected balances. The visible report presents Net Worth, the Assets and Liabilities class totals, and dynamically grouped accounts. The proposed presentation moves these results down to accommodate the new title banner and retains their existing calculations.

## Requirements and constraints

- Apply the new style to Balances first. Use the supplied mockup as a guide to its visual structure and hierarchy. The precise colors may differ from the mockup.
- Retain the existing workbook header and accent colors where suitable. Introduce a slightly lighter secondary accent for the Net Worth bar and a light secondary background with dark text for account group headings.
- Add a thick gold bottom border to the title banner and both class summaries, making the accent clearly visible.
- Retain the existing account row banding colors, column widths and horizontal alignments. In particular, the Current and Projected labels remain centered above their individually aligned amounts. The mockup's column alignment is outside the requirements.
- Make the application name a configurable text setting whose initial value comes from the workbook definition. The owner can change the name in Settings, and the report's brand line reads that value.
- Embed the supplied `assets/images/common-cents-logo-small.png` logo at the far right of the title banner.
- Display all visible balance amounts in whole dollars, with no decimal places. Preserve the underlying numeric precision, existing balance and projection rules, relative age format, dynamic grouping and sorting, account inclusion, and stale balance highlighting.

## Proposed visual style

Continue to use the workbook's Overpass font and existing palette. The following colors establish the hierarchy for the first iteration and are proposals for visual review.

| Element                | Background                    | Text               | Additional styling                                      |
| ---------------------- | ----------------------------- | ------------------ | ------------------------------------------------------- |
| Title banner           | `#166534` existing            | `#FFFFFF` existing | Thick gold bottom border, bold brand and large title    |
| Net Worth              | `#1F7A45` new                 | `#FFFFFF` existing | 18-point bold label, 14-point bold amounts              |
| Assets and Liabilities | `#164E63` existing            | `#FFFFFF` existing | Bold class titles and amounts, thick gold bottom border |
| Account group headings | `#D9E8EC` new                 | `#164E63` existing | Bold group labels and subtotals                         |
| Account rows           | `#FFFFFF`, `#F1F5F9` existing | `#1F2937` existing | Existing banding and detail formatting                  |

Use `#D9AA47` for the new gold border accent. Apply a thick solid border (`SpreadsheetApp.BorderStyle.SOLID_THICK`) along the bottom edge of each specified banner, using the Apps Script range border API. [Apps Script Range formatting](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Border styles](https://developers.google.com/apps-script/reference/spreadsheet/border-style)

Retain the current light appearance of empty space and group spacers for the first iteration. The mockup also shows a dark charcoal canvas behind the panels, including the empty parts of each panel and their gutter. Adopting that treatment would require a decision about the color and how banding should interact with empty rows. Defer that decision until visual review of the initial layout.

## Proposed report layout

Keep the existing nine columns and their widths. Assets occupy A:D, Liabilities occupy F:I, and E remains the 20-pixel gap. Add three rows ahead of the current summary area to accommodate the two-row title banner and its spacer.

| Row | A                | B              | C             | D               | E   | F                | G              | H                 | I                   |
| --- | ---------------- | -------------- | ------------- | --------------- | --- | ---------------- | -------------- | ----------------- | ------------------- |
| 1   | Application name |                |               |                 |     |                  |                |                   |                     |
| 2   | Account Balances |                |               |                 |     |                  |                |                   |                     |
| 3   |                  |                |               |                 |     |                  |                |                   |                     |
| 4   | NET WORTH        |                |               |                 |     |                  |                | Current           | Projected           |
| 5   |                  |                |               |                 |     |                  |                | Current net worth | Projected net worth |
| 6   |                  |                |               |                 |     |                  |                |                   |                     |
| 7   |                  |                | Current       | Projected       |     |                  |                | Current           | Projected           |
| 8   | ASSETS           |                | Current total | Projected total |     | LIABILITIES      |                | Current total     | Projected total     |
| 9   |                  |                |               |                 |     |                  |                |                   |                     |
| 10+ | Group or account | Updated or age | Current value | Projected value |     | Group or account | Updated or age | Current value     | Projected value     |

The balance descriptions in rows 5 and 8 represent numeric formula results. The detail rows starting at row 10 expand independently in the two panels.

- Merge A1:I1 and A2:I2 separately for the brand line and report title. Left-align the text and use approximately 10-point bold type for the brand and 24-point bold type for the title. Row 1 contains the configured application name, displayed in uppercase to match the mockup. Row 2 contains the report title `Account Balances`. Use row heights of 24 and 42 pixels respectively.
- Embed the logo over the far right of the two-row title banner, anchored to I1. With column I's existing 130-pixel width, a 48 × 48 pixel image and a 72-pixel horizontal offset give the logo a 10-pixel right inset. Use a 9-pixel vertical offset to center the image in the 66-pixel-high banner. This separates the image from the title and application name and allows both text lines to use ordinary left alignment.
- Apply the title background across A1:I2 and the gold border below it. Separate the title and the Net Worth bar with row 3, approximately 10 pixels high.
- Apply the lighter green background across A4:I5. Merge A4:G5 for the left-aligned Net Worth label, vertically centered across the two rows. The Current and Projected labels at H4:I4 remain individual, centered 11-point cells. Use approximately 18-point bold type for the Net Worth label and 14-point bold type for the Current and Projected Net Worth amounts in H5:I5. Allow row heights of 24 and 32 pixels for rows 4 and 5.
- Keep row 6 as a spacer. Give A7:D8 and F7:I8 their existing dark teal background, 11-point white header text and gold bottom borders. Retain the individual centered labels in C7:D7 and H7:I7 above their respective amounts. Keep row 9 as the spacer before account groups. Use approximately 10-pixel heights for rows 6 and 9.
- Apply the new light group heading background and dark teal text through the existing conditional formatting rules. Account group rows move as accounts are added or regrouped, so the group heading style must follow the generated row rather than a fixed address.
- Retain the existing row height and font size for account detail, keep gridlines hidden, and leave frozen rows and columns set to zero.

## Application name configuration

Use the existing [Settings registry](0004-settings-tab.md) for the application name. The proposed flow is from the workbook definition's initial value to the editable Settings row, then from that row to the rendered brand line on Balances.

1. Declare the default in a required top-level `applicationName` string property in `src/apps-script/server/config/workbook-definition.json`, initially `Common Cents`. The workbook manifest is the source for this initial value.
2. Add an `Application Name` setting definition in `src/apps-script/server/config/tabs/settings-definition.json`, with `valueType` of `text`, plain text number format `@`, and description `Application name displayed in report headers.` Give its Setting and Description cells the existing warning-only protections. Its Value remains editable.
3. Extend `scripts/build-workbook-definition.mjs` and `src/apps-script/server/schema/workbook-manifest.schema.json` to recognize the application name. The build copies the manifest's value into the `Application Name` setting's `initialValue` in the assembled workbook definition. This uses the existing setting initialization contract with a single source for the default.
4. During clean workbook initialization, the existing `installSettings_` function writes the configured row and its initial Value. Bootstrap already installs Settings and Tab Layout mappings before installing the report formulas.
5. Install a spreadsheet formula in A1 that retrieves the `Application Name` value from Settings. Use the existing `COLUMN_REF("settings","setting")` and `COLUMN_REF("settings","value")` logical ranges with an exact `XLOOKUP` on the setting name. Apply uppercase as display formatting, leaving the stored name unchanged. The Sheets formula recalculates when the owner edits the Setting's Value. Like the other report formulas, it depends on the standard `COLUMN_REF` named function setup. [Google Sheets XLOOKUP](https://support.google.com/docs/answer/12405947) · [Named function setup](0005-tab-layout-tab.md#column_ref-named-function)

The configured Settings value is the report's source of truth after initialization. Updating the name in Settings is sufficient to change the display, without a new build or a separate synchronization operation. The workbook manifest's `applicationName` property supplies the initial value only. The report title stays `Account Balances`; the setting supplies the application name above it. Special handling for an empty name is unspecified, and no fallback name or custom error behavior is part of this proposal.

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
| H5:I5, C8:D8, H8:I8, C10:D and H10:I | Whole-dollar currency display format `$#,##0;-$#,##0`                   |
| B8:B and G8:G                        | Existing right alignment                                                |
| B10:B and G10:G                      | Existing relative age number format and stale balance red text rule     |
| A11:I                                | Existing banding colors and starting position relative to detail output |
| A10:D through the last allocated row | Light group heading format when `=AND($A10<>"",$B10="Updated")` is true |
| F10:I through the last allocated row | Light group heading format when `=AND($F10<>"",$G10="Updated")` is true |

The currency format displays Net Worth, class totals, group subtotals and account amounts rounded to whole dollars. The underlying numeric values and calculations retain their full precision. The group conditional formatting formulas start at row 10 because their row references are relative to the first row of the applied ranges. The two detail panels continue to recalculate and resize their output within the report's existing capacity. [Google Sheets conditional formatting](https://support.google.com/docs/answer/78413)

## Bootstrap and configuration

Install the layout through the existing report initialization path. Keep report-specific labels, merges, formulas, image placement and conditional formatting in `src/apps-script/server/BalancesReportBootstrap.ts`. Continue to use the shared `src/apps-script/server/bootstrap/Presentation.ts` installer for static formatting configured in `src/apps-script/server/config/reports/balances-definition.json`.

Add `secondaryAccentBackground`, `secondaryHeaderBackground` and `accentBorderColor` palette entries to the workbook presentation in `src/apps-script/server/config/workbook-definition.json`. This extends the current color scheme and allows the Balances configuration and its group formatting rules to refer to the same colors. Extend the presentation types in `src/apps-script/server/bootstrap/BootstrapTypes.ts`, color resolution in `Presentation.ts`, and the validation definitions in `src/apps-script/server/schema/workbook-definition.schema.json` to recognize the new entries. Extend configured report range styles with a `bottomBorder` color that uses the thick solid style for the three fixed banner ranges. Only the Balances report uses the new style in this iteration.

Set the configured detail start row to 10 and increase the visible grid from 112 to 115 rows. This preserves its 106 rows of detail capacity after the nine fixed rows at the top. The hidden Calc:Balances grid and calculation formulas retain their current layout. Advance the workbook definition revision and update the current Balances report description in `docs/reporting-tabs.md` as part of implementation.

The proposed changes use the existing bootstrap lifecycle to initialize Settings and the newly created report. The underlying Accounts, Balance History and Transactions data stays in the owner's spreadsheet and continues to be read through the existing logical column mappings. The new presentation and application name require no additional permissions or external services.

## Logo integration

Use [the supplied small logo](../../assets/images/common-cents-logo-small.png), a 64 × 64 pixel PNG with transparency and a white and green intertwined mark. The file is 5,115 bytes. Preserve its square aspect ratio and transparency so the banner background shows through the image.

Bundle the PNG bytes with the Apps Script build. A small build step can read the source file in Node.js and emit its base64 representation in a generated Apps Script server JavaScript file, alongside the generated workbook definition. At report creation, use Apps Script's `Utilities.base64Decode` and `Utilities.newBlob` to create an image blob from those bytes with MIME type `image/png`. Insert it using `Sheet.insertImage(blob, 9, 1, 72, 9)`, then set its width and height to 48 pixels and its alternative text to `Common Cents logo`. The returned `OverGridImage` supports these dimensions and pixel offsets, and Google's documented 2 MB blob limit comfortably accommodates the asset. [Apps Script Utilities](https://developers.google.com/apps-script/reference/utilities/utilities) · [Sheet.insertImage](https://developers.google.com/apps-script/reference/spreadsheet/sheet) · [OverGridImage](https://developers.google.com/apps-script/reference/spreadsheet/over-grid-image)

This uses locally bundled image bytes and the existing spreadsheet permissions. The logo sits at the banner's right end, separated from the left-aligned text, while retaining the report's current column widths. There is no need to host the asset at a public URL or access Drive. The logo is inserted when the new report is created through its normal initialization path.

The green part of the logo is close in shade to the proposed green title banner. Retain the supplied artwork for initial visual review, and check that both parts of the mark are visible. The owner can reassess the banner color if the green part blends into it.

## Decisions for human review

- Review the proposed hierarchy, color choices and title sizing in the layout. The exact shades, sizes and spacings are suggested starting points for visual iteration.
- Confirm the proposed `Application Name` setting and uppercase brand presentation. Whether clearing the name should intentionally hide the brand has not been specified.
- Decide after inspecting the first result whether to adopt the mockup's dark canvas behind the panels and between groups. The recommended initial presentation keeps the current blank areas and banding treatment.
- Review the supplied logo at the proposed 48 × 48 pixel size, its placement at the far right of the banner and its separation from both text lines. Confirm that the logo has sufficient contrast against the title banner, in particular that the green part of the mark is visible.

The choice to try this styling on Balances before extending it to other tabs is an established requirement. The proposed implementation choices require human approval before implementation begins.

## Validation considerations

- Follow the test-first convention for TypeScript changes. Exercise the report installer with the proposed layout, checking the moved labels, formulas, panel anchors, presentation effects, conditional formatting rules, border applications and retained column alignment. Test shared presentation code that consumes any newly introduced style properties through its effects. Run the full test suite after implementation.
- Verify that workbook definition assembly passes the configured application name into the Settings seed, and that clean initialization populates the editable `Application Name` Value. In Sheets, change that Value and check that the brand line updates while the report title and calculated amounts remain correct.
- Verify that the Apps Script build includes the supplied PNG bytes and that the report installer embeds the image at the specified anchor, pixel offsets and size. Check the image retains its transparency, is vertically centered with the intended right inset within the title banner, and does not overlap either normally left-aligned text line.
- Inspect the Balances report with representative Assets and Liabilities accounts, at least two account groups, different current and projected balances including fractional dollar amounts, and an aged balance. Confirm all visible amounts display in whole dollars without changing calculated values, the Net Worth amounts use 14-point bold type, the application name is bold, and the thick gold bottom borders are clearly visible. Check that the title, Net Worth bar, class summaries, group heading contrast, existing banding and column alignments match the design.
- Check an empty panel and changes to account grouping. Confirm each group heading keeps its new style as it moves and that the existing subtotal and Net Worth calculations continue to produce the corresponding results.
