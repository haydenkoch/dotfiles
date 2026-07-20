# Mac Ops

One Git repository for configuring, auditing, debugging, and safely maintaining
Hayden's Macs through Codex.

## What lives here

- `dotfiles/` — chezmoi-managed user configuration
- `packages/Brewfile` — applications, command-line tools, and fonts
- `machines/` and `inventory/` — declared desired state
- `scripts/` — bootstrap, apply, diagnostics, and read-only cleanup scans
- `runbooks/` — repeatable troubleshooting and recovery procedures

## Daily commands

```bash
just audit          # broad read-only system inventory
just doctor         # focused health checks
just storage        # large and old file candidates
just stale-apps     # application last-use inventory
just dev-cleanup    # development cache and container inventory
just cleanup-plan   # write a timestamped proposal; deletes nothing
just check          # validate repository declarations
just apply-plan     # show package and dotfile differences
```

Mutation is explicit:

```bash
just apply
```

`just apply` asks for confirmation before running Homebrew Bundle or chezmoi
apply. Cleanup has no automatic apply command: Codex must review a generated
plan with the user first.

## New Mac

```bash
git clone <repository-url> "$HOME/dev/mac-ops"
cd "$HOME/dev/mac-ops"
./scripts/bootstrap             # prints the plan
./scripts/bootstrap --apply     # performs the approved bootstrap
```

The bootstrap configures chezmoi to use `dotfiles/` while Git operates from
the repository root.
