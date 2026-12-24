# Reporting tabs

This document describes the reporting-tab architecture currently used by Common Cents. **Balances** is the first report built with it.

## Tables, reports, and calculation sheets

Common Cents distinguishes three spreadsheet roles:

- A **table** stores editable or application-maintained rows. Its definition lists columns, headers, ownership, and formatting. Bootstrap uses those columns to create the header row and publish logical column mappings in **Tab Layout**.
- A **report** presents values calculated from source tables. Its JSON definition describes its ordered physical columns and static presentation as well as its internal sheets. Reports do not publish their columns to Tab Layout.
- An **internal sheet** supports a report's calculations. Bootstrap creates it as a dependency of the report and hides it. Internal sheets are not tables and do not get **Tab Layout** mappings.

The split keeps the report's presentation and calculations separate from the source tables. It also avoids adding a second copy of **Tab Layout** to each report.

## Calculation sheet rule

Calculation sheets aggregate source tables into results at the level the report needs, such as one row per account or per account and month. Read source rows through logical column references, and size helper grids according to those reporting keys. Do not copy source records into a staging grid just to aggregate them later. Growth in transaction or balance history must not expand a helper when the report only needs account-level totals. If a report explicitly displays individual records, a calculation may produce one derived row per displayed record, limited to the fields the report needs.

## Where report definitions live

Table definitions live in `src/apps-script/server/config/tabs/`. Report definitions live in `src/apps-script/server/config/reports/`, one JSON file per report. For example, `balances-definition.json` declares the **Balances** report and its **Calc:Balances** internal sheet, with the ID `calc-balances`.

`src/apps-script/server/config/workbook-definition.json` is the manifest. It lists report definition IDs in `reportDefinitions` and gives the visible report its position in `tabOrder`. The build script validates the manifest and definitions, then assembles them into the workbook definition embedded in Apps Script. The workbook schema defines reports separately from tables.

Report JSON contains static column layout and presentation: headings, widths, formats, alignments, frozen rows and columns, gridline visibility, banding, row heights, and explicit range styles. It does not contain formulas, validations, merged-cell behavior, or a formula language. Those remain in the report's Apps Script bootstrap code.

## How bootstrap creates a report

`runSpreadsheetBootstrap_` performs workbook setup in stages. It prepares the table sheets first, then creates report sheets and their internal sheets. It installs the ordinary workbook formulas, invokes report-specific setup, applies presentation and tab order, hides hidden sheets, and records the setup revision and sheet IDs.

`ensureTab_` and `ensureReportSheets_` use the shared initial sheet provisioning helper to find or create a sheet, assign its tab color, size a newly created grid, and record it in the bootstrap plan. Tables are created first. Their column headings are written before Tab Layout mappings are generated. Reports and internal sheets use their configured physical column count and do not create mappings in **Tab Layout**; created internal sheets are hidden.

When bootstrap state is empty, setup looks for each configured sheet by its configured name before inserting it. For a sheet it finds, setup records the sheet reference and leaves its grid, contents, and visibility alone. It creates and configures only missing sheets. This allows the owner to clear bootstrap state, remove selected report sheets, and initialize again without trying to duplicate or alter the other managed tabs. A report's formulas and presentation are installed when its visible sheet is created.

Report-specific setup is kept in its own bootstrap function. Shared presentation code applies configured headings and static presentation to newly created report sheets. Installers retain formulas, controls, validations, merges, conditional formatting, and charts. The grouped Balances formulas produce both group subtotal rows and account rows.

## Balances as the example

The visible **Balances** sheet starts with a two-row title banner. Its first row shows the editable application name from **Settings** beside the embedded logo; the second row shows **Account Balances**. The application name's initial value comes from `applicationName` in the workbook manifest. A lighter green Net Worth bar occupies rows 4 and 5, with centered Current and Projected labels above their values. Rows 7 and 8 show the Assets and Liabilities panels in columns A:D and F:I, leaving E as the center gap. Account groups begin at row 10. Each group heading uses a light teal background with dark text and includes its subtotal; account rows stay together, with a spacer after each group. The title and class panels have gold bottom borders. The visible sheet keeps the configured account banding colors, workbook font and color scheme, hides gridlines, and has no frozen rows or columns beyond the report layout.

The hidden **Calc:Balances** sheet contains two calculation areas:

| Range | Purpose                                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| A:G   | One row per shown account with balance history: account identity, class, group, last balance date, current balance, and projected balance |
| I:J   | Aggregated flagged transaction totals, one row per account with a qualifying transaction                                                  |

The calculation formulas use `COLUMN_REF` to read logical columns from **Accounts**, **Balance History**, and **Transactions**. This lets them follow the existing **Tab Layout** mappings when source columns move. The `BALANCE_ADJUSTMENTS` custom function receives the mapped transaction Account ID, Source, Amount, and Metadata columns plus the mapped account Account ID, Source, and Visibility columns. It scans the transaction inputs once and returns only per-account totals for shown Plaid accounts with qualifying flagged Manual transactions. It does not write transaction-level rows to the calculation sheet, so transaction history growth does not expand the report or calculation grid. Report formulas use the fixed helper ranges to calculate class totals and display rows by group.

The helper retains the actual balance-history date. The visible report turns it into a relative age: **today**, **1 day ago**, or **N days ago**. This keeps the source date available for calculations and inspection while making the report easier to scan.

The Apps Script function `BALANCE_ADJUSTMENTS` is callable from a Sheets formula. It parses transaction metadata and totals amounts whose top-level `flaggedForMatching` property is the boolean `true`. It receives the source ranges as formula inputs, reads only those supplied values, and makes no spreadsheet service or external calls. The direct source-range arguments let Sheets track its inputs; recalculation through mapped `COLUMN_REF` formulas still needs confirmation in the deployed workbook.

## Transaction Tracker presentation

The **Transaction Tracker** uses the implemented Balances banner and report styles, with the application name and title on the left and the Common Cents logo on the right. The banner, criteria, summary, and result table fill columns A:I without a frame or padding. The criteria occupy rows 4–7, followed by the help line, summary, and result table. The nine-column result formula starts at A13.

The visible criteria moved to the new layout while the hidden **Calc:Transaction Tracker** keeps its existing structure. Its helper formulas still calculate criteria state, effective dates, and the account ID from the selected account. The shared `reportDateBoundaryFormulas_` function now accepts the visible Time range cell separately from the helper state and Today cells, so each report can pass its own criteria location without changing date-range semantics.

## Balance History Tracker presentation

The **Balance History Tracker** follows the implemented Balances presentation. Its application name and report title appear in a two-row green banner, with the bundled Common Cents logo on the right and a gold bottom border. The six existing report columns remain in A:F. Criteria occupy rows 4–7, followed by the status message, effective date range and count, Average Balance, and the results table. The result formula begins at A13, and the criteria and headings stay frozen while scrolling.

The visible criteria move down while the hidden **Calc:Balance History Tracker** keeps its existing structure. The installer sizes the result grid for at least 5,000 observations or the allocated Balance History rows, whichever is larger. The helper still calculates criteria state, selected dates and account ID. Its date boundary formulas use the visible Time range cell at B4 and custom date cells at D4 and F4. Filtering, frequency grouping, historical account identity, result ordering, count and average remain unchanged.

## Adding another report

Follow the existing split between workbook configuration and report behavior:

1. Add `src/apps-script/server/config/reports/<id>-definition.json` with the report ID, visible name, ordered columns, static presentation, and internal sheet dependencies. Declare each internal sheet's physical columns and static presentation there too.
2. Add the ID to `reportDefinitions` in the workbook manifest and place it once in `tabOrder`.
3. Add a feature-specific bootstrap function for formulas, controls, merges, conditional formatting, charts, and any calculation logic. Register that function in `SpreadsheetBootstrapEngine.ts`.
4. If a Sheets formula needs Apps Script logic, put that callable runtime function in a separate server TypeScript file. Keep formula construction and sheet installation in the report bootstrap file.
5. Give calculation sheets IDs and names that identify their report: `calc-<report>` and `Calc:<Report>`; if a report needs multiple helpers, add a short purpose after the colon, such as `Calc:<Report>:<purpose>`. They are declared as internal sheets, hidden, and omitted from **Tab Layout**.
6. Add colocated tests for report formula construction and bootstrap behavior. Run `npm test` after implementation changes.

There is no generic report-layout engine. Each report owns its specific formulas and behavior while sharing initial sheet provisioning, heading writing, static presentation, logical source-column lookup, and other existing utilities where they fit.

## Updating an installed report

The current Balances installer writes its report layout and formulas only when the visible report sheet is newly created. A deployment or workbook revision change does not by itself rewrite the formulas in an existing Balances sheet. There is no automatic report refresh path today. To update an existing report, apply the changed formulas or layout directly; adding automatic updates would require explicitly implementing that behavior. Do not assume that rerunning initialization refreshes an existing report.
