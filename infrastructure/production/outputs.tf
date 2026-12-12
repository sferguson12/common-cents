output "private_api_url" {
  description = "Private Cloud Run API URL configured for the Apps Script custom audience."
  value       = google_cloud_run_v2_service.private_api.uri
}

output "webhook_url" {
  description = "Public Plaid webhook URL. Plaid signatures must be verified by the service."
  value       = google_cloud_run_v2_service.webhook.uri
}

output "link_task_url" {
  description = "Private Cloud Run Link task processor URL used by Cloud Tasks."
  value       = google_cloud_run_v2_service.link_task.uri
}

output "plaid_api_secret_resource" {
  description = "Secret Manager resource for the manually seeded Plaid Sandbox API secret."
  value       = google_secret_manager_secret.plaid_api.id
}

output "link_completion_queue_name" {
  description = "Fully-qualified name of the Cloud Tasks Link completion queue."
  value       = "projects/${var.project_id}/locations/${var.region}/queues/${local.task_queue_id}"
}

output "service_account_emails" {
  description = "Runtime, task-caller, and source-build service account emails."
  value = {
    api_runtime     = google_service_account.api_runtime.email
    webhook_runtime = google_service_account.webhook_runtime.email
    link_task       = google_service_account.link_task_runtime.email
    task_caller     = google_service_account.task_caller.email
    build           = google_service_account.build.email
  }
}

output "source_deployment_context" {
  description = "Google Cloud project and region used for source deployments."
  value = {
    project_id = var.project_id
    region     = var.region
  }
}

# Source deployments use these infrastructure-owned target values. OpenTofu
# ignores the resulting code revisions.
output "source_deployment_targets" {
  description = "Service, function entry point, runtime identity, and build identity for source deployments."
  value = {
    api = {
      service                 = google_cloud_run_v2_service.private_api.name
      function                = local.function_targets.api
      runtime_service_account = google_service_account.api_runtime.email
      build_service_account   = google_service_account.build.name
    }
    webhook = {
      service                 = google_cloud_run_v2_service.webhook.name
      function                = local.function_targets.webhook
      runtime_service_account = google_service_account.webhook_runtime.email
      build_service_account   = google_service_account.build.name
    }
    link_task = {
      service                 = google_cloud_run_v2_service.link_task.name
      function                = local.function_targets.worker
      runtime_service_account = google_service_account.link_task_runtime.email
      build_service_account   = google_service_account.build.name
    }
  }
}
