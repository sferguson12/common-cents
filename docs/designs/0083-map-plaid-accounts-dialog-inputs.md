# Adjust Map Plaid Accounts dialog inputs

**Status** — Proposal requiring human review and approval before implementation.

[GitHub issue #83 — Adjust Map Plaid Accounts dialog inputs](https://github.com/sferguson12/common-cents/issues/83)

## Requirements

In the **Create Account** form within **Map Plaid Accounts**, Type and Opening balance date must match the width of Opening balance. An opening balance is required to create and map a new account, as established in the [original account creation design](0063-create-account-from-plaid-mapping.md).

## Proposed changes

- In `PlaidAccountMapping.scss`, apply the existing Opening balance control's width of 100% with a maximum of `16rem` to the Type selector and Opening balance date input as well. Match the full currency control width, including the dollar symbol.
- In `PlaidAccountMapping.html`, label the amount **Opening balance (required)**. Retain its existing HTML `required` attribute and the form's `reportValidity()` check, which uses the browser's validation and feedback. [HTML required attribute](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/required) · [Form validation](https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/reportValidity)
- Retain the existing server validation in `AccountCreation.ts`. It rejects blank or invalid opening balances before writing to Accounts and accepts an explicitly entered zero.

The dialog uses its existing account creation request and spreadsheet write process. Mapping to an existing account continues to use the existing account selector. The proposal requires only local dialog presentation changes and introduces no new data access or permissions.

## Validation

- Visually confirm that all three controls have matching widths and remain usable.
- Confirm that submitting with Opening balance blank is blocked and entering `0` permits creation when the other fields are valid. Confirm that the existing server rejects a blank opening balance without writing an account.
- Strengthen the existing dialog markup specification to check the required input attribute.

The proposal has no unresolved design decisions.
