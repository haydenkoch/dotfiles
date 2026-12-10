# Agent setup decisions

Global decisions for Claude Code and Codex on the Mac and the rack. Each record
says what was chosen, why, and what was rejected. A reversal adds a new record
and marks the old one superseded. Agreed by Claude Opus 5.5 and GPT-6.1-Sol on
2026-10-08 over three review rounds; sources are in each record.

History: rounds 1 and 2 made Codex the default owner. Before anything was
applied, the user set Opus 5.5 as the owner and Sol as the reviewer, so D-001
to D-004 were revised in place and D-011 onward were added.

## D-001 Claude Opus 5.5 owns threads

- Status: accepted, 2026-10-08 (revised). Supersedes ~/.claude/rules/delegation.md
  and the "Model and domain routing" section of ~/.codex/AGENTS.md.
- Decision: Opus 5.5 owns every new thread on the Mac and the rack, frontend or
  backend, and drives it to done. Codex owns a thread only when the user starts
  it in Codex, or when a repository assigns ownership (web-gis keeps its
  dual-lead rules).
- Why: the user chose Opus as the main model. One owner avoids a context
  transfer at every frontend/backend boundary.
- Rejected: Codex Sol as default owner (rounds 1 and 2); fixed frontend/backend
  ownership by vendor.

## D-002 Sol reviews consequential changes, one level deep

- Status: accepted, 2026-10-08 (revised). Supersedes "Never launch Codex from Claude".
- Decision: before handoff, consequential changes get a read-only GPT-6.1-Sol
  review: security, auth, data, migrations, concurrency, infrastructure, public
  interfaces, or diffs over about 400 lines. Plans for those changes can be
  reviewed before implementation. The mechanism is D-012. Children never
  delegate, launch agents or publish. Small edits get no second review. When
  Codex owns a thread in T3, it asks Opus 5.5 at high effort through
  `delegate_task` (role review, the Claude provider listed by
  `orchestrator_capabilities`) with a brief of the diff, requirements and check
  results that forbids edits, publishing and delegation. Outside T3 there is no supported Codex to
  Claude route yet, so Codex reports the review as still owed.
- Why: the writer should not be the final reviewer, and a different vendor's
  model fails in different ways. The depth limit prevents agent loops.
- Rejected: self-review only; review of every edit; a Stop hook that runs a
  review after every turn (the OpenAI plugin's optional gate, which also runs on
  non-edit turns); unlimited cross-delegation.

## D-003 Models and effort by role

- Status: accepted, 2026-10-08 (revised).
- Decision:

  | Role | Model, effort | Bound by |
  | --- | --- | --- |
  | Owner: plan, implement, integrate, write | Opus 5.5, medium | `model` and `modelSettings` in settings.json; T3 default |
  | Hard reasoning | Opus 5.5, high | T3 effort picker per thread (or `--effort high` at launch); core.md names the cases |
  | Search across many files | Haiku 5.5, medium | `explorer` agent frontmatter |
  | Well-specified mechanical edits, test scaffolds | Sonnet 5.5, medium | `implementer` agent frontmatter |
  | Cross-vendor review | GPT-6.1-Sol, medium; high for security, data, migrations | `sol-review` script flags |
  | Codex-side search and triage | GPT-6-Luna, low | Codex `[agents]` default and `fast` profile |
  | Hardest architecture question, by hand | GPT-6-Astra, low | Codex `architecture` profile |

  xhigh only on a task the user names. Max, Codex ultra and fast mode only on
  request. Fable 5.1 has no standing role; pick it by hand with `/model fable`.
  Use aliases (`opus`, `sonnet`, `haiku`) so new releases arrive without edits.
  A top-level `autoCompactWindow` keeps the context budget when an alias moves
  to a new model; per-model effort entries are keyed to 5.5, so check them and
  run `/doctor prompt-audit` after each model release.
- Why: Anthropic documents medium as the default for the 5.5 models and says to
  reserve xhigh and max for measured gains. Sonnet 5.5 is cheaper, is not
  counted against the Opus-specific limit, and fits bounded edits, but at medium it may
  stop to check in and adds unrequested tests, so its agent prompt carries both
  fixes. Haiku 5.5 at low stops early in long prompts and costs more per token
  past 100K, so it searches at medium. Built-in Explore runs on the main model
  and ignores `CLAUDE_CODE_SUBAGENT_MODEL`, hence a custom explorer. Fable 5.1
  costs about 2.5 times Opus per token and draws heavily on the weekly limit.
  Luna is about 20 times cheaper than Sol per token and is suited to narrow
  read work, not final review. Codex keeps at most two sub-agents at once. (code.claude.com/docs/en/model-config,
  code.claude.com/docs/en/sub-agents, platform.claude.com prompting guides for
  Sonnet 5.5 and Haiku 5.5, learn.chatgpt.com/docs/models)
- Rejected: Sonnet at low with Haiku for every subagent (the old Claude
  default); xhigh for everything (the old Codex default); `opusplan`, which
  hands execution to Sonnet; pinning dated model IDs (Sol preferred pinning;
  the fallback window covers its main concern); a Haiku skill for commit
  messages (switching models mid-thread drops the prompt cache, and Opus
  already has the diff in context); a Claude-on-Claude reviewer agent.

## D-004 Workflows and ultracode are opt-in

- Status: accepted, 2026-10-08.
- Decision: workflows stay enabled with `workflowSizeGuideline` small.
  Ultracode is turned on per session for audits and research. It is
  session-scoped, so no settings key is needed.
- Why: ultracode turns every substantive task into a multi-agent workflow and
  multiplies token use. Disabling workflows would also remove ultracode.
- Rejected: workflows disabled; ultracode always on.

## D-005 No automatic memory between threads, except rack Hindsight

- Status: accepted, 2026-10-08.
- Decision: Claude auto memory and Codex memories are off on the Mac and the rack.
  Existing stores are harvested once into decisions or this policy, then
  archived. The rack's Hindsight prompt hook stays as it is for enrolled projects
  and is the only automatic recall. T3 thread history is a searchable archive,
  not memory.
- Why: Claude auto memory is Mac-local and Claude-only, and T3 scratch threads
  each get a new memory directory that never loads again (38 directories, 11
  of them empty). Codex memory had grown to 852 KB plus 1.2 MB of raw notes that
  cannot be edited by hand. Both vendors say required rules belong in
  AGENTS.md or CLAUDE.md, not memory. Hindsight is shared by both agents, scoped
  per project, read-only and capped at 7,500 characters.
- Rejected: memory everywhere; Hindsight on the Mac for now; syncing agent home
  directories between machines.

## D-006 Record decisions, not narratives

- Status: accepted, 2026-10-08.
- Decision: each repository keeps docs/decisions/NNNN-slug.md plus an index
  (docs/decisions/README.md). Fields: Status and date, Context, Decision, Why,
  Rejected, Consequences, Evidence. The repository's AGENTS.md lists the
  decisions agents keep re-proposing as one-line constraints. No session reports
  or status documents. Keep setup, API, recovery and operations references.
- Why: rationale and rejected options cannot be rediscovered from code, while
  descriptive docs go stale. Agents treat stale docs as authoritative.
  (tianpan.co/blog/2026/07/02/the-adr-your-agent-never-read, arXiv 2602.11988)
- Rejected: documenting every change; deleting reference material.

## D-007 Enforce boundaries with settings, not capital letters

- Status: accepted, 2026-10-08.
- Decision: keep full-access autonomy for local work. Gate publication,
  destructive commands, worktree removal and external writes with Claude
  `permissions.ask`, block secret reads with `permissions.deny`, and add a
  PreToolUse hook that rejects disguised forms of those commands (git global
  options, quoted subcommands, shell wrappers), `git commit --no-verify` in any
  quoting, `core.hooksPath` overrides, and `gh api` writes, including the
  implicit POST that `-f` or `--input` causes. Codex gets `prompt` rules for the
  same commands and `forbidden` for `--no-verify`. A test file runs 56 sample
  commands through the hook. Instruction files keep short prose saying why.
- Why: Claude enforces deny and ask rules in every permission mode, including
  bypass. Bash rules match command text, so `git -C . push` slips past
  `Bash(git push *)`; the hook closes the forms that were tested. Codex rules
  match the leading words of a command, so in Codex `git -C dir push` rests on
  the written policy alone. Codex's docs indicate that under
  `approval_policy = "never"` a `prompt` rule is rejected rather than asked;
  that still needs one live test in a T3 thread. Read deny rules cover the
  named dotenv and key files, not every way a subprocess could read them.
  Instruction text is advisory. (code.claude.com/docs/en/permission-modes)
- Rejected: sandboxing everything with network off (breaks installs and slows
  daily work); prose-only bans.

## D-008 One policy source

- Status: accepted, 2026-10-08.
- Decision: ~/.config/agent-policy/core.md in the chezmoi source is the single
  authored policy. Codex AGENTS.md is rendered from it, Claude CLAUDE.md imports
  it, and the Coder profile packages the same file plus a short rack addendum.
  Shared skills live once in the chezmoi source and are installed for both
  clients. An installer merges only the settings keys this policy owns into
  app-written config files.
- Why: there were three drifted rule sets (Mac Claude, Mac Codex, rack), and the
  live Mac files were ahead of the chezmoi source.
- Rejected: a separately written rack core-rules.md; copying whole home
  directories.

## D-009 The rack is the cloud

- Status: accepted, 2026-10-08.
- Decision: long or unattended agent work runs in T3 on the rack, each run in its
  own worktree. The Mac is the client and does quick local work. Claude Code on
  the web and Codex cloud are not used for now.
- Why: hosted agents ignore personal config, not every repository is on GitHub,
  and the rack checkout has a publication guard.
- Rejected: hosted cloud agents as a third environment.

## D-010 Zed is the editor

- Status: accepted, 2026-10-08.
- Decision: editor launchers and workspace buttons open Zed, using
  `zed://ssh/...` for remote workspaces.
- Why: the user asked for Zed instead of VS Code on 2026-10-08.

## D-011 Model choice lives in config, not in anyone's memory

- Status: accepted, 2026-10-08.
- Decision: every role in D-003 is bound by a file: settings.json sets the main
  model and per-model effort, agent frontmatter sets the explorer and
  implementer, the sol-review script pins Sol and its effort, Codex config and
  profiles set Luna and Astra, and T3's new-thread default is Claude Opus 5.5 at
  medium on both hosts. The status line shows model, effort and context so
  drift is visible. The user picks a model by hand only for Fable or a one-off
  experiment.
- Why: T3's live catalog defaults Sol to low effort and offers Sonnet high, and
  the Mac settings had a top-level `effortLevel` that Opus 5.5 ignores. Per-model
  `modelSettings` is what Claude Code 2.1.293 reads. Model names in agent and
  skill frontmatter are documented; the per-call Agent `model` parameter is
  meant for explicit user requests.
- Rejected: `CLAUDE_CODE_SUBAGENT_MODEL` (does not reach built-in Explore or
  Plan, and the FORCE variant would also move review to Haiku); asking the
  model to choose a model each turn.

## D-012 Sol reviews through the Codex CLI

- Status: accepted, 2026-10-08.
- Decision: the `sol-review` skill captures the plan or diff (uncommitted,
  branch against a base, or one commit) into a prompt with one review contract,
  then runs `codex exec --ignore-user-config --ephemeral -s read-only` with
  gpt-6.1-sol, the chosen effort, `approval_policy = "never"`, web search off,
  sub-agents off, and connectors, plugins, hooks, goals, memories, browser,
  computer use and image generation disabled. The same command works on the
  Mac and the rack, inside and outside T3. The OpenAI `codex` plugin for Claude
  Code stays installed but disabled; its stop-review gate stays off. T3
  `delegate_task` to Sol is for when the user wants the review as a visible
  child thread.
- Why: live runs on 2026-10-08 with Codex 0.161.0. Ignoring the user config
  drops its MCP servers, plugins, hooks and project trust, but on its own it
  turned connectors (GitHub, Gmail, Linear, Slack), web search and sub-agents
  back on, hence the explicit switches. With all of them, Sol reported only
  shell, apply_patch, view_image and clock tools, and a write attempt was
  blocked. Diff, branch and commit reviews each found the bugs planted in a
  test repository. Reading Python TOML to switch servers off failed open on
  macOS's Python 3.9, so the script no longer depends on it. T3 has no
  read-only runtime mode. The plugin's review command sets
  `disable-model-invocation` and has no effort flag. Codex's MCP server mode is
  removed. Native `codex review` targets cannot take review instructions, so
  one contract means one `codex exec` path.
- Rejected: native `codex review` (separate contracts, loads user config);
  parsing config.toml to switch servers off; Codex MCP server; the plugin as
  the routing path; reviewing a checkout while the owner is still editing it.
- Consequences: reviews use Codex plan limits and took 16 to 20 seconds on a
  small diff at medium. The repository's AGENTS.md still loads, which is
  wanted. Untracked files are listed by name and read by Sol from disk. The
  capture step runs git outside the sandbox with external diff, textconv,
  fsmonitor and pager helpers switched off (tested against a repository that
  configures all three); clean and smudge filters still run, as they do for
  any git command the owner runs. The
  sandbox blocks writes but not reads, so secrets protection still depends on
  D-007 and file placement.

## D-013 Context budget: 200K, not 1M

- Status: accepted, 2026-10-08.
- Decision: a top-level `autoCompactWindow` of 200000 covers Opus and Sonnet
  and any model an alias moves to; `modelSettings` sets 100000 for Haiku 5.5.
  Codex sets
  `model_auto_compact_token_limit = 200000`. Habits: one task per thread,
  `/compact` with focus text at a milestone past about 120K, a subagent for any
  read expected to return more than about 10K tokens, excerpts instead of whole
  files and logs. The status line shows current tokens against the 200K budget.
- Why: Claude Code 2.1.293 reports "Auto-compact window for Opus 5.5: 1m tokens
  (default for this model)" (checked with `/autocompact`; with the staged
  settings it reports 200k for Opus and Sonnet and 100k for Haiku), so a session can grow
  to nearly 1M before anything happens. The same binary lists Opus 5.5 among
  models billed at a higher rate past 200K, and subscriptions can require usage
  credits for long-context requests. Haiku 5.5's price rises past 100K. Every
  turn resends the context, so a long thread spends usage on each step.
  Long-context recall degrades with length in published tests (Chroma "Context
  Rot" 2025, NoLiMa), though no Opus 5.5 or Sol figure exists, so 200K is a
  judgment, not a measured optimum.
- Rejected: the 1M default; Sol's 100K window with a 30K to 80K target (more
  compactions lose detail on long refactors, with no evidence it helps);
  `CLAUDE_CODE_AUTO_COMPACT_WINDOW` (overrides settings for every model,
  including Haiku);
  disabling 1M context (Claude Code does not enforce it for native 1M models).

## D-014 Cut the baseline before tuning the window

- Status: accepted, 2026-10-08.
- Decision: hide domain skill packs from the model with `skillOverrides`. The 23
  AWS skills become `user-invocable-only` (still available as `/name`), and the
  27 Firecrawl sub-skills become `name-only` so the umbrella `firecrawl` skill
  can still route to them. Disable the Firecrawl plugin, which duplicates the
  installed skills. In Codex, disable the AWS pack with `[[skills.config]]
  enabled = false` and move the duplicate Firecrawl copies out of
  ~/.codex/skills. The Codex electronics pack stays. Fix or remove the
  two MCP servers that fail to connect (aws-mcp, haydenos-builder). Global
  instructions stay under about 7 KB.
- Why: a trivial call from an empty directory cost about 38K prompt tokens. The
  skill listing is capped at 1% of the window (about 40K characters on a 1M
  model), and the deduplicated listing already exceeds it, so descriptions get
  truncated. `skillOverrides` is in the 2.1.293 settings schema.
- Rejected: raising the listing budget; deleting skill packs; one global
  disable of all skills.
- Amended 2026-12-09: AWS is no longer used, so the 23 AWS skills, their
  overrides, the Codex disable file and Gemini's `aws-mcp` are deleted
  (backup in ~/.claude/backups/aws-skills-2026-12-09).

## D-015 Worktrees for parallel writers only

- Status: accepted, 2026-10-08.
- Decision: use the repository's worktree script when it has one (web-gis:
  `pnpm worktree new`). In T3, launch the thread with a worktree workspace.
  Otherwise use the `worktree` skill: a sibling `<repo>-worktrees/<slug>`
  directory on branch `type/slug`, based on an explicit commit. Each worktree
  gets its own install from the lockfile (pnpm's store is shared), its own
  Portless URL and its own database name when migrations differ. Removal asks
  first, never uses `--force`, and names any ignored files that are not
  rebuildable output, because `git worktree remove` deletes them.
- Why: two agents in one checkout is the failure to avoid. The sibling layout
  is what web-gis and fieldatlas already use. `claude --worktree` always names
  the branch `worktree-<name>`. Symlinked node_modules (found in four Codex
  worktrees) break isolation.
- Rejected: a third-party worktree manager (worktrunk's shell install edits rc
  files and its merge bypasses PRs); worktrees under ~/.codex/worktrees for
  active repos; a worktree per read-only subagent.
- Consequences: nine existing Codex worktrees hold commits that are on no remote
  and three are dirty. They stay untouched until the user reviews them.

- Amended 2026-12-10: Hayden allowed `git worktree remove --force`; the guard no
  longer blocks it. Force-remove only after the changes are saved elsewhere.

## D-016 Conventional commits, squash merges, layered checks

- Status: accepted, 2026-10-08.
- Decision: agents write `type(scope): summary` commits. PRs squash-merge with a
  conventional title and delete the branch. Checks are layered: agent
  instructions; a dependency-free `commit-msg` hook in repos that already
  mostly conform (collab-gis, pi-subagents, web-gis) and in new repos; a
  PR-title check in CI for squash-merge repos; the PreToolUse hook denies
  `--no-verify`. Repos keep their existing hook runner (web-gis uses
  .githooks); a new hook joins the existing runner, and `core.hooksPath` changes
  only where no runner exists, since it turns off .git/hooks. No stacked PRs by
  default.
- Why: with squash merges the PR title becomes the commit on main, so that is
  the check that matters for releases. Repos at 0 to 10 of 50 conforming
  subjects would only fight the hook.
- Rejected: commitlint plus husky everywhere; GitFlow; enforcing every
  intermediate commit in squash-only repos; tests in commit hooks for new repos.

## D-017 Version what other people install

- Status: accepted, 2026-10-08.
- Decision:

  | Repository | Versioning |
  | --- | --- |
  | Deployed app or site | None. A deploy is identified by commit SHA and date |
  | Published library or CLI | SemVer through release-please, with `bump-minor-pre-major` before 1.0 |
  | pnpm monorepo that publishes | Changesets (web-gis keeps it, releases stay human-only) |
  | Infra, dotfiles, Coder templates | None; conventional commits and the SHA |

  A repository uses release-please or Changesets, never both, and keeps an
  existing working flow (pi-subagents' release.yml, timesheets'
  release-production.yml). Creating releases, tags and publishes is an external
  write that needs the user.
- Why: SemVer tells consumers what broke. Apps and dotfiles have no consumers
  who read version numbers. Release-please's default turns a breaking change on
  0.x into 1.0.0 unless `bump-minor-pre-major` is set.
- Rejected: semantic-release publishing on every push to main; SemVer for
  dotfiles; hand-edited versions next to a release bot.

## D-018 Toolchain: reuse what is installed

- Status: accepted, 2026-10-08.
- Decision: mise for runtimes and tasks (already installed); the lockfile and
  `packageManager` for JavaScript, with new repos on the current pnpm and old
  ones left on their pin; uv and ruff for Python. SvelteKit repos keep ESLint and
  Prettier from the `sv` defaults and TypeScript 6 for svelte-check; plain
  TypeScript packages may use Biome. gitleaks in CI and in the pre-commit hook
  where a hook exists. Dependabot with grouped weekly minor and patch updates
  and no automerge to start, since nine repos already use it. One CI job runs
  the repo's `check` script. Secrets stay in 1Password and are injected by a
  human-run task; agents see only .env.example names.
- Why: each of these is already present or is the stack's own default.
  Biome's Svelte support is partial, and svelte-check does not yet support
  TypeScript 7.
- Rejected: direnv, asdf, nvm, devbox and Nix next to mise; Renovate while
  Dependabot covers the need; a new secrets platform; mass migration of pnpm
  majors.

## D-019 New repositories start from one skill

- Status: accepted, 2026-10-08.
- Decision: the `repo-bootstrap` skill adds AGENTS.md, CLAUDE.md (`@AGENTS.md`),
  docs/decisions with an index and first record, a `commit-msg` hook in
  .githooks, mise.toml, .env.example, a CI workflow with the PR-title check, and
  Dependabot config. It writes files only; creating the GitHub repository stays
  with the user.
- Why: the inventory found AGENTS.md and CLAUDE.md drifting apart in two repos
  and hooks that never run because `core.hooksPath` was unset.
- Rejected: a GitHub template repo per stack (more to maintain for one person);
  automatic remote repo creation.

## D-020 Verify UI outside the in-app browser pane

- Status: accepted, 2026-10-08. Harvested from automatic memory before it was
  archived.
- Decision: UI checks run in a Playwright Chromium session (through npx when
  Chrome is absent). The in-app browser pane is for showing the user a page,
  not for evidence.
- Why: four separate memory notes (collab-gis, GIS-Weather-Hub, timesheets,
  web-gis) recorded the same failures: the pane never completes module-worker
  requests to localhost, so MapLibre maps hang; it reports `document.hidden`
  as true, which stops some layers drawing; and new preview tabs have no
  sign-in session.
- Rejected: per-repo workarounds such as overriding `document.hidden` in a
  local harness.

## D-021 Local browser tabs belong to the task that created them

- Status: accepted, 2026-10-09.
- Decision: local clients use the shared Playwright MCP launcher with Chrome's
  existing `Default` profile. Agents reuse task tabs, close the tabs they
  created before disconnecting, and preserve tabs supplied by the user. Keep
  the native attached-browser lifetime without an automatic idle detach. The
  launcher resolves the package with a transient npm process, then runs Node
  directly. UI evidence remains a Playwright Chromium run under D-020.
- Why: extension disconnect leaves tabs open, and a new connection no longer
  tracks them. An idle detach can therefore create abandoned tabs when work
  resumes. Closing owned tabs frees their resources without killing shared
  Chrome; replacing npm avoids an extra resident process per client.
- Scope: Mac only. Rack browser setup remains deferred; the Mac profile,
  cookies and vault access are not shared with the rack. Tab cleanup is an
  agent rule, not a guarantee of automatic cleanup after a crash.

## D-022 Code and research have separate durable workspaces

- Status: accepted, 2026-10-09; cloud and repository rules superseded by D-023
  on 2026-10-10.
- Decision: new code uses ~/dev/<category>/<kebab-case-name>, linked into
  /Volumes/Storage/Projects. Research and non-code outputs use
  ~/Documents/Research/<kebab-case-topic>, linked into
  /Volumes/Storage/Documents/Research. T3 projects receive an explicit
  workspaceRoot. Existing aliases, vaults and live agent state are preserved.
- Why: code and research accumulated in app scratch folders and Documents,
  making the canonical checkout and durable output hard to find.
- Cloud and repository rules: superseded by D-023. Workspace placement remains
  accepted. The earlier separate-backup repository and backup-name defaults no
  longer describe how the user wants to work on these projects.
- Limits: instructions guide placement; they don't override an app's folder
  picker or relocate existing threads. Git backups exclude ignored files,
  and LFS/submodules require separate verified coverage.

## D-023 Working code on private GitHub, non-code on personal Drive

- Status: accepted, 2026-10-10.
- Decision: code projects use normal private working repositories under
  haydenkoch. Reuse an owned private repository and add new work on a type/slug
  branch. A new project's main branch contains its current app and a normal
  project README. Keep public originals and third-party remotes unchanged.
  Preserve unmerged branches, worktrees, ignored assets and Git administrative
  state in verified recovery before any consolidation or removal.
- Non-code destination: personal Google Drive account, private
  folders under 30_Projects/Research, Books or Reports. Existing GitHub copies
  remain intact; new research, book and report deliverables use Drive by default.
  Local physical folders and compatibility aliases follow D-022.
- Publication gate: user authorization, exact snapshot/history secret scans,
  private ownership checks and deployment-trigger checks remain required. Disable
  Actions before a new private repository's first push. Verify remote bytes and
  preserve production refs. Plaintext readable packages exclude protected files;
  complete recovery packages use age and authenticated restore checks.
- Secrets: scoped 1Password references and the Mac Ops project-secrets runner
  implement D-018. Archive recovery keys remain separate in 1Password. SOPS is
  optional for versioned encrypted configuration, not a new required service.
- Why: backup-oriented repositories and branch names hid the current app. The
  user asked for usable private projects and explicitly chose personal Drive for
  non-code projects. This replaces only D-022's cloud and repository defaults;
  it does not authorize future uploads without the user's go-ahead.
