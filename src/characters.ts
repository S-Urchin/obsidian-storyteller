/*
 * Characters: who speaks in an issue, renaming a speaker throughout it, and the project's
 * character bible (a Markdown note with a "## NAME" heading per character).
 * Pure functions, so they can be tested without Obsidian.
 */

import { findType, pageNumbers, wordCount } from "./doc";
import { Block, ComicDoc, StorytellerSettings } from "./types";

export interface CharacterStats {
	/** Upper-case speaker name. */
	name: string;
	balloons: number;
	words: number;
	/** Printed page numbers (blank pages left out; a spread counts as both its pages), in order, each once. */
	pages: number[];
	/** Block ids of every line they speak, in reading order. */
	blocks: string[];
}

/** The speaker's name as matched: trimmed and upper-case. */
export function speakerKey(name: string): string {
	return name.trim().toUpperCase();
}

/** Blocks that name a character: lettering blocks whose speaker is typed, not fixed (CAPTION, SFX). */
function characterBlock(block: Block, settings: StorytellerSettings): boolean {
	const type = findType(settings, block.typeId);
	return type.style === "lettering" && !type.fixedSpeaker && !!speakerKey(block.speaker);
}

/** Everyone who speaks in the issue, most lines first. */
export function characterStats(doc: ComicDoc, settings: StorytellerSettings): CharacterStats[] {
	const out = new Map<string, CharacterStats>();
	doc.pages.forEach((page, pi) => {
		const nums = pageNumbers(doc, pi);
		for (const panel of page.panels) {
			for (const block of panel.blocks) {
				if (!characterBlock(block, settings)) continue;
				const name = speakerKey(block.speaker);
				const c = out.get(name) ?? { name, balloons: 0, words: 0, pages: [], blocks: [] };
				c.balloons++;
				c.words += wordCount(block.text);
				c.blocks.push(block.id);
				if (nums) for (let n = nums[0]; n <= nums[1]; n++) if (!c.pages.includes(n)) c.pages.push(n);
				out.set(name, c);
			}
		}
	});
	return [...out.values()].sort((a, b) => b.balloons - a.balloons || a.name.localeCompare(b.name));
}

/** "1–3, 5, 8" from sorted page numbers. */
export function pageRanges(pages: number[]): string {
	const parts: string[] = [];
	for (let i = 0; i < pages.length; i++) {
		let j = i;
		while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
		parts.push(j > i ? `${pages[i]}–${pages[j]}` : String(pages[i]));
		i = j;
	}
	return parts.join(", ");
}

/** Renames a speaker on every block of this issue (not other issues). Returns how many blocks changed. */
export function renameSpeaker(doc: ComicDoc, settings: StorytellerSettings, from: string, to: string): number {
	const old = speakerKey(from);
	const name = speakerKey(to);
	if (!old || !name || old === name) return 0;
	let n = 0;
	for (const page of doc.pages) {
		for (const panel of page.panels) {
			for (const block of panel.blocks) {
				if (characterBlock(block, settings) && speakerKey(block.speaker) === old) {
					block.speaker = name;
					n++;
				}
			}
		}
	}
	return n;
}

// ---------------------------------------------------------------- the character bible

export interface BibleEntry {
	name: string;
	/** The text under the heading, trimmed. */
	description: string;
}

/** Reads a bible note: each "## NAME" heading is a character, the text under it their description. */
export function parseBible(markdown: string): BibleEntry[] {
	const out: BibleEntry[] = [];
	let current: { name: string; lines: string[] } | null = null;
	const flush = () => {
		if (current) out.push({ name: current.name, description: current.lines.join("\n").trim() });
	};
	for (const line of markdown.split(/\r?\n/)) {
		const m = /^##\s+(.+?)\s*#*\s*$/.exec(line);
		if (m && !line.startsWith("###")) {
			flush();
			current = { name: speakerKey(m[1]), lines: [] };
		} else if (/^#\s/.test(line)) {
			flush();
			current = null;
		} else if (current) {
			current.lines.push(line);
		}
	}
	flush();
	return out.filter((e) => e.name);
}

/** A new bible note's text. */
export function newBible(projectName: string): string {
	return `# ${projectName.trim() || "Untitled"}: characters\n\nOne heading per character. The heading is the name as it's written in the script; the text under it is shown in the character list.\n`;
}

/** Adds headings for characters the note doesn't have yet. */
export function addToBible(markdown: string, names: string[]): string {
	const have = new Set(parseBible(markdown).map((e) => e.name));
	const add = [...new Set(names.map(speakerKey))].filter((n) => n && !have.has(n));
	if (!add.length) return markdown;
	const base = markdown.replace(/\s*$/, "");
	return base + (base ? "\n\n" : "") + add.map((n) => `## ${n}\n\n`).join("").replace(/\n+$/, "\n");
}
