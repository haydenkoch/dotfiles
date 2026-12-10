# 0001: mise never prunes on upgrade

Status: accepted, 2026-10-08

## Context

mise's `upgrade.auto_prune` defaults to true, so `mise upgrade` removes old
runtime versions on its own. Several things here point at exact install paths:
the Hermes gateway plist puts `node/lts`, `go/1.26.5` and `python/3.12` on
PATH, and the Portless root fix copies and checksums `node/24.18.1`. An
automatic prune would break them without warning.

## Decision

`dotfiles/dot_config/mise/config.toml` sets `upgrade.auto_prune = false`.
Upgrades use `mise upgrade --no-prune`. Old versions are removed only by name
with `mise uninstall <tool>@<version>`, after searching for their paths.

## Consequences

Old versions accumulate until someone removes them. `docs/toolchain.md` has
the search to run first.
