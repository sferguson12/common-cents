# Reporting tabs

This document describes the reporting-tab architecture currently used by Common Cents. **Balances** is the first report built with it.

## Tables, reports, and calculation sheets

Common Cents distinguishes three spreadsheet roles:

- A **table** stores editable or application-maintained rows. Its definition lists columns, headers, ownership, and formatting. Bootstrap uses those columns to create the header row and publish logical column mappings in **Tab Layout**.
- A **report** presents values calculated from source tables. Its workbook definition describes the report's identity, visible grid size, and any internal sheets. It does not define report columns or a table header row.
- An **internal sheet** supports a report's calculations. Bootstrap creates it as a dependency of the report and hides it. Internal sheets are not tables and do not get **Tab Layout** mappings.

The split keeps the report's presentation and calculations separate from the source tables. It also avoids adding a second copy of **Tab Layout** to each report.

## Where report definitions live

Table definitions live in `src/apps-script/server/config/tabs/`. Report definitions live in `src/apps-script/server/config/reports/`, one JSON file per report. For example, `balances-definition.json` declares the **Balances** report and its **Calc:Balances** internal sheet, with the ID `calc-balances`.

`src/apps-script/server/config/workbook-definition.json` is the manifest. It lists report definition IDs in `reportDefinitions` and gives the visible report its position in `tabOrder`. The build script validates the manifest and definitions, then assembles them into the workbook definition embedded in Apps Script. The workbook schema defines reports separately from tables.

The report JSON is intentionally small. It does not contain formulas, cell styling, or a formula language. Those are report-specific behavior and are written by the report's Apps Script bootstrap code.

## How bootstrap creates a report

`runSpreadsheetBootstrap_` performs workbook setup in stages. It prepares the table sheets first, then creates report sheets and their internal sheets. It installs the ordinary workbook formulas, invokes report-specific setup, applies presentation and tab order, hides hidden sheets, and records the setup revision and sheet IDs.

`ensureReportSheets_` creates the visible report and its declared internal sheets. It gives the internal sheets their configured grid size and hides them. Unlike table setup, this step does not create headers or column mappings in **Tab Layout**.

When bootstrap state is empty, setup looks for each configured sheet by its configured name before inserting it. For a sheet it finds, setup records the sheet reference and leaves its grid, contents, and visibility alone. It creates and configures only missing sheets. This allows the owner to clear bootstrap state, remove selected report sheets, and initialize again without trying to duplicate or alter the other managed tabs. A report's formulas and presentation are installed when its visible sheet is created.

Report-specific setup is kept in its own bootstrap function. For Balances, `installBalancesReport_` writes the helper headings and formulas, the report's headings and formulas, number formats, conditional formatting, and column widths. The grouped panel formulas produce both group subtotal rows and account rows.

## Balances as the example

The visible **Balances** sheet contains the Net Worth row and separate Assets and Liabilities panels. Its report formulas read the calculation sheet through ordinary references because those helper ranges have a fixed layout. The Net Worth values sit at the far right of the green bar. The panels use columns A:D and F:I, leaving E as the center gap. Each group heading includes its subtotal; account rows stay together, with a spacer after each group. The visible sheet uses the workbook font and color scheme, hides gridlines, leaves blank rows between major headings and group sections, and has no frozen rows or columns beyond the report layout.

The hidden **Calc:Balances** sheet currently contains three calculation areas:

| Range | Purpose                                                                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| A:G   | One row per shown account with balance history: account identity, class, group, last balance date, current balance, and projected balance |
| J:L   | Transaction rows used to calculate flagged amounts                                                                                        |
| M:N   | Flagged transaction totals by account ID                                                                                                  |

The calculation formulas use `COLUMN_REF` to read logical columns from **Accounts**, **Balance History**, and **Transactions**. This lets them follow the existing **Tab Layout** mappings when source columns move. Report formulas then use the fixed helper ranges to calculate class totals and display rows by group.

The helper retains the actual balance-history date. The visible report turns it into a relative age: **today**, **1 day ago**, or **N days ago**. This keeps the source date available for calculations and inspection while making the report easier to scan.

The Apps Script function `BALANCE_ADJUSTMENTS` is callable from a Sheets formula. It receives the helper's Account ID, Amount, and Metadata cells, parses transaction metadata, and totals amounts whose `flaggedForMatching` property is the boolean `true`. Passing the cells as formula inputs lets Sheets recalculate the result when those inputs change. The function itself does not read the spreadsheet or call external services.

## Adding another report

Follow the existing split between workbook configuration and report behavior:

1. Add `src/apps-script/server/config/reports/<id>-definition.json` with the report ID, visible name, grid dimensions, and internal sheet dependencies.
2. Add the ID to `reportDefinitions` in the workbook manifest and place it once in `tabOrder`.
3. Add a feature-specific bootstrap function that writes the report layout, formulas, formats, and any helper-sheet formulas. Register that function in `SpreadsheetBootstrapEngine.ts`.
4. If a Sheets formula needs Apps Script logic, put that callable runtime function in a separate server TypeScript file. Keep formula construction and sheet installation in the report bootstrap file.
5. Give calculation sheets IDs and names that identify their report: `calc-<report>` and `Calc:<Report>`; if a report needs multiple helpers, add a short purpose after the colon, such as `Calc:<Report>:<purpose>`. They are declared as internal sheets, hidden, and omitted from **Tab Layout**.
6. Add colocated tests for report formula construction and bootstrap behavior. Run `npm test` after implementation changes.

There is no generic report-layout engine. Each report owns its specific formulas and presentation while sharing workbook setup, sheet creation, logical source-column lookup, and other existing utilities where they fit.

## Updating an installed report

The current Balances installer writes its report layout and formulas only when the visible report sheet is newly created. A deployment or workbook revision change does not by itself rewrite the formulas in an existing Balances sheet. There is no automatic report refresh path today. To update an existing report, apply the changed formulas or layout directly; adding automatic updates would require explicitly implementing that behavior. Do not assume that rerunning initialization refreshes an existing report.
