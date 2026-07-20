set shell := ["bash", "-euo", "pipefail", "-c"]

default:
    @just --list

audit:
    ./scripts/audit

doctor:
    ./scripts/doctor

storage:
    ./scripts/scan-storage

stale-apps:
    ./scripts/scan-apps

dev-cleanup:
    ./scripts/scan-development

cleanup-plan:
    ./scripts/cleanup-plan

check:
    ./tests/smoke-test

apply-plan:
    ./scripts/apply

apply:
    ./scripts/apply --apply

dotfiles-diff:
    chezmoi --source "${HOME}/dev/mac-ops/dotfiles" --working-tree "${HOME}/dev/mac-ops" diff

brew-check:
    brew bundle check --file packages/Brewfile
