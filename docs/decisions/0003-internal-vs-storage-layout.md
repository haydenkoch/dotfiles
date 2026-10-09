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

With the drive unplugged, the links dangle and apps that follow them fail.
`docs/storage-map.md` has the eject checklist. There are no backups of Storage
yet; that is a known gap.
