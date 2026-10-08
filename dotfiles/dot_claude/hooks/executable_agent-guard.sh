#!/bin/bash
# PreToolUse guard for Bash. permissions.ask catches the plain forms of risky
# commands in every mode. This hook denies disguised forms so they fall back to
# the plain form, which the ask rule then gates.
command=$(jq -r '.tool_input.command // empty')
[ -z "$command" ] && exit 0

deny() {
  jq -n --arg reason "$1" '{hookSpecificOutput: {hookEventName: "PreToolUse",
    permissionDecision: "deny", permissionDecisionReason: $reason}}'
  exit 0
}

has() { printf '%s' "$command" | grep -Eq "$1"; }

# git options before the subcommand: -C dir, -c key=val, --git-dir=..., --work-tree=...
gitopts='([[:space:]]+(-[cC][[:space:]]+[^[:space:]]+|--(git-dir|work-tree)(=|[[:space:]]+)[^[:space:]]+))+'

if has "\bgit${gitopts}[[:space:]]+[\"']?push\b" || has "\bgit[[:space:]]+[\"']push[\"']"; then
  deny 'Run the push as plain `git push ...` so the user is asked first.'
fi
if has "\bgit${gitopts}[[:space:]]+worktree[[:space:]]+(remove|prune)\b"; then
  deny 'Run worktree removal as plain `git worktree remove ...` so the user is asked first.'
fi
if has '\bgit[[:space:]]+worktree[[:space:]]+remove\b.*([[:space:]]-f\b|--force)'; then
  deny 'Do not force-remove a worktree. Check its status and unpushed commits, then ask the user.'
fi
# Commit flags: drop message values, then drop quote characters, one command per
# line. A message mentioning -n passes; a quoted "--no-verify" is still caught.
segments=$(printf '%s' "$command" | tr ';|&' '\n\n\n' |
  sed -E "s/(-[a-zA-Z]*m|--message|-F|--file)(=|[[:space:]]+)(\"[^\"]*\"|'[^']*'|[^[:space:]]+)/\\1/g" |
  tr -d "\"'")
if printf '%s' "$segments" | grep -Eq '\bgit\b.*[[:space:]]commit\b.*([[:space:]]-[a-zA-Z]*n[a-zA-Z]*([[:space:]]|$)|--no-verify)'; then
  deny 'Commit without --no-verify. Fix what the hook reports instead of skipping it.'
fi
if printf '%s' "$segments" | grep -Eq '\bgit\b.*-c[[:space:]]*core\.hooks[Pp]ath'; then
  deny 'Do not override core.hooksPath on the command line. Fix what the hook reports.'
fi
if has '\b(ba|z)?sh[[:space:]]+-[a-z]*c[[:space:]].*(git[[:space:]]+push|gh[[:space:]]+pr[[:space:]]+(create|merge)|rm[[:space:]]+-[a-zA-Z]*[rR])'; then
  deny 'Run push, pull request or recursive delete commands directly, not inside a shell wrapper, so the user is asked first.'
fi
if has '(/usr)?/bin/rm[[:space:]]+-[a-zA-Z]*[rR]'; then
  deny 'Use plain `rm -rf ...` so the user is asked first.'
fi
if has '\brm[[:space:]]+(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)' && ! has '\brm -rf '; then
  deny 'Write recursive deletes as plain `rm -rf ...` so the user is asked first.'
fi
# gh api writes, checked per command: an explicit write method, request fields
# or input (which make the default method POST unless GET is explicit), or any
# GraphQL call that is a mutation or reads its query from a file.
while IFS= read -r seg; do
  printf '%s' "$seg" | grep -Eq '\bgh[[:space:]]+api\b' || continue
  in_seg() { printf '%s' "$seg" | grep -Eq "$1"; }
  if in_seg '(-X|--method)[[:space:]=]*(POST|PATCH|PUT|DELETE)'; then write=1
  elif in_seg '\bgh[[:space:]]+api[[:space:]]+graphql\b'; then
    in_seg 'mutation|--input' && write=1
  elif in_seg '[[:space:]](-[fF]|--field|--raw-field|--input)([[:space:]=]|[^[:space:]]|$)' &&
       ! in_seg '(-X|--method)[[:space:]=]*GET'; then write=1
  fi
  [ -n "${write:-}" ] && deny 'GitHub writes through gh api need the user. Ask them to run it or approve a plain gh command.'
done <<EOF_SEGMENTS
$(printf '%s' "$command" | tr ';|&' '\n\n\n')
EOF_SEGMENTS
exit 0
