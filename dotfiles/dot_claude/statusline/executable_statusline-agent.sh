#!/usr/bin/env bash
# Claude Code status line: model, effort, context against the working budget
# (decision D-013), and session cost. Reads the session JSON on stdin.
budget=${CLAUDE_CONTEXT_BUDGET:-200000}
jq -r --argjson budget "$budget" '
  (.context_window.total_input_tokens // 0) as $t
  | ($t * 100 / $budget | floor) as $pct
  | (if $pct >= 90 then "!! " elif $pct >= 60 then "! " else "" end) as $flag
  | "\(.model.display_name // "Claude") · \(.effort.level // "default") · \($flag)ctx \($t / 1000 | floor)k/\($budget / 1000 | floor)k (\($pct)%)"
    + (if .cost.total_cost_usd then " · $\(.cost.total_cost_usd * 100 | round / 100)" else "" end)'
