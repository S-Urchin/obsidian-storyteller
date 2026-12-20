/*
 * Find and replace across an issue's block text. Matches are found in the text as it reads
 * (formatting markers left out) and replaced through the Rich model, so formatting survives:
 * the new words take the style of the first character they replace.
 * Pure functions, so they can be tested without Obsidian.
 */

import { findType } from "./doc";
import { rawToPlain, serialize, toRich } from "./format";
import { Block, ComicDoc, NoteRange, StorytellerSettings } from "./types";
import { speakerKey } from "./characters";

/** Which blocks to search: all, lettering (dialogue, captions…), descriptions and freestyle, or one character's lines. */
export type FindScope = "all" | "lettering" | "description" | "speaker";

export interface FindOptions {
	matchCase: boolean;
	wholeWord: boolean;
	scope: FindScope;
	/** For scope "speaker". */
	speaker?: string;
}

/** A match in a block's text, as offsets into its plain (marker-free) text. */
export interface Match {
	blockId: string;
	from: number;
	to: number;
}

function inScope(block: Block, settings: StorytellerSettings, opts: FindOptions): boolean {
	const type = findType(settings, block.typeId);
	switch (opts.scope) {
		case "lettering":
			return type.style === "lettering";
		case "description":
			return type.style !== "lettering";
		case "speaker":
			return type.style === "lettering" && !type.fixedSpeaker && speakerKey(block.speaker) === speakerKey(opts.speaker ?? "");
		default:
			return true;
	}
}

/** The search as a regular expression, or null for an empty query. */
export function findPattern(query: string, opts: Pick<FindOptions, "matchCase" | "wholeWord">): RegExp | null {
	if (!query) return null;
	const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	const body = opts.wholeWord ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped;
	return new RegExp(body, "gu" + (opts.matchCase ? "" : "i"));
}

/** Every match in the issue, in reading order. */
export function findMatches(doc: ComicDoc, settings: StorytellerSettings, query: string, opts: FindOptions): Match[] {
	const re = findPattern(query, opts);
	if (!re) return [];
	const out: Match[] = [];
	for (const page of doc.pages) {
		for (const panel of page.panels) {
			for (const block of panel.blocks) {
				if (!block.text || !inScope(block, settings, opts)) continue;
				const text = toRich(block.text).text;
				re.lastIndex = 0;
				for (let m = re.exec(text); m; m = re.exec(text)) {
					if (!m[0].length) {
						re.lastIndex++;
						continue;
					}
					out.push({ blockId: block.id, from: m.index, to: m.index + m[0].length });
				}
			}
		}
	}
	return out;
}

/** Raw offsets (markers included) of a plain range, for selecting it in the editor. */
export function rawRange(raw: string, from: number, to: number): { from: number; to: number } {
	const rich = toRich(raw);
	const a = rich.at[Math.min(from, rich.text.length)];
	const b = to > from ? rich.at[to - 1] + 1 : a;
	return { from: a, to: b };
}

/** Replaces plain ranges (no overlaps) in a block's raw text, keeping the formatting around them. */
export function replaceRanges(raw: string, ranges: { from: number; to: number }[], replacement: string): string {
	const rich = toRich(raw);
	let text = rich.text;
	let styles = rich.styles.slice();
	for (const r of [...ranges].sort((a, b) => b.from - a.from)) {
		const style = styles[r.from] ?? styles[r.from - 1];
		// One style per UTF-16 unit (not per code point), to line up with the text.
		const add = Array.from({ length: replacement.length }, () => style ?? { bold: false, italic: false, underline: false, highlight: null });
		text = text.slice(0, r.from) + replacement + text.slice(r.to);
		styles = [...styles.slice(0, r.from), ...add, ...styles.slice(r.to)];
	}
	return serialize(text, styles);
}

/** Replaces matches in a block and keeps its word comments on their words. Returns false if nothing changed. */
export function replaceInBlock(block: Block, ranges: { from: number; to: number }[], replacement: string): boolean {
	const next = replaceRanges(block.text, ranges, replacement);
	if (next === block.text) return false;
	// Comments move in the text as it reads, by exactly the replaced stretches, then back to raw offsets.
	const before = toRich(block.text);
	const after = toRich(next);
	const sorted = [...ranges].sort((a, b) => a.from - b.from);
	const shift = (p: number): number => {
		let delta = 0;
		for (const r of sorted) {
			if (r.to <= p) delta += replacement.length - (r.to - r.from);
			else if (r.from < p) return r.from + delta + replacement.length; // inside a replaced stretch: to its end
			else break;
		}
		return p + delta;
	};
	const toRaw = (p: number, end: boolean) => (end ? (p > 0 ? after.at[p - 1] + 1 : after.at[0]) : after.at[Math.min(p, after.text.length)]);
	const map = (r: NoteRange): NoteRange => {
		const s0 = rawToPlain(before, r.start);
		const e0 = rawToPlain(before, r.end);
		const s1 = Math.min(shift(s0), after.text.length);
		const e1 = Math.max(s1, Math.min(shift(e0), after.text.length));
		const start = toRaw(s1, false);
		return { start, end: e1 > s1 ? toRaw(e1, true) : start };
	};
	for (const n of block.notes) if (n.range) n.range = map(n.range);
	block.text = next;
	return true;
}
