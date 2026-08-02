# Permissions and approvals

Profiles assign `allow`, `ask`, or `deny` to file read/write/delete, commands, network, commit, push, PR creation, database changes, secret access, and destructive operations.

`ask` creates a persisted approval with task, agent, scope, exact resource/command, cwd, risk, and history. Decisions are Approve once, Approve for task, or Reject. Commit/PR remain additionally confirmation-gated at the client command boundary.

These controls are application policy. They do not provide OS-level sandboxing or process isolation. Use macOS permissions, a dedicated account, or a real sandbox when adversarial isolation is required.
