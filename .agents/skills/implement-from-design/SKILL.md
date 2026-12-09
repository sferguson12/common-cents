---
name: implement-from-design
description: Implement a committed Common Cents design document by delegating to the implementation subagent, then run a focused WIP check and fix actionable findings. Use when asked to implement an approved design; requires a design document path and preserves that document unless the user explicitly directs a later design iteration.
---

# Implement from a design document

Input is the repository-relative path to a Markdown design document under `docs/designs/`. If no path is provided, ask for it before proceeding.

Before delegating:

1. Confirm the path exists, is tracked by Git, and has no staged or unstaged changes. Confirm that the current version is committed; do not commit it yourself. If any check fails, stop and tell the user the design must be committed before implementation.
2. Confirm the document contains a direct link to its related GitHub issue. If not, stop and ask for the design to be revised to include that context.
3. Read enough of the design to pass the issue URL and the exact design path to the `engineer` subagent. The subagent must read the full document, repository instructions, and issue before changing files.
4. In the delegation, call out the repository's single-user invariant: the owner operates one spreadsheet session at a time. The engineer must not add multi-user concurrency controls, collision checks for generated UUIDs, or migration/compatibility layers unless the issue or approved design explicitly requires them. Preserve operation-specific checks that protect owner data from unintended effects of the operation and surface ordinary service failures. Do not audit, prevent, or repair the owner's spreadsheet edits.
5. Before delegation, note any existing staged, unstaged, or untracked work so it can be distinguished from the engineer's changes. Delegate implementation to the `engineer` subagent. Do not implement the design yourself. Ask the engineer to report the files changed, its validation, and any unresolved questions or deviations. It must preserve pre-existing work.
6. Once implementation is complete, delegate a focused check of the engineer's WIP to the `checker` subagent. Pass the exact design path, issue URL, the engineer's changed-file list, and any pre-existing work noted before implementation. The checker must inspect staged, unstaged, and untracked changes without requiring a commit. It must compare the implementation with the design and report only concrete, actionable requirement violations, owner-data or privacy risks, or overcomplication and unwarranted validation. The checker must follow the repository's single-user and spreadsheet-operation boundaries, and remain read-only.
7. If the checker reports actionable findings, send those findings to the engineer to address. Do not silently change the design or resolve open architectural decisions. After the engineer's fixes, ask the checker to recheck the fixes and remaining findings. Repeat until the checker reports no actionable findings. If the engineer disputes a finding or a design decision is needed, stop that finding's loop and report the disagreement or question as unresolved to the user.
8. Return a concise summary of implementation and checker activity, the design path, validation actually performed, and any unresolved blockers or deviations. Do not commit, push, merge, deploy, provision infrastructure, or modify the design document.

The committed design is the implementation boundary. The skill does not authorize committing, pushing, merging, deploying, provisioning, or changing the design document. A design edit is allowed only if the user explicitly directs that change during a later implementation iteration. The checker is a focused WIP check, not the full committed-change review provided by the `review-from-design` skill.
