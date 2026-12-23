# Prerequisites

Common Cents is self-hosted software. Each individual sets up and operates their own spreadsheet, Google Cloud resources, and Plaid access. Common Cents provides the source code and infrastructure definitions; it does not provide accounts, credentials, cloud resources, or Plaid access.

## Google Sheets and Apps Script

- A Google account that can create and edit a Google spreadsheet and its bound Apps Script project.
- The Apps Script API enabled for that Google account.

These are the Google account prerequisites for setting up the spreadsheet application. The Plaid integration adds the cloud and Plaid requirements below.

## Local development tools

- Git and Node.js 26 with npm.
- Google Cloud CLI access for managing and deploying Google Cloud resources.
- A browser for Google Sheets, Apps Script, Google Cloud, and Plaid.

Repository setup installs the project’s build and deployment tooling. See [Getting started](../GETTING_STARTED.md) for the local setup and Apps Script deployment details.

## Google Cloud for Plaid integration

- A Google Cloud account and project that the individual can administer. The project needs billing enabled and permissions to enable services, create resources and service identities, and configure IAM.
- A Google Cloud Storage bucket for OpenTofu state, created before initializing the infrastructure.

The [Google Cloud architecture guide](gcp-architecture.md) describes the resources and deployment configuration.

## Plaid for institution connections

- An individual Plaid developer account.
- Production access approved directly by Plaid for that account.
- The account’s Plaid credentials, which the individual configures in their own Google Cloud deployment.

Common Cents does not provide Plaid accounts, credentials, or Production access. See the [Plaid connection overview](../README.md#plaid-connection) for how the application uses Plaid.
