# Update npm dependencies and enforce the audit threshold

**Status:** Proposal for human review and approval before implementation.

**Related issue:** [Common Cents #113](https://github.com/sferguson12/common-cents/issues/113).

## Dependency policy

Add the following settings to a tracked `.npmrc` at the repository root.

```ini
min-release-age=3
ignore-scripts=true
```

The release age is in days and requires npm to wait 72 hours before resolving newly published dependency versions. `npm ci` continues to install the committed lockfile. Set `engines.npm` to `>=11.10.0` in the manifests and require that minimum in development and build environments, since that release introduced `min-release-age`. Include the shared `.npmrc` when staging each standalone Cloud Run package for deployment. [npm configuration](https://docs.npmjs.com/cli/v11/using-npm/config/) · [npm 11.10.0 release notes](https://github.com/npm/cli/releases/tag/v11.10.0)

The 72-hour waiting period reduces exposure to supply chain attacks by giving maintainers, security researchers and registry operators time to detect and remove malicious or compromised package releases before those versions become eligible. Common Cents prioritizes this protection and accepts that the same waiting period can delay newly published security fixes.

Add guidance to `AGENTS.md` requiring agents to:

- Check the registry and always prefer the latest stable eligible version when adding or updating a dependency, unless there is a compelling reason to use an earlier version. Document the reason.
- Respect the 72-hour release age and keep automatic package scripts disabled. Update package declarations and lockfiles together.

Disabling lifecycle scripts prevents dependency installation from automatically executing package code with development or build environment permissions. Explicit project scripts such as `npm test` and `gcp-build` still run. If a dependency genuinely requires installation setup, document the reason and use a reviewed, targeted command with the general script prohibition enabled. [npm ignore-scripts](https://docs.npmjs.com/cli/v11/using-npm/config/#ignore-scripts)

## Update dependencies

1. Apply the dependency policy before updating packages. Run `npm outdated --all` and `npm audit` to review direct and transitive dependencies in all four dependency trees.
2. Update direct dependencies to their latest eligible releases, including major upgrades. Review release notes, compatibility and necessary code changes. Update transitive dependencies through compatible parent versions. Resolve vulnerability, engine and deprecation warnings where upstream releases permit it. Avoid blanket forced audit fixes or incompatible overrides.
3. Update the root manifest and lockfile and the manifests and standalone lockfiles for `private-api`, `webhook` and `link-task`. Resolve each standalone lockfile in an isolated directory with the shared `.npmrc`, because Cloud Run deployments use these lockfiles independently of the root workspace installation.
4. Document any deferred dependency updates or remaining warnings and their reasons.

## Audit gate

Add the following command to `.github/workflows/pull-request.yml` before dependency installation, covering the root lockfile and all three independent Cloud Run lockfiles, including development dependencies. Audit each standalone package in isolation.

```sh
npm audit --package-lock-only --audit-level=high
```

High and critical findings, or an unsuccessful audit request, fail the checks. Moderate and lower findings remain visible and allow the build to proceed. [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit/)

## Validation

- Verify the release age and script policies work with the selected npm version. Perform clean installs from all four lockfiles and confirm that any required dependency setup works.
- Confirm the audit gate accepts moderate findings and fails for higher severities. Report final audit results and remaining warnings for each lockfile.
- Run the full test suite, type checks, lint, formatting and applicable configuration, coverage and Mermaid checks. Build Apps Script and each Cloud Run function with the updated dependencies and verify the Functions Framework HTTP interfaces remain compatible.
