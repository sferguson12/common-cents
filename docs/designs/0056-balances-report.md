# Balances report

**Status** — Proposal requiring human review before implementation.

Related issue [#56 — Add a Balances report with current and projected account balances](https://github.com/sferguson12/common-cents/issues/56).

## Overview

The owner opens **Balances** to see current and projected Net Worth above separate Assets and Liabilities panels. Each panel groups accounts using the current values in **Accounts**. A hidden **Calc:Balances** sheet takes the latest recorded amount for each account from **Balance History** and uses **Transactions** to adjust the projection for Plaid accounts. The visible report uses those results for account rows and totals. Sheets recalculates the report as the source data changes, including after the owner matches transactions.

**Tab Layout** is the workbook's map from logical fields to the sheets and columns that contain them. The report uses that existing map to read its three source tables. **Balances** and its helper have their own fixed layout for formula placement, so bootstrap manages the sheets without publishing either sheet's columns in Tab Layout. [Tab Layout design](0005-tab-layout-tab.md)

## Report layout and inclusion

- Put a Net Worth bar above both panels with labeled **Current Balance** and **Projected Balance** values. Each value is the corresponding Assets total minus the Liabilities total.
- Give each panel **Account**, **Updated**, **Current Balance**, and **Projected Balance** columns. Show both subtotals at the class heading and at each group heading. Let the two panels grow independently below their headings. Compute all subtotals from the account rows so a group heading contributes no second copy of the amount.
- Include accounts with Visibility `Show` and a Balance History entry, including closed accounts and accounts whose latest balance is zero. Exclude `Hide` accounts and accounts with no history from the rows and totals. Create group headings only for groups with displayed accounts. Place accounts with a blank Group in **Ungrouped** within their class.
- Use the current account name, Class, and Group from Accounts. The same Group label under Assets and Liabilities represents a separate section on each side. Changes to Accounts can move a row and its amounts even when its latest history entry is unchanged.

The proposed defaults are alphabetical groups and account names, an actual calendar date in **Updated**, and zero totals for an empty panel. An empty workbook therefore shows the fixed headings and zero totals with no group or account rows. Follow the workbook's date and dollar formats and its visual style. Use conditional formatting to style a group heading as it moves. Within the account and group area, a labeled row with a blank Updated date identifies a group heading because each account row has a history date. [Google Sheets conditional formatting](https://support.google.com/docs/answer/78413)

## Balance and projection rules

Use the workbook's stable **Account ID** to join the three sources. Resolve the following columns using `COLUMN_REF`, the existing Sheets function for fetching a column by its logical identifiers.

| Logical source tab | Logical columns                                               |
| ------------------ | ------------------------------------------------------------- |
| `accounts`         | `accountId`, `name`, `class`, `group`, `visibility`, `source` |
| `balance-history`  | `accountId`, `date`, `time`, `balance`                        |
| `transactions`     | `accountId`, `source`, `amount`, `metadata`                   |

For each displayed account, use the same history row for **Updated** and **Current Balance**. Balance History already orders rows by Date and then Time, newest first. Take the first row for the Account ID in that order, including when Date and Time tie. Display the Date stored in the row. For Plaid, it reflects the Common Cents sync time, and for a manual or CSV account it is the entered balance date. **Date Added** records when a row was written and does not determine recency. [Balance History placement](0047-balance-history-tab.md#row-creation-contract) · [Manual balance dates](0052-manual-balance-updates.md#balance-history-write) · [Plaid balance import](0055-import-staged-plaid-balance-updates.md)

Only accounts whose current Accounts Source is `Plaid` receive an adjustment. For those accounts, sum the signed Amounts of Transactions rows for the same Account ID whose own Source is `Manual` and whose Metadata contains the top level boolean `flaggedForMatching: true`. Account Source identifies how the account is managed. Transaction Source identifies how that particular row was recorded. A flagged row contributes regardless of its date or whether there is a candidate match. Applying a match changes the transaction Source and clears the flag, so the row stops contributing. [Transactions convention](0001-transactions-tab.md) · [Matching workflow](0017-match-manual-transactions.md#transaction-state-and-consolidation)

| Account                     | Projected Balance                           |
| --------------------------- | ------------------------------------------- |
| Plaid Asset                 | Current Balance plus the signed adjustment  |
| Plaid Liability             | Current Balance minus the signed adjustment |
| Manual or CSV, either class | Current Balance                             |

Positive liability balances represent amounts owed and negative liability balances represent credits. A flagged payment of `+$50` projects a card balance of `$500` owed down to `$450`. A flagged charge of `−$50` would project the same card balance up to `$550`. A fresh Plaid balance may already reflect a flagged transaction while the owner is waiting to match it. The report continues to apply the flag until matching is completed, as agreed in the discussion.

## Formula and calculation layout

Create one hidden **Calc:Balances** sheet. Place the account summary in A:G, with one row per displayed account, and flagged transaction totals in J:K, with one row per account that has a qualifying transaction. Allocate 51 rows, including headers, to match the 50 initial Accounts data rows. Retain the 110-row, nine-column Balances report allocation. Neither grid needs more space as Transactions or Balance History accumulates rows. If the account list grows beyond its initial allocation, expand the account calculation grid as needed. Read source data through open-ended logical column references. [Google Sheets hidden sheets](https://support.google.com/docs/answer/1218656) · [Sheets array formulas](https://support.google.com/docs/answer/3093275)

Use Sheets array formulas to take the latest Balance History row per Account ID, join it to Accounts, and produce one calculated row per displayed account. Keep amounts and dates numeric and apply display formats to the report cells. Each report panel expands into its own columns so growth on one side leaves space for the other. Source history and transaction growth must not add rows to either report sheet.

Use one bound Apps Script custom function, `BALANCE_ADJUSTMENTS`, to calculate flagged transaction totals. A custom function is a formula implemented in the workbook's Apps Script. Pass these seven mapped source columns to it individually: Transactions Account ID, Source, Amount, and Metadata; Accounts Account ID, Source, and Visibility. The function builds the set of shown Plaid account IDs, scans transactions once, and sums signed amounts for Manual transaction rows for those accounts whose Metadata has the top-level boolean `flaggedForMatching: true`. It returns only Account IDs and their totals. This preserves the matching workflow's exact boolean semantics; a text search could mistake a nested property or text value for the flag. The function uses only the supplied values and makes no spreadsheet service calls or network requests. [Apps Script custom functions](https://developers.google.com/apps-script/guides/sheets/functions) · [Existing metadata parsing](../../src/apps-script/server/MatchTransactions.ts)

Pass each `COLUMN_REF` range as a separate direct argument so Sheets tracks the mapped source columns as function inputs. Google's documentation says direct cell or range arguments are required to trigger custom-function recalculation; whether the named `COLUMN_REF` formulas trigger recalculation identically should be confirmed during normal deployment testing. There is no transaction-sized staging table on Calc:Balances. The tradeoff is that the custom function reads the supplied transaction values in memory on recalculation, subject to the Apps Script custom-function execution limit. The account calculation formula looks up each account's adjustment in the fixed J:K helper output and treats a missing adjustment as zero. [Apps Script custom-function arguments](https://developers.google.com/apps-script/guides/sheets/functions#arguments)

The report reads the helper's output by ordinary same-workbook cell references. The fixed positions belong to this layout and are separate from the dynamic source references. Treat a valid empty calculation as zero where it feeds a subtotal. Let a calculation error surface instead of returning a plausible total from incomplete data.

## Bootstrap and ownership

The workbook definition currently treats every regular sheet as a table with headers in row 1 and data beginning in row 2. Add a `report` shape alongside `table` in the workbook configuration and Apps Script types. Apply table-specific headers, column formatting, Tab Layout mappings, and column ownership hashes only to tables, retaining Tab Layout's existing scaffold behavior. The report definition owns the grid, headings, formulas, formatting, and its supporting sheet declaration. Keep the Balances layout in a feature-specific setup step. Setup needs no general language for assembling reports. [Workbook definition](../../src/apps-script/server/schema/workbook-definition.schema.json) · [Spreadsheet bootstrap design](0007-spreadsheet-bootstrap.md)

1. Register **Balances** under the logical ID `balances`, with an initial position immediately before **Balance History**. Declare **Calc:Balances** under the report as an internal sheet dependency with the stable ID `calc-balances` for bootstrap. The helper is part of the report setup and does not add a third workbook sheet shape.
2. On initialization, create the report and helper using the existing managed-sheet lifecycle. After bootstrap installs the source tables, mappings, and source formulas, install the helper formulas and then the report formulas. Apply report formatting to its allocated grid and hide the helper. Sheet placement uses the report's own ranges and ordinary references to the helper. Neither sheet produces Tab Layout entries or column hashes. [Apps Script sheet visibility](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#hideSheet()>)
3. Use a new workbook revision to install the pair. Record both sheet IDs and the revision when setup completes, using the existing initialization record. A run with an unchanged revision follows the existing early return. On an unrelated revision, preserve the report, helper, and existing tab order. Install the report layout only when creating the sheets.

Bootstrap writes only the new sheets' owned ranges for this feature. A name collision with an unrelated sheet surfaces as a setup failure without adopting or overwriting that sheet. Follow existing setup failure reporting if a Sheets service call fails. Successful formula installation means the write calls succeeded. If the owner has yet to install `COLUMN_REF`, Sheets shows its formula error until the dependency is available, as with other consumers of the named function. [Bootstrap implementation](../../src/apps-script/server/SpreadsheetBootstrapEngine.ts) · [Named function setup](0005-tab-layout-tab.md#column_ref-named-function)

The report keeps account names, balances, and calculation inputs inside the owner's workbook. The hidden sheet keeps the workbook's existing sharing permissions. This work needs no new permissions or cloud service. Keep balances and transaction metadata out of logs. The calculation reads the three source tables and writes results in the report and its helper.

## Decisions and validation for review

Review the proposed alphabetical ordering, calendar date display, zero totals for an empty panel, and the report setup boundary. The design assumes participating accounts have one of the existing Classes and that source tables follow their established schemas.

Deploy the implementation and verify it in the owner's spreadsheet using the normal development workflow. Confirm formula expansion and recalculation there, including that transaction history growth changes per-account totals without adding transaction-level rows to Calc:Balances. Do not introduce a synthetic workbook validation step. [Sheets custom function limits](https://developers.google.com/apps-script/guides/sheets/functions#return_values)

- Initialize a blank workbook. Confirm sheet order and visibility, a single helper, no Balances or helper mappings, and unchanged source mappings. Verify repeated initialization at the same revision and preservation of existing sheets on an unrelated revision. Exercise an unrelated sheet name collision.
- Add shown, hidden, closed, and ungrouped accounts. Exercise a first balance of zero, no history, same-day entries with different times, equal timestamps, and a Date Added later than Date. Change an account's name, Group, and Class and confirm its row and subtotals move without changing its selected balance.
- Check current and projected account, group, class, and Net Worth totals using signed asset and liability examples, including a liability credit. Add a future flagged manual transaction for a Plaid account and flag transactions on Manual and CSV accounts. Apply a match and confirm the projected value recalculates after the flag is cleared. Check blank Metadata and metadata with other properties.
- Reorder a mapped source column and perform a supported rename through Tab Layout. Confirm the formulas still follow their sources. Once integrated, verify the report with groups and accounts added and removed, numeric date rendering, and a representative long transaction history within the Apps Script execution limit.
