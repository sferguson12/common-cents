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
  value       = google_cloud_tasks_queue.link_completions.name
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

# Deploy a disposable function-framework entry point first, then the real
# function from the owner's machine. Use each same command shape with the
# selected source directory; OpenTofu ignores the resulting code revisions.
output "source_deployment_targets" {
  description = "Service, function entry point, runtime identity, and build identity for dummy then real source deployment with gcloud run deploy --source."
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

output "source_deployment_command_template" {
  description = "Use first with a dummy function source directory, then repeat with the real source directory for each source_deployment_targets entry."
  value       = "gcloud run deploy <SERVICE> --source <DUMMY_OR_REAL_SOURCE_DIRECTORY> --function <FUNCTION> --base-image nodejs26 --service-account <RUNTIME_SERVICE_ACCOUNT_EMAIL> --build-service-account <BUILD_SERVICE_ACCOUNT_RESOURCE> --project ${var.project_id} --region ${var.region}"
}
