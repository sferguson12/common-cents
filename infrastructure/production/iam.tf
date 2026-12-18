resource "google_project_iam_custom_role" "api_firestore" {
  project     = var.project_id
  role_id     = "commonCentsPlaidApiFirestore"
  title       = "Common Cents Plaid API Firestore access"
  description = "Read Plaid records and update whole-batch import acknowledgments for the private API."
  permissions = [
    "datastore.databases.get",
    "datastore.entities.create",
    "datastore.entities.get",
    "datastore.entities.list",
    "datastore.entities.update",
  ]

  depends_on = [google_project_service.required]
}


resource "google_project_iam_custom_role" "webhook_firestore" {
  project     = var.project_id
  role_id     = "commonCentsPlaidWebhookFirestore"
  title       = "Common Cents Plaid webhook Firestore access"
  description = "Read and update link-session documents for verified Plaid callbacks."
  permissions = [
    "datastore.databases.get",
    "datastore.entities.create",
    "datastore.entities.get",
    "datastore.entities.update",
  ]

  depends_on = [google_project_service.required]
}


resource "google_project_iam_custom_role" "link_task_firestore" {
  project     = var.project_id
  role_id     = "commonCentsPlaidLinkTaskFirestore"
  title       = "Common Cents Plaid Link task Firestore access"
  description = "Read and checkpoint link sessions and create Item metadata."
  permissions = [
    "datastore.databases.get",
    "datastore.entities.create",
    "datastore.entities.get",
    "datastore.entities.update",
  ]

  depends_on = [google_project_service.required]
}


resource "google_project_iam_member" "api_firestore" {
  project = var.project_id
  role    = google_project_iam_custom_role.api_firestore.name
  member  = "serviceAccount:${google_service_account.api_runtime.email}"
}


resource "google_project_iam_member" "webhook_firestore" {
  project = var.project_id
  role    = google_project_iam_custom_role.webhook_firestore.name
  member  = "serviceAccount:${google_service_account.webhook_runtime.email}"
}


resource "google_project_iam_member" "link_task_firestore" {
  project = var.project_id
  role    = google_project_iam_custom_role.link_task_firestore.name
  member  = "serviceAccount:${google_service_account.link_task_runtime.email}"
}


resource "google_project_iam_custom_role" "webhook_link_secrets" {
  project     = var.project_id
  role_id     = "commonCentsPlaidWebhookLinkSecrets"
  title       = "Common Cents Plaid webhook temporary-token secrets"
  description = "Create and append versions to short-lived Link public-token secrets."
  permissions = [
    "secretmanager.secrets.get",
    "secretmanager.versions.add",
    "secretmanager.versions.get",
  ]

  depends_on = [google_project_service.required]
}


resource "google_project_iam_custom_role" "link_task_temp_secrets" {
  project     = var.project_id
  role_id     = "commonCentsPlaidLinkTaskTempSecrets"
  title       = "Common Cents Plaid Link task temporary-token secrets"
  description = "Read and remove temporary Link public-token secrets."
  permissions = [
    "secretmanager.secrets.delete",
    "secretmanager.secrets.get",
    "secretmanager.versions.access",
    "secretmanager.versions.get",
  ]

  depends_on = [google_project_service.required]
}


resource "google_project_iam_custom_role" "link_task_item_secrets" {
  project     = var.project_id
  role_id     = "commonCentsPlaidLinkTaskItemSecrets"
  title       = "Common Cents Plaid Link task Item-token secrets"
  description = "Read and write durable Item access-token secrets."
  permissions = [
    "secretmanager.secrets.get",
    "secretmanager.versions.access",
    "secretmanager.versions.add",
    "secretmanager.versions.get",
  ]

  depends_on = [google_project_service.required]
}


resource "google_project_iam_custom_role" "secret_create" {
  project     = var.project_id
  role_id     = "commonCentsPlaidSecretCreate"
  title       = "Common Cents Plaid secret creation"
  description = "Create Secret Manager containers for temporary Link and Item tokens."
  permissions = ["secretmanager.secrets.create"]

  depends_on = [google_project_service.required]
}


resource "google_project_iam_member" "webhook_link_secrets" {
  project = var.project_id
  role    = google_project_iam_custom_role.webhook_link_secrets.name
  member  = "serviceAccount:${google_service_account.webhook_runtime.email}"

  condition {
    title       = "Temporary Plaid Link secrets only"
    description = "Limits Link callback secret operations to the temporary-secret prefix."
    expression  = "resource.name.startsWith(\"${local.secret_resource_prefix}${local.link_secret_prefix}\")"
  }
}


resource "google_project_iam_member" "link_task_temp_secrets" {
  project = var.project_id
  role    = google_project_iam_custom_role.link_task_temp_secrets.name
  member  = "serviceAccount:${google_service_account.link_task_runtime.email}"

  condition {
    title       = "Temporary Plaid Link secrets only"
    description = "Limits temporary-token access and cleanup to Link session secrets."
    expression  = "resource.name.startsWith(\"${local.secret_resource_prefix}${local.link_secret_prefix}\")"
  }
}


resource "google_project_iam_member" "link_task_item_secrets" {
  project = var.project_id
  role    = google_project_iam_custom_role.link_task_item_secrets.name
  member  = "serviceAccount:${google_service_account.link_task_runtime.email}"

  condition {
    title       = "Plaid Item secrets only"
    description = "Limits durable token writes to Plaid Item secrets."
    expression  = "resource.name.startsWith(\"${local.secret_resource_prefix}${local.item_secret_prefix}\")"
  }
}


resource "google_project_iam_member" "webhook_secret_create" {
  for_each = {
    webhook = google_service_account.webhook_runtime.email
    worker  = google_service_account.link_task_runtime.email
  }

  project = var.project_id
  role    = google_project_iam_custom_role.secret_create.name
  member  = "serviceAccount:${each.value}"
}


resource "google_project_iam_member" "build_role" {
  project = var.project_id
  role    = "roles/run.builder"
  member  = "serviceAccount:${google_service_account.build.email}"
}


resource "google_service_account" "api_runtime" {
  project      = var.project_id
  account_id   = "cc-plaid-api"
  display_name = "Common Cents Plaid API runtime"

  depends_on = [google_project_service.required]
}


resource "google_service_account" "webhook_runtime" {
  project      = var.project_id
  account_id   = "cc-plaid-webhook"
  display_name = "Common Cents Plaid webhook runtime"

  depends_on = [google_project_service.required]
}


resource "google_service_account" "link_task_runtime" {
  project      = var.project_id
  account_id   = "cc-plaid-link-task"
  display_name = "Common Cents Plaid Link task runtime"

  depends_on = [google_project_service.required]
}


resource "google_service_account" "task_caller" {
  project      = var.project_id
  account_id   = "cc-plaid-task-caller"
  display_name = "Common Cents Cloud Tasks caller"

  depends_on = [google_project_service.required]
}


resource "google_service_account" "build" {
  project      = var.project_id
  account_id   = "cc-cloud-run-build"
  display_name = "Common Cents Cloud Run source build"

  depends_on = [google_project_service.required]
}


resource "google_secret_manager_secret_iam_member" "plaid_api_access" {
  for_each = {
    api     = google_service_account.api_runtime.email
    webhook = google_service_account.webhook_runtime.email
    worker  = google_service_account.link_task_runtime.email
  }

  project   = var.project_id
  secret_id = google_secret_manager_secret.plaid_api.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${each.value}"
}


resource "google_artifact_registry_repository_iam_member" "build_artifact_access" {
  project    = var.project_id
  location   = var.region
  repository = google_artifact_registry_repository.functions.name
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.build.email}"
}


resource "google_service_account_iam_member" "cloud_run_can_use_build_identity" {
  service_account_id = google_service_account.build.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:service-${data.google_project.current.number}@serverless-robot-prod.iam.gserviceaccount.com"
}


resource "google_service_account_iam_member" "owner_can_deploy_sources" {
  for_each = {
    api     = google_service_account.api_runtime.name
    webhook = google_service_account.webhook_runtime.name
    worker  = google_service_account.link_task_runtime.name
    build   = google_service_account.build.name
  }

  service_account_id = each.value
  role               = "roles/iam.serviceAccountUser"
  member             = "user:${var.owner_email}"
}


resource "google_cloud_run_v2_service_iam_binding" "api_owner_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.private_api.name
  role     = "roles/run.invoker"
  members  = ["user:${var.owner_email}"]
}


resource "google_cloud_run_v2_service_iam_binding" "webhook_public_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.webhook.name
  role     = "roles/run.invoker"
  members  = ["allUsers"]
}


resource "google_cloud_run_v2_service_iam_binding" "task_caller_worker_invoker" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.link_task.name
  role     = "roles/run.invoker"
  members  = ["serviceAccount:${google_service_account.task_caller.email}"]
}


resource "google_cloud_tasks_queue_iam_member" "webhook_enqueuer" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_tasks_queue.link_completions.name
  role     = "roles/cloudtasks.enqueuer"
  member   = "serviceAccount:${google_service_account.webhook_runtime.email}"
}

resource "google_cloud_tasks_queue_iam_member" "webhook_transaction_sync_enqueuer" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_tasks_queue.transaction_sync.name
  role     = "roles/cloudtasks.enqueuer"
  member   = "serviceAccount:${google_service_account.webhook_runtime.email}"
}

resource "google_cloud_tasks_queue_iam_member" "link_task_transaction_sync_enqueuer" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_tasks_queue.transaction_sync.name
  role     = "roles/cloudtasks.enqueuer"
  member   = "serviceAccount:${google_service_account.link_task_runtime.email}"
}


resource "google_service_account_iam_member" "webhook_can_use_task_caller" {
  service_account_id = google_service_account.task_caller.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.webhook_runtime.email}"
}

resource "google_service_account_iam_member" "link_task_can_use_task_caller" {
  service_account_id = google_service_account.task_caller.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.link_task_runtime.email}"
}
