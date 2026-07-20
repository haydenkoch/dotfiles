#!/usr/bin/env bash

MACOPS_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CHEZMOI_SOURCE="${MACOPS_ROOT}/dotfiles"
BREWFILE="${MACOPS_ROOT}/packages/Brewfile"

section() {
  printf '\n## %s\n' "$1"
}

run() {
  local label="$1"
  shift
  printf '\n[%s]\n' "$label"
  if "$@" 2>&1; then
    return 0
  else
    local status=$?
    printf '[check unavailable or exited non-zero: %s]\n' "$status"
  fi
}

has() {
  command -v "$1" >/dev/null 2>&1
}
