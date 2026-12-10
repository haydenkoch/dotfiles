# Decisions

Choices the code can't explain on its own. Add a record as `NNNN-slug.md` and
list it here in the same change. A reversal adds a new record and marks the old
one superseded.

| No. | Decision | Status | Date |
| --- | --- | --- | --- |
| [0001](0001-mise-no-auto-prune.md) | mise never prunes on upgrade | accepted | 2026-10-08 |
| [0002](0002-orbstack-only-docker.md) | OrbStack is the only Docker | accepted | 2026-10-08 |
| [0003](0003-internal-vs-storage-layout.md) | Projects and archives live on Storage; a short list stays internal | accepted | 2026-10-08 |
| [0004](0004-trash-first-removal.md) | Removals go to the Trash, and the Trash is archived before emptying | accepted | 2026-10-08 |
| [0005](0005-spotlight-skips-code-and-archives.md) | Spotlight skips code and archives on Storage | accepted | 2026-10-08 |
| [0006](0006-t3-remote-access-tailscale-only.md) | T3 Code remote access is Tailscale only | accepted | 2026-10-08 |
| [0007](0007-no-home-zsh-startup-files.md) | No `~/.zshrc` or `~/.zprofile`; zsh config lives under `ZDOTDIR` | accepted | 2026-10-08 |
| [0008](0008-portless-ipv6-hosts-mirror.md) | A root daemon mirrors Portless hosts entries as `::1` so `.local` names resolve at once | accepted | 2026-10-09 |
| [0009](0009-project-secrets.md) | Project credentials use scoped 1Password references and `op run` | accepted | 2026-10-10 |
| [0010](0010-project-destinations.md) | Code uses private working repositories; non-code uses personal Drive | accepted | 2026-10-10 |
