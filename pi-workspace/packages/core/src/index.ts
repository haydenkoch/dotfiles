import { randomUUID } from "node:crypto";
import { z } from "zod";

export const statuses = [
	"draft",
	"queued",
	"starting",
	"running",
	"waiting",
	"approval_required",
	"review_required",
	"completed",
	"failed",
	"cancelled",
	"archived",
	"stale",
] as const;
export const StatusSchema = z.enum(statuses);
export type Status = z.infer<typeof StatusSchema>;

const transitions: Record<Status, readonly Status[]> = {
	draft: ["queued", "archived"],
	queued: ["starting", "cancelled", "failed"],
	starting: ["running", "approval_required", "failed", "cancelled", "stale"],
	running: [
		"waiting",
		"approval_required",
		"review_required",
		"completed",
		"failed",
		"cancelled",
		"stale",
	],
	waiting: ["running", "cancelled", "failed", "stale"],
	approval_required: ["running", "cancelled", "failed", "stale"],
	review_required: ["running", "completed", "archived", "failed", "stale"],
	completed: ["running", "review_required", "archived", "stale"],
	failed: ["queued", "starting", "running", "archived", "stale"],
	cancelled: ["queued", "running", "archived", "stale"],
	archived: [],
	stale: ["queued", "starting", "running", "failed", "cancelled", "archived"],
};

export class DomainError extends Error {
	public readonly code: string;
	public readonly details: unknown;
	constructor(options: {
		code: string;
		description: string;
		details?: unknown;
	}) {
		super(options.description);
		this.name = "DomainError";
		this.code = options.code;
		this.details = options.details;
	}
}
export function assertTransition(change: {
	current: Status;
	next: Status;
}): void {
	if (
		change.current !== change.next &&
		!transitions[change.current].includes(change.next)
	) {
		throw new DomainError({
			code: "INVALID_TRANSITION",
			description: `Cannot transition from ${change.current} to ${change.next}`,
			details: change,
		});
	}
}

export const permissionScopes = [
	"file_read",
	"file_write",
	"file_delete",
	"command_execute",
	"network_access",
	"git_commit",
	"git_push",
	"pull_request_create",
	"database_change",
	"secret_access",
	"destructive_operation",
] as const;
export const PermissionDecisionSchema = z.enum(["allow", "ask", "deny"]);
export type PermissionDecision = z.infer<typeof PermissionDecisionSchema>;
export type PermissionScope = (typeof permissionScopes)[number];

export const eventTypes = [
	"agent.created",
	"agent.started",
	"agent.status_changed",
	"agent.completed",
	"agent.failed",
	"agent.cancelled",
	"message.user",
	"message.assistant",
	"message.reasoning_summary",
	"tool.started",
	"tool.output",
	"tool.completed",
	"tool.failed",
	"command.started",
	"command.output",
	"command.completed",
	"command.failed",
	"file.read",
	"file.created",
	"file.modified",
	"file.deleted",
	"test.started",
	"test.completed",
	"test.failed",
	"approval.requested",
	"approval.resolved",
	"subagent.created",
	"subagent.started",
	"subagent.status_changed",
	"subagent.completed",
	"subagent.failed",
	"usage.updated",
	"context.updated",
	"process.started",
	"process.output",
	"process.exited",
	"process.restarted",
	"task.review_required",
	"task.archived",
] as const;
export const EventTypeSchema = z.enum(eventTypes);
export type EventType = z.infer<typeof EventTypeSchema>;

export const DomainEventSchema = z.object({
	id: z.string(),
	sequence: z.number().int().nonnegative(),
	type: EventTypeSchema,
	timestamp: z.string().datetime(),
	projectId: z.string(),
	taskId: z.string().nullable().default(null),
	agentId: z.string().nullable().default(null),
	subagentId: z.string().nullable().default(null),
	summary: z.string(),
	details: z.record(z.string(), z.unknown()).default({}),
	raw: z.unknown().optional(),
});
export type DomainEvent = z.infer<typeof DomainEventSchema>;

export interface Project {
	id: string;
	name: string;
	path: string;
	createdAt: string;
	updatedAt: string;
}
export interface Task {
	id: string;
	projectId: string;
	parentTaskId: string | null;
	title: string;
	prompt: string;
	status: Status;
	mode: string;
	writable: boolean;
	baseBranch: string;
	branch: string | null;
	worktreePath: string | null;
	modelProfileId: string | null;
	permissionProfileId: string | null;
	completionResult: string | null;
	validationResult: string | null;
	createdAt: string;
	updatedAt: string;
}
export interface Agent {
	id: string;
	taskId: string;
	parentAgentId: string | null;
	kind: "agent" | "subagent";
	name: string;
	status: Status;
	provider: string | null;
	model: string | null;
	reasoningLevel: string | null;
	piSessionId: string | null;
	piSessionFile: string | null;
	completionResult: string | null;
	createdAt: string;
	updatedAt: string;
}
export interface ManagedProcess {
	id: string;
	projectId: string;
	taskId: string | null;
	name: string;
	type: string;
	command: string;
	cwd: string;
	status: "starting" | "running" | "stopped" | "failed" | "stale";
	tmuxSession: string;
	paneId: string | null;
	restartPolicy: "never" | "on-failure" | "always";
	createdAt: string;
	updatedAt: string;
}
export interface Approval {
	id: string;
	projectId: string;
	taskId: string;
	agentId: string;
	scope: PermissionScope;
	resource: string;
	cwd: string;
	risk: string;
	status: "pending" | "approved_once" | "approved_task" | "rejected";
	createdAt: string;
	resolvedAt: string | null;
}
export interface UsageRecord {
	id: string;
	taskId: string;
	agentId: string;
	inputTokens: number;
	outputTokens: number;
	cacheReadTokens: number;
	cacheWriteTokens: number;
	cost: number | null;
	contextTokens: number | null;
	createdAt: string;
}
export interface TmuxTarget {
	session: string;
	window?: string;
	paneId?: string;
}
export interface Worktree {
	id: string;
	taskId: string;
	path: string;
	branch: string;
	baseBranch: string;
	head: string;
	status: "active" | "review" | "stale" | "cleaned";
	createdAt: string;
}
export interface OpenTab {
	id: string;
	kind: "overview" | "agent" | "subagent" | "diff" | "events";
	entityId: string;
	position: number;
	unread: boolean;
}

export function id(prefix: string): string {
	return `${prefix}_${randomUUID()}`;
}
export function now(): string {
	return new Date().toISOString();
}
export function safeSlug(value: string): string {
	const slug = value
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 48);
	return slug || "task";
}
export function branchName(input: { title: string; taskId: string }): string {
	const suffix = input.taskId
		.replace(/[^a-z0-9]/gi, "")
		.slice(0, 8)
		.toLowerCase();
	return `agent/${safeSlug(input.title)}-${suffix}`;
}
