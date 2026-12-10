#!/usr/bin/env bash

MACOPS_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
CHEZMOI_SOURCE="${MACOPS_ROOT}/dotfiles"
BREWFILE="${MACOPS_ROOT}/packages/Brewfile"
POLICY_FILE="${MACOPS_ROOT}/config/cleanup-policy.yaml"
PROTECTED_PATHS_FILE="${MACOPS_ROOT}/config/protected-paths.txt"

yaml_value() {
  local file="$1"
  local key="$2"
  awk -v key="$key" '
    $1 == key ":" {
      sub(/^[^:]+:[[:space:]]*/, "")
      gsub(/^['"'"']|['"'"']$/, "")
      print
      exit
    }
  ' "$file"
}

policy_value() {
  local key="$1"
  local fallback="$2"
  local value
  value=$(yaml_value "${POLICY_FILE}" "$key")
  printf '%s\n' "${value:-$fallback}"
}

machine_file() {
  local host candidate
  host=$(scutil --get LocalHostName 2>/dev/null || hostname -s)
  candidate="${MACOPS_ROOT}/machines/${host}.yaml"

  if [[ -n "${MACOPS_MACHINE_FILE:-}" ]]; then
    printf '%s\n' "${MACOPS_MACHINE_FILE}"
  elif [[ -f "$candidate" ]]; then
    printf '%s\n' "$candidate"
  else
    find "${MACOPS_ROOT}/machines" -maxdepth 1 -type f -name '*.yaml' -print | head -1
  fi
}

OLD_DOWNLOAD_DAYS=$(policy_value old_download_days 60)
LARGE_FILE_MEGABYTES=$(policy_value large_file_megabytes 1024)
STALE_APPLICATION_DAYS=$(policy_value stale_application_days 180)
DEVELOPMENT_CACHE_MEGABYTES=$(policy_value development_cache_megabytes 500)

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
