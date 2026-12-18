# Create an account from the Plaid mapping dialog

**Status** — Proposal requiring human review and approval before implementation.

[GitHub issue #63 — Create a Plaid-sourced account from the account-mapping dialog](https://github.com/sferguson12/common-cents/issues/63)

## How it works

1. Open **Common Cents → Map Plaid Accounts…** and select a connected institution. The dialog displays the Plaid accounts it already knows about from the saved connection.
2. For any unmapped Plaid account, choose an existing Common Cents account or select **Create Account**. The action is available even when there are existing accounts available to map. The owner decides whether to add a new account.
3. **Create Account** opens an account creation form within the mapping dialog. It identifies the selected Plaid account and starts with its name, masked account number, and institution. The owner can edit those descriptive fields, choose a Common Cents account type, and enter the opening balance and date. The source is fixed to `Plaid`.
4. Select **Create and Map Account** to save the new Accounts row with its Plaid mapping already populated. The dialog returns to the same institution's account list and shows the selected Plaid account as mapped to the new Common Cents account. The owner can continue mapping other accounts.

Canceling the form returns to the account list without creating an account or mapping it. The application never decides whether the owner needs an account.

## Requirements and scope

Issue #63 requires an explicit account creation action within the Plaid mapping workflow, support for creating an account with source `Plaid`, and preservation of the existing Manual and CSV account creation options. The action belongs to an unmapped Plaid account because the existing mapping design establishes a single Common Cents association for that provider account.

These established account rules also apply to the new creation flow.

- Each account has a stable, generated internal Account ID. Duplicate account names are allowed. Account creation appends to Accounts without sorting or overwriting existing user data. [Accounts design](0002-accounts-tab.md) · [Manual creation design](0018-manual-account-creation.md)
- The owner selects a type from the workbook's **Account Types** sheet. Accounts calculates `Class` from the chosen type. Plaid's own account type is stored separately in `Source Account Type`. [Account types design](0039-account-types.md)
- The opening balance and its date are required when creating an account. They establish the starting point for statement reconciliation. [Statement reconciliation design](0060-monthly-statement-reconciliation.md)
- Accounts holds the association between Common Cents and Plaid. The provider connection ID is the Plaid Item ID, which identifies a connection to an institution. The provider account ID identifies an account within that Item. Existing mappings cannot be replaced by the creation action. [Plaid mapping design](0032-discover-and-map-plaid-accounts.md)
- Account creation succeeds when all required writes and the flush succeed. On failure, give the owner a concise error message identifying the affected Accounts row if account values may have been written.

This proposal extends the existing HTML dialog and the Apps Script server functions bound to the workbook. Account creation records the opening balance in Accounts. Importing transactions, recording balance snapshots, and reconciling statements remain separate owner actions.

## Account creation within Map Plaid Accounts

Maintain the current display of mapped accounts. For each unmapped account, retain the existing account selector and **Save mapping** when there are available mapping targets, and add **Create Account** independently of the selector. When no existing account is available, direct the owner to the creation action within the dialog. When an institution has no discovered Plaid accounts, retain its empty state.

Show one creation form at a time in the existing modal dialog, retaining the selected institution and Plaid account. Display the provider account label, including its mask, type, and subtype when available, so the owner knows which account will receive the mapping. Use the Add Account dialog's field conventions.

| Field                | Initial value and behavior                                                                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account name         | The selected Plaid account's `name`. Editable, required, trimmed on save.                                                                                        |
| Account number       | The selected account's `mask` as returned by Plaid, or blank when absent. Editable, optional text, stored as entered. For example, `0000` retains leading zeros. |
| Institution          | The selected Item's institution name, or blank when absent. Editable, optional text, trimmed on save.                                                            |
| Source               | Read-only `Plaid`.                                                                                                                                               |
| Type                 | The existing required selector populated from Account Types, with no initial selection.                                                                          |
| Opening balance date | Required calendar date, initially blank. It represents the end of the chosen day and cannot be later than today in the workbook's time zone.                     |
| Opening balance      | Required signed USD amount, initially blank. Zero is valid and credit card debt uses a positive balance. Truncate excess decimal places toward zero.             |

Plaid supplies `mask` as a short account display identifier that may be absent and may be shared by multiple accounts. Use it as descriptive text. The selected Item and account IDs remain the mapping identity. [Plaid Accounts API](https://plaid.com/docs/api/accounts/#accountsget)

Load the type options through the existing `getAccountTypes()` Apps Script function when the form opens. An empty list or failed request disables submission and gives the owner the option to return to the account list. Obtain today's date in the spreadsheet time zone, as the existing Add Account dialog does. Apply the same required field and decimal entry behavior, including the opening balance explanation. The owner chooses the Common Cents type using the displayed Plaid type and subtype as context. Accounts computes Class using the catalog lookup.

**Create and Map Account** is the explicit confirmation to save both the new account and its association. Disable submission, Cancel, and navigation while the save is pending. After success, discard the form and update the loaded account list using the returned Common Cents account identity and labels. The new account is already mapped, so it is excluded from the available existing-account choices. The other Plaid accounts and mapping choices remain available. On failure, retain the form values, display the error message, and reenable the controls so the owner can address the problem or leave the dialog.

Relevant existing client and server components are [PlaidAccountMapping](../../src/apps-script/client/dialogs/PlaidAccountMapping/PlaidAccountMapping.ts), [AccountCreation dialog](../../src/apps-script/client/dialogs/AccountCreation/AccountCreation.ts), [PlaidAccountMapping server](../../src/apps-script/server/PlaidAccountMapping.ts), and [AccountCreation server](../../src/apps-script/server/AccountCreation.ts).

## Creation and mapping contract

Add an Apps Script entry point `createPlaidAccount` called through `google.script.run`, the asynchronous interface that spreadsheet dialogs use to call their server functions. The request contains the owner-entered account fields and the selected provider identifiers and type from the dialog's loaded data. The following TypeScript shapes define the proposed contract. [Apps Script HTML communication](https://developers.google.com/apps-script/guides/html/communication)

```ts
type PlaidAccountCreationInput = {
  name: string;
  accountNumber: string;
  institution: string;
  type: string;
  openingBalanceDate: string;
  openingBalance: string;
  itemId: string;
  plaidAccountId: string;
  plaidAccountType: string;
};

type PlaidAccountCreationResult =
  | {
      status: "created";
      message: string;
      account: { id: string; name: string; institution: string };
    }
  | { status: "failed"; message: string };
```

The opening date is a `YYYY-MM-DD` string and the balance is the decimal input string. Empty optional descriptive fields are empty strings. The dialog takes `itemId`, `plaidAccountId`, and `plaidAccountType` from its selected Item and Plaid account. The owner cannot edit these mapping fields in the form. Apps Script sets the source to `Plaid` as part of the creation operation.

Keep `createManualAccount` as the entry point for the existing Add Account dialog. It continues to require `Manual` or `CSV` and has no provider fields. Reuse the existing account creation server logic for validation of common fields, type lookup, row selection and preparation, account ID generation, and writing account values. Share the existing mapping check and source-field write between the two Plaid mapping operations where appropriate.

## Spreadsheet writes

Use the existing Accounts and Account Types schemas and **Tab Layout**, the workbook registry of logical tab and column identifiers. Account creation and mapping run in one server invocation using the following sequence.

1. Apply the existing account creation validation, including the account type lookup and opening balance rules. Require a nonblank Plaid Item ID, account ID, and provider type. Preserve the exact external identifier strings.
2. Resolve the existing account creation columns and all four Plaid source columns through Tab Layout. Use the existing mapping lookup to determine whether an Accounts row already associates the selected Item and account with source `Plaid`. If it does, return a failure directing the owner to reopen the mapping dialog. This preserves the existing association and prevents creating another association for the same provider account. Require the four resolved source columns to be adjacent and ordered as defined below, protecting other columns during the grouped write. Complete these checks before inserting a row or writing data.
3. Select the next account row using the existing append rule. Append after the last row with values or formulas outside Class, including partially entered accounts and unrelated owner content. Add a physical row if needed. Prepare the Type text format and catalog validation, and install the Class formula if the Class cell is empty and has no formula. Preserve existing formulas.
4. Generate the new Common Cents Account ID with the existing UUID generator. Write the normal account fields through their logical mappings, including the owner's descriptive fields and chosen Type, the native Sheets opening date and numeric amount, `Visibility = Show`, and `Date Added` as the current workbook-local date. Then write the four source fields together to the mapped contiguous range on the new row using one `setValues` call.
5. Call `SpreadsheetApp.flush()` once, following the current account creation and mapping success boundary. Successful writes and flush complete the operation. Return `created` with the generated Account ID and the normalized name and institution used for the row. [Apps Script flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>)

| Header               | Logical column ID    | Value                           |
| -------------------- | -------------------- | ------------------------------- |
| Source               | `source`             | `Plaid`                         |
| Source Connection ID | `sourceConnectionId` | Selected Plaid Item ID          |
| Source Account ID    | `sourceAccountId`    | Selected Plaid account ID       |
| Source Account Type  | `sourceAccountType`  | Selected Plaid account's `type` |

Use the existing literal text convention for strings in all these writes, including provider labels, masks, IDs, and types. Apps Script treats a string beginning with `=` as a formula unless escaped. Write only the fields belonging to account creation and the association, preserving unrelated cells. The provider type is the top-level Plaid type, such as `depository`, even when the owner chooses `Checking` as the Common Cents type. The existing Class formula calculates `Asset` from the latter. [Accounts definition](../../src/apps-script/server/config/tabs/accounts-definition.json) · [Apps Script range writes](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>)

Return `failed` for any error in the operation. Validation and preparation errors give the owner a concise explanation of the problem.

If a write or the flush fails, completed writes may leave an incomplete account row. Use the same simple message for either failure, such as “Account creation failed, please review row 12 in Accounts.” Leave the row for the owner to review.

If the dialog's server request fails without a result, display “Account creation failed, please review the Accounts tab.” [Apps Script failure handlers](https://developers.google.com/apps-script/guides/html/communication#failure_handlers)

## Decisions and tradeoffs

- Place account creation on each unmapped Plaid account. This supplies the context needed to create the association and gives the owner both options whenever existing mapping choices are available. It requires no name, institution, mask, or type matching algorithm.
- Save a new account and its association together through one owner confirmation. This gives the owner a complete mapping when account creation succeeds and avoids a separate mapping save.
- Prepopulate descriptive fields from the saved Plaid data and keep them editable. Require an explicit Common Cents type and opening balance instead of inferring a classification or using a provider balance whose date may differ from the desired reconciliation starting point.

## Data ownership and permissions

Account and mapping data stays in the owner's workbook. The existing private API reads the institution and account summaries from Firestore, the owner's cloud database. The new save uses those summaries already loaded by the dialog and calls only the workbook's Apps Script spreadsheet service. It requires no additional calls to Plaid, new cloud endpoints, infrastructure, permissions, or account schema fields. The existing provider tokens remain in Secret Manager. Render account and institution labels as text, and keep account details, balances, and provider identifiers out of application logs. The owner operates a single spreadsheet session, following the project's existing account creation and mapping assumptions.

## Review and validation

Review the proposed placement of the creation action, editable initial values, and single create-and-map confirmation before implementation. The design assumes new accounts created this way should follow the same opening balance requirements as every other account. There are no additional unresolved requirements identified.

During implementation, exercise the following cases.

- An institution with unmapped Plaid accounts offers **Create Account** both with and without existing Common Cents accounts available. Choosing the action uses the particular Plaid account's data. A cancel writes nothing. Existing mappings, including previously mapped account labels, remain visible and the existing mapping controls continue to work.
- Prefill name, institution, and mask, including a mask with leading zeros and absent optional values. Save edited descriptive values, a chosen catalog type, and a valid opening balance date and amount. Verify the resulting row has a new Account ID, calculated Class, all four source values, correct opening fields and Date Added, and `Show` visibility. Return to the selected institution with the new account shown as mapped. Reopening the dialog reads the same association and existing import flows can resolve it by the normal mapping fields.
- Exercise blank required fields, unavailable types, invalid or future dates, and invalid balances. A type catalog load error allows returning to existing mapping. Validate the same fields on the server. Exercise a zero or negative opening balance and excess fractional precision using the existing account creation rules.
- Preserve existing account ordering, partial rows, unrelated cells, and Class formulas, including when column mappings move or the Accounts grid needs to grow. Exercise a conflicting existing provider mapping and noncontiguous mapping columns. Both fail before account values are written.
- Verify that preparation, write, and flush errors return `failed` with a concise message. For write and flush errors, the message identifies the Accounts row to review. Verify that failed saves, including a failed server request, display an error and retain the form. A successful save returns `created` with the account's display identity and updates the dialog in place.
- Retain the current Add Account Manual and CSV flows, validation, and results. Neither creates provider mappings. New account creation creates no transaction, Balance History entry, or completed reconciliation.
