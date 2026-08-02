# Architecture

```text
Kitty → terminal rendering/macOS integration
  tmux → durable shells, services, tests, logs, raw Pi
    Ink client → replaceable mouse/keyboard presentation
      NDJSON over Unix socket
        daemon → sole lifecycle/state owner
          PiAdapter → AgentSession structured events
          GitAdapter → repositories/branches/worktrees/diffs
          TmuxAdapter → stable %pane IDs and bounded capture
          Store → Drizzle + SQLite/WAL + migrations
```

`packages/core` contains semantic entities, event names, status transitions, and no adapter imports. `protocol` owns versioned Zod wire schemas and the reconnecting client. `storage` owns persistence. Adapter packages contain all Pi, Git, and tmux dependencies. `permissions` evaluates allow/ask/deny rules. `ui-model` is the terminal input and hit-testing layer. Apps compose these packages.

The daemon is the only database writer. It uses a socket lock, `0600` Unix socket, multiple clients, request IDs, replay cursors, structured errors, bounded raw event payloads, and startup reconciliation. Closing the Ink client never stops work.

A future SvelteKit, Tauri, browser bridge, or native client should implement protocol v1, request `event.subscribe` with its last sequence, replay the gap, and render the same entities. Domain or daemon changes are not required.
