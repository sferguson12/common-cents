terraform {
  required_version = ">= 1.9.0"

  backend "gcs" {
    bucket = "common-cents-517203-opentofu-state"
    prefix = "common-cents/production"
  }

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.18"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}
