# 0004: Removals go to the Trash, and the Trash is archived before emptying

Status: accepted, 2026-10-08

## Context

Cleanup removes a lot of files, and some of them later turn out to be needed.
There is no backup system yet.

## Decision

Agents and scripts move files to the Trash (`/usr/bin/trash`) rather than
deleting them, and log each path. Before the Trash is emptied, it is copied to
`/Volumes/Storage/Archive/trash-<date>`, each item is verified with
`diff -rq --no-dereference`, and the original locations are recorded in a
manifest. Data that leaves a removed app (rules, logbooks, Docker volumes) is
archived to Storage before removal.

## Consequences

Space on the internal disk returns only when the Trash is emptied. The Storage
archive grows; prune it deliberately, not by age.
