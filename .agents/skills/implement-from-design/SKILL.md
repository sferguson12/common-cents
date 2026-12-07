---
name: implement-from-design
description: Implement a committed Common Cents design document by delegating to the implementation subagent. Use when asked to implement an approved design; requires a design document path and preserves that document unless the user explicitly directs a later design iteration.
---

# Implement from a design document

Input is the repository-relative path to a Markdown design document under `docs/designs/`. If no path is provided, ask for it before proceeding.

Before delegating:

1. Confirm the path exists, is tracked by Git, and has no staged or unstaged changes. Confirm that the current version is committed; do not commit it yourself. If any check fails, stop and tell the user the design must be committed before implementation.
2. Confirm the document contains a direct link to its related GitHub issue. If not, stop and ask for the design to be revised to include that context.
3. Read enough of the design to pass the issue URL and the exact design path to the `engineer` subagent. The subagent must read the full document, repository instructions, and issue before changing files.
4. In the delegation, call out the repository's single-user invariant: the owner operates one spreadsheet session at a time. The engineer must not add multi-user concurrency controls, collision checks for generated UUIDs, or migration/compatibility layers unless the issue or approved design explicitly requires them. Preserve operation-specific checks that protect owner data from unintended effects of the operation and surface ordinary service failures. Do not audit, prevent, or repair the owner's spreadsheet edits.
5. Delegate implementation to the `engineer` subagent. Do not implement the design yourself.
6. Wait for the subagent and return a concise summary of implementation activity, the design path, validation actually performed, and any unresolved blockers or deviations.

The committed design is the implementation boundary. The skill does not authorize committing, pushing, merging, deploying, provisioning, or changing the design document. A design edit is allowed only if the user explicitly directs that change during a later implementation iteration.
