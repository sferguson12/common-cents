variable "project_id" {
  description = "Google Cloud project to configure. The project and billing account must already exist."
  type        = string

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{4,28}[a-z0-9]$", var.project_id))
    error_message = "project_id must be a valid Google Cloud project ID."
  }
}

variable "region" {
  description = "Region for Cloud Run, Firestore, Cloud Tasks, Artifact Registry, and build artifacts."
  type        = string
  default     = "us-east4"
}

variable "owner_email" {
  description = "Google account that invokes the private API from the bound Apps Script project."
  type        = string
}

variable "apps_script_oauth_client_id" {
  description = "OAuth client ID used as the custom audience for Apps Script identity tokens."
  type        = string
}

variable "plaid_client_id" {
  description = "Plaid Sandbox client ID. Plaid Sandbox remains the only API environment in this deployment."
  type        = string
}
