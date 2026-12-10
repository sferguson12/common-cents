---
name: review-agent-skill
description: Review one agent definition or skill instruction file for behavioral usefulness, clarity, and opportunities to simplify. Use when asked to assess the text of a single agent or skill, with a preference for removing or shortening instructions.
---

# Review one agent or skill file

Review exactly one agent definition or skill file per request. Use the file the user names, or the active file when it is clearly the target. Ask for a path only when the target is ambiguous.

Read only the target file. Do not inspect sibling agents or skills, follow references, edit files, or run tests. If the target cannot be understood without outside context, describe what is uncertain instead of expanding the review scope.

Assess whether each instruction:

- Changes the agent's behavior in a useful way.
- Is clear and consistent with the file's stated purpose.
- Repeats another instruction, conflicts with one, or adds needless process or detail.

Prefer removing or shortening instructions over adding new ones. Recommend an addition only to address a concrete gap evident from the target file. Do not invent requirements or hypothetical risks.

Report concise findings with line references:

- **Keep:** instructions that materially help, with a brief reason.
- **Issues:** definite problems and subjective suggestions, clearly labeled.
- **Minimal changes:** specific deletions or exact replacement text. Do not rewrite the whole file unless asked.
- **Uncertainty:** context that the file alone does not establish.
