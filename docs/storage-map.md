# Storage map

`/Volumes/Storage` is an encrypted APFS volume on an external 2 TB NVMe drive.
Its folder layout is described in `/Volumes/Storage/README.md` and its
contents in `/Volumes/Storage/CATALOG.md`. This file covers what those don't:
the links back to the internal disk, the archives added in the 2026-10-08
cleanup, Spotlight, and ejecting the drive.

## Links from the internal disk

Moved items left a symlink at their old path, so tools keep working while the
drive is mounted. The ones apps depend on:

- `~/Library/Arduino15` -> `App-Data/Arduino15`
- `~/Databases/*.dtBase2` -> `App-Data/DEVONthink` and `Projects/language/nisenan-devonthink`
- `~/.codex/sessions/2026/08`, `~/.codex/archived_sessions` and
  `~/.codex/visualizations/2026/08` -> `Archive/agent-history/codex`
- `~/dev/*` and several `~/Documents/*` entries -> `Projects/...`

With the drive unplugged, these links dangle and the apps that use them fail.

## Archive

| Folder | What it holds |
| --- | --- |
| `trash-2026-10-08` | everything that was in the Trash on 2026-10-08; `trash-2026-10-08-manifest/ORIGINAL-LOCATIONS.tsv` maps each item to where it came from |
| `docker-volumes` | tarballs of Docker volumes removed with their stacks |
| `agent-history` | old Codex, Claude, pi and T3 session data |
| `app-data` | data from removed apps, such as the Little Navmap logbook |
| `littlesnitch-2026-10-08` | Little Snitch rules and preferences |
| `gisdatahub-job-2026-10-08` | the removed GIS Data Hub rebuild job and its log |
| `launchd-backups` | replaced launchd plists; created when `~/cleanup-final-sudo-2026-10-08.sh` runs |
| `home-loose-2026-10-08` | small folders that were loose in `~` |
| `*-saves-*`, `screenpipe-*`, `rack01-*` | game saves and data from retired tools |

Every archive was copied with `ditto` and compared with GNU `diff -rq
--no-dereference` before the original was removed.

## Spotlight

Spotlight skips code and archives on this volume
([decision 0005](decisions/0005-spotlight-skips-code-and-archives.md)). The
exclusions live in System Settings > Spotlight > Search Privacy:

- `/Volumes/Storage/Archive`, `/Volumes/Storage/App-Data`,
  `/Volumes/Storage/Agent-Workspaces`
- `/Volumes/Storage/Projects/` ai-ml, audio-video, experiments, games-mods,
  gis-mapping, hardware-maker, mac-tools, self-hosted, templates,
  third-party, web-apps, work-ifs
- Internal: `~/Documents/Codex`, `~/Documents/ChatGPT`, `~/dev/timesheets`,
  `~/dev/vendor/arcgis-enterprise-server`

`Files`, `Media`, `Projects/design-print` and `Projects/language` stay
searchable. Don't rename folders to `.noindex`; that breaks the links into
them. A `.metadata_never_index` file inside a subfolder has no effect here.

To rebuild after changing exclusions, or when searches in `~` return nothing:

    sudo mdutil -E /System/Volumes/Data
    sudo mdutil -E /Volumes/Storage
    mdutil -s /System/Volumes/Data /Volumes/Storage

## Ejecting the drive

1. `ddev poweroff`, and stop any dev servers running from `Projects`.
2. Quit Codex, and any T3 or Claude thread working in a Storage project.
3. `lsof /Volumes/Storage` should print nothing.
4. Eject in Finder.

## Large internal-disk users

As of 2026-10-08 (311 GiB used): OrbStack's `data.img.raw` (sparse, about
23 GB of data), T3's `statev2.sqlite` (7 GB), `~/dev/timesheets` (6.5 GB),
Codex `sessions/2026/09` (5.8 GB) and `thread_history` (4.3 GB), Claude
transcripts (5.5 GB before retention), and Messages attachments (4.6 GB;
trim them in System Settings > General > Storage > Messages).
