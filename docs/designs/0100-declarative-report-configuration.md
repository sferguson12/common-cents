# Declarative report configuration and shared sheet provisioning

**Status** — Proposal requiring human review before implementation.

Related issue [#100 — Design declarative report configuration and shared sheet provisioning](https://github.com/sferguson12/common-cents/issues/100).

## Summary and requirements

The owner wants to manage report sheet layout and presentation in JSON, as with the ordinary tabular sheets, and reuse the bootstrap logic that creates and formats those sheets. Today the table definitions describe individual columns, while the report definitions contain total row and column counts. Each report installer separately writes its headings, sets column widths, and applies formatting.

Move static column and sheet presentation settings into the four report definitions, including their calculation sheets. Share the code that creates the initial grid, writes column headings and applies presentation. Keep report-specific calculations, filter controls, merged layouts and charts in their existing TypeScript installers. Preserve the current reports' contents, appearance, dimensions and financial behavior.

The established distinction between a source table and a report still matters. Source tables publish their columns to **Tab Layout**, which maps logical field IDs to actual spreadsheet columns. Reports and internal calculation sheets own their physical layouts and use `COLUMN_REF` to read mapped source fields. Sharing sheet provisioning does not require publishing report columns to Tab Layout. See [Reporting tabs](../reporting-tabs.md).

This proposal covers source definitions and clean initialization. The project prohibits incremental changes to owner spreadsheets.

## Proposed JSON model

Keep the existing workbook manifest, separate `config/tabs/` and `config/reports/` files, and report dependencies (`internalSheets`). Change each report and internal sheet's numeric `columns` property to an ordered array of column definitions. The array's length determines the initial grid width, including any spacer, chart and hidden calculation columns. `rows` remains the initial total row count. The source table JSON continues to use `initialDataRows` and its current column definitions.

### Column definitions

Extract the presentation fields common to the existing table column and the new report column into shared TypeScript and JSON Schema definitions. Use the same property names and meanings.

| Property              | Contract                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `id`                  | Required nonempty string, unique within the sheet. The array order determines the physical column index.                |
| `header`              | Literal nonempty heading string. Required on tables. Optional on reports, for columns without a static heading.         |
| `widthPixels`         | Positive integer. Required on tables. Optional on reports, where omission leaves the new sheet's default width.         |
| `horizontalAlignment` | `left`, `center` or `right`. Required on tables. Optional on reports, where omission leaves the default alignment.      |
| `numberFormat`        | Optional Google Sheets number format string, as used by the existing table definitions.                                 |
| `ownership`           | The existing required table field (`input`, `application` or `formula`). Report columns do not have an ownership field. |

On reports, `headerRow` is an optional positive integer giving the row in which to write each defined `header`. A sheet without literal column headings omits it. Every declared header requires this row. The shared heading writer writes only the declared literal headings. This matters for calculation sheets where some columns receive headings from a formula that also fills subsequent rows.

A report column's alignment and number format apply to the sheet's configured `dataRows` interval, an optional object with required positive integer `start` and optional positive integer `end` (inclusive). Omit `end` to cover the remaining allocated rows. Columns with alignment or number format require a `dataRows` interval. A source table's corresponding interval is implicitly row 2 through the end of its allocated grid, and its heading row is implicitly row 1. These boundaries are distinct from the frozen row count.

Support the existing `hiddenColumns` convention on reports and internal sheets, using an optional list of column IDs from that sheet. No ID is required in formulas unless the report installer needs to read that column's presentation setting. The local IDs let the JSON identify columns clearly and select columns to hide.

### Sheet presentation

Resolve base fonts and colors from the workbook's existing `presentation` configuration, allowing the same per-sheet overrides for the common font and color settings. Each report and internal sheet declares its own presentation because the workbook's default one frozen header row and table-wide banding are unsuitable for several reports.

| Report presentation property        | Contract                                                                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `frozenHeaderRows`, `frozenColumns` | Required nonnegative integers for the number of frozen rows and columns.                                                                                                                                                             |
| `hiddenGridlines`                   | Required boolean.                                                                                                                                                                                                                    |
| `banding`                           | Optional object with `range` (sheet-local A1 notation) and `header` (boolean controlling whether the first row has header styling). Omission means no banding. Set colors from the resolved workbook presentation and use no footer. |
| `rowHeights`                        | Optional array of entries with `rows` (nonempty array of positive row numbers) and `heightPixels` (positive integer).                                                                                                                |
| `rangeStyles`                       | Optional ordered array of entries with `ranges` (nonempty array of sheet-local A1 ranges) and the styling fields described below.                                                                                                    |

`rangeStyles` handles static formatting outside the column data interval and headers that have different styling, including summary bars, filter cells, and the internal sheets' disjoint header areas. The supported styling fields are `numberFormat`, `horizontalAlignment` (same types as column settings), `verticalAlignment` (`top`, `middle` or `bottom`), `fontSize` (positive number), `fontWeight` (`bold` or `normal`), `wrap` (boolean), `background` and `fontColor`. The color fields accept a hex RGB color or a reference to a color in the resolved workbook presentation: `headerBackground` or `accentBackground` for background and `headerTextColor` or `textColor` for font color. This uses the workbook palette without copying its hex values. An omitted field leaves that aspect of the underlying presentation intact.

Ranges use physical A1 coordinates within the declared sheet, such as `A9:F9`, `F8` or `C7:D`. The range-style list only applies static styling. It needs no formula language, sheet lookups, arbitrary Apps Script method names or expression evaluation. The existing Apps Script Sheet and Range APIs support the column, row, grid, range formatting and banding operations; Banding supports the workbook palette overrides. [Sheet reference](https://developers.google.com/apps-script/reference/spreadsheet/sheet) · [Range reference](https://developers.google.com/apps-script/reference/spreadsheet/range) · [Banding reference](https://developers.google.com/apps-script/reference/spreadsheet/banding)

### Example

This is an excerpt from the proposed Balance History Tracker definition, showing the complete column list and a few presentation entries. Full configuration also includes the other current range styles, row heights and helper sheet definition.

```json
{
  "id": "balance-history-tracker",
  "name": "Balance History Tracker",
  "tabColorGroup": "report",
  "rows": 5009,
  "headerRow": 9,
  "dataRows": { "start": 10 },
  "columns": [
    {
      "id": "date",
      "header": "Date",
      "widthPixels": 100,
      "horizontalAlignment": "left",
      "numberFormat": "m/d/yyyy"
    },
    { "id": "account", "header": "Account", "widthPixels": 200 },
    { "id": "institution", "header": "Institution", "widthPixels": 150 },
    { "id": "class", "header": "Class", "widthPixels": 100 },
    { "id": "type", "header": "Type", "widthPixels": 100 },
    {
      "id": "balance",
      "header": "Balance",
      "widthPixels": 160,
      "horizontalAlignment": "right",
      "numberFormat": "$#,##0.00;-$#,##0.00"
    }
  ],
  "presentation": {
    "frozenHeaderRows": 9,
    "frozenColumns": 0,
    "hiddenGridlines": false,
    "banding": { "range": "A9:F", "header": true },
    "rowHeights": [{ "rows": [1, 2, 3, 4, 5, 7, 8, 9], "heightPixels": 30 }],
    "rangeStyles": [
      {
        "ranges": ["A9:F9"],
        "background": "headerBackground",
        "fontColor": "headerTextColor",
        "fontSize": 11,
        "fontWeight": "bold",
        "verticalAlignment": "middle"
      },
      {
        "ranges": ["F8:F9"],
        "numberFormat": "$#,##0.00;-$#,##0.00",
        "horizontalAlignment": "right"
      }
    ]
  }
}
```

The Balance column's 160-pixel width is its final width in the current installer, so the JSON needs only that value. Body formats start at row 10. The Average Balance summary uses its own range style because it sits above the column data interval.

## Applying the model to the existing reports

| Sheet                       | Column heading and data interval                                    | Other configuration and behavior                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Balance History Tracker     | A:F, headings in row 9, data from row 10                            | Column widths, date and currency formats, summary and control presentation, banding and frozen rows. Retain filter controls, frequency logic, formulas, merged cells and automatic resizing of the status row in code.                                                                                                                                                                                                                     |
| Transaction Tracker         | A:I, headings in row 9, data from row 10                            | Column widths, date and amount formats, summary and control presentation, banding and frozen rows. Retain criteria and results formulas, validation, merges and signed amount conditional formatting in code.                                                                                                                                                                                                                              |
| Cash Flow Forecast          | A:F, headings in row 9, data rows 10–100                            | Columns G:N include the separator and chart space, O:P contain the hidden choice data. Preserve bounded banding of A10:F100 and zero activity formatting. Retain forecast and choice formulas, validations, merges, conditional formatting and chart construction in code.                                                                                                                                                                 |
| Balances                    | Nine physical columns, no fixed column heading row, data from row 7 | Two account panels separated by column E. Column presentation includes relative age and currency formats. Keep banding starting at row 8, net worth and class summary styles, and static range exceptions in JSON. Retain panel formulas, summary labels and rules for group headers and stale balances in code.                                                                                                                           |
| Internal calculation sheets | Row 1 for literal column headings, where present                    | Preserve each sheet's grid size and hidden status. Declare fixed headings such as the Balances helper's A:G and J:K headings; style disjoint header ranges without creating headings in their gaps. Move headings that are currently literal-only formulas in the Balance History Tracker helper to literal column headings. Retain headings produced together with a calculated option list, calculation-row labels and formulas in code. |

Retain the report controls' labels, initial values, their positions and validation rules with the code that installs those controls. This keeps a control's setup together. Similarly, the report title and section labels stay with their merged and calculated areas. Date format strings used inside generated `TEXT` formulas should read the corresponding Date column format from JSON so that the date summary follows the result's display format. Literal number formats for other ranges live in the relevant range styles. They can differ, for instance to hide zero activity but show a zero balance in Cash Flow Forecast. Use resolved presentation colors and fonts in the remaining report-specific conditional formatting and chart setup.

Report formulas depend on their defined output column order and layout coordinates. As part of this refactor, use configured row counts and column counts wherever bootstrap needs grid dimensions. Use the configured result heading/data positions wherever the installer already derives ranges or formula locations from a row constant. Changing the arrangement of a report's result columns or the location of its form and summary cells requires reviewing the corresponding formulas and layout code together with the JSON. This proposal makes presentation editable in configuration and does not introduce a formula generator for arbitrary rearrangements.

## Shared initialization flow

The current entry point is `runSpreadsheetBootstrap_`. It must continue to prepare tables before reports so the reports' source sheets are available. Consolidate the parts of `ensureTab_` and `ensureReportSheets_` that look up sheets, create the missing ones, assign tab colors, record their identities in the bootstrap plan, and prepare the initial grid. The common helper accepts the sheet identity, required row and column counts, and tab color group. Pass the table's `initialDataRows + 1` or the report's `rows`, and the length of the corresponding column array. It sizes the grid only when it creates the sheet. Preserve the established handling of a found sheet. Hide created internal calculation sheets during dependency creation, and retain the table visibility step after initial tab ordering.

Report-specific capacity calculations still belong in their installers. For example, the trackers need enough output rows to fit the source sheet's allocated data rows, and the Cash Flow Forecast's account choices need enough capacity for Accounts. Use the JSON dimensions as the minimum capacity and the existing source-dependent expansion rules for any additional rows. The Transaction Tracker helper's capacity continues to account for the Categories sheet. Final capacity must be established before applying styles that extend through the allocated grid. The base font applies to the full allocated grid, including any extra rows for Cash Flow Forecast’s hidden account choices. Its result number formats and banding retain their current bounded intervals.

Extract a shared literal heading writer from `Tabs.ts` and shared initial presentation logic from `Presentation.ts`. The heading writer accepts a sheet, ordered column definitions and heading row. The presentation function also receives the column data interval and resolved presentation settings. Normalize the table's existing definition to the equivalent parameters within its caller. A report or calculation sheet uses its own configuration. Apply presentation in this order:

1. Set the base font and color on the final allocated grid; set column widths and initial column visibility.
2. Apply frozen row and column counts and gridline visibility where configured.
3. Apply column formats and alignment to the selected data rows.
4. Apply configured banding and explicit range styles. A later range style overrides earlier settings on the same cells for the fields it specifies. Use the table's existing standard header styling and whole-table banding when normalizing a table definition.
5. Apply fixed row heights.

The table bootstrap calls the shared heading writer before generating Tab Layout mappings. Its initial presentation phase can continue to run at its current point in the engine. The report-specific installer calls the shared heading writer and presentation function after completing any required capacity expansion and merges. Keep literal heading values out of subsequent calculation or control writes, including in the tracker helpers where the current installer writes headings together with the calculation-row labels. It then installs formulas, controls and their validations, conditional formats, charts and content-dependent sizing. This ordering sets input number formats before assigning literal input values and sets table presentation before inserting a chart. If a report's content affects sizing, apply its sizing after the content is installed.

For every created report or calculation sheet, apply the corresponding configuration once and install that sheet's report-specific contents. The bootstrap plan's `createdTabs` list identifies which sheets the operation created. In particular, gate the Balances helper's own setup by its own creation status, as the two tracker installers do, so its static headings and formulas are installed together. Source tables continue to use the existing table-only mapping, seeding, validation, warning protection and schema hash routines. Their column visibility for newly created sheets is part of shared initial presentation, while unrelated table-specific behavior is outside this refactor. Reports and internal sheets bypass these table-only operations.

The shared functions perform the same Apps Script sheet operations already used by the installers. Service errors continue through the bootstrap engine's existing failure reporting, including the affected sheet and operation. A successful run records setup completion through the established mechanism. The change requires no new spreadsheet permissions, external service, data copying or additional application state.

## Validation and implementation boundaries

Update the workbook JSON Schema and corresponding TypeScript contracts together. Reuse schema definitions for the common column presentation fields, preserve the table schema requirements, and make the new ordered report column array the sole representation of report width. Validate both report source files and the assembled definition through the established configuration tools. Require valid lengths, positive numeric dimensions, supported values and the structural relationships described above. Check references to column IDs and row intervals against the source definitions at build time. These are developer configuration checks and need no inspection of the owner's workbook.

Implementation should remove superseded report header arrays and static presentation calls. Update `docs/reporting-tabs.md` to describe the resulting initialization process. Test behavior using the existing Vitest sheet mocks and the project's test-first sequence. In particular:

- A newly created table and report use the shared grid, heading and presentation logic, with the report's heading and data interval offset from row 1.
- Report column count, widths, formats, alignment, visibility, freezing, bands, range styling and row heights produce the expected sheet effects. An omitted heading leaves its cell available for a formula.
- Expanded tracker and helper grids receive the intended formatting, while Cash Flow Forecast's table formatting remains bounded to rows 10–100.
- Balances retains its two-panel layout and relative age/currency formatting. Helpers receive their own headings, styling and hidden status.
- Source table mapping and report calculation behavior continue to pass existing tests. Reports and calculation sheets do not produce mapping rows.
- Initialization applies the new configuration only to created sheets and propagates ordinary spreadsheet service failures through the existing bootstrap status.

Run the existing configuration validation, Apps Script type check, lint and complete test suite after implementation. Review the resulting layouts on a clean initialized test spreadsheet when exercising the reports in Sheets.

## Decisions requiring approval

The proposal assumes all four visible reports and their declared internal calculation sheets are in scope so that basic provisioning has a single implementation. It preserves their current presentation and calculations rather than adding new report features.

The main design choice is the extent of the declarative model. Restricting JSON to column widths and result formats would leave substantial duplicated sheet presentation code. Describing every sheet action in JSON would create a second implementation language for report behavior. The proposed middle ground is a shared column and basic sheet definition, plus a deliberately small static range-style representation for the reports' existing layout variations.

Approve the column configuration model, the limited range-style fields, the inclusion of internal calculation sheets, and the division between common provisioning and report-specific behavior before implementation. No other unresolved functional requirements were identified.
