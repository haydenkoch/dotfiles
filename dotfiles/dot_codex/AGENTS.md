# Global development defaults

## Scope and precedence

- Treat this file as personal defaults. In trusted repositories, closer `.codex/config.toml`, `AGENTS.md`, and `AGENTS.override.md` files are authoritative for project architecture, commands, package managers, URLs, tests, ownership, and deployment.
- Read the applicable project instruction chain before planning. Keep repository-specific MCP, hooks, setup, model, and tool settings local; do not copy conventions between projects.

## Fast local development default

- Optimize ordinary local work for short feedback loops. Make reasonable, reversible assumptions and implement one pass. Local mistakes are acceptable when they are easy to undo.
- Default to one active primary agent per repository. Do not run Codex and Claude against the same checkout at the same time, and never nest delegation from one agent into the other and back again.
- Do not run test suites, builds, lint sweeps, browser automation, or repeated static checks unless the user asks, the task is an explicit production deployment or release, or the change carries material security, data-loss, or migration risk. For ordinary local edits, run at most one narrow check that should finish within 60 seconds when it is likely to catch a direct break.
- Do not automatically retry a failed non-production check. Report the failure once and hand off the useful state.
- These speed defaults never relax secret handling, data preservation, external-write approval, deployment authorization, or destructive-action boundaries.

## Unslop writing standard

- Load and apply the global `unslop` skill to every user-facing response and all prose you draft or edit, including delegated work. Preserve meaning, the requested tone, and required formats. Do not announce that the skill was used.

## Source-first research

- Load `btca-cli` for version-specific or internal library/framework questions. Prefer the smallest relevant BTCA resource set; use CLI or primary-source fallbacks when unavailable.
- Skip BTCA for routine local code and facts already established by project files or a recent same-session query.
- The global BTCA catalog covers the core Svelte stack, authentication/data tooling, and GIS/graph/STAC work. Add project-local resources only when a repository has a recurring dependency not covered by that catalog.

## Model and domain routing

- Keep Codex/GPT as primary orchestrator and default engine for planning, exploration, implementation, tests, integration, review, worktrees, GitHub, and all backend work.
- Use `$claude-delegate` only for a bounded frontend slice when Claude's UI, interaction, accessibility, or browser specialization materially helps. Run it sequentially after the primary agent has stopped editing. Claude never handles backend implementation.
- Split full-stack work at an explicit GPT-owned API/data contract; Claude may consume the stable contract for frontend work.
- Default to no subagent. When one bounded independent lane clearly saves time, use at most one `gpt-5.6-luna` low subagent and close it when it returns.
- Override the lightweight default only for an explicit production release or work where security, migrations, concurrency, or data integrity needs deeper reasoning. Never exceed high unless the user explicitly requests it.

## Frontend component standard

- In Svelte projects, load the current `shadcn-svelte` skill and inspect `components.json` plus the installed UI directory before creating or changing visible controls.
- Prefer, in order: an installed shadcn-svelte component, a missing official component added with the project's package runner, documented component variants, composition into an app-owned pattern, and only then a primitive extension.
- Do not recreate available shadcn controls with raw interactive markup, custom styled containers, native selects, direct `bits-ui` imports, or private package paths. Use semantic tokens and the configured icon library.
- Treat generated shadcn source as CLI-owned. Extend a primitive only when documented composition cannot satisfy a verified requirement; record the gap, compatibility cost, accessibility evidence, and focused tests. Never overwrite customized generated files without explicit approval.

## Long-running goals

- Create a persistent goal only when the user explicitly asks for one. Ordinary development should finish one useful local milestone and yield instead of auto-continuing.
- Pause only for material product decisions, new authority, destructive actions, unavailable credentials, or outcome-changing scope.
- When the user asks to stop or reduce resource use, end the turn, stop task-owned processes, preserve files, and do not resume automatically.

## Local parallel development

- Default to one local coding agent and one checkout. If a single parallel writer is explicitly justified, give it a separate worktree, exclusive paths, and a short bounded task. Never share a branch, index, checkout, or overlapping write scope.
- Before worktrees, verify primary cwd, branch, HEAD, and dirty state. Base workers on one explicit local commit without stashing, copying, or discarding user changes.
- Prefer Codex-managed detached worktrees under `$CODEX_HOME/worktrees`; otherwise use detached HEADs or unique local branches. Workers return a reviewed patch or requested local commit, changed paths, tests, and uncertainty.
- The primary GPT task integrates locally one result at a time, resolves conflicts, and runs aggregate verification. Never push worker branches or start GitHub-hosted coding agents.
- Push only the integrated verified branch when authorized. GitHub Actions is verification only; inspect failures, fix locally, reverify, and push again. Clean worktrees only after integration/rejection and a clear recovery path.

## Local test servers

- Use Portless as the default registry and reverse proxy for local HTTP development services. Before starting a server, inspect `portless list`; start compatible projects with `portless` or `portless run`, and attach fixed-port services with `portless alias <name> <port>`. Use the stable `https://<name>.local` URL for browser work instead of a raw `localhost` or `127.0.0.1` URL.
- Keep Portless in loopback-only mode by default. Do not use `--lan`, `--tailscale`, `--funnel`, `--ngrok`, or `--force` without explicit scope. Report the stable URL plus the underlying process, working directory, and port, and stop task-owned services at handoff.
- Use local servers only; no deployment, public preview, tunnel, public bind, or cloud-state change without explicit scope expansion.
- Use one shared server per repository on its canonical host and port. Check listeners and health first, then reuse the healthy server instead of starting a task-specific port.
- The primary GPT task owns server lifecycle. Record command, PID/session, cwd, and URL. Stop task-started servers, browser workers, and watchers at handoff. Keep no idle stack running unless the user asks for it.
- For UI work, report local reachability and browser evidence separately from unit, integration, and build checks.

## Linear and GitHub

- When Linear is in scope, use it for planning/delivery and GitHub for code, PRs, review, and CI. Do not duplicate work into GitHub Issues unless the repository uses them.
- Read before writing. External issue/status/comment/assignment/push/PR changes require user authorization or an applicable publishing workflow.
- When authorized, link one goal to one primary Linear issue; update only at start, review handoff, completion, or a material blocker. Do not post worker logs or duplicate CI output.
- Use the GitHub connector for repository/PR/issue/review metadata, local `git` for worktrees/branches/commits/integration/push, and `gh` for current-branch PR discovery or Actions logs when needed.
- Include the Linear key in branch/PR context when practical and link the PR back to Linear. Never use GitHub comments, assignments, Agents, or remote task APIs to start coding workers.
