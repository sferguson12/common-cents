# Make Cloud Run invoker bindings authoritative

**Status:** Proposal for human review and approval before implementation.

**Related issue:** [Common Cents #50](https://github.com/sferguson12/common-cents/issues/50).

## How Common Cents uses Cloud Run

The owner's Google Cloud project contains only Common Cents infrastructure. Common Cents uses three Cloud Run services, each a program that receives requests over HTTPS.

1. The spreadsheet contacts `private-api` to connect financial institutions and retrieve staged financial data. Apps Script sends a Google identity token that identifies the owner.
2. Plaid sends notifications about account connections and transaction updates to `plaid-webhook`. This public service verifies Plaid's digital signature before processing a notification.
3. Common Cents uses Cloud Tasks, Google's managed work queue, to request longer operations from `plaid-link-task`. This worker completes account connections and synchronizes transactions. Cloud Tasks sends a Google identity token for a dedicated service account, which is an identity used by software. The spreadsheet can then retrieve the staged data through the private API.

Cloud Run checks who is allowed to call the private API and worker before their application code processes requests. This existing request flow remains the basis of the proposal. [Cloud security architecture](0025-secure-plaid-sandbox-linking.md) · [Transaction synchronization design](0034-sync-posted-transactions-from-plaid.md)

## The security concern

Google Cloud's Identity and Access Management (IAM) determines which identities have which permissions. An identity that has the Cloud Run Invoker role (`roles/run.invoker`) can call a service. A role binding lists the identities that have that role.

OpenTofu manages the cloud infrastructure from the project's configuration files. Each of the existing OpenTofu IAM resources manages only one member of a role binding. Someone with access to change IAM could add another invoker, and an OpenTofu plan (a preview of proposed infrastructure changes) would still see the original member and report no difference.

An additional API caller could read the owner's financial transactions or mark a batch as imported before the spreadsheet receives it. An additional worker caller could trigger transaction synchronization. Issue #50 requires OpenTofu to manage the complete list of direct invokers, so an unexpected member appears as a difference in a plan and is removed when the owner applies the plan. [Current IAM configuration](../../infrastructure/production/iam.tf) · [Google provider IAM resources](https://github.com/hashicorp/terraform-provider-google/blob/v7.46.2/website/docs/r/cloud_run_v2_service_iam.html.markdown)

## Proposed configuration

Replace the three `google_cloud_run_v2_service_iam_member` resources in `infrastructure/production/iam.tf` with `google_cloud_run_v2_service_iam_binding` resources. Each new resource declares the full list of members for `roles/run.invoker` on its service. Use the existing resource names and deployment references.

| Service           | OpenTofu resource label      | Complete member list                                         |
| ----------------- | ---------------------------- | ------------------------------------------------------------ |
| `private-api`     | `api_owner_invoker`          | `user:${var.owner_email}`                                    |
| `plaid-link-task` | `task_caller_worker_invoker` | `serviceAccount:${google_service_account.task_caller.email}` |
| `plaid-webhook`   | `webhook_public_invoker`     | `allUsers`                                                   |

`allUsers` allows anyone to send a request to the webhook. Plaid's signature verification continues to determine whether the webhook processes that request.

Set `invoker_iam_disabled = false` explicitly on the `private_api` and `link_task` service resources in `infrastructure/production/cloud_run.tf`. This enables the Cloud Run Invoker IAM check, so both private services require authorization to run. Preserve the existing identity token audience settings, which specify which service a token is valid for. [Cloud Run IAM check](https://docs.cloud.google.com/run/docs/securing/managing-access#invoker_check) · [Google provider service settings](https://github.com/hashicorp/terraform-provider-google/blob/v7.46.2/website/docs/r/cloud_run_v2_service.html.markdown)

The new bindings control only the specified role on each service, with no IAM conditions. An IAM condition is an additional rule that limits when the permission applies. Controlling these particular bindings protects the intended access lists while leaving other roles and conditional bindings available for separate review. [Google provider binding behavior](https://github.com/hashicorp/terraform-provider-google/blob/v7.46.2/google/tpgiamresource/resource_iam_binding.go)

Keep using the existing Google Cloud Storage backend for OpenTofu state. State records which cloud resources OpenTofu manages. The proposal changes infrastructure access settings and requires no changes to financial records, credentials or application code.

## Check who can actually call the private services

Google Cloud permissions can also be granted on the entire project or on a folder or organization that contains the project. Each service inherits applicable permissions from those levels. Other roles can also include the permission to call Cloud Run (`run.routes.invoke`). For example, a project Owner can invoke both services, even with the worker's direct Invoker role granted only to the task caller. The three new bindings alone cannot control these additional permissions. [IAM inheritance](https://docs.cloud.google.com/iam/docs/allow-policies#policy-inheritance) · [Cloud Run roles and permissions](https://docs.cloud.google.com/iam/docs/roles-permissions/run#run.routes.invoke)

Issue #50 therefore requires a review of the actual permissions on both private services and the Common Cents project. Project-level IAM grants are within the scope of this deployment because the project contains only its infrastructure. Review permissions inherited from any folder or organization that contains the project as well.

- Identify all roles that grant `run.routes.invoke`, including custom roles, and who has those roles. Account for any conditions, group memberships and other IAM restrictions that affect access.
- Check that the owner can call the private API and the task caller can call the worker. The owner's administrative permissions and the required service agents (identities that Google uses to operate cloud services) are part of the existing infrastructure trust boundary. Record any invocation permission they have and why it exists.
- Identify any other caller who can invoke either private service. If a grant is unexpected, report the identity, role and where the grant is configured. Identify the appropriate correction for any such service or project grant. Review permissions inherited from a folder or organization with the owner before making changes at those levels.

The review must establish the intended access boundary before the issue is complete. If permissions cannot be inspected or a finding remains unresolved, report that part of the review as incomplete. Keep the review's live IAM details private. [Google Cloud IAM review](https://docs.cloud.google.com/iam/docs/granting-changing-revoking-access#view-current-access) · [Service agents](https://docs.cloud.google.com/iam/docs/service-account-types#service-agents)

## Validation

The implementation must meet the following conditions.

- The refreshed OpenTofu plan shows that the three binding resources manage the exact member lists in the table. Refreshing means comparing the configuration with the actual cloud settings. An unexpected member must appear as a removal in the plan, and a missing required member must appear as an addition. Record whether any actual drift was observed.
- Inspect the deployed IAM policies to confirm the three complete direct member lists, and check that the private API and worker both have the Invoker IAM check enabled. The final refreshed plan must show no remaining differences related to these settings.
- Complete the separate review of effective invocation permissions for the two private services. Report any unresolved access concerns.
- Run `npm run infra:fmt`, `npm run infra:validate` with the required escalated sandbox permissions, and the full `npm test` suite after implementation.

The permissions review will determine which additional service or project grants, if any, need to change. Any necessary folder or organization IAM changes require a decision based on the actual findings. The proposed configuration requires the owner's approval before implementation.
