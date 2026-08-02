# Troubleshooting

Run `pi-workspace doctor` first.

- **Daemon lock exists:** check `pi-workspace daemon status`. Remove the `.lock` only after verifying the recorded PID is gone; never remove a live lock.
- **Socket unavailable:** start the daemon and inspect the configured Pino log.
- **No Pi models:** run `pi`, then `/login`; doctor reports authenticated model count.
- **tmux not found:** `brew install tmux`. Managed SDK agents still work; processes do not.
- **Mouse missing in tmux:** verify `tmux show -gv mouse` and inspect custom bindings for missing `send-keys -M`.
- **better-sqlite3 load failure:** reinstall dependencies on Node 24 and approve its build script if pnpm did not use a prebuild.
- **Task startup failed:** inspect task events and retained raw payload. Writable worktree/branch state is preserved for recovery.
- **Stale task/process:** the daemon found a missing worktree or `%pane_id`. Recreate or explicitly archive; no automatic cleanup occurs.
- **Dirty worktree cleanup:** cleanup is intentionally refused. Review and commit/stash manually; Pi Workspace never discards changes.
