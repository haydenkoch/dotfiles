#!/usr/bin/env node
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const result = spawnSync(
	path.join(root, "node_modules", ".bin", "tsx"),
	[path.join(root, "apps", "cli", "src", "main.ts"), ...process.argv.slice(2)],
	{ stdio: "inherit", cwd: process.cwd() },
);
process.exit(result.status ?? 1);
