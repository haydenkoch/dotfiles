import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import {
	drizzle,
	type BetterSQLite3Database,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import type {
	Agent,
	Approval,
	DomainEvent,
	ManagedProcess,
	Project,
	Status,
	Task,
} from "@pi-workspace/core";
import { DomainEventSchema, id, now } from "@pi-workspace/core";
import * as schema from "./schema.js";
export * from "./schema.js";

export class Store {
	readonly sqlite: Database.Database;
	readonly db: BetterSQLite3Database<typeof schema>;
	constructor(options: { databasePath: string; migrationsFolder: string }) {
		fs.mkdirSync(path.dirname(options.databasePath), { recursive: true });
		this.sqlite = new Database(options.databasePath);
		this.sqlite.pragma("journal_mode = WAL");
		this.sqlite.pragma("foreign_keys = ON");
		this.sqlite.pragma("busy_timeout = 5000");
		this.db = drizzle({ client: this.sqlite, schema });
		migrate(this.db, { migrationsFolder: options.migrationsFolder });
		this.seedDefaults();
	}
	close(): void {
		this.sqlite.close();
	}
	listProjects(): Project[] {
		return this.db
			.select()
			.from(schema.projects)
			.orderBy(asc(schema.projects.name))
			.all();
	}
	getProject(projectId: string): Project | undefined {
		return this.db
			.select()
			.from(schema.projects)
			.where(eq(schema.projects.id, projectId))
			.get();
	}
	getProjectByPath(projectPath: string): Project | undefined {
		return this.db
			.select()
			.from(schema.projects)
			.where(eq(schema.projects.path, projectPath))
			.get();
	}
	addProject(input: { name: string; path: string }): Project {
		const timestamp = now();
		const project: Project = {
			id: id("project"),
			name: input.name,
			path: input.path,
			createdAt: timestamp,
			updatedAt: timestamp,
		};
		this.db.insert(schema.projects).values(project).run();
		return project;
	}
	updateProject(input: {
		projectId: string;
		patch: { name?: string; path?: string };
	}): Project {
		this.db
			.update(schema.projects)
			.set({ ...input.patch, updatedAt: now() })
			.where(eq(schema.projects.id, input.projectId))
			.run();
		const project = this.getProject(input.projectId);
		if (!project) throw new Error(`Project not found: ${input.projectId}`);
		return project;
	}
	removeProject(projectId: string): void {
		this.db
			.delete(schema.projects)
			.where(eq(schema.projects.id, projectId))
			.run();
	}
	listTasks(projectId?: string): Task[] {
		const query = this.db.select().from(schema.tasks);
		return (
			projectId ? query.where(eq(schema.tasks.projectId, projectId)) : query
		)
			.orderBy(desc(schema.tasks.createdAt))
			.all() as Task[];
	}
	getTask(taskId: string): Task | undefined {
		return this.db
			.select()
			.from(schema.tasks)
			.where(eq(schema.tasks.id, taskId))
			.get() as Task | undefined;
	}
	createTask(task: Task): Task {
		this.db.insert(schema.tasks).values(task).run();
		return task;
	}
	updateTask(input: {
		taskId: string;
		patch: Partial<Omit<Task, "id" | "projectId" | "createdAt">>;
	}): Task {
		this.db
			.update(schema.tasks)
			.set({ ...input.patch, updatedAt: now() })
			.where(eq(schema.tasks.id, input.taskId))
			.run();
		const task = this.getTask(input.taskId);
		if (!task) throw new Error(`Task not found: ${input.taskId}`);
		return task;
	}
	listAgents(taskId?: string): Agent[] {
		const query = this.db.select().from(schema.agents);
		return (taskId ? query.where(eq(schema.agents.taskId, taskId)) : query)
			.orderBy(asc(schema.agents.createdAt))
			.all() as Agent[];
	}
	getAgent(agentId: string): Agent | undefined {
		return this.db
			.select()
			.from(schema.agents)
			.where(eq(schema.agents.id, agentId))
			.get() as Agent | undefined;
	}
	createAgent(agent: Agent): Agent {
		this.db.insert(schema.agents).values(agent).run();
		return agent;
	}
	updateAgent(input: {
		agentId: string;
		patch: Partial<Omit<Agent, "id" | "taskId" | "createdAt">>;
	}): Agent {
		this.db
			.update(schema.agents)
			.set({ ...input.patch, updatedAt: now() })
			.where(eq(schema.agents.id, input.agentId))
			.run();
		const agent = this.getAgent(input.agentId);
		if (!agent) throw new Error(`Agent not found: ${input.agentId}`);
		return agent;
	}
	appendEvent(
		input: Omit<DomainEvent, "id" | "sequence" | "timestamp"> & {
			raw?: unknown;
		},
	): DomainEvent {
		const eventId = id("event");
		const timestamp = now();
		const rawJson =
			input.raw === undefined
				? null
				: boundedJson({ value: input.raw, maxBytes: 256_000 });
		const inserted = this.db
			.insert(schema.events)
			.values({
				id: eventId,
				type: input.type,
				timestamp,
				projectId: input.projectId,
				taskId: input.taskId,
				agentId: input.agentId,
				subagentId: input.subagentId,
				summary: input.summary,
				detailsJson: boundedJson({ value: input.details, maxBytes: 256_000 }),
				rawJson,
			})
			.returning({ sequence: schema.events.sequence })
			.get();
		return DomainEventSchema.parse({
			...input,
			id: eventId,
			sequence: inserted.sequence,
			timestamp,
		});
	}
	eventHistory(input: {
		projectId?: string;
		taskId?: string;
		after?: number;
		limit?: number;
	}): DomainEvent[] {
		const predicates = [gt(schema.events.sequence, input.after ?? 0)];
		if (input.projectId)
			predicates.push(eq(schema.events.projectId, input.projectId));
		if (input.taskId) predicates.push(eq(schema.events.taskId, input.taskId));
		return this.db
			.select()
			.from(schema.events)
			.where(and(...predicates))
			.orderBy(asc(schema.events.sequence))
			.limit(input.limit ?? 500)
			.all()
			.map(rowToEvent);
	}
	listProcesses(projectId?: string): ManagedProcess[] {
		const query = this.db.select().from(schema.processes);
		return (
			projectId ? query.where(eq(schema.processes.projectId, projectId)) : query
		)
			.orderBy(asc(schema.processes.name))
			.all() as ManagedProcess[];
	}
	getProcess(processId: string): ManagedProcess | undefined {
		return this.db
			.select()
			.from(schema.processes)
			.where(eq(schema.processes.id, processId))
			.get() as ManagedProcess | undefined;
	}
	createProcess(process: ManagedProcess): ManagedProcess {
		this.db
			.insert(schema.processes)
			.values({ ...process, envJson: "{}" })
			.run();
		return process;
	}
	updateProcess(input: {
		processId: string;
		patch: Partial<ManagedProcess>;
	}): ManagedProcess {
		this.db
			.update(schema.processes)
			.set({ ...input.patch, updatedAt: now() })
			.where(eq(schema.processes.id, input.processId))
			.run();
		const process = this.getProcess(input.processId);
		if (!process) throw new Error(`Process not found: ${input.processId}`);
		return process;
	}
	listApprovals(taskId?: string): Approval[] {
		const query = this.db.select().from(schema.approvals);
		return (taskId ? query.where(eq(schema.approvals.taskId, taskId)) : query)
			.orderBy(desc(schema.approvals.createdAt))
			.all() as Approval[];
	}
	resolveApproval(input: {
		approvalId: string;
		status: Approval["status"];
	}): Approval {
		this.db
			.update(schema.approvals)
			.set({ status: input.status, resolvedAt: now() })
			.where(eq(schema.approvals.id, input.approvalId))
			.run();
		const approval = this.db
			.select()
			.from(schema.approvals)
			.where(eq(schema.approvals.id, input.approvalId))
			.get() as Approval | undefined;
		if (!approval) throw new Error(`Approval not found: ${input.approvalId}`);
		return approval;
	}
	markActiveStale(): void {
		const timestamp = now();
		this.db
			.update(schema.tasks)
			.set({ status: "stale", updatedAt: timestamp })
			.where(
				and(
					eq(schema.tasks.status, "running"),
					eq(schema.tasks.writable, true),
				),
			)
			.run();
		this.db
			.update(schema.agents)
			.set({ status: "stale", updatedAt: timestamp })
			.where(eq(schema.agents.status, "running"))
			.run();
	}
	private seedDefaults(): void {
		const profiles = [
			{
				id: "perm-safe",
				name: "Safe",
				rulesJson: JSON.stringify({
					file_read: "allow",
					file_write: "ask",
					file_delete: "deny",
					command_execute: "ask",
					network_access: "ask",
					git_commit: "ask",
					git_push: "deny",
					pull_request_create: "ask",
					database_change: "ask",
					secret_access: "deny",
					destructive_operation: "deny",
				}),
			},
			{
				id: "perm-readonly",
				name: "Read Only",
				rulesJson: JSON.stringify({
					file_read: "allow",
					file_write: "deny",
					file_delete: "deny",
					command_execute: "ask",
					network_access: "ask",
					git_commit: "deny",
					git_push: "deny",
					pull_request_create: "deny",
					database_change: "deny",
					secret_access: "deny",
					destructive_operation: "deny",
				}),
			},
		];
		for (const profile of profiles)
			this.db
				.insert(schema.permissionProfiles)
				.values(profile)
				.onConflictDoNothing()
				.run();
	}
}

function boundedJson(input: { value: unknown; maxBytes: number }): string {
	const json = JSON.stringify(input.value);
	return Buffer.byteLength(json) <= input.maxBytes
		? json
		: JSON.stringify({
				truncated: true,
				preview: json.slice(0, input.maxBytes),
			});
}
function parseStoredJson(value: string): unknown {
	try {
		return JSON.parse(value);
	} catch (error) {
		throw new Error("Stored JSON is invalid", { cause: error });
	}
}
function rowToEvent(row: typeof schema.events.$inferSelect): DomainEvent {
	return DomainEventSchema.parse({
		id: row.id,
		sequence: row.sequence,
		type: row.type,
		timestamp: row.timestamp,
		projectId: row.projectId,
		taskId: row.taskId,
		agentId: row.agentId,
		subagentId: row.subagentId,
		summary: row.summary,
		details: parseStoredJson(row.detailsJson),
		...(row.rawJson ? { raw: parseStoredJson(row.rawJson) } : {}),
	});
}
export function statusValue(value: string): Status {
	return value as Status;
}
