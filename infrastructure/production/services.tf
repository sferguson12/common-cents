resource "google_artifact_registry_repository" "functions" {
  project       = var.project_id
  location      = var.region
  repository_id = "cloud-run-source-deploy"
  description   = "Cloud Run source deployment images for Common Cents."
  format        = "DOCKER"

  depends_on = [google_project_service.required]
}


resource "google_firestore_database" "default" {
  project     = var.project_id
  name        = "(default)"
  location_id = var.region
  type        = "FIRESTORE_NATIVE"

  depends_on = [google_project_service.required]
}


resource "google_firestore_field" "link_session_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "linkSessions"
  field      = "expiresAt"

  ttl_config {}
}

resource "google_firestore_field" "transaction_batch_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "batches"
  field      = "expiresAt"
  ttl_config {}
}

resource "google_firestore_field" "transaction_batch_page_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "transactionBatchPages"
  field      = "expiresAt"
  ttl_config {}
}

resource "google_firestore_field" "balance_batch_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "balanceBatches"
  field      = "expiresAt"
  ttl_config {}
}

resource "google_firestore_field" "webhook_event_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "webhookEvents"
  field      = "expiresAt"
  ttl_config {}
}


resource "google_secret_manager_secret" "plaid_api" {
  project   = var.project_id
  secret_id = local.plaid_api_secret_id

  replication {
    user_managed {
      replicas {
        location = var.region
      }
    }
  }

  depends_on = [google_project_service.required]
}


resource "google_cloud_tasks_queue" "link_completions" {
  project  = var.project_id
  location = var.region
  name     = local.task_queue_id

  rate_limits {
    max_concurrent_dispatches = 1
  }

  retry_config {
    max_attempts       = 3
    max_backoff        = "10s"
    min_backoff        = "5s"
    max_doublings      = 1
    max_retry_duration = "0s"
  }

  stackdriver_logging_config {
    sampling_ratio = 1.0
  }

  depends_on = [google_project_service.required]
}

resource "google_cloud_tasks_queue" "transaction_sync" {
  project  = var.project_id
  location = var.region
  name     = local.transaction_sync_queue_id

  rate_limits {
    max_concurrent_dispatches = 1
  }

  retry_config {
    max_attempts       = 3
    max_backoff        = "10s"
    min_backoff        = "5s"
    max_doublings      = 1
    max_retry_duration = "0s"
  }

  stackdriver_logging_config {
    sampling_ratio = 1.0
  }

  depends_on = [google_project_service.required]
}
