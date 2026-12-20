import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS } from "../src/defaults";
import { findType, newBlock, newDoc } from "../src/doc";
import { FindOptions, findMatches, rawRange, replaceInBlock, replaceRanges } from "../src/find";
import { plainText } from "../src/format";

const settings = { ...DEFAULT_SETTINGS, newPanelBlocks: ["description"] };
const opts = (o: Partial<FindOptions> = {}): FindOptions => ({ matchCase: false, wholeWord: false, scope: "all", ...o });

const script = () => {
	const doc = newDoc(settings, "Issue");
	const panel = doc.pages[0].panels[0];
	panel.blocks[0].text = "The **rain** falls on the city.";
	const d = newBlock(findType(settings, "dialogue"));
	d.speaker = "MAYA";
	d.text = "Rain again. *Rainy* days.";
	panel.blocks.push(d);
	const c = newBlock(findType(settings, "dialogue"));
	c.speaker = "COLE";
	c.text = "No rain here.";
	panel.blocks.push(c);
	return doc;
};

test("finds in the text as it reads, ignoring formatting markers", () => {
	const doc = script();
	const m = findMatches(doc, settings, "rain", opts());
	assert.equal(m.length, 4);
	assert.deepEqual(m[0], { blockId: doc.pages[0].panels[0].blocks[0].id, from: 4, to: 8 });
});

test("match case, whole word and scope narrow the search", () => {
	const doc = script();
	assert.equal(findMatches(doc, settings, "Rain", opts({ matchCase: true })).length, 2);
	assert.equal(findMatches(doc, settings, "rain", opts({ wholeWord: true })).length, 3);
	assert.equal(findMatches(doc, settings, "rain", opts({ scope: "lettering" })).length, 3);
	assert.equal(findMatches(doc, settings, "rain", opts({ scope: "description" })).length, 1);
	assert.equal(findMatches(doc, settings, "rain", opts({ scope: "speaker", speaker: "maya" })).length, 2);
	assert.equal(findMatches(doc, settings, "", opts()).length, 0);
	assert.equal(findMatches(doc, settings, "(", opts()).length, 0);
});

test("replacing keeps the formatting around the words", () => {
	const raw = "The **rain** falls.";
	assert.equal(replaceRanges(raw, [{ from: 4, to: 8 }], "snow"), "The **snow** falls.");
	assert.equal(plainText(replaceRanges("a*b", [{ from: 0, to: 1 }], "x*")), "x**b");
	const r = rawRange(raw, 4, 8);
	assert.equal(raw.slice(r.from, r.to), "rain");
});

test("replace in a block keeps word comments on their words", () => {
	const b = newBlock(findType(settings, "description"));
	b.text = "Rain on the city.";
	b.notes.push({ id: "n", text: "", author: "", created: 0, resolved: false, replies: [], range: { start: 12, end: 16 } });
	b.notes.push({ id: "m", text: "", author: "", created: 0, resolved: false, replies: [], range: { start: 0, end: 4 } });
	assert.ok(replaceInBlock(b, [{ from: 0, to: 4 }], "Heavy snow"));
	assert.equal(b.text, "Heavy snow on the city.");
	assert.equal(b.text.slice(b.notes[0].range!.start, b.notes[0].range!.end), "city");
	assert.equal(b.text.slice(b.notes[1].range!.start, b.notes[1].range!.end), "Heavy snow");
	assert.equal(replaceInBlock(b, [], "x"), false);
});

const note = (id: string, start: number, end: number) => ({ id, text: "", author: "", created: 0, resolved: false, replies: [], range: { start, end } });
const slice = (b: { text: string; notes: { range?: { start: number; end: number } }[] }, i: number) => b.text.slice(b.notes[i].range!.start, b.notes[i].range!.end);
const one = (text: string) => {
	const doc = newDoc(settings, "Issue");
	doc.pages[0].panels[0].blocks[0].text = text;
	return doc;
};

test("search text is literal: regex characters, accents and other scripts", () => {
	assert.equal(findMatches(one("axb a.b"), settings, "a.b", opts()).length, 1);
	assert.equal(findMatches(one("Costs $5 (cash) [maybe] {x} a|b ^c \\d"), settings, "$5 (cash) [maybe] {x} a|b ^c \\d", opts()).length, 1);
	assert.equal(findMatches(one("Le CAFÉ, le café, les cafés."), settings, "café", opts()).length, 3);
	assert.equal(findMatches(one("Le CAFÉ, le café, les cafés."), settings, "café", opts({ wholeWord: true })).length, 2);
	assert.equal(findMatches(one("Le CAFÉ, le café."), settings, "café", opts({ matchCase: true })).length, 1);
	assert.equal(findMatches(one("Привет мир"), settings, "мир", opts({ wholeWord: true })).length, 1);
	assert.equal(findMatches(one("Smile 🙂 smile 🙂"), settings, "🙂", opts()).length, 2);
});

test("whole word works at the very start and end and next to markers and punctuation", () => {
	const doc = one("rain **rain**_rain_ (rain) rains rain");
	const m = findMatches(doc, settings, "rain", opts({ wholeWord: true }));
	// "_rain_" is underline markup only if it's "__"; a single "_" is text and joins the word.
	const text = plainText(doc.pages[0].panels[0].blocks[0].text);
	for (const x of m) assert.equal(text.slice(x.from, x.to).toLowerCase(), "rain");
	// "_" counts as part of a word, so "rain_" and "_rain_" are not the whole word.
	assert.deepEqual(m.map((x) => x.from), [0, 17, 29]);
	assert.equal(findMatches(one("rain"), settings, "rain", opts({ wholeWord: true })).length, 1);
	assert.equal(findMatches(one("aaaa"), settings, "aa", opts()).length, 2);
});

test("an escaped star is found and replaced like any other character", () => {
	const raw = "2 \\* 3 = **6**";
	assert.equal(plainText(raw), "2 * 3 = 6");
	const m = findMatches(one(raw), settings, "*", opts());
	assert.equal(m.length, 1);
	assert.deepEqual([m[0].from, m[0].to], [2, 3]);
	const r = rawRange(raw, 2, 3);
	assert.equal(raw.slice(r.from, r.to), "*");
	assert.equal(plainText(replaceRanges(raw, [{ from: 2, to: 3 }], "x")), "2 x 3 = 6");
	assert.equal(plainText(replaceRanges(raw, [{ from: 8, to: 9 }], "*6*")), "2 * 3 = *6*");
});

test("replace with nothing, across a bold edge, and several matches in a block", () => {
	assert.equal(replaceRanges("The **rain** falls.", [{ from: 4, to: 8 }], ""), "The  falls.");
	assert.equal(replaceRanges("The **rain** falls.", [{ from: 4, to: 9 }], ""), "The falls.");
	// Across the edge: the new words take the style of the first character replaced.
	assert.equal(replaceRanges("a **bold** word", [{ from: 0, to: 6 }], "X"), "X word");
	assert.equal(replaceRanges("a **bold** word", [{ from: 2, to: 8 }], "big"), "a **big**ord");
	const raw = "rain, rain, **rain**, *rain*";
	const m = findMatches(one(raw), settings, "rain", opts());
	assert.equal(m.length, 4);
	assert.equal(replaceRanges(raw, m, "sun"), "sun, sun, **sun**, *sun*");
	assert.equal(replaceRanges(raw, [...m].reverse(), "sun"), "sun, sun, **sun**, *sun*");
	// Unchanged text: nothing to do.
	assert.equal(replaceRanges("plain", [], "x"), "plain");
	assert.equal(replaceRanges("", [], "x"), "");
});

test("replacing with emoji or other astral characters keeps the styles lined up", () => {
	const out = replaceRanges("The **rain** falls.", [{ from: 4, to: 8 }], "🌧️🌧️");
	assert.equal(plainText(out), "The 🌧️🌧️ falls.");
	assert.equal(out, "The **🌧️🌧️** falls.");
	assert.equal(plainText(replaceRanges("a **b** c", [{ from: 2, to: 3 }], "𝒳")), "a 𝒳 c");
});

test("word comments around, inside, overlapping and after replaced matches", () => {
	const b = newBlock(findType(settings, "description"));
	b.text = "Heavy rain falls, rain again.";
	b.notes.push(note("around", 0, 16)); // "Heavy rain falls"
	b.notes.push(note("inside", 7, 9)); // "ai"
	b.notes.push(note("overlap", 8, 16)); // "in falls"
	b.notes.push(note("after", 23, 28)); // "again"
	assert.ok(replaceInBlock(b, [{ from: 6, to: 10 }, { from: 18, to: 22 }], "snowfall"));
	assert.equal(b.text, "Heavy snowfall falls, snowfall again.");
	assert.equal(slice(b, 0), "Heavy snowfall falls");
	assert.equal(slice(b, 1), ""); // its word is gone
	assert.equal(slice(b, 2), " falls");
	assert.equal(slice(b, 3), "again");
});

test("word comments stay on their words when the text has formatting markers", () => {
	const b = newBlock(findType(settings, "description"));
	b.text = "The **rain** on the *city*.";
	const s = b.text.indexOf("city");
	b.notes.push(note("c", s, s + 4));
	b.notes.push(note("r", 6, 10));
	assert.ok(replaceInBlock(b, [{ from: 4, to: 8 }], "long drizzle"));
	assert.equal(b.text, "The **long drizzle** on the *city*.");
	assert.equal(slice(b, 0), "city");
	assert.equal(slice(b, 1), "long drizzle");
	// Replacing a match with the same words changes nothing.
	assert.equal(replaceInBlock(b, [{ from: 4, to: 16 }], "long drizzle"), false);
});

test("scopes: captions and SFX aren't a character's lines; empty blocks are skipped", () => {
	const doc = newDoc(settings, "Issue");
	const panel = doc.pages[0].panels[0];
	const cap = newBlock(findType(settings, "caption"));
	cap.speaker = "MAYA";
	cap.text = "rain";
	panel.blocks.push(cap);
	const d = newBlock(findType(settings, "dialogue"));
	d.speaker = " maya ";
	d.text = "rain";
	panel.blocks.push(d);
	assert.equal(findMatches(doc, settings, "rain", opts({ scope: "speaker", speaker: "MAYA" })).length, 1);
	assert.equal(findMatches(doc, settings, "rain", opts({ scope: "speaker" })).length, 0);
	assert.equal(findMatches(doc, settings, "rain", opts({ scope: "lettering" })).length, 2);
});

test("a huge block is searched and replaced in one go", () => {
	const raw = "rain **and** wind. ".repeat(1000);
	const doc = one(raw);
	const m = findMatches(doc, settings, "rain", opts({ wholeWord: true }));
	assert.equal(m.length, 1000);
	const out = replaceRanges(raw, m, "snow");
	assert.equal(out, "snow **and** wind. ".repeat(1000));
});
