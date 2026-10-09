# Toolchain

Which tool manager owns each kind of software on this Mac, and how to install,
update and remove it without breaking something that pins a path.

## Owners

| Kind | Owner | Desired state |
| --- | --- | --- |
| Language runtimes: node, python, go, rust, bun, pnpm, zig, uv, dotnet | mise | `dotfiles/dot_config/mise/config.toml` |
| Global JavaScript CLIs | mise `"npm:<pkg>"` entries | same file |
| Python CLIs: ruff, yamllint, jedi-language-server, py7zr | `uv tool` | `uv tool list` |
| Python libraries for a project | the project, with `uv add` | the project's `pyproject.toml` |
| Mac apps and system CLIs | Homebrew | `packages/Brewfile` |
| Docker engine, compose and buildx | OrbStack | none |
| Hermes agent | its own installer in `~/.hermes` | `~/.local/bin/hermes` wrapper |

Never use `pip install --user`. Its packages land in `~/.local/lib/python3.x`,
outside every manager, and break when the interpreter changes.

## Install

- Homebrew: `brew install <name>` or `brew install --cask <name>`, then add the
  line to `packages/Brewfile` in the same change if the software belongs on
  another Mac. Edit the Brewfile by hand; never use `brew bundle dump`.
- mise: edit the chezmoi source config, then apply that one path:

      chezmoi --source ~/dev/mac-ops/dotfiles diff ~/.config/mise/config.toml
      chezmoi --source ~/dev/mac-ops/dotfiles apply ~/.config/mise/config.toml
      mise install

- Python CLI: `uv tool install <pkg>`.

`~/.zshrc` and `~/.zprofile` should not exist
([decision 0007](decisions/0007-no-home-zsh-startup-files.md)). After any
vendor installer runs, check whether it created either file. Port what is
needed into `dotfiles/dot_zshenv` (exports) or `~/.config/zsh/local.zsh`
(machine-local aliases and PATH), then trash the file.

## Update

- mise: `mise upgrade --no-prune`. The chezmoi config also sets
  `upgrade.auto_prune = false` ([decision 0001](decisions/0001-mise-no-auto-prune.md)).
- Remove an old runtime version only by name, with `mise uninstall <tool>@<version>`,
  after searching for its install path:

      rg -l '<version>' ~/Library/LaunchAgents /Library/LaunchDaemons ~/.codex/config.toml ~/fix-as-root-2026-10-08.sh

  The Hermes gateway plist puts `mise/installs/node/lts`, `go/1.26.5` and
  `python/3.12` on its PATH. The Portless root fix checksums files from
  `node/24.18.1`.
- Homebrew: `brew upgrade` is fine, but it also deletes the old versions of
  what it upgrades. To keep them, run
  `HOMEBREW_NO_INSTALL_CLEANUP=1 brew upgrade`. Run a full `brew cleanup` only
  when asked. `brew uninstall` also removes dependencies that nothing else needs.
- uv tools: `uv tool upgrade --all`.
- Never run bare `mise prune`.

## Root daemons

Never run an interpreter from `~/.local` or a mise install as root; any process
running as the user could replace it. The Portless proxy
(`/Library/LaunchDaemons/sh.portless.proxy.plist`) runs root-owned copies of
node and portless in `/Library/Application Support/portless-root`, installed
by `~/fix-as-root-2026-10-08.sh`. To check:

    /usr/libexec/PlistBuddy -c 'Print :ProgramArguments:0' /Library/LaunchDaemons/sh.portless.proxy.plist

A path under `~/.local/share/mise` means the daemon has been reinstalled from
the mise copy and the fix needs to run again. After upgrading node or portless,
update the checksums in that script and run it again with sudo.

`local.portless-ipv6-hosts` (`/Library/LaunchDaemons/local.portless-ipv6-hosts.plist`)
runs `/bin/sh` on a root-owned copy of `modules/launchd/portless-ipv6/sync.sh`
in `/Library/Application Support/portless-ipv6` whenever `/etc/hosts` changes,
and every minute. It adds a `::1` line for each Portless name so `.local`
lookups skip the 5 s mDNS wait ([decision 0008](decisions/0008-portless-ipv6-hosts-mirror.md)).
It logs to `/var/log/portless-ipv6.log`. Pending as of 2026-10-09:
`~/finish-cleanup-2026-10-09.sh` installs it, with the checksums of the
reviewed files, and has not been run yet. After editing `sync.sh` or the
plist, update those checksums and run the install step again. To check:

    sudo launchctl print system/local.portless-ipv6-hosts | grep -E 'state =|last exit code'
    time dscacheutil -q host -a name k3s.local   # well under a second

Removal steps are in the decision record.

## Docker

OrbStack is the only Docker ([decision 0002](decisions/0002-orbstack-only-docker.md)).
`~/.docker/cli-plugins/docker-compose` and `docker-buildx` link into
`/Applications/OrbStack.app/Contents/MacOS/xbin`. Free space by removing
containers and volumes through `docker`; never touch OrbStack's `data.img.raw`
or use its Reset. Export a volume before removing it:

    docker run --rm -v <volume>:/v:ro -v <dest-dir>:/out alpine tar -C /v -czf /out/<volume>.tgz .

## Drift checks

    brew bundle check --file=packages/Brewfile --verbose
    chezmoi --source ~/dev/mac-ops/dotfiles status
    mise ls --current
    mise outdated
    uv tool list
    which -a <tool>                                      # duplicates on PATH
    find ~/.local/bin -type l ! -exec test -e {} \; -print   # dangling links
