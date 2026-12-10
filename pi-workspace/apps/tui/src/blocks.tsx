import type React from "react";
import { Box, Text } from "ink";
import type { DomainEvent } from "@pi-workspace/core";

interface BlockProps {
	event: DomainEvent;
	expanded: boolean;
	selected?: boolean;
}
const icons: Record<string, string> = {
	"message.user": "You",
	"message.assistant": "Assistant",
	"message.reasoning_summary": "Reasoning",
	"tool.started": "▸ Tool",
	"tool.completed": "✓ Tool",
	"tool.failed": "! Tool",
	"command.started": "▸ Command",
	"command.completed": "✓ Command",
	"command.failed": "! Command",
	"file.read": "↗ Read",
	"file.created": "+ File",
	"file.modified": "~ File",
	"file.deleted": "- File",
	"test.started": "◐ Tests",
	"test.completed": "✓ Tests",
	"test.failed": "! Tests",
	"approval.requested": "! Approval",
	"subagent.created": "↳ Subagent",
	"subagent.completed": "✓ Subagent",
	"agent.failed": "! Error",
	"agent.completed": "✓ Completion",
	"task.review_required": "! Review",
};
export function EventBlock({
	event,
	expanded,
	selected,
}: BlockProps): React.JSX.Element {
	const failed = event.type.endsWith("failed");
	const heading = icons[event.type] ?? event.type;
	return (
		<Box
			flexDirection="column"
			paddingLeft={1}
			borderStyle={selected ? "single" : undefined}
			borderColor={selected ? "cyan" : undefined}
		>
			<Text
				bold
				color={
					failed ? "red" : event.type.includes("approval") ? "yellow" : "white"
				}
			>
				{expanded ? "▾" : "▸"} {heading} <Text dimColor>· {event.summary}</Text>
			</Text>
			{expanded ? (
				<Box flexDirection="column" paddingLeft={2}>
					<Text wrap="wrap">
						{event.details.content
							? String(event.details.content)
							: JSON.stringify(event.details, null, 2)}
					</Text>
					<Text dimColor>
						{event.timestamp} · seq {event.sequence}
					</Text>
				</Box>
			) : null}
		</Box>
	);
}
export const UserMessageBlock = EventBlock;
export const AssistantMessageBlock = EventBlock;
export const ReasoningSummaryBlock = EventBlock;
export const ToolCallBlock = EventBlock;
export const CommandBlock = EventBlock;
export const FileChangeBlock = EventBlock;
export const DiffBlock = EventBlock;
export const TestResultBlock = EventBlock;
export const ApprovalBlock = EventBlock;
export const SubagentBlock = EventBlock;
export const ErrorBlock = EventBlock;
export const CompletionBlock = EventBlock;
