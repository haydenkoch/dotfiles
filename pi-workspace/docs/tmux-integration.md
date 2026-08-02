# tmux integration

Tmux owns durable shells, servers, watchers, logs, databases, workers, and raw Pi sessions. Managed Pi SDK agents do not require panes.

The adapter checks availability, creates sessions/windows, emits `#{pane_id}`, lists all panes with explicit `-F` fields, captures bounded joined output, sends interrupt, respawns, detects dead/stale panes, and returns an attach/focus command. `%pane_id` is authoritative; names are labels only.

```bash
pi-workspace process start --project ID --name dev --command "pnpm dev"
pi-workspace process terminal --project ID --task TASK_ID
pi-workspace process stop PROCESS_ID
pi-workspace process restart PROCESS_ID
pi-workspace process focus PROCESS_ID
```

Output capture defaults to 500 lines and caps at 5,000. The daemon does not store unlimited pane history. Control mode is reserved for future high-volume asynchronous pane notifications; stable formatted CLI output is sufficient for v1 reconciliation.
