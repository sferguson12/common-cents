---
name: design-from-issue
description: Turn a GitHub issue into a reviewed architecture proposal in docs/designs by delegating to the architect subagent. Use when asked to design or architect work from an issue number; does not implement the issue.
---

# Design from a GitHub issue

Input is a GitHub issue number for the repository open in the current workspace. If no issue number is provided, ask for it before proceeding.

1. Resolve the repository from the current workspace's `origin` remote and combine it with the issue number. If `origin` is missing or cannot identify a GitHub repository, ask which repository to use.
2. Delegate the design task to the `architect` subagent. Pass the issue number, repository identity, and the requirement to save only an architecture proposal under `docs/designs/`. The subagent is responsible for reading the issue and repository instructions. Ask it to write in clear, direct language for a reader who may not know the codebase or its cloud services: explain terms on first use, describe the overall flow before detailed behavior, and use concise sections and examples where helpful. Preserve exact requirements, contracts, security boundaries, failure behavior, tradeoffs, and open questions while simplifying the prose.
3. Wait for the subagent to finish. Confirm that it reports a Markdown file under `docs/designs/`, contains a direct link to the related GitHub issue, and covers the architect's design rubric. If the link or required substance is missing, ask the architect subagent to revise the document before returning it. Do not take over the design or implementation if it encounters missing requirements.
4. Return the design document path and a concise summary of the proposal. Include any unresolved questions or blockers reported by the subagent.

The skill does not authorize implementation or repository edits outside the design document. If the design iteration reveals that the GitHub issue should change, the architect may draft a proposed update, but must obtain explicit user approval before editing the issue.
