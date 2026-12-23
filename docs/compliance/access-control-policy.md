# Attest that your organization has implemented a defined and documented access control policy

**Attestation:** The [IAM definitions](../../infrastructure/production/iam.tf) assign service-specific Firestore and Secret Manager permissions, restrict private API invocation to the configured Google identity, and restrict the task processor to the Cloud Tasks caller. The public webhook verifies Plaid signatures in [webhook verification](../../src/cloud-run/webhook/plaid-webhook-verification.ts).
