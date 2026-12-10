import { describe, expect, it } from "vitest";
import {
	assertTransition,
	branchName,
	DomainError,
	safeSlug,
} from "@pi-workspace/core";
import {
	evaluatePermission,
	type PermissionRules,
} from "@pi-workspace/permissions";
import { overlappingFiles } from "@pi-workspace/git-adapter";

describe("domain state machines", () => {
	it("accepts supported task and agent transitions", () => {
		expect(() =>
			assertTransition({ current: "draft", next: "queued" }),
		).not.toThrow();
		expect(() =>
			assertTransition({ current: "running", next: "approval_required" }),
		).not.toThrow();
		expect(() =>
			assertTransition({ current: "review_required", next: "archived" }),
		).not.toThrow();
	});
	it("rejects invalid transitions", () => {
		expect(() =>
			assertTransition({ current: "archived", next: "running" }),
		).toThrow(DomainError);
		expect(() =>
			assertTransition({ current: "completed", next: "starting" }),
		).toThrow(/Cannot transition/);
	});
	it("creates safe deterministic branch names", () => {
		expect(safeSlug("Fix mobile: filters!? ")).toBe("fix-mobile-filters");
		expect(
			branchName({ title: "Fix mobile filters", taskId: "ABCDEF12-more" }),
		).toBe("agent/fix-mobile-filters-abcdef12");
	});
});
describe("permissions", () => {
	const rules = Object.fromEntries(
		[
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
		].map((scope) => [
			scope,
			scope === "file_read"
				? "allow"
				: scope === "file_delete"
					? "deny"
					: "ask",
		]),
	) as PermissionRules;
	it("evaluates allow ask deny and task-scoped approvals", () => {
		expect(
			evaluatePermission({
				rules,
				request: {
					scope: "file_read",
					resource: "a",
					cwd: "/tmp",
					risk: "low",
				},
			}).decision,
		).toBe("allow");
		expect(
			evaluatePermission({
				rules,
				request: {
					scope: "file_write",
					resource: "a",
					cwd: "/tmp",
					risk: "medium",
				},
			}).requiresApproval,
		).toBe(true);
		expect(
			evaluatePermission({
				rules,
				request: {
					scope: "file_delete",
					resource: "a",
					cwd: "/tmp",
					risk: "high",
				},
			}).decision,
		).toBe("deny");
		expect(
			evaluatePermission({
				rules,
				request: {
					scope: "git_commit",
					resource: "repo",
					cwd: "/tmp",
					risk: "medium",
				},
				taskApprovals: ["git_commit"],
			}).decision,
		).toBe("allow");
	});
});
describe("overlap detection", () => {
	it("reports only shared changed files", () => {
		expect(
			overlappingFiles([
				{ taskId: "a", files: ["a.ts", "shared.ts"] },
				{ taskId: "b", files: ["b.ts", "shared.ts"] },
			]),
		).toEqual([{ left: "a", right: "b", files: ["shared.ts"] }]);
	});
});
