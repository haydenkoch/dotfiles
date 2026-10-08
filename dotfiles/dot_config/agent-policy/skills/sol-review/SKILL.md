---
name: sol-review
description: Get a read-only GPT-6.1-Sol review of a plan or diff through the Codex CLI. Use before handing off a consequential change (security, auth, data, migrations, concurrency, infrastructure, public interfaces, or a diff over about 400 lines), for a plan of such a change, or when the user asks for a second opinion.
---

# Sol review

Run the script with the Bash tool and a 600000 ms timeout. Pick the mode that matches what changed:

```bash
bash ~/.claude/skills/sol-review/sol-review.sh diff [medium|high] [focus]          # uncommitted work
bash ~/.claude/skills/sol-review/sol-review.sh base main [medium|high] [focus]     # branch against main
bash ~/.claude/skills/sol-review/sol-review.sh commit <sha> [medium|high] [focus]
bash ~/.claude/skills/sol-review/sol-review.sh plan <file> [medium|high]           # plan before coding
```

- Use high for security, auth, data, migrations and concurrency. Use medium otherwise.
- Add focus text only when one risk matters most, for example "token refresh race".
- For a plan, write it to a file under `${TMPDIR:-/tmp}` first. Include the outcome, constraints, the data or API contract, the rollback and the relevant paths. Do not include your own conclusions as evidence.
- Do not edit files while the review runs. The diff is captured first, but Sol reads untracked files and surrounding code from disk.

The script runs Codex without your Codex config, pins the model and effort, uses a read-only sandbox, and switches off connectors, plugins, hooks, web search and sub-agents. It prints only Sol's answer.

After it returns:

1. Check each finding against the code. Fix the real ones and note why you rejected the others.
2. Tell the user the findings, what you changed and what you rejected, in a few lines. Do not paste the raw output.
3. Run it again only if a fix changed behaviour. Two runs per change at most.

If the script exits 3 (Codex missing) or fails twice, say so and use `/code-review high` instead.
