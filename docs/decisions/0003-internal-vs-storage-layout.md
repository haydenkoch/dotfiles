# 0003: Projects and archives live on Storage; a short list stays internal

Status: accepted, 2026-10-08

## Context

The internal disk filled with project folders, app data and agent history. An
external encrypted APFS drive (`/Volumes/Storage`) was added on 2026-10-07.

## Decision

Projects, agent workspaces, large app data, archives, files and media live on
Storage. Each moved item left a symlink at its old path. These stay internal
because they must work without the drive or are bind-mounted by running
services: `~/dev/mac-ops`, `~/dev/timesheets`,
`~/dev/vendor/arcgis-enterprise-server`, `~/Documents/obsidian`,
`~/Documents/Second Brain`, and live agent state (`~/.t3`, `~/.hermes`, the
current Codex month).

## Consequences

New code uses `~/dev/<category>/<kebab-case-name>` after checking that it resolves
to Storage. Legacy category directories need individual project links. Research
uses `~/Documents/Research`; classify it by the main deliverable and preserve
existing vaults and working aliases. Global decision D-022 in
`dotfiles/dot_config/agent-policy/decisions.md` records this routing and the
private backup requirements. T3 projects receive explicit workspace roots;
these rules do not change app folder pickers or move live app state.

With the drive unplugged, the links dangle and apps that follow them fail.
`docs/storage-map.md` has the eject checklist. Git snapshots on the same Storage
drive do not protect against loss of that drive or cover ignored assets.
