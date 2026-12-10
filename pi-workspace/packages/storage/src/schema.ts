import {
	integer,
	real,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

const timestamps = {
	createdAt: text("created_at").notNull(),
	updatedAt: text("updated_at").notNull(),
};
export const projects = sqliteTable("projects", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	path: text("path").notNull().unique(),
	...timestamps,
});
export const tasks = sqliteTable("tasks", {
	id: text("id").primaryKey(),
	projectId: text("project_id")
		.notNull()
		.references(() => projects.id),
	parentTaskId: text("parent_task_id"),
	title: text("title").notNull(),
	prompt: text("prompt").notNull(),
	status: text("status").notNull(),
	mode: text("mode").notNull(),
	writable: integer("writable", { mode: "boolean" }).notNull(),
	baseBranch: text("base_branch").notNull(),
	branch: text("branch"),
	worktreePath: text("worktree_path"),
	modelProfileId: text("model_profile_id"),
	permissionProfileId: text("permission_profile_id"),
	completionResult: text("completion_result"),
	validationResult: text("validation_result"),
	...timestamps,
});
export const agents = sqliteTable("agents", {
	id: text("id").primaryKey(),
	taskId: text("task_id")
		.notNull()
		.references(() => tasks.id),
	parentAgentId: text("parent_agent_id"),
	kind: text("kind").notNull(),
	name: text("name").notNull(),
	status: text("status").notNull(),
	provider: text("provider"),
	model: text("model"),
	reasoningLevel: text("reasoning_level"),
	piSessionId: text("pi_session_id"),
	piSessionFile: text("pi_session_file"),
	completionResult: text("completion_result"),
	...timestamps,
});
export const worktrees = sqliteTable("worktrees", {
	id: text("id").primaryKey(),
	taskId: text("task_id")
		.notNull()
		.references(() => tasks.id),
	path: text("path").notNull().unique(),
	branch: text("branch").notNull(),
	baseBranch: text("base_branch").notNull(),
	head: text("head").notNull(),
	status: text("status").notNull(),
	createdAt: text("created_at").notNull(),
});
export const processes = sqliteTable("processes", {
	id: text("id").primaryKey(),
	projectId: text("project_id")
		.notNull()
		.references(() => projects.id),
	taskId: text("task_id"),
	name: text("name").notNull(),
	type: text("type").notNull(),
	command: text("command").notNull(),
	cwd: text("cwd").notNull(),
	envJson: text("env_json").notNull().default("{}"),
	status: text("status").notNull(),
	tmuxSession: text("tmux_session").notNull(),
	paneId: text("pane_id"),
	restartPolicy: text("restart_policy").notNull(),
	...timestamps,
});
export const events = sqliteTable(
	"events",
	{
		sequence: integer("sequence").primaryKey({ autoIncrement: true }),
		id: text("id").notNull().unique(),
		type: text("type").notNull(),
		timestamp: text("timestamp").notNull(),
		projectId: text("project_id").notNull(),
		taskId: text("task_id"),
		agentId: text("agent_id"),
		subagentId: text("subagent_id"),
		summary: text("summary").notNull(),
		detailsJson: text("details_json").notNull(),
		rawJson: text("raw_json"),
	},
	(table) => [
		uniqueIndex("events_project_sequence").on(table.projectId, table.sequence),
	],
);
export const messages = sqliteTable("messages", {
	id: text("id").primaryKey(),
	taskId: text("task_id").notNull(),
	agentId: text("agent_id"),
	role: text("role").notNull(),
	content: text("content").notNull(),
	eventSequence: integer("event_sequence"),
	createdAt: text("created_at").notNull(),
});
export const approvals = sqliteTable("approvals", {
	id: text("id").primaryKey(),
	projectId: text("project_id").notNull(),
	taskId: text("task_id").notNull(),
	agentId: text("agent_id").notNull(),
	scope: text("scope").notNull(),
	resource: text("resource").notNull(),
	cwd: text("cwd").notNull(),
	risk: text("risk").notNull(),
	status: text("status").notNull(),
	createdAt: text("created_at").notNull(),
	resolvedAt: text("resolved_at"),
});
export const usageRecords = sqliteTable("usage_records", {
	id: text("id").primaryKey(),
	taskId: text("task_id").notNull(),
	agentId: text("agent_id").notNull(),
	inputTokens: integer("input_tokens").notNull(),
	outputTokens: integer("output_tokens").notNull(),
	cacheReadTokens: integer("cache_read_tokens").notNull(),
	cacheWriteTokens: integer("cache_write_tokens").notNull(),
	cost: real("cost"),
	contextTokens: integer("context_tokens"),
	createdAt: text("created_at").notNull(),
});
export const toolCalls = sqliteTable("tool_calls", {
	id: text("id").primaryKey(),
	taskId: text("task_id").notNull(),
	agentId: text("agent_id"),
	name: text("name").notNull(),
	status: text("status").notNull(),
	argumentsJson: text("arguments_json").notNull(),
	output: text("output"),
	error: text("error"),
	startedAt: text("started_at").notNull(),
	completedAt: text("completed_at"),
});
export const commandExecutions = sqliteTable("command_executions", {
	id: text("id").primaryKey(),
	taskId: text("task_id").notNull(),
	command: text("command").notNull(),
	cwd: text("cwd").notNull(),
	status: text("status").notNull(),
	stdout: text("stdout"),
	stderr: text("stderr"),
	exitCode: integer("exit_code"),
	startedAt: text("started_at").notNull(),
	completedAt: text("completed_at"),
});
export const fileChanges = sqliteTable("file_changes", {
	id: text("id").primaryKey(),
	taskId: text("task_id").notNull(),
	path: text("path").notNull(),
	kind: text("kind").notNull(),
	additions: integer("additions"),
	deletions: integer("deletions"),
	eventSequence: integer("event_sequence"),
	createdAt: text("created_at").notNull(),
});
export const testRuns = sqliteTable("test_runs", {
	id: text("id").primaryKey(),
	taskId: text("task_id").notNull(),
	name: text("name").notNull(),
	status: text("status").notNull(),
	passed: integer("passed"),
	failed: integer("failed"),
	skipped: integer("skipped"),
	output: text("output"),
	startedAt: text("started_at").notNull(),
	completedAt: text("completed_at"),
});
export const modelProfiles = sqliteTable("model_profiles", {
	id: text("id").primaryKey(),
	name: text("name").notNull().unique(),
	provider: text("provider").notNull(),
	model: text("model").notNull(),
	reasoningLevel: text("reasoning_level").notNull(),
	permissionProfileId: text("permission_profile_id"),
	taskMode: text("task_mode").notNull(),
	writableDefault: integer("writable_default", { mode: "boolean" }).notNull(),
	toolPolicyJson: text("tool_policy_json").notNull(),
});
export const permissionProfiles = sqliteTable("permission_profiles", {
	id: text("id").primaryKey(),
	name: text("name").notNull().unique(),
	rulesJson: text("rules_json").notNull(),
});
export const openTabs = sqliteTable("open_tabs", {
	id: text("id").primaryKey(),
	clientId: text("client_id").notNull(),
	kind: text("kind").notNull(),
	entityId: text("entity_id").notNull(),
	position: integer("position").notNull(),
	unread: integer("unread", { mode: "boolean" }).notNull(),
});
