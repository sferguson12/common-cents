---
name: create-github-issue
description: Create a GitHub issue from a conversational request after clarifying any details needed for a useful, accurate report.
---

# Create a GitHub issue

Turn the user's request into a clearly written GitHub issue in the repository they identify or the repository open in the current workspace.

1. Resolve the target repository from the user's request. If they do not name one, use the current workspace's `origin` remote when it identifies a GitHub repository. Ask which repository to use if the target is still unclear.
2. Understand the problem or requested outcome. Ask only questions whose answers materially affect the issue, such as expected versus actual behavior for a bug, desired outcome for a feature, or scope for a task. Do not force a fixed issue taxonomy or ask for information already available in the conversation or repository.
3. Check the repository's issue templates, labels, and issue types when available. Follow the repository's conventions and use only valid existing labels or types. Do not copy categories, assignees, labels, or project instructions from another repository. If a classification cannot be applied with available GitHub tools, omit it rather than representing it as applied.
4. Search for a likely existing issue when that can prevent a duplicate. If a matching issue exists, show it to the user and ask whether they still want a new issue.
5. Draft a concise, specific title and a Markdown body centered on the work and its expected outcome. Include project background only when it materially helps someone understand or act on the issue; do not restate the project's general identity, goals, or existing guidance. For design issues, describe the design objective and reviewable deliverable without doing or pre-deciding the design. Keep the body consistent with the repository's issue template when one applies. Pass the body as a multi-line string with actual newline characters.
6. Create the issue using the GitHub integration only when the user has asked to create it and the target and content are sufficiently clear. If material details remain unclear, ask before creating it. Do not make follow-up changes such as assigning, labeling, or adding it to a project unless requested or established by repository instructions.
7. Return the issue title and URL, and note any requested metadata that could not be applied.

Use the GitHub integration's issue creation capability. Do not commit, push, or make unrelated repository changes as part of issue creation.
