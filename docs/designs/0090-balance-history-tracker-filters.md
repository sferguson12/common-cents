# Balance History Tracker filters

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#90 — Add Balance History filters to the Balance History Tracker](https://github.com/sferguson12/common-cents/issues/90), part of the [Balance History Tracker epic #88](https://github.com/sferguson12/common-cents/issues/88).

## Overview

The owner opens **Balance History Tracker** and selects a Class, Type, Institution or Account. For example, selecting `Asset` and `Checking` shows historical checking account balances recorded as assets. Selecting Last year further restricts the results. Each filter can be cleared independently.

All four dropdowns derive their choices from **Balance History**, the table of recorded balances and the account details captured with each entry. The existing hidden calculation sheet supplies the available choices. The report formula applies the selected criteria together, then selects the latest matching entry for each account and day. The visible table, entry count and average balance recalculate as criteria or history change.

## Requirements and established behavior

- Issue #90 requires Class, Type, Institution and Account inputs styled consistently with the other report inputs. All available choices and displayed result fields must come from Balance History. Selected criteria must narrow the results, and the displayed count and average must reflect the matching results.
- The [Balance History Tracker foundation](0089-balance-history-tracker-report.md) defines the six result columns, inclusive Time range boundaries, permanently visible From and To controls, Frequency input, status message, summary and daily selection rule. Daily selects one balance per Account ID and Date using the latest stored Time, with the lowest source row number winning equal-time ties. The displayed Date is the selected entry's Date.
- [Balance History](0047-balance-history-tab.md) stores historical snapshots of the account name, institution, class and type. Those snapshots preserve the recorded context when account details later change. Account ID identifies the same account across such changes.
- The owner confirmed during [Transaction Tracker filter design](0073-transaction-tracker-category-account-filters.md) that distinct accounts can be identified by their combined account and institution names. Transaction Tracker uses a single selection per filter, independent choices sourced from the relevant table, and an internal Account ID to match the selected account. Its filters can activate the report even when Time range is blank.

The following sections propose how those conventions apply to Balance History Tracker. Daily remains the available frequency for this story. Monthly, Quarterly and Annually selection belongs to [issue #91](https://github.com/sferguson12/common-cents/issues/91).

## Report layout and controls

Extend the criteria area by two rows within the existing six columns. The owner specified Account, Class and Type on row 3, Institution on row 4, and Frequency on row 5.

| Range               | Content                                                     |
| ------------------- | ----------------------------------------------------------- |
| A1:F1               | Merged report title                                         |
| A2:B2, C2:D2, E2:F2 | Existing Time range, From and To labels and controls        |
| A3:B3               | Account label and dropdown                                  |
| C3:D3               | Class label and dropdown                                    |
| E3:F3               | Type label and dropdown                                     |
| A4:B4               | Institution label and dropdown                              |
| A5:B5               | Frequency label and dropdown, initially `Daily`             |
| A6:F6               | Merged status message                                       |
| A7:E7, F7           | Selected date range and Average Balance label               |
| A8:E8, F8           | Displayed entry count and average balance                   |
| A9:F9               | Date, Account, Institution, Class, Type and Balance headers |
| A10:F               | Calculated result rows                                      |

Use the existing workbook font and colors. Give Class, Type, Institution and Account labels the same bold 11-point header styling as the date and frequency labels. Give B3, D3, F3 and B4 the same light green input fill (`#DCFCE7`) and center the controls vertically. Each new input starts blank. Move the existing Frequency label styling to A5 and the dropdown styling and Daily-only validation to B5. Cells C4:F5 are empty. Preserve the existing column widths except for F, which increases to 160 pixels to accommodate longer Type values. Preserve report gridlines, left-aligned dates and text, right-aligned numeric balances, date and currency formats, and the existing summary and title styling. Give rows 1–5 and 7–9 the existing 30-pixel height, and automatically size the status row. Freeze rows 1–9 and apply the existing alternating row colors from the table header in row 9 through the bottom of the grid.

Use the same native single-selection dropdown approach as Transaction Tracker. Configure each input with `requireValueInRange(range, true)` and `setAllowInvalid(false)`, using an open-ended range in **Calc:Balance History Tracker**. This displays the dropdown and rejects entries outside the list. Set the four new input cells to plain text so labels such as the type `529` retain their text representation. Clearing a cell removes its restriction. All choices are independent of the selected Time range and other controls. Changes in the choice ranges supply updated dropdown values without a new installation call. [Sheets dropdowns](https://support.google.com/docs/answer/186103) · [Apps Script data validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

## Filter choices and matching

A populated Balance History row has a recorded Date. Use all such rows when deriving choices, including entries from accounts that are now closed or hidden. The lists contain distinct, nonblank values in alphabetical order, with the Account list defined by identity below.

| Filter      | Available choices                                                                                      | Matching condition                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Class       | Recorded values from `balance-history.class`                                                           | The entry's recorded Class equals the selected Class                    |
| Type        | Recorded values from `balance-history.type`                                                            | The entry's recorded Type equals the selected Type                      |
| Institution | Recorded names from `balance-history.institution`                                                      | The entry's recorded Institution equals the selected Institution        |
| Account     | One option per distinct `balance-history.accountId`, labeled with the recorded Account and Institution | The entry's Account ID equals the ID represented by the selected option |

For Class, Type and Institution, use full literal text comparisons ignoring case and preserving whitespace, following the Transaction Tracker conventions. Collapse case variants into one choice using the first encountered spelling. Characters such as `*` and `?` have their literal meanings. For example, a stored Type of `Credit Card` matches a selected `Credit Card` or its case variant. A stored Institution of `Example Bank North` does not match `Example Bank`.

Blank Class, Type and Institution values contribute no choices. Entries with these blank fields can still appear whenever that filter is unset. A blank Institution for a manually tracked cash account continues to display as blank in the results. All available classifications and institution names are historical values, so a Class or Type that has since been removed from Account Types remains available while Balance History contains it. A value existing exclusively in Accounts or Account Types contributes no choice.

### Account identity and labels

Use the existing Transaction Tracker account selection convention. For each nonblank Account ID on a populated Balance History row, derive one display label using the Account and Institution values from the first populated row bearing that ID in source sheet order. Balance History normally keeps the most recently dated entry at the top, so the label normally reflects the most recent recorded snapshot. Join both fields as `Checking — Example Bank` when both are populated and omit the separator when one field is blank. For example, a manually tracked account called Cash with no institution is labeled `Cash`.

Keep the label and Account ID paired in the hidden calculation sheet. The native dropdown stores the label, and the calculation resolves it to the associated Account ID once. Matching by ID includes entries for the same account under earlier names or institutions. The visible Account and Institution columns still show the historical values from each selected entry. If Institution is selected as well, each entry must also match the recorded Institution criterion.

The proposal relies on the owner's previously confirmed convention that the combined labels distinguish distinct accounts, including the representative snapshots used here. Account numbers and provider identifiers are unnecessary. A new balance with a renamed account or institution may change its available label. If that leaves a previously selected Account label absent from the choice list, the selection matches no entries until it is cleared or reselected. No selection is rewritten by the report formula. A blank account selection imposes no restriction, and an unresolved nonblank label must never match an empty Account ID.

### Time range and combined criteria

Follow the Transaction Tracker's readiness behavior after its filters were added. A valid selected Time range activates the report, as does selecting any of the four new filters. A blank Time range with an active filter uses unrestricted dates. This allows the owner to select an account and immediately see its matching history. Frequency or retained custom dates alone do not activate the report.

| Criteria                                      | State and behavior                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------ |
| Time range and all four new selections blank  | `none`. Show `Select criteria to see balance history.`                   |
| Custom selected with either date absent       | `missing-custom-dates`. Show `Enter both custom dates.`                  |
| Custom selected with From after To            | `reversed-custom-dates`. Show `From must be on or before To.`            |
| Time range blank with any new selection       | `ready`. Both effective date bounds blank and all selected filters apply |
| All dates, a preset, or valid Custom selected | `ready`. Existing effective date rules and all selected filters apply    |

Custom date checks retain precedence even when other filters are selected. The existing date boundary formulas already return blank bounds for a blank Time range. All date presets and inclusive boundary rules continue to use the shared construction in `ReportDateRangeFormulas.ts`. Clear the final active criterion to return to the initial prompt.

All selected filters combine using AND. A row passes only when it has a Date, is within the effective dates (when bounded), and satisfies every active filter. Filter the history first, then apply the Daily selection rule to the matching entries. This produces the latest matching balance for each account and day. For example, if an account's 9 AM entry has Type `Savings` and its 5 PM entry has Type `Checking`, selecting Savings returns the 9 AM entry for that day. Clearing Type allows the 5 PM entry to be selected. Applying filters after picking the daily representative would omit the day from the Savings view despite its recorded matching balance.

## Calculation architecture

Extend the existing [report architecture](../reporting-tabs.md) with native Sheets formulas. The `COLUMN_REF` named function resolves source columns by logical tab and field IDs through the workbook's **Tab Layout** registry. All data references for these filters use `COLUMN_REF("balance-history", fieldId)` and the existing report and helper cell references. Accounts, Account Types and Transactions are unnecessary to the calculation.

### Hidden calculation sheet

Extend the existing `calc-balance-history-tracker` internal sheet. Keep the criteria calculations in A1:B5 and add one selected Account ID value and four choice lists in the following areas.

| Range | Content                                                                   | Inputs                                        |
| ----- | ------------------------------------------------------------------------- | --------------------------------------------- |
| A1:B5 | Existing criteria state, Today, Effective From and Effective To           | Report controls B2, D2, F2, B3, D3, F3, B4    |
| A6:B6 | Selected Account ID heading and formula, blank when unset or unresolved   | Account control B3 and the G:H mapping        |
| D1:D  | Class heading and choices from row 2                                      | `date`, `class`                               |
| E1:E  | Type heading and choices from row 2                                       | `date`, `type`                                |
| F1:F  | Institution heading and choices from row 2                                | `date`, `institution`                         |
| G1:H  | Account label and Account ID headings, aligned choices and IDs from row 2 | `date`, `accountId`, `account`, `institution` |

C is a spacer. The validation ranges for Account in B3, Class in D3, Type in F3 and Institution in B4 are G2:G, D2:D, E2:E and F2:F respectively. Use a separate formula for each list, evaluating the source columns at their open-ended mapped ranges. For Class, Type and Institution, use `FILTER` to isolate populated dates and nonblank values, `UNIQUE` on lowercase strings to find the distinct keys, and an exact first-match lookup of each key to recover its original spelling. Sort the resulting list. For Account, filter to populated dates and IDs, derive the distinct IDs, and look up the representative Account and Institution fields using the first source row for each ID. Sort the combined label and ID array together. An `XLOOKUP` in exact match mode can resolve the selected label to its ID in B6 without interpreting wildcards. Each choice list returns blank when it has no eligible values. Explicitly account for empty input, since `FILTER` returns an error when it has no matching rows. Keep ordinary formula failures visible. [Sheets FILTER](https://support.google.com/docs/answer/3093197) · [UNIQUE](https://support.google.com/docs/answer/10522653) · [SORT](https://support.google.com/docs/answer/3093150) · [XLOOKUP](https://support.google.com/docs/answer/12405947)

Follow the Transaction Tracker helper capacity convention with 251 rows and eight columns. This accommodates up to 250 distinct choices in each list initially. The number of distinct classifications, institution names and accounts determines the space needed, independent of the number of balances per account. All lists expand automatically within those ranges as new choices appear. If a list exceeds the helper grid, a Sheets expansion error appears in the helper. The owner can unhide the helper and add rows at its bottom. The open-ended validations cover the expanded ranges. Confirm this behavior in Sheets during implementation validation.

### Result formula

Keep one native array formula in the visible report, moving its anchor from A8 to A10. A native array formula expands its calculated rows into the adjacent result cells. Extend the existing formula construction in `BalanceHistoryTrackerReportBootstrap.ts` as follows.

1. Read the criteria state and effective bounds from the helper. Return an empty string at A10 while criteria are incomplete. Read the selected Class (D3), Type (F3), Institution (B4) and Account (B3) controls and the resolved Account ID when the report is ready.
2. Reuse the existing mapped values for Date, Account, Institution, Class, Type, Balance, Account ID, Time and original source row number. Extend the existing row selection mask, which is a numeric pass or fail value for each source row, to include the four filter conditions as well as the populated-Date and inclusive date checks. Use the existing `MAP` pattern over the aligned Date, Class, Type, Institution and Account ID source ranges. Each active text condition uses literal case-insensitive equality. Each active Account condition requires a resolved ID and equality with the row's ID. Each unset filter contributes true. [Sheets MAP](https://support.google.com/docs/answer/12568985)
3. If the combined mask has zero matching rows, return an empty string at A10. Otherwise select the matching rows together with `FILTER` using that mask.
4. Apply the established Daily selection to the matching rows. Sort by Date ascending, Account ID ascending, Time descending and original source row number ascending. Keep the first row per Date and Account ID group. Sort the chosen rows by Date descending and original source row number ascending. Return the six result fields from each chosen entry, preserving the source Date, signed numeric Balance (including zero), and original display snapshots. The internal Account ID, Time and row number support selection.

This keeps the source selection and daily grouping together in the result formula. The hidden sheet holds only calculated choices, a selected account lookup and the small date calculation. The formulas process the history directly, without copying individual balance entries to the helper grid. The subsequent frequency story can change the grouping of the filtered entries without reimplementing the source choices, criteria or summary.

### Status and summary

Update the existing status and summary formulas for the shifted result and summary cells. The selected date range describes the effective selection, including `All dates` when Time range is blank and at least one filter is active. The count and average describe displayed daily rows after filtering and sampling.

| Cell | Behavior                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------- |
| A6   | Show the criteria prompt, existing ready-state help, `No matching balance entries.`, or the existing result error message |
| A7   | Selected date range, formatted as before, blank until ready                                                               |
| A8   | Count displayed dates using A10:A, with existing singular/plural formatting and blank until ready                         |
| F8   | Arithmetic mean of F10:F, formatted as currency and blank when criteria are incomplete or no rows match                   |

A ready report with zero matches displays `0 matching balance entries` and a blank average. A genuine average of zero displays as currency. For example, if two displayed entries after filtering have balances of $300 and -$50, the count is 2 and the average is $125.00. If one additional source row with a $900 balance is filtered out or superseded by a later matching balance on its day, it contributes neither to the count nor the average. Existing result-anchor error propagation applies at A10, so a failed result calculation cannot produce an apparently valid count or average.

## Bootstrap, data ownership and failures

Update `balance-history-tracker-definition.json` to declare 5,009 initial rows and six columns for the report and 251 rows and eight columns for the helper. Advance the workbook manifest revision. Retain the existing report and internal sheet registration and visible tab placement. During visible report creation, allocate the larger of 5,000 data rows or the currently allocated Balance History data rows, plus the nine rows above results. Update all installation ranges, validations, row heights, frozen rows, banding, status and summary references for the layout above. Use the existing report-specific bootstrap module and install formulas and presentation when their corresponding sheets are created. The helper remains hidden and, like the report, has no Tab Layout mappings.

The current project has a fresh-workbook setup model. A workbook revision change by itself will not rewrite an existing report. Follow the existing [report installation behavior](../reporting-tabs.md#updating-an-installed-report) for creation-only setup, preserving existing sheets and owner content on unrelated initialization runs. An automatic report upgrade would require separate authorization. Ordinary bootstrap service failures use the existing failure reporting.

All inputs, calculated lists and results stay inside the owner's spreadsheet using the existing workbook and Apps Script permissions. The report relies on Balance History's stored snapshots and stable Account IDs. Its formulas read those fields and write no source data. The owner enters criteria in the dedicated input cells. The result area is reserved for the calculated array. No new service, credential, external transfer or OAuth scope is required. Hiding the helper serves presentation.

The existing status behavior distinguishes valid empty results from result formula errors, including insufficient result grid space. Choice list errors remain visible in the helper, and an error affecting an active filter calculation must propagate into the result instead of being treated as a valid empty match. For grid expansion failures the owner can append rows to the affected sheet. Keep the existing open-ended result formatting and summary ranges to cover expanded result capacity.

## Decisions and tradeoffs for review

- Use independent, single-selection dropdowns derived from the full history. This keeps all choices available while refining other criteria, including historical values within periods outside the currently selected dates. Dependent dropdown lists would require extra criteria-specific calculations and could obscure why a choice disappeared.
- Use stable Account ID matching through history-derived labels. This follows Transaction Tracker's established account selection convention and keeps renamed accounts' earlier observations available under one account selection. A label derived from the first history row can change when new account details are recorded, and the selected cell may then require reselection. The design assumes the owner’s combined label uniqueness convention applies to these historical snapshots.
- Let any active filter use all dates when Time range is blank, matching Transaction Tracker's filter activation. This provides a direct all-history view for a selected account or classification.
- Apply all selected criteria before choosing the latest matching entry per account and day. The result is a sampling of the matching history, with historical metadata from the selected entry. This interpretation extends naturally to the later period frequency design.
- Keep choices and results in native spreadsheet calculations using the existing report bootstrap architecture. The main cost is recalculation against open-ended history ranges as history grows. The helper grid grows according to distinct choices, and large result sets may require manual grid expansion.

No material requirements questions remain open. The input placement reflects the owner's specified layout. The proposed historical account label convention, activation with blank Time range and filter-before-sampling rule require human approval as part of this design.

## Validation considerations

During implementation, follow the project's test-first TypeScript convention. Extend the colocated bootstrap and formula construction specs to cover report and helper dimensions, Account, Class and Type controls in row 3, Institution in row 4, Frequency in row 5 with its Daily default, input styles and validation ranges, default blank filter values, shifted status and summary formulas, header in row 9, result anchor at A10, nine frozen rows, banding beginning at row 9 and creation-only installation. Verify the choice formulas use only the mapped Balance History fields, that the selected account lookup uses the paired ID, that the result mask has one condition for each active filter in addition to dates, and that the existing grouping and tie-breaking remain in the formula. Confirm that both trackers retain the shared date boundary behavior. Run the full test suite after implementation.

Validate the actual formulas and dropdown behavior in Google Sheets because Vitest does not execute the native Sheets calculation engine. Use these representative cases.

- Select each filter independently and in combinations with the other filters and each Time range. Verify criteria combine, clearing a filter removes its restriction, incomplete Custom dates prevent results and prompt for correction, and clearing the final active criterion restores the initial prompt. Check that a blank Time range with an active filter shows `All dates` in the range summary.
- Start with an empty history, then add rows with repeated Class, Type and Institution values, case variants, numeric-looking text types such as `529`, literal wildcard characters and blank Institution. Check sorted distinct choices, input validation and blank-field behavior. Add a row with a new historical classification or institution and confirm the choice list updates while other criteria are selected.
- Include two accounts with the same Account name and different Institutions, one without an Institution, and one that has changed name, institution or classification. Confirm the Account labels distinguish the accounts, one selection matches the intended ID across renamed entries, historical displayed names and classifications stay intact, and old Institution and Class values remain available. Include an account that is now hidden or closed. Changing or removing current account details alone must have no effect on choices or results. Test an unresolved Account selection after a label change.
- Include two entries for one account and day whose stored Type differs. Confirm selection occurs after filtering, latest matching Time wins, equal Times preserve the existing source row tie rule, and newest-first output order is retained. Compare the count and average with the actual displayed rows, including positive, negative and zero balances, a valid empty result and an average equal to zero.
- Exercise new source rows, moved mapped columns, a choice list exceeding its allocated helper rows and results exceeding their allocated report rows. Confirm dynamic ranges continue to cover expanded grids, formula failures affecting results remain distinguishable from empty matches, and the owner can restore full output by increasing the relevant grid. Check acceptable recalculation with a representative history.
- Confirm no writes to Balance History, Accounts, Account Types or other owner ranges. Verify unrelated initialization does not rewrite the report or its selected inputs.
