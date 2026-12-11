# Private Cloud Run hello endpoint

**Status** · Proposal requiring human approval before implementation

**Related issue** · [Common Cents #28](https://github.com/sferguson12/common-cents/issues/28)

## Summary

Verify that the owner can run Common Cents Apps Script and reach the existing private Cloud Run API with a Google identity token. The first API revision serves a fixed hello response. The milestone is complete when the owner receives that response from the bound script and Cloud Run rejects both a request without credentials and a valid token intended for a different audience.

## Established requirements and constraints

- Use the private API service, the owner's `roles/run.invoker` grant, and the Common Cents Apps Script OAuth client ID as the Cloud Run custom audience. The repository defines these through OpenTofu. The owner controls the spreadsheet, script, and GCP deployment. [Cloud Run service configuration](../../infrastructure/production/cloud_run.tf), [IAM bindings](../../infrastructure/production/iam.tf).
- Use TypeScript on the newest supported Cloud Run functions runtime, Node.js 26, and the existing V8 Apps Script build for the caller. The Apps Script manifest already includes `openid`, `script.external_request`, and `userinfo.email`. The caller gets the effective owner's token with `ScriptApp.getIdentityToken()`. [Apps Script manifest](../../appsscript.json), [Apps Script authentication to Google Cloud](https://developers.google.com/apps-script/guides/services/cloud-run).
- Keep the token on the server. Use a fixed response with no sensitive data. Plaid calls, Firestore and Cloud Tasks behavior, and workbook reads or writes are outside the scope of this milestone.

## Proposed design

### Cloud Run

Add a single HTTP function under `src/cloud-run/private-api/`. Register it with the Node.js Functions Framework using the existing `plaidPrivateApi` entry point on `common-cents-plaid-api`. `GET /hello` accepts no input and returns HTTP `200`, `Content-Type: text/plain; charset=utf-8`, `Cache-Control: no-store`, and the exact body `Hello from Common Cents` with no trailing newline. Other requests, including other methods on `/hello`, return `404` after passing Cloud Run authentication. The handler uses only the method and path and writes no application state.

Give the deployable source directory its own npm package and lockfile. Compile TypeScript to JavaScript with its package build and point the package's `main` at the output. The package declares the Functions Framework as a runtime dependency. A separate package adds an npm install for local development and lets Cloud Run build from just the API source and its dependencies. Use the same build command locally and in the Cloud Run source build. [Node.js Functions Framework entry point](https://docs.cloud.google.com/run/docs/write-functions), [Node.js build behavior](https://docs.cloud.google.com/run/docs/runtimes/nodejs).

Deploy this as the API's first function revision using the existing OpenTofu `source_deployment_targets.api` and `source_deployment_command_template` outputs. Include `--base-image nodejs26` when moving from the placeholder container to the Node function. Use the supplied project, region, service name, and build and runtime identities, with the API source directory as `--source`. Keep Cloud Run's Invoker IAM check enabled and the configured custom audience on the existing service. OpenTofu owns those settings and its lifecycle configuration leaves the source deployment's image and build in place. [Source deployment outputs](../../infrastructure/production/outputs.tf), [Cloud Run function deployment](https://docs.cloud.google.com/run/docs/deploy-functions).

### Apps Script

1. Set the non-secret `PRIVATE_API_ORIGIN` Script Property to the HTTPS `private_api_url` from OpenTofu. The test uses this server configuration and takes no arguments. Report a setup error for a missing value or a value that is incompatible with the expected HTTPS `run.app` service origin. [Script Properties](https://developers.google.com/apps-script/reference/properties/properties-service).
2. Run a server function such as `testPrivateApiHello` manually from the Common Cents Apps Script editor as the owner. The function obtains the effective user's identity token for the call. If Apps Script cannot supply a token, stop with a fixed authorization error. Fetch `GET /hello` on the configured origin with the bearer token in the `Authorization` header and keep HTTPS certificate verification enabled. Disable redirect following so the authenticated request stays at the configured origin. [Google's Apps Script identity token flow](https://developers.google.com/apps-script/guides/services/cloud-run), [UrlFetchApp options](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app).
3. Check the HTTP status and exact expected body. Log a fixed success message after both match. On failure report a short message for setup, authorization, transport failure, or an unexpected response. Include the numeric HTTP status when available. Keep raw request options, headers, response bodies, exceptions, and token claims out of these diagnostics. The owner sees the result in the editor execution log. The entry point needs no menu, dialog, browser RPC, or trigger.

### Authentication and data ownership

Cloud Run authenticates the Google identity token and authorizes the owner through IAM before the function runs. Its accepted audiences include the configured Apps Script client ID and the Cloud Run service's default URL. The Apps Script call targets the service URL while presenting the Apps Script OAuth audience. Keeping authorization at Cloud Run makes the live test exercise the same service configuration as later API calls. An application token validator could mask a misconfigured IAM check by rejecting the request in the handler. [Cloud Run custom audiences](https://docs.cloud.google.com/run/docs/configuring/custom-audiences), [Cloud Run authenticated invocation](https://docs.cloud.google.com/run/docs/authenticating/service-to-service).

The bearer token stays in Apps Script memory and the HTTPS request header to Cloud Run. The function has no reason to read authentication headers or use the runtime's existing Plaid and Google Cloud permissions. The only persisted setting added for the call is the service origin. The first smoke test can run before any Plaid secret value is seeded.

## Validation plan

Add a colocated Vitest spec for the HTTP handler and include that location in the repo's Vitest discovery. Check the exact status, body and headers for `GET /hello`, and check that an unrelated path and an unsupported method cannot return the hello response. Build the isolated Node package and the existing Apps Script package. Local handler coverage checks the HTTP contract. The live probes below check Cloud Run IAM.

After authorized deployment, confirm the active revision and IAM settings, then run all three probes against the same service URL. Use the Common Cents bound script for the positive probe so the tested token has the audience configured for that installation.

| Probe                                                                        | Expected result                                                                                                                   |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Owner runs the Common Cents Apps Script entry point                          | HTTP `200` with the exact hello body. The editor shows the fixed success message.                                                 |
| Call the same URL without an authorization header                            | Cloud Run denies the request.                                                                                                     |
| Owner runs a disposable standalone Apps Script with a different OAuth client | A fresh, Google-issued token for the same owner has an audience outside the service's accepted set. Cloud Run denies the request. |

For the audience probe, verify the disposable script's `aud` differs from all accepted audiences before sending its token. Compare the claim in the script or report only the OAuth client ID. Use the same owner, URL, and HTTP method to isolate the audience. Keep the token server side, including during the negative probe, and leave IAM and the accepted audience list as configured. Record the result and status for each probe. Treat an unrelated `404`, redirect, or network error as an inconclusive negative test. Review the Apps Script execution output and Cloud Run logs from the probes for accidental credential output. [Apps Script Cloud project identity](https://developers.google.com/apps-script/guides/cloud-platform-projects), [Cloud Run authentication error responses](https://docs.cloud.google.com/run/docs/troubleshooting).

## Deployment prerequisites and review

The issue assumes the private API has been provisioned. Before the live check, confirm that the service URL, owner account and custom audience belong to the intended deployment, and that the bound script's effective identity and OAuth client match. The repository describes the target configuration and cannot establish the live state. The proposed route, response and editor entry point require approval with this design. No further product decision is needed. Live deployment and invocation remain implementation verification steps.
