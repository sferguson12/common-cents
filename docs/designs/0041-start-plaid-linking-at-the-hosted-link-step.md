# Start Plaid linking at the Hosted Link step

**Status** — Proposal requiring human review and approval before implementation.

[GitHub issue #41](https://github.com/sferguson12/common-cents/issues/41)

## Owner flow and scope

The owner selects **Connect Plaid Institution…** in the spreadsheet menu. The dialog opens on the connection step and prepares a session automatically. Once it is ready, the owner selects **Open Plaid Hosted Link** to open Plaid's institution connection page in a new tab. The owner returns to the spreadsheet and selects **Continue** to check the connection. The dialog shows that it is checking while the request is in progress. If Plaid has yet to report a finished session, the dialog says so and offers **Check again**. The owner can close the dialog before or after checking. [Plaid Hosted Link](https://plaid.com/docs/link/hosted-link/)

Issue #41 requires this sequence, the button labels, and the ability to close from both the initial and pending views. The proposal covers the spreadsheet dialog. It uses the established Plaid Sandbox connection flow, in which Plaid reports the outcome by webhook (a server notification) and Common Cents reports success after saving the connection. [Existing connection design](0030-connect-plaid-sandbox-institution.md)

## Prepare and open Hosted Link

1. When the dialog loads, show the connection instructions and “Preparing Plaid Hosted Link…”. Call `startPlaidInstitutionConnection()` once using `google.script.run`, which lets the dialog call server-side Apps Script in the background. Keep **Open Plaid Hosted Link** and **Continue** disabled until the response supplies `{ hostedLinkUrl: string, sessionRef: string }`. Keep **Close** available while loading. [Apps Script client and server communication](https://developers.google.com/apps-script/guides/html/communication) · [Existing Apps Script contract](../../src/apps-script/server/PlaidInstitutionConnection.ts)
2. Store the URL and reference in the open dialog. Enable both buttons and tell the owner to finish in the Plaid tab and then return to select **Continue**. Use a native button with the shared dialog styles for **Open Plaid Hosted Link**. Its click handler opens the prepared URL directly with `window.open(hostedLinkUrl, "_blank", "noopener,noreferrer")`. Opening from the click keeps the browser's user activation available. Browser settings still govern how the new tab opens. [Apps Script dialog sandbox](https://developers.google.com/apps-script/guides/html/restrictions#restrictions_in_iframe_mode) · [HTML window opening](https://html.spec.whatwg.org/multipage/nav-history-apis.html#dom-open-dev)
3. If preparation fails, show “Could not start a connection. Check setup and try again.” Offer **Try again** and **Close**. **Try again** runs the same preparation step. After a cancelled or failed connection, **Start a new session** clears the old URL and reference and immediately prepares a fresh session in the same dialog.

Preparing after the dialog loads gives the owner immediate feedback even when the private API is slow. Preparing when the owner clicks the launch button would require waiting for an asynchronous response before opening a tab, which can lose the browser's user activation. The tradeoff is that opening the dialog creates a session even if the owner closes it without visiting Plaid. Such a session follows the existing expiry and retention rules. [Existing session lifecycle](0030-connect-plaid-sandbox-institution.md#how-the-owner-starts-and-checks-a-connection) · [Browser user activation](https://html.spec.whatwg.org/multipage/interaction.html#tracking-user-activation)

## Check the connection

**Continue** and **Check again** are two labels for the same action. Each click shows “Checking connection…” in the existing status region, disables the check action while the request is in progress, and calls `getPlaidInstitutionConnectionStatus(sessionRef)` once with the current reference. The result replaces the checking message as soon as it arrives. Status checks are manual, including after the owner returns from the Plaid tab. If the option to start a new session is present, disable it during the check so the response still belongs to the session on screen.

| Existing result                           | Message and next action                                                                                                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `waiting_for_link`                        | “Plaid has not reported a finished session yet. If you already finished in the Plaid tab, wait a moment and check again.” Offer **Check again** for the same session. |
| `processing`                              | Tell the owner Plaid reported success and Common Cents is still saving the connection. Offer **Check again**.                                                         |
| `succeeded`                               | Confirm the connection was saved and show **Done**.                                                                                                                   |
| `cancelled`                               | Report the cancellation. Offer **Start a new session** and keep **Check again** available for a later confirmed result.                                               |
| `failed`                                  | Keep the message for the existing failure reason and offer **Start a new session**.                                                                                   |
| `unconfirmed`                             | Say the outcome could not be confirmed. Offer **Check again** with the same reference.                                                                                |
| `check_error` or Apps Script call failure | Show the check error and offer **Check again** with the same reference.                                                                                               |

Keep the action labels and live status text usable by keyboard and assistive technology. **Close** remains available before success, including when a request is in progress. **Done** closes the success view. Both use `google.script.host.close()`, which dismisses the spreadsheet dialog. Plaid and the existing backend may finish the connection after the dialog closes. Reopening prepares a new session. [Apps Script custom dialogs](https://developers.google.com/apps-script/guides/dialogs#custom_dialogs)

## Data and access

Apps Script continues to authenticate to the private API as the owner. It validates the Hosted Link URL, including the `https://secure.plaid.com` origin and the `/hl/` path prefix, before returning it to the dialog. The dialog uses the URL only to open Plaid and the session reference only to look up status. Keep both in memory for the active dialog session. `noopener` isolates the new tab from the dialog, and `noreferrer` suppresses the dialog URL as a referring address. Institution sign-in happens inside the Hosted Link flow. Common Cents stores the connection and its Plaid access token through the existing services in the owner's Google Cloud project. [Existing Apps Script contract](../../src/apps-script/server/PlaidInstitutionConnection.ts) · [HTML window opening](https://html.spec.whatwg.org/multipage/nav-history-apis.html#dom-open-dev) · [Existing data and access boundaries](0030-connect-plaid-sandbox-institution.md#data-and-access)

## Validation for implementation

- Update the colocated dialog spec for one preparation call on load, the unavailable controls during preparation, and a successful or failed response. Verify retry and **Start a new session** each prepare a fresh session and that the launch button opens only the URL for the active session, only on click.
- Cover **Continue** showing the checking message while the request is in progress, `waiting_for_link` replacing it with the pending message, and **Check again** calling status once with the same reference. Verify distinct processing, success, cancellation, failure, and unconfirmed results and that a check error leaves the session available for retry. Check **Close** from the initial, checking, and pending views and **Done** after success.
- Run the dialog spec, the full suite, and the Apps Script type check. In an authorized Sandbox spreadsheet, verify that the actual button opens a separate browser tab, the spreadsheet dialog stays open, and returning after completing Hosted Link lets the owner confirm the saved connection. Check once before Plaid finishes to exercise the pending path and repeat from **Check again**.

The proposal assumes the existing Plaid Sandbox configuration. No open decisions remain beyond approval of this proposal.
