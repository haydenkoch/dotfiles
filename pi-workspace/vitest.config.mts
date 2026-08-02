import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
	test: { include: ["tests/**/*.test.ts"], testTimeout: 20_000 },
	resolve: {
		alias: {
			"@pi-workspace/core": `${root}packages/core/src/index.ts`,
			"@pi-workspace/protocol": `${root}packages/protocol/src/index.ts`,
			"@pi-workspace/config": `${root}packages/config/src/index.ts`,
			"@pi-workspace/storage": `${root}packages/storage/src/index.ts`,
			"@pi-workspace/git-adapter": `${root}packages/git-adapter/src/index.ts`,
			"@pi-workspace/tmux-adapter": `${root}packages/tmux-adapter/src/index.ts`,
			"@pi-workspace/pi-adapter": `${root}packages/pi-adapter/src/index.ts`,
			"@pi-workspace/permissions": `${root}packages/permissions/src/index.ts`,
			"@pi-workspace/ui-model": `${root}packages/ui-model/src/index.ts`,
		},
	},
});
