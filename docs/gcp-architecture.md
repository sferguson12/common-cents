# Google Cloud architecture

Target topology for the single GCP project `common-cents-517203` in `us-east4`, as defined by [`infrastructure/production`](../infrastructure/production/). This is the intended end state; the infrastructure has not been applied. The deployment folder is named `production`, while this integration uses Plaid Sandbox.

```mermaid
architecture-beta
    group externalSystems(internet)[External systems]
    group gcpProject(cloud)[Google Cloud project]

    service spreadsheet(internet)[Common Cents Apps Script] in externalSystems
    service hostedLink(internet)[Plaid Hosted Link] in externalSystems
    service plaidApi(internet)[Plaid Sandbox API] in externalSystems
    service opentofuCli(server)[Owner OpenTofu CLI] in externalSystems

    service privateApi(server)[Cloud Run private API] in gcpProject
    service publicWebhook(server)[Cloud Run public webhook] in gcpProject
    service linkProcessor(server)[Cloud Run private Link processor] in gcpProject
    service taskQueue(server)[Cloud Tasks queue] in gcpProject
    service firestore(database)[Firestore Native default database] in gcpProject
    service secretManager(database)[Secret Manager] in gcpProject
    service artifactRegistry(disk)[Artifact Registry] in gcpProject
    service tofuStateBucket(disk)[OpenTofu state bucket] in gcpProject

    spreadsheet:R -- L:privateApi
    spreadsheet:R -- L:hostedLink
    hostedLink:R -- L:plaidApi
    plaidApi:B -- T:privateApi
    plaidApi:B -- T:publicWebhook

    privateApi:B -- T:firestore
    privateApi:B -- T:secretManager
    publicWebhook:B -- T:firestore
    publicWebhook:B -- T:secretManager
    publicWebhook:R -- L:taskQueue
    taskQueue:R -- L:linkProcessor
    linkProcessor:B -- T:firestore
    linkProcessor:B -- T:secretManager
    linkProcessor:R -- L:plaidApi

    artifactRegistry:B -- T:privateApi
    artifactRegistry:B -- T:publicWebhook
    artifactRegistry:B -- T:linkProcessor
    opentofuCli:R -- L:tofuStateBucket
```

## OpenTofu state storage

Production OpenTofu state is stored in the GCS bucket `common-cents-517203-opentofu-state`, under the `common-cents/production` prefix. The [GCS backend](https://opentofu.org/docs/language/settings/backends/gcs/) locks state operations and recommends enabling Object Versioning so earlier state generations can be recovered. The bucket is a bootstrap prerequisite and must exist before `tofu init`; it is not managed by the production state it stores.

Create the bucket once with the deployment Google account:

```sh
gcloud services enable storage.googleapis.com --project=common-cents-517203
gcloud storage buckets create gs://common-cents-517203-opentofu-state \
  --project=common-cents-517203 \
  --location=us-east4 \
  --uniform-bucket-level-access \
  --public-access-prevention
gcloud storage buckets update gs://common-cents-517203-opentofu-state --versioning
```

The bucket name must be globally unique. If it is unavailable, choose another name and update both the `bucket` in [`versions.tf`](../infrastructure/production/versions.tf) and the commands above. The identity used by OpenTofu's Application Default Credentials needs permission to read and write state objects in the bucket; `roles/storage.objectAdmin` on this bucket provides the backend access documented by OpenTofu. Then run `npm run infra:init`. If a local state file already exists, initialize with `tofu init -migrate-state` from `infrastructure/production` to copy it to GCS. The application variable file remains local and ignored by Git; only OpenTofu state moves to GCS. OpenTofu's local `.terraform` directory keeps backend metadata, while the actual state stays in GCS.

## OpenTofu input values

Set the required values in a local `infrastructure/production/terraform.tfvars` file. The infrastructure folder's `.gitignore` excludes `*.tfvars`, so this project-specific file stays out of version control.

| Input                         | Source                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `project_id`                  | The ID of the existing Google Cloud project to deploy into. Use the project ID, not its project number. This project must already have a billing account attached.                                                                                                                                                                                                                                                                                                       |
| `region`                      | The GCP region for Cloud Run, Firestore, Cloud Tasks, Artifact Registry, and build artifacts. It defaults to `us-east4`; set it only if choosing another supported region.                                                                                                                                                                                                                                                                                               |
| `owner_email`                 | The Google account email that runs the Common Cents Apps Script and will invoke the private Cloud Run API. OpenTofu grants this account Cloud Run Invoker access.                                                                                                                                                                                                                                                                                                        |
| `apps_script_oauth_client_id` | The `aud` claim from an identity token issued by the **Common Cents Apps Script project**. In that project, run a helper that calls `ScriptApp.getIdentityToken()`, decodes the token payload, and logs only `payload.aud`. The manifest must include `openid`, `https://www.googleapis.com/auth/script.external_request`, and `https://www.googleapis.com/auth/userinfo.email` for the full integration. Use this value as the private API's Cloud Run custom audience. |
| `plaid_client_id`             | The `client_id` shown in the Plaid Dashboard's API Keys section. This deployment uses Plaid Sandbox. The matching Plaid Sandbox secret is not an OpenTofu variable: after the Secret Manager secret exists, add the secret value as a Secret Manager version.                                                                                                                                                                                                            |

The Common Cents Apps Script audience is specific to the script project that calls this API. Do not reuse the Sheet Happens audience unless that same Apps Script project is making the Common Cents calls. Keep the Plaid secret value out of `terraform.tfvars` and OpenTofu state.
