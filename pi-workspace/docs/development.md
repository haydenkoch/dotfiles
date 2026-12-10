# Development

Use Node 24 and pnpm. Run `pnpm install`, then `pnpm check`. Drizzle schema is in `packages/storage/src/schema.ts`; generate a migration with `pnpm exec drizzle-kit generate` and commit SQL plus metadata.

Tests use temporary SQLite databases and Git repositories. `tests/daemon.test.ts` runs real Unix sockets, multiple clients, restart persistence, and duplicate-instance prevention. Git tests create real branches/worktrees. Mouse tests feed raw SGR sequences.

Keep core free of Ink/Pi/Git/tmux/Drizzle. Validate external data with Zod. Preserve recoverable state before starting Pi. Never add automatic merge, reset, cleanup, push, or branch deletion.
