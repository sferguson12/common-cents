# Discover and map accounts from linked Plaid Items

**Status** — Proposal requiring human review and approval before implementation.

[Common Cents issue #32](https://github.com/sferguson12/common-cents/issues/32) · [Plaid integration epic #24](https://github.com/sferguson12/common-cents/issues/24)

## Requirements and scope

The owner can see which accounts belong to a linked Plaid **Item** (a connection to an institution), distinguish those accounts, and map an account to an existing row in the Common Cents Accounts tab. Reopening the dialog shows the mapping, and later transaction synchronization can use it to find the stable Common Cents Account ID. The dialog reports when it cannot load accounts or save a mapping. Transaction synchronization and import, investment activity, and automatic creation of Common Cents accounts are outside this issue.

The owner has specified that link completion saves the institution and its accounts, the institution dropdown sorts by name, and mapping uses the saved account data without a live Plaid check. Place Source immediately before Source Connection ID and Source Account ID so the three values can be written together. The installation's deployment configuration selects one Plaid environment. Sandbox is used for development. Item records have no environment field.

## Owner workflow

1. Open **Common Cents → Map Plaid Accounts…**. The institution dropdown shows one option per saved Item and sorts by institution name. If names match, use the connection date and, if needed, the Item ID to distinguish them. If Plaid supplies no name, show **Unknown institution** with the Item ID and list it after named institutions. If the list is empty, direct the owner to **Connect Plaid Institution…**.
2. Select an Item to see its saved accounts. Show the account name, mask, type, and subtype when available, such as **Plaid Checking · •••• 0000 · Checking**. Use the official name or account ID as needed to distinguish otherwise identical labels. If the Item has no accounts, show an empty state.
3. The dialog shows each account's current Common Cents mapping or **Unmapped**. Choose an existing Common Cents account and save. Show its name and institution in the picker and include its Account ID if labels match. If there are no Common Cents accounts, direct the owner to **Add Account…**. If all Accounts rows already have a provider association, explain why there are no available targets.
4. Apps Script saves the selected association in the sheet and returns the result. Reopening the dialog reads the same provider account data from Firestore and shows the association from Accounts.

## Capture the institution and accounts during linking

Issue #32 brings Common Cents link completion into line with the Sheet Happens Item and account records shown in the supplied Sandbox examples. During initial linking, the Common Cents worker saves the institution ID and name on the Item and the account snapshot in its `accounts` subcollection. Both must be durable before the worker marks the link session succeeded. The table below specifies the fields. [Sheet Happens link worker](https://github.com/sferguson12/sheet-happens/blob/5c5adba69308d228119dea84f44a1575a7382456/src/cloud-run/link-task/services/LinkedItemService.ts), [Sheet Happens document writer](https://github.com/sferguson12/sheet-happens/blob/5c5adba69308d228119dea84f44a1575a7382456/src/cloud-run/link-task/services/LinkTaskRepository.ts).

This closes a gap in the current Common Cents implementation. Today the worker stores the access token in Secret Manager and writes only the Item ID, environment, secret name, and creation time in Firestore. The link completion change adds the institution fields and account documents and removes the per-Item environment field. [Current Common Cents Item writer](../../src/cloud-run/link-task/firestore-link-completion-store.ts), [Common Cents link design](0030-connect-plaid-sandbox-institution.md).

### Firestore records

The Item and account documents written at initial link completion have these fields.

| Firestore document                    | Fields                                                                                                                                                              |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `items/{itemId}`                      | `itemId: string`, `institutionId: string \| null`, `institutionName: string \| null`, `linkSessionId: string`, `secretResourceName: string`, `createdAt: Timestamp` |
| `items/{itemId}/accounts/{accountId}` | `accountId: string`, `name: string`, `officialName: string \| null`, `mask: string \| null`, `type: string`, `subtype: string \| null`, `refreshedAt: Timestamp`    |

`linkSessionId` is the existing Plaid session ID from the link session. `secretResourceName` is the full Secret Manager resource name for the Item's token, under the field name used by Sheet Happens. The token value stays in Secret Manager. Use one Firestore timestamp for the initial snapshot.

### Link worker changes

1. **Link completion handler and token store.** On the first attempt, exchange the public token, checkpoint the returned Item ID on the link session, and write the Item access token to its existing deterministic Secret Manager resource. After the write succeeds, use the token already in worker memory to capture the snapshot. On a retry with the Item ID checkpoint, the current store only checks whether an enabled version exists. Extend it to resolve the enabled version with the existing version lookup and read the payload using the returned concrete version name. Use that token to repeat snapshot capture without exchanging the public token again. If the enabled version is unavailable, use the existing task failure and retry path. [Link completion handler](../../src/cloud-run/link-task/link-completion.ts), [Item token store](../../src/cloud-run/link-task/secret-manager-plaid-token-store.ts), [Secret Manager version helper](../../src/cloud-run/shared/secret-versions.ts).
2. **Plaid client.** Add an account snapshot operation that accepts the access token and calls `/accounts/get` once per capture attempt. The response's `item` provides `item_id`, `institution_id`, and `institution_name`. Use those fields for `itemId`, `institutionId`, and `institutionName` in the result. Include an `accounts` array with the child document fields above except `refreshedAt`, which the Firestore writer supplies. Represent omitted or null provider fields with `null` where the schema allows it. Discard balances and the raw response. The handler confirms the returned Item ID matches the checkpoint before passing the snapshot to Firestore. The deployment's existing Plaid API URL and credentials select the environment. [Shared Plaid client](../../src/cloud-run/shared/plaid-client.ts), [Plaid Accounts API](https://plaid.com/docs/api/accounts/#accountsget).
3. **Firestore completion store.** Extend the completion operation to take the Item ID and captured metadata along with the session reference. Use the session's Plaid session ID and the token store's resource name when building the parent document. Update the existing secret reference reader and comparison to use `secretResourceName`. In the existing final transaction, create the Item, create its child account documents, and mark the session succeeded together. The transaction publishes the full snapshot at once, including an Item with an empty account list. Plaid and Secret Manager calls run before the transaction. Preserve the existing check against overwriting an Item linked to a different secret. [Firestore completion store](../../src/cloud-run/link-task/firestore-link-completion-store.ts), [Firestore transactions](https://docs.cloud.google.com/firestore/native/docs/manage-data/transactions).

Wire these operations through the existing link task dependencies. A failed Plaid read or Firestore write uses the existing task retry and link status handling. If a prior attempt already committed success, the handler proceeds to temporary secret cleanup without capturing the snapshot again. [Link task dependencies](../../src/cloud-run/link-task/google-services.ts).

Grant `secretmanager.versions.access` to the link worker's existing Item secret role, under the existing Item secret prefix condition, so the worker can read the token on retry. The existing worker Firestore role already permits the document writes. [Current runtime grants](../../infrastructure/production/iam.tf), [Secret Manager IAM](https://docs.cloud.google.com/secret-manager/docs/access-control).

## Read the saved data

Reuse the private Cloud Run API and the spreadsheet's existing authenticated Apps Script client. These handlers read the owner's Firestore data and return only the fields needed by the dialog. Client labels are rendered as text. Keep the Item ID in the request body to avoid putting it in the request URL. Responses are JSON with `Cache-Control: no-store`. [Private API identity design](0028-private-cloud-run-hello-endpoint.md), [Cloud Run request logging](https://docs.cloud.google.com/run/docs/logging).

| Request                                                | Successful result                                                                                                                                                     |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /plaid/items`                                     | `{ items: Array<{ itemId: string; institutionName: string \| null; createdAt: string }> }`. Read the saved Items, with `createdAt` serialized in UTC ISO 8601 format. |
| `POST /plaid/items/accounts` with `{ itemId: string }` | `{ accounts: PlaidAccountSummary[] }`. Read the selected Item's account subcollection.                                                                                |

`PlaidAccountSummary` contains `accountId: string`, `name: string`, `officialName: string | null`, `mask: string | null`, `type: string`, and `subtype: string | null`. For the accounts request, treat `itemId` as a single document ID. Return `400 { error: "invalid_request" }` for malformed input and `404 { error: "not_found" }` when the Item does not exist. A Firestore read failure returns `503 { error: "service_unavailable" }`. The dialog distinguishes a successful empty result from a load error and offers retry on failure.

Add `datastore.entities.list` to the API's Firestore role for the Item and account lists. The role already has document read permission. Keep the API's existing credential access for starting Hosted Link. The mapping handlers have no Item token access and make no Plaid calls. No Common Cents account data leaves the workbook for mapping. Keep saved account details and identifiers out of application logs. [Current runtime grants](../../infrastructure/production/iam.tf), [Firestore IAM](https://docs.cloud.google.com/firestore/native/docs/security/iam).

## Save the association in Accounts

Use the Accounts tab as the mapping source. A row with `Source = Plaid` and both external IDs populated associates that Plaid Item and account with the row's existing Common Cents Account ID. Compare provider IDs as exact strings. Names and masks are display labels.

| Logical Accounts column | Value            |
| ----------------------- | ---------------- |
| `source`                | `Plaid`          |
| `sourceConnectionId`    | Plaid Item ID    |
| `sourceAccountId`       | Plaid account ID |

The proposed dialog saves one association at a time. It sets the Accounts row's Source to Plaid and tells the owner about that change before saving. It leaves the Source field on existing transaction rows intact. An identical mapping is already saved. If the provider pair is already on another row, or the target has either provider ID populated for another association, show a conflict and preserve the existing mapping. The dialog covers adding mappings to existing accounts. [Accounts schema and source semantics](0002-accounts-tab.md).

The dialog sends `{ itemId: string; plaidAccountId: string; commonCentsAccountId: string }` to Apps Script. Apps Script uses the selected pair from the snapshot already loaded by the dialog. It resolves Accounts and the required columns through Tab Layout. Read the Account ID and mapping fields needed to identify the destination and preserve existing associations. Saving calls only Apps Script's spreadsheet service. [Tab Layout](0005-tab-layout-tab.md).

Move `source` immediately before `sourceConnectionId` in the declarative Accounts layout. `sourceAccountId` already follows `sourceConnectionId`. Write the three values to the contiguous range defined by these mapped columns in one `setValues` call, then call `SpreadsheetApp.flush()` once. The existing current spreadsheet OAuth scope supports this write. A successful call and flush are the success boundary. Return `{ status: "saved" }` on success or an identical association. Return `{ status: "failed"; message: string }` with an actionable message if the target is missing, the mapping conflicts, the range cannot be resolved, or the sheet operation fails. If the write result is uncertain, tell the owner to reopen the dialog to see the stored mapping. [Apps Script Range.setValues](<https://developers.google.com/apps-script/reference/spreadsheet/range#setValues(Object)>), [Apps Script SpreadsheetApp.flush](<https://developers.google.com/apps-script/reference/spreadsheet/spreadsheet-app#flush()>), [Apps Script manifest](../../appsscript.json).

## Review and validation

Review the proposed Item fields and the write to the existing Accounts Source field. The link worker's additional access is limited to reading Item tokens on completion retries. Using one Firestore transaction gives discovery a complete snapshot, and reading it from Firestore keeps mapping independent of Plaid availability.

- At link completion, verify that the Item and account documents appear together on success, including for an empty account list. Exercise a failed metadata read or transaction, then verify task retry with the saved token.
- Verify that the dialog lists institutions alphabetically, displays recognizable account labels and existing mappings, and reports Firestore read failures.
- Verify that saving updates only the three mapped cells in a single range write using the saved account pair, preserves conflicting associations and adjacent cells, reports a sheet failure, and displays the saved mapping on reopening.
