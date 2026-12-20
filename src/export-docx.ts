import {
	CommentRangeEnd,
	CommentRangeStart,
	CommentReference,
	Document,
	HighlightColor as DocxHighlight,
	ICommentOptions,
	ImageRun,
	Packer,
	Paragraph,
	ParagraphChild,
	AlignmentType,
	BorderStyle,
	Tab,
	TextRun,
	UnderlineType,
} from "docx";
import { cutSegments, linksToText } from "./format";
import { balloonNumbers, findType, freeFormat, pageHeading, panelLabel } from "./doc";
import { Block, ComicDoc, HighlightColor, ItemMeta, SideNote, StorytellerSettings } from "./types";
import { fileName, fitImage, ImageType, panelsWithImages } from "./images";

export interface ExportImage {
	data: Uint8Array;
	type: ImageType;
	width: number;
	height: number;
}

export type ImageLoader = (path: string) => Promise<ExportImage>;

/*
 * Layout follows Greg Pak's comic script template:
 * - every paragraph uses the ACTION style: 12pt Courier, 12pt space before, single spaced
 * - DIALOGUE paragraphs hang at 2": "1. CHARACTER (off):<tab>Line of dialogue"
 * - title, PAGE and "Panel N:" labels are bold; the first panel description runs on after "Panel N:"
 * - 0.75" margins on US Letter, hard page break before each new comic page
 */
const SIZE = 24; // half-points: 12pt
const TWO_INCHES = 2880; // twips

const HIGHLIGHT_MAP: Record<HighlightColor, (typeof DocxHighlight)[keyof typeof DocxHighlight]> = {
	yellow: DocxHighlight.YELLOW,
	green: DocxHighlight.GREEN,
	blue: DocxHighlight.CYAN,
	pink: DocxHighlight.MAGENTA,
	orange: DocxHighlight.DARK_YELLOW,
};

interface RunStyle {
	/** Half-points; defaults to 12pt. */
	size?: number;
	bold?: boolean;
	italics?: boolean;
	underline?: boolean;
	highlight?: HighlightColor | null;
}

export async function exportDocx(doc: ComicDoc, settings: StorytellerSettings, loadImage?: ImageLoader): Promise<ArrayBuffer> {
	// Reference images never go in the script itself: optionally, they follow it as an appendix.
	const referenced = settings.exportReferences ? panelsWithImages(doc) : [];
	const images = new Map<string, ExportImage>();
	for (const { blocks } of referenced) for (const { image } of blocks) {
		if (!image || images.has(image.path)) continue;
		if (!loadImage) throw new Error("Image export needs a vault image loader.");
		images.set(image.path, await loadImage(image.path));
	}
	const comments: ICommentOptions[] = [];
	const balloons = balloonNumbers(doc, settings, settings.balloonScope);
	const hl = (c: HighlightColor | null | undefined) => (settings.exportHighlights && c ? HIGHLIGHT_MAP[c] : undefined);

	const run = (text: string, style: RunStyle = {}) =>
		new TextRun({
			text,
			size: style.size ?? SIZE,
			bold: style.bold,
			italics: style.italics,
			underline: style.underline ? { type: UnderlineType.SINGLE } : undefined,
			highlight: hl(style.highlight),
		});

	/** Adds a note to the file's comment list and returns its id. Replies follow the comment, each under its author's name. */
	const addComment = (note: SideNote): number => {
		const id = comments.length;
		const author = note.author || settings.authorName;
		const lines = (text: string) => linksToText(text).split("\n").map((line) => new Paragraph({ children: [new TextRun(line)] }));
		comments.push({
			id,
			author,
			initials: author.slice(0, 2).toUpperCase(),
			date: new Date(note.created),
			children: [
				...lines(note.text),
				...note.replies.flatMap((r) => [
					new Paragraph({ spacing: { before: 120 }, children: [new TextRun({ text: (r.author || settings.authorName) + ":", bold: true })] }),
					...lines(r.text),
				]),
			],
		});
		return id;
	};

	/** Unresolved comments on some of a block's words, which wrap just those words in Word. */
	const wordNotes = (item: ItemMeta): SideNote[] => (settings.exportComments ? item.notes.filter((n) => n.range && !n.resolved) : []);

	/**
	 * Turns ***bold italic***, **bold**, *italic*, __underline__ and ==highlight== (and line breaks) into runs,
	 * with Word comments around the words they were made on.
	 */
	const inlineRuns = (text: string, base: RunStyle = {}, notes: SideNote[] = []): ParagraphChild[] => {
		const out: ParagraphChild[] = [];
		const clamp = (n: number) => Math.min(n, text.length);
		const marks = notes.map((n) => ({ id: addComment(n), start: clamp(n.range!.start), end: clamp(n.range!.end) }));
		const done = new Set<number>();
		const at = (pos: number) => {
			if (done.has(pos)) return;
			done.add(pos);
			const close = (m: (typeof marks)[number]) => out.push(new CommentRangeEnd(m.id), new TextRun({ children: [new CommentReference(m.id)] }));
			for (const m of marks) if (m.end === pos && m.start < pos) close(m);
			for (const m of marks) if (m.start === pos) out.push(new CommentRangeStart(m.id));
			for (const m of marks) if (m.start === pos && m.end === pos) close(m);
		};
		for (const { seg, from } of cutSegments(text, marks)) {
			at(from);
			if (seg.marker) continue;
			const style: RunStyle = {
				size: base.size,
				bold: base.bold || seg.bold,
				italics: base.italics || seg.italic,
				underline: seg.underline,
				highlight: seg.highlight,
			};
			seg.text.split("\n").forEach((line, i) => {
				if (i > 0) out.push(new TextRun({ break: 1, size: base.size ?? SIZE }));
				if (line) out.push(run(line, style));
			});
		}
		at(text.length);
		return out;
	};

	/** Adds a red [REVISE] marker and wraps the runs in a Word comment per unresolved note on the whole item. */
	const decorate = (item: ItemMeta, runs: ParagraphChild[]): ParagraphChild[] => {
		let out = runs;
		if (settings.exportRevisionMarks && item.revision) {
			out = [new TextRun({ text: "[REVISE] ", size: SIZE, bold: true, color: "C00000" }), ...out];
		}
		if (!settings.exportComments) return out;
		for (const note of item.notes) {
			if (note.resolved || note.range) continue;
			const id = addComment(note);
			out = [new CommentRangeStart(id), ...out, new CommentRangeEnd(id), new TextRun({ children: [new CommentReference(id)] })];
		}
		return out;
	};

	const action = (children: ParagraphChild[], pageBreakBefore = false) => new Paragraph({ style: "ACTION", pageBreakBefore, children });

	const lettering = (block: Block): Paragraph => {
		const type = findType(settings, block.typeId);
		const n = balloons.get(block.id);
		const speaker = (type.fixedSpeaker ? type.defaultSpeaker || type.name : block.speaker || type.defaultSpeaker || type.name).toUpperCase();
		const mod = block.modifier.trim() ? ` (${block.modifier.trim()})` : "";
		const label = `${n !== undefined ? n + ". " : ""}${speaker}${mod}:`;
		return new Paragraph({
			style: "DIALOGUE",
			children: decorate(block, [
				run(label),
				new TextRun({ children: [new Tab()], size: SIZE }),
				...inlineRuns(block.text, {}, wordNotes(block)),
			]),
		});
	};

	/** Freestyle: the block's own alignment, indent, size and optional box. */
	const freestyle = (block: Block): Paragraph => {
		const f = freeFormat(block);
		const size = f.size === "small" ? 20 : f.size === "large" ? 32 : SIZE;
		const edge = { style: BorderStyle.SINGLE, size: 6, color: "auto", space: 6 };
		return new Paragraph({
			style: "ACTION",
			alignment: f.align === "center" ? AlignmentType.CENTER : f.align === "right" ? AlignmentType.RIGHT : AlignmentType.LEFT,
			indent: f.indent ? { left: TWO_INCHES } : undefined,
			border: f.box ? { top: edge, bottom: edge, left: edge, right: edge } : undefined,
			children: decorate(block, inlineRuns(block.text, { size }, wordNotes(block))),
		});
	};

	const body: Paragraph[] = [];
	body.push(action([run(doc.title.toUpperCase(), { bold: true })]));
	if (doc.byline.trim()) body.push(action([run(doc.byline.trim())]));

	doc.pages.forEach((page, pi) => {
		// A blank page (foreword, notes) has no heading and no panel labels; an empty line still carries its comments and page break.
		body.push(
			action(decorate(page, page.blank ? [] : [run(pageHeading(doc, pi, settings.pageNumberStyle), { bold: true })]), settings.exportPageBreaks && pi > 0)
		);

		page.panels.forEach((panel, ni) => {
			const blocks = [...panel.blocks];
			const label = run(panelLabel(ni) + "  ", { bold: true });
			// The first description runs on after "Panel N:", as in the template.
			const first = blocks[0] && findType(settings, blocks[0].typeId).style === "description" ? blocks.shift()! : null;
			if (page.blank) {
				if (first && (first.text.trim() || first.notes.length || first.revision)) body.push(action(decorate(panel, decorate(first, inlineRuns(first.text, {}, wordNotes(first))))));
				else if (panel.notes.length || panel.revision) body.push(action(decorate(panel, [])));
			} else if (first) {
				body.push(action(decorate(panel, [label, ...decorate(first, inlineRuns(first.text, {}, wordNotes(first)))])));
			} else {
				body.push(action(decorate(panel, [label])));
			}
			for (const block of blocks) {
				const style = findType(settings, block.typeId).style;
				if (style === "lettering") body.push(lettering(block));
				else if (style === "freestyle") {
					if (block.text.trim() || block.notes.length || block.revision) body.push(freestyle(block));
				} else if (block.text.trim() || block.notes.length || block.revision) {
					body.push(action(decorate(block, inlineRuns(block.text, {}, wordNotes(block)))));
				}
			}
		});
	});

	if (referenced.length) {
		body.push(action([run("VISUAL REFERENCES", { bold: true })], true));
		for (const { blocks, pageIndex, panelIndex } of referenced) {
			body.push(action([run(doc.pages[pageIndex].blank ? pageHeading(doc, pageIndex, settings.pageNumberStyle) : `${pageHeading(doc, pageIndex, settings.pageNumberStyle)}, ${panelLabel(panelIndex).replace(/:$/, "")}`, { bold: true })]));
			for (const block of blocks) {
				const ref = block.image!;
				const image = images.get(ref.path)!;
				const alt = ref.alt || fileName(ref.path);
				const children: ParagraphChild[] = [
					new ImageRun({
						type: image.type,
						data: image.data,
						transformation: fitImage(image.width, image.height),
						altText: { title: alt, description: alt, name: ref.path },
					}),
				];
				// The line it belongs to, so the artist knows what it's for.
				if (block.text.trim()) children.push(new TextRun({ break: 1 }), ...inlineRuns(block.text, { italics: true }));
				body.push(action(children));
			}
		}
	}

	const file = new Document({
		creator: settings.authorName,
		title: doc.title,
		comments: { children: comments },
		styles: {
			default: { document: { run: { font: settings.exportFont, size: SIZE } } },
			paragraphStyles: [
				{
					id: "ACTION",
					name: "ACTION",
					basedOn: "Normal",
					quickFormat: true,
					run: { font: settings.exportFont, size: SIZE },
					paragraph: { spacing: { before: 240, after: 0 } },
				},
				{
					id: "DIALOGUE",
					name: "DIALOGUE",
					basedOn: "ACTION",
					quickFormat: true,
					paragraph: { indent: { left: TWO_INCHES, hanging: TWO_INCHES } },
				},
			],
		},
		sections: [
			{
				properties: {
					page: {
						size: { width: 12240, height: 15840 },
						margin: { top: 1080, bottom: 1080, left: 1080, right: 1080, header: 720, footer: 720 },
					},
				},
				children: body,
			},
		],
	});
	return Packer.toArrayBuffer(file);
}
