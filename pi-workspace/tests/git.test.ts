import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import { afterEach, describe, expect, it } from "vitest";
import {
	createWorktree,
	mergeBranch,
	repositoryStatus,
	removeWorktreeSafely,
	validateBaseBranch,
} from "@pi-workspace/git-adapter";
const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0))
		fs.rmSync(root, { recursive: true, force: true });
});
async function repository(): Promise<string> {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "piw-git-"));
	roots.push(root);
	await execa("git", ["init", "-b", "main"], { cwd: root });
	await execa("git", ["config", "user.email", "test@example.com"], {
		cwd: root,
	});
	await execa("git", ["config", "user.name", "Test"], { cwd: root });
	fs.writeFileSync(path.join(root, "README.md"), "hello\n");
	await execa("git", ["add", "."], { cwd: root });
	await execa("git", ["commit", "-m", "initial"], { cwd: root });
	return root;
}
describe("Git worktree safety", () => {
	it("creates a dedicated branch/worktree from a valid base", async () => {
		const repo = await repository();
		const workspaceRoot = fs.mkdtempSync(
			path.join(os.tmpdir(), "piw-worktrees-"),
		);
		roots.push(workspaceRoot);
		const created = await createWorktree({
			repository: repo,
			root: workspaceRoot,
			title: "Feature One",
			taskId: "12345678-abcd",
			baseBranch: "main",
		});
		expect(created.branch).toBe("agent/feature-one-12345678");
		expect(fs.existsSync(path.join(created.path, "README.md"))).toBe(true);
		expect((await repositoryStatus(created.path)).dirty).toBe(false);
		await removeWorktreeSafely({
			repository: repo,
			worktreePath: created.path,
		});
	});
	it("merges only into the clean checked-out base", async () => {
		const repo = await repository();
		const workspaceRoot = fs.mkdtempSync(
			path.join(os.tmpdir(), "piw-worktrees-"),
		);
		roots.push(workspaceRoot);
		const created = await createWorktree({
			repository: repo,
			root: workspaceRoot,
			title: "Merge",
			taskId: "feedbeef",
			baseBranch: "main",
		});
		fs.writeFileSync(path.join(created.path, "feature.txt"), "feature\n");
		await execa("git", ["add", "."], { cwd: created.path });
		await execa("git", ["commit", "-m", "feature"], { cwd: created.path });
		const head = await mergeBranch({
			repository: repo,
			branch: created.branch,
			baseBranch: "main",
			message: "Merge feature",
		});
		expect(head).toBe((await repositoryStatus(repo)).head);
	});
	it("rejects invalid bases and refuses dirty cleanup", async () => {
		const repo = await repository();
		await expect(
			validateBaseBranch({ cwd: repo, baseBranch: "missing" }),
		).rejects.toThrow(/does not resolve/);
		const workspaceRoot = fs.mkdtempSync(
			path.join(os.tmpdir(), "piw-worktrees-"),
		);
		roots.push(workspaceRoot);
		const created = await createWorktree({
			repository: repo,
			root: workspaceRoot,
			title: "Dirty",
			taskId: "abcdef12",
			baseBranch: "main",
		});
		fs.writeFileSync(path.join(created.path, "README.md"), "changed\n");
		await expect(
			removeWorktreeSafely({ repository: repo, worktreePath: created.path }),
		).rejects.toThrow(/dirty/);
	});
});
