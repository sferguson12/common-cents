---
name: create-github-issue
description: Create a GitHub issue from a conversational request after clarifying any details needed for a useful, accurate report.
---

# Create a GitHub issue

Turn the user's request into a clearly written GitHub issue in the repository they identify or the repository open in the current workspace.

1. Resolve the target repository from the user's request. If they do not name one, use the current workspace's `origin` remote when it identifies a GitHub repository. Ask which repository to use if the target is still unclear.
2. Understand the problem or requested outcome. Ask only questions whose answers materially affect the issue, such as expected versus actual behavior for a bug, desired outcome for a feature, or scope for a task. Do not force a fixed issue taxonomy or ask for information already available in the conversation or repository.
3. Check the target repository's issue templates, labels, and issue types. Use only valid labels and issue types for that repository; do not copy metadata or conventions from another repository. Assign exactly one issue type when the repository supports issue types:
   - **Task** for non-user-facing work such as internal refactoring, infrastructure, or configuration.
   - **Bug** for a user-facing defect whose behavior goes against defined requirements.
   - **Feature** for new user-facing functionality.
4. Search for a likely existing issue when that can prevent a duplicate. If a matching issue exists, show it to the user and ask whether they still want a new issue.
5. Draft a concise, specific title and a Markdown body centered on the work and its expected outcome. Include project background only when it materially helps someone understand or act on the issue; do not restate the project's general identity, goals, or existing guidance. For design issues, describe the design objective and reviewable deliverable without doing or pre-deciding the design. Keep the body consistent with the repository's issue template when one applies. Pass the body as a multi-line string with actual newline characters.
6. Use the repository's configured project-scoped GitHub MCP server for every GitHub operation in this workflow, including resolving the authenticated user's login, reading repository metadata, searching, creating, and updating issues. Never use the GitHub CLI, a generic GitHub integration, direct API calls, or browser actions as a fallback. If the MCP server fails, denies access, or lacks a required capability, stop and report the specific blocker; do not continue through another interface. Before creation, resolve the authenticated user's login through MCP and assign the issue to that user by default. Use another assignee only when the user specifies one. Pass the assignee and supported metadata to issue creation, and do not report metadata as applied unless MCP confirms it.
7. Create the issue only when the user has asked to create it and the target and content are sufficiently clear. If material details remain unclear, ask before creating it. Do not add labels, milestones, or projects unless requested or established by repository instructions.
8. Return the issue title and URL, and report the applied type and assignee. Note any metadata that could not be applied and why.

Use the configured project-scoped GitHub MCP issue creation capability. Do not commit, push, or make unrelated repository changes as part of issue creation.
