import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Text, useApp, useInput, useStdin, useStdout } from "ink";
import type {
	Agent,
	Approval,
	DomainEvent,
	ManagedProcess,
	Project,
	Task,
} from "@pi-workspace/core";
import { IpcClient } from "@pi-workspace/protocol";
import {
	InteractionRouter,
	mouseDisableSequence,
	mouseEnableSequence,
	TerminalInputParser,
	toggleBlock,
	type HitRegion,
	type UiAction,
} from "@pi-workspace/ui-model";
import { EventBlock } from "./blocks.js";

interface ProjectSnapshot {
	git: {
		branch: string;
		head: string;
		dirty: boolean;
		ahead: number | null;
		behind: number | null;
	};
	worktrees: unknown[];
	overlaps: unknown[];
	tmuxAvailable: boolean;
}
interface WorkspaceState {
	projects: Project[];
	tasks: Task[];
	agents: Agent[];
	processes: ManagedProcess[];
	approvals: Approval[];
	events: DomainEvent[];
	projectStatus: Record<string, ProjectSnapshot>;
}
interface AppProps {
	socketPath: string;
}
interface TaskDraft {
	title: string;
	prompt: string;
	baseBranch: string;
	mode: string;
	writable: boolean;
	provider: string;
	model: string;
	reasoningLevel: string;
	permissionProfileId: string;
	startupProcesses: string;
	parentTaskId: string;
	parentAgentId: string;
}
const newTaskFields: Array<keyof TaskDraft> = [
	"title",
	"prompt",
	"baseBranch",
	"mode",
	"provider",
	"model",
	"reasoningLevel",
	"permissionProfileId",
	"startupProcesses",
	"parentTaskId",
	"parentAgentId",
];
const emptyDraft: TaskDraft = {
	title: "",
	prompt: "",
	baseBranch: "HEAD",
	mode: "code",
	writable: true,
	provider: "",
	model: "",
	reasoningLevel: "medium",
	permissionProfileId: "perm-safe",
	startupProcesses: "",
	parentTaskId: "",
	parentAgentId: "",
};
const empty: WorkspaceState = {
	projects: [],
	tasks: [],
	agents: [],
	processes: [],
	approvals: [],
	events: [],
	projectStatus: {},
};
export function App({ socketPath }: AppProps): React.JSX.Element {
	const [state, setState] = useState(empty);
	const [connected, setConnected] = useState(false);
	const [selectedProject, setSelectedProject] = useState<string | null>(null);
	const [selectedTask, setSelectedTask] = useState<string | null>(null);
	const [tabIds, setTabIds] = useState<string[]>(["overview"]);
	const [activeTab, setActiveTab] = useState("overview");
	const [expanded, setExpanded] = useState<Set<string>>(new Set());
	const [composer, setComposer] = useState("");
	const [composerFocused, setComposerFocused] = useState(false);
	const [overlay, setOverlay] = useState<
		"none" | "palette" | "new-task" | "help" | "context"
	>("none");
	const [notice, setNotice] = useState<string | null>(null);
	const [scroll, setScroll] = useState(0);
	const [sidebarWidth, setSidebarWidth] = useState(24);
	const [taskDraft, setTaskDraft] = useState<TaskDraft>(emptyDraft);
	const [taskField, setTaskField] = useState(0);
	const ipcRef = useRef<IpcClient | null>(null);
	const parserRef = useRef(new TerminalInputParser());
	const routerRef = useRef(new InteractionRouter());
	const regionsRef = useRef<HitRegion[]>([]);
	const actionRef = useRef<(action: UiAction) => void>(() => undefined);
	const { stdin, setRawMode } = useStdin();
	const { exit } = useApp();
	const { stdout } = useStdout();
	const width = stdout?.columns ?? 100;
	const height = stdout?.rows ?? 32;
	const projectId = selectedProject ?? state.projects[0]?.id ?? null;
	const projectTasks = state.tasks.filter(
		(task) => task.projectId === projectId,
	);
	const taskId = selectedTask ?? projectTasks[0]?.id ?? null;
	const activeTask = state.tasks.find((task) => task.id === taskId);
	const activeAgent = state.agents.find(
		(agent) => agent.taskId === taskId && agent.kind === "agent",
	);
	const taskEvents = state.events.filter(
		(event) => !taskId || event.taskId === taskId,
	);
	const visibleEvents = taskEvents.slice(
		Math.max(0, taskEvents.length - Math.max(5, height - 12) - scroll),
		taskEvents.length - scroll,
	);
	const regions = useMemo(
		() =>
			layoutRegions({
				width,
				height,
				sidebarWidth,
				state,
				projectId,
				taskId,
				visibleEvents,
				overlay,
			}),
		[
			width,
			height,
			sidebarWidth,
			state,
			projectId,
			taskId,
			visibleEvents,
			overlay,
		],
	);
	regionsRef.current = regions;
	const refresh = useCallback(async () => {
		const ipc = ipcRef.current;
		if (!ipc) return;
		const [projects, tasks, agents, processes, approvals, events] =
			await Promise.all([
				ipc.request<Project[]>({ method: "project.list" }),
				ipc.request<Task[]>({ method: "task.list" }),
				ipc.request<Agent[]>({ method: "agent.list" }),
				ipc.request<ManagedProcess[]>({ method: "process.list" }),
				ipc.request<Approval[]>({ method: "approval.list" }),
				ipc.request<DomainEvent[]>({
					method: "event.history",
					params: { after: 0, limit: 2000 },
				}),
			]);
		const statusEntries = await Promise.all(
			projects.map(
				async (project) =>
					[
						project.id,
						await ipc.request<ProjectSnapshot>({
							method: "project.status",
							params: { id: project.id },
						}),
					] as const,
			),
		);
		setState({
			projects,
			tasks,
			agents,
			processes,
			approvals,
			events,
			projectStatus: Object.fromEntries(statusEntries),
		});
	}, []);
	useEffect(() => {
		const ipc = new IpcClient({ socketPath, reconnect: true });
		ipcRef.current = ipc;
		const onConnect = () => {
			setConnected(true);
			void refresh().then(() =>
				ipc.request({
					method: "event.subscribe",
					params: { after: state.events.at(-1)?.sequence ?? 0, limit: 2000 },
				}),
			);
		};
		const onDisconnect = () => setConnected(false);
		const onEvent = (event: DomainEvent) => {
			setState((current) => ({
				...current,
				events: [
					...current.events.filter((item) => item.sequence !== event.sequence),
					event,
				].sort((...events: [DomainEvent, DomainEvent]) => events[0].sequence - events[1].sequence),
			}));
			if (event.taskId !== taskId) setNotice(event.summary);
			if (
				event.type.includes("completed") ||
				event.type.includes("failed") ||
				event.type.includes("status_changed") ||
				event.type.startsWith("process.") ||
				event.type.startsWith("approval.")
			)
				void refresh();
		};
		ipc.on("connect", onConnect);
		ipc.on("disconnect", onDisconnect);
		ipc.on("event", onEvent);
		void ipc.connect().catch((error) => setNotice(error.message));
		return () => {
			ipc.close();
			ipcRef.current = null;
		};
	}, [socketPath, refresh]);
	const executeAction = useCallback(
		(action: UiAction) => {
			if (action.type === "dismiss") {
				setOverlay("none");
				return;
			}
			if (action.type === "scroll") {
				setScroll((current) => Math.max(0, current + action.delta));
				return;
			}
			if (action.type === "drag" && action.id === "sidebar-resize") {
				setSidebarWidth((current) =>
					Math.max(18, Math.min(45, current + action.dx)),
				);
				return;
			}
			if (action.type === "context_menu") {
				setOverlay("context");
				return;
			}
			if (action.type === "close") {
				setTabIds((current) =>
					current.filter((id) => id !== action.id.replace("tab:", "")),
				);
				setActiveTab("overview");
				return;
			}
			const target = action.id;
			if (target.startsWith("project:")) {
				setSelectedProject(target.slice(8));
				setSelectedTask(null);
				setActiveTab("overview");
			} else if (target.startsWith("task:")) {
				const id = target.slice(5);
				setSelectedTask(id);
				setTabIds((current) =>
					current.includes(id) ? current : [...current, id],
				);
				setActiveTab(id);
				setScroll(0);
			} else if (target.startsWith("event:"))
				setExpanded((current) =>
					toggleBlock({ expanded: current, id: target.slice(6) }),
				);
			else if (target === "new-task") {
				setTaskDraft(emptyDraft);
				setTaskField(0);
				setOverlay("new-task");
			} else if (target.startsWith("newtask:field:"))
				setTaskField(Number(target.slice(14)));
			else if (target === "newtask:writable")
				setTaskDraft((current) => ({
					...current,
					writable: !current.writable,
				}));
			else if (target === "newtask:submit") void createNewTask();
			else if (target === "commands") setOverlay("palette");
			else if (target === "help") setOverlay("help");
			else if (target === "composer") setComposerFocused(true);
			else if (target === "send") void sendMessage();
			else if (target === "stop") void taskCommand("task.cancel");
			else if (target === "continue") void taskCommand("task.continue");
			else if (target === "review") void openReview();
			else if (target === "open-terminal") void openTerminal();
			else if (target.startsWith("process:"))
				void processFocus(target.slice(8));
			else if (target.startsWith("approve:"))
				void resolveApproval({ approvalId: target.slice(8), decision: "approved_once" });
			else if (target.startsWith("reject:"))
				void resolveApproval({ approvalId: target.slice(7), decision: "rejected" });
			else if (target.startsWith("tab:")) setActiveTab(target.slice(4));
		},
		[taskId, composer, taskDraft, projectId],
	);
	actionRef.current = executeAction;
	useEffect(() => {
		if (!stdin || !stdout) return;
		setRawMode?.(true);
		stdout.write(mouseEnableSequence);
		const onData = (chunk: Buffer) => {
			for (const event of parserRef.current.push(chunk))
				if (event.kind !== "key") {
					const action = routerRef.current.route({ event, regions: regionsRef.current });
					if (action) actionRef.current(action);
				}
		};
		stdin.on("data", onData);
		return () => {
			stdin.off("data", onData);
			stdout.write(mouseDisableSequence);
		};
	}, [stdin, stdout, setRawMode]);
	useInput((...inputArguments) => {
		const [input, key] = inputArguments;
		if (key.ctrl && input === "c") { exit(); return; }
		if (overlay === "new-task") {
			if (key.escape) {
				setOverlay("none");
				return;
			}
			if (key.tab) {
				setTaskField(
					(current) =>
						(current + (key.shift ? -1 : 1) + newTaskFields.length) %
						newTaskFields.length,
				);
				return;
			}
			if (key.return) {
				if (taskField === newTaskFields.length - 1) void createNewTask();
				else setTaskField((current) => current + 1);
				return;
			}
			if (input === " " && key.ctrl) {
				setTaskDraft((current) => ({
					...current,
					writable: !current.writable,
				}));
				return;
			}
			const field = newTaskFields[taskField];
			if (field && field !== "writable") {
				if (key.backspace || key.delete)
					setTaskDraft((current) => ({
						...current,
						[field]: String(current[field]).slice(0, -1),
					}));
				else if (!key.ctrl && !key.meta && input)
					setTaskDraft((current) => ({
						...current,
						[field]: `${String(current[field])}${input}`,
					}));
			}
			return;
		}
		if (composerFocused) {
			if (key.escape) {
				setComposerFocused(false);
				return;
			}
			if (key.return) {
				void sendMessage();
				return;
			}
			if (key.backspace || key.delete)
				setComposer((current) => current.slice(0, -1));
			else if (!key.ctrl && !key.meta && input)
				setComposer((current) => current + input);
			return;
		}
		if (key.escape) setOverlay("none");
		else if (key.ctrl && input === "k") setOverlay("palette");
		else if (key.ctrl && input === "n") setOverlay("new-task");
		else if (input === "?") setOverlay("help");
		else if (key.upArrow || input === "k") setScroll((current) => current + 1);
		else if (key.downArrow || input === "j")
			setScroll((current) => Math.max(0, current - 1));
		else if (key.return && taskId) setComposerFocused(true);
	});
	async function createNewTask(): Promise<void> {
		if (
			!projectId ||
			!ipcRef.current ||
			!taskDraft.title.trim() ||
			!taskDraft.prompt.trim()
		) {
			setNotice("Project, title, and prompt are required");
			return;
		}
		try {
			const created = await ipcRef.current.request<Task>({
				method: "task.create",
				params: {
					projectId,
					title: taskDraft.title,
					prompt: taskDraft.prompt,
					baseBranch: taskDraft.baseBranch,
					mode: taskDraft.mode,
					writable: taskDraft.writable,
					...(taskDraft.provider ? { provider: taskDraft.provider } : {}),
					...(taskDraft.model ? { model: taskDraft.model } : {}),
					reasoningLevel: taskDraft.reasoningLevel,
					permissionProfileId: taskDraft.permissionProfileId || null,
					startupProcesses: taskDraft.startupProcesses
						.split(",")
						.map((value) => value.trim())
						.filter(Boolean),
					parentTaskId: taskDraft.parentTaskId || null,
					parentAgentId: taskDraft.parentAgentId || null,
				},
			});
			setOverlay("none");
			setSelectedTask(created.id);
			setTabIds((current) => [...current, created.id]);
			setActiveTab(created.id);
			await refresh();
		} catch (error) {
			setNotice(String(error));
		}
	}
	async function sendMessage(): Promise<void> {
		if (!taskId || !composer.trim() || !ipcRef.current) return;
		const message = composer;
		setComposer("");
		try {
			await ipcRef.current.request({
				method: "task.sendMessage",
				params: { id: taskId, message, behavior: "followUp" },
			});
		} catch (error) {
			setNotice(String(error));
		}
	}
	async function taskCommand(
		method: "task.cancel" | "task.continue",
	): Promise<void> {
		if (!taskId || !ipcRef.current) return;
		try {
			await ipcRef.current.request({ method, params: { id: taskId } });
			await refresh();
		} catch (error) {
			setNotice(String(error));
		}
	}
	async function openReview(): Promise<void> {
		if (!taskId || !ipcRef.current) return;
		try {
			const review = await ipcRef.current.request({
				method: "task.review",
				params: { id: taskId },
			});
			setNotice(JSON.stringify(review).slice(0, 500));
		} catch (error) {
			setNotice(String(error));
		}
	}
	async function openTerminal(): Promise<void> {
		if (!projectId || !ipcRef.current) return;
		try {
			const started = await ipcRef.current.request<ManagedProcess>({
				method: "process.start",
				params: {
					projectId,
					taskId,
					name: "Shell",
					type: "shell",
					command: process.env.SHELL ?? "/bin/zsh",
				},
			});
			await processFocus(started.id);
			await refresh();
		} catch (error) {
			setNotice(String(error));
		}
	}
	async function processFocus(processId: string): Promise<void> {
		if (!ipcRef.current) return;
		const target = await ipcRef.current.request<{
			command: string;
			args: string[];
		}>({ method: "process.focus", params: { id: processId } });
		setNotice(`Run: ${target.command} ${target.args.join(" ")}`);
	}
	async function resolveApproval(input: { approvalId: string; decision: "approved_once" | "rejected" }): Promise<void> {
		await ipcRef.current?.request({
			method: "approval.resolve",
			params: { id: input.approvalId, decision: input.decision },
		});
		await refresh();
	}
	const running = state.tasks.filter((task) =>
		["running", "starting", "waiting"].includes(task.status),
	).length;
	const pending = state.approvals.filter(
		(approval) => approval.status === "pending",
	).length;
	return (
		<Box flexDirection="column" width={width} height={height}>
			<Box justifyContent="space-between" paddingX={1} backgroundColor="blue">
				<Text bold>
					{state.projects.find((project) => project.id === projectId)?.name ??
						"Pi Workspace"}{" "}
					<Text dimColor>
						{running} running · {pending} approval
					</Text>
				</Text>
				<Text>
					<Text bold>[New Task]</Text> [Commands] [?]
				</Text>
			</Box>
			<Box flexGrow={1}>
				<Box
					width={sidebarWidth}
					flexDirection="column"
					paddingX={1}
					borderStyle="single"
					borderTop={false}
					borderBottom={false}
					borderLeft={false}
					borderColor="gray"
				>
					<Text bold dimColor>
						PROJECTS
					</Text>
					{state.projects.map((project) => (
						<Text key={project.id} inverse={project.id === projectId}>
							● {project.name}
						</Text>
					))}
					<Text> </Text>
					<Text bold dimColor>
						AGENTS
					</Text>
					{projectTasks.map((task) => (
						<Box key={task.id} flexDirection="column">
							<Text
								color={statusColor(task.status)}
								inverse={task.id === taskId}
							>
								{statusIcon(task.status)} {task.title}
							</Text>
							{state.agents
								.filter(
									(agent) =>
										agent.taskId === task.id && agent.kind === "subagent",
								)
								.map((agent) => (
									<Text key={agent.id}>
										{" "}
										└─ {statusIcon(agent.status)} {agent.name}
									</Text>
								))}
						</Box>
					))}
					<Text> </Text>
					<Text bold dimColor>
						PROCESSES
					</Text>
					{state.processes
						.filter((process) => process.projectId === projectId)
						.map((process) => (
							<Text key={process.id}>
								{process.status === "running" ? "●" : "○"} {process.name}
							</Text>
						))}
				</Box>
				<Box flexDirection="column" flexGrow={1} paddingX={1}>
					<Box>
						{tabIds.map((id) => (
							<Text key={id} inverse={id === activeTab}>
								[
								{id === "overview"
									? "Overview"
									: (state.tasks.find((task) => task.id === id)?.title ??
										"Agent")}
								{state.events.some(
									(event) => event.taskId === id && event.sequence > 0,
								)
									? " ●"
									: ""}
								]{" "}
							</Text>
						))}
					</Box>
					{activeTab === "overview" ? (
						<Overview
							project={state.projects.find(
								(project) => project.id === projectId,
							)}
							tasks={projectTasks}
							processes={state.processes.filter(
								(process) => process.projectId === projectId,
							)}
							approvals={state.approvals.filter(
								(approval) => approval.projectId === projectId,
							)}
							status={projectId ? state.projectStatus[projectId] : undefined}
						/>
					) : (
						<Box flexDirection="column" flexGrow={1}>
							<Text bold>{activeTask?.title ?? "Task"}</Text>
							<Text dimColor>
								{activeTask?.status} ·{" "}
								{activeAgent?.reasoningLevel ?? "default"} ·{" "}
								{activeTask?.branch ?? "read-only"}
							</Text>
							{state.approvals
								.filter(
									(approval) =>
										approval.taskId === taskId && approval.status === "pending",
								)
								.map((approval) => (
									<Box
										key={approval.id}
										borderStyle="round"
										borderColor="yellow"
									>
										<Text>
											Approval: {approval.scope} · {approval.resource} [Approve]
											[Reject]
										</Text>
									</Box>
								))}
							<Box flexDirection="column" flexGrow={1}>
								{visibleEvents.map((event) => (
									<EventBlock
										key={event.id}
										event={event}
										expanded={expanded.has(event.id)}
									/>
								))}
							</Box>
						</Box>
					)}
				</Box>
			</Box>
			<Box
				paddingX={1}
				borderStyle="single"
				borderLeft={false}
				borderRight={false}
			>
				<Text color={composerFocused ? "cyan" : "white"}>
					{composer || "Message…"}
				</Text>
				<Box flexGrow={1} />
				<Text>
					[Deep ▾] [Permissions ▾]{" "}
					{activeTask?.status === "running" ? "[Stop]" : "[Continue]"} [Open
					Terminal] [Review Diff] [Send]
				</Text>
			</Box>
			<Box paddingX={1} justifyContent="space-between">
				<Text color={connected ? "green" : "red"}>
					{connected ? "● daemon connected" : "○ reconnecting"}
				</Text>
				<Text>{notice ?? "Ctrl-K commands · Ctrl-N new task · ? help"}</Text>
			</Box>
			{overlay !== "none" ? (
				<Overlay
					kind={overlay}
					projectId={projectId}
					taskDraft={taskDraft}
					taskField={taskField}
				/>
			) : null}
		</Box>
	);
}
function Overview(input: {
	project: Project | undefined;
	tasks: Task[];
	processes: ManagedProcess[];
	approvals: Approval[];
	status: ProjectSnapshot | undefined;
}): React.JSX.Element {
	return (
		<Box flexDirection="column" padding={1}>
			<Text bold>Project overview</Text>
			<Text>{input.project?.path ?? "No project selected"}</Text>
			<Text>
				{input.status
					? `${input.status.git.branch} · ${input.status.git.head.slice(0, 10)} · ${input.status.git.dirty ? "dirty" : "clean"} · ↑${input.status.git.ahead ?? "?"} ↓${input.status.git.behind ?? "?"}`
					: "Repository status unavailable"}
			</Text>
			<Text>
				{input.status?.worktrees.length ?? 0} worktrees ·{" "}
				{input.status?.overlaps.length ?? 0} overlap warnings · tmux{" "}
				{input.status?.tmuxAvailable ? "ready" : "unavailable"}
			</Text>
			<Text>
				{input.tasks.length} tasks ·{" "}
				{input.tasks.filter((task) => task.status === "completed").length}{" "}
				completed ·{" "}
				{input.tasks.filter((task) => task.status === "failed").length} failed
			</Text>
			<Text>
				{
					input.processes.filter((process) => process.status === "running")
						.length
				}{" "}
				healthy processes ·{" "}
				{
					input.approvals.filter((approval) => approval.status === "pending")
						.length
				}{" "}
				pending approvals
			</Text>
			<Text dimColor>
				Select an agent, process, approval, file, or diff with the mouse.
				Right-click rows for context actions.
			</Text>
		</Box>
	);
}
function Overlay(input: {
	kind: string;
	projectId: string | null;
	taskDraft: TaskDraft;
	taskField: number;
}): React.JSX.Element {
	const form = [
		"New Task",
		...newTaskFields.map(
			(...fieldEntry: [keyof TaskDraft, number]) =>
				`${fieldEntry[1] === input.taskField ? "▶" : " "} ${fieldEntry[0]}: ${String(input.taskDraft[fieldEntry[0]])}`,
		),
		`  writable: ${input.taskDraft.writable ? "yes" : "no"}  (Ctrl-Space toggles)`,
		"[Create Task]  [Cancel]",
	].join("\n");
	const content =
		input.kind === "palette"
			? "Commands\nNew Task · Open Terminal · Review Diff · Stop · Continue · Archive"
			: input.kind === "new-task"
				? form
				: input.kind === "context"
					? "Context menu\nOpen · Open Terminal · Review Diff · Archive"
					: "Help\nMouse: click rows/buttons, right-click menus, wheel hovered region, middle-click tabs\nKeyboard: Tab/Shift-Tab regions · j/k move · Enter activate · Ctrl-K commands · Ctrl-N task · Esc dismiss";
	return (
		<Box
			position="absolute"
			marginLeft={4}
			marginTop={3}
			width={70}
			borderStyle="round"
			borderColor="cyan"
			padding={1}
		>
			<Text>{content}</Text>
		</Box>
	);
}
function layoutRegions(input: {
	width: number;
	height: number;
	sidebarWidth: number;
	state: WorkspaceState;
	projectId: string | null;
	taskId: string | null;
	visibleEvents: DomainEvent[];
	overlay: string;
}): HitRegion[] {
	const regions: HitRegion[] = [
		{
			id: "new-task",
			x: Math.max(1, input.width - 25),
			y: 1,
			width: 10,
			height: 1,
			actions: ["activate"],
		},
		{
			id: "commands",
			x: Math.max(1, input.width - 14),
			y: 1,
			width: 10,
			height: 1,
			actions: ["activate"],
		},
		{
			id: "sidebar-resize",
			x: input.sidebarWidth,
			y: 2,
			width: 1,
			height: Math.max(1, input.height - 4),
			actions: ["drag"],
		},
		{
			id: "transcript",
			x: input.sidebarWidth + 1,
			y: 4,
			width: Math.max(1, input.width - input.sidebarWidth),
			height: Math.max(1, input.height - 7),
			actions: ["scroll"],
		},
		{
			id: "composer",
			x: 1,
			y: input.height - 2,
			width: Math.max(1, input.width - 35),
			height: 1,
			actions: ["focus", "activate"],
		},
		{
			id: "send",
			x: Math.max(1, input.width - 7),
			y: input.height - 2,
			width: 6,
			height: 1,
			actions: ["activate"],
		},
		{
			id: "review",
			x: Math.max(1, input.width - 21),
			y: input.height - 2,
			width: 13,
			height: 1,
			actions: ["activate"],
			...(input.taskId ? {} : { disabledReason: "Select a task" }),
		},
		{
			id: "open-terminal",
			x: Math.max(1, input.width - 37),
			y: input.height - 2,
			width: 15,
			height: 1,
			actions: ["activate"],
			...(input.projectId ? {} : { disabledReason: "Select a project" }),
		},
		{
			id:
				input.state.tasks.find((task) => task.id === input.taskId)?.status ===
				"running"
					? "stop"
					: "continue",
			x: Math.max(1, input.width - 49),
			y: input.height - 2,
			width: 11,
			height: 1,
			actions: ["activate"],
			...(input.taskId ? {} : { disabledReason: "Select a task" }),
		},
	];
	let row = 3;
	for (const project of input.state.projects)
		regions.push({
			id: `project:${project.id}`,
			x: 1,
			y: row++,
			width: input.sidebarWidth - 1,
			height: 1,
			actions: ["activate", "context"],
		});
	row += 2;
	const projectTasks = input.state.tasks.filter(
		(task) => task.projectId === input.projectId,
	);
	for (const task of projectTasks)
		regions.push({
			id: `task:${task.id}`,
			x: 1,
			y: row++,
			width: input.sidebarWidth - 1,
			height: 1,
			actions: ["activate", "context"],
		});
	row += 2;
	for (const process of input.state.processes.filter(
		(item) => item.projectId === input.projectId,
	))
		regions.push({
			id: `process:${process.id}`,
			x: 1,
			y: row++,
			width: input.sidebarWidth - 1,
			height: 1,
			actions: ["activate", "context"],
		});
	let tabX = input.sidebarWidth + 2;
	for (const tabId of ["overview", ...projectTasks.map((task) => task.id)]) {
		const tabWidth = Math.min(
			24,
			(tabId === "overview"
				? 8
				: (input.state.tasks.find((task) => task.id === tabId)?.title.length ??
					8)) + 4,
		);
		regions.push({
			id: `tab:${tabId}`,
			x: tabX,
			y: 2,
			width: tabWidth,
			height: 1,
			actions: ["activate", "close", "drag"],
		});
		tabX += tabWidth + 1;
	}
	let approvalRow = 5;
	for (const approval of input.state.approvals.filter(
		(item) => item.taskId === input.taskId && item.status === "pending",
	)) {
		regions.push({
			id: `approve:${approval.id}`,
			x: Math.max(input.sidebarWidth + 2, input.width - 22),
			y: approvalRow,
			width: 10,
			height: 1,
			actions: ["activate"],
		});
		regions.push({
			id: `reject:${approval.id}`,
			x: Math.max(input.sidebarWidth + 2, input.width - 11),
			y: approvalRow++,
			width: 9,
			height: 1,
			actions: ["activate"],
		});
	}
	let eventRow = 6 + approvalRow - 5;
	for (const event of input.visibleEvents)
		regions.push({
			id: `event:${event.id}`,
			x: input.sidebarWidth + 1,
			y: eventRow++,
			width: input.width - input.sidebarWidth - 1,
			height: 1,
			actions: ["activate", "context"],
		});
	if (input.overlay !== "none") {
		regions.push({
			id: "overlay",
			x: 4,
			y: 3,
			width: 70,
			height: input.overlay === "new-task" ? 17 : 8,
			actions: ["activate"],
			z: 10,
		});
		if (input.overlay === "new-task") {
			newTaskFields.forEach((...fieldEntry: [keyof TaskDraft, number]) =>
				regions.push({
					id: `newtask:field:${fieldEntry[1]}`,
					x: 6,
					y: 5 + fieldEntry[1],
					width: 66,
					height: 1,
					actions: ["activate"],
					z: 11,
				}),
			);
			regions.push({
				id: "newtask:writable",
				x: 6,
				y: 5 + newTaskFields.length,
				width: 40,
				height: 1,
				actions: ["activate"],
				z: 11,
			});
			regions.push({
				id: "newtask:submit",
				x: 6,
				y: 6 + newTaskFields.length,
				width: 15,
				height: 1,
				actions: ["activate"],
				z: 11,
			});
		}
	}
	return regions;
}
function statusIcon(status: string): string {
	return status === "running"
		? "●"
		: status === "completed"
			? "✓"
			: status === "failed"
				? "!"
				: status === "approval_required" || status === "review_required"
					? "◐"
					: "○";
}
function statusColor(status: string): "green" | "red" | "yellow" | "gray" {
	if (status === "running" || status === "completed") return "green";
	if (status === "failed") return "red";
	if (status.includes("required")) return "yellow";
	return "gray";
}
