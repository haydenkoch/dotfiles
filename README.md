# 🛠️ Mac Ops

The desired-state control repository for Hayden's Macs: configuration, packages, machine expectations, read-only diagnostics, and reviewed maintenance procedures.

## Status and implemented features

The repository includes a chezmoi source, one canonical Brewfile, machine declarations, audit/doctor scripts, storage inventory and cleanup-plan tools, protected paths, and recovery runbooks. Reports describe observed state; they are not desired-state configuration or authorization to delete anything.

## Setup and usage

Use the existing `just`, chezmoi, Homebrew, and mise setup described in [docs/toolchain.md](docs/toolchain.md). Start with the supported read-only overview:

```sh
just status
just plan
```

Choose only the focused check identified by that overview. `just apply` is a separate mutation workflow, and cleanup plans never apply themselves. Read [AGENTS.md](AGENTS.md) before host, package, or service operations.

## Architecture

```mermaid
flowchart LR
    Desired[Dotfiles Brewfile machine declarations] --> Plan[Compare and plan]
    Observed[Mac diagnostics and inventory] --> Plan
    Plan --> Review[Human review and operation-specific approval]
    Review --> Apply[Named reversible reconciliation]
    Apply --> Validate[Focused validation]
```

[dotfiles](dotfiles/) is the sole chezmoi source; [packages](packages/) owns the Brewfile; [machines](machines/) host expectations; [runbooks](runbooks/) reusable procedures. [Decisions](docs/decisions/README.md) explain persistent policy choices.

## Development and validation

Review scoped diffs and protected targets before changes. Dotfile application requires `chezmoi diff` and named paths; package installation, security settings, deletion, and external writes have their own gates. The existing operational guide is retained below.

For project credentials, use the reference-only 1Password workflow in
[docs/project-secrets.md](docs/project-secrets.md) with
[`scripts/project-secrets`](scripts/project-secrets). It injects references for
one explicit command and does not read `.env` files.

## Location and recovery

The checkout is `/Users/hayden/dev/mac-ops`. Keep unmanaged destination backups, machine/service data, credentials, and recovery artifacts separately from desired-state source. Restore the chezmoi source to its documented path and review differences before any apply. Never replace browser profiles, keychains, or live application databases with repository content.

## Earlier project documentation

# Mac Ops

One Git repository for configuring, auditing, debugging, and safely maintaining
Hayden's Macs through Codex.

## What lives here

- `dotfiles/` — chezmoi-managed user configuration
- `packages/Brewfile` — applications, command-line tools, and fonts
- `machines/MBP.yaml` — machine-specific expectations
- `scripts/` — bootstrap, apply, diagnostics, and read-only cleanup scans
- `runbooks/` — repeatable troubleshooting and recovery procedures

## Daily commands

```bash
just status             # short Mac/repository overview; start here
just check packages     # explain package differences
just check dotfiles     # explain managed-file differences
just check security     # compare safe security checks with machines/MBP.yaml
just check storage      # show the latest system-wide storage snapshot
just check              # validate the repository itself
just plan               # show package and dotfile changes; applies nothing
```

Longer investigations remain available as `just audit`, `just doctor`,
`just stale-apps`, `just dev-cleanup`, and `just cleanup-plan`.

Mutation is explicit:

```bash
just apply
```

`just apply` asks for confirmation before running Homebrew Bundle or chezmoi
apply. Cleanup has no automatic apply command: Codex must review a generated
plan with the user first. Cleanup thresholds come from
`config/cleanup-policy.yaml`.

## Storage intelligence

The storage system inventories and plans; it never removes, moves, uploads,
offloads, prunes, uninstalls, or changes Git repositories.

```bash
just storage scan           # normal user-level scan; writes ignored reports only
just storage optimize       # rank the latest evidence by risk, confidence, and impact
just storage target 400GiB  # generate five evidence-bounded no-action plans
just storage git            # summarize repository preservation readiness
just storage drive          # show Drive local allocation separately from cloud usage
```

Google Drive for desktop is not installed, so `just storage drive` and the Drive
half of `just organize inventory` report the mount as unavailable. Reach Drive
with the rclone `gdrive:` remote instead.

`just storage` prints the latest concise status. `just storage scan-system`
performs a broader read-only metadata scan without invoking `sudo`; inaccessible
paths remain explicit limitations. Snapshots and local recommendation-review
state live under ignored `reports/storage/`.

Storage responsibility is intentionally split:

- GitHub: committed source code and repository history.
- Personal Google Drive: personal documents, finished media, project assets,
  exports, installers, and archives.
- `/Volumes/Storage`: projects (`~/dev` links there), archives, and offline
  copies; see [docs/storage-map.md](docs/storage-map.md).
- Internal disk: active application data, current containers, and the short
  list in [docs/home-layout.md](docs/home-layout.md).
- Regenerable: caches, dependencies, build output, simulators, and downloaded
  package artifacts.

Pushing a repository does not reclaim local space. Space is reclaimed only after
remote preservation is verified and the local clone or generated data is
separately reviewed under an exact, newly approved plan. Uploading an archive and
making an already-synced Drive item online-only are also separate workflows.

## Whole-machine organization

The organization control layer turns the storage evidence into small, reversible
batches. Its commands are read-only with respect to the Mac and Drive; they write
ignored manifests under `reports/organization/` only.

```bash
just organize inventory        # refresh local + personal Drive metadata manifests
just organize status           # show headroom gates and exact batch IDs
just organize plan             # print the ordered no-loss plan
just organize batch <id>       # inspect every target and blocker in one batch
just organize verify <id>      # revalidate sources/destinations without changing them
just organize compare          # compare the newest two inventory snapshots
```

Permanent roles are: `~/dev` for active source, `~/Documents` for active non-code
work, Desktop as a seven-day inbox, Downloads as a 14-day inbox, and personal
Google Drive (`me@haydenkoch.com`) for canonical documents, media, assets,
references, and archives. The controlled Drive root folders are declared in
`config/organization-policy.yaml`.

No general apply command exists. Every copy, metadata move, repository relocation,
or product-native cleanup requires a separate exact task. Batches stop below 80
GiB free, target 100 GiB before migration, contain no more than ten targets or 20
GiB, verify checksums and relative paths, and retain original sources for 30 days.

## New Mac

```bash
git clone <repository-url> "$HOME/dev/mac-ops"
cd "$HOME/dev/mac-ops"
./scripts/bootstrap             # prints the plan
./scripts/bootstrap --apply     # performs the approved bootstrap
```

The bootstrap configures chezmoi to use `dotfiles/` while Git operates from
the repository root.
