# 0007: No ~/.zshrc or ~/.zprofile

Status: accepted, 2026-10-08

## Context

`~/.zshenv` sets `ZDOTDIR` to `~/.config/zsh`, so zsh never reads `~/.zshrc` or
`~/.zprofile`. Vendor installers (Hermes, cua-driver, ToolHive, kimi-code,
OpenClaw) still appended PATH and completion lines to them, and Claude Code shell snapshots
source `~/.zshrc` from the home folder regardless of `ZDOTDIR`. The files had
become a second, unmanaged config that only agent shells saw.

## Decision

Both files are removed. Exports live in `dotfiles/dot_zshenv`; machine-local
aliases and PATH entries live in `~/.config/zsh/local.zsh`, which chezmoi
creates once and never overwrites. The removed copies are in
`/Volumes/Storage/Archive/home-loose-2026-10-08/home-rc`.

## Consequences

No shim `~/.zshrc` sources the real config, because that would bring
`noclobber` and the `ls` alias into Claude Code shells. A missing `~/.zshrc` is
fine for Claude Code. When an installer recreates either file, port what is
needed and trash it.
