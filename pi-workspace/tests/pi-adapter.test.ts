import { describe, expect, it } from "vitest";
import type { AgentSessionEvent } from "@earendil-works/pi-coding-agent";
import { normalizePiEvent } from "@pi-workspace/pi-adapter";
const context = { projectId: "p", taskId: "t", agentId: "a" };
describe("Pi structured event normalization", () => {
	it("normalizes lifecycle and messages", () => {
		expect(
			normalizePiEvent({ event: { type: "agent_start" }, context })[0]?.type,
		).toBe("agent.started");
		const event = {
			type: "message_end",
			message: {
				role: "assistant",
				content: [{ type: "text", text: "Done" }],
				timestamp: Date.now(),
			},
		} as unknown as AgentSessionEvent;
		expect(normalizePiEvent({ event, context })[0]).toMatchObject({
			type: "message.assistant",
			details: { content: "Done" },
		});
	});
	it("normalizes tool, command, file, test, and subagent activity", () => {
		const samples: Array<[AgentSessionEvent, string]> = [
			[
				{
					type: "tool_execution_start",
					toolCallId: "1",
					toolName: "bash",
					args: { command: "pnpm test" },
				},
				"command.started",
			],
			[
				{
					type: "tool_execution_start",
					toolCallId: "2",
					toolName: "edit",
					args: { path: "a.ts" },
				},
				"file.modified",
			],
			[
				{
					type: "tool_execution_end",
					toolCallId: "3",
					toolName: "test_runner",
					result: {},
					isError: false,
				},
				"test.completed",
			],
			[
				{
					type: "tool_execution_start",
					toolCallId: "4",
					toolName: "subagent",
					args: {},
				},
				"subagent.started",
			],
		];
		for (const [event, expected] of samples)
			expect(normalizePiEvent({ event, context })[0]?.type).toBe(expected);
	});
	it("retains original structured payload", () => {
		const event: AgentSessionEvent = {
			type: "tool_execution_end",
			toolCallId: "1",
			toolName: "bash",
			result: { content: "ok" },
			isError: false,
		};
		expect(normalizePiEvent({ event, context })[0]?.raw).toEqual(event);
	});
});
