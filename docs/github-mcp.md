# GitHub MCP

Codex loads the Common Cents GitHub MCP from the project-scoped `.codex/config.toml`.
The remote GitHub MCP server is restricted to its Issues toolset, and Codex enables
only issue search, listing, reading, and writing tools. Codex prompts before write
operations.

The Node.js header helper reads the token from the `gh` profile selected by `GH_CONFIG_DIR`.
When that variable is unset, it uses `~/.config/gh-common-cents`. Before returning
the token to Codex, it verifies the authenticated login matches the owner in this
checkout's `origin` remote. Credentials are not stored in this repository. Restart
the Codex extension after changing MCP configuration.

For manual GitHub CLI commands in this project, prefix every command with:

```sh
GH_CONFIG_DIR="${GH_CONFIG_DIR:-$HOME/.config/gh-common-cents}" gh ...
```

The MCP tool allowlist limits which operations Codex can invoke, but the underlying
credential may grant broader access. For repository-level least privilege, use a
fine-grained token limited to this repository and its issue permissions.
