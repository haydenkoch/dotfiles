# Mac Operations Agent

This repository is the control plane for Hayden's macOS computers. Treat Git
as the desired-state record and the Mac as the current state to inspect,
compare, and carefully reconcile.

## Sources of truth

- `dotfiles/` is the chezmoi source directory.
- `packages/Brewfile` is the only Homebrew package manifest.
- `machines/` declares per-machine expectations.
- `config/protected-paths.txt` lists paths cleanup must never modify.
- Generated reports and cleanup plans are evidence, not desired state.

Do not copy dotfiles into other repository directories. Do not generate a
second Brewfile. The compatibility paths `~/.Brewfile` and
`~/.config/Brewfile` are symlinks to `packages/Brewfile`.

Reference docs: `docs/toolchain.md` (who installs what, and how to update),
`docs/home-layout.md`, `docs/storage-map.md`, `docs/apps-and-services.md`.
Decisions are recorded in `docs/decisions/README.md`.

## Operating model

1. Start with `just status`, then run only the focused check it identifies.
2. Explain the specific discrepancy or likely cause.
3. Show the exact proposed targets and commands.
4. Prefer reversible, idempotent changes.
5. Validate after every applied change.
6. Record reusable diagnostics or fixes here.

Read-only diagnostics may run without approval. A cleanup scan or plan must
never delete, unload, uninstall, or reset anything.

## Approval gates

Ask immediately before:

- using `sudo` or changing account permissions;
- deleting files, emptying Trash, uninstalling apps, or pruning containers;
- unloading services or changing login items;
- changing firewall, DNS, FileVault, SIP, Gatekeeper, TCC, SSH keys, or VPNs;
- exposing services to the network or transmitting private data;
- pushing Git commits or rewriting published history.

Never disable security protections to make software work. Prefer moving an
approved cleanup target to Trash over permanent deletion. Resolve every target
to an absolute path and compare it with `config/protected-paths.txt` first.

## Dotfiles

Use:

    chezmoi --source "$HOME/dev/mac-ops/dotfiles" \
      --working-tree "$HOME/dev/mac-ops" <command>

Review `chezmoi diff` before applying. Back up unmanaged destination content
before replacing it. Never commit tokens, keys, machine identifiers, browser
profiles, keychains, or application databases.

## Packages

- Prefer Homebrew for persistent system tools and Mac applications.
- Prefer mise for language runtimes and project tools.
- Update `packages/Brewfile` only when software belongs on another Mac.
- Do not use `brew bundle dump` as the desired state.
- `brew bundle check` is diagnostic; `brew bundle install` is an apply action.

## Cleanup

- Scanners write reports or stdout only.
- A cleanup plan must include the absolute path, size, reason, and recovery
  method for every target.
- Age alone is not sufficient evidence that a file or app is safe to remove.
- Never target active projects, dotfiles, documents, photos, cloud-sync roots,
  browser profiles, password managers, or backups automatically.

## Do not

- Run bare `mise prune`, or `mise upgrade` without `--no-prune`.
- Run `docker system prune -a`, `docker image prune -a`, or any prune with `--volumes`.
- Trash a folder without listing what it contains first.
- Use `--zap` on codex-app, t3-code, kitty@nightly, termius or google-chrome.
- Run `brew uninstall --cask wireshark-app`; it removes the helper tshark needs.
- Run `sfltool resetbtm`.
- Run `prlctl` or `qlmanage` from agent shells.
- Run `docker compose up -d` or `down -v` in `~/hermes`; it defines the kept
  open-webui-data and hindsight-data volumes.
- Run a full `chezmoi apply`; apply named paths.
- Stop the Hermes gateway, the timesheets context-lab stack, the Knowledge
  Basket tunnel or OrbStack during cleanup.

## Git

Keep changes small and logically grouped. A setup or migration request permits
a local commit after validation. Never push unless the user explicitly asks.
