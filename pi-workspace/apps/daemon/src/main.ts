#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WorkspaceDaemon } from "./server.js";

const packageRoot = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../../..",
);
const migrationsFolder =
	process.env.PI_WORKSPACE_MIGRATIONS ??
	path.join(packageRoot, "packages", "storage", "drizzle");
const daemon = new WorkspaceDaemon({ migrationsFolder });
for (const signal of ["SIGINT", "SIGTERM"] as const)
	process.on(signal, () => void daemon.stop().finally(() => process.exit(0)));
process.on("uncaughtException", (error) => {
	process.stderr.write(`${String(error)}\n`);
	void daemon.stop().finally(() => process.exit(1));
});
process.on("unhandledRejection", (error) => {
	process.stderr.write(`${String(error)}\n`);
	void daemon.stop().finally(() => process.exit(1));
});
await daemon.start();
