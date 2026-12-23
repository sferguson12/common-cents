# Attest that your organization monitors end-of-life (EOL) software in use and updates policies to include EOL management practices

**Attestation:** The [pull-request workflow](../../.github/workflows/pull-request.yml) and Cloud Run deployment use Node.js 26. The workflow audits production dependencies with `npm audit`, and dependency/runtime versions are declared in the project manifests and infrastructure definitions.
