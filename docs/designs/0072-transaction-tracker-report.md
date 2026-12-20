# Transaction Tracker report

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#72 — Create the Transaction Tracker report](https://github.com/sferguson12/common-cents/issues/72), part of the [Transaction Tracker epic #71](https://github.com/sferguson12/common-cents/issues/71).

## Overview

The owner opens **Transaction Tracker**, selects a time range and a date sort order, and sees the matching transactions in a table below the criteria. Changing the criteria or editing the source data updates the report through Google Sheets formulas. Initially the report shows a prompt to choose criteria. Choosing **All dates** explicitly displays the entire transaction ledger.

The proposed architecture keeps the controls and result list on this visible tab. A small hidden sheet, **Calc:Transaction Tracker**, calculates derived criteria such as the effective start and end dates. The report reads the source columns through **Tab Layout**, combines the active criteria to decide which transaction rows match, looks up category information for those rows, and sorts the result. Later stories can add criteria to the same calculation and use the hidden sheet for derived choice lists. Transaction data stays in the source tables and the final result list.

This story establishes the reporting tab, its nine result columns, time range selection and date sorting. The remaining criteria in the epic are assigned to these later stories.

| Issue                                                                                                 | Criteria or capability                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [#73 — Category and financial account filters](https://github.com/sferguson12/common-cents/issues/73) | Category Group, Category, Institution (all linked institutions), Account (all accounts, including hidden accounts, with unambiguous account selection) |
| [#74 — Description, notes, and amount filters](https://github.com/sferguson12/common-cents/issues/74) | Description and Note string matching, Has Note, Amount >=, Amount <=                                                                                   |
| [#75 — Tag options and filtering](https://github.com/sferguson12/common-cents/issues/75)              | Tag, using a reusable list derived from comma-delimited transaction tags                                                                               |

## Requirements and existing conventions

- Include matching records from the full Transactions ledger, regardless of transaction source, account visibility or category visibility. The report includes both sides of recorded transfers and transactions without categories or notes.
- Show Date, Description, Group (the category's group), Category, Institution, Account, Amount, Tags and Note in that order.
- Provide all nine date range choices from the issue, including custom dates and all dates, with consistent boundaries. Support ascending and descending date order.
- Prefer a select-criteria prompt and no result table when all criteria are blank. The issue allows an initially unfiltered report if avoiding it is substantially more complex or slower. The proposed formula can gate the results on the selector, so the preferred behavior is practical.
- Follow the existing [reporting-tab architecture](../reporting-tabs.md). A report displays calculated data from the workbook. **Tab Layout** maps logical fields to their source sheet and column, and the existing `COLUMN_REF` named function lets Sheets formulas find the mapped ranges. The report has a fixed presentation layout and uses source-table mappings for the data it reads. [Tab Layout design](0005-tab-layout-tab.md)

The owner has selected live native Sheets formulas as the report's calculation approach for now. The proposed division of calculations between the report and its hidden support sheet, and the remaining report behavior, require approval.

## Report layout and interaction

Use one visible tab named **Transaction Tracker** with logical report ID `transaction-tracker`. Place **Transaction Tracker** immediately after **Transactions**, so the report sits beside the ledger it uses.

| Range | Content                                                                        |
| ----- | ------------------------------------------------------------------------------ |
| A1:I1 | Report title                                                                   |
| A2:B2 | Time range label and single-select dropdown, initially blank                   |
| C2:D2 | From label and custom start date, initially blank                              |
| E2:F2 | To label and custom end date, initially blank                                  |
| G2:H2 | Date order label and dropdown with `Newest first` (default) and `Oldest first` |
| A3:I3 | Brief help explaining custom dates, All dates and result grid expansion        |
| A4:I4 | The nine result headers                                                        |
| A5:I  | The formula's results or a clear message in place of the results               |

Freeze rows 1–4. Use the workbook's report tab color, font, headers and date and dollar formats. Dates remain native spreadsheet dates, and Amount remains a signed numeric value with two displayed decimal places. Size Description and Note columns for readable text, and use the widths of the corresponding Transactions columns as starting points for the other result fields. Visually distinguish criteria cells from calculated results. Use ordinary Sheets entry cells and data validation to provide the dropdowns and require dates in the custom date cells. [Google Sheets dropdowns](https://support.google.com/docs/answer/186103) · [Apps Script validation builder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

| Criteria state                                                               | Report behavior                                                                                                      |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Time range blank                                                             | Show `Select criteria to see transactions.` Changing date order alone leaves this prompt visible.                    |
| A preset or All dates selected                                               | Display the matching rows. Any previous custom dates are ignored, and can be retained when switching back to Custom. |
| Custom selected, either date missing                                         | Show `Enter both custom dates.`                                                                                      |
| Custom selected, start after end                                             | Show `From must be on or before To.`                                                                                 |
| Valid criteria with no matching rows, including an empty Transactions ledger | Show `No matching transactions.`                                                                                     |
| Valid criteria with matching rows                                            | Display one result row for each matching transaction, in the selected date order.                                    |

Only the custom range uses the From and To inputs. Both boundaries are required, both are inclusive, and an equal From and To date is a valid one-day search. Clearing Time range restores the prompt. A cleared Date order reverts to newest first.

The later filter stories can extend the criteria area and the same result calculation. When other criteria become available, blank Time range means unrestricted dates if another criterion is active. All dates remains an explicit request for unrestricted dates, including when it is the only selected criterion. The future criteria combine with each other and with any chosen dates. A selected Custom range with incomplete or reversed boundaries still requires correction. The current story implements only date criteria and order.

## Date boundaries

Compare against `Transactions.Date`, the calendar date of the financial event. Use the workbook's time zone and native calendar dates. Calendar quarters are January–March, April–June, July–September and October–December. Relative ranges recalculate from the current date when Sheets recalculates `TODAY()`, under the workbook's existing calculation settings. [Sheets TODAY](https://support.google.com/docs/answer/3092984) · [Spreadsheet time zone and calculation settings](https://support.google.com/docs/answer/58515)

The table defines the proposed inclusive start and end dates. The example assumes today is August 15, 2026.

| Time range     | Start                                                                              | End                      | Example                     |
| -------------- | ---------------------------------------------------------------------------------- | ------------------------ | --------------------------- |
| Last 12 months | The day after the date 12 calendar months before today, using `EDATE(today,-12)+1` | Today                    | Aug 16, 2025 – Aug 15, 2026 |
| Last month     | First day of the preceding calendar month                                          | Last day of that month   | Jul 1–31, 2026              |
| Last quarter   | First day of the preceding calendar quarter                                        | Last day of that quarter | Apr 1–Jun 30, 2026          |
| Last year      | January 1 of the preceding calendar year                                           | December 31 of that year | Jan 1–Dec 31, 2025          |
| This month     | First day of the current calendar month                                            | Last day of that month   | Aug 1–31, 2026              |
| This quarter   | First day of the current calendar quarter                                          | Last day of that quarter | Jul 1–Sep 30, 2026          |
| This year      | January 1 of the current calendar year                                             | December 31 of that year | Jan 1–Dec 31, 2026          |
| Custom         | From                                                                               | To                       | Owner's chosen dates        |
| All dates      | Unbounded                                                                          | Unbounded                | All ledger dates            |

Last 12 months is a rolling period through today, where the corresponding date 12 months earlier is limited to the last valid day of its month. For example, on February 29, 2028, the range starts March 1, 2027. Last month, quarter and year select completed calendar periods. This month, quarter and year select the whole current calendar period, including any future dated manual transactions already recorded within it. That preserves access to planned transactions supported by the [Transactions design](0001-transactions-tab.md). All dates and Custom can also include future dated records. Sheets provides `EDATE` and `EOMONTH` for calendar month arithmetic. [EDATE](https://support.google.com/docs/answer/3092974) · [EOMONTH](https://support.google.com/docs/answer/3093044)

## Data sources and result fields

Use `COLUMN_REF` for all source ranges. The report reads these logical fields from the current Transactions and Categories definitions. Source column positions can therefore change through the existing Tab Layout contract.

| Result column   | Logical source                                                  | Meaning                                                                                   |
| --------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A — Date        | `transactions.date`                                             | Financial event date, as stored                                                           |
| B — Description | `transactions.description`                                      | Concise description                                                                       |
| C — Group       | `categories.group` matched by category name                     | Current category group, blank when no category or group is defined                        |
| D — Category    | `transactions.category`, resolved against `categories.category` | Category's current display spelling if it resolves, otherwise the stored transaction text |
| E — Institution | `transactions.institution`                                      | Institution name stored with the transaction                                              |
| F — Account     | `transactions.account`                                          | Account name stored with the transaction                                                  |
| G — Amount      | `transactions.amount`                                           | Signed amount in dollars                                                                  |
| H — Tags        | `transactions.tags`                                             | The stored comma-delimited text                                                           |
| I — Note        | `transactions.note`                                             | The stored note                                                                           |

Categories use names as case-insensitive keys. Find the current category by a literal, case-insensitive name match, including when names contain wildcard characters. Use its Group and display spelling. If the transaction has an empty category, or its category has been deleted from Categories, preserve its Category text (including a blank) and leave Group blank. A category group change immediately changes its report rows. Category Visibility has no effect here. [Categories design](0003-categories-tab.md)

Institution and Account are the display snapshots retained on the transaction. This report uses them directly, preserving historical context even when an account is renamed. The Accounts registry supplies stable Account IDs when the account filter is implemented in #73. Duplicate account display names do not combine transactions or remove rows in this story. [Accounts design](0002-accounts-tab.md#account-identity-and-transaction-relationship)

A nonblank Date identifies a populated ledger row for the report. Ignore unused spreadsheet rows, preserve blank text fields as blanks and retain numeric zero amounts. Keep each matching source row separate, including multiple transactions with identical display fields. A date sort determines only report order. Use the original ledger order as a secondary sort key for equal dates, so rows on the same day retain their relative order in either direction.

## Calculation architecture

Assemble the needed source fields, contribute an independent condition for each selected control, and produce one filtered and sorted result. Resolve the source columns using the shared logical references provided by Tab Layout and `COLUMN_REF`. Use a native `FILTER` and `SORT` calculation with criterion conditions expressed as direct comparisons. This reuses the existing column mappings and avoids constructing a textual query. The `QUERY` function is an alternative, but its query language requires constructing and escaping literal criteria and treats minority data types in a mixed-type column as null. [Sheets FILTER](https://support.google.com/docs/answer/3093197) · [Sheets SORT](https://support.google.com/docs/answer/3093150) · [Sheets QUERY](https://support.google.com/docs/answer/3093343)

### Derived criteria on the hidden calculation sheet

Declare **Calc:Transaction Tracker** as the report's hidden internal sheet with ID `calc-transaction-tracker`. Initially allocate only five rows and two columns. It contains labeled, independently inspectable calculations whose inputs are the controls on the visible report.

| Range | Label               | Calculated value                                                    |
| ----- | ------------------- | ------------------------------------------------------------------- |
| A1:B1 | Calculation / Value | Headings                                                            |
| A2:B2 | Criteria state      | `none`, `missing-custom-dates`, `reversed-custom-dates`, or `ready` |
| A3:B3 | Today               | One native date from `TODAY()`                                      |
| A4:B4 | Effective From      | Inclusive native date for a valid bounded range, otherwise blank    |
| A5:B5 | Effective To        | Inclusive native date for a valid bounded range, otherwise blank    |

The criteria state distinguishes an explicit **All dates** selection (`ready`, with blank effective bounds) from a blank Time range (`none` in this story). It checks the custom date requirements independently of the Transactions ledger. The two effective date formulas use the date boundary table above and the shared Today value. When Custom is incomplete or reversed, the bounds are blank and the state conveys the reason. The report uses that state to choose a prompt or calculate results. The visible Date order cell needs no separate calculation.

These are derived values, so the helper can be inspected without reading a long result formula. Splitting the date and readiness calculations also creates a clear place to incorporate the later filters' readiness rules. Keep the report's raw criteria in its visible controls. The helper does not copy the source rows, build reference-address strings, or persist a separate list of calculated transactions or row-by-row flags. It follows the existing [calculation sheet rule](../reporting-tabs.md#calculation-sheet-rule), and its initial size is independent of ledger length.

### One result calculation on the visible report

Install one native Sheets array formula at A5. An array formula returns a grid of values from one formula, extending downward as more rows match and contracting when criteria narrow. Place all controls and permanent content above the outputs and leave the result area available for expansion. [Sheets array formulas](https://support.google.com/docs/answer/3093275)

Organize the result calculation into the following stages.

1. Read the helper's criteria state. For the three states other than `ready`, return the corresponding prompt in the Description column of a single otherwise blank result row. Keep the source-column evaluation, row selection and sort inside the ready branch.
2. Bind the mapped source columns using `LET`, which names intermediate expressions and evaluates each bound expression once, so the same source range can be referenced by several conditions. The row number associated with each Date is available as an internal sort key. All transaction ranges have matching row positions because they refer to columns of the same ledger.
3. Include only populated Date rows. Compose the date condition and each additional active criterion as a set of true/false decisions, one for each source row. A criterion that is unset contributes true for each row. For #72, the date condition is either unrestricted (both effective bounds blank) or includes dates between the effective bounds, inclusive. Combine the decisions using logical AND and apply the combined mask to the assembled source fields once with `FILTER`. Count matching rows using this same condition so a valid empty selection is distinct from a formula or source error.
4. Select the nine display fields and resolve Category and Group by matching the category name case-insensitively in the current Categories registry. For #72, perform those lookups only on the matching transactions. Use exact matches, blank values and missing-category behavior as described above. Account and Institution are read directly from the transaction's stored display context.
5. Sort the matched records with `SORT`, first by Date in the selected direction, then by the original source-row number in ascending order. Return the nine requested columns without the temporary row-number field. This preserves every matching transaction and the relative order of same-day records.

The transaction calculation is one filter, one projection of result fields and one sort. Keep it as a single array per report so the expensive source and matching work is shared across all result cells. Use report-specific, named TypeScript functions to construct the criteria expressions, source bindings, result projection and sorting formula. Each added filter contributes its own clearly defined condition inside that formula; the assembly combines them without needing nested variations for each combination of controls. The installer generates fixed formulas that reference the actual control cells. Their input values are compared as spreadsheet values. [LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197) · [SORT](https://support.google.com/docs/answer/3093150) · [XLOOKUP](https://support.google.com/docs/answer/12405947)

### Adding later criteria

The report keeps the same overall flow when the remaining stories add controls. Extend the helper's readiness calculation so any active criterion can make the report ready, except when a selected criterion requires correction. An explicitly chosen All dates remains active, while an unselected date range contributes no restriction. The sort direction is a result setting and has no effect on whether criteria are selected. Each criterion's condition combines with the existing conditions before sorting.

| Story | Possible use of hidden support                                                                                                                                                      | Row-selection behavior                                                                                                                                                                                                                                                                                                                     |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| #73   | Derive distinct group and institution choices as needed, and an Account choice-to-ID mapping where necessary. Reuse the mapped Categories and Accounts ranges for available values. | Add Category Group, Category, Institution and Account conditions. Use the stable Account ID for the account predicate. For a selected Category Group, resolve the current categories in that group from Categories and check membership of the stored transaction category without materializing an enriched copy of all transaction rows. |
| #74   | Read text, Has Note and numeric bounds directly from the controls. Derived readiness checks can share the existing criteria state.                                                  | Add independent Description, Has Note, Note, lower amount and upper amount conditions. Treat an entered zero amount as an active bound. The amount comparisons are inclusive.                                                                                                                                                              |
| #75   | Provide a reusable derived list of distinct tag options from the mapped Transactions Tags column. Size this area according to its actual number of options.                         | Add a condition for membership of the selected individual tag in the transaction's tags.                                                                                                                                                                                                                                                   |

These are extension points, with each later issue defining its own precise selection choices, identity rules, text and tag matching semantics, and any additional calculations. Reference columns needed only for a later criterion enter the result formula when that criterion is implemented. For example, #73 adds `transactions.accountId` for its account condition while the visible report still displays `transactions.account`. If a future criterion needs a derived lookup, compute it at the smallest useful level, such as one category per category registry entry or one choice per selectable account. Reuse the lookup for that condition. There is no reason to stage full transaction rows in advance of the filter.

### Recalculation and result capacity

The formula path recalculates when the source data or criteria change under the workbook's Sheets calculation settings. It requires no Apps Script report execution on each edit or external request. Read open-ended mapped ranges so new transactions can participate. Open-ended ranges also include unused allocated cells, so bind each range once, avoid row-by-row scans of the same sources and sort only the selected records. Limit output category lookups to matching rows. The helper shares one volatile Today value instead of calculating it in each condition. Confirm that the blank-criteria branch avoids producing or unnecessarily processing the full result and that active criteria recalculate acceptably with representative history sizes. [Sheets performance guidance](https://support.google.com/docs/answer/12159115)

Allocate an initial report grid of nine columns and 1,004 rows (four heading/control rows and space for 1,000 transactions, matching the initial Transactions data grid). If the source grid is already larger at setup, give the report enough result rows for the current Transactions allocation. The calculation applies no artificial row limit or pagination. The grid can grow independently of the source. If a future result exceeds the allocated rows, the Sheets expansion error surfaces and the owner can append rows using Sheets' existing Add more rows control. Include short guidance on the report to add rows at the bottom when prompted. The formula then has room to display the full result. This avoids reserving a large grid on every report or tying ledger imports to report-sheet changes. It accepts occasional manual grid expansion as a tradeoff for live formula results. The entire workbook remains subject to Google's spreadsheet size limits. [Adding rows in Sheets](https://support.google.com/docs/answer/54813) · [Spreadsheet size limits](https://support.google.com/drive/answer/37603)

The hidden date and readiness calculations do not increase in size as transaction or result rows grow. When later criteria require option lists, allocate space for those lists according to the number of distinct options. Expanding the visible results requires only additional rows on the visible tab.

### Tradeoffs

Keeping every calculation in one formula would avoid a second tab but make independently testing date boundaries and criteria readiness harder as controls grow. The small support sheet makes those values available for inspection and for the result formula to reuse. Creating a separate expanded transaction pipeline would make additional intermediate grids easier to inspect but occupy more cells and introduce additional recalculation dependencies. Keep row selection and projection together in one calculation. An Apps Script menu action could dynamically size and write the result grid, but would need to be rerun after changing criteria or data. The live formula architecture follows the existing reporting convention and keeps the view current.

## Bootstrap and ownership

Use the existing workbook report definition format to declare `transaction-tracker`, its visible name, report tab color, grid dimensions and the `calc-transaction-tracker` internal sheet with its five-row, two-column grid. Register the report in `reportDefinitions` and `tabOrder` in the workbook manifest and advance the workbook revision. Keep the report-specific layout, data validation, formula construction and presentation in a `TransactionTrackerReportBootstrap` server module, registered after ordinary source table and mapping formula installation in the bootstrap engine. Use the [reporting-tab setup pattern](../reporting-tabs.md#adding-another-report).

Install the report layout and formulas on creation and install the helper's labels and derived formulas on creation of that sheet. Bootstrap hides the helper under the current managed-sheet lifecycle, records both sheet IDs and the revision, and retains the existing initial placement rules. Fixed references connect the report's control cells and result formula to the helper's known layout. Neither sheet has Tab Layout mapping rows or table column schema hashes, because only the source tables define logical data fields. Existing workbook initialization behavior governs reuse of sheets by name and the completion record. Existing criteria and report edits survive subsequent unrelated initialization runs.

The report owns the calculated output area and the helper owns its derived calculation cells. Select criteria and view calculated values in the report. Edit transaction details in Transactions and category groups in Categories. A helper calculation error, unavailable named function, missing source mapping, or array expansion problem surfaces in the report as a Sheets error. Keep result errors visible so a failure is distinguishable from no matching transactions. In particular, use the count of selected rows to identify a valid empty result, and handle a category that has no matching registry name according to its documented missing-category behavior. Avoid a catch-all formula error handler that could obscure unrelated errors. The existing bootstrap failure reporting applies to unsuccessful service calls during layout installation.

The report and helper stay within the owner's spreadsheet and its existing sharing permissions. Hiding the calculation sheet is a presentation choice. It has no need for Plaid access, account numbers, secrets, network access, additional OAuth scopes or another durable ledger. Source descriptions, notes and tags remain spreadsheet values and are never interpreted as generated formulas or logged. Formula installation writes only the new report's and new helper's owned ranges. Recalculation reads Transactions and Categories and produces values in the report, preserving the source ledger and the owner's unrelated data.

## Decisions for review

The owner approved proceeding with live native Sheets formulas for now. Review the proposed division between the small support sheet for derived criteria and the single result calculation on the visible report. The proposed grid expansion behavior still assumes that occasional manual expansion is acceptable. The rolling Last 12 months definition, calendar period boundaries (especially including future dated transactions in current periods), Custom requiring both endpoints, default newest-first sorting and the use of historical account and institution display fields are also proposed choices. These choices need approval with the design.

The exact later filter behavior, selectable values and any additional calculations belong to issues #73–75. Verify the live formula performance in the owner's spreadsheet. This design requires no change to the related issue descriptions.

## Validation considerations

Implementation should include colocated Vitest specs for report bootstrap and formula construction according to the repository's test-first convention. Verify that bootstrap registers one visible report and its hidden five-by-two helper, installs their formulas, and preserves existing criteria and report content on unrelated revisions. Verify that source references use `COLUMN_REF`, the result formula consumes the helper's fixed readiness and date bounds, and the result conditions form a single row-selection mask. Verify that no transaction-sized staging array, additional source fields or Tab Layout mapping rows are introduced.

Confirm the actual formula in the owner's spreadsheet during the normal implementation validation workflow, because Vitest does not execute the Google Sheets formula engine. Use representative transactions and test the following behavior.

- Initial blank criteria, clearing criteria after a populated result, changing date order with no date selected, and an explicit All dates choice over an empty and a populated ledger.
- Inspect the helper readiness and date bounds for each date range. Verify results at the first and last day, immediately outside both boundaries, and across month, quarter, year and leap-year transitions. Check both custom date endpoints, a single day, missing inputs and reversed dates.
- Signed negative, positive and zero amounts, blank optional values, duplicate display fields, both sort orders including same-day ties, and future dated manual entries. Include hidden accounts and categories and transactions whose categories are missing or differ only in case from the category registry.
- Current group edits, new transactions, supported mapped source column moves and supported source renames. The formula must recalculate without rewriting the report or altering any source row.
- Results larger than the initial grid and expansion using the normal Sheets row control. Verify the error is visible if the array cannot expand, and after adding rows the complete result is displayed. Confirm acceptable recalculation for a representative long history and prompt behavior without selected criteria.
- Confirm errors in mapped source or calculation formulas remain visible instead of presenting a no-match message. Confirm changing the date range updates the result.

Run the repository's full test suite after implementation. The revised calculation architecture has not yet been implemented or verified in the live spreadsheet.
