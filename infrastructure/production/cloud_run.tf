resource "google_cloud_run_v2_service" "private_api" {
  project              = var.project_id
  name                 = local.service_names.api
  location             = var.region
  ingress              = "INGRESS_TRAFFIC_ALL"
  custom_audiences     = [var.apps_script_oauth_client_id]
  invoker_iam_disabled = false
  deletion_protection  = false

  template {
    service_account = google_service_account.api_runtime.email

    containers {
      # OpenTofu creates the placeholder service. Deploy dummy, then real,
      # function source from the owner's machine with `gcloud run deploy --source`.
      # The lifecycle rule below leaves those source-built revisions intact.
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }

      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }
      env {
        name  = "FIRESTORE_DATABASE_ID"
        value = google_firestore_database.default.name
      }
      env {
        name  = "PLAID_API_BASE_URL"
        value = "https://sandbox.plaid.com"
      }
      env {
        name  = "PLAID_CLIENT_ID"
        value = var.plaid_client_id
      }
      env {
        name  = "PLAID_API_SECRET_RESOURCE"
        value = google_secret_manager_secret.plaid_api.id
      }
      env {
        name  = "PLAID_WEBHOOK_URL"
        value = "${google_cloud_run_v2_service.webhook.uri}/plaid/webhook"
      }
    }
  }

  depends_on = [
    google_project_iam_member.build_role,
    google_service_account_iam_member.cloud_run_can_use_build_identity,
    google_artifact_registry_repository_iam_member.build_artifact_access,
    google_service_account_iam_member.owner_can_deploy_sources,
  ]

  lifecycle {
    ignore_changes = [
      build_config,
      client,
      client_version,
      template[0].containers[0].base_image_uri,
      template[0].containers[0].image,
    ]
  }
}


resource "google_cloud_run_v2_service" "webhook" {
  project             = var.project_id
  name                = local.service_names.webhook
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = false

  template {
    service_account = google_service_account.webhook_runtime.email

    containers {
      # Run dummy, then real, function source with `gcloud run deploy --source`.
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }

      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }
      env {
        name  = "FIRESTORE_DATABASE_ID"
        value = google_firestore_database.default.name
      }
      env {
        name  = "PLAID_API_BASE_URL"
        value = "https://sandbox.plaid.com"
      }
      env {
        name  = "PLAID_CLIENT_ID"
        value = var.plaid_client_id
      }
      env {
        name  = "PLAID_API_SECRET_RESOURCE"
        value = google_secret_manager_secret.plaid_api.id
      }
      env {
        name  = "LINK_COMPLETION_QUEUE"
        value = "projects/${var.project_id}/locations/${var.region}/queues/${local.task_queue_id}"
      }
      env {
        name  = "TRANSACTION_SYNC_QUEUE"
        value = "projects/${var.project_id}/locations/${var.region}/queues/${local.transaction_sync_queue_id}"
      }
      env {
        name  = "TRANSACTION_SYNC_TASK_URL"
        value = "${google_cloud_run_v2_service.link_task.uri}/plaid/tasks/transaction-sync"
      }
      env {
        name  = "TASK_CALLER_SERVICE_ACCOUNT"
        value = google_service_account.task_caller.email
      }
      env {
        name  = "LINK_TASK_URL"
        value = "${google_cloud_run_v2_service.link_task.uri}/plaid/link-completion"
      }
    }
  }

  depends_on = [
    google_project_iam_member.build_role,
    google_service_account_iam_member.cloud_run_can_use_build_identity,
    google_artifact_registry_repository_iam_member.build_artifact_access,
    google_service_account_iam_member.owner_can_deploy_sources,
  ]

  lifecycle {
    ignore_changes = [
      build_config,
      client,
      client_version,
      template[0].containers[0].base_image_uri,
      template[0].containers[0].image,
    ]
  }
}


resource "google_cloud_run_v2_service" "link_task" {
  project              = var.project_id
  name                 = local.service_names.worker
  location             = var.region
  ingress              = "INGRESS_TRAFFIC_ALL"
  invoker_iam_disabled = false
  deletion_protection  = false

  template {
    service_account = google_service_account.link_task_runtime.email

    containers {
      # Run dummy, then real, function source with `gcloud run deploy --source`.
      image = "us-docker.pkg.dev/cloudrun/container/hello"

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }

      env {
        name  = "GOOGLE_CLOUD_PROJECT"
        value = var.project_id
      }
      env {
        name  = "FIRESTORE_DATABASE_ID"
        value = google_firestore_database.default.name
      }
      env {
        name  = "PLAID_API_BASE_URL"
        value = "https://sandbox.plaid.com"
      }
      env {
        name  = "PLAID_CLIENT_ID"
        value = var.plaid_client_id
      }
      env {
        name  = "PLAID_API_SECRET_RESOURCE"
        value = google_secret_manager_secret.plaid_api.id
      }
      env {
        name  = "LINK_SECRET_PREFIX"
        value = local.link_secret_prefix
      }
      env {
        name  = "ITEM_SECRET_PREFIX"
        value = local.item_secret_prefix
      }
      env {
        name  = "TRANSACTION_SYNC_QUEUE"
        value = "projects/${var.project_id}/locations/${var.region}/queues/${local.transaction_sync_queue_id}"
      }
      env {
        name  = "TASK_CALLER_SERVICE_ACCOUNT"
        value = google_service_account.task_caller.email
      }
    }
  }

  depends_on = [
    google_project_iam_member.build_role,
    google_service_account_iam_member.cloud_run_can_use_build_identity,
    google_artifact_registry_repository_iam_member.build_artifact_access,
    google_service_account_iam_member.owner_can_deploy_sources,
  ]

  lifecycle {
    ignore_changes = [
      build_config,
      client,
      client_version,
      template[0].containers[0].base_image_uri,
      template[0].containers[0].image,
    ]
  }
}
