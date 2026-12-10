# Protocol v1

Transport is LF-delimited JSON on a user-only Unix socket. Every message has `version: 1`; requests add `id`, `method`, and `params`; responses echo `id` and contain either `result` or structured `{code,message,details?,retryable}`. Events use `{version,kind:"event",event}` and a monotonic SQLite sequence.

Implemented methods: `system.health/info/shutdown`, all required `project.*`, `task.*`, `agent.*`, `subagent.*`, `process.*`, `approval.*`, `event.subscribe/history`, and `config.get/validate`. See `packages/protocol/src/index.ts` for authoritative Zod schemas.

Clients reconnect, then call:

```json
{"version":1,"id":"r1","method":"event.subscribe","params":{"after":120,"limit":2000}}
```

Frames over 4 MiB are rejected. Raw Pi payload retention is separately bounded to 256 KB per event. Malformed records return `MALFORMED_JSON` or `INVALID_REQUEST` and do not terminate other clients.
