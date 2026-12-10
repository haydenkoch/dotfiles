import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import pino, { type Logger } from "pino";
import { execa } from "execa";
import { z } from "zod";
import type {
	Agent,
	DomainEvent,
	ManagedProcess,
	Project,
	Status,
	Task,
} from "@pi-workspace/core";
import { assertTransition, id, now } from "@pi-workspace/core";
import {
	loadConfig,
	validateConfigText,
	type WorkspaceConfig,
} from "@pi-workspace/config";
import { Store } from "@pi-workspace/storage";
import {
	createWorktree,
	repositoryStatus,
	discoverRepository,
	changedFiles,
	diffSummary,
	fullDiff,
	commit as gitCommit,
	createPullRequest,
	mergeBranch,
	listWorktrees,
	overlappingFiles,
} from "@pi-workspace/git-adapter";
import * as tmux from "@pi-workspace/tmux-adapter";
import { PiAdapter, type NormalizedInput } from "@pi-workspace/pi-adapter";
import {
	ApprovalResolveParams,
	encode,
	EventEnvelopeSchema,
	EventHistoryParams,
	IdParams,
	JsonlDecoder,
	ProcessStartParams,
	ProjectAddParams,
	PROTOCOL_VERSION,
	RequestSchema,
	TaskCreateParams,
	TaskMessageParams,
	type Request,
	type Response,
} from "@pi-workspace/protocol";

interface Client {
	socket: net.Socket;
	subscribed: boolean;
	cursor: number;
}
export interface DaemonOptions {
	config?: WorkspaceConfig;
	migrationsFolder: string;
}

export class WorkspaceDaemon {
	readonly config: WorkspaceConfig;
	readonly store: Store;
	readonly pi = new PiAdapter();
	private readonly logger: Logger;
	private readonly clients = new Set<Client>();
	private readonly subagentsByTool = new Map<string, string>();
	private server: net.Server | null = null;
	private shuttingDown = false;
	private lockFd: number | null = null;
	constructor(options: DaemonOptions) {
		this.config = options.config ?? loadConfig();
		fs.mkdirSync(path.dirname(this.config.log_path), { recursive: true });
		this.logger = pino(
			{ level: this.config.log_level },
			pino.destination({
				dest: this.config.log_path,
				mkdir: true,
				sync: true,
			}),
		);
		this.store = new Store({
			databasePath: this.config.database_path,
			migrationsFolder: options.migrationsFolder,
		});
		this.pi.on("event", (event: NormalizedInput) => this.onPiEvent(event));
	}
	async start(): Promise<void> {
		this.acquireLock();
		fs.mkdirSync(path.dirname(this.config.socket_path), {
			recursive: true,
			mode: 0o700,
		});
		if (fs.existsSync(this.config.socket_path))
			fs.unlinkSync(this.config.socket_path);
		await this.pi.initialize(this.config.pi_config_path);
		await this.reconcile();
		this.server = net.createServer((socket) => this.accept(socket));
		const listening = Promise.withResolvers<undefined>();
		this.server.once("error", (error) => listening.reject(error));
		this.server.listen(this.config.socket_path, () =>
			listening.resolve(undefined),
		);
		await listening.promise;
		fs.chmodSync(this.config.socket_path, 0o600);
		this.logger.info({ socket: this.config.socket_path }, "daemon started");
	}
	async stop(): Promise<void> {
		if (this.shuttingDown) return;
		this.shuttingDown = true;
		this.pi.dispose();
		for (const client of this.clients) client.socket.end();
		await new Promise<void>((done) => {
			if (!this.server) done();
			else this.server.close(() => done());
		});
		this.store.close();
		if (fs.existsSync(this.config.socket_path))
			fs.unlinkSync(this.config.socket_path);
		if (this.lockFd !== null) {
			fs.closeSync(this.lockFd);
			this.lockFd = null;
		}
		const lock = `${this.config.socket_path}.lock`;
		if (fs.existsSync(lock)) fs.unlinkSync(lock);
		this.logger.info("daemon stopped");
	}
	private accept(socket: net.Socket): void {
		const client: Client = { socket, subscribed: false, cursor: 0 };
		this.clients.add(client);
		const decoder = new JsonlDecoder();
		socket.on("data", (chunk) => {
			const decoded = decoder.push(chunk);
			for (const error of decoded.errors)
				this.sendError(socket, "", "MALFORMED_JSON", error.message);
			for (const raw of decoded.values) void this.receive({ client, raw });
		});
		socket.on("close", () => this.clients.delete(client));
		socket.on("error", (error) =>
			this.logger.warn({ error }, "client socket error"),
		);
	}
	private async receive(input: {
		client: Client;
		raw: unknown;
	}): Promise<void> {
		const { client, raw } = input;
		const parsed = RequestSchema.safeParse(raw);
		if (!parsed.success) {
			this.sendError(
				client.socket,
				requestId(raw),
				"INVALID_REQUEST",
				z.prettifyError(parsed.error),
			);
			return;
		}
		try {
			const result = await this.dispatch({ request: parsed.data, client });
			this.send(client.socket, {
				version: PROTOCOL_VERSION,
				id: parsed.data.id,
				ok: true,
				result,
			});
		} catch (error) {
			const code =
				typeof error === "object" && error && "code" in error
					? String(error.code)
					: "INTERNAL_ERROR";
			const message = error instanceof Error ? error.message : String(error);
			this.logger.error(
				{ error, method: parsed.data.method },
				"request failed",
			);
			this.sendError(client.socket, parsed.data.id, code, message);
		}
	}
	private async dispatch(input: {
		request: Request;
		client: Client;
	}): Promise<unknown> {
		const { request, client } = input;
		const params = request.params;
		if (request.method === "system.health")
			return {
				status: "ok",
				pid: process.pid,
				uptime: process.uptime(),
				protocolVersion: PROTOCOL_VERSION,
				clients: this.clients.size,
			};
		if (request.method === "system.info")
			return {
				version: "0.1.0",
				node: process.version,
				platform: `${os.platform()} ${os.release()}`,
				socket: this.config.socket_path,
				database: this.config.database_path,
				activePiSessions: this.pi.activeKeys(),
			};
		if (request.method === "system.shutdown") {
			setImmediate(() => void this.stop());
			return { shuttingDown: true };
		}
		if (request.method === "project.list") return this.store.listProjects();
		if (request.method === "project.add")
			return await this.addProject(ProjectAddParams.parse(params));
		if (request.method === "project.get")
			return requireValue(
				this.store.getProject(IdParams.parse(params).id),
				"Project",
			);
		if (request.method === "project.update") {
			const input = z
				.object({
					id: z.string(),
					name: z.string().optional(),
					path: z.string().optional(),
				})
				.parse(params);
			return this.store.updateProject({
				projectId: input.id,
				patch: {
					...(input.name ? { name: input.name } : {}),
					...(input.path ? { path: path.resolve(input.path) } : {}),
				},
			});
		}
		if (request.method === "project.remove") {
			const input = IdParams.parse(params);
			if (
				this.store
					.listTasks(input.id)
					.some(
						(task) =>
							!["archived", "cancelled", "completed", "failed"].includes(
								task.status,
							),
					)
			)
				throw coded("RESOURCE_BUSY", "Project has active tasks");
			this.store.removeProject(input.id);
			return { removed: true };
		}
		if (request.method === "project.status")
			return await this.projectStatus(IdParams.parse(params).id);
		if (request.method === "task.list")
			return this.store.listTasks(
				z.object({ projectId: z.string().optional() }).parse(params).projectId,
			);
		if (request.method === "task.create")
			return await this.createTask(TaskCreateParams.parse(params));
		if (request.method === "task.get")
			return await this.taskDetails(IdParams.parse(params).id);
		if (request.method === "task.sendMessage")
			return await this.sendMessage(TaskMessageParams.parse(params));
		if (request.method === "task.cancel")
			return await this.cancelTask(IdParams.parse(params).id);
		if (request.method === "task.resume" || request.method === "task.continue")
			return await this.resumeTask(IdParams.parse(params).id);
		if (request.method === "task.archive")
			return this.setTaskStatus({
				taskId: IdParams.parse(params).id,
				next: "archived",
				eventType: "task.archived",
				summary: "Task archived",
			});
		if (request.method === "task.review")
			return await this.reviewTask(IdParams.parse(params).id);
		if (request.method === "task.validate") {
			const validation = z
				.object({
					id: z.string(),
					command: z.string().min(1),
					confirmed: z.literal(true),
				})
				.parse(params);
			return await this.validateTask(validation);
		}
		if (request.method === "task.commit") {
			const input = z
				.object({
					id: z.string(),
					message: z.string().min(1),
					confirmed: z.literal(true),
				})
				.parse(params);
			return await this.commitTask(input);
		}
		if (request.method === "task.createPullRequest") {
			const input = z
				.object({
					id: z.string(),
					title: z.string(),
					body: z.string().default(""),
					confirmed: z.literal(true),
					draft: z.boolean().default(true),
				})
				.parse(params);
			return await this.pullRequest(input);
		}
		if (request.method === "task.merge") {
			const merge = z
				.object({
					id: z.string(),
					message: z.string().min(1),
					confirmed: z.literal(true),
				})
				.parse(params);
			return await this.mergeTask(merge);
		}
		if (request.method === "agent.list")
			return this.store.listAgents(
				z.object({ taskId: z.string().optional() }).parse(params).taskId,
			);
		if (request.method === "agent.get" || request.method === "subagent.get")
			return requireValue(
				this.store.getAgent(IdParams.parse(params).id),
				"Agent",
			);
		if (request.method === "agent.cancel")
			return await this.cancelAgent(IdParams.parse(params).id);
		if (request.method === "agent.resume") {
			const agent = requireValue(
				this.store.getAgent(IdParams.parse(params).id),
				"Agent",
			);
			return await this.resumeTask(agent.taskId);
		}
		if (request.method === "subagent.list")
			return this.store
				.listAgents(
					z.object({ taskId: z.string().optional() }).parse(params).taskId,
				)
				.filter((agent) => agent.kind === "subagent");
		if (request.method === "process.list")
			return this.store.listProcesses(
				z.object({ projectId: z.string().optional() }).parse(params).projectId,
			);
		if (request.method === "process.start")
			return await this.startProcess(ProcessStartParams.parse(params));
		if (request.method === "process.stop")
			return await this.stopProcess(IdParams.parse(params).id);
		if (request.method === "process.restart")
			return await this.restartProcess(IdParams.parse(params).id);
		if (request.method === "process.focus")
			return await this.focusProcess(IdParams.parse(params).id);
		if (request.method === "process.output") {
			const input = z
				.object({ id: z.string(), lines: z.number().optional() })
				.parse(params);
			const process = requireValue(this.store.getProcess(input.id), "Process");
			if (!process.paneId)
				throw coded("PROCESS_UNAVAILABLE", "Process has no tmux pane");
			return {
				output: await tmux.captureOutput({
					paneId: process.paneId,
					...(input.lines === undefined ? {} : { lines: input.lines }),
				}),
			};
		}
		if (request.method === "approval.list")
			return this.store.listApprovals(
				z.object({ taskId: z.string().optional() }).parse(params).taskId,
			);
		if (request.method === "approval.resolve") {
			const input = ApprovalResolveParams.parse(params);
			const approval = this.store.resolveApproval({
				approvalId: input.id,
				status: input.decision,
			});
			this.publish(
				this.store.appendEvent({
					type: "approval.resolved",
					projectId: approval.projectId,
					taskId: approval.taskId,
					agentId: approval.agentId,
					subagentId: null,
					summary: `Approval ${input.decision}`,
					details: { approvalId: approval.id, decision: input.decision },
				}),
			);
			return approval;
		}
		if (request.method === "event.subscribe") {
			const input = EventHistoryParams.parse(params);
			client.subscribed = true;
			client.cursor = input.after;
			const history = this.store.eventHistory(historyInput(input));
			for (const event of history) this.sendEvent(client, event);
			return {
				subscribed: true,
				replayed: history.length,
				cursor: history.at(-1)?.sequence ?? input.after,
			};
		}
		if (request.method === "event.history")
			return this.store.eventHistory(
				historyInput(EventHistoryParams.parse(params)),
			);
		if (request.method === "config.get") return redactConfig(this.config);
		if (request.method === "config.validate")
			return validateConfigText(
				z.object({ text: z.string() }).parse(params).text,
			);
		throw coded("METHOD_NOT_FOUND", `Unsupported method: ${request.method}`);
	}
	private async addProject(
		input: z.infer<typeof ProjectAddParams>,
	): Promise<Project> {
		const root = await discoverRepository(path.resolve(input.path));
		const existing = this.store.getProjectByPath(root);
		if (existing) return existing;
		return this.store.addProject({
			name: input.name ?? path.basename(root),
			path: root,
		});
	}
	private async createTask(
		input: z.infer<typeof TaskCreateParams>,
	): Promise<Task> {
		const project = requireValue(
			this.store.getProject(input.projectId),
			"Project",
		);
		const taskId = id("task");
		const timestamp = now();
		let worktreePath: string | null = null;
		let branch: string | null = null;
		const task: Task = {
			id: taskId,
			projectId: project.id,
			parentTaskId: input.parentTaskId ?? null,
			title: input.title,
			prompt: input.prompt,
			status: "starting",
			mode: input.mode,
			writable: input.writable,
			baseBranch: input.baseBranch,
			branch,
			worktreePath,
			modelProfileId: input.modelProfileId ?? null,
			permissionProfileId: input.permissionProfileId ?? null,
			completionResult: null,
			validationResult: null,
			createdAt: timestamp,
			updatedAt: timestamp,
		};
		this.store.createTask(task);
		this.publish(
			this.store.appendEvent({
				type: "agent.created",
				projectId: project.id,
				taskId,
				agentId: null,
				subagentId: null,
				summary: `Task created: ${input.title}`,
				details: { writable: input.writable },
			}),
		);
		try {
			if (input.writable) {
				const worktree = await createWorktree({
					repository: project.path,
					root: this.config.worktree_root,
					title: input.title,
					taskId,
					baseBranch: input.baseBranch,
				});
				worktreePath = worktree.path;
				branch = worktree.branch;
				this.store.db
					.insert((await import("@pi-workspace/storage")).worktrees)
					.values({
						id: id("worktree"),
						taskId,
						path: worktree.path,
						branch: worktree.branch,
						baseBranch: input.baseBranch,
						head: worktree.head,
						status: "active",
						createdAt: timestamp,
					})
					.run();
			}
			const agent: Agent = {
				id: id("agent"),
				taskId,
				parentAgentId: input.parentAgentId ?? null,
				kind: "agent",
				name: input.title,
				status: "starting",
				provider: input.provider ?? null,
				model: input.model ?? null,
				reasoningLevel: input.reasoningLevel ?? null,
				piSessionId: null,
				piSessionFile: null,
				completionResult: null,
				createdAt: timestamp,
				updatedAt: timestamp,
			};
			this.store.createAgent(agent);
			const cwd = worktreePath ?? project.path;
			const created = await this.pi.create({
				options: {
					key: taskId,
					cwd,
					...(input.provider ? { provider: input.provider } : {}),
					...(input.model ? { model: input.model } : {}),
					...(input.reasoningLevel
						? { reasoningLevel: input.reasoningLevel }
						: {}),
					readOnly: !input.writable,
					agentDir: this.config.pi_config_path,
				},
				context: { projectId: project.id, taskId, agentId: agent.id },
			});
			this.store.updateAgent({
				agentId: agent.id,
				patch: {
					status: "running",
					piSessionId: created.sessionId,
					piSessionFile: created.sessionFile ?? null,
					provider: created.provider ?? agent.provider,
					model: created.model ?? agent.model,
				},
			});
			const running = this.store.updateTask({
				taskId,
				patch: { status: "running", worktreePath, branch },
			});
			this.publish(
				this.store.appendEvent({
					type: "message.user",
					projectId: project.id,
					taskId,
					agentId: agent.id,
					subagentId: null,
					summary: input.prompt.slice(0, 180),
					details: { content: input.prompt },
				}),
			);
			for (const processName of input.startupProcesses) {
				const definition = this.config.process[processName];
				if (!definition) {
					this.publish(
						this.store.appendEvent({
							type: "process.exited",
							projectId: project.id,
							taskId,
							agentId: agent.id,
							subagentId: null,
							summary: `Unknown startup process: ${processName}`,
							details: { processName },
						}),
					);
					continue;
				}
				void this.startProcess({
					projectId: project.id,
					taskId,
					name: processName,
					type: "startup",
					command: definition.command,
					cwd: definition.cwd ?? cwd,
					restartPolicy: definition.restart,
				}).catch((error) =>
					this.publish(
						this.store.appendEvent({
							type: "process.exited",
							projectId: project.id,
							taskId,
							agentId: agent.id,
							subagentId: null,
							summary: `${processName} failed to start`,
							details: { error: String(error) },
						}),
					),
				);
			}
			void this.pi
				.prompt({ key: taskId, message: input.prompt })
				.catch((error) => this.failTask({ taskId, error }));
			return running;
		} catch (error) {
			this.failTask({ taskId, error });
			throw error;
		}
	}
	private async sendMessage(
		input: z.infer<typeof TaskMessageParams>,
	): Promise<{ accepted: true }> {
		const task = requireValue(this.store.getTask(input.id), "Task");
		const agent = this.store
			.listAgents(task.id)
			.find((item) => item.kind === "agent");
		this.publish(
			this.store.appendEvent({
				type: "message.user",
				projectId: task.projectId,
				taskId: task.id,
				agentId: agent?.id ?? null,
				subagentId: null,
				summary: input.message.slice(0, 180),
				details: { content: input.message },
			}),
		);
		await this.pi.prompt({
			key: task.id,
			message: input.message,
			behavior: input.behavior,
		});
		return { accepted: true };
	}
	private async cancelTask(taskId: string): Promise<Task> {
		requireValue(this.store.getTask(taskId), "Task");
		if (this.pi.activeKeys().includes(taskId)) await this.pi.cancel(taskId);
		return this.setTaskStatus({
			taskId,
			next: "cancelled",
			eventType: "agent.cancelled",
			summary: "Task cancelled",
		});
	}
	private async cancelAgent(agentId: string): Promise<Agent> {
		const agent = requireValue(this.store.getAgent(agentId), "Agent");
		await this.cancelTask(agent.taskId);
		return this.store.updateAgent({ agentId, patch: { status: "cancelled" } });
	}
	private async resumeTask(taskId: string): Promise<Task> {
		const task = requireValue(this.store.getTask(taskId), "Task");
		const project = requireValue(
			this.store.getProject(task.projectId),
			"Project",
		);
		const agent = this.store
			.listAgents(task.id)
			.find((item) => item.kind === "agent");
		if (!agent) throw coded("NOT_FOUND", "Task has no agent");
		if (!this.pi.activeKeys().includes(taskId))
			await this.pi.create({
				options: {
					key: taskId,
					cwd: task.worktreePath ?? project.path,
					readOnly: !task.writable,
					...(agent.piSessionFile ? { resumeFile: agent.piSessionFile } : {}),
					...(agent.provider ? { provider: agent.provider } : {}),
					...(agent.model ? { model: agent.model } : {}),
					...(agent.reasoningLevel
						? { reasoningLevel: agent.reasoningLevel }
						: {}),
					agentDir: this.config.pi_config_path,
				},
				context: { projectId: project.id, taskId, agentId: agent.id },
			});
		this.store.updateAgent({ agentId: agent.id, patch: { status: "running" } });
		return this.store.updateTask({ taskId, patch: { status: "running" } });
	}
	private setTaskStatus(input: {
		taskId: string;
		next: Status;
		eventType: "task.archived" | "agent.cancelled";
		summary: string;
	}): Task {
		const task = requireValue(this.store.getTask(input.taskId), "Task");
		assertTransition({ current: task.status, next: input.next });
		const updated = this.store.updateTask({
			taskId: input.taskId,
			patch: { status: input.next },
		});
		this.publish(
			this.store.appendEvent({
				type: input.eventType,
				projectId: task.projectId,
				taskId: input.taskId,
				agentId: null,
				subagentId: null,
				summary: input.summary,
				details: { from: task.status, to: input.next },
			}),
		);
		return updated;
	}
	private async reviewTask(taskId: string): Promise<unknown> {
		const task = requireValue(this.store.getTask(taskId), "Task");
		const cwd = task.worktreePath;
		if (!cwd || !task.branch)
			throw coded("READ_ONLY_TASK", "Task has no writable worktree");
		return {
			task,
			status: await repositoryStatus(cwd),
			files: await changedFiles({ cwd, baseBranch: task.baseBranch }),
			summary: await diffSummary({ cwd, baseBranch: task.baseBranch }),
			diff: await fullDiff({ cwd, baseBranch: task.baseBranch }),
		};
	}
	private async validateTask(input: {
		id: string;
		command: string;
		confirmed: true;
	}): Promise<unknown> {
		const task = requireValue(this.store.getTask(input.id), "Task");
		const project = requireValue(
			this.store.getProject(task.projectId),
			"Project",
		);
		const cwd = task.worktreePath ?? project.path;
		this.publish(
			this.store.appendEvent({
				type: "test.started",
				projectId: task.projectId,
				taskId: task.id,
				agentId: null,
				subagentId: null,
				summary: input.command,
				details: { command: input.command, cwd },
			}),
		);
		const result = await execa(
			process.env.SHELL ?? "/bin/sh",
			["-lc", input.command],
			{ cwd, reject: false },
		);
		const validationResult = JSON.stringify({
			command: input.command,
			exitCode: result.exitCode,
			stdout: result.stdout,
			stderr: result.stderr,
		});
		this.store.updateTask({ taskId: task.id, patch: { validationResult } });
		this.publish(
			this.store.appendEvent({
				type: result.exitCode === 0 ? "test.completed" : "test.failed",
				projectId: task.projectId,
				taskId: task.id,
				agentId: null,
				subagentId: null,
				summary: `Validation exited ${result.exitCode}`,
				details: {
					command: input.command,
					exitCode: result.exitCode,
					stdout: result.stdout.slice(-64_000),
					stderr: result.stderr.slice(-64_000),
				},
			}),
		);
		return {
			exitCode: result.exitCode,
			stdout: result.stdout,
			stderr: result.stderr,
		};
	}
	private async mergeTask(input: {
		id: string;
		message: string;
		confirmed: true;
	}): Promise<unknown> {
		const task = requireValue(this.store.getTask(input.id), "Task");
		const project = requireValue(
			this.store.getProject(task.projectId),
			"Project",
		);
		if (!task.branch) throw coded("READ_ONLY_TASK", "Task has no branch");
		const head = await mergeBranch({
			repository: project.path,
			branch: task.branch,
			baseBranch: task.baseBranch,
			message: input.message,
		});
		return { head };
	}
	private async commitTask(input: {
		id: string;
		message: string;
		confirmed: true;
	}): Promise<unknown> {
		const task = requireValue(this.store.getTask(input.id), "Task");
		if (!task.worktreePath)
			throw coded("READ_ONLY_TASK", "Task has no worktree");
		const head = await gitCommit({
			cwd: task.worktreePath,
			message: input.message,
		});
		return { head };
	}
	private async pullRequest(input: {
		id: string;
		title: string;
		body: string;
		confirmed: true;
		draft: boolean;
	}): Promise<unknown> {
		const task = requireValue(this.store.getTask(input.id), "Task");
		if (!task.worktreePath)
			throw coded("READ_ONLY_TASK", "Task has no worktree");
		const url = await createPullRequest({
			cwd: task.worktreePath,
			title: input.title,
			body: input.body,
			baseBranch: task.baseBranch,
			draft: input.draft,
		});
		return { url };
	}
	private async taskDetails(taskId: string): Promise<unknown> {
		const task = requireValue(this.store.getTask(taskId), "Task");
		return {
			task,
			agents: this.store.listAgents(taskId),
			processes: this.store
				.listProcesses(task.projectId)
				.filter((process) => process.taskId === taskId),
			approvals: this.store.listApprovals(taskId),
			events: this.store.eventHistory({ taskId, limit: 1000 }),
		};
	}
	private async projectStatus(projectId: string): Promise<unknown> {
		const project = requireValue(this.store.getProject(projectId), "Project");
		const tasks = this.store.listTasks(projectId);
		const changeGroups = await Promise.all(
			tasks
				.filter(
					(task) =>
						task.worktreePath &&
						!["archived", "cancelled"].includes(task.status),
				)
				.map(async (task) => ({
					taskId: task.id,
					files: await changedFiles({
						cwd: task.worktreePath ?? project.path,
						baseBranch: task.baseBranch,
					}).catch(() => []),
				})),
		);
		return {
			project,
			git: await repositoryStatus(project.path),
			tasks,
			agents: tasks.flatMap((task) => this.store.listAgents(task.id)),
			processes: this.store.listProcesses(projectId),
			approvals: tasks.flatMap((task) => this.store.listApprovals(task.id)),
			worktrees: await listWorktrees(project.path),
			overlaps: overlappingFiles(changeGroups),
			tmuxAvailable: await tmux.available(),
		};
	}
	private async startProcess(
		input: z.infer<typeof ProcessStartParams>,
	): Promise<ManagedProcess> {
		const project = requireValue(
			this.store.getProject(input.projectId),
			"Project",
		);
		const task = input.taskId
			? requireValue(this.store.getTask(input.taskId), "Task")
			: undefined;
		const cwd = input.cwd ?? task?.worktreePath ?? project.path;
		const processId = id("process");
		const sessionName = `${this.config.tmux.prefix}-${project.name}`;
		const pane = await ((await tmux.hasSession(sessionName))
			? tmux.createWindow({
					session: sessionName,
					window: input.name,
					cwd,
					command: input.command,
				})
			: tmux
					.createSession({
						session: sessionName,
						window: input.name,
						cwd,
						command: input.command,
					})
					.then((created) => created.paneId));
		const timestamp = now();
		const process: ManagedProcess = {
			id: processId,
			projectId: project.id,
			taskId: input.taskId ?? null,
			name: input.name,
			type: input.type,
			command: input.command,
			cwd,
			status: "running",
			tmuxSession: tmux.safeTmuxName(sessionName),
			paneId: pane,
			restartPolicy: input.restartPolicy,
			createdAt: timestamp,
			updatedAt: timestamp,
		};
		this.store.createProcess(process);
		this.publish(
			this.store.appendEvent({
				type: "process.started",
				projectId: project.id,
				taskId: process.taskId,
				agentId: null,
				subagentId: null,
				summary: `${input.name} started`,
				details: { processId, paneId: pane },
			}),
		);
		return process;
	}
	private async stopProcess(processId: string): Promise<ManagedProcess> {
		const process = requireValue(this.store.getProcess(processId), "Process");
		if (process.paneId) await tmux.stopPane(process.paneId);
		return this.store.updateProcess({
			processId,
			patch: { status: "stopped" },
		});
	}
	private async restartProcess(processId: string): Promise<ManagedProcess> {
		const process = requireValue(this.store.getProcess(processId), "Process");
		if (!process.paneId)
			throw coded("PROCESS_UNAVAILABLE", "Process has no tmux pane");
		await tmux.respawnPane({
			paneId: process.paneId,
			cwd: process.cwd,
			command: process.command,
		});
		const updated = this.store.updateProcess({
			processId,
			patch: { status: "running" },
		});
		this.publish(
			this.store.appendEvent({
				type: "process.restarted",
				projectId: process.projectId,
				taskId: process.taskId,
				agentId: null,
				subagentId: null,
				summary: `${process.name} restarted`,
				details: { processId },
			}),
		);
		return updated;
	}
	private async focusProcess(processId: string): Promise<unknown> {
		const process = requireValue(this.store.getProcess(processId), "Process");
		if (!process.paneId)
			throw coded("PROCESS_UNAVAILABLE", "Process has no tmux pane");
		return await tmux.focusTarget({
			session: process.tmuxSession,
			paneId: process.paneId,
		});
	}
	private onPiEvent(input: NormalizedInput): void {
		let eventInput = input;
		const toolCallId =
			typeof input.details.toolCallId === "string"
				? input.details.toolCallId
				: null;
		if (input.type === "subagent.started" && toolCallId) {
			const timestamp = now();
			const subagent: Agent = {
				id: id("subagent"),
				taskId: input.taskId ?? "",
				parentAgentId: input.agentId,
				kind: "subagent",
				name: `Subagent ${toolCallId.slice(0, 8)}`,
				status: "running",
				provider: null,
				model: null,
				reasoningLevel: null,
				piSessionId: null,
				piSessionFile: null,
				completionResult: null,
				createdAt: timestamp,
				updatedAt: timestamp,
			};
			this.store.createAgent(subagent);
			this.subagentsByTool.set(toolCallId, subagent.id);
			this.publish(
				this.store.appendEvent({
					...input,
					type: "subagent.created",
					subagentId: subagent.id,
					summary: `${subagent.name} created`,
				}),
			);
			eventInput = { ...input, subagentId: subagent.id };
		} else if (toolCallId && this.subagentsByTool.has(toolCallId)) {
			const subagentId = this.subagentsByTool.get(toolCallId) ?? null;
			eventInput = { ...input, subagentId };
			if (
				input.type === "subagent.completed" ||
				input.type === "subagent.failed"
			)
				this.store.updateAgent({
					agentId: subagentId ?? "",
					patch: {
						status:
							input.type === "subagent.completed" ? "completed" : "failed",
						completionResult: JSON.stringify(input.details.result ?? null),
					},
				});
		}
		const event = this.store.appendEvent(eventInput);
		this.publish(event);
		if (input.type === "agent.started" && input.agentId)
			this.store.updateAgent({
				agentId: input.agentId,
				patch: { status: "running" },
			});
		if (input.type === "agent.completed" && !input.details.willRetry) {
			const task = input.taskId ? this.store.getTask(input.taskId) : undefined;
			if (task) {
				const next = task.writable ? "review_required" : "completed";
				this.store.updateTask({ taskId: task.id, patch: { status: next } });
				if (input.agentId)
					this.store.updateAgent({
						agentId: input.agentId,
						patch: { status: "completed" },
					});
				if (next === "review_required")
					this.publish(
						this.store.appendEvent({
							type: "task.review_required",
							projectId: task.projectId,
							taskId: task.id,
							agentId: input.agentId,
							subagentId: null,
							summary: "Task ready for review",
							details: {},
						}),
					);
			}
		}
	}
	private failTask(input: { taskId: string; error: unknown }): void {
		const task = this.store.getTask(input.taskId);
		if (!task) return;
		this.store.updateTask({
			taskId: input.taskId,
			patch: {
				status: "failed",
				completionResult:
					input.error instanceof Error
						? input.error.message
						: String(input.error),
			},
		});
		for (const agent of this.store.listAgents(input.taskId))
			this.store.updateAgent({
				agentId: agent.id,
				patch: { status: "failed" },
			});
		this.publish(
			this.store.appendEvent({
				type: "agent.failed",
				projectId: task.projectId,
				taskId: input.taskId,
				agentId: null,
				subagentId: null,
				summary:
					input.error instanceof Error
						? input.error.message
						: String(input.error),
				details: {},
			}),
		);
	}
	private async reconcile(): Promise<void> {
		const panes = await tmux.listPanes();
		const paneIds = new Set(panes.map((pane) => pane.paneId));
		for (const process of this.store.listProcesses())
			if (
				process.paneId &&
				!paneIds.has(process.paneId) &&
				process.status === "running"
			)
				this.store.updateProcess({
					processId: process.id,
					patch: { status: "stale" },
				});
		for (const task of this.store.listTasks())
			if (
				task.worktreePath &&
				!fs.existsSync(task.worktreePath) &&
				!["archived", "cancelled"].includes(task.status)
			)
				this.store.updateTask({ taskId: task.id, patch: { status: "stale" } });
	}
	private publish(event: DomainEvent): void {
		for (const client of this.clients)
			if (client.subscribed && event.sequence > client.cursor)
				this.sendEvent(client, event);
	}
	private sendEvent(...input: [client: Client, event: DomainEvent]): void {
		const [client, event] = input;
		client.cursor = event.sequence;
		client.socket.write(
			encode(
				EventEnvelopeSchema.parse({
					version: PROTOCOL_VERSION,
					kind: "event",
					event,
				}),
			),
		);
	}
	private send(...input: [socket: net.Socket, response: Response]): void {
		input[0].write(encode(input[1]));
	}
	private sendError(
		...input: [
			socket: net.Socket,
			requestIdValue: string,
			code: string,
			message: string,
		]
	): void {
		this.send(input[0], {
			version: PROTOCOL_VERSION,
			id: input[1],
			ok: false,
			error: { code: input[2], message: input[3], retryable: false },
		});
	}
	private acquireLock(): void {
		const file = `${this.config.socket_path}.lock`;
		fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
		if (fs.existsSync(file)) {
			const owner = readLockPid(file);
			if (owner !== null && isProcessAlive(owner))
				throw coded(
					"DAEMON_ALREADY_RUNNING",
					`Daemon lock is owned by live PID ${owner}: ${file}`,
				);
			fs.unlinkSync(file);
		}
		try {
			this.lockFd = fs.openSync(file, "wx", 0o600);
			fs.writeFileSync(
				this.lockFd,
				JSON.stringify({ pid: process.pid, startedAt: now() }),
			);
		} catch (error) {
			throw coded(
				"DAEMON_ALREADY_RUNNING",
				`Cannot acquire daemon lock: ${file}`,
				error,
			);
		}
	}
}
function readLockPid(file: string): number | null {
	try {
		const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
		if (
			typeof parsed === "object" &&
			parsed !== null &&
			"pid" in parsed &&
			typeof parsed.pid === "number" &&
			Number.isInteger(parsed.pid) &&
			parsed.pid > 0
		)
			return parsed.pid;
		return null;
	} catch {
		return null;
	}
}
function isProcessAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (
			typeof error === "object" &&
			error !== null &&
			"code" in error &&
			error.code === "EPERM"
		);
	}
}
function historyInput(input: z.infer<typeof EventHistoryParams>): {
	projectId?: string;
	taskId?: string;
	after: number;
	limit: number;
} {
	return {
		...(input.projectId ? { projectId: input.projectId } : {}),
		...(input.taskId ? { taskId: input.taskId } : {}),
		after: input.after,
		limit: input.limit,
	};
}
function requestId(value: unknown): string {
	return typeof value === "object" &&
		value !== null &&
		"id" in value &&
		typeof value.id === "string"
		? value.id
		: "";
}
function requireValue<T>(...input: [value: T | undefined, label: string]): T {
	if (!input[0]) throw coded("NOT_FOUND", `${input[1]} not found`);
	return input[0];
}
function coded(
	...input: [code: string, message: string, cause?: unknown]
): Error & { code: string } {
	return Object.assign(
		new Error(
			input[1],
			input[2] === undefined ? undefined : { cause: input[2] },
		),
		{ code: input[0] },
	);
}
function redactConfig(config: WorkspaceConfig): Record<string, unknown> {
	return {
		...config,
		project: Object.fromEntries(
			Object.entries(config.project).map(([key, value]) => [
				key,
				{ ...value, env: value.env ? "[redacted]" : undefined },
			]),
		),
	};
}
