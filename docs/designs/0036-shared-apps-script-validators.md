# Share Apps Script string and number validators

**Status** — Proposal requiring human review and approval before implementation.

[GitHub issue #36](https://github.com/sferguson12/common-cents/issues/36)

## Summary and requirements

The server code attached to the spreadsheet checks values from cells, dialogs, and the Plaid import API before using them. This proposal gives two repeated checks a shared definition. Existing checks move to a helper where the behavior matches. In the Plaid workflow, the owner also requested that the new string guard replace the existing check for text that remains after trimming.

Issue #36 requires two type guards in `src/apps-script/server/shared/TextValidation.ts`. A type guard checks a value at runtime and tells TypeScript which type it can use after the check succeeds. The helpers cover nonempty strings and finite numbers. Operations still own rules for trimming text, allowing blanks, requiring integers, and enforcing signs and ranges. Share these helpers only among Apps Script server files. Cloud Run keeps its own validation code. This design adds no package, import, or other code sharing between Apps Script and Cloud Run. [TypeScript type predicates](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates)

## Proposed design

Place both functions alongside `requiredText_` and `optionalText_` as ordinary global Apps Script functions. This follows the existing server build, which makes functions available across server files through the shared global scope. [Source layout](../source-layout.md) · [Apps Script V8 module behavior](https://developers.google.com/apps-script/guides/v8-runtime#module_limitations)

| TypeScript signature | Accepts | Rejects |
| --- | --- | --- |
| `isNonEmptyString_(value: unknown): value is string` | Every string with at least one character, including `" "`, `"  value  "`, and `"0"`. | `""` and all nonstrings. |
| `isFiniteNumber_(value: unknown): value is number` | Finite JavaScript numbers, including `0`, negative numbers, and decimals. | Numeric strings, `NaN`, positive and negative infinity, and all other nonnumbers. |

Use a string type check plus a comparison with `""` for the first helper and `Number.isFinite` for the second. Both return a boolean without converting or changing the input or throwing on rejection. Callers use the narrowed type on success. On rejection they take the existing failure, skip, or fallback path without relying on TypeScript to exclude the entire base type. An empty string is still a string, and infinity is still a number. [ECMAScript `Number.isFinite`](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-number.isfinite) · [TypeScript narrowing on both branches](https://devblogs.microsoft.com/typescript/announcing-typescript-5-5/#inferred-type-predicates)

### Call sites

| Operation | Replace | Preserve |
| --- | --- | --- |
| Manual transaction entry | Use the string guard before parsing a date cell stored as text. Use the number guard on the parsed amount. | Keep the date object path and date parse fallback. Use `parseFloat` before checking the amount and still require it to be greater than zero. |
| Transaction matching | Use the string guard before parsing Metadata and for transaction IDs in the review rows, offers, and decisions. Use the number guard for candidate amounts where matching already checks finiteness. | Keep the existing Metadata parsing and review failure paths, the amount equality rule, the whole number and range checks on days and row numbers, and the string-only checks on fields that can be blank. These fields include the source transaction ID, check number, and full description copied from a counterpart row. |
| Plaid transaction import | Use the number guard for `plaidAmount` when validating a batch. | Keep the date and currency checks and reject an invalid amount before inserting rows or acknowledging the batch. |

Keep `requiredText_`, `optionalText_`, and checks for a specific format or allowed set as they are. A bare `typeof value === "number"` check also has different behavior and stays in place, such as the one used when reading spreadsheet date serials. [Manual transaction entry](../../src/apps-script/server/ManualTransactionEntry.ts) · [Transaction matching](../../src/apps-script/server/MatchTransactions.ts) · [Plaid transaction import](../../src/apps-script/server/PlaidTransactions.ts)

### Remove trim checks in the Plaid workflow

Replace every call to Plaid's `isNonemptyString_` with the shared `isNonEmptyString_` and delete the old helper. These checks will accept strings that contain only whitespace and pass the original text through. They will still reject empty strings and nonstrings. This change removes a local rule and makes no assumption that Plaid supplies whitespace-only values. [Plaid account mapping](../../src/apps-script/server/PlaidAccountMapping.ts) · [Plaid transaction import](../../src/apps-script/server/PlaidTransactions.ts)

| Call site | Source and resulting behavior |
| --- | --- |
| Account ID and name in `getPlaidMappingAccounts` | Both come from the owner's Accounts sheet. A row with whitespace-only text in its ID or name now counts as registered if both fields pass the string guard. It can appear in the picker when both provider ID cells are empty. Account creation still generates the ID and requires a name after trimming. [Mapping design](0032-discover-and-map-plaid-accounts.md) · [Account creation](0018-manual-account-creation.md) |
| Provider account type in `savePlaidAccountMapping` | The dialog forwards the selected account's type from the saved Plaid record. A whitespace-only string would pass the nonempty check and could be written verbatim if the other save checks pass. Plaid documents specific types such as `depository`, and the project requires preserving the nonempty type as received. [Account types design](0039-account-types.md#saving-a-plaid-mapping) · [Plaid Accounts API](https://plaid.com/docs/api/accounts/#accountsget) |
| Item ID and batch ID in `importPlaidTransactionBatch` | The dialog forwards the selected staged batch's IDs. Common Cents generates the batch ID from a hash. Keep the checks for slashes. A whitespace-only ID passes the local check and is sent as received. The API still requires an existing ready batch for the exact Item ID. If the API cannot find it, Apps Script reports that the batch is no longer available and performs no sheet writes. [Batch generation and lookup](../../src/cloud-run/shared/transaction-batches.ts) · [Private API](../../src/cloud-run/private-api/private-api.ts) |
| Provider IDs in `readPlaidAccountMappings_` | The IDs come from the mapped Accounts cells. A row with `Source = Plaid` and a whitespace-only provider ID can now enter the mapping list if both IDs pass the guard. Listing, review, and import still match both IDs exactly. A whitespace-only cell therefore cannot match a different Item or account ID. [Mapping identity](0032-discover-and-map-plaid-accounts.md#save-the-association-in-accounts) · [Plaid import design](0034-sync-posted-transactions-from-plaid.md#review-and-import-the-whole-batch) |

The generic guards handle value checks only. Parsing, mapping conflicts, and the checks that protect unrelated sheet cells stay with each operation. The helpers run on data already held by Apps Script using the existing workbook and API permissions. A whitespace-only batch argument can reach the existing lookup, and the lookup and exact account mapping still must succeed before any transaction is written. A blank copied transaction field can still be written as blank.

## Issue scope and approval

The current wording of issue #36 limits replacements to equivalent checks. The owner's instruction to remove the Plaid trim checks adds one explicit exception. The account mapping, transaction import, and provider type designs require populated identifiers, exact matches, or a nonempty type. None requires those Plaid checks to reject whitespace-only strings. The separate rule for the name entered when creating an account still applies.

Suggested issue clarification for approval before editing GitHub. “Replace the existing Plaid `isNonemptyString_` calls with the shared `isNonEmptyString_` guard and remove the old helper. Whitespace-only strings pass these checks. Preserve existing trimming requirements elsewhere.”

The proposal needs human approval before implementation. No other behavior decision is open.

## Validation for implementation

- Extend the colocated `TextValidation.spec.ts` with the cases in the contract table. Include whitespace and padded text, a numeric string, null and undefined, a nonprimitive value, zero, a negative decimal, `NaN`, and both infinities. Keep the existing required and optional text cases.
- In manual entry, cover the existing text date and blank date behavior during row placement. Verify a positive decimal is written and zero or nonfinite amounts are rejected before a write.
- In transaction matching, cover empty or nonstring IDs being rejected before writes, and verify an approval still copies blank optional fields. Cover blank Metadata falling back to an empty object and a nonfinite candidate amount being skipped even if its counterpart has the same amount.
- In the mapping picker, verify a row with whitespace-only ID or name passes the registered-account filter when both fields are nonempty strings. An empty ID or name still excludes a row. In the save flow, use a synthetic provider type containing only whitespace and verify it is written verbatim when the target is eligible. Cover the existing rejection of an empty type.
- In Plaid import, show a whitespace-only lookup ID reaches the existing API as sent and a missing batch leaves the sheet untouched. An ID with a slash still fails before the request. Use a saved mapping with whitespace-only text and show that review identifies it only when both IDs match and that import makes no writes when they differ. Show that a numeric string amount fails before sheet writes or acknowledgment. Load `TextValidation.ts` in the affected specs and remove the old guard's test double so the specs exercise the shared guards.
- Run the new or updated colocated specs before changing the implementation and confirm the expected failure for the new guards. After the change, rerun the affected specs, then run `npm test`, `npm run typecheck:apps-script`, and `npm run lint`.

