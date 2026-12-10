import { describe, expect, it } from "vitest";
import {
	createSessionArgs,
	safeTmuxName,
	splitWindowArgs,
} from "@pi-workspace/tmux-adapter";
describe("tmux command construction", () => {
	it("uses stable pane-id output and argument arrays", () => {
		const args = createSessionArgs({
			session: "Project name!",
			window: "Dev server",
			cwd: "/tmp/a b",
			command: "pnpm dev",
		});
		expect(args).toContain("#{pane_id}");
		expect(args).toContain("Project-name");
		expect(args).toContain("/tmp/a b");
		expect(args.at(-1)).toBe("pnpm dev");
	});
	it("constructs deterministic split commands", () => {
		expect(
			splitWindowArgs({
				target: "%12",
				cwd: "/repo",
				command: "pnpm test",
				horizontal: true,
			}),
		).toEqual([
			"split-window",
			"-h",
			"-d",
			"-t",
			"%12",
			"-c",
			"/repo",
			"-P",
			"-F",
			"#{pane_id}",
			"pnpm test",
		]);
	});
	it("sanitizes unsafe names", () => {
		expect(safeTmuxName("../../ My Project")).toBe("My-Project");
	});
});
