---
name: review-from-design
description: Review all committed changes on the current branch against a committed Common Cents design document by delegating to the read-only reviewer agent. Requires a design document path.
---

# Review from a design document

Input is the repository-relative path to a Markdown design document under `docs/designs/`. If no path is provided, ask for it before proceeding.

Before delegating:

1. Confirm the path exists, is tracked by Git, and its current contents match HEAD with no staged or unstaged changes. Confirm the latest state is committed; do not commit it yourself. If this check fails, stop and tell the user to commit the design before review.
2. Confirm the design contains a direct link to the related GitHub issue. If not, report that blocker rather than editing the design.
3. In the delegation, state the repository's single-user invariant: the owner operates one spreadsheet session at a time. The reviewer must not treat absent multi-user locks, optimistic concurrency checks, UUID collision checks, or migration/compatibility layers as findings unless the issue or approved design explicitly requires them. It must report concrete risks that the operation poses to owner data and failures in the defined operation. Do not require auditing, preventing, or repairing owner spreadsheet edits.
4. Delegate to the `reviewer` subagent. Pass the exact design path and ask it to inspect all committed branch-specific changes from the merge base with the default branch through HEAD. The reviewer is responsible for determining and reporting the range; it must not review only the latest commit or include uncommitted changes.
5. Wait for the reviewer and return its findings grouped into critical correctness issues and important performance, maintenance, and code-quality issues. Include the branch/range, relevant file locations, and any blockers. If there are no findings, state that clearly.

The skill and reviewer are read-only. They must not change the design document, issue, code, or any other repository file, and must not create a report file.
