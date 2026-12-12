# Connect a Plaid Sandbox institution through Hosted Link

**Status:** Proposal for human review and approval before implementation.

Related issue [Common Cents #30](https://github.com/sferguson12/common-cents/issues/30).

## Goal and scope

Let the owner start a Plaid Sandbox connection from the Common Cents spreadsheet, finish it on Plaid's Hosted Link page, then return to the spreadsheet to see the result. One session connects one Plaid Item. An **Item** is Plaid's record of a connection to a financial institution.

The connection succeeds only after Common Cents has saved both the Item's access token in Secret Manager and its Item record in Firestore, in the owner's Google Cloud project. The access token lets Common Cents make future Plaid requests.

This work does not add spreadsheet tabs or rows. It does not discover accounts, import transactions or investment activity, or connect real financial institutions.

Issue #30 requires the owner to choose when Plaid opens, verification of Plaid's notifications, private token exchange, and clear pending, succeeded, cancelled, failed, and unconfirmed results. [Design 0025](0025-secure-plaid-sandbox-linking.md) defines the overall service boundaries. [Issue #25](https://github.com/sferguson12/common-cents/issues/25) added the cloud services, identities, Firestore, Secret Manager, and task queue. [Design 0028](0028-private-cloud-run-hello-endpoint.md) added the Apps Script identity path and a private API smoke test. This proposal describes how the new connection flow uses those pieces.

### Terms used in this design

- **Sandbox** is Plaid's test environment. It does not connect a real financial account.
- A **Link token** starts a Hosted Link session. A **public token** comes back after the owner connects. Common Cents exchanges it for an **access token**, which it stores and uses for future Plaid requests.
- **Firestore** stores session and Item records. **Secret Manager** stores credentials. Neither stores the owner's spreadsheet contents.
- A **webhook** is an HTTP notification Plaid sends to Common Cents. **Cloud Tasks** is Google's queue for work that can run after the webhook returns. **Cloud Run** hosts the backend endpoints that receive requests and process tasks.
- **Apps Script** is the code attached to the spreadsheet. It calls the private API and displays the dialog.

## How the owner starts and checks a connection

Add **Connect Plaid Institution…** to the Common Cents spreadsheet menu. Choosing it opens a dialog. In the dialog, **Start connection** asks Apps Script to create a Plaid session.

Apps Script calls the private API over HTTPS. It sends a Google identity token in the request so Cloud Run can confirm that the request came from the spreadsheet owner. The token stays on the server; it is never sent to the dialog in the browser. Use the existing `PRIVATE_API_ORIGIN` Script Property and HTTPS `run.app` origin check. Disable redirects and verify TLS. The Apps Script manifest already has the required scopes. Reuse the request code from the existing [`/hello` smoke test](../../src/apps-script/server/PrivateApiSmokeTest.ts) where that is practical. [Apps Script and Cloud Run identity](https://developers.google.com/apps-script/guides/services/cloud-run).

The private API creates a Plaid Link token using these settings:

- Use Plaid Sandbox and the configured webhook address.
- Use a fixed, opaque installation ID for Plaid's `client_user_id` field.
- Set country to US, language to English, and product to Transactions with 90 requested days.
- Use browser Hosted Link and allow one Item per session.

The API hashes Plaid's Link token with SHA-256 to make a reference called `sessionRef`. It saves that reference and Plaid's expiry in Firestore, then returns the Hosted Link URL and reference to Apps Script. The reference is for matching later events; the URL is sensitive and must not be logged or saved in the spreadsheet. This flow does not request transactions. [Plaid Link token API](https://plaid.com/docs/api/link/#linktokencreate).

The dialog shows **Open Plaid Hosted Link** as a link that opens a separate tab. Open it only after the owner clicks it. Use `target="_blank"` and `rel="noopener noreferrer"`. Keep the URL and reference in the open dialog's memory only. **Check status** makes one request each time the owner clicks it; it does not poll automatically. Closing either tab does not stop server-side work. Reopening the dialog starts a new session. [Apps Script HTML restrictions](https://developers.google.com/apps-script/guides/html/restrictions), [Plaid Hosted Link](https://plaid.com/docs/link/hosted-link/).

The private API provides these endpoints:

| Request                                 | Result                                                                                                                                               |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /plaid/link-sessions`             | Takes no user data. Creates a waiting session and returns exactly `{ hostedLinkUrl: string, sessionRef: string }`.                                   |
| `GET /plaid/link-sessions/{sessionRef}` | Returns the session status described below. A failed result must include a reason. Returns `404` if a well-formed reference has no retained session. |

The dialog displays these results:

| Status             | What the owner sees                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `waiting_for_link` | Plaid has not reported a result yet. Finish Hosted Link, then check again.                                                        |
| `processing`       | Plaid reported success. Common Cents is saving the connection. Check again later.                                                 |
| `succeeded`        | The connection is saved. Show confirmation and a **Done** button.                                                                 |
| `cancelled`        | The owner exited Plaid without connecting. The owner can start a new session.                                                     |
| `failed`           | The attempt failed. Show a fixed, safe message for `link_error`, `invalid_completion`, `exchange_failed`, or `processing_failed`. |
| `unconfirmed`      | Common Cents cannot confirm the outcome. The owner can check again while the session is retained. Treat a `404` as unconfirmed.   |

Status checks never change the session. Show `unconfirmed` if Plaid's Link token expires while the session is still waiting, or if processing lasts 30 minutes after the first verified success event. A later confirmed result can still be shown until the session's retention period ends. If the status request itself fails, show a check error and keep the reference so the owner can retry. Responses must not be cached. Use fixed error messages for setup, authorization, malformed requests, and service failures. [Plaid Link token expiry](https://plaid.com/docs/api/link/#linktokencreate), [Plaid public token lifetime](https://plaid.com/docs/api/items/#itempublic_tokenexchange).

## How Plaid reports completion

Plaid sends events to the public `POST /plaid/webhook` endpoint. A webhook is a server-to-server notification. Before the endpoint reads or acts on an event, it must verify that Plaid sent it and that its contents have not changed.

1. Read the `Plaid-Verification` ES256 signed token and use its `kid` to select the Sandbox verification key. Check that the key is valid, that the signed time is within Plaid's five-minute limit, and that the signed body digest matches the exact raw request bytes. Compare the digests in constant time. Reject an invalid signature or changed body. Return `503` if Plaid's key service has a temporary failure so Plaid can retry. [Plaid webhook verification](https://plaid.com/docs/api/webhooks/webhook-verification/), [Cloud Run raw request body](https://docs.cloud.google.com/run/docs/write-functions).
2. After verification, handle only the documented Sandbox `LINK` events. Hash the event's Link token to find the retained session, then bind the session to the verified `link_session_id`. Acknowledge unrelated events, missing or expired sessions, and events with a different Plaid session ID without changing data.
3. A verified `SESSION_FINISHED` event with status `success` can start processing only if `public_tokens` contains exactly one non-empty string. If the token list is malformed, record `invalid_completion` and do not dispatch work. `ITEM_ADD_RESULT` events never start processing. [Plaid Link webhooks](https://plaid.com/docs/api/link/#webhooks).
4. A verified `SESSION_FINISHED` event with status `exited` means the owner cancelled, unless a verified Link error is already known. Plaid can also send a verified `LINK / EVENTS` batch. In that batch, use the latest meaningful `EXIT` or `HANDOFF` event as fallback evidence: an `EXIT` with no error means cancelled; an `EXIT` with an error means `link_error`; `HANDOFF` alone leaves the session waiting. A verified completion takes precedence over cancellation inferred from activity. Later activity cannot undo processing or change the worker's result. Use a Firestore transaction to apply these state changes because Plaid may send separate events for one session. [Plaid Link events](https://plaid.com/docs/api/link/#webhooks), [Firestore transactions](https://docs.cloud.google.com/firestore/native/docs/manage-data/transactions).
5. On a valid success event, set the session to `processing` and save the time of its first verified success. Save the public token in a temporary Secret Manager secret named from the Plaid session ID. If the webhook is retried, reuse an enabled version that is already there. A public token is temporary and must not be put in Firestore, a task, or a log.
6. Enqueue one deterministically named Cloud Task for that Plaid session. Cloud Tasks is the managed queue that calls the private worker in the next section. The task body contains exactly `{ sessionRef: string, temporarySecretName: string }`; it does not contain a token. Configure the task to call the private worker and send an OIDC identity token whose audience is the worker's service origin. Acknowledge successful task creation and `ALREADY_EXISTS` for that same task. Return `503` for temporary failures so Plaid can retry and the webhook can resume dispatch. A duplicate event after completion has no work to dispatch. [Cloud Tasks task names](https://docs.cloud.google.com/tasks/docs/reference/rest/v2/projects.locations.queues.tasks/create), [OIDC task identity](https://docs.cloud.google.com/tasks/docs/reference/rest/v2/OidcToken), [Plaid webhook retries](https://plaid.com/docs/api/webhooks/#webhook-retries).

## How Common Cents saves the connection

Cloud Tasks calls the private `POST /plaid/link-completion` endpoint. Cloud Run checks the task's identity before running the handler. The handler also checks the task fields and confirms that the temporary secret belongs to the Plaid session recorded for the request.

If the session is missing, has permanently failed, or is past its retention cutoff, acknowledge the task without exchanging a token. The existing queue allows one task at a time and three attempts, with five to ten seconds between retries. [Queue settings](../../infrastructure/production/services.tf), [Cloud Tasks retry settings](https://docs.cloud.google.com/tasks/docs/reference/rest/v2/RetryConfig).

For a processing session, the worker does the following:

1. Check whether Firestore already has the Item ID and whether that Item's Secret Manager secret already has an enabled version. This lets a retry resume after a completed write without reading the saved access token.
2. If no completed write is recorded, read the temporary public token and exchange it with Plaid's `/item/public_token/exchange` endpoint. Save the returned Item ID in the session as a checkpoint, then save the returned access token in a Secret Manager secret dedicated to that Item. Use a deterministic name beginning `plaid-sandbox-item-`.
3. If saving the access token times out or returns an unclear result, check whether the version exists before exchanging again. A temporary failure to check, or uncertainty about the version, does not prove that the first write failed. The access token is durable only after a confirmed write or a confirmed enabled version. [Plaid token exchange](https://plaid.com/docs/api/items/#itempublic_tokenexchange), [secret version metadata](https://docs.cloud.google.com/secret-manager/docs/reference/rest/v1/projects.secrets.versions/get), [Secret Manager consistency](https://docs.cloud.google.com/secret-manager/docs/reference/consistency).
4. After the access token is durable, use one Firestore transaction to create the Item record and mark the session `succeeded`. The Item record contains the Plaid Item ID, `environment: sandbox`, the Secret Manager resource name, and creation time. If an Item record already points to the expected secret, it can satisfy this step. If it points elsewhere, preserve it and fail safely. Keep Plaid and Secret Manager calls outside the transaction.
5. Delete the temporary secret after the Firestore transaction succeeds. If cleanup fails, keep the session successful and retry cleanup later. If the temporary secret is already gone, cleanup is complete. A repeated task for a successful session only attempts cleanup; it does not exchange the token again. [Firestore transactions](https://docs.cloud.google.com/firestore/native/docs/manage-data/transactions), [Cloud Tasks duplicate delivery](https://docs.cloud.google.com/tasks/docs/common-pitfalls#duplicate_execution).

Record a fixed failure reason if Plaid definitively rejects the exchange or the final worker attempt can record a processing failure. Retry temporary Plaid or storage errors within the queue's retry limit. If the worker cannot save a final outcome, status can remain `unconfirmed`.

There is one unrecoverable gap: Plaid could complete an exchange, but the response or access token could be lost before the first durable write. Plaid does not document a way to repeat that exchange safely. In that case, the owner may need to start a new Sandbox session. [Plaid token exchange](https://plaid.com/docs/api/items/#itempublic_tokenexchange).

## Data and access

| Service                               | What it stores or does                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firestore `linkSessions/{sessionRef}` | Session status and times, Plaid expiry, and a retention cutoff called `expiresAt`. Add the Plaid session ID, first success time, Item ID checkpoint, and fixed failure reason when those become available. Set `expiresAt` to 24 hours after Plaid's expiry. Firestore deletes expired records asynchronously, so the API must check the cutoff itself. |
| Firestore `items/{itemId}`            | Plaid Item ID, `environment: sandbox`, the Item's Secret Manager resource name, and creation time. It contains no access token or financial activity.                                                                                                                                                                                                   |
| Secret Manager                        | The owner-seeded Sandbox API credential; temporary `plaid-sandbox-link-` secrets, which expire after 24 hours; and one durable `plaid-sandbox-item-` secret per Item. Use deterministic names with safe suffixes.                                                                                                                                       |
| Cloud Tasks                           | The session reference and temporary secret name only.                                                                                                                                                                                                                                                                                                   |

[Firestore retention](https://docs.cloud.google.com/firestore/native/docs/ttl), [Secret Manager expiration](https://docs.cloud.google.com/secret-manager/docs/creating-and-managing-expiring-secrets).

All saved data and credentials stay in the owner's Google Cloud project. Each service gets only the access it needs:

- The private API can read the Sandbox API credential and create or read session records. It cannot read Item tokens.
- The public webhook can read the Sandbox API credential, update session records, create temporary secrets, and enqueue tasks. It cannot read Item tokens.
- The worker can read temporary public tokens, add Item token versions, and finish the Firestore records.
- The services have no Google Sheets permissions. The dialog receives only the Hosted Link URL, session reference, and safe status or error messages.

Use the existing IAM grants and name-prefix conditions. Keep provider request bodies, credentials, Link URLs, identity tokens, and webhook contents out of logs, the spreadsheet, Apps Script storage, and deployment state. [Existing IAM settings](../../infrastructure/production/iam.tf), [Firestore IAM](https://docs.cloud.google.com/firestore/native/docs/security/iam).

## Decisions and alternatives

- **The owner checks status manually.** Each click makes one request. This keeps the session state in the open dialog and avoids automatic polling. If the owner closes the dialog, the session continues; it can remain waiting until Plaid reports an exit or it expires.
- **The webhook queues the token exchange.** The webhook saves the temporary token and asks Cloud Tasks to call the worker. The worker completes the work separately. This lets Plaid receive a quick response and lets the worker retry temporary failures. A long outage can still leave the result unconfirmed.
- **Use one Secret Manager secret per Item for now.** This keeps each token separate. The worker can confirm that a write finished without reading stored token values. A failed update or recovery is limited to one Item.

### Shared Item secret considered

A single secret could hold a JSON map from Item IDs to access tokens. Ten Items should fit within Secret Manager's 64 KiB limit. The estimated saving is small: with one billed location per version and six free versions in the billing account, ten Item secrets plus the static API credential cost about $0.30 per month after the free allowance. A shared Item secret with one current version, one or two backups, and the static credential would fit within that allowance. Disabled versions still count as active; old versions must be destroyed to stop charges. Temporary Link secrets are needed in either design. [Secret Manager pricing](https://cloud.google.com/secret-manager/pricing), [payload limit](https://docs.cloud.google.com/secret-manager/quotas), [Plaid token format](https://plaid.com/docs/quickstart/glossary/).

The shared design would give the worker access to every Item token and require it to read and rewrite the full map whenever an Item is added. Keep the static Plaid API credential separate: the private API and webhook need it, and any service with access to a Secret Manager version can read the whole payload. [Secret Manager IAM](https://docs.cloud.google.com/secret-manager/docs/access-control), [reading a secret version](https://docs.cloud.google.com/secret-manager/docs/reference/rest/v1/projects.secrets.versions/access).

For now, keep the separate Item secrets. If the shared design is reconsidered, use the existing task queue as the only writer. Store the exact numeric version in Firestore; do not rely on the `latest` alias, which can lag. After writing a new version, save its number with the Item record and success status. On an unclear write result, confirm the version before repeating the Plaid exchange. Remove older versions only after the Firestore update. Restore a backup as a new version and merge its entries carefully; replacing the current map with an old copy could remove newer Items or restore an invalidated token. Switching later should affect credential storage, its recovery checkpoint, and related IAM. The Hosted Link flow and webhook dispatch can stay the same. Update [design 0025](0025-secure-plaid-sandbox-linking.md) before adopting the shared design. [Secret Manager version consistency](https://docs.cloud.google.com/secret-manager/docs/reference/consistency), [Plaid token invalidation](https://plaid.com/docs/api/items/#itemaccess_tokeninvalidate).

## Build and verify

Keep each Cloud Run function in its own source directory: `src/cloud-run/private-api/`, `src/cloud-run/webhook/`, and `src/cloud-run/link-task/`. Give each directory its own Functions Framework entry point and package metadata so it can be built and deployed independently. Put shared Plaid and cloud helpers in `src/cloud-run/shared/`; compile them into each function's output during its build. Use the function targets `privateApi`, `plaidWebhook`, and `plaidLinkTask`. Build the spreadsheet dialog using the current Apps Script HTML, TypeScript, and Sass conventions, and keep the Apps Script package separate from the Node.js workspaces. Deploy each service using its source output from OpenTofu. [Source layout](../source-layout.md), [deployment outputs](../../infrastructure/production/outputs.tf).

Use Node.js 26 for the private API, webhook, and worker, consistent with the project guidance and the `/hello` smoke test. The existing deployment helper already uses the `nodejs26` base image. [Project guidance](../../AGENTS.md), [smoke test design](0028-private-cloud-run-hello-endpoint.md), [deploy script](../../scripts/deploy-cloud-run-function.mjs), [Cloud Run Node.js runtimes](https://docs.cloud.google.com/run/docs/runtimes/nodejs).

Before a live Sandbox check, confirm that the deployed private API is reachable from the bound spreadsheet and has the correct OAuth audience. Also confirm the Sandbox credential is in Secret Manager, Plaid can reach the public webhook, and the queue can call the private worker using its service identity. Use the existing GCS-backed OpenTofu runbook if setup is needed. [GCP setup and source deployment](../gcp-architecture.md).

During implementation, build the Apps Script package and all three Node.js entry points. Run the colocated Vitest specs, then the full suite. Use test fixtures to cover webhook ordering, retries, and failures. Use real credentials only for the approved live Sandbox check.

| Check                                 | Evidence to collect                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apps Script and private API           | The owner can call both endpoints. Requests without the right identity or audience are denied. Responses and errors match the contract. Plaid opens only after the owner clicks the link.                                                                                                                                                                                                                         |
| Webhook                               | Unsigned, stale, or changed requests cause no writes or tasks. Valid success, exit, and error events produce the right status. Duplicate and out-of-order events do not undo a completed result. A failed task enqueue can resume on webhook retry.                                                                                                                                                               |
| Worker                                | Only an authenticated task reaches the worker. Cover failures before and after token storage, Firestore completion, and temporary-secret cleanup. Success requires a durable access token and Item record. Repeated tasks do not replace a different Item record or exchange a token again after storage is confirmed.                                                                                            |
| Live Sandbox success and cancellation | Use a disposable bound spreadsheet. Complete one Sandbox connection and confirm success, the Item record, enabled secret-version metadata, and removal of the temporary secret. In a separate attempt, exit Hosted Link and confirm `cancelled` with no token exchange or Item record. Check that no credentials appear in logs or deployment inputs and that spreadsheet tabs and financial rows did not change. |
