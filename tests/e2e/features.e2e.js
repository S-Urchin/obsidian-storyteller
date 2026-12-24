// End-to-end tests for 0.8.0: find & replace, characters and the bible, the delete prompt, blank pages,
// spreads, page templates, zoom, act dividers and editing in a pop-out window. Driven in a running Obsidian.
//
//   1. Install the built plugin in a test vault (not your real one: the tests rewrite Demo/The Lighthouse.comic
//      and add a test project).
//   2. Start Obsidian with remote debugging:  Obsidian.exe --remote-debugging-port=9222
//   3. npm run test:features        (or: node tests/e2e/features.e2e.js "part of a test name")
const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("node:assert/strict");
const { connect, sleep } = require("./lib");

const DEMO = JSON.parse(fs.readFileSync(__dirname + "/demo.json", "utf8"));
const ID = "storyteller-comic-drafter";
const FILE = "Demo/The Lighthouse.comic";
const only = process.argv[2];

let browser;
let page;
const results = [];
const errors = [];

async function reset(mutate) {
	const demo = JSON.parse(JSON.stringify(DEMO));
	if (mutate) mutate(demo);
	await page.evaluate(
		async (json, ID, FILE) => {
			const s = app.plugins.plugins[ID].settings;
			s.authorName = "Writer";
			s.openAfterExport = false;
			s.askBeforeSpeakerDelete = true;
			s.zoom = 1;
			s.pageTemplates = [];
			if (!app.vault.getAbstractFileByPath("Demo")) await app.vault.createFolder("Demo");
			const f = app.vault.getAbstractFileByPath(FILE) ?? (await app.vault.create(FILE, json));
			const leaf = app.workspace.getLeaf(false);
			if (leaf.view?.save) await leaf.view.save();
			await leaf.setViewState({ type: "empty" });
			await new Promise((r) => setTimeout(r, 400));
			await app.vault.modify(f, json);
			await new Promise((r) => setTimeout(r, 100));
			await leaf.openFile(f);
			document.activeElement?.blur?.();
		},
		JSON.stringify(demo, null, 2),
		ID,
		FILE
	);
	await sleep(700);
}

const V = "app.workspace.getLeaf(false).view";
const doc = () => page.evaluate(() => app.workspace.getLeaf(false).view.doc);
const blocks = async () => (await doc()).pages.flatMap((p) => p.panels.flatMap((n) => n.blocks));
const headings = () => page.evaluate(() => Array.from(document.querySelectorAll(".st-sheet .st-page-head .st-label"), (e) => e.textContent));

async function combo(...keys) {
	const last = keys.pop();
	for (const k of keys) await page.keyboard.down(k);
	await page.keyboard.press(last);
	for (const k of keys.reverse()) await page.keyboard.up(k);
	await sleep(150);
}

/** Clicks into block i's text (making it an editor) with the cursor at its end. */
async function focusBlock(i) {
	await page.evaluate((i) => {
		const v = app.workspace.getLeaf(false).view;
		const host = document.querySelectorAll(".st-sheet .st-text")[i];
		v.focusEl(host);
		const ed = v.focusedEditor();
		ed.focus("end");
	}, i);
	await sleep(150);
}

/** Clicks a menu item by its title (Obsidian menus). */
async function menuItem(title) {
	await sleep(150);
	const ok = await page.evaluate((title) => {
		const item = Array.from(document.querySelectorAll(".menu .menu-item")).find((m) => m.querySelector(".menu-item-title")?.textContent.startsWith(title));
		item?.click();
		return !!item;
	}, title);
	assert.ok(ok, "menu item not found: " + title);
	await sleep(250);
}

/** Opens the ⋯ menu of page `pi`. */
async function pageMenu(pi) {
	await page.evaluate((pi) => document.querySelectorAll(".st-sheet .st-page")[pi].querySelector(".st-page-more").click(), pi);
}

/** Types into the open prompt (PromptModal) and presses Enter. */
async function answerPrompt(text) {
	await sleep(200);
	await page.evaluate((text) => {
		const input = document.querySelector(".modal input[type=text]");
		input.value = text;
		input.dispatchEvent(new Event("input", { bubbles: true }));
	}, text);
	await page.focus(".modal input[type=text]");
	await page.keyboard.press("Enter");
	await sleep(400);
}

async function test(name, fn) {
	if (only && !name.includes(only)) return;
	const before = errors.length;
	try {
		await fn();
		if (errors.length > before) throw new Error("console errors:\n" + errors.slice(before).join("\n"));
		results.push(["ok", name]);
		console.log("  ok   " + name);
	} catch (e) {
		results.push(["FAIL", name]);
		console.log("  FAIL " + name + "\n       " + String(e.message).split("\n").join("\n       "));
		const shot = path.join(os.tmpdir(), `storyteller-features-fail-${results.length}.png`);
		await page.screenshot({ path: shot }).catch(() => {});
		console.log("       screenshot: " + shot);
	}
	await page.evaluate(() => document.querySelectorAll(".modal-close-button").forEach((b) => b.click())).catch(() => {});
	await page.keyboard.press("Escape").catch(() => {});
}

(async () => {
	({ browser, page } = await connect());
	if (!(await page.evaluate(() => !!app.plugins.plugins["storyteller-comic-drafter"]))) throw new Error("The plugin isn't loaded in this Obsidian.");
	page.on("console", (m) => m.type() === "error" && !/favicon|net::/.test(m.text()) && errors.push(m.text()));
	page.on("pageerror", (e) => errors.push(e.message));

	await test("Ctrl+F finds and paints matches; Enter steps through them", async () => {
		await reset();
		await focusBlock(0);
		await combo("Control", "f");
		await page.keyboard.type("light");
		await sleep(300);
		const count = await page.$eval(".st-find-count", (e) => e.textContent);
		assert.match(count, /^1 of \d+$/, count);
		const n = Number(count.split(" of ")[1]);
		assert.ok(n >= 3, "expected several matches: " + count);
		const painted = await page.evaluate(() => (CSS.highlights.get("st-find")?.size ?? 0) + (CSS.highlights.get("st-find-current")?.size ?? 0));
		assert.ok(painted >= 2, "matches painted: " + painted);
		await page.keyboard.press("Enter");
		await sleep(200);
		assert.match(await page.$eval(".st-find-count", (e) => e.textContent), /^2 of /);
		await page.keyboard.down("Shift");
		await page.keyboard.press("Enter");
		await page.keyboard.up("Shift");
		await sleep(200);
		assert.match(await page.$eval(".st-find-count", (e) => e.textContent), /^1 of /);
		await page.keyboard.press("Escape");
		await sleep(200);
		assert.equal(await page.$(".st-find"), null, "Esc closes the bar");
	});

	await test("Replace all keeps formatting and undoes in one step; a character's lines only", async () => {
		await reset((d) => (d.pages[0].panels[0].blocks[0].text = "Wide shot. A storm batters a lonely **lighthouse** on a black rock."));
		await focusBlock(0);
		await combo("Control", "h");
		await page.evaluate(() => {
			const [find, repl] = document.querySelectorAll(".st-find-input");
			find.value = "lighthouse";
			find.dispatchEvent(new Event("input"));
			repl.value = "beacon";
		});
		await sleep(200);
		await page.evaluate(() => Array.from(document.querySelectorAll(".st-find button")).find((b) => b.textContent === "Replace all").click());
		await sleep(500);
		const texts = (await blocks()).map((b) => b.text);
		assert.ok(texts[0].includes("**beacon**"), texts[0]);
		assert.ok(!texts.some((t) => /lighthouse/i.test(t)), JSON.stringify(texts));
		await page.evaluate((V) => eval(V).undo(), V);
		await sleep(400);
		assert.ok((await blocks())[0].text.includes("**lighthouse**"), "undo brings it back");
		// Only MAYA's lines.
		await page.evaluate(() => {
			const sel = document.querySelector(".st-find-scope");
			sel.value = "speaker:MAYA";
			sel.dispatchEvent(new Event("change"));
			const find = document.querySelector(".st-find-input");
			find.value = "t";
			find.dispatchEvent(new Event("input"));
		});
		await sleep(300);
		const hits = await page.evaluate((V) => eval(V).findHits.map((m) => m.blockId), V);
		const maya = (await blocks()).filter((b) => b.speaker === "MAYA").map((b) => b.id);
		assert.ok(hits.length > 0 && hits.every((id) => maya.includes(id)), JSON.stringify({ hits, maya }));
	});

	await test("characters window lists speakers and renames them in this issue", async () => {
		await reset();
		await page.evaluate(() => document.querySelector('.st-toolbar [aria-label="Characters in this issue"]').click());
		await sleep(400);
		const names = await page.$$eval(".st-chars-row .st-chars-name", (els) => els.map((e) => e.textContent));
		assert.deepEqual(names, ["MAYA"]);
		const meta = await page.$eval(".st-chars-row .st-chars-meta", (e) => e.textContent);
		assert.match(meta, /^2 lines · \d+ words · pages 1–2$/, meta);
		await page.click('.st-chars-row [aria-label^="Rename MAYA"]');
		await answerPrompt("Maya Chen");
		const speakers = (await blocks()).filter((b) => b.speaker).map((b) => b.speaker);
		assert.deepEqual(speakers, ["MAYA CHEN", "MAYA CHEN"]);
		// Clicking a name goes to their first line.
		await page.evaluate(() => document.querySelector(".st-chars-row").click());
		await sleep(400);
		assert.equal(await page.$(".st-characters-modal"), null, "the window closes");
	});

	await test("deleting a character's line asks first: freestyle keeps the words, delete removes it", async () => {
		await reset();
		const del = async (i) => {
			await page.evaluate((i) => {
				const el = document.querySelectorAll(".st-sheet .st-block")[i];
				el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 400, clientY: 300 }));
			}, i);
			await menuItem("Delete block");
		};
		const before = await blocks();
		const idx = before.findIndex((b) => b.speaker === "MAYA");
		await del(idx);
		assert.ok(await page.$(".modal"), "the question opened");
		await page.evaluate(() => Array.from(document.querySelectorAll(".modal button")).find((b) => b.textContent === "Make freestyle").click());
		await sleep(400);
		let after = await blocks();
		assert.equal(after.length, before.length);
		assert.equal(after[idx].typeId, "freestyle");
		assert.equal(after[idx].speaker, "");
		assert.equal(after[idx].text, before[idx].text);
		// The other MAYA line: delete it.
		const idx2 = after.findIndex((b) => b.speaker === "MAYA");
		await del(idx2);
		await page.evaluate(() => Array.from(document.querySelectorAll(".modal button")).find((b) => b.textContent === "Delete").click());
		await sleep(600);
		after = await blocks();
		assert.equal(after.length, before.length - 1);
		assert.ok(!after.some((b) => b.speaker === "MAYA"));
		// A caption has a fixed speaker: no question.
		const cap = after.findIndex((b) => b.typeId === "caption");
		await del(cap);
		await sleep(400);
		assert.equal(await page.$(".modal"), null, "no question for a caption");
		assert.equal((await blocks()).length, before.length - 2);
	});

	await test("blank page from the palette isn't numbered; spreads take two numbers", async () => {
		await reset();
		await page.evaluate(() => Array.from(document.querySelectorAll(".st-palette .st-chip")).find((c) => c.textContent.includes("Blank page")).click());
		await sleep(600);
		// Move the blank page to the front.
		await page.evaluate((V) => {
			const v = eval(V);
			v.mutate(() => v.doc.pages.unshift(v.doc.pages.pop()));
		}, V);
		await sleep(400);
		assert.deepEqual(await headings(), ["BLANK PAGE", "PAGE ONE", "PAGE TWO"]);
		const nav = await page.$$eval(".st-nav-num", (els) => els.map((e) => e.textContent));
		assert.deepEqual(nav, ["–", "1", "2"]);
		const names = await page.$$eval(".st-nav-label > span:first-child", (els) => els.map((e) => e.textContent));
		assert.deepEqual(names, ["Blank page", "Page 1", "Page 2"]);
		await pageMenu(1);
		await menuItem("Double-page spread");
		assert.deepEqual(await headings(), ["BLANK PAGE", "PAGES ONE–TWO", "PAGE THREE"]);
		assert.deepEqual(await page.$$eval(".st-nav-label > span:first-child", (els) => els.map((e) => e.textContent)), ["Blank page", "Pages 1–2", "Page 3"]);
		const stats = await page.$eval(".st-stats", (e) => e.textContent);
		assert.ok(stats.startsWith("3 pages"), stats);
		// Read mode leaves the blank page's heading out.
		await page.evaluate((V) => eval(V).setReadMode(true), V);
		await sleep(400);
		const read = await page.$$eval(".st-r-page > .st-r-p.st-b", (els) => els.map((e) => e.textContent));
		assert.deepEqual(read, ["PAGES ONE–TWO", "PAGE THREE"]);
		await page.evaluate((V) => eval(V).setReadMode(false), V);
	});

	await test("page templates: n-panel page, save a page as a template and reuse it", async () => {
		await reset();
		const chip = (label) => page.evaluate((label) => Array.from(document.querySelectorAll(".st-palette .st-chip")).find((c) => c.textContent.includes(label)).click(), label);
		const divider = await page.$eval(".st-palette .st-pal-divider", (e) => e.textContent);
		assert.equal(divider, "Page types");
		await chip("n-Panel page");
		await answerPrompt("3");
		let d = await doc();
		assert.equal(d.pages.length, 3);
		assert.equal(d.pages[2].panels.length, 3);
		await pageMenu(1);
		await menuItem("Save page as template");
		await answerPrompt("Quiet page");
		await chip("Quiet page");
		await sleep(400);
		d = await doc();
		assert.equal(d.pages.length, 4);
		assert.deepEqual(d.pages[3].panels[0].blocks.map((b) => b.text), d.pages[1].panels[0].blocks.map((b) => b.text));
		assert.notEqual(d.pages[3].id, d.pages[1].id);
	});

	await test("zoom: buttons change the size; clicking text still puts the cursor where clicked", async () => {
		await reset();
		const zoom = (label) => page.evaluate((label) => document.querySelector(`.st-toolbar [aria-label^="${label}"]`).click(), label);
		await zoom("Zoom in");
		await zoom("Zoom in");
		const level = await page.$eval(".st-zoom-level", (e) => e.textContent);
		assert.equal(level, "125%");
		const css = await page.evaluate(() => getComputedStyle(document.querySelector(".st-canvas")).zoom);
		assert.equal(Number(css), 1.25);
		// Click right before "storm" and type.
		const p = await page.evaluate(() => {
			const v = app.workspace.getLeaf(false).view;
			const host = document.querySelectorAll(".st-sheet .st-text")[0];
			v.mountText(host);
			const ed = document.querySelectorAll(".st-sheet .st-text")[0];
			const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
			let n;
			while ((n = walker.nextNode())) {
				const k = n.textContent.indexOf("storm");
				if (k >= 0) {
					const r = document.createRange();
					r.setStart(n, k);
					r.setEnd(n, k + 1);
					const b = r.getClientRects()[0];
					return { x: b.left + 1, y: b.top + b.height / 2 };
				}
			}
		});
		await page.mouse.click(p.x, p.y);
		await sleep(150);
		await page.keyboard.type("big ");
		await sleep(150);
		assert.ok((await blocks())[0].text.includes("A big storm"), (await blocks())[0].text);
		await page.click(".st-zoom-level");
		assert.equal(await page.$eval(".st-zoom-level", (e) => e.textContent), "100%");
	});

	await test("comments stay level with their lines at any zoom, as compact cards with no column behind", async () => {
		await reset((d) => {
			// A long script, so any zoom error adds up to something visible by the last page.
			const first = JSON.stringify(d.pages);
			for (let k = 1; k <= 12; k++) d.pages.push(...JSON.parse(first.replace(/"id": ?"([^"]+)"/g, `"id":"$1-${k}"`)));
			const note = (id, text, range) => ({ id, text, author: "Writer", created: 1766000000000, resolved: false, replies: [], ...(range ? { range } : {}) });
			d.pages[0].panels[0].blocks[0].notes.push(note("z1", "On the first line."));
			const last = d.pages[d.pages.length - 1].panels[0].blocks[0];
			last.notes.push(note("z2", "On a word of the last page.", { start: 2, end: 7 }));
		});
		for (const zoom of [0.8, 1.25, 1]) {
			const r = await page.evaluate(async (zoom) => {
				const v = app.workspace.getLeaf(false).view;
				v.plugin.settings.zoom = zoom;
				v.applyAppearance();
				v.layoutMargin();
				await new Promise((r) => setTimeout(r, 400));
				const off = {};
				for (const c of v.marginEl.querySelectorAll(".st-comment[data-note]")) {
					const block = v.scriptEl.querySelector(`.st-sheet [data-id="${c.dataset.anchor}"]`);
					const at = (c.dataset.start !== undefined && block.querySelector(".st-cmt")) || block;
					off[c.dataset.note] = Math.round(c.getBoundingClientRect().top - at.getBoundingClientRect().top);
				}
				const sheet = v.scriptEl.querySelector(".st-sheet").getBoundingClientRect().bottom;
				const layer = v.marginEl.querySelector(".st-margin-layer").getBoundingClientRect().bottom;
				return { off, pastPaper: Math.round(layer - sheet) };
			}, zoom);
			assert.ok(Math.abs(r.off.z1) <= 2 && Math.abs(r.off.z2) <= 2, `zoom ${zoom}: ${JSON.stringify(r.off)}`);
			assert.ok(r.pastPaper <= 0, `zoom ${zoom}: cards run ${r.pastPaper}px past the paper`);
		}
		const look = await page.evaluate(() => {
			const m = document.querySelector(".st-margin");
			const card = m.querySelector('.st-comment[data-note="z2"]:not(.is-active)');
			return { bg: getComputedStyle(m).backgroundColor, loc: getComputedStyle(card.querySelector(".st-comment-loc")).display };
		});
		assert.ok(look.bg === "transparent" || look.bg === "rgba(0, 0, 0, 0)", look.bg);
		assert.equal(look.loc, "none");
	});

	// Every kind of draggable thing: a block, a panel, a page, a palette chip and a Pages list entry.
	const DRAGGABLES = [".st-sheet .st-block", ".st-sheet .st-panel", ".st-sheet .st-page", ".st-palette .st-chip", ".st-nav-item"];
	/** Runs a drag of `sel` by events, ending before the next frame (`quick`) or cancelled later; returns what is dimmed. */
	const cancelledDrag = (win, sel, quick) =>
		win.evaluate(
			async (sel, quick) => {
				const el = [...document.querySelectorAll(sel)].find((e) => !e.matches(".st-item") || e.querySelector(".st-handle:not(.is-disabled)")?.closest(".st-item") === e);
				if (!el) throw new Error("nothing to drag: " + sel);
				const wait = () => new Promise((r) => setTimeout(r, 150));
				const dimmed = () => document.querySelectorAll(".is-dragging").length;
				el.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: new DataTransfer() }));
				if (!quick) await wait();
				const during = dimmed();
				el.dispatchEvent(new DragEvent("dragend", { bubbles: true }));
				await wait();
				return { during, after: dimmed(), active: !!document.querySelector(".is-drag-active") };
			},
			sel,
			quick
		);
	const assertNothingStaysGrey = async (win) => {
		for (const sel of DRAGGABLES) {
			assert.deepEqual(await cancelledDrag(win, sel, true), { during: 0, after: 0, active: false }, "quick drag of " + sel);
			assert.deepEqual(await cancelledDrag(win, sel, false), { during: 1, after: 0, active: false }, "cancelled drag of " + sel);
		}
	};

	await test("grey while dragging: nothing stays grey after a quick or cancelled drag", async () => {
		await reset();
		await assertNothingStaysGrey(page);
	});

	await test("grey while dragging: nothing stays grey in a pop-out window", async () => {
		await reset();
		const before = new Set((await browser.pages()).map((p) => p.target()._targetId));
		await page.evaluate(async (FILE) => app.workspace.openPopoutLeaf().openFile(app.vault.getAbstractFileByPath(FILE)), FILE);
		await sleep(2000);
		const pop = (await browser.pages()).find((p) => !before.has(p.target()._targetId));
		assert.ok(pop, "pop-out window found");
		try {
			await pop.waitForSelector(".st-sheet .st-block", { timeout: 5000 });
			await assertNothingStaysGrey(pop);
		} finally {
			await page.evaluate(() => {
				for (const leaf of app.workspace.getLeavesOfType("storyteller-comic-view")) if (leaf.getContainer() !== app.workspace.rootSplit) leaf.detach();
			});
			await sleep(500);
		}
	});

	await test("pop-out window: Backspace stays put and selected words can be highlighted", async () => {
		await reset();
		const before = new Set((await browser.pages()).map((p) => p.target()._targetId));
		await page.evaluate(async (FILE) => {
			const leaf = app.workspace.openPopoutLeaf();
			await leaf.openFile(app.vault.getAbstractFileByPath(FILE));
		}, FILE);
		await sleep(2000);
		const pop = (await browser.pages()).find((p) => !before.has(p.target()._targetId));
		assert.ok(pop, "pop-out window found");
		try {
			await pop.bringToFront();
			const host = await pop.waitForSelector(".st-sheet .st-text", { timeout: 5000 });
			// Click at the end of the first block's text.
			const box = await pop.evaluate(() => {
				const el = document.querySelector(".st-sheet .st-text");
				const r = document.createRange();
				r.selectNodeContents(el);
				const rects = r.getClientRects();
				const b = rects[rects.length - 1];
				return { x: b.right - 2, y: b.top + b.height / 2 };
			});
			await pop.mouse.click(box.x, box.y);
			await sleep(200);
			await pop.keyboard.press("End");
			for (let k = 0; k < 3; k++) await pop.keyboard.press("Backspace");
			await pop.keyboard.type("Z");
			await sleep(300);
			const text = await pop.evaluate(() => app.workspace.activeLeaf.view.doc.pages[0].panels[0].blocks[0].text);
			assert.ok(text.endsWith("glowZ") || text.endsWith("gloZ") || /Z$/.test(text), "typed at the end after Backspace: " + text);
			assert.ok(!text.startsWith("Z"), "the cursor jumped to the start: " + text);
			// Select a word and highlight it.
			await pop.evaluate(() => {
				const v = app.workspace.activeLeaf.view;
				const ed = v.focusedEditor();
				const i = ed.text.indexOf("storm");
				ed.select(i, i + 5);
			});
			await sleep(150);
			await pop.keyboard.down("Control");
			await pop.keyboard.down("Shift");
			await pop.keyboard.press("h");
			await pop.keyboard.up("Shift");
			await pop.keyboard.up("Control");
			await sleep(300);
			const after = await pop.evaluate(() => app.workspace.activeLeaf.view.doc.pages[0].panels[0].blocks[0].text);
			assert.ok(after.includes("==storm=="), "highlighted in the pop-out: " + after);
			void host;
		} finally {
			await page.evaluate(() => {
				for (const leaf of app.workspace.getLeavesOfType("storyteller-comic-view")) if (leaf.getContainer() !== app.workspace.rootSplit) leaf.detach();
			});
			await sleep(500);
		}
	});

	await test("projects: act dividers in the issue list; the bible feeds the characters window", async () => {
		await reset();
		const made = await page.evaluate(async (FILE) => {
			const plugin = app.plugins.plugins["storyteller-comic-drafter"];
			const s = plugin.settings;
			s.projects = s.projects.filter((p) => p.id !== "e2e-project");
			s.projects.push({ id: "e2e-project", name: "E2E Saga", folder: "Demo", exportFolder: null, issues: [FILE], dividers: [] });
			await plugin.saveProjects();
			await plugin.openProjects(s.projects[s.projects.length - 1]);
			return true;
		}, FILE);
		assert.ok(made);
		await sleep(800);
		await page.evaluate(() => Array.from(document.querySelectorAll(".st-proj-actions button")).find((b) => b.textContent.includes("Add divider")).click());
		await answerPrompt("Act I");
		await sleep(500);
		const rows = await page.$$eval(".st-proj-issues > *", (els) => els.map((e) => (e.classList.contains("st-proj-divider") ? "divider:" + e.textContent.trim() : "issue")));
		assert.deepEqual(rows, ["issue", "divider:Act I"]);
		// Move it above the issue.
		await page.evaluate(() => {
			const p = app.plugins.plugins["storyteller-comic-drafter"].settings.projects.find((p) => p.id === "e2e-project");
			p.dividers[0].before = 0;
			return app.plugins.plugins["storyteller-comic-drafter"].saveProjects();
		});
		await sleep(500);
		const rows2 = await page.$$eval(".st-proj-issues > *", (els) => els.map((e) => (e.classList.contains("st-proj-divider") ? "divider" : "issue")));
		assert.deepEqual(rows2, ["divider", "issue"]);
		// Bible: add MAYA, describe her, see it in the characters window.
		const bible = await page.evaluate(async () => {
			const plugin = app.plugins.plugins["storyteller-comic-drafter"];
			const p = plugin.settings.projects.find((p) => p.id === "e2e-project");
			await plugin.addToBible(p, ["MAYA"]);
			const f = app.vault.getAbstractFileByPath(p.bible);
			await app.vault.process(f, (md) => md.replace("## MAYA\n", "## MAYA\nThe last lighthouse keeper.\n"));
			return p.bible;
		});
		assert.equal(bible, "Demo/E2E Saga - Characters.md");
		const leaf = await page.evaluate((FILE) => {
			const l = app.workspace.getLeavesOfType("storyteller-comic-view")[0];
			app.workspace.setActiveLeaf(l, { focus: true });
			return !!l;
		}, FILE);
		assert.ok(leaf);
		await sleep(400);
		await page.evaluate(() => app.workspace.getLeavesOfType("storyteller-comic-view")[0].view.showCharacters());
		await sleep(600);
		const desc = await page.$eval(".st-chars-row .st-chars-desc", (e) => e.textContent);
		assert.equal(desc, "The last lighthouse keeper.");
		const suggestions = await page.$$eval(".st-root datalist option", (els) => els.map((e) => e.value));
		assert.ok(suggestions.includes("MAYA"));
		// Tidy up the test project and its bible.
		await page.evaluate(async (bible) => {
			const plugin = app.plugins.plugins["storyteller-comic-drafter"];
			plugin.settings.projects = plugin.settings.projects.filter((p) => p.id !== "e2e-project");
			await plugin.saveProjects();
			const f = app.vault.getAbstractFileByPath(bible);
			if (f) await app.vault.delete(f);
		}, bible);
	});

	const ok = results.filter((r) => r[0] === "ok").length;
	console.log(`${ok} passed, ${results.length - ok} failed`);
	await browser.disconnect();
	process.exit(results.length - ok ? 1 : 0);
})().catch((e) => {
	console.error(e);
	process.exit(2);
});
