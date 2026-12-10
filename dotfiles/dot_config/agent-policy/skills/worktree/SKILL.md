---
name: worktree
description: Create, set up or clean up a git worktree so a second writer or a parallel task does not share the current checkout. Use when two agents or tasks would edit the same repository at once.
---

# Worktrees

## Create

1. If the repository has its own worktree command (a `worktree` script in package.json, a Makefile target, or scripts/worktree*), use it and skip to Set up. web-gis: `pnpm worktree new SLI-<n> --agent <agent> --slug <slug>`.
2. In T3, a new thread can get its own worktree through `t3_thread_launch` with `workspaceStrategy: {type: "worktree", ...}`. Use that only when the user asked for a separate thread.
3. Otherwise:

```bash
repo=$(git rev-parse --show-toplevel)
base=$(git -C "$repo" rev-parse --verify <base-branch>)   # the branch the user named, else the default branch
dir="$(dirname "$repo")/$(basename "$repo")-worktrees/<slug>"
git -C "$repo" worktree add -b <type>/<slug> "$dir" "$base"
```

Use `type/slug` branch names (feat, fix, chore, docs, refactor), with the issue key when there is one. Uncommitted changes in the main checkout do not carry over; commit them or tell the user.

## Set up

- Install from the lockfile inside the worktree: `pnpm install --frozen-lockfile`, `uv sync --locked`, or the repo's setup task. Never symlink node_modules or .venv from another checkout.
- Copy only the untracked files listed in `.worktreeinclude` (or that the user names), such as .env.local. Do not read them.
- Start servers through Portless so the worktree gets its own URL. Use a separate local database name if this branch changes migrations.

## Clean up

After the branch is merged or abandoned:

```bash
git -C "$dir" status --porcelain            # must be empty
git -C "$repo" log --oneline <type>/<slug> --not --remotes <base-branch>   # must be empty: commits on neither a remote nor the base
git -C "$dir" status --porcelain --ignored=matching --untracked-files=all | grep '^!!' |
  grep -Ev '^!! (.*/)?(node_modules|\.venv|dist|build|\.svelte-kit|\.turbo|coverage|__pycache__|\.pytest_cache)/$'
```

The first two must print nothing. The third lists ignored files that are not rebuildable output, such as a local database, exports or copied .env files; `git worktree remove` deletes them with the directory. If any check prints something, stop and ask, naming those paths (do not open them). Otherwise stop the processes you started, then run `git worktree remove "$dir"` (the user is asked) and, after asking, `git branch -d <type>/<slug>` (also asked). Use `--force` only when every uncommitted change is already saved elsewhere (for example a pushed `wip/<branch>` that matches the working tree); never run `git worktree prune`, and never touch worktrees you did not create, including those under ~/.codex/worktrees.
