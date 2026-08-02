# Pi Workspace

A local-first, daemon-owned multi-agent developer workspace for Pi, tmux, Kitty, and Git worktrees. The daemon retains durable state and structured Pi SDK events while the Ink client remains replaceable.

## Prerequisites

```bash
# Node 24 and pnpm 10
mise use -g node@24
corepack enable
brew install tmux git sqlite
# Kitty: https://sw.kovidgoyal.net/kitty/binary/
pi                    # run /login once if Pi is not authenticated
```

## Install and build

```bash
cd pi-workspace
pnpm install
pnpm build
pnpm link --global     # installs the pi-workspace command
pi-workspace doctor
```

## Run

```bash
pi-workspace daemon start
pi-workspace daemon status
pi-workspace tui

pi-workspace project add "$HOME/dev/my-repo" --name "My repo"
pi-workspace project list

# Read-only task in the primary checkout
pi-workspace task create --project PROJECT_ID --title "Audit auth" \
  --prompt "Review authentication for concrete defects" --read-only

# Writable task: creates agent/<slug>-<id> and an isolated worktree
pi-workspace task create --project PROJECT_ID --title "Fix auth" \
  --prompt "Fix the auth regression and run tests" --base main

# Follow-up, review, raw shell, explicit commit/PR
pi-workspace task message TASK_ID "Also check refresh-token tests"
pi-workspace task review TASK_ID
pi-workspace process terminal --project PROJECT_ID --task TASK_ID
pi-workspace task validate TASK_ID --command "pnpm test" --yes
pi-workspace task commit TASK_ID --message "fix: auth regression" --yes
pi-workspace task pr TASK_ID --title "Fix auth regression" --body "Validated locally" --yes
# Optional local merge; requires a clean primary checkout on the base branch
pi-workspace task merge TASK_ID --message "Merge auth fix" --yes

pnpm test
pi-workspace daemon stop
```

The TUI provides clickable project/task/process rows, agent/subagent tabs, structured transcript blocks, hover-region wheel routing, right-click menus, middle-click tab close, a click/keyboard task form, composer, approvals, diff/review entry points, process controls, and reconnect/replay. Keyboard equivalents include `Ctrl-K`, `Ctrl-N`, `j/k`, arrows, Enter, Esc, and `?`.

## Safety

Writable tasks never share a working tree. Pi Workspace never automatically resets, merges, deletes branches, removes worktrees, pushes, or creates pull requests. Commit and PR commands require `--yes`; archive is logical only. Permission profiles are policy and approval records, **not an OS sandbox**.

## Development

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm check
pnpm cli -- doctor
pnpm daemon
pnpm tui
```

Architecture and operational details are in [`docs/`](docs/architecture.md). Configuration defaults to `~/.config/pi-workspace/config.toml`; state uses XDG paths with macOS-friendly fallbacks.

## Current platform note

The daemon and Git/Pi flows run without tmux, but process start/focus requires tmux. Mouse input uses xterm SGR mode supported by Kitty. When tmux captures mouse events, use the documented application forwarding policy in [`docs/mouse-interactions.md`](docs/mouse-interactions.md).
