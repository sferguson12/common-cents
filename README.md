<img src="assets/images/common-cents-logo.png" align="right" width="200" alt="Common Cents logo">

# Common Cents

Common Cents is a self-hosted, Google Sheets-based personal finance management project built around a simple idea: spend less than you earn. It aims to make it easier to understand where money goes and manage personal finances, supporting the path toward financial independence.

The project is designed to keep financial data, credentials, and supporting infrastructure under each user's control. Google Sheets serves as the primary platform for storing and reporting financial information, with users managing their own cloud infrastructure.

## Reporting work

When opening an issue, choose the matching form from GitHub's issue template chooser:

- **Bug report** for behavior that is incorrect or broken.
- **Feature request** for a user-facing capability or improvement.
- **Maintenance task** for non-user-facing engineering work, such as refactoring or infrastructure changes.
- **Epic** for a larger outcome coordinated across multiple issues.

## Local Git hooks

Enable the repository's local hooks in each clone with:

```sh
git config core.hooksPath .githooks
```

The pre-commit hook blocks commits made directly on `main`.
