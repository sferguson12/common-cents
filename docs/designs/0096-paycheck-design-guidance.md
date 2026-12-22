# Paycheck Design Guidance

## Account

- We will create a new account type: Paycheck
- The account class for the Paycheck type will be Payor (which should keep it off the balances and cash flow forecast tabs)
- We will need to add new default categories:
- We will add a new dialog for creating a paycheck called "Add Income Source" under the a new Income submenu (account name required, defaults to 'Paycheck'; and institution required, placeholder text of Employer Name but no actual value; source will be hard-wired to manual, so don't display it at all; Type will be hard-wired to Paycheck, so don't display it; no opening balance date or opening balance)
- The Institution (Source) will be the employer name
- The Account Name will default to Paycheck
- The account # will be optional
- Submitting the "Add Paycheck" dialog will add a row to the Accounts table and add a default set of line items to the Paycheck Setup tab (see below): Pay Period, Period Start, Period End, Pay Date, Gross Pay, Social Security, Medicare, Federal Tax, State Tax, City Tax, 401(k), Medical, Dental, Vision, HSA, FSA, ESPP

## Setup

- We will add a new tab called Paycheck Setup (see below) with the following columns: Source (this is the account institution), Name (the account name above; a separate set of line items and deductions could be set up for a name of "Bonus", for example), Line Item, Category (from the categories tab), Type (Income or Deduction), Value (Number, Date, or Currency), Required (checkbox, default on), Visibility, Tags (optional); these columns will need to be configured in the Tab Layout tab for use by the Paycheck Entry dialog (see below)
- City Tax and ESPP will default Visibility to "hide", the rest default to "show"
- Pay Period will be Value = Number
- Period Start, Period End, Pay Date will be Value = Date
- The remaining line items will be Value = Currency
- The following categories will be added as Group Income, Type Income: Gross Pay, Net Pay
- The following categories will be added as Group Taxes, Type Expense: Social Security, Medicare, Federal Tax, State Tax, City Tax
- The following categories wlil be added as Group Benefits, Type Expense: Medical, Dental, Vision, FSA, ESPP
- The following categories will be added as Group Financial, Type Transfer: 401(k), HSA
- These categories will coexist with the existing Paycheck category, for users who might only want to track net pay deposits and ignore line item tracking
- These categories will coexist with the existing Taxes category
- The user may edit the Paycheck Configuration as needed; we now have enough information to allow paycheck entry

## Paycheck Entry

- We will create a new paycheck entry dialog invoked by "Enter Paycheck" on the new Income Source submenu (placed above Add Income Source)
- This dialog wlil allow selection of one of the Paycheck accounts. Once one is selected, we will present a dialog with a banded table that permits entry of each of the rows in the Paycheck Configuration marked "Visibility = Show"
- Each line item will be entered with a positive number, but line items configured as "Deduction" will be formatted in parentheses using our "red" color for negative values from the transactions tab; Income line items will be styled using the "green" color for positive numbers from the transactions tab
- The user does not have to type the parentheses for negative values or a preceding negative sign for line items that are deductions, but if they do, either should be tolerated and converted to the appropriate parenthetical format
- The top of the table should show a live updated "Net Pay" line item that is computed from the rest of the table as each line item is entered -- it can be shown in a text input box that is disabled for entry for consistency of formatting
- Once the user clicks Submit, the dialog will first check for all required inputs and then add Manual transactions to the Transactions tab using our shared function for doing so. It should be able to insert them all as one group, using the order of configuration in the Paycheck Setup tab for the matching Source.
- Each line will have the formatted description "{Source} - {Line Item}"
- Each line item will copy the associated category and tags from the Paycheck Setup tab for the matching source and line item
- Each line will use the Pay Date as the date (and determining Month and Week), and the current date as Date Added
- The line item for computed net pay will be added as "{Source} - {Net Pay}"
- Each line item will use the Paycheck Source as the Institution and the Paycheck Name as the Account
