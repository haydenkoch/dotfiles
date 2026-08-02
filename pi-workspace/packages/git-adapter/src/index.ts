import fs from "node:fs";
import path from "node:path";
import { execa } from "execa";
import { branchName } from "@pi-workspace/core";

export interface GitStatus {
	root: string;
	branch: string;
	head: string;
	dirty: boolean;
	changes: string[];
	ahead: number | null;
	behind: number | null;
}
export interface WorktreeInfo {
	path: string;
	head: string;
	branch: string | null;
	bare: boolean;
	prunable: boolean;
}

async function git(options: {
	cwd: string;
	args: string[];
	reject?: boolean;
}): Promise<{ stdout: string; stderr: string; exitCode: number }> {
	const result = await execa("git", options.args, {
		cwd: options.cwd,
		reject: options.reject ?? true,
	});
	return {
		stdout: result.stdout,
		stderr: result.stderr,
		exitCode: result.exitCode ?? 0,
	};
}
export async function discoverRepository(cwd: string): Promise<string> {
	return (
		await git({ cwd, args: ["rev-parse", "--show-toplevel"] })
	).stdout.trim();
}
export async function repositoryStatus(cwd: string): Promise<GitStatus> {
	const root = await discoverRepository(cwd);
	const [branch, head, porcelain, counts] = await Promise.all([
		git({ cwd: root, args: ["branch", "--show-current"] }),
		git({ cwd: root, args: ["rev-parse", "HEAD"] }),
		git({ cwd: root, args: ["status", "--porcelain=v1", "-z"] }),
		git({
			cwd: root,
			args: ["rev-list", "--left-right", "--count", "@{upstream}...HEAD"],
			reject: false,
		}),
	]);
	const changes = porcelain.stdout.split("\0").filter(Boolean);
	const match =
		counts.exitCode === 0 ? /^(\d+)\s+(\d+)$/.exec(counts.stdout.trim()) : null;
	return {
		root,
		branch: branch.stdout.trim() || "(detached)",
		head: head.stdout.trim(),
		dirty: changes.length > 0,
		changes,
		behind: match ? Number(match[1]) : null,
		ahead: match ? Number(match[2]) : null,
	};
}
export async function validateBaseBranch(input: {
	cwd: string;
	baseBranch: string;
}): Promise<string> {
	const result = await git({
		cwd: input.cwd,
		args: ["rev-parse", "--verify", `${input.baseBranch}^{commit}`],
		reject: false,
	});
	if (result.exitCode !== 0)
		throw new Error(
			`Base branch does not resolve to a commit: ${input.baseBranch}`,
		);
	return result.stdout.trim();
}
export async function listWorktrees(cwd: string): Promise<WorktreeInfo[]> {
	const output = (await git({ cwd, args: ["worktree", "list", "--porcelain"] }))
		.stdout;
	return output
		.split("\n\n")
		.filter(Boolean)
		.map((record) => {
			const lines = record.split("\n");
			const value = (prefix: string) =>
				lines.find((line) => line.startsWith(prefix))?.slice(prefix.length);
			const branchRef = value("branch ");
			return {
				path: value("worktree ") ?? "",
				head: value("HEAD ") ?? "",
				branch: branchRef?.replace(/^refs\/heads\//, "") ?? null,
				bare: lines.includes("bare"),
				prunable: lines.some((line) => line.startsWith("prunable")),
			};
		});
}
export async function createWorktree(input: {
	repository: string;
	root: string;
	title: string;
	taskId: string;
	baseBranch: string;
}): Promise<{ path: string; branch: string; head: string }> {
	const head = await validateBaseBranch({
		cwd: input.repository,
		baseBranch: input.baseBranch,
	});
	const branch = branchName({ title: input.title, taskId: input.taskId });
	const target = path.resolve(
		input.root,
		path.basename(input.repository),
		branch.replaceAll("/", "-"),
	);
	if (fs.existsSync(target))
		throw new Error(`Worktree target already exists: ${target}`);
	fs.mkdirSync(path.dirname(target), { recursive: true });
	const existing = await git({
		cwd: input.repository,
		args: ["show-ref", "--verify", `refs/heads/${branch}`],
		reject: false,
	});
	if (existing.exitCode === 0)
		throw new Error(`Branch already exists: ${branch}`);
	await git({
		cwd: input.repository,
		args: ["worktree", "add", "-b", branch, target, head],
	});
	return { path: target, branch, head };
}
export async function changedFiles(input: {
	cwd: string;
	baseBranch: string;
}): Promise<string[]> {
	const out = await git({
		cwd: input.cwd,
		args: ["diff", "--name-only", `${input.baseBranch}...HEAD`],
	});
	return out.stdout.split("\n").filter(Boolean);
}
export async function diffSummary(input: {
	cwd: string;
	baseBranch: string;
}): Promise<string> {
	return (
		await git({
			cwd: input.cwd,
			args: ["diff", "--stat", `${input.baseBranch}...HEAD`],
		})
	).stdout;
}
export async function fullDiff(input: {
	cwd: string;
	baseBranch: string;
}): Promise<string> {
	return (
		await git({
			cwd: input.cwd,
			args: [
				"diff",
				"--no-ext-diff",
				"--unified=3",
				`${input.baseBranch}...HEAD`,
			],
		})
	).stdout;
}
export async function commit(input: {
	cwd: string;
	message: string;
}): Promise<string> {
	const status = await repositoryStatus(input.cwd);
	if (!status.dirty) throw new Error("Nothing to commit");
	await git({ cwd: input.cwd, args: ["add", "--all"] });
	await git({ cwd: input.cwd, args: ["commit", "-m", input.message] });
	return (
		await git({ cwd: input.cwd, args: ["rev-parse", "HEAD"] })
	).stdout.trim();
}
export async function createPullRequest(input: {
	cwd: string;
	title: string;
	body: string;
	baseBranch: string;
	draft?: boolean;
}): Promise<string> {
	const args = [
		"pr",
		"create",
		"--title",
		input.title,
		"--body",
		input.body,
		"--base",
		input.baseBranch,
	];
	if (input.draft) args.push("--draft");
	return (await execa("gh", args, { cwd: input.cwd })).stdout.trim();
}
export function overlappingFiles(
	groups: Array<{ taskId: string; files: string[] }>,
): Array<{ left: string; right: string; files: string[] }> {
	const overlaps: Array<{ left: string; right: string; files: string[] }> = [];
	for (let leftIndex = 0; leftIndex < groups.length; leftIndex++)
		for (
			let rightIndex = leftIndex + 1;
			rightIndex < groups.length;
			rightIndex++
		) {
			const left = groups[leftIndex];
			const right = groups[rightIndex];
			if (!left || !right) continue;
			const files = left.files.filter((file) => right.files.includes(file));
			if (files.length)
				overlaps.push({ left: left.taskId, right: right.taskId, files });
		}
	return overlaps;
}
export async function mergeBranch(input: {
	repository: string;
	branch: string;
	baseBranch: string;
	message: string;
}): Promise<string> {
	const status = await repositoryStatus(input.repository);
	if (status.dirty)
		throw new Error("Refusing to merge into a dirty primary checkout");
	if (status.branch !== input.baseBranch)
		throw new Error(
			`Primary checkout must be on ${input.baseBranch}; found ${status.branch}`,
		);
	await git({
		cwd: input.repository,
		args: ["merge", "--no-ff", input.branch, "-m", input.message],
	});
	return (
		await git({ cwd: input.repository, args: ["rev-parse", "HEAD"] })
	).stdout.trim();
}
export async function removeWorktreeSafely(input: {
	repository: string;
	worktreePath: string;
}): Promise<void> {
	const status = await repositoryStatus(input.worktreePath);
	if (status.dirty) throw new Error("Refusing to remove a dirty worktree");
	await git({
		cwd: input.repository,
		args: ["worktree", "remove", input.worktreePath],
	});
}
