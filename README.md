# Mac Ops

One Git repository for configuring, auditing, debugging, and safely maintaining
Hayden's Macs through Codex.

## What lives here

- `dotfiles/` — chezmoi-managed user configuration
- `packages/Brewfile` — applications, command-line tools, and fonts
- `machines/MBP.yaml` — machine-specific expectations
- `scripts/` — bootstrap, apply, diagnostics, and read-only cleanup scans
- `runbooks/` — repeatable troubleshooting and recovery procedures

## Daily commands

```bash
just status             # short Mac/repository overview; start here
just check packages     # explain package differences
just check dotfiles     # explain managed-file differences
just check security     # compare safe security checks with machines/MBP.yaml
just check storage      # show policy-based storage evidence
just check              # validate the repository itself
just plan               # show package and dotfile changes; applies nothing
```

Longer investigations remain available as `just audit`, `just doctor`,
`just stale-apps`, `just dev-cleanup`, and `just cleanup-plan`.

Mutation is explicit:

```bash
just apply
```

`just apply` asks for confirmation before running Homebrew Bundle or chezmoi
apply. Cleanup has no automatic apply command: Codex must review a generated
plan with the user first. Cleanup thresholds come from
`config/cleanup-policy.yaml`.

## New Mac

```bash
git clone <repository-url> "$HOME/dev/mac-ops"
cd "$HOME/dev/mac-ops"
./scripts/bootstrap             # prints the plan
./scripts/bootstrap --apply     # performs the approved bootstrap
```

The bootstrap configures chezmoi to use `dotfiles/` while Git operates from
the repository root.
