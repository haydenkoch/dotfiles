# 0002: OrbStack is the only Docker

Status: accepted, 2026-10-08

## Context

The Brewfile still listed Docker Desktop while OrbStack ran the engine, and
the two keep separate images and volumes. Twelve stopped stacks were retired on 2026-10-08, with their
volumes exported to `/Volumes/Storage/Archive/docker-volumes` first.

## Decision

OrbStack provides the engine and the compose and buildx plugins
(`~/.docker/cli-plugins` links into OrbStack.app). Docker Desktop is not
installed.

## Consequences

Disk space comes back by removing containers and volumes inside Docker, never
by touching OrbStack's `data.img.raw` or using its Reset. Broad prunes
(`docker system prune -a`, `--volumes`) are banned in `AGENTS.md` because the
kept stacks hold live data.
