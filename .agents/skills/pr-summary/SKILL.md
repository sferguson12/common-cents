---
name: pr-summary
description: Summarize changes on the current branch for a pull request, using the repository's PR template. Use when drafting a PR description or summarizing changes since a base ref.
---

# Pull request summary

Generate a concise, high-level pull request description from changes on the current branch. Read and follow `.github/pull_request_template.md`; remove its HTML guidance comments from the result.

## Compare the branch

1. Use the base ref provided by the user, or `main` if none is provided.
2. Confirm the base ref exists locally. If it does not, ask the user which available ref to use; do not silently fetch or change repository state.
3. Review `git log --first-parent --oneline <base-ref>..HEAD` and the complete branch diff from `<base-ref>` to `HEAD`. Use the commits to understand intent and the diff to verify the final state.
4. Summarize the final result of changes made on this branch. Do not list commits or files, and do not describe intermediate edits to code introduced on the same branch as separate changes.

## Fill in the repository template

Return all three sections in the template:

- **Summary**: 1–3 one-line bullets describing the overall purpose and what changed. Focus on what and why, not implementation details. Combine related changes; do not enumerate every commit or file.
- **Backward Compatibility**: State whether API contracts, schemas, or client-visible behavior changed. If they did, describe the migration strategy only when one is present in the changes or supplied context; surface a missing strategy instead of inventing one. Use `N/A` for internal-only changes.
- **Test Plan**: Describe tests added or updated by the branch and other verification explicitly evidenced by the branch or conversation. Do not run tests just to prepare the summary or claim a test passed without evidence. If no tests were added or updated, say so briefly. Assume the user requests a PR summary only after completing validation and getting ready to merge. Do not add caveats that manual, deployment, or other validation remains pending unless the user explicitly asks for that status.

Remove the template's HTML comments, preserve its section headings, and wrap the complete result in a fenced `markdown` code block so it is ready to paste into a pull request.
