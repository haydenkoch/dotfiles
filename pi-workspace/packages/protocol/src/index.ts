import { EventEmitter } from "node:events";
import net from "node:net";
import { z } from "zod";
import { DomainEventSchema } from "@pi-workspace/core";

export const PROTOCOL_VERSION = 1 as const;
export const methodNames = [
	"system.health",
	"system.info",
	"system.shutdown",
	"project.list",
	"project.add",
	"project.get",
	"project.update",
	"project.remove",
	"project.status",
	"task.list",
	"task.create",
	"task.get",
	"task.sendMessage",
	"task.cancel",
	"task.resume",
	"task.continue",
	"task.archive",
	"task.review",
	"task.validate",
	"task.commit",
	"task.createPullRequest",
	"task.merge",
	"agent.list",
	"agent.get",
	"agent.cancel",
	"agent.resume",
	"subagent.list",
	"subagent.get",
	"process.list",
	"process.start",
	"process.stop",
	"process.restart",
	"process.focus",
	"process.output",
	"approval.list",
	"approval.resolve",
	"event.subscribe",
	"event.history",
	"config.get",
	"config.validate",
] as const;
export const MethodSchema = z.enum(methodNames);
export type Method = z.infer<typeof MethodSchema>;

export const RequestSchema = z.object({
	version: z.literal(PROTOCOL_VERSION),
	id: z.string().min(1),
	method: MethodSchema,
	params: z.record(z.string(), z.unknown()).default({}),
});
export type Request = z.infer<typeof RequestSchema>;
export const ProtocolErrorSchema = z.object({
	code: z.string(),
	message: z.string(),
	details: z.unknown().optional(),
	retryable: z.boolean().default(false),
});
export const ResponseSchema = z
	.object({
		version: z.literal(PROTOCOL_VERSION),
		id: z.string(),
		ok: z.boolean(),
		result: z.unknown().optional(),
		error: ProtocolErrorSchema.optional(),
	})
	.refine((r) => (r.ok ? r.error === undefined : r.error !== undefined));
export type Response = z.infer<typeof ResponseSchema>;
export const EventEnvelopeSchema = z.object({
	version: z.literal(PROTOCOL_VERSION),
	kind: z.literal("event"),
	event: DomainEventSchema,
});
export type EventEnvelope = z.infer<typeof EventEnvelopeSchema>;
export const WireMessageSchema = z.union([
	RequestSchema,
	ResponseSchema,
	EventEnvelopeSchema,
]);

export const ProjectAddParams = z.object({
	path: z.string().min(1),
	name: z.string().min(1).optional(),
});
export const TaskCreateParams = z.object({
	projectId: z.string(),
	title: z.string().min(1),
	prompt: z.string().min(1),
	baseBranch: z.string().default("HEAD"),
	writable: z.boolean().default(true),
	mode: z.string().default("code"),
	modelProfileId: z.string().nullable().optional(),
	permissionProfileId: z.string().nullable().optional(),
	provider: z.string().optional(),
	model: z.string().optional(),
	reasoningLevel: z.string().optional(),
	commitAllowed: z.boolean().default(false),
	startupProcesses: z.array(z.string()).default([]),
	parentTaskId: z.string().nullable().optional(),
	parentAgentId: z.string().nullable().optional(),
});
export const IdParams = z.object({ id: z.string() });
export const TaskMessageParams = z.object({
	id: z.string(),
	message: z.string().min(1),
	behavior: z.enum(["steer", "followUp"]).default("followUp"),
});
export const ProcessStartParams = z.object({
	projectId: z.string(),
	taskId: z.string().nullable().optional(),
	name: z.string(),
	type: z.string().default("command"),
	command: z.string(),
	cwd: z.string().optional(),
	restartPolicy: z.enum(["never", "on-failure", "always"]).default("never"),
});
export const EventHistoryParams = z.object({
	projectId: z.string().optional(),
	taskId: z.string().optional(),
	after: z.number().int().nonnegative().default(0),
	limit: z.number().int().positive().max(5000).default(500),
});
export const ApprovalResolveParams = z.object({
	id: z.string(),
	decision: z.enum(["approved_once", "approved_task", "rejected"]),
});

export function encode(message: unknown): string {
	return `${JSON.stringify(message)}\n`;
}
export class JsonlDecoder {
	private buffer = "";
	push(chunk: Buffer | string): { values: unknown[]; errors: Error[] } {
		this.buffer += chunk.toString();
		const values: unknown[] = [];
		const errors: Error[] = [];
		let newlineIndex = this.buffer.indexOf("\n");
		while (newlineIndex >= 0) {
			const line = this.buffer.slice(0, newlineIndex);
			this.buffer = this.buffer.slice(newlineIndex + 1);
			if (line.trim()) {
				if (line.length > 4 * 1024 * 1024)
					errors.push(new Error("Protocol line exceeds 4 MiB"));
				else {
					try {
						values.push(JSON.parse(line));
					} catch (error) {
						errors.push(
							error instanceof Error ? error : new Error(String(error)),
						);
					}
				}
			}
			newlineIndex = this.buffer.indexOf("\n");
		}
		return { values, errors };
	}
}

export class IpcClient extends EventEmitter {
	private socket: net.Socket | null = null;
	private readonly pending = new Map<
		string,
		{
			resolve: (value: unknown) => void;
			reject: (error: Error) => void;
			timer: NodeJS.Timeout;
		}
	>();
	private reconnectTimer: NodeJS.Timeout | null = null;
	private closed = false;
	private requestCounter = 0;
	private readonly socketPath: string;
	private readonly reconnect: boolean;
	constructor(options: { socketPath: string; reconnect?: boolean }) {
		super();
		this.socketPath = options.socketPath;
		this.reconnect = options.reconnect ?? false;
	}
	async connect(): Promise<void> {
		this.closed = false;
		const connection = Promise.withResolvers<undefined>();
		const socket = net.createConnection(this.socketPath);
		const decoder = new JsonlDecoder();
		const onError = (socketError: Error) => { socket.removeListener("connect", onConnect); connection.reject(socketError); };
		const onConnect = () => { socket.removeListener("error", onError); this.socket = socket; this.emit("connect"); connection.resolve(undefined); };
		socket.once("error", onError);
		socket.once("connect", onConnect);
		socket.on("data", (chunk) => { const decoded = decoder.push(chunk); for (const error of decoded.errors) this.emit("protocolError", error); for (const raw of decoded.values) this.receive(raw); });
		socket.on("close", () => { if (this.socket === socket) this.socket = null; this.emit("disconnect"); if (this.reconnect && !this.closed) this.scheduleReconnect(); });
		socket.on("error", (error) => this.emit("socketError", error));
		await connection.promise;
	}
	async request<T = unknown>(options: {
		method: Method;
		params?: Record<string, unknown>;
		timeoutMs?: number;
	}): Promise<T> {
		if (!this.socket) throw new Error("Not connected to daemon");
		const requestId = `${process.pid}-${Date.now()}-${++this.requestCounter}`;
		const request = RequestSchema.parse({
			version: PROTOCOL_VERSION,
			id: requestId,
			method: options.method,
			params: options.params ?? {},
		});
		const deferred = Promise.withResolvers<T>();
		const timer = setTimeout(() => {
			this.pending.delete(requestId);
			deferred.reject(new Error(`Request timed out: ${options.method}`));
		}, options.timeoutMs ?? 15_000);
		this.pending.set(requestId, {
			resolve: (value) => deferred.resolve(value as T),
			reject: (error) => deferred.reject(error),
			timer,
		});
		this.socket.write(encode(request));
		return await deferred.promise;
	}
	close(): void {
		this.closed = true;
		if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
		this.socket?.destroy();
		this.socket = null;
	}
	private receive(raw: unknown): void {
		const event = EventEnvelopeSchema.safeParse(raw);
		if (event.success) {
			this.emit("event", event.data.event);
			return;
		}
		const response = ResponseSchema.safeParse(raw);
		if (!response.success) {
			this.emit("protocolError", response.error);
			return;
		}
		const pending = this.pending.get(response.data.id);
		if (!pending) return;
		clearTimeout(pending.timer);
		this.pending.delete(response.data.id);
		if (response.data.ok) pending.resolve(response.data.result);
		else
			pending.reject(
				Object.assign(
					new Error(response.data.error?.message ?? "Request failed"),
					{
						code: response.data.error?.code,
						details: response.data.error?.details,
					},
				),
			);
	}
	private scheduleReconnect(): void {
		if (this.reconnectTimer) return;
		this.reconnectTimer = setTimeout(() => {
			this.reconnectTimer = null;
			void this.connect().catch(() => this.scheduleReconnect());
		}, 750);
	}
}
