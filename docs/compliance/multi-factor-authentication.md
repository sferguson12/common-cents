# Attest that your organization has implemented multi-factor authentication (MFA) on the consumer-facing application where Plaid Link is deployed

**Attestation:** The [private API is configured for authenticated Cloud Run invocation](../../infrastructure/production/cloud_run.tf), with the caller granted by [IAM configuration](../../infrastructure/production/iam.tf). Institution linking uses Plaid Hosted Link, and Apps Script calls the private API using its Google identity token.
