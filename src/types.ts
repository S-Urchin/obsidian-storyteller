/** Highlight colours available for ==marked== text. */
export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "orange";

export const HIGHLIGHT_COLORS: HighlightColor[] = ["yellow", "green", "blue", "pink", "orange"];

/** The characters of a block's text a comment is attached to, like a Word comment on selected words. */
export interface NoteRange {
	/** Offsets into the block's raw text (markers included); start === end once the words are deleted. */
	start: number;
	end: number;
}

/** An answer in a comment's thread. */
export interface NoteReply {
	id: string;
	text: string;
	author: string;
	created: number;
}

export interface SideNote {
	id: string;
	text: string;
	author: string;
	created: number;
	resolved: boolean;
	replies: NoteReply[];
	/** Blocks only: set when the comment is on some of the words rather than the whole item. */
	range?: NoteRange;
}

/** State shared by pages, panels and blocks. */
export interface ItemMeta {
	id: string;
	locked: boolean;
	revision: boolean;
	pinned: boolean;
	notes: SideNote[];
}

/**
 * How a block type is laid out in the editor and in the Word export.
 * - description: full-width prose (panel descriptions, scene directions)
 * - lettering: "1. SPEAKER (modifier):<tab>text" — dialogue, captions, SFX, thoughts
 * - freestyle: anything at all, laid out by the block's own format (align, indent, size, box)
 */
export type BlockStyle = "description" | "lettering" | "freestyle";

/**
 * A reference image on a block (sketch, character sheet, photo). It's shown as a thumbnail in
 * a column left of the paper, never in the script text, so the page stays what Word prints.
 */
export interface BlockImage {
	/** Full vault-relative attachment path, not a system path or resource URL. */
	path: string;
	alt: string;
	/** Folded to a small chip in the image column. */
	hidden: boolean;
}

/** Whole-block layout for freestyle blocks. */
export interface FreeFormat {
	align: "left" | "center" | "right";
	/** Start at the dialogue column (2") instead of the margin. */
	indent: boolean;
	size: "small" | "normal" | "large";
	/** Draw a border around the block. */
	box: boolean;
}

export const DEFAULT_FREE_FORMAT: FreeFormat = { align: "left", indent: false, size: "normal", box: false };

export interface BlockType {
	id: string;
	name: string;
	color: string;
	style: BlockStyle;
	/** Lettering blocks only: counts toward the balloon number (1., 2., ...). */
	numbered: boolean;
	/** Lettering blocks only: speaker pre-filled when the block is created, e.g. "CAPTION" or "SFX". */
	defaultSpeaker: string;
	/** Lettering blocks only: if true the speaker is fixed to defaultSpeaker and hidden from editing. */
	fixedSpeaker: boolean;
	/** Text pre-filled when the block is created. */
	defaultText: string;
}

/** A saved block with content, reusable from the palette. */
export interface BlockPreset {
	id: string;
	name: string;
	typeId: string;
	speaker: string;
	modifier: string;
	text: string;
}

/** A user-defined group in the block palette. Items are "type:<id>" or "preset:<id>". */
export interface PaletteSection {
	id: string;
	name: string;
	collapsed: boolean;
	items: string[];
}

export interface Block extends ItemMeta {
	typeId: string;
	speaker: string;
	modifier: string;
	text: string;
	/** Freestyle blocks only. */
	format?: FreeFormat;
	/** At most one reference image per block. */
	image?: BlockImage;
}

export interface Panel extends ItemMeta {
	collapsed: boolean;
	blocks: Block[];
}

export interface Page extends ItemMeta {
	collapsed: boolean;
	/** A page without a number or panel labels (foreword, afterword, notes); later pages are numbered as if it weren't there. */
	blank?: boolean;
	/** A double-page spread: one page in the script, two printed page numbers (PAGES FOUR–FIVE). */
	spread?: boolean;
	panels: Panel[];
}

/** A page layout saved from the script, added from the palette's Page types. */
export interface PageTemplate {
	id: string;
	name: string;
	page: Page;
}

export interface ComicDoc {
	format: "storyteller-comic";
	version: 1;
	title: string;
	/** Line under the title, e.g. "10.11.26 - by Your Name - you@example.com". */
	byline: string;
	pages: Page[];
}

export type ItemKind = "page" | "panel" | "block";

export interface ItemRef {
	kind: ItemKind;
	item: Page | Panel | Block;
	page: Page;
	panel?: Panel;
	block?: Block;
	pageIndex: number;
	panelIndex?: number;
	blockIndex?: number;
}

/**
 * A series of comic scripts kept together, like a Longform project: its issues live in one
 * vault folder, are numbered in reading order, and export their Word files to one place.
 */
export interface ComicProject {
	id: string;
	name: string;
	/** Vault folder new issues are created in ("" for the vault root). */
	folder: string;
	/** Where this project's .docx files go (vault folder or full path on the computer); null uses the export folders from settings. */
	exportFolder: string | null;
	/** Issue files (vault paths) in reading order: issue N is issues[N - 1]. A file belongs to at most one project. */
	issues: string[];
	/** Named dividers in the issue list (Act I, Act II…); `before` is the index of the issue each one sits above. */
	dividers?: ProjectDivider[];
	/** The character bible: a Markdown note in the vault, made when first needed. */
	bible?: string;
}

export interface ProjectDivider {
	id: string;
	name: string;
	before: number;
}

export type PaperMode = "auto" | "light" | "dark";
export type PageNumberStyle = "digits" | "words";
export type BalloonScope = "page" | "panel" | "off";

export interface StorytellerSettings {
	/** Bumped when saved settings need migrating. */
	schema: number;
	blockTypes: BlockType[];
	presets: BlockPreset[];
	paletteSections: PaletteSection[];
	/** Starred palette items ("type:id" / "preset:id"), shown in each panel's quick-add row in palette order. */
	quickAdd: string[];
	/** Palette column width in px; wide enough and blocks become editable in place. */
	paletteWidth: number;
	/** Pages panel shown as a slim rail of page numbers. */
	pageNavCollapsed: boolean;
	/** Block type ids added to every new panel. */
	newPanelBlocks: string[];
	/** Number of panels added to a new page. */
	newPagePanels: number;
	fontFamily: string;
	fontSize: number;
	/** Paper colours: follow Obsidian's theme, or always light / always dark. */
	paperMode: PaperMode;
	/** Size of the paper on screen, 1 = 100%. Doesn't change the export. */
	zoom: number;
	/** Saved page layouts, shown under Page types in the palette. */
	pageTemplates: PageTemplate[];
	/** Panels on the last "n-panel page" made. */
	lastPanelCount: number;
	/** Ask what to do before deleting a block with a character's name on it. */
	askBeforeSpeakerDelete: boolean;
	animations: boolean;
	pageNumberStyle: PageNumberStyle;
	balloonScope: BalloonScope;
	authorName: string;
	exportComments: boolean;
	exportRevisionMarks: boolean;
	exportHighlights: boolean;
	/** Adds a "Visual references" appendix with the blocks' images after the script. */
	exportReferences: boolean;
	exportPageBreaks: boolean;
	exportFont: string;
	/** Where .docx files can go: vault folders, full paths on the computer, or "" for next to the script. */
	exportFolders: string[];
	/** Export folder chosen last time, listed first in the picker; null until one is picked. */
	lastExportFolder: string | null;
	/** Vault folders new scripts can be created in; empty means the current folder. */
	scriptFolders: string[];
	lastScriptFolder: string | null;
	openAfterExport: boolean;
	projects: ComicProject[];
	/** Project shown in the Projects tab. */
	activeProject: string | null;
}
