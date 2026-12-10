export type MouseKind = "press" | "release" | "move" | "wheel";
export interface MouseEvent {
	kind: MouseKind;
	button: "left" | "middle" | "right" | "none" | "wheel_up" | "wheel_down";
	x: number;
	y: number;
	shift: boolean;
	alt: boolean;
	ctrl: boolean;
	rawCode: number;
}
export interface KeyEvent {
	kind: "key";
	input: string;
}
export type TerminalInput = MouseEvent | KeyEvent;
export type UiAction =
	| { type: "activate"; id: string; double: boolean }
	| { type: "context_menu"; id: string; x: number; y: number }
	| { type: "close"; id: string }
	| { type: "scroll"; id: string; delta: number; horizontal: boolean }
	| { type: "drag"; id: string; dx: number; dy: number }
	| { type: "dismiss" }
	| { type: "focus"; id: string };
export interface HitRegion {
	id: string;
	x: number;
	y: number;
	width: number;
	height: number;
	actions: Array<
		"activate" | "context" | "close" | "scroll" | "drag" | "focus"
	>;
	disabledReason?: string;
	z?: number;
}

export class TerminalInputParser {
	private buffer = "";
	push(chunk: Buffer | string): TerminalInput[] {
		this.buffer += chunk.toString("utf8");
		const events: TerminalInput[] = [];
		const pattern = new RegExp(
			`${String.fromCodePoint(27)}\\[<(\\d+);(\\d+);(\\d+)([Mm])`,
		);
		let match = pattern.exec(this.buffer);
		while (match) {
			if (match.index > 0) {
				const text = this.buffer.slice(0, match.index);
				if (text) events.push({ kind: "key", input: text });
			}
			const [sequence, codeText, xText, yText, terminator] = match;
			this.buffer = this.buffer.slice(match.index + sequence.length);
			const code = Number(codeText);
			const x = Number(xText);
			const y = Number(yText);
			if (!Number.isFinite(code) || x < 1 || y < 1) continue;
			events.push(decodeMouse({ code, x, y, released: terminator === "m" }));
			match = pattern.exec(this.buffer);
		}
		if (!this.buffer.includes("\u001b[<") && this.buffer.length) {
			events.push({ kind: "key", input: this.buffer });
			this.buffer = "";
		}
		if (this.buffer.length > 1024) this.buffer = "";
		return events;
	}
}
function decodeMouse(input: {
	code: number;
	x: number;
	y: number;
	released: boolean;
}): MouseEvent {
	const base = input.code & 3;
	const wheel = (input.code & 64) !== 0;
	const motion = (input.code & 32) !== 0;
	let button: MouseEvent["button"] = "none";
	if (wheel) button = base === 0 ? "wheel_up" : "wheel_down";
	else if (base === 0) button = "left";
	else if (base === 1) button = "middle";
	else if (base === 2) button = "right";
	const kind: MouseKind = wheel
		? "wheel"
		: input.released
			? "release"
			: motion
				? "move"
				: "press";
	return {
		kind,
		button,
		x: input.x,
		y: input.y,
		shift: (input.code & 4) !== 0,
		alt: (input.code & 8) !== 0,
		ctrl: (input.code & 16) !== 0,
		rawCode: input.code,
	};
}
export function hitTest(input: {
	regions: HitRegion[];
	x: number;
	y: number;
}): HitRegion | undefined {
	return input.regions
		.filter(
			(region) =>
				input.x >= region.x &&
				input.x < region.x + region.width &&
				input.y >= region.y &&
				input.y < region.y + region.height,
		)
		.sort((...regions: [HitRegion, HitRegion]) => (regions[1].z ?? 0) - (regions[0].z ?? 0))[0];
}
export class InteractionRouter {
	private pressed: {
		region: HitRegion;
		x: number;
		y: number;
		at: number;
	} | null = null;
	private lastClick: { id: string; at: number } | null = null;
	route(input: {
		event: MouseEvent;
		regions: HitRegion[];
		now?: number;
	}): UiAction | null {
		const timestamp = input.now ?? Date.now();
		const region = hitTest({
			regions: input.regions,
			x: input.event.x,
			y: input.event.y,
		});
		if (input.event.kind === "wheel") {
			const scrollRegion = region?.actions.includes("scroll")
				? region
				: input.regions
						.filter((candidate) => candidate.actions.includes("scroll"))
						.find((candidate) =>
							hitTest({
								regions: [candidate],
								x: input.event.x,
								y: input.event.y,
							}),
						);
			return scrollRegion
				? {
						type: "scroll",
						id: scrollRegion.id,
						delta: input.event.button === "wheel_up" ? -3 : 3,
						horizontal: input.event.shift,
					}
				: null;
		}
		if (input.event.kind === "press") {
			if (!region) {
				this.pressed = null;
				return { type: "dismiss" };
			}
			if (region.disabledReason) return null;
			if (input.event.button === "right" && region.actions.includes("context"))
				return {
					type: "context_menu",
					id: region.id,
					x: input.event.x,
					y: input.event.y,
				};
			if (input.event.button === "middle" && region.actions.includes("close"))
				return { type: "close", id: region.id };
			this.pressed = {
				region,
				x: input.event.x,
				y: input.event.y,
				at: timestamp,
			};
			return region.actions.includes("focus")
				? { type: "focus", id: region.id }
				: null;
		}
		if (
			input.event.kind === "move" &&
			this.pressed?.region.actions.includes("drag")
		)
			return {
				type: "drag",
				id: this.pressed.region.id,
				dx: input.event.x - this.pressed.x,
				dy: input.event.y - this.pressed.y,
			};
		if (input.event.kind === "release" && this.pressed) {
			const press = this.pressed;
			this.pressed = null;
			const moved =
				Math.abs(input.event.x - press.x) + Math.abs(input.event.y - press.y);
			if (
				moved > 1 ||
				region?.id !== press.region.id ||
				!press.region.actions.includes("activate")
			)
				return null;
			const double =
				this.lastClick?.id === press.region.id &&
				timestamp - this.lastClick.at <= 400;
			this.lastClick = { id: press.region.id, at: timestamp };
			return { type: "activate", id: press.region.id, double };
		}
		return null;
	}
}
export interface Tab {
	id: string;
	title: string;
	unread: boolean;
	closable: boolean;
}
export function reorderTab(input: {
	tabs: Tab[];
	id: string;
	toIndex: number;
}): Tab[] {
	const tabs = [...input.tabs];
	const from = tabs.findIndex((tab) => tab.id === input.id);
	if (from < 0) return tabs;
	const [tab] = tabs.splice(from, 1);
	if (tab)
		tabs.splice(Math.max(0, Math.min(input.toIndex, tabs.length)), 0, tab);
	return tabs;
}
export function toggleBlock(input: {
	expanded: ReadonlySet<string>;
	id: string;
}): Set<string> {
	const next = new Set(input.expanded);
	if (next.has(input.id)) next.delete(input.id);
	else next.add(input.id);
	return next;
}
export const mouseEnableSequence = "\u001b[?1002h\u001b[?1006h";
export const mouseDisableSequence = "\u001b[?1006l\u001b[?1002l";
