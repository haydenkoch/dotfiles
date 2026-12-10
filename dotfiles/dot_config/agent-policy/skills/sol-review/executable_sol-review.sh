#!/usr/bin/env bash
# Read-only GPT-6.1-Sol review through the Codex CLI (decision D-012).
#
#   sol-review.sh diff   [medium|high] [focus...]          uncommitted changes
#   sol-review.sh base   <branch> [medium|high] [focus...] this branch against <branch>
#   sol-review.sh commit <sha> [medium|high] [focus...]    one commit
#   sol-review.sh plan   <file> [medium|high] [focus...]   a plan before implementation
#
# Codex runs without the user's config (no MCP servers, plugins, hooks, memories
# or project trust), with connectors, web search, browser, computer use and
# sub-agents off, in a read-only sandbox. The diff is captured before the run,
# so Sol reviews a fixed snapshot. Prints only Sol's final answer.
set -euo pipefail

command -v codex >/dev/null 2>&1 || {
  echo "sol-review: codex CLI not found. Fall back to /code-review high." >&2; exit 3; }

mode=${1:-diff}; [ $# -gt 0 ] && shift
ref=""
case "$mode" in
  diff) ;;
  base|commit|plan) ref=${1:?"sol-review: $mode needs an argument"}; shift ;;
  *) echo "sol-review: unknown mode '$mode'" >&2; exit 2 ;;
esac
effort=medium
case "${1:-}" in medium|high) effort=$1; shift ;; esac
focus="$*"

max_bytes=300000
# Capture runs outside Codex's sandbox, so keep git from running repository-
# configured helpers: external diff, textconv, fsmonitor and pagers.
g() { git -c core.fsmonitor=false -c core.pager=cat -c diff.external= "$@"; }
work=$(mktemp -d "${TMPDIR:-/tmp}/sol-review.XXXXXX")
trap 'rm -rf "$work"' EXIT

# Build the review material.
{
  case "$mode" in
    plan)
      [ -r "$ref" ] || { echo "sol-review: cannot read $ref" >&2; exit 2; }
      echo "Review this implementation plan before any code is written. Look for wrong assumptions, missing steps, data or security risk, and a simpler approach if one exists. Read the repository for context as needed."
      echo; echo "--- PLAN ---"; cat "$ref" ;;
    diff)
      git rev-parse --git-dir >/dev/null
      echo "Review the uncommitted changes in this repository (staged, unstaged and the untracked files listed) for correctness, missed requirements, security and data risk."
      echo; echo "--- git status ---"; g status --short
      if git rev-parse --verify --quiet HEAD >/dev/null; then
        echo; echo "--- staged and unstaged diff against HEAD ---"; g diff --no-ext-diff --no-textconv HEAD
      else
        echo; echo "--- staged diff (no commits yet) ---"; g diff --no-ext-diff --no-textconv --cached
      fi
      echo; echo "--- untracked files (read them from the working tree; never open .env, key or credential files) ---"
      g ls-files --others --exclude-standard ;;
    base)
      git rev-parse --verify --quiet "$ref" >/dev/null || { echo "sol-review: unknown ref $ref" >&2; exit 2; }
      echo "Review the changes on this branch compared with $ref for correctness, missed requirements, security and data risk."
      echo; echo "--- git log $ref..HEAD ---"; g log --oneline --no-ext-diff "$ref..HEAD"
      echo; echo "--- git diff $ref...HEAD ---"; g diff --no-ext-diff --no-textconv "$ref...HEAD" ;;
    commit)
      git rev-parse --verify --quiet "$ref^{commit}" >/dev/null || { echo "sol-review: unknown commit $ref" >&2; exit 2; }
      echo "Review the changes introduced by this commit for correctness, missed requirements, security and data risk."
      echo; g show --no-ext-diff --no-textconv --stat --patch "$ref" ;;
  esac
} > "$work/material"

prompt="$work/prompt"
{
  cat <<'EOF'
You are a code reviewer. Do not modify files.
Report only actionable findings, most severe first. For each give: severity (high, medium or low), file:line, the failure scenario, and the evidence. Skip style. If there are none, say "No findings". End with one line naming anything you could not review.
EOF
  [ -n "$focus" ] && printf 'Focus on: %s\n' "$focus"
  echo
  bytes=$(wc -c < "$work/material" | tr -d ' ')
  if [ "$bytes" -gt "$max_bytes" ]; then
    head -c "$max_bytes" "$work/material"
    printf '\n\n[Material truncated at %s of %s bytes. Read the remaining changed files from the repository.]\n' "$max_bytes" "$bytes"
  else
    cat "$work/material"
  fi
} > "$prompt"

off=(apps plugins remote_plugin hooks goals multi_agent computer_use browser_use
     browser_use_external image_generation tool_suggest skill_mcp_dependency_install memories)
flags=()
for f in "${off[@]}"; do flags+=(--disable "$f"); done

if ! codex exec --ignore-user-config --ephemeral -s read-only \
     -m gpt-6.1-sol -c "model_reasoning_effort=\"$effort\"" -c 'approval_policy="never"' \
     -c 'web_search="disabled"' -c 'agents.enabled=false' "${flags[@]}" \
     --skip-git-repo-check -o "$work/answer" - < "$prompt" > "$work/log" 2>&1; then
  echo "sol-review: codex exited with an error. Last log lines:" >&2
  tail -20 "$work/log" >&2
  exit 1
fi
cat "$work/answer"; echo
