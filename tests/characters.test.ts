import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS } from "../src/defaults";
import { findType, newBlankPage, newBlock, newDoc, newPage } from "../src/doc";
import { addToBible, characterStats, newBible, pageRanges, parseBible, renameSpeaker } from "../src/characters";
import { ComicDoc } from "../src/types";

const settings = { ...DEFAULT_SETTINGS, newPanelBlocks: ["description"] };

const line = (doc: ComicDoc, pi: number, typeId: string, speaker: string, text: string) => {
	const b = newBlock(findType(settings, typeId));
	if (speaker) b.speaker = speaker;
	b.text = text;
	doc.pages[pi].panels[0].blocks.push(b);
	return b;
};

const script = () => {
	const doc = newDoc(settings, "Issue");
	doc.pages.unshift(newBlankPage(settings));
	doc.pages.push(newPage(settings), newPage(settings));
	line(doc, 1, "dialogue", "maya", "Where is everyone?");
	line(doc, 1, "dialogue", "Cole ", "Gone.");
	line(doc, 2, "dialogue", "MAYA", "Then we go.");
	line(doc, 3, "thought", "Maya", "Too quiet.");
	line(doc, 3, "caption", "", "Later.");
	return doc;
};

test("character list counts lines, words and printed pages, without captions", () => {
	const stats = characterStats(script(), settings);
	assert.deepEqual(stats.map((c) => c.name), ["MAYA", "COLE"]);
	const maya = stats[0];
	assert.equal(maya.balloons, 3);
	assert.equal(maya.words, 8);
	// The blank page isn't numbered: page index 1 is PAGE ONE.
	assert.deepEqual(maya.pages, [1, 2, 3]);
	assert.equal(maya.blocks.length, 3);
});

test("page ranges read like a book index", () => {
	assert.equal(pageRanges([1, 2, 3, 5, 8, 9]), "1–3, 5, 8–9");
	assert.equal(pageRanges([]), "");
});

test("renaming a character changes only their lines in this issue", () => {
	const doc = script();
	assert.equal(renameSpeaker(doc, settings, "Maya", "Maya Chen"), 3);
	const names = characterStats(doc, settings).map((c) => c.name);
	assert.deepEqual(names, ["MAYA CHEN", "COLE"]);
	assert.equal(renameSpeaker(doc, settings, "nobody", "X"), 0);
	assert.equal(renameSpeaker(doc, settings, "COLE", " cole "), 0);
});

test("the bible note is read by its ## headings", () => {
	const md = "# Book: characters\n\nIntro text.\n\n## Maya\nA courier.\n\nLikes rain.\n\n### Notes\nsub\n\n## DETECTIVE COLE ##\nTired.\n";
	assert.deepEqual(parseBible(md), [
		{ name: "MAYA", description: "A courier.\n\nLikes rain.\n\n### Notes\nsub" },
		{ name: "DETECTIVE COLE", description: "Tired." },
	]);
});

test("adding to the bible skips characters it already has", () => {
	const md = newBible("Book") + "\n## MAYA\nA courier.\n";
	const next = addToBible(md, ["maya", "Cole", "COLE"]);
	assert.deepEqual(parseBible(next).map((e) => e.name), ["MAYA", "COLE"]);
	assert.ok(next.startsWith(md.trimEnd()));
	assert.equal(addToBible(next, ["Maya"]), next);
});

test("renaming leaves captions, SFX and other speakers alone, and can merge two names", () => {
	const doc = newDoc(settings, "Issue");
	const cap = line(doc, 0, "caption", "MAYA", "Meanwhile.");
	const sfx = line(doc, 0, "sfx", "MAYA", "BANG");
	const cole = line(doc, 0, "dialogue", "COLE", "Hi.");
	const maya = line(doc, 0, "dialogue", "  maya  ", "Hello.");
	assert.equal(renameSpeaker(doc, settings, "maya", "cole"), 1);
	assert.equal(maya.speaker, "COLE");
	assert.equal(cap.speaker, "MAYA");
	assert.equal(sfx.speaker, "MAYA");
	assert.equal(cole.speaker, "COLE");
	assert.deepEqual(characterStats(doc, settings).map((c) => [c.name, c.balloons]), [["COLE", 2]]);
	// Empty names do nothing.
	assert.equal(renameSpeaker(doc, settings, "", "X"), 0);
	assert.equal(renameSpeaker(doc, settings, "COLE", "   "), 0);
});

test("characters on a spread and an issue of only blank pages", () => {
	const doc = newDoc(settings, "Issue");
	doc.pages.push(newPage(settings));
	doc.pages[0].spread = true;
	line(doc, 0, "dialogue", "MAYA", "Look.");
	line(doc, 1, "dialogue", "MAYA", "There.");
	// The spread is PAGES 1–2, so she's on pages 1, 2 and 3.
	assert.deepEqual(characterStats(doc, settings)[0].pages, [1, 2, 3]);
	const empty = newDoc(settings, "Issue");
	empty.pages = [newBlankPage(settings), newBlankPage(settings)];
	assert.deepEqual(characterStats(empty, settings), []);
	assert.equal(pageRanges([7]), "7");
});

test("the bible reads Windows line endings, notes without headings and repeated names", () => {
	assert.deepEqual(parseBible("## Maya\r\nA courier.\r\n\r\n## Cole\r\nTired.\r\n"), [
		{ name: "MAYA", description: "A courier." },
		{ name: "COLE", description: "Tired." },
	]);
	assert.deepEqual(parseBible(""), []);
	assert.deepEqual(parseBible("Just some notes.\n### Not a character\n#### Nor this\n##NoSpace\n"), []);
	const dup = parseBible("## Maya\nOne.\n## MAYA\nTwo.\n");
	assert.deepEqual(dup.map((e) => e.name), ["MAYA", "MAYA"]);
	// A "# Title" ends the character above it; an empty heading is skipped.
	assert.deepEqual(parseBible("## Maya\nA courier.\n# Places\nThe city.\n##   \nx\n"), [{ name: "MAYA", description: "A courier." }]);
});

test("adding to an empty bible or one without a trailing newline", () => {
	assert.equal(addToBible("", ["maya", "cole"]), "## MAYA\n\n## COLE\n");
	assert.equal(addToBible("## MAYA\nA courier.", ["Cole"]), "## MAYA\nA courier.\n\n## COLE\n");
	assert.equal(addToBible("## MAYA\n", ["", "  "]), "## MAYA\n");
	assert.ok(newBible("  ").startsWith("# Untitled: characters"));
	assert.deepEqual(parseBible(newBible("Book")), []);
});
