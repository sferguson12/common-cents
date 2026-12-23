# Attest that your organization has implemented centralized identity and access management solutions

**Attestation:** The [IAM definitions](../../infrastructure/production/iam.tf) grant private API invocation to the configured Google identity and assign separate Google service accounts to runtime services. The [Cloud Run definitions](../../infrastructure/production/cloud_run.tf) set the Apps Script token audience for the private API.
