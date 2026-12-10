# 0005: Spotlight skips code and archives on Storage

Status: accepted, 2026-10-08

## Context

Spotlight indexed about 2 million items on Storage (a 15.8 GB index), mostly
`node_modules`, build output and archived copies. The internal index was
corrupt at the same time, so searches in `~` returned nothing.

## Decision

Search Privacy excludes `Archive`, `App-Data`, `Agent-Workspaces` and the code
categories under `Projects`. `Files`, `Media`, `Projects/design-print` and
`Projects/language` stay searchable. Both indexes were rebuilt with
`mdutil -E` after the exclusions were set. The full list is in
`docs/storage-map.md`.

## Consequences

Finder search doesn't find code on Storage; use `rg` or `fd` instead. Folders
are not renamed to `.noindex`, because that would break the links into them.
