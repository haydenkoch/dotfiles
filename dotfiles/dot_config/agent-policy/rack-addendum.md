
## Rack workspaces

Appended to the shared policy on Coder workspaces only.

- Run Claude through T3's Claude provider. Do not start standalone Claude
  sessions with the Max login or route its credentials through a proxy.
- Previews: Portless stays on loopback. Remote previews use the authenticated
  Coder app link. Report local and remote URLs separately.
- T3, Coder agent, Executor and code-server are template-managed and stay
  running. Project services are controlled with `rack <project> start|stop|status`.
- Hindsight: enrolled projects (/home/hayden/project, /home/hayden/timesheets)
  get a bounded recall snapshot on each prompt. Treat it as evidence that the
  repository's decisions override. Unknown roots get no memory and no fallback
  key. Retain only verified decisions and findings, never credentials, personal
  data, payroll, raw prompts or transcripts.
- Use the project-local Executor catalog for tools registered there. Never
  import the shared Executor administrator token into a project.
- Never sync live databases or browser profiles between machines. Stopping a
  workspace keeps its disk. Never delete volumes or unpushed work to free space.
