# Domain model

Persisted semantic records include Project, Task, Agent (parent or subagent), Pi session correlation, Worktree, Process/TmuxTarget, Event, Message, ToolCall, CommandExecution, FileChange, TestRun, Approval, UsageRecord, ModelProfile, PermissionProfile, and OpenTab.

Task/agent states are `draft`, `queued`, `starting`, `running`, `waiting`, `approval_required`, `review_required`, `completed`, `failed`, `cancelled`, `archived`, and `stale`. `packages/core` rejects illegal transitions. Writable completion becomes `review_required`; read-only completion becomes `completed`.

Relations retain project/task/parent task/agent/parent agent/Pi session/branch/base/worktree/model/permission/event sequence/result/validation fields. Subagents are independent Agent rows with `kind=subagent`, parent IDs, event streams, completion data, and TUI rows/tabs. Pi subagent tools expose lifecycle and retained payloads; process references are present when the provider supplies them.

Startup compares process pane IDs with live `%pane_id` values and checks stored worktree paths. Missing resources become stale; nothing is deleted.
