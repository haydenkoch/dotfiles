import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parse } from "smol-toml";
import { z } from "zod";

const ProcessDefinitionSchema = z.object({
	command: z.string(),
	cwd: z.string().optional(),
	restart: z.enum(["never", "on-failure", "always"]).default("never"),
	env: z.record(z.string(), z.string()).default({}),
});
const ProfileSchema = z.object({
	provider: z.string(),
	model: z.string(),
	reasoning: z.string().default("medium"),
	permissions: z.string().default("Safe"),
	mode: z.string().default("code"),
	writable: z.boolean().default(true),
});
export const ConfigSchema = z.object({
	database_path: z.string(),
	socket_path: z.string(),
	log_path: z.string(),
	log_level: z
		.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"])
		.default("info"),
	pi_config_path: z.string(),
	default_project: z.string().optional(),
	default_model_profile: z.string().default("Deep"),
	default_permission_profile: z.string().default("Safe"),
	worktree_root: z.string(),
	tmux: z
		.object({
			prefix: z.string().default("piw"),
			mouse: z.boolean().default(true),
		})
		.default({ prefix: "piw", mouse: true }),
	theme: z
		.object({
			accent: z.string().default("cyan"),
			danger: z.string().default("red"),
			muted: z.string().default("gray"),
		})
		.default({ accent: "cyan", danger: "red", muted: "gray" }),
	mouse: z
		.object({
			enabled: z.boolean().default(true),
			motion: z.boolean().default(true),
			drag_resize: z.boolean().default(true),
			middle_click_close: z.boolean().default(true),
		})
		.default({
			enabled: true,
			motion: true,
			drag_resize: true,
			middle_click_close: true,
		}),
	keybindings: z.record(z.string(), z.string()).default({}),
	process: z.record(z.string(), ProcessDefinitionSchema).default({}),
	profile: z.record(z.string(), ProfileSchema).default({}),
	project: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
});
export type WorkspaceConfig = z.infer<typeof ConfigSchema>;

export function configPath(): string {
	return path.join(
		process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"),
		"pi-workspace",
		"config.toml",
	);
}
export function defaultConfig(): WorkspaceConfig {
	const state =
		process.env.XDG_STATE_HOME ?? path.join(os.homedir(), ".local", "state");
	const runtime =
		process.env.XDG_RUNTIME_DIR ??
		path.join(os.tmpdir(), `pi-workspace-${process.getuid?.() ?? "user"}`);
	return ConfigSchema.parse({
		database_path: path.join(state, "pi-workspace", "workspace.db"),
		socket_path: path.join(runtime, "daemon.sock"),
		log_path: path.join(state, "pi-workspace", "daemon.log"),
		log_level: "info",
		pi_config_path: path.join(os.homedir(), ".pi", "agent"),
		worktree_root: path.join(
			os.homedir(),
			".local",
			"share",
			"pi-workspace",
			"worktrees",
		),
		profile: {
			Fast: {
				provider: "openai",
				model: "gpt-5.4-mini",
				reasoning: "low",
				permissions: "Safe",
				mode: "code",
				writable: true,
			},
			Deep: {
				provider: "openai",
				model: "gpt-5.4",
				reasoning: "high",
				permissions: "Safe",
				mode: "code",
				writable: true,
			},
			Reviewer: {
				provider: "anthropic",
				model: "claude-sonnet-4-6",
				reasoning: "high",
				permissions: "Read Only",
				mode: "review",
				writable: false,
			},
			Local: {
				provider: "llama.cpp",
				model: "default",
				reasoning: "off",
				permissions: "Safe",
				mode: "code",
				writable: true,
			},
		},
	});
}
export function loadConfig(file = configPath()): WorkspaceConfig {
	const defaults = defaultConfig();
	if (!fs.existsSync(file)) return defaults;
	let raw: unknown;
	try {
		raw = parse(fs.readFileSync(file, "utf8"));
	} catch (error) {
		throw new Error(`Cannot parse config: ${file}`, { cause: error });
	}
	return normalizeConfig(
		ConfigSchema.parse(
			deepMerge({
				base: defaults as unknown as Record<string, unknown>,
				override: raw as Record<string, unknown>,
			}),
		),
	);
}
export function validateConfigText(
	text: string,
):
	| { valid: true; config: WorkspaceConfig }
	| { valid: false; errors: string[] } {
	try {
		return {
			valid: true,
			config: normalizeConfig(
				ConfigSchema.parse(
					deepMerge({
						base: defaultConfig() as unknown as Record<string, unknown>,
						override: parse(text) as Record<string, unknown>,
					}),
				),
			),
		};
	} catch (error) {
		return {
			valid: false,
			errors:
				error instanceof z.ZodError
					? error.issues.map(
							(issue) => `${issue.path.join(".")}: ${issue.message}`,
						)
					: [String(error)],
		};
	}
}
function normalizeConfig(config: WorkspaceConfig): WorkspaceConfig {
	const expand = (value: string) =>
		value === "~"
			? os.homedir()
			: value.startsWith("~/")
				? path.join(os.homedir(), value.slice(2))
				: value;
	return {
		...config,
		database_path: expand(config.database_path),
		socket_path: expand(config.socket_path),
		log_path: expand(config.log_path),
		pi_config_path: expand(config.pi_config_path),
		worktree_root: expand(config.worktree_root),
	};
}
function deepMerge(input: {
	base: Record<string, unknown>;
	override: Record<string, unknown>;
}): Record<string, unknown> {
	const merged = { ...input.base };
	for (const [key, value] of Object.entries(input.override)) {
		const current = merged[key];
		merged[key] =
			isRecord(current) && isRecord(value)
				? deepMerge({ base: current, override: value })
				: value;
	}
	return merged;
}
function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
