# Account Register report

**Status** — Proposal for owner review and approval before implementation.

Related issue [#134 — Design an Account Register report](https://github.com/sferguson12/common-cents/issues/134).

## How the register works

Choose a period and one account. The register shows the newest dates first. Select **Oldest first** to read the account's activity in chronological order. Each row shows the balance immediately after its transaction. Changing **Date order** moves the rows with their balances.

For a bounded period, find the oldest matching transaction. Start with the latest **Balance History** entry dated before that transaction. If none qualifies, use the account's **Opening Balance** if its date also predates that transaction. For **All dates**, use the account's opening balance and show transactions after its opening date.

An empty selection of transactions shows **No matching transactions.** When matching transactions need a starting balance and none qualifies, the register shows an error and leaves the table empty.

## Established requirements

- Provide a single **Account Register** tab with two criteria, a time period and one account. Follow the Balance History Tracker's report styling and selection controls. Use the supplied example as a guide to the register's content.
- Place **Time range**, **From** and **To** on the first input row, **Account** on the next and a status line directly above the register.
- Provide a **Date order** dropdown like Transaction Tracker's. It controls how the results are displayed.
- Show **Date**, **Description**, **Category**, **Amount** and **Account Balance** in that order. Leave a missing category blank. Apply the existing positive and negative transaction colors to Amount.
- Define the sources, transaction order, starting balance, running calculation and behavior for empty results and failures.

The owner specified the starting balance rules, including the fallback for bounded periods and the error when neither source qualifies. The layout and calculation details below are proposals for review.

## Proposed layout and controls

Use the Balance History Tracker's green banner, Settings application name, right-aligned Common Cents logo, gold borders, light label backgrounds, green input cells and alternating table rows. Hide gridlines and freeze rows 1–7 so the controls, status and headings remain visible. [Balance History Tracker layout](0125-balance-history-tracker-presentation.md)

| Row      | Placement                                                                                          |
| -------- | -------------------------------------------------------------------------------------------------- |
| 1–2      | Merge A:F on each row for the application name and **Account Register** title.                     |
| 3        | White spacer.                                                                                      |
| 4        | A4:B4 **Time range** and dropdown, C4:D4 **From** and date, E4:F4 **To** and date.                 |
| 5        | A5 **Account**, B5 single-select dropdown. C5 **Date order**, D5 single-select dropdown.           |
| 6        | Merged A6:F6 status line.                                                                          |
| 7        | A7 **Date**, B7:C7 merged **Description**, D7 **Category**, E7 **Amount**, F7 **Account Balance**. |
| 8 onward | One transaction per row. Keep the data cells unmerged.                                             |

Use widths of 100, 300, 110, 150, 110 and 160 pixels for A:F. The Description field starts in B. Leave C empty below its heading. Align dates and text left. Keep amounts and balances numeric, right-aligned and formatted as signed currency with two decimals. Use the tracker date format `m/d/yyyy`. Apply the Transaction Tracker's configured green text for positive amounts and red for negative amounts in E8:E. Zero amounts and all balances use the ordinary text color. [Transaction Tracker formatting](../../src/apps-script/server/TransactionTrackerReportBootstrap.ts) · [Conditional formatting](https://developers.google.com/apps-script/reference/spreadsheet/conditional-format-rule-builder)

Start with blank period and account inputs. Reuse all nine Time range choices and the shared date formulas. **Last 12 months** ends today. Last month, quarter and year use completed calendar periods. This month, quarter and year cover the full current period. **Custom** requires both dates, includes both endpoints and accepts one day. Keep From and To visible and retain their values when switching presets. [Shared date calculations](../../src/apps-script/server/ReportDateRangeFormulas.ts)

Transaction Tracker places **Date order** in G4 with its dropdown in H4, to the right of **To**. The owner specified **Date order** in C5 with its dropdown in D5, directly below **From** and alongside **Account**. Use the same label and input styling. Center the dropdown vertically within D5, like the account and date inputs. Offer **Newest first** (default) and **Oldest first**. Reject other values and treat a cleared selection as **Newest first**. Changing the order alone leaves the criteria, starting balance and status unchanged. [Transaction Tracker controls](../../src/apps-script/server/TransactionTrackerReportBootstrap.ts) · [Date order behavior](0072-transaction-tracker-report.md)

Use the existing **Accounts** sorted label and ID pair. The dropdown shows current names in alphabetical order, with the institution when available, such as `Checking — Example Bank`. Include every named account with an ID, including hidden and closed accounts and those without activity. This keeps the choices independent of the period and allows selection before the first balance is recorded. Use the existing assumption that name and institution together distinguish accounts. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Account identity](0073-transaction-tracker-category-account-filters.md#account-identity-and-labels)

## Sources and order

Use `COLUMN_REF`, the workbook function that finds source columns through the **Tab Layout** mapping. Resolve the account label to its stable internal Account ID once, using exact matching. The same ID connects transactions and balance observations across account renames. [Tab Layout](0005-tab-layout-tab.md) · [XLOOKUP](https://support.google.com/docs/answer/12405947)

| Source          | Logical fields                                                                                   | Purpose                                                 |
| --------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Accounts        | `sortedAccount`, `sortedAccountId`, `accountId`, `class`, `openingBalanceDate`, `openingBalance` | Selector, ID, current Class and account opening balance |
| Transactions    | `accountId`, `date`, `description`, `category`, `amount`                                         | Activity and four displayed transaction fields          |
| Balance History | `accountId`, `date`, `time`, `balance`                                                           | Recorded balance for the selected account               |

Use all dated Transactions rows for the selected ID within the effective period. Include transfers, zero amounts, uncategorized entries and manual entries awaiting matching, including future dates. Display the stored Description and Category as text, preserving blanks. Keep each row, including rows with identical displayed values. Use the original Transactions row number to break ties. The ledger records calendar dates, so transactions on the same day stay in their ledger order in both views. [Transactions](0001-transactions-tab.md) · [Transaction Tracker](0072-transaction-tracker-report.md) · [SORT](https://support.google.com/docs/answer/3093150)

## Running balance

Keep the displayed Amount signed as recorded. For an **Asset**, add Amount to the previous balance. For a **Liability**, subtract Amount so a negative charge increases the amount owed and a positive payment reduces it. A $500 card balance followed by a −$40 charge and a +$100 payment becomes $540 and then $440. Preserve zero and negative balances, including card credits. [Balances conventions](0056-balances-report.md#balance-and-projection-rules)

### Date order and balances

Always calculate balances from oldest to newest, with lower source row numbers first on each date. For **Newest first**, sort the completed rows by Date descending and source row number ascending. For **Oldest first**, display the calculated rows directly. This keeps each balance attached to its transaction and preserves the order of same-day entries. The newest view requires a second sort of the matching rows. [Sheets SORT](https://support.google.com/docs/answer/3093150) · [Sheets SCAN](https://support.google.com/docs/answer/12569094)

For example, start at $500. A June 4 purchase of $40 leaves $460. On June 5, a $100 deposit precedes a $10 purchase in the ledger. Both views show the deposit at $560 followed by the purchase at $550. **Newest first** puts those two rows above the June 4 purchase. **Oldest first** puts them below it.

### Bounded periods

Select the account's transactions from **From** through **To**, inclusive. If none match, show **No matching transactions.** Otherwise use the oldest matching transaction's date to choose a single starting balance.

1. Take the latest Balance History entry for the account with **Date strictly before the oldest matching transaction date**. On the latest qualifying day, take the latest Time, with the first source row winning an exact tie. Date Added plays no role. [Balance History Tracker daily rule](0090-balance-history-tracker-filters.md)
2. If no history entry qualifies, use the account's Opening Balance only if its Opening Balance Date is strictly earlier than the oldest matching transaction. A qualifying history entry takes priority even when the account opening date is more recent.
3. If neither source qualifies, show an error and leave the table empty.

Apply only the displayed transactions. A balance on From or later can qualify if it predates the oldest match. Balances on the oldest matching date or later have no effect. Changing the period can change the oldest match and therefore the starting balance.

For example, select June 3–5. The oldest matching transaction is a −$40 purchase on June 4, followed by a +$100 deposit on June 5. A June 3 history balance of $520 gives running balances of $480 and $580. A June 4 observation is too late. If the June 3 record is absent and there is no earlier history, a June 1 account opening balance of $500 gives $460 and $560. The June 2 deposit of $20 falls outside the period in both cases.

### All dates

Read **Opening Balance** (`openingBalance`) and **Opening Balance Date** (`openingBalanceDate`) from the selected row in Accounts. The amount is a signed numeric dollar value at the end of that calendar day. Use it as the starting balance and include every transaction dated strictly after that day, with no upper limit. This counts each transaction once because the opening balance already includes activity through the opening day. All dates works without any Balance History entries. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Opening balance convention](0060-monthly-statement-reconciliation.md)

For example, with a $500 opening balance on June 1, the same June 2 deposit, June 4 purchase and June 5 deposit produce $520, $480 and $580. A transaction dated June 1 is already reflected in the $500.

If the account has no dated transactions, show **No matching transactions.** With dated activity, both opening fields are needed to determine which transactions follow the opening date. If either field is blank, show the missing opening balance error and leave the table empty. This applies to Paycheck accounts, which are created with both fields blank. [Income source creation](0107-add-income-source.md)

## Calculation and setup

Declare `account-register` alongside the trackers in the workbook manifest and `calc-account-register` as its hidden calculation sheet, **Calc:Account Register**. A dedicated report installer in the workbook setup process applies the shared presentation, merges, formulas, native date and dropdown validation and amount colors. Use the same open-ended validation range for `accounts.sortedAccount` as Categorization Rules. Reject invalid selections. [Report setup](../reporting-tabs.md) · [Validation setup](../../src/apps-script/server/bootstrap/Validations.ts) · [Dropdown validation](https://developers.google.com/apps-script/reference/spreadsheet/data-validation-builder)

**Calc:Account Register** resolves the date range, account, starting balance and status. The visible report reads the status text from the helper.

| Cell  | Calculation                                                                                                                                                                                                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B2    | Criteria state. Check the period, Custom dates and account selection. Return `ready` when all three checks pass.                                                                                                                                                                           |
| B3    | Today's date for the shared presets.                                                                                                                                                                                                                                                       |
| B4:B5 | Effective From and To, using the shared date helper with B2, B3 and the report inputs B4, D4 and F4. Both stay blank for All dates.                                                                                                                                                        |
| B6:B7 | Resolve the account label in report B5 to its Account ID, then look up its current Class by ID.                                                                                                                                                                                            |
| B8:B9 | Starting date and amount. For bounded periods, use B12 to choose the qualifying history pair or the account opening pair. Leave both blank when B12 is blank or neither source qualifies. For All dates, read the opening pair directly from Accounts when the account has dated activity. |
| B10   | Calculation state. Carry forward criteria problems, then check for empty results, missing starting values and unavailable Class in the order below. Return `ready` only for a calculable register.                                                                                         |
| B11   | Final status text. Translate B10 to a message. When B10 is ready, check the report for a result error before showing the starting date.                                                                                                                                                    |
| B12   | Oldest matching transaction date. For bounded periods, take the minimum date for B6 within B4:B5. For All dates, read the opening date directly from Accounts and take the minimum date for B6 strictly after it. Leave blank when there are no matches.                                   |

Calculate B12 independently of B8:B9. For All dates, check for dated account activity before requiring the opening fields. If activity exists and the opening date is missing, leave B12 blank and give the missing opening balance error priority over the empty result.

The merged status line A6:F6 displays B11. The result formula reads B10 and the calculation inputs. B11 alone checks the resulting table, so the status check creates no circular reference.

Use one expanding result formula in A8. Return an empty result unless B10 is ready. Bind mapped columns once per formula. For All dates, filter by dates after B8. For bounded periods, filter by the inclusive B4:B5 limits. Sort the matching rows by Date and source row number, both ascending. Use `SCAN` to accumulate the balance changes from B9. Attach each calculated balance to its row, retaining the source row number until the final display sort. Read D5 directly in the result formula. For **Newest first** or blank, sort the completed rows by descending Date and ascending source row number. Drop the temporary row number and return A:F with an empty third field for the Description space. Skip the filter when the match count is zero. [LET](https://support.google.com/docs/answer/13190535) · [FILTER](https://support.google.com/docs/answer/3093197) · [SCAN](https://support.google.com/docs/answer/12569094)

Allocate seven fixed rows plus the greater of 5,000 rows or the allocated Transactions data rows at initialization. Use open-ended source references. The report recalculates when inputs, transactions, account details or balance records change. The helper scans the ledger to find the earliest match. Sorting and the running calculation depend on the number of displayed transactions.

The installer writes only the new report and calculation sheet during clean initialization. Source tables are read through their existing mappings. The calculations stay inside the owner's spreadsheet and use the workbook's existing sharing permissions. Keep account data and financial values out of logs. Use the existing setup failure path for service errors and sheet name conflicts.

## Status and failures

Use the first applicable state below. The results area clears whenever a required input, starting balance or account class is missing. For bounded periods, check for matching transactions before looking for a starting balance.

| Condition                                                                       | Status text in B11 and report A6                                                                                             |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Source, calculation or expansion error                                          | **Results unavailable. Check the results table and Calc:Account Register.** Keep the underlying error visible.               |
| Time range blank                                                                | **Select a time range.**                                                                                                     |
| Custom dates missing                                                            | **Enter both custom dates.**                                                                                                 |
| Custom dates reversed                                                           | **From must be on or before To.**                                                                                            |
| Account blank or label no longer resolves                                       | **Select an account.**                                                                                                       |
| Bounded period without matches, or All dates without any dated account activity | **No matching transactions.**                                                                                                |
| All dates with dated activity but without an opening balance or date            | **Error: Account opening balance or date is missing.** Show no transaction rows.                                             |
| All dates with a valid opening pair and no later transactions                   | **No matching transactions.**                                                                                                |
| Bounded period with matches but no eligible starting balance                    | **Error: No balance recorded before 6/4/2026.** Use the oldest matching transaction date from B12. Show no transaction rows. |
| Class unavailable                                                               | **Account class unavailable.**                                                                                               |
| Successful All dates calculation                                                | **Account opening balance as of 6/1/2026.** Use the date from B8.                                                            |
| Successful bounded calculation                                                  | **Starting balance from 6/1/2026.** Use the date from B8.                                                                    |

A recorded zero is a valid starting balance. Check for a missing date or amount before a lookup can convert a blank amount to zero. Check for errors before interpreting a blank result. An expansion failure requires more result space.

## Validation considerations

- Compare the banner, date inputs, selector, status and frozen headings with Balance History Tracker. Verify that there are five labeled fields and that the colors match Transaction Tracker for positive, negative and zero amounts.
- Check the Date order label in C5, the vertically centered dropdown in D5 and the matching 110-pixel widths of C and E. Verify **Newest first** on initial load and after clearing Date order. Switch to **Oldest first** and compare the same-day example in both views. Confirm that each transaction keeps its balance, including identical display rows, and that the status and starting balance stay fixed. Change Date order with missing criteria, no matches and a missing starting balance. Check that the same prompts or errors persist.
- Exercise all presets, inclusive Custom boundaries, a single date, missing or reversed dates and a switch between presets and Custom. Clear each criterion after loading results. Switch between accounts with the same name at different institutions and reselect a renamed account.
- Check hidden and closed accounts, accounts without transactions, blank categories, transfer rows, future manual entries, duplicate display values and same-day ordering. Confirm an account change excludes all other accounts' entries.
- Verify the checking and credit card examples, including a zero starting balance and a liability credit. For June 3–5, confirm that a June 3 observation qualifies for a June 4 purchase. Add a June 4 observation and verify it has no effect. Move the first transaction to June 3 and confirm that the June 3 observation no longer qualifies.
- Check a qualifying history entry against a newer account opening balance. Remove qualifying history and verify the opening fallback, including a zero amount. Set the opening date equal to or later than the first transaction and verify the dated error and empty table. Clear either opening field and repeat.
- Select All dates with an opening balance and no history. Confirm that transactions before and on the opening date stay out, later transactions appear through the last dated row, and adding history leaves the register unchanged. Check an explicit zero, missing opening fields and a switch back to a bounded period with no prior history.
- Exercise multiple balance records on one day, equal timestamps, a later Date Added, missing history and an unavailable Class. Select an empty period with no eligible starting balance and confirm that prior rows clear and the status reads **No matching transactions.** Repeat for an account with no dated rows under All dates. Verify recalculation after changing a source amount or adding a balance.
- Check a long register, a blocked expansion and a source formula error. Confirm setup only writes the report and its helper and retains the mapped source fields.
