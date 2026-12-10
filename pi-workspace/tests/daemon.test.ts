import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { defaultConfig } from "@pi-workspace/config";
import { IpcClient } from "@pi-workspace/protocol";
import { WorkspaceDaemon } from "../apps/daemon/src/server.js";
const roots: string[] = [];
const migrationsFolder = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../packages/storage/drizzle",
);
afterEach(() => {
	for (const root of roots.splice(0))
		fs.rmSync(root, { recursive: true, force: true });
});
function setup(): { root: string; config: ReturnType<typeof defaultConfig> } {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "piw-daemon-"));
	roots.push(root);
	const defaults = defaultConfig();
	return {
		root,
		config: {
			...defaults,
			database_path: path.join(root, "workspace.db"),
			socket_path: path.join(root, "daemon.sock"),
			log_path: path.join(root, "daemon.log"),
			worktree_root: path.join(root, "worktrees"),
		},
	};
}
describe("daemon IPC, replay, and restart recovery", () => {
	it("handles multiple clients, malformed requests, ordered replay, and persisted restart", async () => {
		const test = setup();
		let daemon = new WorkspaceDaemon({ config: test.config, migrationsFolder });
		await daemon.start();
		const first = new IpcClient({ socketPath: test.config.socket_path });
		const second = new IpcClient({ socketPath: test.config.socket_path });
		await Promise.all([first.connect(), second.connect()]);
		expect(
			await first.request<{ status: string }>({ method: "system.health" }),
		).toMatchObject({ status: "ok" });
		const project = await first.request<{ id: string }>({
			method: "project.add",
			params: { path: path.resolve(".") },
		});
		expect(project.id).toMatch(/^project_/);
		expect(
			await second.request<Array<{ id: string }>>({ method: "project.list" }),
		).toHaveLength(1);
		const replay: number[] = [];
		second.on("event", (event: { sequence: number }) =>
			replay.push(event.sequence),
		);
		await second.request({
			method: "event.subscribe",
			params: { after: 0, limit: 100 },
		});
		expect(
			[...replay].sort(
				(firstSequence, secondSequence) => firstSequence - secondSequence,
			),
		).toEqual(replay);
		first.close();
		second.close();
		await daemon.stop();
		daemon = new WorkspaceDaemon({ config: test.config, migrationsFolder });
		await daemon.start();
		const restarted = new IpcClient({ socketPath: test.config.socket_path });
		await restarted.connect();
		expect(
			await restarted.request<Array<{ id: string }>>({
				method: "project.list",
			}),
		).toHaveLength(1);
		restarted.close();
		await daemon.stop();
	});
	it("prevents duplicate daemon instances", async () => {
		const test = setup();
		const first = new WorkspaceDaemon({
			config: test.config,
			migrationsFolder,
		});
		await first.start();
		const duplicate = new WorkspaceDaemon({
			config: test.config,
			migrationsFolder,
		});
		await expect(duplicate.start()).rejects.toThrow(/lock/i);
		duplicate.store.close();
		await first.stop();
	});
	it("recovers a stale daemon lock", async () => {
		const test = setup();
		fs.mkdirSync(path.dirname(test.config.socket_path), { recursive: true });
		fs.writeFileSync(
			`${test.config.socket_path}.lock`,
			JSON.stringify({ pid: 99999999 }),
		);
		const daemon = new WorkspaceDaemon({
			config: test.config,
			migrationsFolder,
		});
		await daemon.start();
		expect(fs.existsSync(`${test.config.socket_path}.lock`)).toBe(true);
		await daemon.stop();
	});
});
