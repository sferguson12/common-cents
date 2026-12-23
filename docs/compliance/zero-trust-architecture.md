# Attest that your organization has implemented a zero trust access architecture

**Attestation:** Common Cents configures authenticated invocation for the [private API and task processor](../../infrastructure/production/iam.tf), gives runtime services separate IAM permissions, and verifies Plaid webhook signatures and request age in [webhook verification](../../src/cloud-run/webhook/plaid-webhook-verification.ts). These controls authorize calls by caller identity and request signature.
