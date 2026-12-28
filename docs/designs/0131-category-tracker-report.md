# Category Tracker report

**Status** — The owner approved the report behavior, the category and group aggregation method, and the compact layout below.

Related issue [#131 — Create the Category Tracker report](https://github.com/sferguson12/common-cents/issues/131).

## How the report works

Choose a time range and either Income or Expense. The left table shows the period's category totals alongside their groups. The center pie compares the largest groups or categories across that same period. Choose a specific Group or Category to see subtotals by description in the right table.

For example, choose **Last month** and **Expense**. With **Chart by** set to **Group**, the pie compares Food with the other leading expense groups. Select **Food** in the right panel to see descriptions across that group. Add **Dining Out** to see just its descriptions. The Group dropdown now offers only **Food**. Both the pie and the left table continue to cover all expenses for last month. Clearing both detail filters empties the right table.

## Established requirements

The controls follow Transaction Tracker and Balance History Tracker. Time range and custom dates occupy the first row. The second row holds Income or Expense, Chart by and Group. The third row pairs Count with Category. The three panels occupy roughly equal widths. The report omits the cash flow block.

The owner's clarifications supersede the filter behavior in the filed issue. Time range and Income or Expense apply to all three panels. Both detail dropdowns follow the selected type. Selecting a Category also limits Group choices to that category's configured group. Each panel then uses the following controls.

| Panel  | Additional controls | Result                                                                      |
| ------ | ------------------- | --------------------------------------------------------------------------- |
| Left   | None                | Full breakdown by category with its group and signed total                  |
| Center | Chart by and Count  | Top groups or categories by absolute aggregate amount                       |
| Right  | Group and Category  | Signed subtotals by exact description string once either filter is selected |

The category's current Type determines eligibility. Exclude Transfer, missing categories and unmatched categories. Sum the signed amounts of all qualifying transactions. Only the pie uses the magnitude of the sum. Count applies exclusively to the pie, with choices of 5, 10, 15, 20 and 25 and an initial value of 25. Omit entries beyond the limit entirely.

## Layout and controls

Use the existing tracker input colors, table headings and currency format. Extend the green banner across A1:L2, including the cells behind the logo. Place the application name and report title on the left. Align the logo to the right edge of column L and center it vertically across the combined height of rows 1 and 2. [Reporting tabs](../reporting-tabs.md)

Use three panels of roughly equal width. In rows 4 and 5, extend the left selector through D and the center selector through H. Keep D and H clear as vertical gutters between the panels from row 6 onward, except for the full-width status line. Fit the pie within the center panel.

| Row       | Left · A:C             | Center · E:G                       | Right · I:L        |
| --------- | ---------------------- | ---------------------------------- | ------------------ |
| 4         | Time range             | From                               | To                 |
| 5         | Income or Expense      | Chart by                           | Group              |
| 6         | Effective dates        | Count                              | Category           |
| 7         | Status across A:L      |                                    |                    |
| 8         | Period total           |                                    | Selected total     |
| 9         | Category, Group, Total | Chart heading with level and limit | Description, Total |
| 10 onward | Category rows          | Embedded pie                       | Description rows   |

Use B4:D4, F4:H4 and J4:L4 for Time range, From and To. Place Income or Expense in B5:D5, initially Expense. Directly below From, place Chart by in E5 and merge F5:H5 for its selector, initially Group. Place Count in E6 with the numeric selector in the single unmerged cell F6, initially 25. Directly below To, place Group in I5 and Category in I6. Merge J5:L5 for Group and J6:L6 for Category. Both detail dropdowns start blank.

Show the effective dates directly below Income or Expense in merged A6:C6. The dates stand alone without a separate label. Merge A7:L7 for the status line below the criteria, following Balance History Tracker. Show the shared prompt first. When the period and type are ready, show any applicable chart and detail messages on that line.

Merge A8:B8 for Period total and I8:K8 for Selected total. Put the signed totals in C8 and L8. Use row 9 for the headings. Merge E9:G9 for the chart heading and I9:K9 for Description. Start table banding at the headings in A9:C and I9:L. Freeze rows 1–9. Anchor the pie at E10 so it scrolls with the results.

Use single-select dropdowns and the existing date validation. Reuse the nine choices and boundary formulas from the shared tracker date module. Last 12 months rolls through today. Last month, quarter and year use completed calendar periods. This month, quarter and year cover the entire current period. Custom requires both dates, includes both endpoints and accepts a single day. Keep From and To visible and retain their values when switching to another range. [Shared date formulas](../../src/apps-script/server/ReportDateRangeFormulas.ts)

Blank Time range always displays **Select a time range.** Only explicit **All dates** removes the date restriction. Missing Custom dates display **Enter both custom dates.** Reversed dates display **From must be on or before To.** A cleared type prompts for Income or Expense. These states clear the results and chart source.

### Group and Category filters

Build both lists from named categories of the selected type, including those with no activity in the period. Use the current category and group spelling and the Transaction Tracker's literal, case-insensitive lookup rules. Each category has one optional Group field. [Categories](0003-categories-tab.md) · [Transaction Tracker category filters](0073-transaction-tracker-category-account-filters.md)

| Detail control               | Choices                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Category                     | All category names of the selected type, sorted alphabetically, regardless of Group                                      |
| Group with Category blank    | Distinct nonblank groups of the selected type, sorted alphabetically                                                     |
| Group with Category selected | The selected category's group alone. An ungrouped category or a category outside the selected type yields an empty list. |

Calculate the Category list first. Derive the Group list from the same registry rows, restricted to the selected category when present. Clearing Category restores the full Group list for that type. Selecting Category alone is sufficient to show descriptions, including for an ungrouped category. When both filters have values, require both to match.

**Incompatible selections.** Keep the entered values and clear the description rows and selected total while the conflict lasts. For example, selecting Dining Out while Home is selected leaves Food as the only Group option. Show **Choose Food or clear Group.** For an ungrouped category, show **Clear Group for this category.** Changing or clearing Category also resolves the conflict when the remaining selection is valid. The left table and pie continue to use the period and type.

With both filters blank, show **Select a group or category to see descriptions.** Leave the description rows and selected total blank. Check Category against the type first. If it falls outside the list, show **Choose or clear Category.** With Category blank, a Group outside the type's list prompts **Choose or clear Group.** A valid selection with no activity shows **No matching transactions for these filters.** If the period and type have no activity, show **No matching transactions.** in the shared status. A cleared Chart by or Count prompts for that input and clears only the chart source.

## Calculation

Use native Google Sheets formulas for all calculations. One hidden sheet, **Calc:Category Tracker**, holds the date boundaries, dropdown lists and three sets of results. The left table and pie share the same category totals. The right table calculates its subtotals only for an active detail selection. Sheets recalculates dependent formulas as inputs change, including edits to the source tables and report controls. The shared date formulas use the workbook's recalculation settings for Today. [Calculation sheet rule](../reporting-tabs.md#calculation-sheet-rule) · [Sheets recalculation](https://support.google.com/docs/answer/58515)

### Source fields and date selection

Read each source field with `COLUMN_REF`, which resolves a logical field through the workbook's Tab Layout mappings. Use the current Categories configuration for every transaction, including older transactions. Include hidden categories and all accounts, following Transaction Tracker's scope. A category's Visibility is independent of its Type. [Categories](0003-categories-tab.md) · [Transaction Tracker](0072-transaction-tracker-report.md)

| Source       | Fields                              | Use                                                             |
| ------------ | ----------------------------------- | --------------------------------------------------------------- |
| Transactions | Date, Category, Amount, Description | Select dated entries and accumulate signed dollars              |
| Categories   | Category, Group, Type               | Resolve names, classify transactions and provide filter choices |

The category and description formulas use the same date and type conditions. Require a populated Date within the inclusive effective boundaries, or any populated Date for All dates. Match the stored category to a named category of the selected type using the same literal, case-insensitive comparison as the dropdowns. Keep the conditions and filtered transaction arrays inside each formula. Use `LET` to evaluate each named expression once within that calculation. [LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197)

### Period totals and pie

**Approved calculation change.** The deployed `QUERY` formula returned `AVG_SUM_ONLY_NUMERIC` even after converting amounts to numbers. Replace `QUERY` with `UNIQUE`, `MAP` and `SUM` for period totals and chart groups. This lets Sheets sum the matching numeric values directly. [UNIQUE](https://support.google.com/docs/answer/10522653) · [MAP](https://support.google.com/docs/answer/12568985) · [SUM](https://support.google.com/docs/answer/3093669)

When the period and type are ready, use `UNIQUE` to list the lowercase category keys in the matching transactions. Use `MAP` to compute one total per key. For each key, filter the signed amounts by the same date and type conditions and the category key, then sum them. Resolve the keys to current names and groups from Categories. Return one row per category with activity, including categories whose total is zero. Sort by name.

The chart formula reads only these totals, Chart by and Count. For Category, use each category's signed total. For Group, get the distinct lowercase group keys from the period totals with `UNIQUE`. Use `MAP` to sum the signed category totals for each key. Use the first configured spelling for each group. Substitute **Ungrouped** for empty groups in the pie and keep the group cell blank in the left table.

Take the absolute value after aggregation. Sort by descending magnitude, then by label in ascending order, using configuration order for identical labels. Return the first Count labels and magnitudes, or all available entries if fewer. The chart input ends there.

### Description subtotals

Skip the detail calculation when both filters are blank or a selection is incompatible. Otherwise, restrict the eligible category names to those matching every selected filter. Apply the shared date and type conditions and filter Description and Amount together.

Use `UNIQUE` on the matching descriptions to obtain the labels. For each label, use `MAP` and `EXACT` to select the corresponding amounts and sum them. Compare the original strings, preserving case, punctuation and every space. Include an empty description as a label with its own signed subtotal. Sort the pairs alphabetically by description. [UNIQUE](https://support.google.com/docs/answer/10522653) · [MAP](https://support.google.com/docs/answer/12568985) · [EXACT](https://support.google.com/docs/answer/3094073)

For example, two transactions of −$90 and +$30 in Dining Out yield −$60. Groceries at −$50 brings Food to −$110. The Group pie uses $110 for Food even when Dining Out is selected. The right panel then shows a selected total of −$60. If the two descriptions are `Cafe` and `CAFE`, the right table shows two rows.

### Result ranges

| Calc:Category Tracker | Purpose                                                 |
| --------------------- | ------------------------------------------------------- |
| A2:B5                 | Period and type readiness, Today, effective From and To |
| D2:E                  | Group and Category dropdown choices                     |
| G2:I                  | Category, Group, signed total                           |
| J2:K26                | Chart label and absolute aggregate amount               |
| L2:M                  | Exact description and signed subtotal                   |

Each result formula expands from its own starting cell at G2, J2 or L2. Use the numeric total column to identify actual rows, preserving zero totals and blank description labels. Project the category block to A10:C and the description block to I10:I and L10:L. Keep the data rows unmerged and leave J:K empty for description text overflow. Sum each signed total column when its panel has rows. Leave the selected total blank when the description block is empty.

The helper starts with space for the category choices and 5,000 distinct descriptions. The report starts with space for 5,000 result rows. If more rows are needed, Sheets reports an expansion error. Provide a short status message identifying the affected sheet and the need for more rows. The chart's fixed range always covers the largest permitted Count. Results beyond the allocated grid must surface an error instead of silently truncating a table.

## Pie chart behavior

Use 25 distinct muted colors, one for each possible rank. Start with the report's teal table header color and green banner color. Assign the remaining colors in ranked order. A category or group can change color when its rank changes. The legend markers should match their slices. [Pie slice colors](https://developers.google.com/chart/interactive/docs/gallery/piechart#configuration-options)

Create one embedded pie through the report installer. Use J2:K26 with zero header rows, one label and one value per entry. Set the hidden-dimension strategy to show both rows and columns. Set `sliceVisibilityThreshold` to zero to prevent automatic merging of small slices into an Other slice. Verify the option in an embedded Sheets chart because the builder accepts options without validating them. [Embedded chart builder](https://developers.google.com/apps-script/reference/spreadsheet/embedded-chart-builder) · [Hidden dimensions](https://developers.google.com/apps-script/reference/charts/chart-hidden-dimension-strategy) · [Pie chart options](https://developers.google.com/chart/interactive/docs/gallery/piechart)

Percentages describe the displayed entries only. When Count falls from 25 to 5, the unused chart cells become blank. The table totals continue to cover their full respective scopes. A zero aggregate retains its ranking and table row. Sheets draws no area for zero, so the number of visible slices can be smaller than the number of selected entries. [Sheets pie charts](https://support.google.com/docs/answer/9143036)

## Installation, ownership and failure behavior

Declare `category-tracker` and its internal sheet `calc-category-tracker` in a new report definition. Register the report in the workbook manifest and place it alongside the other trackers. Use the shared provisioning and presentation code. A dedicated report installer registered in `SpreadsheetBootstrapEngine.ts` sets up the controls, formulas and chart. [Reporting tab setup](../reporting-tabs.md#adding-another-report)

The installer writes only to the new report and its dedicated calculation sheet during clean initialization. The formulas read the owner's spreadsheet and return aggregates. Descriptions remain data, including text that resembles a formula. Keep financial values out of logs. The calculation requires no external requests, credentials or additional permissions.

Use the existing bootstrap failure reporting for setup errors. Check for matching rows before filtering so a valid empty result clears prior results. Keep formula errors visible and identify the affected panel in the status line with **Results unavailable. Check Calc:Category Tracker.** A failure in the shared category totals affects both the left table and the pie.

## Approved decisions and tradeoffs

The report starts with **Expense** and **Chart by Group**. Include hidden categories and label categories without a group **Ungrouped** in the Group pie. Show signed totals above both tables and sort each table alphabetically by its first column.

Category determines the available Group choices. When selections conflict, preserve both values and prompt for a correction while the detail table is blank. This lets the owner decide which selection to change.

The split lets chart changes reuse period totals and limits detail changes to the right panel. With detail active, the two calculations read the ledger separately. Exact description matching compares each distinct label with the filtered descriptions, so the work increases with both the number of matches and the number of distinct labels.

The calculation filters the ledger once per active category and the period totals once per chart group. Measure recalculation time with representative transaction and category counts.

## Validation considerations

- Open the report with its initial selections. Verify that the logo sits at the right edge of the green banner, centered vertically across rows 1 and 2. Check the merged shared inputs and both gutters. Verify that Chart by spans F5:H5 directly below From and Group spans J5:L5 directly below To. Check for a numeric 25 in F6 alone and Category in J6:L6. Verify that A6:C6 is blank, A7:L7 prompts for a time range, and both totals and tables are blank. Check for formula parse errors on load and after selecting a range and a detail filter.
- Select a period with activity and a matching detail filter. Check that A6:C6 shows the effective dates without a label, the signed totals appear in C8 and L8, and both tables start on row 10. Verify that banding begins at the row 9 headings and the pie starts at E10. Scroll down to confirm that rows 1–9 stay frozen while the chart and results scroll.
- Exercise every time range, inclusive Custom boundaries, blank Time range, explicit All dates and a switch away from Custom and back.
- Change category Type and Group, including a group containing both Income and Expense categories. Check transfers, missing and unmatched categories, hidden categories and unassigned groups.
- Start with both detail filters blank. Select Group alone, Category alone and both together, then clear both. Verify that the description rows and selected total appear only for the selected scope and that the left totals and chart data stay identical throughout.
- Select Dining Out and verify that the Group list contains only Food. Clear Category and verify that the full list for the type returns. Select an ungrouped category and verify that its descriptions appear with an empty Group list.
- Select Home, then Dining Out. Verify that the Category list still offers all expense categories, the Group list offers only Food and the right panel prompts for correction. Check that choosing Food or clearing Group restores descriptions. Repeat after changing the selected category's configured group.
- Verify that chart-level and Count changes affect only the pie. Check that an incompatible detail selection clears only the right panel and that a cleared chart control leaves both tables available.
- Verify that `UNIQUE` retains separate labels for case differences, punctuation, repeated spaces and leading and trailing spaces. Check that blank cells and empty strings yield one empty label, and that `EXACT` sums each identical description once per matching transaction.
- Check signed sums, ranking after aggregation, ties at the cutoff, all five Count values, fewer available entries and zero totals. Confirm that the embedded chart shows small slices separately and drops stale entries when the selection shrinks.
- In the embedded Sheets chart, check that the largest two slices and their legend markers use the report's teal and green. With 25 positive entries, verify that all 25 colors appear. Change the period to reorder the entries and verify that the colors follow the new ranks.
- Exercise empty results, invalid date inputs, an incompatible type change, source errors and grid expansion. Repeat the selection that produced `AVG_SUM_ONLY_NUMERIC`. Compare the signed category and group totals with the matching transactions, including refunds and zero totals. Verify that each key produces one row. Measure recalculation with a long ledger and many distinct categories and descriptions.

During implementation, use colocated Vitest specs for the aggregation and installer behavior, then run the full suite. Check actual formula recalculation, date boundaries, exact text and chart behavior in Sheets because these depend on the spreadsheet engine.
