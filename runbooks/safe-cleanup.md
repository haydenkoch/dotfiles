# Safe cleanup

1. Run `just cleanup-plan`.
2. Review every candidate's absolute path, size, age, and reason.
3. Remove protected paths and anything whose ownership is unclear.
4. Ask for explicit approval for the remaining exact targets.
5. Prefer Trash, then verify the application or workflow still works.

Never combine discovery and deletion in the same command.
