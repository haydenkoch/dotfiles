import { EventEmitter } from "node:events";
import path from "node:path";
import {
	createAgentSession,
	DefaultResourceLoader,
	getAgentDir,
	ModelRuntime,
	SessionManager,
	SettingsManager,
	type AgentSession,
	type AgentSessionEvent,
} from "@earendil-works/pi-coding-agent";
import type { DomainEvent, EventType } from "@pi-workspace/core";

export interface PiSessionOptions {
	key: string;
	cwd: string;
	provider?: string;
	model?: string;
	reasoningLevel?: string;
	readOnly: boolean;
	resumeFile?: string;
	agentDir?: string;
}
export interface NormalizationContext {
	projectId: string;
	taskId: string;
	agentId: string;
	subagentId?: string | null;
}
export type NormalizedInput = Omit<
	DomainEvent,
	"id" | "sequence" | "timestamp"
>;

function objectValue(value: unknown): Record<string, unknown> {
	return typeof value === "object" && value !== null
		? (value as Record<string, unknown>)
		: {};
}
function textFromContent(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.map((part) => {
			const item = objectValue(part);
			return item.type === "text" && typeof item.text === "string"
				? item.text
				: "";
		})
		.join("");
}
function summary(input: { value: unknown; limit?: number }): string {
	const text =
		typeof input.value === "string" ? input.value : JSON.stringify(input.value);
	const limit = input.limit ?? 180;
	return text.length > limit ? `${text.slice(0, limit)}…` : text;
}
const phaseEvents = {
	tool: {
		started: "tool.started",
		output: "tool.output",
		completed: "tool.completed",
		failed: "tool.failed",
	},
	command: {
		started: "command.started",
		output: "command.output",
		completed: "command.completed",
		failed: "command.failed",
	},
	test: {
		started: "test.started",
		output: "test.completed",
		completed: "test.completed",
		failed: "test.failed",
	},
	subagent: {
		started: "subagent.started",
		output: "tool.output",
		completed: "subagent.completed",
		failed: "subagent.failed",
	},
} as const;
function classifyTool(input: {
	toolName: string;
	phase: "started" | "output" | "completed" | "failed";
}): EventType {
	const name = input.toolName.toLowerCase();
	if (name === "bash" || name.includes("command"))
		return phaseEvents.command[input.phase];
	if (name.includes("test")) return phaseEvents.test[input.phase];
	if (name === "read") return "file.read";
	if (name === "write") return "file.created";
	if (name === "edit") return "file.modified";
	if (name.includes("subagent")) return phaseEvents.subagent[input.phase];
	return phaseEvents.tool[input.phase];
}
export function normalizePiEvent(input: {
	event: AgentSessionEvent;
	context: NormalizationContext;
}): NormalizedInput[] {
	const { event, context } = input;
	const base = {
		projectId: context.projectId,
		taskId: context.taskId,
		agentId: context.agentId,
		subagentId: context.subagentId ?? null,
	};
	if (event.type === "agent_start")
		return [
			{
				...base,
				type: "agent.started",
				summary: "Agent started",
				details: {},
				raw: event,
			},
		];
	if (event.type === "agent_end") {
		const runSummary = event.willRetry
			? "Agent run ended; retry scheduled"
			: "Agent run completed";
		return [
			{
				...base,
				type: "agent.completed",
				summary: runSummary,
				details: { willRetry: event.willRetry },
				raw: event,
			},
		];
	}
	if (event.type === "message_end") {
		const message = objectValue(event.message);
		const role = String(message.role ?? "assistant");
		const content = textFromContent(message.content);
		if (!content || role === "user") return [];
		return [
			{
				...base,
				type: "message.assistant",
				summary: summary({ value: content }),
				details: { role, content },
				raw: event,
			},
		];
	}
	if (event.type === "message_update") {
		const update = objectValue(event.assistantMessageEvent);
		if (update.type === "thinking_delta" && typeof update.delta === "string")
			return [
				{
					...base,
					type: "message.reasoning_summary",
					summary: summary({ value: update.delta }),
					details: { delta: update.delta },
					raw: event,
				},
			];
		return [];
	}
	if (event.type === "tool_execution_start")
		return [
			{
				...base,
				type: classifyTool({ toolName: event.toolName, phase: "started" }),
				summary: `${event.toolName} started`,
				details: {
					toolCallId: event.toolCallId,
					name: event.toolName,
					args: event.args,
				},
				raw: event,
			},
		];
	if (event.type === "tool_execution_update")
		return [
			{
				...base,
				type: classifyTool({ toolName: event.toolName, phase: "output" }),
				summary: `${event.toolName} output`,
				details: {
					toolCallId: event.toolCallId,
					name: event.toolName,
					args: event.args,
					partialResult: event.partialResult,
				},
				raw: event,
			},
		];
	if (event.type === "tool_execution_end") {
		const phase = event.isError ? "failed" : "completed";
		return [
			{
				...base,
				type: classifyTool({ toolName: event.toolName, phase }),
				summary: `${event.toolName} ${phase}`,
				details: {
					toolCallId: event.toolCallId,
					name: event.toolName,
					result: event.result,
					isError: event.isError,
				},
				raw: event,
			},
		];
	}
	if (event.type === "thinking_level_changed")
		return [
			{
				...base,
				type: "context.updated",
				summary: `Reasoning level: ${event.level}`,
				details: { reasoningLevel: event.level },
				raw: event,
			},
		];
	return [];
}

export class PiAdapter extends EventEmitter {
	private readonly sessions = new Map<
		string,
		{ session: AgentSession; unsubscribe: () => void }
	>();
	private readonly contexts = new Map<string, NormalizationContext>();
	private modelRuntime: ModelRuntime | null = null;
	async initialize(agentDir?: string): Promise<void> {
		this.modelRuntime = await ModelRuntime.create(
			agentDir
				? {
						authPath: path.join(agentDir, "auth.json"),
						modelsPath: path.join(agentDir, "models.json"),
					}
				: undefined,
		);
	}
	async availableModels(): Promise<
		Array<{ provider: string; id: string; name: string }>
	> {
		const runtime = await this.runtime();
		const models = await runtime.getAvailable();
		return models.map((model) => ({
			provider: model.provider,
			id: model.id,
			name: model.name,
		}));
	}
	async create(input: {
		options: PiSessionOptions;
		context: NormalizationContext;
	}): Promise<{
		sessionId: string;
		sessionFile?: string;
		provider?: string;
		model?: string;
	}> {
		const { options, context } = input;
		if (this.sessions.has(options.key))
			throw new Error(`Pi session already active: ${options.key}`);
		const runtime = await this.runtime();
		const model =
			options.provider && options.model
				? runtime.getModel(options.provider, options.model)
				: undefined;
		if ((options.provider || options.model) && !model)
			throw new Error(
				`Pi model not found: ${options.provider ?? "*"}/${options.model ?? "*"}`,
			);
		const agentDir = options.agentDir ?? getAgentDir();
		const settingsManager = SettingsManager.create(options.cwd, agentDir);
		const loader = new DefaultResourceLoader({
			cwd: options.cwd,
			agentDir,
			settingsManager,
		});
		await loader.reload();
		const manager = options.resumeFile
			? SessionManager.open(options.resumeFile)
			: SessionManager.create(options.cwd);
		const result = await createAgentSession({
			cwd: options.cwd,
			...(options.agentDir ? { agentDir: options.agentDir } : {}),
			...(model ? { model } : {}),
			...(options.reasoningLevel
				? {
						thinkingLevel:
							options.reasoningLevel as AgentSession["thinkingLevel"],
					}
				: {}),
			modelRuntime: runtime,
			tools: options.readOnly
				? ["read", "grep", "find", "ls"]
				: ["read", "bash", "edit", "write", "grep", "find", "ls"],
			sessionManager: manager,
			settingsManager,
			resourceLoader: loader,
		});
		const unsubscribe = result.session.subscribe((event) => {
			for (const normalized of normalizePiEvent({ event, context }))
				this.emit("event", normalized);
		});
		this.sessions.set(options.key, { session: result.session, unsubscribe });
		this.contexts.set(options.key, context);
		return {
			sessionId: result.session.sessionId,
			...(result.session.sessionFile
				? { sessionFile: result.session.sessionFile }
				: {}),
			...(result.session.model
				? {
						provider: result.session.model.provider,
						model: result.session.model.id,
					}
				: {}),
		};
	}
	async prompt(input: {
		key: string;
		message: string;
		behavior?: "steer" | "followUp";
	}): Promise<void> {
		const session = this.require(input.key).session;
		if (session.isStreaming)
			await session.prompt(input.message, {
				streamingBehavior: input.behavior ?? "followUp",
			});
		else await session.prompt(input.message);
	}
	async cancel(key: string): Promise<void> {
		await this.require(key).session.abort();
	}
	async continue(input: { key: string; message: string }): Promise<void> {
		await this.prompt({
			key: input.key,
			message: input.message,
			behavior: "followUp",
		});
	}
	dispose(key?: string): void {
		const targets = key
			? [[key, this.sessions.get(key)] as const]
			: [...this.sessions.entries()];
		for (const [sessionKey, entry] of targets) {
			if (!entry) continue;
			entry.unsubscribe();
			entry.session.dispose();
			this.sessions.delete(sessionKey);
			this.contexts.delete(sessionKey);
		}
	}
	activeKeys(): string[] {
		return [...this.sessions.keys()];
	}
	private require(key: string): {
		session: AgentSession;
		unsubscribe: () => void;
	} {
		const entry = this.sessions.get(key);
		if (!entry) throw new Error(`Pi session is not active: ${key}`);
		return entry;
	}
	private async runtime(): Promise<ModelRuntime> {
		if (!this.modelRuntime) await this.initialize();
		if (!this.modelRuntime)
			throw new Error("Pi model runtime failed to initialize");
		return this.modelRuntime;
	}
}
