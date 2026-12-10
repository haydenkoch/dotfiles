# Pi integration

`PiAdapter` embeds `@earendil-works/pi-coding-agent` 0.83.0 and `AgentSession`. It creates persistent sessions in the task cwd, selects authenticated provider/model overrides through `ModelRuntime`, sets reasoning, sends prompts/follow-ups/steering, aborts, resumes session files, and disposes cleanly.

Read-only sessions expose read/grep/find/ls. Writable sessions run only in dedicated worktrees and expose Pi coding tools. AgentSession events are normalized into lifecycle, message, reasoning summary, tool, command, file, test, subagent, context, and completion events. Original payloads are retained with size limits.

Pi-specific types do not escape the adapter. On restart, stored session files remain correlated; explicit task resume reopens supported sessions. Unsupported or missing session resources result in failed/stale state without deleting worktrees.

Pi has no built-in universal subagent event contract. The adapter treats structured subagent tool calls as first-class child records and retains their full tool result. Extensions that emit richer child process/model/usage details can add those fields without protocol changes.
