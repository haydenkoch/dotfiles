import { execa } from "execa";

export interface TmuxPane {
	sessionId: string;
	sessionName: string;
	windowId: string;
	windowName: string;
	paneId: string;
	panePid: number;
	dead: boolean;
	deadStatus: number | null;
	command: string;
	path: string;
	title: string;
}
export function safeTmuxName(value: string): string {
	const safe = value
		.replace(/[^a-zA-Z0-9_-]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 64);
	return safe || "piw";
}
export function createSessionArgs(input: {
	session: string;
	window: string;
	cwd: string;
	command: string;
}): string[] {
	return [
		"new-session",
		"-d",
		"-s",
		safeTmuxName(input.session),
		"-n",
		safeTmuxName(input.window),
		"-c",
		input.cwd,
		"-P",
		"-F",
		"#{pane_id}",
		input.command,
	];
}
export function splitWindowArgs(input: {
	target: string;
	cwd: string;
	command: string;
	horizontal?: boolean;
}): string[] {
	return [
		"split-window",
		input.horizontal ? "-h" : "-v",
		"-d",
		"-t",
		input.target,
		"-c",
		input.cwd,
		"-P",
		"-F",
		"#{pane_id}",
		input.command,
	];
}
async function tmux(input: {
	args: string[];
	reject?: boolean;
}): Promise<{ stdout: string; stderr: string; exitCode: number }> {
	const result = await execa("tmux", input.args, {
		reject: input.reject ?? true,
	});
	return {
		stdout: result.stdout,
		stderr: result.stderr,
		exitCode: result.exitCode ?? 0,
	};
}
export async function available(): Promise<boolean> {
	try {
		return (await tmux({ args: ["-V"], reject: false })).exitCode === 0;
	} catch {
		return false;
	}
}
export async function createSession(input: {
	session: string;
	window: string;
	cwd: string;
	command: string;
}): Promise<{ session: string; paneId: string }> {
	const name = safeTmuxName(input.session);
	const result = await tmux({
		args: createSessionArgs({ ...input, session: name }),
	});
	return { session: name, paneId: result.stdout.trim() };
}
export async function createWindow(input: {
	session: string;
	window: string;
	cwd: string;
	command: string;
}): Promise<string> {
	const result = await tmux({
		args: [
			"new-window",
			"-d",
			"-t",
			input.session,
			"-n",
			safeTmuxName(input.window),
			"-c",
			input.cwd,
			"-P",
			"-F",
			"#{pane_id}",
			input.command,
		],
	});
	return result.stdout.trim();
}
export async function listPanes(): Promise<TmuxPane[]> {
	const separator = "\u001f";
	const format = [
		"#{session_id}",
		"#{session_name}",
		"#{window_id}",
		"#{window_name}",
		"#{pane_id}",
		"#{pane_pid}",
		"#{pane_dead}",
		"#{pane_dead_status}",
		"#{pane_current_command}",
		"#{pane_current_path}",
		"#{pane_title}",
	].join(separator);
	let result: { stdout: string; stderr: string; exitCode: number };
	try {
		result = await tmux({
			args: ["list-panes", "-a", "-F", format],
			reject: false,
		});
	} catch {
		return [];
	}
	if (result.exitCode !== 0) return [];
	return result.stdout
		.split("\n")
		.filter(Boolean)
		.map((line) => {
			const [
				sessionId = "",
				sessionName = "",
				windowId = "",
				windowName = "",
				paneId = "",
				panePid = "0",
				dead = "0",
				deadStatus = "",
				command = "",
				currentPath = "",
				title = "",
			] = line.split(separator);
			return {
				sessionId,
				sessionName,
				windowId,
				windowName,
				paneId,
				panePid: Number(panePid),
				dead: dead === "1",
				deadStatus: deadStatus ? Number(deadStatus) : null,
				command,
				path: currentPath,
				title,
			};
		});
}
export async function hasSession(name: string): Promise<boolean> {
	return (
		(await tmux({ args: ["has-session", "-t", name], reject: false }))
			.exitCode === 0
	);
}
export async function captureOutput(input: {
	paneId: string;
	lines?: number;
}): Promise<string> {
	const lines = Math.min(Math.max(input.lines ?? 500, 1), 5000);
	return (
		await tmux({
			args: ["capture-pane", "-p", "-J", "-t", input.paneId, "-S", `-${lines}`],
		})
	).stdout;
}
export async function stopPane(paneId: string): Promise<void> {
	const result = await tmux({
		args: ["send-keys", "-t", paneId, "C-c"],
		reject: false,
	});
	if (result.exitCode !== 0)
		throw new Error(`Cannot stop pane ${paneId}: ${result.stderr}`);
}
export async function killPane(paneId: string): Promise<void> {
	await tmux({ args: ["kill-pane", "-t", paneId] });
}
export async function respawnPane(input: {
	paneId: string;
	cwd: string;
	command: string;
}): Promise<void> {
	await tmux({
		args: [
			"respawn-pane",
			"-k",
			"-t",
			input.paneId,
			"-c",
			input.cwd,
			input.command,
		],
	});
}
export async function focusTarget(input: {
	session: string;
	paneId: string;
}): Promise<{ command: string; args: string[] }> {
	if (process.env.TMUX) {
		await tmux({ args: ["switch-client", "-t", input.session] });
		await tmux({ args: ["select-pane", "-t", input.paneId] });
		return { command: "tmux", args: ["switch-client", "-t", input.session] };
	}
	return {
		command: "tmux",
		args: [
			"attach-session",
			"-t",
			input.session,
			";",
			"select-pane",
			"-t",
			input.paneId,
		],
	};
}
export async function configureSessionMouse(input: {
	session: string;
	enabled: boolean;
}): Promise<void> {
	await tmux({
		args: [
			"set-option",
			"-t",
			input.session,
			"mouse",
			input.enabled ? "on" : "off",
		],
	});
}
