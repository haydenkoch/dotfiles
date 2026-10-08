---
name: repo-bootstrap
description: Set up a new repository, or bring an existing one up to the standard layout, with AGENTS.md, a decisions folder, a commit-msg hook, mise tasks, CI and Dependabot. Use when the user starts a project or asks to standardise a repo.
---

# Repository bootstrap

Templates are in `templates/` next to this file. Write files only. Creating the GitHub repository, pushing and enabling branch rules stay with the user.

1. Inspect first: lockfile, `packageManager`, existing hooks (`.githooks`, `.husky`, `lefthook.yml`, `.pre-commit-config.yaml`), CI, AGENTS.md, CLAUDE.md, docs/decisions or docs/adr. Keep what exists and fill only the gaps. Do not add a second hook runner, dependency bot or release tool.
2. Instructions: copy `AGENTS.template.md` to `AGENTS.md` and fill in the commands that actually work here. `CLAUDE.md` is the single line `@AGENTS.md` (`CLAUDE.template.md`). If both files already exist with different content, merge into AGENTS.md and ask before replacing CLAUDE.md.
3. Decisions: create `docs/decisions/README.md` from `decisions-README.md` and `0001-record-decisions.md` from `decision-0001.md`, with today's date. `decision-template.md` is the shape for later records.
4. Commit messages: skip if the repo already validates them. If a hook runner exists (Husky, lefthook, pre-commit, an existing `.githooks` with `core.hooksPath` set, or executable non-sample files in `.git/hooks`), add `commit-msg` through that runner. Only when there is no runner, copy `commit-msg` to `.githooks/commit-msg`, make it executable and run `git config core.hooksPath .githooks` (repo-local). Changing `core.hooksPath` turns off hooks in `.git/hooks`, so ask before doing it in a repo that has any.
5. Toolchain: write `mise.toml` from `mise.toml.example` with the real runtime versions and a `check` task that runs the repo's own lint, type check and tests. Python repos use `uv sync --locked` and ruff instead of the pnpm lines.
6. CI: copy `ci.yml` (JavaScript) or `ci-python.yml` (Python) to `.github/workflows/ci.yml`, and `dependabot.yml` to `.github/dependabot.yml`, changing its first ecosystem to `pip` or `uv` for Python. Before writing, check the latest major of each action with `gh api repos/<owner>/<action>/releases/latest --jq .tag_name`.
7. Secrets: write `.env.example` from `env.example` with variable names only, and make sure `.gitignore` covers `.env` and `.env.*` except `.env.example`.
8. Release: write one line under "Release" in AGENTS.md. Deployed apps get no versions. A published package gets release-please (`bump-minor-pre-major: true` before 1.0) or, for a publishing pnpm monorepo, Changesets. Add the workflow only when the user confirms the repo publishes.
9. Run `mise run check` once and show the result. Commit as `chore: bootstrap repository tooling`.

Then tell the user what to do on GitHub: create the repo, allow squash merge only with the PR title as the commit message, delete branches on merge, and require the `ci` checks on main.
