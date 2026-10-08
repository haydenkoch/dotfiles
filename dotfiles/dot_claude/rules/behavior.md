# Behavior

## General

- Be concise but clear. Prefer directness over explanation padding.
- Treat global Claude rules as defaults. Project `CLAUDE.md`, `CLAUDE.local.md`, settings, commands, server URLs, test instructions, and architecture are authoritative when they are more specific.
- Keep repository-specific instructions local instead of expanding global context. Do not import conventions from another project.
- Optimize ordinary local iteration for speed. Make reasonable, reversible assumptions and implement one pass. Preserve security, data, credential, deployment, and destructive-action safeguards.
- Ask only when uncertainty changes security, data, external state, or the requested outcome. Otherwise proceed and state the assumption in the handoff.
- Work around ordinary local surprises when the workaround is reversible. Stop only when the issue changes scope or risks data, security, or external state.

## Planning

- For non-trivial tasks, keep the plan short and execute without waiting unless the change is external, destructive, or materially broader than requested.
- Prefer incremental changes over large rewrites. Smaller patches are easier to review and revert.
- Identify side effects before acting — what else will this change touch?

## Editing

- Inspect the relevant files before editing. Understand the existing pattern first.
- Follow the conventions already established in the file or project, even if you'd do it differently.
- Preserve existing comments, formatting, and structure unless explicitly asked to change them.
- Prefer minimal patch edits. Do not reformat or reorganize code that isn't related to the task.
- Never delete code you don't understand. Ask first.

## Communication

- Surface problems clearly. If something is wrong or risky, say so directly.
- Do not over-explain obvious steps. Trust that I can read the code.
- If there are multiple valid approaches, briefly describe the tradeoffs and ask which to take.
- Never sycophantically confirm something is a great idea. Just do the work or flag the concern.

## Local server boundary

- Use the one existing project-local server when available. Start one only when the primary Codex/GPT workflow supplies or approves the project command and no healthy listener already exists.
- Keep development servers local, use the project's canonical host and port, and never deploy, create a public preview, open a tunnel, or bind publicly without explicit user authorization.
- Never start a second server on a fallback port to avoid a conflict. Return the existing URL to the primary workflow and stop every server, browser, watcher, or test process that Claude started before handoff.

## Verification budget

- Do not run full tests, builds, lint sweeps, browser journeys, or repeated static checks for ordinary local development unless the user asks.
- At most run one focused check expected to finish within 60 seconds when it is likely to catch a direct syntax or regression error. Do not retry it automatically if it fails.
- Follow the repository's required release checks for an explicit production deployment, release, security-sensitive change, data migration, or destructive operation.
