---
name: create-github-issue
description: Create a GitHub issue from a conversational request after clarifying any details needed for a useful, accurate report.
---

# Create a GitHub issue

Turn the user's request into a clearly written GitHub issue in the repository they identify or the repository open in the current workspace.

1. Resolve the target repository from the user's request. If they do not name one, use the current workspace's `origin` remote when it identifies a GitHub repository. Ask which repository to use if the target is still unclear.
2. Understand the problem or requested outcome. Ask only questions whose answers materially affect the issue, such as expected versus actual behavior for a bug, desired outcome for a feature, or scope for a task. Do not force a fixed issue taxonomy or ask for information already available in the conversation or repository.
3. Check the target repository's issue templates, labels, and issue types. Use only valid labels and issue types for that repository; do not copy metadata or conventions from another repository. Assign exactly one issue type when the repository supports issue types. In Common Cents, use the matching issue form and type:
   - **Bug report** (`bug`) for behavior that is incorrect or broken.
   - **Feature request** (`feature`) for new user-facing functionality or improvements.
   - **Maintenance task** (`task`) for non-user-facing work such as refactoring, infrastructure, or configuration.
   - **Epic** (`epic`) for a larger outcome coordinated across multiple issues. This is a custom organization issue type; use it only if it is available for the target repository.
4. Search for a likely existing issue when that can prevent a duplicate. If a matching issue exists, show it to the user and ask whether they still want a new issue.
5. Draft a concise, specific title without an issue-type prefix, and a Markdown body centered on the work and its expected outcome. Set the issue type as metadata separately. Include project background only when it materially helps someone understand or act on the issue; do not restate the project's general identity, goals, or existing guidance. For design issues, describe the design objective and reviewable deliverable without doing or pre-deciding the design. When a matching issue form exists, cover its fields in the body so issues created through this skill capture the same information as issues created through GitHub's template chooser. Pass the body as a multi-line string with actual newline characters.
6. Use GitHub MCP for every GitHub operation in this workflow, including searching, creating, and updating issues. Use the authenticated user as the default assignee. Never use the GitHub CLI, direct API calls, or browser actions as a fallback. If an MCP call fails or denies access, report that specific failure and do not continue through another interface. Use another assignee only when the user specifies one. Pass the assignee and supported metadata to issue creation, and do not report metadata as applied unless MCP confirms it.
7. Create the issue only when the user has asked to create it and the target and content are sufficiently clear. If material details remain unclear, ask before creating it. Do not add labels, milestones, or projects unless requested or established by repository instructions.
8. Return the issue title and URL, and report the applied type and assignee. Note any metadata that could not be applied and why.

Use the configured project-scoped GitHub MCP issue creation capability. Do not commit, push, or make unrelated repository changes as part of issue creation.
