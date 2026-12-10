#!/bin/bash
# Feeds sample commands to agent-guard.sh and checks the decision. Run with
# bash agent-guard.test.sh [path-to-agent-guard.sh]. Nothing is executed.
guard=${1:-$(dirname "$0")/agent-guard.sh}
pass=0; fail=0
t() {
  r=$(jq -n --arg c "$1" '{tool_input:{command:$c}}' | bash "$guard" |
      jq -r '.hookSpecificOutput.permissionDecision // empty' 2>/dev/null)
  r=${r:-allow}
  if [ "$r" = "$2" ]; then pass=$((pass+1)); else fail=$((fail+1)); printf 'MISMATCH got=%s want=%s  %s\n' "$r" "$2" "$1"; fi
}
while IFS= read -r c; do [ -n "$c" ] && t "$c" allow; done <<'ALLOW'
git push
git push origin main
git status && git log --oneline -5
pnpm test
rm -rf build
gh api repos/x/y
gh api repos/x/y/pulls --jq .[].title
gh api -X GET search/issues -f q=bug
gh api graphql -f query="query { viewer { login } }"
git commit -m "fix(api): handle null"
git commit -am "feat: x"
git -C /repo commit -m "chore: y"
git worktree add ../r-worktrees/x -b feat/x main
git worktree remove ../r-worktrees/x
git worktree remove --force ../r-worktrees/x
git worktree remove -f ../r-worktrees/x
git log -n 5
git commit -m "docs: mention -n flag"
git commit -m 'skip --no-verify text'
git commit -m "feat: x" && git log -n 3
git add a.ts; git commit -m "fix: y"
git commit --amend --no-edit
git commit -F msg.txt
git config core.hooksPath .githooks
gh api -X GET user && gh api repos/o/r
gh api repos/o/r/contents/README.md --jq .sha
ALLOW
while IFS= read -r c; do [ -n "$c" ] && t "$c" deny; done <<'DENY'
git -C . push
git --git-dir=.git push
git --work-tree . push origin
git "push"
git 'push' origin
git -c x=y push
git commit --no-verify -m "x"
git commit -n -m "x"
git commit -anm "x"
git commit -m "x" -n
git -C /r commit --no-verify
git add . && git commit -n -m "x"
git commit "--no-verify" -m test
git commit '-n' -m test
git -c core.hooksPath=/dev/null commit -m test
git -C /r worktree remove ../x
bash -c "git push"
zsh -lc "rm -rf build"
/bin/rm -rf x
rm -fr x
rm -r -f x
gh api -X POST repos/x
gh api repos/o/r/issues -f title=test
gh api repos/o/r/issues/1/comments -F body=@note.md
gh api repos/o/r/dispatches --input payload.json
gh api graphql -f query="mutation { addStar(input:{starrableId:\"x\"}) { clientMutationId } }"
gh api --method=DELETE repos/o/r/git/refs/heads/x
gh api repos/o/r/issues -ftitle=test
gh api graphql --input payload.json
gh api repos/o/r/issues -f title=test && gh api -X GET user
DENY
echo "pass=$pass fail=$fail"
[ "$fail" -eq 0 ]
