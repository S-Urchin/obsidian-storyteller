import assert from "node:assert/strict";
import { test } from "node:test";
import JSZip from "jszip";
import { DEFAULT_SETTINGS } from "../src/defaults";
import { describeRef, findRef, pageName, newBlankPage, newDoc, newPage, newPanelsPage, normalizeDoc, pageFromTemplate, pageHeading, pageNumber, pageNumberText, printedPageCount, templateFromPage } from "../src/doc";
import { addDivider, addIssue, dividersAt, moveIssue, removeIssue, removePath, stepIssue } from "../src/projects";
import { ComicProject } from "../src/types";
import { exportDocx } from "../src/export-docx";

const settings = { ...DEFAULT_SETTINGS, newPanelBlocks: ["description"] };

test("blank pages aren't numbered and later pages count without them", () => {
	const doc = newDoc(settings, "Book");
	doc.pages.unshift(newBlankPage(settings));
	doc.pages.push(newPage(settings));
	assert.equal(pageNumber(doc, 0), null);
	assert.equal(pageNumber(doc, 1), 1);
	assert.equal(pageNumber(doc, 2), 2);
	assert.equal(pageHeading(doc, 0, "words"), "BLANK PAGE");
	assert.equal(pageHeading(doc, 1, "words"), "PAGE ONE");
	assert.equal(pageHeading(doc, 2, "digits"), "PAGE 2");
});

test("a blank page starts with one freestyle block and survives a save and load", () => {
	const page = newBlankPage(settings);
	assert.equal(page.panels.length, 1);
	assert.equal(page.panels[0].blocks[0].typeId, "freestyle");
	const doc = newDoc(settings, "Book");
	doc.pages.unshift(page);
	const loaded = normalizeDoc(JSON.parse(JSON.stringify(doc)), "Book");
	assert.equal(loaded.pages[0].blank, true);
	assert.equal(loaded.pages[1].blank, undefined);
});

test("export leaves out the blank page's heading and panel label", async () => {
	const doc = newDoc(settings, "Book");
	const blank = newBlankPage(settings);
	blank.panels[0].blocks[0].text = "A word before we begin.";
	doc.pages.unshift(blank);
	const zip = await JSZip.loadAsync(await exportDocx(doc, settings));
	const xml = await zip.file("word/document.xml")!.async("string");
	const text = xml.replace(/<[^>]+>/g, "");
	assert.ok(text.includes("A word before we begin."));
	assert.ok(!text.includes("BLANK PAGE"));
	assert.ok(text.includes("PAGE ONE"));
	assert.ok(text.indexOf("Panel 1:") > text.indexOf("PAGE ONE"));
});

test("a spread takes two page numbers and later pages shift", () => {
	const doc = newDoc(settings, "Book");
	doc.pages.push(newPage(settings), newPage(settings));
	doc.pages[1].spread = true;
	assert.equal(pageHeading(doc, 1, "words"), "PAGES TWO–THREE");
	assert.equal(pageHeading(doc, 1, "digits"), "PAGES 2–3");
	assert.equal(pageNumberText(doc, 1), "2–3");
	assert.equal(pageHeading(doc, 2, "digits"), "PAGE 4");
	assert.equal(printedPageCount(doc), 4);
	const loaded = normalizeDoc(JSON.parse(JSON.stringify(doc)), "Book");
	assert.equal(loaded.pages[1].spread, true);
	// A blank page is never a spread.
	doc.pages[1].blank = true;
	assert.equal(pageNumberText(doc, 1), null);
	assert.equal(pageHeading(doc, 2, "digits"), "PAGE 2");
});

test("templates keep the layout, drop comments and images, and give fresh ids", () => {
	const page = newPanelsPage(settings, 3);
	assert.equal(page.panels.length, 3);
	page.panels[0].blocks[0].text = "Establishing shot.";
	page.panels[0].blocks[0].image = { path: "a.png", alt: "", hidden: false };
	page.notes.push({ id: "n", text: "x", author: "", created: 0, resolved: false, replies: [] });
	page.revision = true;
	const t = templateFromPage(page, "Three tier");
	assert.equal(t.page.notes.length, 0);
	assert.equal(t.page.revision, false);
	assert.equal(t.page.panels[0].blocks[0].image, undefined);
	assert.equal(t.page.panels[0].blocks[0].text, "Establishing shot.");
	const a = pageFromTemplate(t);
	const b = pageFromTemplate(t);
	assert.notEqual(a.id, b.id);
	assert.notEqual(a.panels[0].id, t.page.panels[0].id);
	assert.equal(a.panels.length, 3);
	// Saving the template didn't touch the page.
	assert.equal(page.notes.length, 1);
});

test("issue list dividers stay above the same issues", () => {
	const project: ComicProject = { id: "p", name: "Saga", folder: "", exportFolder: null, issues: ["a", "b", "c"] };
	addDivider(project, "Act I", 0, "d1");
	addDivider(project, "Act II", 2, "d2");
	addIssue([project], project, "x", 1); // a x b c
	assert.equal(project.dividers![1].before, 3);
	removeIssue(project, 0); // x b c
	assert.equal(project.dividers![0].before, 0);
	assert.equal(project.dividers![1].before, 2);
	removePath([project], "c");
	assert.equal(project.dividers![1].before, 2);
	assert.deepEqual(dividersAt(project).map((d) => d.name), ["Act I", "Act II"]);
	addDivider(project, "Epilogue", 99, "d3");
	assert.equal(project.dividers![2].before, 2);
});

test("moving issues keeps the others in their acts", () => {
	const project: ComicProject = { id: "p", name: "Saga", folder: "", exportFolder: null, issues: ["a", "b", "c", "d"], dividers: [{ id: "d", name: "Act II", before: 2 }] };
	moveIssue(project, 0, 3); // a to the very end
	assert.deepEqual(project.issues, ["b", "c", "d", "a"]);
	assert.equal(project.dividers![0].before, 1); // b | c d a
	moveIssue(project, 3, 1, true); // a to the end of act I
	assert.deepEqual(project.issues, ["b", "a", "c", "d"]);
	assert.equal(project.dividers![0].before, 2);
	stepIssue(project, 1, 1); // a crosses into act II
	assert.deepEqual(project.issues, ["b", "a", "c", "d"]);
	assert.equal(project.dividers![0].before, 1);
	stepIssue(project, 1, -1); // and back
	assert.equal(project.dividers![0].before, 2);
	stepIssue(project, 0, 1); // b and a swap inside act I
	assert.deepEqual(project.issues, ["a", "b", "c", "d"]);
	assert.equal(project.dividers![0].before, 2);
});

const docXml = async (doc: ReturnType<typeof newDoc>, s = settings) => {
	const zip = await JSZip.loadAsync(await exportDocx(doc, s));
	return zip.file("word/document.xml")!.async("string");
};

test("a spread can be the first or the last page, and an issue can be all blank", () => {
	const doc = newDoc(settings, "Book");
	doc.pages.push(newPage(settings), newPage(settings));
	doc.pages[0].spread = true;
	doc.pages[2].spread = true;
	assert.equal(pageHeading(doc, 0, "words"), "PAGES ONE–TWO");
	assert.equal(pageHeading(doc, 1, "digits"), "PAGE 3");
	assert.equal(pageHeading(doc, 2, "digits"), "PAGES 4–5");
	assert.equal(printedPageCount(doc), 5);
	assert.equal(pageNumberText(doc, 99), null);
	const blank = newDoc(settings, "Book");
	blank.pages = [newBlankPage(settings), newBlankPage(settings)];
	assert.equal(printedPageCount(blank), 0);
	assert.deepEqual([0, 1].map((i) => pageHeading(blank, i, "words")), ["BLANK PAGE", "BLANK PAGE"]);
	assert.equal(newPanelsPage(settings, 0).panels.length, 0);
	assert.equal(newPanelsPage(settings, -3).panels.length, 0);
	assert.equal(newPanelsPage(settings, 1000).panels.length, 50);
});

test("Word export: spread headings, blank pages with comments, and page breaks on and off", async () => {
	const doc = newDoc(settings, "Book");
	const blank = newBlankPage(settings);
	blank.notes.push({ id: "n1", text: "Foreword goes here", author: "", created: 0, resolved: false, replies: [] });
	doc.pages.unshift(blank);
	doc.pages.push(newPage(settings));
	doc.pages[2].spread = true;
	const xml = await docXml(doc);
	const text = xml.replace(/<[^>]+>/g, "");
	assert.ok(text.includes("PAGE ONE"));
	assert.ok(text.includes("PAGES TWO–THREE"));
	assert.ok(!text.includes("BLANK PAGE"));
	const zip = await JSZip.loadAsync(await exportDocx(doc, settings));
	const comments = await zip.file("word/comments.xml")?.async("string");
	assert.ok(comments?.includes("Foreword goes here"));
	const breaks = (x: string) => (x.match(/<w:pageBreakBefore\/>|<w:pageBreakBefore w:val="(true|1|on)"\/>/g) ?? []).length;
	assert.equal(breaks(xml), settings.exportPageBreaks ? 2 : 0);
	assert.equal(breaks(await docXml(doc, { ...settings, exportPageBreaks: true })), 2);
	assert.equal(breaks(await docXml(doc, { ...settings, exportPageBreaks: false })), 0);
	// Only blank pages: no headings at all, and it still exports.
	const only = newDoc(settings, "Book");
	only.pages = [newBlankPage(settings)];
	const t2 = (await docXml(only)).replace(/<[^>]+>/g, "");
	assert.ok(!/PAGE/.test(t2.replace("BOOK", "")));
});

test("a template from a blank or spread page keeps that kind", () => {
	const page = newBlankPage(settings);
	page.panels[0].blocks[0].text = "Foreword";
	const a = pageFromTemplate(templateFromPage(page, "Foreword"));
	assert.equal(a.blank, true);
	const s = newPage(settings);
	s.spread = true;
	assert.equal(pageFromTemplate(templateFromPage(s, "Spread")).spread, true);
});

test("dividers: at the end of the list, folder removal and moving to the same place", () => {
	const project: ComicProject = { id: "p", name: "Saga", folder: "", exportFolder: null, issues: ["s/1", "s/2", "t/3", "s2/4"] };
	addDivider(project, "Act I", 0, "d1");
	addDivider(project, "Act II", 2, "d2");
	addDivider(project, "Epilogue", 4, "d3"); // nothing under it yet
	// A new issue at the end goes into the last act.
	addIssue([project], project, "e/5");
	assert.deepEqual(project.issues, ["s/1", "s/2", "t/3", "s2/4", "e/5"]);
	assert.equal(project.dividers![2].before, 4);
	// The same file can't join twice.
	assert.equal(addIssue([project], project, "e/5"), project);
	// Moving to the same place does nothing; to the same place above a divider joins the act before it.
	moveIssue(project, 2, 2);
	assert.equal(project.dividers![1].before, 2);
	moveIssue(project, 2, 2, true);
	assert.deepEqual(project.issues, ["s/1", "s/2", "t/3", "s2/4", "e/5"]);
	assert.equal(project.dividers![1].before, 3);
	moveIssue(project, -1, 0);
	moveIssue(project, 9, 0);
	assert.deepEqual(project.issues, ["s/1", "s/2", "t/3", "s2/4", "e/5"]);
	// Deleting folder "s" removes s/1 and s/2 but not s2/4.
	assert.ok(removePath([project], "s"));
	assert.deepEqual(project.issues, ["t/3", "s2/4", "e/5"]);
	assert.deepEqual(project.dividers!.map((d) => d.before), [0, 1, 2]);
	assert.equal(removePath([project], "nothing"), false);
	removeIssue(project, 5);
	removeIssue(project, -1);
	assert.equal(project.issues.length, 3);
	// Everything gone: dividers clamp to the empty list.
	removePath([project], "t");
	removePath([project], "s2");
	removePath([project], "e");
	assert.deepEqual(project.issues, []);
	assert.deepEqual(dividersAt(project).map((d) => [d.name, d.before]), [["Act I", 0], ["Act II", 0], ["Epilogue", 0]]);
});

test("stepping past the ends of the list does nothing harmful", () => {
	const project: ComicProject = { id: "p", name: "Saga", folder: "", exportFolder: null, issues: ["a", "b"] };
	stepIssue(project, 0, -1);
	stepIssue(project, 1, 1);
	assert.deepEqual(project.issues, ["a", "b"]);
	addDivider(project, "End", 2, "d");
	stepIssue(project, 1, 1); // b crosses below the trailing divider
	assert.equal(project.dividers![0].before, 1);
	assert.deepEqual(project.issues, ["a", "b"]);
});

test("pages are named by their printed numbers in lists and comment cards", () => {
	const doc = newDoc(settings, "Book");
	doc.pages.unshift(newBlankPage(settings));
	doc.pages.push(newPage(settings));
	doc.pages[1].spread = true;
	assert.deepEqual(doc.pages.map((_, i) => pageName(doc, i)), ["Blank page", "Pages 1–2", "Page 3"]);
	const ref = findRef(doc, doc.pages[2].panels[0].blocks[0].id)!;
	assert.ok(describeRef(ref, settings, doc).startsWith("Page 3 › Panel 1"));
});
