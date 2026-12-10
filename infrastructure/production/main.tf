locals {
  service_names = {
    api     = "common-cents-plaid-api"
    webhook = "common-cents-plaid-webhook"
    worker  = "common-cents-plaid-link-task"
  }

  function_targets = {
    api     = "plaidPrivateApi"
    webhook = "plaidWebhook"
    worker  = "plaidLinkTask"
  }

  plaid_api_secret_id = "plaid-sandbox-secret"
  item_secret_prefix  = "plaid-sandbox-item-"
  link_secret_prefix  = "plaid-sandbox-link-"
  task_queue_id       = "plaid-link-completions"

  required_services = toset([
    "artifactregistry.googleapis.com",
    "cloudbuild.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "cloudtasks.googleapis.com",
    "firestore.googleapis.com",
    "iam.googleapis.com",
    "run.googleapis.com",
    "secretmanager.googleapis.com",
    "serviceusage.googleapis.com",
    "storage.googleapis.com",
  ])

  secret_resource_prefix = "projects/${data.google_project.current.number}/secrets/"
}


data "google_project" "current" {
  project_id = var.project_id
}


resource "google_project_service" "required" {
  for_each = local.required_services

  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}
