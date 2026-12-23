<img src="assets/images/common-cents-logo-transparent.png" align="right" width="200" alt="Common Cents logo">

# Common Cents

Common Cents is a self-hosted, Google Sheets-based personal finance management project built around a simple idea: spend less than you earn. It aims to make it easier to understand where money goes and manage personal finances, supporting the path toward financial independence.

The project is designed to keep financial data, credentials, and supporting infrastructure under each user's control. Google Sheets serves as the primary platform for storing and reporting financial information, with users managing their own cloud infrastructure.

## What it does

Common Cents provides a spreadsheet workflow for recording and reviewing personal finances. Its Apps Script project initializes a workbook with structured tabs for accounts, transactions, categories, balance history, paycheck setup, and import settings. Owners can add transactions and balance updates manually, import transactions from CSV files, match related manual and imported transactions, reconcile accounts against statements, and record paycheck transactions from configured income and deduction details.

The workbook includes reports for account balances, transaction activity, cash flow forecasts, and balance history. The reports use the workbook's account, transaction, and balance history data to help review spending and track balances over time.

## Plaid connection

The optional Plaid integration uses Plaid Hosted Link to connect an institution and Plaid's Transactions product to sync posted transaction changes and balance snapshots. The owner reviews and maps returned accounts. Transaction changes are staged in the owner's Firestore database, then imported into the Google spreadsheet by account. Pending transactions, investment holdings, and investment transactions are not imported.

Each individual creates their own Plaid developer account and applies directly to Plaid for Production access. Common Cents provides source code and infrastructure definitions; it does not provide Plaid accounts, credentials, or Production access.

The Apps Script project and Google Cloud resources are provisioned by the owner. Plaid credentials are stored in Google Secret Manager; the Cloud Run services use Firestore for connection records and staged imports. The spreadsheet calls an authenticated private API, while Plaid sends webhook notifications to a public webhook service that queues background work. The Cloud Run services do not have Google Sheets access; spreadsheet writes happen in the owner's Apps Script project.

## Architecture and deployment

- [Prerequisites](docs/prerequisites.md) summarizes the accounts and tools needed to run Common Cents and its Plaid integration.
- [Google Cloud architecture](docs/gcp-architecture.md) describes the Plaid data flow, Cloud Run services, queues, Firestore, Secret Manager, and OpenTofu state.
- [Getting started](GETTING_STARTED.md) covers creating and configuring the bound Apps Script project, building and deploying Apps Script, and connecting it to the private API.
- [Reporting tabs](docs/reporting-tabs.md) describes how workbook tables, reports, and their calculation sheets fit together.
- [Compliance statements](docs/compliance/README.md) describes how the source code addresses common security and data-handling attestations.

## Reporting work

When opening an issue, choose the matching form from GitHub's issue template chooser:

- **Bug report** for behavior that is incorrect or broken.
- **Feature request** for a user-facing capability or improvement.
- **Maintenance task** for non-user-facing engineering work, such as refactoring or infrastructure changes.
- **Epic** for a larger outcome coordinated across multiple issues.

## Local Git hooks

Enable the repository's local hooks in each clone with:

```sh
git config core.hooksPath .githooks
```

The pre-commit hook blocks commits made directly on `main`.
