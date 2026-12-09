# Scope Apps Script dialog styles

**Status** — Proposal requiring human review and approval before implementation.

**Related issue** — [#22 — Scope CsvImportDialog SCSS classes to the parent dialog](https://github.com/sferguson12/common-cents/issues/22)

## Requirements and scope

The issue body calls for scoping the styles in each dialog stylesheet to its own parent and preserving the dialog’s current appearance and behavior. Some local selectors currently match elements anywhere in the dialog document, including `#status`, `table`, and form classes. The build compiles each dialog stylesheet into its corresponding HTML file and includes a common baseline from `shared.scss`. The scope of this proposal is the rules defined in the five dialog stylesheets. [Source layout](../source-layout.md) · [Client build](../../scripts/build-apps-script-client.mjs).

## Proposed design

Use the root class already present in each template as the enclosing Sass rule for that dialog. Place the root’s own layout declarations directly in that rule. Nest all other local selectors inside it, including IDs, element selectors, each selector in a comma-separated list, and rules inside media queries. For example, each branch of CSV import’s `th, td` rule should compile with `.csv-import-dialog` as its ancestor. Keep the manual transaction layout’s existing `540px` media query within its root so the responsive selectors have the same ancestor. [Sass nesting](https://sass-lang.com/documentation/style-rules/#nesting) · [Sass media queries](https://sass-lang.com/documentation/at-rules/css/#media) · [CSS descendant combinator](https://www.w3.org/TR/selectors-4/#descendant-combinators).

| Dialog                  | Root in the existing template         |
| ----------------------- | ------------------------------------- |
| AccountCreation         | `body.account-creation-dialog`        |
| CsvImportDialog         | `body.csv-import-dialog`              |
| InitializationRequired  | `body.initialization-required-dialog` |
| InitializeSpreadsheet   | `main.initialize-dialog`              |
| ManualTransactionDialog | `body.manual-transaction-dialog`      |

Use the class portion of each root in SCSS. Keep the current selector conditions, declarations, and rule order. For example, keep `.actions.initialize-dialog__actions` as one compound selector when nesting it under `.initialize-dialog`. Move the already scoped Initialization Required `main` rule into its enclosing Sass block. Keep `@use "shared";` at the start of each file so shared controls and baseline styles continue to apply. The existing markup supplies every root and retains its current IDs and classes for client behavior. This is a presentation change within the existing Apps Script dialogs and workbook access model.

## Rationale and tradeoff

A single Sass block per file makes the boundary visible and avoids repeating the root on every selector. Sass emits ordinary descendant selectors, which fit the existing build. Adding the root class increases specificity for newly scoped rules and can affect their interaction with the shared styles. Check the computed styles where those rules overlap, such as action spacing and file input padding. [CSS selector specificity](https://www.w3.org/TR/selectors-4/#specificity).

## Validation after approval

1. Build with `npm run build:apps-script`. In each generated dialog’s inline CSS, confirm that every selector from its local stylesheet matches the dialog root or requires that root as an ancestor. Check every branch in selector lists and the manual transaction media query. The shared baseline should still appear as before.
2. Compare the dialogs in a browser with the baseline. Check account form and action spacing, the CSV file input and scrolling preview with sticky headers and amount alignment, both initialization layouts, and the manual transaction grid and action wrapping on either side of `540px`. Confirm that status feedback and controls still behave as before. Use sample data for the CSV preview.

The proposed use of the existing root classes is the decision for review. There are no unresolved design questions.
