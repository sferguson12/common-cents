# Transaction Tracker report

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#72 — Create the Transaction Tracker report](https://github.com/sferguson12/common-cents/issues/72), part of the [Transaction Tracker epic #71](https://github.com/sferguson12/common-cents/issues/71).

## Overview

The owner opens **Transaction Tracker**, selects a time range and a date sort order, and sees the matching transactions in a table below the criteria. Changing the criteria or editing the source data updates the report through Google Sheets formulas. Initially the report shows a prompt to choose criteria. Choosing **All dates** explicitly displays the entire transaction ledger.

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

The owner has selected live native Sheets formulas as the report's calculation approach for now. The remaining sections propose the detailed report behavior for approval.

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

## Formula design and result capacity

Install a native Sheets array formula at A5. An array formula produces multiple cells from one formula. The result grows downward as rows match and contracts when criteria narrow. Place all report inputs and permanent content above the result range and leave the result area available for formula expansion. [Sheets array formulas](https://support.google.com/docs/answer/3093275)

Organize the formula as follows.

1. Evaluate the criteria cells first. Return the appropriate prompt in the Description column of a single otherwise blank result row when no criteria are selected or Custom dates are incomplete or reversed. Keep the source-range and sorting calculations within the valid-criteria branch.
2. Compute the effective date range using one reference to today's date. Use `LET` to name shared expressions and reuse their values in the calculation.
3. Obtain the mapped Date column and form a row-selection condition for populated dates and the selected range. Use native `FILTER` to retain only matching rows. If there are zero matches, return the no-match message. Distinguish an empty selection from errors in the source ranges or formulas so the latter remain visible.
4. Project the matched rows into the nine requested fields and resolve the category names and groups. Limit category lookups to the matched transactions. Use an exact lookup with explicit case-insensitive keys and a blank missing-group value.
5. Use native `SORT` on transaction date and the original source-row number as a tie breaker. Remove the tie breaker from the output. The source tables' row order and contents are unaffected by this calculation.

The native formula path supports live recalculation and requires no Apps Script execution for each result row, no external request and no new calculation sheet. A later tag-list calculation belongs to #75. Formula construction can use `LET`, `FILTER`, `SORT` and exact `XLOOKUP` or equivalent native lookup operations. [LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197) · [SORT](https://support.google.com/docs/answer/3093150) · [XLOOKUP](https://support.google.com/docs/answer/12405947)

Read open-ended mapped ranges so transactions added after setup can participate. Open-ended ranges include allocated blank rows, so calculate the selection before joining categories and sorting and avoid repeated computations per result. Confirm prompt behavior and acceptable calculation time with representative data. [Sheets performance guidance](https://support.google.com/docs/answer/12159115)

Allocate an initial report grid of nine columns and 1,004 rows (four heading/control rows and space for 1,000 transactions, matching the initial Transactions data grid). If the source grid is already larger at setup, give the report enough result rows for the current Transactions allocation. The calculation applies no artificial row limit or pagination. The grid can grow independently of the source. If a future result exceeds the allocated rows, the Sheets expansion error surfaces and the owner can append rows using Sheets' existing Add more rows control. Include short guidance on the report to add rows at the bottom when prompted. The formula then has room to display the full result. This avoids reserving a large grid on every report or tying ledger imports to report-sheet changes. It accepts occasional manual grid expansion as a tradeoff for live formula results. The entire workbook remains subject to Google's spreadsheet size limits. [Adding rows in Sheets](https://support.google.com/docs/answer/54813) · [Spreadsheet size limits](https://support.google.com/drive/answer/37603)

An alternative is an Apps Script menu action that reads the selected criteria, queries matching records, expands the report grid and writes the results on demand. That would size the results automatically but require running the action again after changing criteria or data. The selected native formula approach follows the existing reporting convention and keeps the view current without an extra action.

## Bootstrap and ownership

Use the existing workbook report definition format to declare `transaction-tracker`, its visible name, report tab color, grid dimensions and an empty internal sheets list. Register it in `reportDefinitions` and `tabOrder` in the workbook manifest and advance the workbook revision. Keep the report-specific layout, data validation, formula construction and presentation in a `TransactionTrackerReportBootstrap` server module, registered after ordinary source table and mapping formula installation in the bootstrap engine. Use the [reporting-tab setup pattern](../reporting-tabs.md#adding-another-report).

Install the layout and formula only when the report sheet is created. Existing workbook initialization behavior governs reuse of a sheet with the configured name and the completion record. Bootstrap records the report sheet ID and revision. The report has no Tab Layout mapping rows or table column schema hashes, because the source fields are defined on Transactions and Categories. Existing criteria and report edits survive subsequent unrelated initialization runs.

The formula owns the output area and reads only the required source ranges. Select criteria and view calculated values in the report. Edit transaction details in Transactions and category groups in Categories. A formula that cannot expand because cells are occupied, or a formula with an unavailable named function or missing source mapping, surfaces the Sheets error in the report. Keep result errors visible so a failure is distinguishable from no matching transactions. The existing bootstrap failure reporting applies to unsuccessful service calls during layout installation.

The report uses the existing spreadsheet sharing and Google Apps Script permissions. It has no need for Plaid access, account numbers, secrets, network access, additional OAuth scopes or another durable ledger. Source descriptions, notes and tags remain spreadsheet values and are never interpreted as generated formulas or logged. Formula installation writes only the new report's owned ranges. Recalculation reads Transactions and Categories and produces values in the report, preserving the source ledger and the owner's unrelated data.

## Decisions for review

The owner approved proceeding with live native Sheets formulas for now. The proposed grid expansion behavior still assumes that occasional manual expansion is acceptable. The owner should review that tradeoff, the rolling Last 12 months definition, calendar period boundaries (especially including future dated transactions in current periods), Custom requiring both endpoints, default newest-first sorting and the use of historical account and institution display fields. These choices need approval with the design.

The remaining filter behavior, selectable values and any supporting calculation sheet for those criteria belong to issues #73–75. This design requires no change to their issue descriptions or to #72.

## Validation considerations

Implementation should include colocated Vitest specs for report bootstrap and formula construction according to the repository's test-first convention. Verify that bootstrap registers one visible report, installs the expected criteria, headers, formats and formula, and preserves existing report content on unrelated revisions. Verify mapping references are logical and that no additional source fields, unnecessary transaction staging sheet or Tab Layout rows are introduced.

Confirm the actual formula in the owner's spreadsheet during the normal implementation validation workflow, because Vitest does not execute the Google Sheets formula engine. Use representative transactions and test the following behavior.

- Initial blank criteria, clearing criteria after a populated result, changing date order with no date selected, and an explicit All dates choice over an empty and a populated ledger.
- Each date range at its first and last day, immediately outside both boundaries, and across month, quarter, year and leap-year transitions. Check both custom date endpoints, a single day, missing inputs and reversed dates.
- Signed negative, positive and zero amounts, blank optional values, duplicate display fields, both sort orders including same-day ties, and future dated manual entries. Include hidden accounts and categories and transactions whose categories are missing or differ only in case from the category registry.
- Current group edits, new transactions, supported mapped source column moves and supported source renames. The formula must recalculate without rewriting the report or altering any source row.
- Results larger than the initial grid and expansion using the normal Sheets row control. Verify the error is visible if the array cannot expand, and after adding rows the complete result is displayed. Confirm acceptable recalculation for a representative long history and prompt behavior without selected criteria.

Run the repository's full test suite after implementation. No live Sheets formula experiment has been performed in this design task.
