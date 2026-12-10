import { describe, expect, it } from "vitest";
import {
	hitTest,
	InteractionRouter,
	reorderTab,
	TerminalInputParser,
	toggleBlock,
	type HitRegion,
} from "@pi-workspace/ui-model";
const regions: HitRegion[] = [
	{
		id: "sidebar",
		x: 1,
		y: 1,
		width: 20,
		height: 20,
		actions: ["activate", "context", "scroll"],
	},
	{
		id: "content",
		x: 21,
		y: 1,
		width: 80,
		height: 20,
		actions: ["activate", "scroll"],
	},
	{
		id: "tab:a",
		x: 21,
		y: 1,
		width: 10,
		height: 1,
		actions: ["activate", "close"],
		z: 2,
	},
	{
		id: "modal",
		x: 30,
		y: 5,
		width: 20,
		height: 8,
		actions: ["activate"],
		z: 10,
	},
];
describe("terminal mouse parsing", () => {
	it("parses fragmented SGR press release wheel and modifiers", () => {
		const parser = new TerminalInputParser();
		expect(parser.push("\u001b[<0;1")).toEqual([]);
		expect(parser.push("2;3M")[0]).toMatchObject({
			kind: "press",
			button: "left",
			x: 12,
			y: 3,
		});
		expect(parser.push("\u001b[<0;12;3m")[0]).toMatchObject({
			kind: "release",
		});
		expect(parser.push("\u001b[<68;8;9M")[0]).toMatchObject({
			kind: "wheel",
			button: "wheel_up",
			shift: true,
		});
	});
});
describe("hit regions and semantic routing", () => {
	it("selects highest z region and handles outside modal dismissal", () => {
		expect(hitTest({ regions, x: 31, y: 6 })?.id).toBe("modal");
		const action = new InteractionRouter().route({
			event: {
				kind: "press",
				button: "left",
				x: 120,
				y: 30,
				shift: false,
				alt: false,
				ctrl: false,
				rawCode: 0,
			},
			regions,
		});
		expect(action).toEqual({ type: "dismiss" });
	});
	it("scrolls the region under the pointer and supports horizontal shift-wheel", () => {
		const router = new InteractionRouter();
		expect(
			router.route({
				event: {
					kind: "wheel",
					button: "wheel_down",
					x: 10,
					y: 10,
					shift: false,
					alt: false,
					ctrl: false,
					rawCode: 65,
				},
				regions,
			}),
		).toEqual({ type: "scroll", id: "sidebar", delta: 3, horizontal: false });
		expect(
			router.route({
				event: {
					kind: "wheel",
					button: "wheel_up",
					x: 50,
					y: 10,
					shift: true,
					alt: false,
					ctrl: false,
					rawCode: 68,
				},
				regions,
			}),
		).toEqual({ type: "scroll", id: "content", delta: -3, horizontal: true });
	});
	it("opens context menus and middle-click closes tabs", () => {
		const router = new InteractionRouter();
		expect(
			router.route({
				event: {
					kind: "press",
					button: "right",
					x: 5,
					y: 5,
					shift: false,
					alt: false,
					ctrl: false,
					rawCode: 2,
				},
				regions,
			}),
		).toMatchObject({ type: "context_menu", id: "sidebar" });
		expect(
			router.route({
				event: {
					kind: "press",
					button: "middle",
					x: 25,
					y: 1,
					shift: false,
					alt: false,
					ctrl: false,
					rawCode: 1,
				},
				regions,
			}),
		).toEqual({ type: "close", id: "tab:a" });
	});
	it("prevents text-selection drags from activating and detects double click", () => {
		const router = new InteractionRouter();
		const press = {
			kind: "press",
			button: "left",
			x: 5,
			y: 5,
			shift: false,
			alt: false,
			ctrl: false,
			rawCode: 0,
		} as const;
		router.route({ event: press, regions, now: 100 });
		expect(
			router.route({
				event: { ...press, kind: "release", x: 12 },
				regions,
				now: 120,
			}),
		).toBeNull();
		router.route({ event: press, regions, now: 200 });
		expect(
			router.route({ event: { ...press, kind: "release" }, regions, now: 220 }),
		).toMatchObject({ type: "activate", double: false });
		router.route({ event: press, regions, now: 300 });
		expect(
			router.route({ event: { ...press, kind: "release" }, regions, now: 320 }),
		).toMatchObject({ type: "activate", double: true });
	});
});
describe("tabs and blocks", () => {
	it("reorders tabs and toggles block expansion", () => {
		const tabs = [
			{ id: "a", title: "A", unread: false, closable: true },
			{ id: "b", title: "B", unread: true, closable: true },
		];
		expect(
			reorderTab({ tabs, id: "b", toIndex: 0 }).map((tab) => tab.id),
		).toEqual(["b", "a"]);
		const expanded = toggleBlock({ expanded: new Set<string>(), id: "event" });
		expect(expanded.has("event")).toBe(true);
		expect(toggleBlock({ expanded, id: "event" }).has("event")).toBe(false);
	});
});
