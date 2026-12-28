# Account Register report

**Status** — Proposal for owner review and approval before implementation.

Related issue [#134 — Design an Account Register report](https://github.com/sferguson12/common-cents/issues/134).

## How the register works

Choose a period and one account. The register shows that account's transactions from oldest to newest. Each row shows the balance immediately after its transaction. For example, a checking account with $500 just before a $40 withdrawal shows $460 on that row. A $100 deposit on the next row brings the balance to $560.

For a bounded period, start with the latest balance in **Balance History** strictly before From. For **All dates**, start with the account's **Opening Balance** and show transactions after its **Opening Balance Date**. If the required starting balance is missing, the status line shows an error and the register stays empty.

## Established requirements

- Provide a single **Account Register** tab with two criteria, a time period and one account. Follow the Balance History Tracker's report styling and selection controls. Use the supplied example as a guide to the register's content.
- Place **Time range**, **From** and **To** on the first input row, **Account** on the next and a status line directly above the register.
- Show **Date**, **Description**, **Category**, **Amount** and **Account Balance** in that order. Leave a missing category blank. Apply the existing positive and negative transaction colors to Amount.
- Define the sources, transaction order, starting balance, running calculation and behavior for empty results and failures.

The owner specified the starting balance source for each period and the error behavior for missing prior history. The layout and calculation details below are proposals for review.

## Proposed layout and controls

Use the Balance History Tracker's green banner, Settings application name, right-aligned Common Cents logo, gold borders, light label backgrounds, green input cells and alternating table rows. Hide gridlines and freeze rows 1–7 so the controls, status and headings remain visible. [Balance History Tracker layout](0125-balance-history-tracker-presentation.md)

| Row      | Placement                                                                                          |
| -------- | -------------------------------------------------------------------------------------------------- |
| 1–2      | Merge A:F on each row for the application name and **Account Register** title.                     |
| 3        | White spacer.                                                                                      |
| 4        | A4:B4 **Time range** and dropdown, C4:D4 **From** and date, E4:F4 **To** and date.                 |
| 5        | A5 **Account**, B5 single-select dropdown.                                                         |
| 6        | Merged A6:F6 status line.                                                                          |
| 7        | A7 **Date**, B7:C7 merged **Description**, D7 **Category**, E7 **Amount**, F7 **Account Balance**. |
| 8 onward | One transaction per row. Keep the data cells unmerged.                                             |

Use widths of 100, 300, 80, 150, 110 and 160 pixels for A:F. The Description field starts in B. Leave C empty below its heading. Align dates and text left. Keep amounts and balances numeric, right-aligned and formatted as signed currency with two decimals. Use the tracker date format `m/d/yyyy`. Apply the Transaction Tracker's configured green text for positive amounts and red for negative amounts in E8:E. Zero amounts and all balances use the ordinary text color. [Transaction Tracker formatting](../../src/apps-script/server/TransactionTrackerReportBootstrap.ts) · [Conditional formatting](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder)

Start with blank controls. Reuse all nine Time range choices and the shared date formulas. **Last 12 months** ends today. Last month, quarter and year use completed calendar periods. This month, quarter and year cover the full current period. **Custom** requires both dates, includes both endpoints and accepts one day. Keep From and To visible and retain their values when switching presets. [Shared date calculations](../../src/apps-script/server/ReportDateRangeFormulas.ts)

Use the existing **Accounts** sorted label and ID pair. The dropdown shows current names in alphabetical order, with the institution when available, such as `Checking — Example Bank`. Include every named account with an ID, including hidden and closed accounts and those without activity. This keeps the choices independent of the period and allows selection before the first balance is recorded. Use the existing assumption that name and institution together distinguish accounts. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Account identity](0073-transaction-tracker-category-account-filters.md#account-identity-and-labels)

## Sources and order

Use `COLUMN_REF`, the workbook function that finds source columns through the **Tab Layout** mapping. Resolve the account label to its stable internal Account ID once, using exact matching. The same ID connects transactions and balance observations across account renames. [Tab Layout](0005-tab-layout-tab.md) · [XLOOKUP](https://support.google.com/docs/answer/12405947)

| Source          | Logical fields                                                                                   | Purpose                                                        |
| --------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Accounts        | `sortedAccount`, `sortedAccountId`, `accountId`, `class`, `openingBalanceDate`, `openingBalance` | Selector, ID, current Class and starting balance for All dates |
| Transactions    | `accountId`, `date`, `description`, `category`, `amount`                                         | Activity and four displayed transaction fields                 |
| Balance History | `accountId`, `date`, `time`, `balance`                                                           | Recorded balance for the selected account                      |

Use all dated Transactions rows for the selected ID within the effective period. Include transfers, zero amounts, uncategorized entries and manual entries awaiting matching, including future dates. Display the stored Description and Category as text, preserving blanks. Keep each row, including rows with identical displayed values. Sort by transaction Date ascending, then by original Transactions row number ascending, as in Transaction Tracker. The ledger records calendar dates, so the second key gives a repeatable order within each day. [Transactions](0001-transactions-tab.md) · [Transaction Tracker](0072-transaction-tracker-report.md) · [SORT](https://support.google.com/docs/answer/3093150)

## Running balance

Keep the displayed Amount signed as recorded. For an **Asset**, add Amount to the previous balance. For a **Liability**, subtract Amount so a negative charge increases the amount owed and a positive payment reduces it. A $500 card balance followed by a −$40 charge and a +$100 payment becomes $540 and then $440. Preserve zero and negative balances, including card credits. [Balances conventions](0056-balances-report.md#balance-and-projection-rules)

### Bounded periods

Use the effective **From** date for the selected period, even when the first matching transaction occurs later. Find the selected account's latest Balance History row with **Date strictly before From**. On that date, take the latest Time, with the first source row winning an exact tie. Use the Balance from that one row as the starting value. Date Added plays no role. [Balance History Tracker daily rule](0090-balance-history-tracker-filters.md)

Apply only the transactions on or after From and on or before To. If the opening balance predates the period by several days, activity between that observation and From stays outside the calculation. Observations on From or later have no effect on the register. A change to From can select a different opening balance, so the same transaction can show a different balance in overlapping periods.

For example, select June 3–5. The latest prior balance is $500 on June 1. A June 2 deposit of $20 falls outside the period. The first displayed transaction is a −$40 purchase on June 4, so its balance is $460. A +$100 deposit on June 5 brings the balance to $560. A June 3 or June 4 balance entry leaves those results unchanged. If June 3 is the first recorded balance, the report shows the missing balance error.

### All dates

Read **Opening Balance** (`openingBalance`) and **Opening Balance Date** (`openingBalanceDate`) from the selected row in Accounts. The amount is a signed numeric dollar value at the end of that calendar day. Use it as the starting balance and include every transaction dated strictly after that day, with no upper limit. This counts each transaction once because the opening balance already includes activity through the opening day. All dates works without any Balance History entries. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Opening balance convention](0060-monthly-statement-reconciliation.md)

For example, with a $500 opening balance on June 1, the same June 2 deposit, June 4 purchase and June 5 deposit produce $520, $480 and $580. A transaction dated June 1 is already reflected in the $500.

If either opening field is blank, show the missing opening balance error and leave the table empty. This applies to Paycheck accounts, which are created with both fields blank. [Income source creation](0107-add-income-source.md)

## Calculation and setup

Declare `account-register` alongside the trackers in the workbook manifest and `calc-account-register` as its hidden calculation sheet, **Calc:Account Register**. A dedicated report installer in the workbook setup process applies the shared presentation, merges, formulas, native date and dropdown validation and amount colors. Use the same open-ended validation range for `accounts.sortedAccount` as Categorization Rules. Reject invalid selections. [Report setup](../reporting-tabs.md) · [Validation setup](../../src/apps-script/server/bootstrap/Validations.ts) · [Dropdown validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

**Calc:Account Register** resolves the date range, account, starting balance and status. The visible report reads the status text from the helper.

| Cell  | Calculation                                                                                                                                                                                                                                                    |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B2    | Criteria state. Check the period, Custom dates and account selection. Return `ready` when all three checks pass.                                                                                                                                               |
| B3    | Today's date for the shared presets.                                                                                                                                                                                                                           |
| B4:B5 | Effective From and To, using the shared date helper with B2, B3 and the report inputs B4, D4 and F4. Both stay blank for All dates.                                                                                                                            |
| B6:B7 | Resolve the account label in report B5 to its Account ID, then look up its current Class by ID.                                                                                                                                                                |
| B8:B9 | For ready criteria, return the starting date in B8 and the starting amount in B9. For All dates, read both from Accounts. For bounded periods, take both from the single qualifying Balance History row. Leave both blank if the required pair is unavailable. |
| B10   | Calculation state. Carry forward any criteria problem, then check the required starting balance and Class. Return `ready` only when the report can calculate balances.                                                                                         |
| B11   | Final status text. Use B10 for criteria or calculation messages. When B10 is ready, inspect the report's results for an error or an empty table.                                                                                                               |

The merged status line A6:F6 displays B11. The result formula reads B10 and the calculation inputs. B11 alone checks the resulting table, so the status check creates no circular reference.

Use one expanding result formula in A8. Return an empty result unless B10 is ready. Bind mapped columns once per formula. For All dates, filter by dates after B8. For bounded periods, filter by the inclusive B4:B5 limits. Sort only the matching rows. Use `SCAN` to accumulate the ordered balance changes from the starting balance in B9. It returns one balance per transaction, beginning with the first transaction's effect. Return the results across A:F with an empty third field for the Description space. Skip the filter when the match count is zero. [LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197) · [SCAN](https://support.google.com/docs/answer/12569094)

Allocate seven fixed rows plus the greater of 5,000 rows or the allocated Transactions data rows at initialization. Use open-ended source references. The report recalculates when inputs, transactions, account details or balance records change. A larger ledger increases the work to calculate the starting balance, while sorting and the running calculation depend on the number of displayed transactions.

The installer writes only the new report and calculation sheet during clean initialization. Source tables are read through their existing mappings. The calculations stay inside the owner's spreadsheet and use the workbook's existing sharing permissions. Keep account data and financial values out of logs. Use the existing setup failure path for service errors and sheet name conflicts.

## Status and failures

Use the first applicable state below. The results area clears whenever a required input, starting balance or account class is missing. Check for the required starting balance before deciding whether the period has transactions.

| Condition                                          | Status text in B11 and report A6                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Source, calculation or expansion error             | **Results unavailable. Check the results table and Calc:Account Register.** Keep the underlying error visible. |
| Time range blank                                   | **Select a time range.**                                                                                       |
| Custom dates missing                               | **Enter both custom dates.**                                                                                   |
| Custom dates reversed                              | **From must be on or before To.**                                                                              |
| Account blank or label no longer resolves          | **Select an account.**                                                                                         |
| All dates without an opening balance or date       | **Error: Account opening balance or date is missing.** Show no transaction rows.                               |
| Bounded period without a balance dated before From | **Error: No balance recorded before 6/3/2026.** Substitute the actual From date. Show no transaction rows.     |
| Class unavailable                                  | **Account class unavailable.**                                                                                 |
| Valid starting balance and no matching rows        | **No matching transactions.**                                                                                  |
| Successful All dates calculation                   | **Account opening balance as of 6/1/2026.** Use the date from B8.                                              |
| Successful bounded calculation                     | **Starting balance from 6/1/2026.** Use the date from B8.                                                      |

A recorded zero is a valid starting balance. Check for a missing date or amount before a lookup can convert a blank amount to zero. Check for errors before interpreting a blank result. An expansion failure requires more result space.

## Validation considerations

- Compare the banner, date inputs, selector, status and frozen headings with Balance History Tracker. Verify that there are five labeled fields and that the colors match Transaction Tracker for positive, negative and zero amounts.
- Exercise all presets, inclusive Custom boundaries, a single date, missing or reversed dates and a switch between presets and Custom. Clear each criterion after loading results. Switch between accounts with the same name at different institutions and reselect a renamed account.
- Check hidden and closed accounts, accounts without transactions, blank categories, transfer rows, future manual entries, duplicate display values and same-day ordering. Confirm an account change excludes all other accounts' entries.
- Verify the checking and credit card examples, including a zero starting balance and a liability credit. Verify the June example, including the excluded June 2 deposit. Add observations on From, between From and the first transaction, and after To. Confirm that only a new qualifying prior balance changes the starting value.
- Select All dates with an opening balance and no history. Confirm that transactions before and on the opening date stay out, later transactions appear through the last dated row, and adding history leaves the register unchanged. Check an explicit zero, missing opening fields and a switch back to a bounded period with no prior history.
- Exercise multiple balance records on one day, equal timestamps, a later Date Added, missing history and an unavailable Class. Confirm that a missing prior balance clears all rows and shows the dated error even when there are no transactions. Verify recalculation after changing a source amount or adding a balance.
- Check a long register, a blocked expansion and a source formula error. Confirm setup only writes the report and its helper and retains the mapped source fields.
