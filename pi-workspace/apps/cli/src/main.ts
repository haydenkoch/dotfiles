#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { execa } from "execa";
import Database from "better-sqlite3";
import { ModelRuntime } from "@earendil-works/pi-coding-agent";
import { configPath, loadConfig } from "@pi-workspace/config";
import { IpcClient, type Method } from "@pi-workspace/protocol";

const root = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../../..",
);
const config = loadConfig();
async function client(): Promise<IpcClient> {
	const ipc = new IpcClient({ socketPath: config.socket_path });
	await ipc.connect();
	return ipc;
}
async function request(
	...input: [method: Method, params?: Record<string, unknown>]
): Promise<unknown> {
	const ipc = await client();
	try {
		return await ipc.request({ method: input[0], params: input[1] ?? {} });
	} finally {
		ipc.close();
	}
}
function print(value: unknown): void {
	process.stdout.write(
		`${typeof value === "string" ? value : JSON.stringify(value, null, 2)}\n`,
	);
}
function action<Arguments extends unknown[]>(
	handler: (...arguments_: Arguments) => Promise<unknown>,
): (...arguments_: Arguments) => Promise<void> {
	return async (...arguments_: Arguments) => {
		try {
			const result = await handler(...arguments_);
			if (result !== undefined) print(result);
		} catch (error) {
			process.stderr.write(
				`Error: ${error instanceof Error ? error.message : String(error)}\n`,
			);
			process.exitCode = 1;
		}
	};
}
const program = new Command()
	.name("pi-workspace")
	.description("Local-first Pi multi-agent workspace")
	.version("0.1.0");

async function waitForDaemonHealth(attempt: number): Promise<unknown> {
	if (attempt >= 40) throw new Error(`Daemon did not become healthy; inspect ${config.log_path}`);
	await new Promise((resolve) => setTimeout(resolve, 100));
	try { return await request("system.health"); }
	catch { return await waitForDaemonHealth(attempt + 1); }
}
const daemon = program.command("daemon");
daemon.command("start").action(
	action(async () => {
		try {
			const health = await request("system.health");
			return { alreadyRunning: true, health };
		} catch {
			/* expected when stopped */
		}
		fs.mkdirSync(path.dirname(config.log_path), { recursive: true });
		const tsx = path.join(root, "node_modules", ".bin", "tsx");
		const source = path.join(root, "apps", "daemon", "src", "main.ts");
		const child = execa(tsx, [source], {
			detached: true,
			stdio: "ignore",
			cwd: root,
		});
		child.unref();
		return await waitForDaemonHealth(0);
	}),
);
daemon
	.command("stop")
	.action(action(async () => await request("system.shutdown")));
daemon
	.command("status")
	.action(action(async () => await request("system.health")));

const project = program.command("project");
project
	.command("add <path>")
	.option("--name <name>")
	.action(
		action(
			async (...input: [projectPath: string, options: { name?: string }]) =>
				await request("project.add", {
					path: input[0],
					...(input[1].name ? { name: input[1].name } : {}),
				}),
		),
	);
project
	.command("list")
	.action(action(async () => await request("project.list")));
project
	.command("inspect <id>")
	.action(
		action(
			async (projectId: string) =>
				await request("project.status", { id: projectId }),
		),
	);
project
	.command("remove <id>")
	.option("--yes", "confirm removal")
	.action(
		action(async (...input: [projectId: string, options: { yes?: boolean }]) => {
			if (!input[1].yes)
				throw new Error(
					"Pass --yes to confirm project removal (worktrees and branches are not deleted)",
				);
			return await request("project.remove", { id: input[0] });
		}),
	);

const task = program.command("task");
task
	.command("create")
	.requiredOption("--project <id>")
	.requiredOption("--title <title>")
	.requiredOption("--prompt <prompt>")
	.option("--base <branch>", "base branch", "HEAD")
	.option("--read-only")
	.option("--provider <provider>")
	.option("--model <model>")
	.option("--reasoning <level>")
	.action(
		action(
			async (options: {
				project: string;
				title: string;
				prompt: string;
				base: string;
				readOnly?: boolean;
				provider?: string;
				model?: string;
				reasoning?: string;
			}) =>
				await request("task.create", {
					projectId: options.project,
					title: options.title,
					prompt: options.prompt,
					baseBranch: options.base,
					writable: !options.readOnly,
					...(options.provider ? { provider: options.provider } : {}),
					...(options.model ? { model: options.model } : {}),
					...(options.reasoning ? { reasoningLevel: options.reasoning } : {}),
				}),
		),
	);
task
	.command("list")
	.option("--project <id>")
	.action(
		action(
			async (options: { project?: string }) =>
				await request(
					"task.list",
					options.project ? { projectId: options.project } : {},
				),
		),
	);
task
	.command("inspect <id>")
	.action(
		action(async (taskId: string) => await request("task.get", { id: taskId })),
	);
task
	.command("message <id> <message>")
	.option("--steer")
	.action(
		action(
			async (...input: [taskId: string, message: string, options: { steer?: boolean }]) =>
				await request("task.sendMessage", {
					id: input[0],
					message: input[1],
					behavior: input[2].steer ? "steer" : "followUp",
				}),
		),
	);
task
	.command("cancel <id>")
	.action(
		action(
			async (taskId: string) => await request("task.cancel", { id: taskId }),
		),
	);
task
	.command("continue <id>")
	.action(
		action(
			async (taskId: string) => await request("task.continue", { id: taskId }),
		),
	);
task
	.command("review <id>")
	.action(
		action(
			async (taskId: string) => await request("task.review", { id: taskId }),
		),
	);
task
	.command("validate <id>")
	.requiredOption("--command <command>")
	.option("--yes")
	.action(
		action(
			async (...input: [taskId: string, validationOptions: { command: string; yes?: boolean }]) => {
				if (!input[1].yes)
					throw new Error("Pass --yes to run validation");
				return await request("task.validate", {
					id: input[0],
					command: input[1].command,
					confirmed: true,
				});
			},
		),
	);
task
	.command("commit <id>")
	.requiredOption("--message <message>")
	.option("--yes")
	.action(
		action(
			async (...input: [taskId: string, options: { message: string; yes?: boolean }]) => {
				if (!input[1].yes)
					throw new Error("Pass --yes to explicitly confirm commit creation");
				return await request("task.commit", {
					id: input[0],
					message: input[1].message,
					confirmed: true,
				});
			},
		),
);
task
	.command("merge <id>")
	.requiredOption("--message <message>")
	.option("--yes")
	.action(
		action(
			async (...input: [taskId: string, mergeOptions: { message: string; yes?: boolean }]) => {
				if (!input[1].yes)
					throw new Error("Pass --yes to merge into the clean base checkout");
				return await request("task.merge", {
					id: input[0],
					message: input[1].message,
					confirmed: true,
				});
			},
		),
	);
task
	.command("pr <id>")
	.requiredOption("--title <title>")
	.option("--body <body>", "", "")
	.option("--ready")
	.option("--yes")
	.action(
		action(
			async (...input: [taskId: string, options: { title: string; body: string; ready?: boolean; yes?: boolean }]) => {
				if (!input[1].yes)
					throw new Error(
						"Pass --yes to explicitly confirm pull request creation",
					);
				return await request("task.createPullRequest", {
					id: input[0],
					title: input[1].title,
					body: input[1].body,
					draft: !input[1].ready,
					confirmed: true,
				});
			},
		),
	);
task
	.command("archive <id>")
	.option("--yes")
	.action(
		action(async (...input: [taskId: string, options: { yes?: boolean }]) => {
			if (!input[1].yes) throw new Error("Pass --yes to archive");
			return await request("task.archive", { id: input[0] });
		}),
	);

const processCommand = program.command("process");
processCommand
	.command("list")
	.option("--project <id>")
	.action(
		action(
			async (options: { project?: string }) =>
				await request(
					"process.list",
					options.project ? { projectId: options.project } : {},
				),
		),
	);
processCommand
	.command("start")
	.requiredOption("--project <id>")
	.requiredOption("--name <name>")
	.requiredOption("--command <command>")
	.option("--task <id>")
	.option("--cwd <path>")
	.option("--type <type>", "process type", "command")
	.action(
		action(
			async (options: {
				project: string;
				task?: string;
				name: string;
				command: string;
				cwd?: string;
				type: string;
			}) =>
				await request("process.start", {
					projectId: options.project,
					taskId: options.task ?? null,
					name: options.name,
					command: options.command,
					...(options.cwd ? { cwd: options.cwd } : {}),
					type: options.type,
				}),
		),
	);
for (const verb of ["stop", "restart"] as const)
	processCommand
		.command(`${verb} <id>`)
		.action(
			action(
				async (processId: string) =>
					await request(`process.${verb}`, { id: processId }),
			),
		);
processCommand.command("focus <id>").action(
	action(async (processId: string) => {
		const target = (await request("process.focus", { id: processId })) as {
			command: string;
			args: string[];
		};
		if (!process.env.TMUX)
			await execa(target.command, target.args, { stdio: "inherit" });
		return undefined;
	}),
);
processCommand
	.command("terminal")
	.requiredOption("--project <id>")
	.option("--task <id>")
	.action(
		action(async (options: { project: string; task?: string }) => {
			const started = (await request("process.start", {
				projectId: options.project,
				taskId: options.task ?? null,
				name: "Shell",
				type: "shell",
				command: process.env.SHELL ?? "/bin/zsh",
			})) as { id: string };
			const target = (await request("process.focus", { id: started.id })) as {
				command: string;
				args: string[];
			};
			if (!process.env.TMUX)
				await execa(target.command, target.args, { stdio: "inherit" });
			return started;
		}),
	);
program.command("tui").action(
	action(async () => {
		await execa(
			path.join(root, "node_modules", ".bin", "tsx"),
			[path.join(root, "apps", "tui", "src", "main.ts")],
			{ stdio: "inherit", cwd: root },
		);
	}),
);
program.command("doctor").action(action(doctor));

async function doctor(): Promise<unknown> {
	const checks: Array<{
		name: string;
		ok: boolean;
		detail: string;
		fix?: string;
	}> = [];
	checks.push({
		name: "Node.js",
		ok: Number(process.versions.node.split(".")[0]) >= 24,
		detail: process.version,
		fix: "Install Node.js 24 with mise",
	});
	const versionArguments: Record<string, string[]> = {
		pnpm: ["--version"],
		git: ["--version"],
		tmux: ["-V"],
		kitty: ["--version"],
	};
	for (const binary of ["pnpm", "git", "tmux", "kitty"]) {
		try {
			const result = await execa(
				binary,
				versionArguments[binary] ?? ["--version"],
				{ reject: false },
			);
			checks.push({
				name: binary,
				ok: result.exitCode === 0,
				detail: result.stdout || result.stderr,
				fix: `Install ${binary}; Homebrew is recommended on macOS`,
			});
		} catch {
			checks.push({
				name: binary,
				ok: false,
				detail: "not found",
				fix: `Install ${binary}`,
			});
		}
	}
	try {
		const db = new Database(":memory:");
		db.exec("create table doctor(ok integer)");
		db.close();
		checks.push({
			name: "SQLite",
			ok: true,
			detail: "better-sqlite3 opened a database",
		});
	} catch (error) {
		checks.push({
			name: "SQLite",
			ok: false,
			detail: String(error),
			fix: "Reinstall dependencies and allow the better-sqlite3 build",
		});
	}
	try {
		const runtime = await ModelRuntime.create();
		const models = await runtime.getAvailable();
		checks.push({
			name: "Pi SDK/auth",
			ok: models.length > 0,
			detail: `${models.length} authenticated model(s)`,
			fix: "Run pi and use /login",
		});
	} catch (error) {
		checks.push({
			name: "Pi SDK/auth",
			ok: false,
			detail: String(error),
			fix: "Verify ~/.pi/agent/auth.json with pi /login",
		});
	}
	for (const [name, target] of [
		["socket directory", path.dirname(config.socket_path)],
		["database directory", path.dirname(config.database_path)],
	] as const) {
		try {
			fs.mkdirSync(target, { recursive: true });
			fs.accessSync(target, fs.constants.W_OK);
			checks.push({ name, ok: true, detail: target });
		} catch (error) {
			checks.push({
				name,
				ok: false,
				detail: String(error),
				fix: `Make ${target} writable`,
			});
		}
	}
	checks.push({
		name: "configuration",
		ok: true,
		detail: fs.existsSync(configPath())
			? configPath()
			: `defaults (${configPath()} not created)`,
	});
	checks.push({
		name: "interactive terminal",
		ok: Boolean(process.stdin.isTTY && process.stdout.isTTY),
		detail: process.env.TERM ?? "TERM unset",
		fix: "Run doctor in Kitty or another interactive terminal",
	});
	if (process.env.TMUX) {
		const mouse = await execa("tmux", ["show-options", "-gv", "mouse"], {
			reject: false,
		});
		checks.push({
			name: "tmux mouse",
			ok: mouse.stdout.trim() === "on",
			detail: mouse.stdout.trim() || "unknown",
			fix: "Run: tmux set -g mouse on",
		});
	}
	return {
		ok: checks.every((check) => check.ok),
		checks,
		platform: `${os.platform()} ${os.release()}`,
	};
}
await program.parseAsync();
