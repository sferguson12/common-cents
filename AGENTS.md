# Common Cents — Agent Instructions

## Project context

Common Cents is a self-hosted, Google Sheets-based personal finance management platform built around **spend less than you earn**. Financial independence begins with understanding where your money goes.

The project aims to make tracking, understanding, and managing personal finances simple and extensible while keeping financial data, credentials, and supporting infrastructure under the user's control.

This is a greenfield project. No application implementation, development tooling, or repository structure has been established.

## Project invariant: sole user and no backward compatibility

The project owner is the only user and expects to remain the only user for a very long time, possibly forever. Do not assume other users, existing installations, or future public adoption when designing or implementing changes.

Assume the owner operates one spreadsheet session at a time. Do not add multi-user concurrency controls such as locks, optimistic snapshot checks, competing-run IDs, or duplicate checks for UUIDs unless an explicit requirement calls for them. Keep operation-specific checks that prevent overwriting owner data outside the operation's scope and surface ordinary service failures. These protections do not require auditing, preventing, or repairing the owner's spreadsheet edits.

Assume account names are unique within an institution. Do not ask the owner to verify this or design account handling around duplicate account names within the same institution unless the owner explicitly changes this requirement.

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

## Spreadsheet operation and review boundaries

- Never design, propose, implement, or execute incremental updates to an existing owner spreadsheet, including schema changes, column moves, mapping or formula updates, or historical data backfills. For application schema changes, update source definitions and clean initialization behavior only. Do not raise or mention changes to the owner's current workbook unless the user explicitly asks.
- Treat Google Sheets as the owner's editable spreadsheet, not as a relational database. Do not add whole-workbook audits, referential-integrity checks, or repair behavior. Flag it if an approved requirement calls for them.
- Do not harden the application against the owner intentionally or carelessly changing spreadsheet structure or data. If that breaks the application, it breaks; do not add checks, recovery, or validation solely to make misuse safe. Keep only checks needed for the requested operation, protecting unrelated owner data, or handling ordinary service failures.
- Inspect only the workbook state needed for the operation being performed and to avoid overwriting the owner's data. An unchanged bootstrap revision may return without checking whether the owner later removed or renamed sheets or mappings.
- Treat successful Apps Script service write calls, plus an explicitly required `flush()`, as the success boundary. Do not read values back merely to confirm successful writes.
- Treat Tab Layout's configured tab name and logical mappings as authoritative for field resolution. Do not require a redundant check against a separately stored sheet identity or configured physical name. Consistently incorrect owner configuration may cause incorrect behavior; hardening against that is not an implicit requirement.
- Review findings must identify concrete violations of approved behavior or risks to the owner's data. Do not classify ordinary spreadsheet edits, inconsistent owner configuration, or unverified service-call outcomes as defects. Flag it if the design explicitly requires handling them.

## Established technology decisions

- Application language: TypeScript for Google Apps Script and Node.js components.
- Spreadsheet platform: Google Sheets.
- Spreadsheet integration: Google Apps Script with the V8 runtime; transpile TypeScript to JavaScript.
- Cloud platform: Google Cloud Platform (GCP).
- Cloud compute: primarily Cloud Run functions using Node.js 26.
- Infrastructure management: infrastructure as code.

Name cloud resources for their service or role. Do not repeat the Google Cloud project name in resource names; the project already scopes them.

Google Apps Script and Node.js are distinct execution environments. Apps Script code must not assume Node.js APIs or Node.js-specific dependencies are available. Shared code must be compatible with every execution environment in which it is used.

Repository tooling is npm, TypeScript, esbuild, Sass, Vitest, oxlint, and oxfmt. Source layout conventions are documented in `docs/source-layout.md`. No application framework or infrastructure-as-code tool has been selected.

Production OpenTofu state is stored only in the configured GCS backend. Initialize or reinitialize directly against GCS with `npm run infra:init`; do not create or suggest local production state.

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
- Delegate all architecture and design work, including design discussions, reviews, and revisions, to the `architect` subagent. The primary agent routes the user's requirements and feedback to the architect and relays its results; it must not independently author or revise design proposals.
- Clearly distinguish established requirements and approved decisions from proposed designs.
- Explicitly identify assumptions, uncertainties, and unresolved decisions.
- Write design documents in clear, direct language for readers who may not know this codebase or its cloud services. Explain technical terms when they first appear, describe the end-to-end flow before detailed service behavior, and use short sections, paragraphs, lists, or tables to make decisions easy to follow. Keep contracts, security boundaries, failure behavior, assumptions, and unresolved decisions precise; do not hide them in jargon-heavy prose.
- Do not introduce speculative features, premature abstractions, unnecessary dependencies, or designs for hypothetical future requirements.
- Verify technical claims against authoritative documentation rather than relying on assumptions.

## GitHub access

- Use the project-scoped GitHub MCP for GitHub operations in this repository. It exposes issue search, listing, reading, and writing tools.
- For GitHub CLI commands, prefix every invocation with `GH_CONFIG_DIR="${GH_CONFIG_DIR:-$HOME/.config/gh-common-cents}"`. Never use the default `gh` profile for this repository.
- An explicit request to perform a GitHub action, including a request that invokes a GitHub skill, authorizes the GitHub access and mutations needed to complete that action. Do not ask the user to repeat that authorization.
- Assign newly created issues to the current user by default unless the user specifies a different assignee.
- If a GitHub integration denies access, distinguish the integration's permissions from the user's authorization. Use the authenticated workspace GitHub CLI as a fallback when available, requesting sandbox escalation for network access when needed.
- Do not treat network restrictions in the agent's sandbox as a reason to skip an already authorized GitHub action, and do not infer that the user's GitHub login is invalid from a failed check in the agent environment.

## Implementation

- Work through implementation decisions one step at a time.
- When adding or updating npm dependencies, check the current registry and prefer the latest stable version at least 72 hours old. Use an earlier eligible version only for a concrete compatibility or security reason, and record that reason. Keep manifests and lockfiles synchronized. Keep npm lifecycle scripts disabled; run an individual package setup script only when required and after reviewing why it is needed.
- When adding or updating GitHub Actions, check the action's current upstream releases and use the latest release supported by GitHub Actions, unless a concrete compatibility or security reason requires an earlier version. Record that reason. Keep each action's declared Node.js runtime supported by GitHub's runners.
- For TypeScript behavior changes, write or update a colocated Vitest spec first, run it and confirm it fails for the expected behavior, then change the implementation and rerun the spec and full suite. This test-first sequence applies to code behavior, not configuration edits.
- Do not add tests that only assert configuration values from JSON or other configuration files. They duplicate the source of truth without testing behavior. Test code that consumes configuration by asserting the resulting behavior or effects; do not assert the configuration values themselves.
- Do not add tests that only assert static HTML structure or text. Test dialog behavior through the code that handles user actions and updates the interface.
- Do not add tests that only assert static source text or generated formula text. Exercise the code and assert its behavior or effects instead.
- Whenever writing or changing generated spreadsheet formulas, structurally check each final formula after interpolation: parentheses must balance and every quoted string must close. A lightweight parser or one-off script is sufficient; this check does not replace behavior tests or prove that Google Sheets accepts the formula.
- Do not add tests for CSS changes or CSS assertions that duplicate style declarations.
- Never mock or test logging in unit tests.
- TypeScript API contracts must describe the expected payload with precise property types and literal unions. Do not use `unknown` or optional properties to weaken the declared contract. Add runtime validation only for requirements at an actual input boundary; keep it separate from the declared contract and do not add checks for hypothetical misuse.
- For structured events or requests, make control flow follow the input structure: validate the shared envelope first, dispatch on the top-level discriminator, and handle each branch in a separate function. Within each branch, dispatch on its subtype and validate only the fields that subtype requires. Keep unsupported cases explicit; avoid interleaving branch-specific checks in one long chain.
- Keep changes narrowly scoped to the requested task. Do not expand scope without approval.
- Follow established project conventions as they emerge.
- Avoid unrelated refactoring, formatting changes, and dependency upgrades.
- Do not suppress compiler, linter, or test failures merely to make validation pass.
- Never commit credentials, secrets, personal financial data, or sensitive environment-specific configuration.
- Evaluate correctness and simplicity against approved behavior. Consider security, performance, and maintainability when the change creates a concrete impact; preserve protections for owner data from unintended effects of the operation. Do not add defenses for hypothetical misuse or failure scenarios.

## Validation and human review

- Use the project's established validation tooling once it exists.
- After completing any change involving infrastructure code, run `npm run infra:fmt` and run `npm run infra:validate` with escalated sandbox permissions so the Google provider can open its local plugin socket. Do not also run `npm run infra:fmt:check` on the same changes; it redundantly checks formatting immediately after the formatter has already applied it.
- Claim verification only for checks actually performed. Explicitly report failed or incomplete validation.
- Architectural decisions require human review and approval before implementation.
- Implementations require human review before merging.
- Git commits are owner-only. Never create or amend a Git commit. Do not push, merge, deploy, or provision infrastructure without explicit authorization.

## Communication

- Address the specific question or task under discussion.
- Keep responses concise, technically precise, and actionable.
- Do not repeat the caveat that bootstrap only installs report formulas when it creates a sheet or that existing reports are not automatically upgraded. Mention this behavior only when the user asks about it or it directly blocks the requested task, and explain it once.
- Clearly identify assumptions, uncertainties, blockers, and unresolved decisions.
- Report what changed, why it changed, and how it was validated.
- Do not repeat the lack of access to a live Google Sheets workbook in implementation summaries. Report checks actually run; mention live-workbook validation only when the user asks or when it blocks a specific decision.
- Never apologize to the user. When acknowledging a correction or failure, state the concrete error and respond with corrective action or a direct factual answer.

## Maintaining these instructions

- Treat this file as a living document. Record development conventions and architectural constraints as they are approved.
- Do not document proposed decisions as established requirements.
- Keep instructions concise, durable, and actionable.
- Reference detailed project documentation rather than duplicating it.
- Introduce directory-specific agent instructions only when materially different requirements justify them.
- Preserve all existing `TODO.md` entries verbatim and in their current order. Never remove or edit an existing entry; edit `TODO.md` only when the user explicitly requests it.
