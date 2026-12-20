import {
	BalloonScope,
	Block,
	BlockPreset,
	BlockType,
	ComicDoc,
	ItemMeta,
	ItemRef,
	Page,
	PageNumberStyle,
	Panel,
	StorytellerSettings,
	DEFAULT_FREE_FORMAT,
	FreeFormat,
	NoteReply,
	PageTemplate,
	SideNote,
} from "./types";
import { loadBlockImage } from "./images";

export function uid(): string {
	return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function meta(): ItemMeta {
	return { id: uid(), locked: false, revision: false, pinned: false, notes: [] };
}

export function findType(settings: StorytellerSettings, typeId: string): BlockType {
	return (
		settings.blockTypes.find((t) => t.id === typeId) ?? {
			id: typeId,
			name: typeId || "Unknown",
			color: "#888888",
			style: "description",
			numbered: false,
			defaultSpeaker: "",
			fixedSpeaker: false,
			defaultText: "",
		}
	);
}

export function newBlock(type: BlockType): Block {
	return { ...meta(), typeId: type.id, speaker: type.defaultSpeaker, modifier: "", text: type.defaultText };
}

export function blockFromPreset(preset: BlockPreset): Block {
	return { ...meta(), typeId: preset.typeId, speaker: preset.speaker, modifier: preset.modifier, text: preset.text };
}

export function presetFromBlock(block: Block, name: string): BlockPreset {
	return { id: uid(), name, typeId: block.typeId, speaker: block.speaker, modifier: block.modifier, text: block.text };
}

export function newPanel(settings: StorytellerSettings): Panel {
	const blocks = settings.newPanelBlocks
		.map((id) => settings.blockTypes.find((t) => t.id === id))
		.filter((t): t is BlockType => !!t)
		.map(newBlock);
	return { ...meta(), collapsed: false, blocks };
}

export function newPage(settings: StorytellerSettings): Page {
	const panels: Panel[] = [];
	for (let i = 0; i < Math.max(0, settings.newPagePanels); i++) panels.push(newPanel(settings));
	return { ...meta(), collapsed: false, panels };
}

/** A page with `count` panels, each with the usual new-panel blocks. */
export function newPanelsPage(settings: StorytellerSettings, count: number): Page {
	const panels: Panel[] = [];
	for (let i = 0; i < Math.max(0, Math.min(count, 50)); i++) panels.push(newPanel(settings));
	return { ...meta(), collapsed: false, panels };
}

/** A saved page layout: what "Save page as template" keeps (structure, block types, speakers and text). */
export function templateFromPage(page: Page, name: string): PageTemplate {
	const copy = cloneWithNewIds(page);
	const clean = (m: ItemMeta) => {
		m.revision = false;
		m.pinned = false;
		m.notes = [];
	};
	clean(copy);
	copy.collapsed = false;
	for (const panel of copy.panels) {
		clean(panel);
		panel.collapsed = false;
		for (const block of panel.blocks) {
			clean(block);
			delete block.image;
		}
	}
	return { id: uid(), name, page: copy };
}

/** A new page made from a template, with fresh ids. */
export function pageFromTemplate(template: PageTemplate): Page {
	return cloneWithNewIds(template.page);
}

/** A blank page (for a foreword or notes): not numbered, with one freestyle block to write in. */
export function newBlankPage(settings: StorytellerSettings): Page {
	const type = settings.blockTypes.find((t) => t.style === "freestyle") ?? settings.blockTypes.find((t) => t.style === "description") ?? findType(settings, "description");
	return { ...meta(), collapsed: false, blank: true, panels: [{ ...meta(), collapsed: false, blocks: [newBlock(type)] }] };
}

export function defaultByline(settings: StorytellerSettings): string {
	const d = new Date();
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${pad(d.getMonth() + 1)}.${pad(d.getDate())}.${String(d.getFullYear()).slice(2)} - by ${settings.authorName}`;
}

export function newDoc(settings: StorytellerSettings, title: string): ComicDoc {
	return { format: "storyteller-comic", version: 1, title, byline: defaultByline(settings), pages: [newPage(settings)] };
}

type Nested = ItemMeta & { panels?: Nested[]; blocks?: Nested[] };

/** Deep-copies an item and gives it (and every descendant) fresh ids. */
export function cloneWithNewIds<T extends ItemMeta>(item: T): T {
	const copy = JSON.parse(JSON.stringify(item)) as T;
	const reId = (o: Nested) => {
		o.id = uid();
		o.locked = false;
		o.notes = [];
		o.panels?.forEach(reId);
		o.blocks?.forEach(reId);
	};
	reId(copy);
	return copy;
}

// ---------------------------------------------------------------- loading files safely

type Loose = Record<string, unknown>;
const obj = (v: unknown): Loose => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Loose) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? (v as unknown[]) : []);
const str = (v: unknown, fallback: string): string => (typeof v === "string" ? v : fallback);
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);

function loadReply(v: unknown): NoteReply {
	const o = obj(v);
	return {
		id: str(o.id, uid()),
		text: str(o.text, ""),
		author: str(o.author, ""),
		created: typeof o.created === "number" ? o.created : Date.now(),
	};
}

function loadNote(v: unknown): SideNote {
	const o = obj(v);
	const note: SideNote = {
		id: str(o.id, uid()),
		text: str(o.text, ""),
		author: str(o.author, ""),
		created: typeof o.created === "number" ? o.created : Date.now(),
		resolved: !!o.resolved,
		replies: list(o.replies).map(loadReply),
	};
	const r = obj(o.range);
	const start = typeof r.start === "number" ? Math.max(0, Math.floor(r.start)) : -1;
	const end = typeof r.end === "number" ? Math.floor(r.end) : -1;
	if (start >= 0 && end >= start) note.range = { start, end };
	return note;
}

function loadMeta(o: Loose): ItemMeta {
	return {
		id: str(o.id, uid()),
		locked: !!o.locked,
		revision: !!o.revision,
		pinned: !!o.pinned,
		notes: list(o.notes).map(loadNote),
	};
}

function loadFormat(v: unknown): FreeFormat | undefined {
	if (v === undefined) return undefined;
	const o = obj(v);
	return {
		align: oneOf(o.align, ["left", "center", "right"] as const, DEFAULT_FREE_FORMAT.align),
		indent: !!o.indent,
		size: oneOf(o.size, ["small", "normal", "large"] as const, DEFAULT_FREE_FORMAT.size),
		box: !!o.box,
	};
}

function loadBlock(v: unknown): Block {
	const o = obj(v);
	const block: Block = {
		...loadMeta(o),
		typeId: str(o.typeId, "description"),
		speaker: str(o.speaker, ""),
		modifier: str(o.modifier, ""),
		text: str(o.text, ""),
	};
	const format = loadFormat(o.format);
	if (format) block.format = format;
	const image = loadBlockImage(o.image);
	if (image) block.image = image;
	return block;
}

/**
 * Loads a panel. Earlier drafts kept images as separate "image" blocks (caption as text) or in a
 * panel-wide list; both become an image on a block, so each block has at most one.
 */
function loadPanel(v: unknown): Panel {
	const o = obj(v);
	const panel: Panel = { ...loadMeta(o), collapsed: !!o.collapsed, blocks: [] };
	for (const raw of list(o.blocks)) {
		const block = loadBlock(raw);
		if (block.typeId !== "image") {
			panel.blocks.push(block);
			continue;
		}
		// Old image block: its caption becomes a description, carrying the image.
		if (!block.image && !block.text.trim() && !block.notes.length) continue;
		panel.blocks.push({ ...block, typeId: "description" });
	}
	for (const raw of list(o.images)) {
		const legacy = obj(raw);
		const image = loadBlockImage({ path: legacy.path, alt: legacy.alt });
		if (!image) continue;
		const free = panel.blocks.find((b) => !b.image);
		if (free) free.image = image;
		else panel.blocks.push({ ...meta(), typeId: "description", speaker: "", modifier: "", text: str(legacy.note, ""), image });
	}
	return panel;
}

export function loadPage(v: unknown): Page {
	const o = obj(v);
	const page: Page = { ...loadMeta(o), collapsed: !!o.collapsed, panels: list(o.panels).map(loadPanel) };
	if (o.blank) page.blank = true;
	if (o.spread) page.spread = true;
	return page;
}

/** Builds a clean document from parsed JSON, filling in anything missing so older or hand-edited files still load. */
export function normalizeDoc(raw: unknown, fallbackTitle: string): ComicDoc {
	const o = obj(raw);
	return {
		format: "storyteller-comic",
		version: 1,
		title: str(o.title, fallbackTitle),
		byline: str(o.byline, ""),
		pages: list(o.pages).map(loadPage),
	};
}

/** Walks every page, panel and block in reading order. */
export function* walk(doc: ComicDoc): Generator<ItemRef> {
	for (let pi = 0; pi < doc.pages.length; pi++) {
		const page = doc.pages[pi];
		yield { kind: "page", item: page, page, pageIndex: pi };
		for (let ni = 0; ni < page.panels.length; ni++) {
			const panel = page.panels[ni];
			yield { kind: "panel", item: panel, page, panel, pageIndex: pi, panelIndex: ni };
			for (let bi = 0; bi < panel.blocks.length; bi++) {
				const block = panel.blocks[bi];
				yield { kind: "block", item: block, page, panel, block, pageIndex: pi, panelIndex: ni, blockIndex: bi };
			}
		}
	}
}

export function findRef(doc: ComicDoc, id: string): ItemRef | null {
	for (const ref of walk(doc)) if (ref.item.id === id) return ref;
	return null;
}

/** An item is effectively locked if it, or any container above it, is locked. */
export function isLocked(ref: ItemRef): boolean {
	if (ref.page.locked) return true;
	if (ref.kind !== "page" && ref.panel?.locked) return true;
	return ref.item.locked;
}

const ONES = ["ZERO", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];

export function numberToWords(n: number): string {
	if (n < 20) return ONES[n];
	if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
	if (n < 1000) return ONES[Math.floor(n / 100)] + " HUNDRED" + (n % 100 ? " " + numberToWords(n % 100) : "");
	return String(n);
}

export function pageLabel(index: number, style: PageNumberStyle): string {
	return "PAGE " + (style === "words" ? numberToWords(index + 1) : String(index + 1));
}

/** How many printed pages a page stands for: none when blank, two for a spread. */
export function pageSpan(page: Page): number {
	return page.blank ? 0 : page.spread ? 2 : 1;
}

/** The printed page numbers of page `pi` (1-based, first and last; equal unless it's a spread), or null for a blank page. */
export function pageNumbers(doc: ComicDoc, pi: number): [number, number] | null {
	const page = doc.pages[pi];
	if (!page || page.blank) return null;
	let before = 0;
	for (let i = 0; i < pi; i++) before += pageSpan(doc.pages[i]);
	return [before + 1, before + pageSpan(page)];
}

/** The first printed page number of page `pi`, or null for a blank page. */
export function pageNumber(doc: ComicDoc, pi: number): number | null {
	return pageNumbers(doc, pi)?.[0] ?? null;
}

/** "4" or "4–5" (a spread), or null for a blank page. */
export function pageNumberText(doc: ComicDoc, pi: number): string | null {
	const n = pageNumbers(doc, pi);
	return n ? (n[0] === n[1] ? String(n[0]) : `${n[0]}\u2013${n[1]}`) : null;
}

/** Page `pi` as it's named in lists: "Page 4", "Pages 4–5" (a spread) or "Blank page". */
export function pageName(doc: ComicDoc, pi: number): string {
	const n = pageNumbers(doc, pi);
	return !n ? "Blank page" : n[0] === n[1] ? `Page ${n[0]}` : `Pages ${n[0]}\u2013${n[1]}`;
}

/** The heading of page `pi`: PAGE FOUR, PAGES FOUR–FIVE for a spread, or BLANK PAGE. */
export function pageHeading(doc: ComicDoc, pi: number, style: PageNumberStyle): string {
	const n = pageNumbers(doc, pi);
	if (!n) return "BLANK PAGE";
	if (n[0] === n[1]) return pageLabel(n[0] - 1, style);
	const num = (k: number) => (style === "words" ? numberToWords(k) : String(k));
	return `PAGES ${num(n[0])}\u2013${num(n[1])}`;
}

/** Printed pages in the issue: blank pages don't count, spreads count twice. */
export function printedPageCount(doc: ComicDoc): number {
	return doc.pages.reduce((n, p) => n + pageSpan(p), 0);
}

export function panelLabel(index: number): string {
	return "Panel " + (index + 1) + ":";
}

/** Balloon numbers per block id, recomputed from scratch so they always follow the current order. */
export function balloonNumbers(doc: ComicDoc, settings: StorytellerSettings, scope: BalloonScope): Map<string, number> {
	const out = new Map<string, number>();
	if (scope === "off") return out;
	for (const page of doc.pages) {
		let n = 0;
		for (const panel of page.panels) {
			if (scope === "panel") n = 0;
			for (const block of panel.blocks) {
				const type = findType(settings, block.typeId);
				if (type.style === "lettering" && type.numbered) out.set(block.id, ++n);
			}
		}
	}
	return out;
}

export function wordCount(text: string): number {
	const m = text.trim().match(/\S+/g);
	return m ? m.length : 0;
}

/** Words of lettering in a panel — handy for spotting overcrowded panels. */
export function panelLetteringWords(panel: Panel, settings: StorytellerSettings): number {
	let n = 0;
	for (const b of panel.blocks) if (findType(settings, b.typeId).style === "lettering") n += wordCount(b.text);
	return n;
}

/** All speaker names used in the document, most frequent first, for autocomplete. */
export function collectSpeakers(doc: ComicDoc): string[] {
	const counts = new Map<string, number>();
	for (const ref of walk(doc)) {
		if (ref.kind !== "block") continue;
		const s = (ref.item as Block).speaker.trim().toUpperCase();
		if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
	}
	return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

/** "Page 3 › Panel 2 › Dialogue" style location string. */
export function describeRef(ref: ItemRef, settings: StorytellerSettings, doc?: ComicDoc): string {
	const parts = [doc ? pageName(doc, ref.pageIndex) : `Page ${ref.pageIndex + 1}`];
	if (ref.panelIndex !== undefined) parts.push(`Panel ${ref.panelIndex + 1}`);
	if (ref.block) {
		const type = findType(settings, ref.block.typeId);
		const who = type.style === "lettering" && ref.block.speaker ? ` (${ref.block.speaker})` : "";
		parts.push(type.name + who);
	}
	return parts.join(" › ");
}

/** A freestyle block's layout, filled in with defaults. */
export function freeFormat(block: Block): FreeFormat {
	return { ...DEFAULT_FREE_FORMAT, ...(block.format ?? {}) };
}
