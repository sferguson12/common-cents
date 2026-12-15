# Manual balance updates

**Status** — Proposal requiring human review and approval before implementation.

[Issue #52 — Add a dialog for manual balance updates](https://github.com/sferguson12/common-cents/issues/52)

## Summary and scope

The owner opens **Common Cents → Update Balance…** in Google Sheets and selects a Manual or CSV account. The dialog shows that account's details. The owner enters a date and balance, then submits. Google Apps Script, the code attached to the spreadsheet, looks up the selected account and inserts one new row in **Balance History** at the position for the entered date. Each row keeps a copy of the account details at submission time. [Balance History design](0047-balance-history-tab.md)

## Established requirements

- Offer accounts with Visibility `Show` and Source `Manual` or `CSV`, ordered by account name. Closed accounts are eligible under the same criteria. Selecting an account fills the read-only Account, Account #, Institution, Class, and Type fields. Only account selection, Date, and Balance accept input.
- Allow today's date and earlier dates for manual balances. Use the workbook's time zone to determine today.
- Store the entered date in the Balance History Date field, which is column A in the default sheet. Store midnight (`12:00 AM`) in Time and the current date at submission in Date Added. Left align the Time column.
- Insert a new entry into history that is already sorted newest to oldest by Date. Apply the project's dialog styling to the layout shown in the issue. [Issue #52 and supplied example](https://github.com/sferguson12/common-cents/issues/52)
- Use `Account Name (Account Number) - Institution` for the Update Balance account selector. Omit the parentheses and their contents when Account # is blank. Omit the ` - Institution` suffix when Institution is blank.
- Formatted account labels are unique. No two accounts share the same Name, Account #, and Institution.

## Proposed dialog

Use the same Apps Script modal and initialization prompt as **Add Transaction…**. Lay out the account selector first, then the five account details as labeled text, then the Date and Balance inputs. Use the shared Common Cents styles, a standard date picker, a dollar prefix for Balance, and **Update Balance** and **Close** actions. Start with no account selected, the workbook's current date, and a blank Balance so zero requires an intentional entry. [Source layout](../source-layout.md) · [Apps Script dialogs](https://developers.google.com/apps-script/guides/dialogs)

Before showing the dialog, the **Update Balance…** menu handler computes today's date in the workbook's time zone and passes it to the HTML template. The rendered Date input has that date as its value and maximum, so the picker is ready when the dialog becomes visible. [Apps Script HTML templates](https://developers.google.com/apps-script/guides/html/templates) · [HTML date input limits](<https://html.spec.whatwg.org/multipage/input.html#date-state-(type=date)>)

Load eligible accounts and their display fields in the background after opening. Include Accounts rows with Visibility `Show` and Source `Manual` or `CSV`. Closed Date determines the Account Status recorded in history. Sort by Name and use the stable Account ID as the selector value. Show missing account details as blank in the read-only detail block.

Disable submission while loading or saving. If the list is empty, show that there are no visible Manual or CSV accounts and leave the action disabled. If loading fails, show the error and let the owner close the dialog. Selection updates the detail block immediately from the loaded options. After a successful save, keep the dialog open and show “Balance recorded.” Clear the selected account, its detail block, and Balance. Reset Date and its maximum selectable value to today's date in the workbook's time zone. Closing before submitting leaves the workbook untouched.

### Account selector label

Apps Script formats the label from the Accounts fields when it builds the dialog options. For example, show `Checking (0042) - Community Credit Union` with both optional fields, `Checking (0042)` with only Account #, `Checking - Community Credit Union` with only Institution, and `Checking` with neither. Use the stored Account # as text to preserve masking and leading zeroes. The shared formatter and its adoption in existing dialogs and the **CSV Imports** sheet belong to [issue #53](https://github.com/sferguson12/common-cents/issues/53).

## Dialog and Apps Script contract

The dialog uses `google.script.run`, the Apps Script interface for calling server functions from an HTML dialog. The account options call returns `{ today: string, accounts: AccountOption[] }`, where each `AccountOption` has string fields `accountId`, `label`, `name`, `accountNumber`, `institution`, `class`, and `type`. Use the returned `today` to refresh the date picker's maximum while preserving a valid date already selected. Send dates as calendar strings in `YYYY-MM-DD` form. This matches the date picker's value for ordinary four-digit years and avoids passing JavaScript `Date` objects, which the interface does not accept. [HTML date input](<https://html.spec.whatwg.org/multipage/input.html#date-state-(type=date)>) · [Apps Script dialog communication](https://developers.google.com/apps-script/guides/html/communication)

The submit call accepts `{ accountId: string, date: string, balance: string }`. Capture the submission time when Apps Script starts handling the call and derive today's calendar date in the workbook's time zone. Validate a selected ID, a real calendar date, and a complete, finite decimal balance. Reject impossible dates such as February 30 and dates later than the workbook's current date before writing to Balance History. Use the same submission day for Date Added. Accept positive, negative, and zero dollar amounts and preserve the entered sign for every account class. A blank amount or a value such as `12abc` is an input error. Look up the ID in Accounts, apply the same Visibility and Source criteria as the selector, and take the account details from that row.

Use the existing Balance History result for the write. On success, the submit call returns `{ status: "created", message: string, id: string, today: string }`. `id` is the new Balance ID and `today` is the `YYYY-MM-DD` calendar date at completion in the workbook's time zone. Set the date picker's value and maximum to `today`, including when the workbook day has changed since the dialog opened.

`failed` returns a message when input validation, account lookup, or other preparation fails before insertion. Keep the entered values visible so the owner can correct them. If Sheets reports an error once insertion starts, return `uncertain` and ask the owner to check Balance History for a completed or incomplete row before resubmitting. Use the same guidance when the browser receives a call failure with no save result. The dialog never retries a write automatically.

## Balance History write

Extend the existing Balance History writer's `manual` input to take the validated balance date in addition to the account ID and numeric balance. Keep the `plaid` input's retrieval timestamp contract. Issue #52 changes the earlier assumption in the Balance History design that a single submission timestamp supplies all three manual date and time fields. [Balance History writer](../../src/apps-script/server/BalanceHistory.ts)

| Field                                                    | Manual entry value                                                                                                                                   |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Date                                                     | The entered calendar day as a Sheets date number. Convert directly from the calendar parts so a time zone conversion cannot change the selected day. |
| Time                                                     | `0` as a fraction of a day, displayed as `12:00 AM`.                                                                                                 |
| Date Added                                               | The local calendar date of the server's submission time in the spreadsheet's time zone, even if the dialog was opened on a different day.            |
| Month and Week                                           | The first day of the entered date's month and the Sunday on or before the entered date.                                                              |
| Account, Account #, Account ID, Institution, Class, Type | The account's values at submission. Copy the evaluated Class from Accounts.                                                                          |
| Account Status                                           | `Active` if the account's Closed Date is blank, otherwise `Closed`.                                                                                  |
| Balance and Balance ID                                   | The parsed numeric balance and a fresh generated ID.                                                                                                 |

For example, a balance entered for December 10 and submitted on December 15 has Date `12/10`, Time `12:00 AM`, and Date Added `12/15`. Its position is determined by December 10. Date and Time use numeric spreadsheet values. Keep the `h:mm AM/PM` format and set Time to left alignment in the tab definition. New rows inherit that alignment. This updates the Time presentation specified in the original Balance History design. [Balance History design](0047-balance-history-tab.md) · [Balance History tab definition](../../src/apps-script/server/config/tabs/balance-history-definition.json) · [Spreadsheet time zone](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet#getSpreadsheetTimeZone()>) · [Sheets date and time values](https://developers.google.com/workspace/sheets/api/guides/formats#about_date_and_time_values)

### Placement and write boundary

Scan below the header for the first row with an older Date or with the same Date and a Time at or before the new entry's Time. Insert before that row. An older Date is sufficient for placement regardless of its Time. This preserves the date order and keeps the history writer's existing Time comparison for ties. When history is sorted by both fields, a new midnight entry goes after later times on that day and before any existing midnight entries. If no row matches, insert after the last dated entry, or at row 2 when history is empty. Existing rows keep their relative order.

Use **Tab Layout**, the workbook's mapping of field names to actual columns, for both Accounts and Balance History. Resolve `balance-history.date` through that map. Insert one full sheet row, carry over the existing history cell formats, and write only the 14 mapped fields of the new row. Shifting the whole row preserves any existing owner cells alongside the history fields. Use the existing literal text writer for copied values so a leading `=` in an account field stays text. Successful Sheets service calls complete the operation. [Tab Layout design](0005-tab-layout-tab.md) · [Sheets row insertion](<https://developers.google.com/apps-script/reference/spreadsheet/sheet#insertRowsBefore(Integer,Integer)>) · [Sheets cell writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValue(Object)>)

## Approved design decisions

- **Reuse the history writer.** Update Balance is the writer's first application caller. Limit changes to the behavior required for manual entry and evaluate refactoring when Plaid balance history is addressed.
- **Load the display fields with the options.** One read supplies the five display fields for each eligible account, so selection changes update the details immediately. The submit lookup supplies the values written to history.
- **Restore the dialog defaults after a successful save.** Open **Common Cents → Update Balance…** with no account selected, Date set to today in the workbook's time zone, and Balance blank. A successful save leaves the dialog open and restores those defaults.

## Data ownership

Account details and balances stay in the owner's workbook and its Apps Script dialog under the existing spreadsheet and dialog permissions. Selector labels include the stored Account # when present. Render labels and details as text and omit account numbers and balances from diagnostic messages and logs. This flow uses the workbook's current currency display and requires only the existing bound script. [Apps Script manifest](../../appsscript.json)

## Validation for implementation

- Verify menu access, initialization guidance, name sorting, and selection of visible Manual and CSV accounts, including accounts with a Closed Date. Confirm hidden and Plaid accounts are excluded, and that varying or blank account details render correctly when selection changes. Save a balance for an eligible closed account and verify the row has Account Status `Closed`.
- Verify the Update Balance selector label with and without Account # and Institution, including a leading-zero or masked Account #. Confirm selecting the label submits the corresponding Account ID.
- Delay the account options response and verify that Date already shows the workbook's current date and has that date as its maximum. Select an earlier date while the request is pending and confirm the response preserves the selection. Verify account selection changes display the loaded details without another server call.
- Verify the initial account and Balance fields are blank, then save a balance for an earlier date. Confirm the dialog remains open, shows success, clears the selected account, details, and Balance, and resets Date to today in the workbook's time zone.
- Verify that the picker allows today and earlier dates and disables later dates. Submit tomorrow's date directly to Apps Script and confirm it rejects the request without inserting a row. Exercise both boundaries with a browser time zone different from the workbook's time zone.
- Open the dialog before midnight in the workbook's time zone and submit after midnight. Verify the selected date determines Date, Month, Week, and placement, while Date Added uses the day of submission and Time is numeric midnight. Verify the dialog resets Date and the picker's maximum to the new day.
- Save in an empty history, above the newest date, between dates, after the oldest date, and on a date that already has both a midnight and a later entry. Confirm one new row per successful submission, preserved order and owner cells, and correct placement through Tab Layout mappings.
- Verify that the Balance History setup applies left alignment to the Time column and that a newly inserted row displays `12:00 AM` left aligned.
- Verify signed and zero balances, missing fields, invalid dates and amounts, and an account whose Source no longer qualifies at submission. Confirm that preparation failures leave history untouched and a Sheets write failure reports uncertainty without retrying. Verify existing Plaid retrieval-time ordering in the shared writer.
