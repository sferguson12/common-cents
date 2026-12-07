# Common Cents — Agent Instructions

## Project context

Common Cents is a self-hosted, Google Sheets-based personal finance management platform built around **spend less than you earn**. Financial independence begins with understanding where your money goes.

The project aims to make tracking, understanding, and managing personal finances simple and extensible while keeping financial data, credentials, and supporting infrastructure under the user's control.

This is a greenfield project. No application implementation, development tooling, or repository structure has been established.

## Project invariant: sole user and no backward compatibility

The project owner is the only user and expects to remain the only user for a very long time, possibly forever. Do not assume other users, existing installations, or future public adoption when designing or implementing changes.

There are no previous users or previously initialized user spreadsheets. Backward compatibility is not required at this phase. Do not complicate changes with compatibility layers, legacy fallbacks, or migrations for earlier versions. Change the current design and implementation directly to satisfy current requirements.

## Architectural principles

- Preserve user ownership of financial data, credentials, and infrastructure.
- Keep the platform self-hosted: no centralized application service or multi-tenant architecture. Users provision and manage their own cloud infrastructure.
- Use Google Sheets as the primary financial data store and reporting platform.
- Prefer the simplest solution that satisfies established requirements. Introduce complexity only for an actual requirement.
- Support extensibility through consistent data schemas and shared capabilities when justified by approved requirements.
- Treat financial data as sensitive. Minimize permissions, credential exposure, and external trust dependencies.
- Build and validate functionality in small, independently verifiable steps.
- Favor readable, conventional, maintainable implementations over clever solutions or unnecessary abstractions.

## Established technology decisions

- Application language: TypeScript for Google Apps Script and Node.js components.
- Spreadsheet platform: Google Sheets.
- Spreadsheet integration: Google Apps Script with the V8 runtime; transpile TypeScript to JavaScript.
- Cloud platform: Google Cloud Platform (GCP).
- Cloud compute: primarily Cloud Run functions using Node.js 24.
- Infrastructure management: infrastructure as code.

Google Apps Script and Node.js are distinct execution environments. Apps Script code must not assume Node.js APIs or Node.js-specific dependencies are available. Shared code must be compatible with every execution environment in which it is used.

Repository tooling is npm, TypeScript, esbuild, Sass, Vitest, oxlint, and oxfmt. Source layout conventions are documented in `docs/source-layout.md`. No application framework or infrastructure-as-code tool has been selected.

## Project direction

The following objectives guide future discussions; they do not authorize implementation:

- Establish a clean spreadsheet architecture and canonical data model.
- Centralize dynamic column discovery to avoid hardcoded column positions.
- Support manual transaction entry, CSV imports, and automated financial institution synchronization.
- Support posted transactions only.
- Incrementally introduce budgeting, categorization, balance tracking, and financial reporting.
- Preserve the option of an open-source release without making public distribution an immediate requirement.

## Requirements and design decisions

- Derive functionality from explicit requirements, not assumptions about what a personal finance platform should provide.
- Discuss architectural and design decisions before implementing them. Obtain human approval before implementing architectural decisions.
- Clearly distinguish established requirements and approved decisions from proposed designs.
- Explicitly identify assumptions, uncertainties, and unresolved decisions.
- Do not introduce speculative features, premature abstractions, unnecessary dependencies, or designs for hypothetical future requirements.
- Verify technical claims against authoritative documentation rather than relying on assumptions.

## GitHub access

- Use the project-scoped GitHub MCP configured in `.codex/config.toml` for GitHub operations in this repository. Its helper uses the `gh-common-cents` profile, verifies that the authenticated login matches the `origin` remote owner, and exposes issue search, listing, reading, and writing tools.
- For GitHub CLI commands, prefix every invocation with `GH_CONFIG_DIR="${GH_CONFIG_DIR:-$HOME/.config/gh-common-cents}"`. Never use the default `gh` profile for this repository.
- An explicit request to perform a GitHub action, including a request that invokes a GitHub skill, authorizes the GitHub access and mutations needed to complete that action. Do not ask the user to repeat that authorization.
- Assign newly created issues to the current user by default unless the user specifies a different assignee.
- If a GitHub integration denies access, distinguish the integration's permissions from the user's authorization. Use the authenticated workspace GitHub CLI as a fallback when available, requesting sandbox escalation for network access when needed.
- Do not treat network restrictions in the agent's sandbox as a reason to skip an already authorized GitHub action, and do not infer that the user's GitHub login is invalid from a failed check in the agent environment.

## Implementation

- Work through implementation decisions one step at a time.
- For TypeScript behavior changes, write or update the colocated Vitest spec first, run it and confirm it fails for the expected behavior, then change the implementation and rerun the spec and full suite.
- Keep changes narrowly scoped to the requested task. Do not expand scope without approval.
- Follow established project conventions as they emerge.
- Avoid unrelated refactoring, formatting changes, and dependency upgrades.
- Do not suppress compiler, linter, or test failures merely to make validation pass.
- Never commit credentials, secrets, personal financial data, or sensitive environment-specific configuration.
- Evaluate correctness, simplicity, security, performance, and maintainability as well as functional behavior.

## Validation and human review

- Use the project's established validation tooling once it exists.
- Claim verification only for checks actually performed. Explicitly report failed or incomplete validation.
- Architectural decisions require human review and approval before implementation.
- Implementations require human review before merging.
- Do not commit, push, merge, deploy, or provision infrastructure without explicit authorization.

## Communication

- Address the specific question or task under discussion.
- Keep responses concise, technically precise, and actionable.
- Clearly identify assumptions, uncertainties, blockers, and unresolved decisions.
- Report what changed, why it changed, and how it was validated.
- Never apologize to the user. When acknowledging a correction or failure, state the concrete error and respond with corrective action or a direct factual answer.

## Maintaining these instructions

- Treat this file as a living document. Record development conventions and architectural constraints as they are approved.
- Do not document proposed decisions as established requirements.
- Keep instructions concise, durable, and actionable.
- Reference detailed project documentation rather than duplicating it.
- Introduce directory-specific agent instructions only when materially different requirements justify them.
