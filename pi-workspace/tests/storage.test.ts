import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { id, now, type Task } from "@pi-workspace/core";
import { approvals, Store } from "@pi-workspace/storage";
const roots: string[] = [];
const migrationsFolder = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../packages/storage/drizzle",
);
afterEach(() => {
	for (const root of roots.splice(0))
		fs.rmSync(root, { recursive: true, force: true });
});
function store(): Store {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "piw-store-"));
	roots.push(root);
	return new Store({
		databasePath: path.join(root, "db.sqlite"),
		migrationsFolder,
	});
}
describe("SQLite persistence", () => {
	it("persists ordered events and approval decisions", () => {
		const database = store();
		const project = database.addProject({ name: "Test", path: "/tmp/test" });
		const timestamp = now();
		const task: Task = {
			id: id("task"),
			projectId: project.id,
			parentTaskId: null,
			title: "Task",
			prompt: "Prompt",
			status: "running",
			mode: "code",
			writable: true,
			baseBranch: "main",
			branch: "agent/task",
			worktreePath: "/tmp/worktree",
			modelProfileId: null,
			permissionProfileId: null,
			completionResult: null,
			validationResult: null,
			createdAt: timestamp,
			updatedAt: timestamp,
		};
		database.createTask(task);
		const first = database.appendEvent({
			type: "agent.created",
			projectId: project.id,
			taskId: task.id,
			agentId: null,
			subagentId: null,
			summary: "one",
			details: {},
		});
		const second = database.appendEvent({
			type: "agent.started",
			projectId: project.id,
			taskId: task.id,
			agentId: null,
			subagentId: null,
			summary: "two",
			details: {},
		});
		expect(second.sequence).toBeGreaterThan(first.sequence);
		expect(database.eventHistory({ after: first.sequence })).toHaveLength(1);
		database.db
			.insert(approvals)
			.values({
				id: "approval",
				projectId: project.id,
				taskId: task.id,
				agentId: "agent",
				scope: "git_commit",
				resource: "repo",
				cwd: "/tmp",
				risk: "medium",
				status: "pending",
				createdAt: timestamp,
				resolvedAt: null,
			})
			.run();
		expect(
			database.resolveApproval({
				approvalId: "approval",
				status: "approved_task",
			}).status,
		).toBe("approved_task");
		database.close();
	});
	it("marks missing live state stale without deleting records", () => {
		const database = store();
		const project = database.addProject({
			name: "Test",
			path: "/tmp/test-stale",
		});
		const timestamp = now();
		database.createTask({
			id: "task",
			projectId: project.id,
			parentTaskId: null,
			title: "Task",
			prompt: "Prompt",
			status: "running",
			mode: "code",
			writable: true,
			baseBranch: "main",
			branch: null,
			worktreePath: null,
			modelProfileId: null,
			permissionProfileId: null,
			completionResult: null,
			validationResult: null,
			createdAt: timestamp,
			updatedAt: timestamp,
		});
		database.markActiveStale();
		expect(database.getTask("task")?.status).toBe("stale");
		database.close();
	});
});
