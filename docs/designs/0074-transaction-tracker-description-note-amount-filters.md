# Transaction Tracker description, note and amount filters

**Status** — Proposal requiring human review and approval before implementation.

Related issue [#74 — Filter transactions by description, notes, and amount](https://github.com/sferguson12/common-cents/issues/74), part of the [Transaction Tracker epic #71](https://github.com/sferguson12/common-cents/issues/71).

## Overview

The owner can enter part of a description or note, check **Has Note**, and enter a lower or upper amount bound on the existing **Transaction Tracker** tab. For example, entering `coffee` as the Description criterion and `-25` and `0` as the amount bounds finds transactions with coffee in the description and amounts between -$25 and $0, inclusive. The owner can add other criteria, such as Account or Last month, to narrow these results further.

Google Sheets formulas update the report as the owner changes criteria or the underlying transactions change. The existing hidden **Calc:Transaction Tracker** sheet determines whether the criteria are ready to use, including checking that the lower amount is at most the upper amount. The visible report either presents a message or displays the matching transactions in the selected date order. Tag filtering belongs to [#75](https://github.com/sferguson12/common-cents/issues/75).

## Requirements and established behavior

- Issue #74 requires five optional criteria. Description and Note perform literal substring matching (matching a sequence of characters within a longer string) ignoring case. Has Note is initially unchecked and restricts matches to transactions with a nonblank Note only when checked.
- The owner confirmed that ledger text retains its whitespace for filtering. Description and Note matching preserves the entered and stored whitespace. Has Note treats a Note containing any characters, including whitespace alone, as nonblank. No trimming, whitespace normalization or collapsing of whitespace is performed.
- Amount >= and Amount <= are inclusive comparisons against the stored signed numeric Amount, independently optional, with zero a valid bound. When both are set, both must be satisfied. If the lower bound exceeds the upper bound, display an explanatory message. Existing Custom date validation takes precedence when both date and amount criteria need correction.
- Every active criterion must be satisfied by a matching transaction. Any new active criterion can activate the report with unrestricted dates if Time range is blank. Clearing or unchecking the final active criterion restores the existing prompt.
- The current [Transaction Tracker report](0072-transaction-tracker-report.md), extended by [category and financial account filtering](0073-transaction-tracker-category-account-filters.md), includes all sources and accounts regardless of visibility, and displays Date, Description, Group, Category, Institution, Account, Amount, Tags and Note. Preserve these fields, the existing dropdown choices, date range behavior, category resolution, and date sorting with original ledger order for transactions sharing the same date.
- The [Transactions schema](0001-transactions-tab.md) defines Description as the concise description, Note as explanatory text, and Amount as a signed numeric value in dollars. Description matching uses the concise field already displayed in the report.

The following design builds on the current implementation of #72 and #73. Control placement, validation presentation and formula construction are proposed for review.

## Report layout and controls

Add two criteria rows to the existing nine-column report. Put the text searches and checkbox together on row 4 and the two amount bounds on row 5. Shift the help, result headers, and results down by two rows.

| Range     | Content                                                                |
| --------- | ---------------------------------------------------------------------- |
| A1:I1     | Report title                                                           |
| A2:I2     | Existing Time range, From, To and Date order controls                  |
| A3:I3     | Existing Group, Category, Institution and Account controls             |
| A4, B4:C4 | Description label and merged text input, stored in B4                  |
| D4, E4:F4 | Note label and merged text input, stored in E4                         |
| G4, H4    | Has Note label and checkbox                                            |
| A5, B5    | Amount >= label and lower amount input                                 |
| C5, D5    | Amount <= label and upper amount input                                 |
| A6:I6     | Help explaining optional criteria, dates, signed amounts and expansion |
| A7:I7     | Existing nine result headers                                           |
| A8:I      | The result array or message                                            |

Freeze rows 1–7, show gridlines, and use the existing column widths. Extend the 30-pixel heights and middle vertical alignment to rows 4–5. Use the established label and green input styles for the new controls, centering the checkbox. Extend result banding from row 7 through the last allocated row, with the existing header color on row 7. Apply the existing native date and currency formats to A8:A and G8:G respectively.

The text and amount inputs start blank. Format the text inputs as plain text to preserve entered characters, including numeric-looking search terms with leading zeros. Use the existing native checkbox validation pattern (`requireCheckbox()`) with the Boolean value false (unchecked) as its initial value and true representing checked. The amount inputs accept signed numbers in dollars. Use ordinary numeric formatting so the entered sign and decimal precision remain visible. Apply a custom data validation formula (`requireFormulaSatisfied`) to each amount cell that accepts either empty content or a numeric value, rejecting nonnumeric entries. This permits each bound to be cleared or set independently, including zero, and allows the report to explain a reversed pair of bounds. The range check belongs to the report's criteria state. [Apps Script data validation builder](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder) · [Sheets ISNUMBER](https://support.google.com/docs/answer/3093296)

Update the help text to explain that the owner can choose any criteria, Custom requires both dates, amount bounds use signed dollars, and rows can be added at the bottom if results exceed the available grid.

## Matching rules

The report reads the same logical transaction fields already used for display. Each active criterion contributes one condition on a transaction row.

| Control     | Active when                    | Condition with the criterion active                                 |
| ----------- | ------------------------------ | ------------------------------------------------------------------- |
| Description | Entered text is nonempty       | `transactions.description` contains the entered text, ignoring case |
| Note        | Entered text is nonempty       | `transactions.note` contains the entered text, ignoring case        |
| Has Note    | Checkbox is checked            | `transactions.note` contains at least one character                 |
| Amount >=   | Lower amount cell has a number | `transactions.amount` is greater than or equal to that number       |
| Amount <=   | Upper amount cell has a number | `transactions.amount` is less than or equal to that number          |

A criterion that is inactive contributes no restriction. An unchecked Has Note therefore allows transactions with or without notes, and a nonempty Note search can be used independently of Has Note.

Treat text searches as literal character sequences, including spaces, punctuation and characters that might have special meanings in a pattern, such as `*`, `?` or `[`. For example, `SHOP*1` matches `Shop*123` but does not match `Shop 123`. Preserve whitespace in both the entered criterion and the source field exactly as stored. Do not trim, collapse, remove, or otherwise normalize whitespace. Has Note uses the stored Note's text length without whitespace manipulation. A note consisting entirely of spaces or other whitespace is nonblank. An empty cell or empty string has length zero.

Compare the Amount value itself, with its sign and precision. A bound of `0` is active. For example, Amount <= `-50` matches -$50 and -$75, and Amount >= `-50` matches -$50, $0 and $75. Both bounds set to `0` match zero-valued amounts. Both bounds set to the same number define a valid exact amount search. Neither comparison performs absolute value conversion or rounding.

## Criteria state and feedback

Extend the existing readiness formula in B2 of Calc:Transaction Tracker to incorporate the new controls. Retain its four existing states and add `reversed-amount-bounds`. Evaluate the following rules in order.

| Condition                                                                                                                                              | State                    | Visible behavior                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------ | --------------------------------------------------------------------------- |
| Custom selected and either date missing                                                                                                                | `missing-custom-dates`   | Show `Enter both custom dates.`                                             |
| Custom selected and From is after To                                                                                                                   | `reversed-custom-dates`  | Show `From must be on or before To.`                                        |
| Both amount bounds are entered and the lower bound exceeds the upper bound                                                                             | `reversed-amount-bounds` | Show `Lower amount must be less than or equal to upper amount.`             |
| All criteria cells (Time range, Group, Category, Institution, Account, Description, Note, Amount >= and Amount <=) are blank and Has Note is unchecked | `none`                   | Show `Select criteria to see transactions.`                                 |
| At least one active criterion, with valid criteria                                                                                                     | `ready`                  | Display matching transactions, or `No matching transactions.` if none match |

Only a checked checkbox activates Has Note. Determine whether a text or numeric input is empty from its content, for example by checking text length against zero, so that a numeric zero bound remains active. Date order and retained custom date values alone are still insufficient to activate results.

The existing effective date formulas in B4:B5 provide their date boundaries only when the criteria are ready. Blank Time range still gives blank effective date boundaries, even when the report is ready because a new filter was used. Custom date validity takes precedence over the amount range, and correcting a date or amount entry immediately advances the state to the next applicable rule. Clearing either amount bound also removes a reversed range error.

## Calculation architecture

Follow the existing [reporting tab architecture](../reporting-tabs.md). The report uses the logical field mappings in **Tab Layout**, which associate fields with their source sheet and column. The `COLUMN_REF` named function returns the corresponding source column range. All three fields involved in this story are already bound in the report calculation, through `COLUMN_REF("transactions","description")`, `COLUMN_REF("transactions","note")` and `COLUMN_REF("transactions","amount")`. The hidden sheet retains its current readiness, date, account and options calculations in their current locations.

Use one native array formula, a formula that returns multiple result rows and columns from a single cell, now at A8 on the visible report. Extend the existing formula construction in `TransactionTrackerReportBootstrap.ts`.

1. Read the expanded criteria state from the hidden sheet and produce the applicable single-row message in the existing result area format. Run the transaction selection and sort in the ready branch.
2. Bind the existing logical source ranges once. Read the two text controls, the checkbox and both amount bounds using their fixed report cell addresses. Normalize the two search terms to lowercase once using `LOWER` and determine which new criteria are active before evaluating transaction rows.
3. Extend the current `MAP` calculation, which applies a formula to each set of aligned source column values, to include Description, Note and Amount alongside the existing Date, Category, Institution and Account ID inputs. Keep one combined row mask (one true/false selection decision for each row). A populated Date and every active filter must match. Perform the text comparisons only for enabled text criteria, check Note length when Has Note is checked, and apply the inclusive numeric comparisons only for entered bounds.
4. For literal substring detection, propose removing the first occurrence of the lowercase search term from the lowercase field with `SUBSTITUTE` and checking whether the resulting text length is smaller than the original field's length. This expresses an ordinary text match without a pattern or a formula error on nonmatches. Perform the substitution solely to calculate the match condition on the lowercase copies, with whitespace preserved in the comparison inputs. The report displays the original field. [Sheets LOWER](https://support.google.com/docs/answer/3094083) · [SUBSTITUTE](https://support.google.com/docs/answer/3094215) · [LEN](https://support.google.com/docs/answer/3094081)
5. Count matches with the combined mask. When the count is positive, use the same single transaction `FILTER`, current category enrichment and date sort, and nine-column output projection. When the count is zero, display the existing no-matches message.

The expanded row mask reads existing source fields, and all new controls are scalar inputs (individual values). It needs no additional choice lists or transaction staging ranges. The native formula approach follows the current live report behavior and uses the same source ranges when columns move through Tab Layout. A separate Apps Script report execution or pattern-based text query would introduce additional work for a comparison that native formulas can express directly. Confirm acceptable recalculation with representative transaction history. [Sheets MAP](https://support.google.com/docs/answer/12568985) · [LET](https://support.google.com/docs/answer/13190535)

## Bootstrap, data ownership and failure behavior

Set the visible grid in `transaction-tracker-definition.json` to 5,007 rows and nine columns. At report creation, allocate seven rows above the results plus the larger of 5,000 result rows or the currently allocated Transactions data rows (excluding its header). Keep the hidden calculation grid at its existing dimensions and preserve its sizing rules for choice lists. The owner can add rows if matching transactions exceed the visible result grid.

Advance the revision in `workbook-definition.json` and install the new controls, readiness formula, result formula and associated styling through the existing report-specific bootstrap module. The visible sheet and calculation sheet retain their existing lifecycle and placement. Bootstrap installs the content of each report dependency when that sheet is created. During development the two report sheets can be recreated using the existing bootstrap workflow to exercise the updated design. The workbook revision alone does not rewrite existing report sheets.

All filtering and calculations take place in the owner's existing spreadsheet under its established sharing and Apps Script permissions. Bootstrap writes only the owned report and helper ranges, and report recalculation reads the source ledger and Categories without changing them. Financial text, amounts and filter terms remain in the workbook. The design uses the existing Sheets authorization and requires no external services or additional permissions.

Distinguish invalid criteria, valid criteria with no matches, and ordinary Sheets formula errors. Preserve the current behavior that exposes source mapping, calculation and array expansion errors in the affected cells. A nonmatching string is a normal false condition. Bootstrap service failures use the existing failure reporting. The Transactions field types and Tab Layout mappings remain the source contract.

## Decisions for human review

The issue establishes the matching rules, checkbox meaning, amount comparisons and reversed-bound feedback. The owner confirmed that text matching and Has Note preserve ledger whitespace. The main design proposals are the two-row extension to the existing criteria area, native checkbox and numeric input validation, the readiness message and the literal substring calculation. They require human approval before implementation.

Two new rows provide room for the text fields and amount bounds while preserving the existing column sizes. No material requirements questions remain open. Actual formula and control behavior in Google Sheets needs validation during implementation.

## Validation considerations

Follow the repository's test-first convention by extending the colocated Vitest bootstrap and formula construction specs before implementation. Cover the new control addresses and merges, unchecked Boolean initialization, input validation, styling and row heights, new result and header positions, default and enlarged grid capacities, helper readiness state and precedence, explicit active criterion checks that preserve zero, logical source references, literal matching formula structure, aligned mask inputs, and existing result projection and date sort. Check that initialization retains the current creation-only lifecycle for the visible sheet and the helper. Run the full test suite after implementation.

Verify in Google Sheets itself, whose native input and formula execution are outside the unit tests.

- Each of the five criteria works independently when Time range is blank, and every combination intersects with the existing date, group, category, institution and account criteria. An unchecked checkbox with all other controls unset displays the prompt. Clearing the final active text or amount bound or unchecking the final active checkbox restores it.
- Description and Note match mixed-case substrings in their respective fields, including leading zeros, punctuation, wildcard-like characters, whitespace and multiline note content. Leading, trailing and consecutive whitespace characters remain significant. Blank fields do not match nonempty searches. Has Note accepts nonempty notes, including whitespace-only notes, and excludes empty ones. Changing either text field in the ledger updates the report.
- Signed amounts match at both boundaries. Exercise negative and positive amounts, independent bounds, one or both bounds equal to zero, and equal nonzero bounds. Numeric inputs accept blank and numeric values and reject nonnumeric entries. Confirm that the exact stored numeric amount determines the comparison.
- Reversed amount bounds show the correction message, including when other criteria would give no matches. Missing or reversed Custom dates take precedence while amounts are also reversed. Correcting either input or clearing a bound restores results once the other criteria are valid.
- Confirm the existing nine fields, blank text cells, category lookups, transaction source scope, date ordering and tie order. Verify an empty ledger and ordinary no-match cases, mapped source column movement, visible grid expansion and choice list behavior from #73. Confirm representative history recalculation and that the existing report error behavior remains visible.
