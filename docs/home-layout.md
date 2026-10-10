# Home layout

What belongs on the internal disk, what lives on `/Volumes/Storage`, and where
agents keep their data. The volume's own layout is in
`/Volumes/Storage/README.md`; the old-to-new path manifest is in
`/Volumes/Storage/_migration`.

## Code

- `~/dev/<category>/<project>` entries are mostly symlinks into
  `/Volumes/Storage/Projects/<category>/<project>`
  ([decision 0003](decisions/0003-internal-vs-storage-layout.md)).
- New projects go straight into `/Volumes/Storage/Projects/<category>`.
  Experiments and reverse-engineering work go in `Projects/experiments`, not
  loose in `~` or `~/Documents`.
- Use `~/dev/<category>/<kebab-case-name>` as the normal working path.
  Create the physical project on Storage first and verify that the working
  path resolves there. Most categories are links; `language` and `templates`
  are legacy directories with individual project links. Older flat aliases
  remain compatible.
  `~/dev/README.md` is the project index.
- Storage categories are `ai-ml`, `audio-video`, `design-print`, `experiments`,
  `games-mods`, `gis-mapping`, `hardware-maker`, `language`, `mac-tools`,
  `self-hosted`, `templates`, `third-party`, `web-apps` and `work-ifs`.
  Other legacy folders under `~/dev` are not destinations for new projects.
- New research and non-code deliverables use
  `~/Documents/Research/<kebab-case-topic>`, linked into
  `/Volumes/Storage/Documents/Research`. Git and small helper scripts alone
  do not make a research folder a software project.
- Register T3 projects with an explicit workspace root. The named Code inbox
  and Research workspaces provide starting points; app-owned scratch and live
  agent state stay in place. Global rules guide Codex and Claude in the same
  locations, but do not change app folder pickers.
- These stay on the internal disk on purpose:
  - `~/dev/mac-ops`: this repository; it has to work without the external drive.
  - `~/dev/timesheets`: its Docker stack bind-mounts the folder, and the
    context-lab services it runs back the Hermes memory.
  - `~/dev/vendor/arcgis-enterprise-server`
  - `~/Documents/obsidian` and `~/Documents/Second Brain`

## Transient folders

`~/Downloads` and `~/Desktop` are inboxes. Sort what is kept into
`/Volumes/Storage/Files/<type>` and trash the rest.

## Config and caches

XDG layout: `~/.config` for config (most of it rendered by chezmoi from
`dotfiles/`), `~/.local/share` for data, `~/.cache` for caches. `~/.local/bin`
holds uv tool executables and a few wrappers, not pip packages.

## Agent stores

| Path | Owner | Retention |
| --- | --- | --- |
| `~/.claude/projects` | Claude Code | `cleanupPeriodDays` 30 in `~/.claude/settings.json`; copy up to 2026-10-08 in `Storage/Archive/agent-history/claude` |
| `~/.codex/sessions` | Codex | finished months move to `Storage/Archive/agent-history/codex` with a symlink back (2026/08 done) |
| `~/.t3` | T3 Code | live state; do not move while T3 runs |
| `~/.hermes` | Hermes gateway | live; do not move or stop |
| `~/.pi` | pi | session archive on Storage |

Move a Codex month only when no Codex thread is open and `lsof +D` on the
month folder prints nothing. A resumed thread writes through the symlink, so
it fails while the drive is unplugged.

## Protected

Never target these automatically: cloud-sync roots (iCloud Drive, anything
under `~/Library/CloudStorage`, and Mountain Duck mounts in any
`Volumes.noindex` folder under `~/Library`),
browser profiles, keychains, Mail, Photos, Messages, 1Password, and anything in
`config/protected-paths.txt`.
