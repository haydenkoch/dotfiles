# Apps and services

How to add and remove Mac apps, and which background jobs stay on purpose.

## Adding an app

Prefer a Homebrew cask, with its line added to `packages/Brewfile` in the same
change. Otherwise use Setapp, the App Store, or the vendor installer. Steam
games go in the Steam library on Storage.

## Removing an app

1. List what the app left behind before removing anything.
2. Use the vendor uninstaller when there is one: Creative Cloud, Setapp, Steam,
   Logitech.
3. Otherwise `brew uninstall --cask <name>`. Don't add `--zap` for codex-app,
   t3-code, termius or google-chrome; their zap stanzas remove
   data other apps share.
4. Trash leftovers with Pearcleaner or `/usr/bin/trash`. Keep shared group
   containers such as `G69SCX94XU.duck` (Mountain Duck and Cyberduck).
5. Root-owned leftovers: copy them to `/Volumes/Storage/Archive/<app>-<date>`,
   compare, then remove with sudo in one script, so you type the password once.
6. Drop the Brewfile line.

If `brew uninstall --cask` fails in the cask's own uninstall script (the app is
already gone), moving `/opt/homebrew/Caskroom/<name>` to the Trash clears the
record.

## Launch agents and daemons

- `com.hayden.*` plists are rendered from the chezmoi source. Disable one with
  `launchctl bootout gui/$(id -u)/<label>` and `launchctl disable`; don't trash
  a rendered plist, or chezmoi brings it back.
- Login Items in System Settings, the launchd override database and Background
  Task Management are separate layers. Never run `sfltool resetbtm`.
- Logi Options+ updates can reinstall RightSight (webcam auto-framing). Its
  agent is switched off with
  `launchctl disable gui/$(id -u)/com.logitech.LogiRightSight.Agent`, so a
  reinstall stays off.
- `com.gisdatahub.rebuild-bundle` was removed on 2026-10-08. It had failed
  daily since August: it ran `~/dev/vendor/arcgis-enterprise-server`, which
  is now the public toolkit without the private `.sops.yaml`, and SSH to
  10.0.20.25 timed out. Reinstall it from `operations/` in
  `work-ifs/gisdatahub-config` once a checkout combines the two repos.

Kept on purpose:

| Job | Why |
| --- | --- |
| `ai.hermes.gateway` | live Hermes gateway on 127.0.0.1:8642, connected to Discord |
| `com.hayden.rack01-knowledgebasket-tunnel` | Knowledge Basket tunnel (port 13773) |
| `sh.portless.proxy` (root) | local HTTPS proxy for `*.local` dev hosts |
| `local.portless-ipv6-hosts` (root) | adds `::1` lines for Portless hosts ([decision 0008](decisions/0008-portless-ipv6-hosts-mirror.md)); pending until `~/finish-cleanup-2026-10-09.sh` runs |
| Logi Options+ and G HUB | both apps kept |

## Remote access

T3 Code is meant to be reachable from other devices only through
`tailscale serve` (tailnet only, proxying 127.0.0.1:3773)
([decision 0006](decisions/0006-t3-remote-access-tailscale-only.md)). Until
T3 is switched to local-only and restarted, it still listens on `*:3773`.
Check with `lsof -nP -iTCP:3773 -sTCP:LISTEN`.
`tailscale` on PATH is the app's CLI at `/usr/local/bin/tailscale`.

## MCP servers

- Claude Code: `claude mcp remove -s user <name>`.
- Codex: edit the tables in `~/.codex/config.toml` while Codex is quit.

## Trash

Removals go to the Trash first ([decision 0004](decisions/0004-trash-first-removal.md)).
List what a folder contains before trashing it, and check the Trash before
emptying it. To keep a copy of the Trash, archive it to
`/Volumes/Storage/Archive/trash-<date>` and record each item's original
location.
