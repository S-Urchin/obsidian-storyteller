import { App, Modal, Notice, setIcon } from "obsidian";
import { BibleEntry, CharacterStats, pageRanges } from "./characters";
import { PromptModal } from "./modals";

/** What the character list needs from the script view and the plugin. */
export interface CharacterHost {
	stats(): CharacterStats[];
	/** The project's bible, or null when the script isn't in a project. */
	bible(): Promise<BibleEntry[] | null>;
	projectName: string | null;
	jump(blockId: string): void;
	/** Renames a speaker in this issue; returns how many lines changed. */
	rename(from: string, to: string): number;
	openBible(name?: string): Promise<void>;
	addToBible(names: string[]): Promise<void>;
}

/**
 * Everyone who speaks in this issue: lines, words and pages, with their description from the
 * project's character bible. Click a name to go to their first line; rename them issue-wide.
 */
export class CharactersModal extends Modal {
	private filter = "";

	constructor(app: App, private host: CharacterHost) {
		super(app);
	}

	onOpen() {
		this.modalEl.addClass("st-characters-modal");
		this.titleEl.setText("Characters in this issue");
		void this.draw();
	}

	private async draw() {
		const el = this.contentEl;
		const stats = this.host.stats();
		const bible = await this.host.bible();
		const described = new Map((bible ?? []).map((e) => [e.name, e.description]));
		el.empty();

		const top = el.createDiv("st-chars-top");
		const search = top.createEl("input", { cls: "st-chars-search", attr: { type: "search", placeholder: "Filter names…", "aria-label": "Filter characters" } });
		search.value = this.filter;
		search.addEventListener("input", () => {
			this.filter = search.value;
			list.querySelectorAll<HTMLElement>("[data-name]").forEach((r) => r.toggle(r.dataset.name!.includes(this.filter.trim().toUpperCase())));
		});
		if (bible) {
			const open = top.createEl("button", { text: "Open character bible" });
			open.addEventListener("click", () => {
				this.close();
				void this.host.openBible();
			});
			const missing = stats.filter((c) => !described.has(c.name)).map((c) => c.name);
			if (missing.length) {
				const add = top.createEl("button", { text: `Add ${missing.length} to the bible` });
				add.addEventListener("click", () => void this.host.addToBible(missing).then(() => this.draw()));
			}
		}

		const list = el.createDiv("st-chars-list");
		if (!stats.length) list.createDiv({ cls: "st-chars-empty", text: "No one speaks yet. Dialogue and thought blocks with a speaker's name show up here." });
		for (const c of stats) this.row(list, c, bible ? described.get(c.name) ?? null : undefined);

		const offstage = (bible ?? []).filter((e) => !stats.some((c) => c.name === e.name));
		if (offstage.length) {
			list.createDiv({ cls: "st-chars-head", text: "In the bible, not in this issue" });
			for (const e of offstage) {
				const r = list.createDiv({ cls: "st-chars-row is-offstage", attr: { "data-name": e.name } });
				const text = r.createDiv("st-chars-text");
				text.createDiv({ cls: "st-chars-name", text: e.name });
				if (e.description) text.createDiv({ cls: "st-chars-desc", text: e.description });
				const go = r.createEl("button", { cls: "clickable-icon", attr: { "aria-label": "Open in the bible" } });
				setIcon(go, "book-open");
				go.addEventListener("click", () => {
					this.close();
					void this.host.openBible(e.name);
				});
			}
		}
		if (!bible) {
			el.createDiv({ cls: "st-chars-hint", text: "Put this script in a project (Projects tab) to keep a shared character bible for the series." });
		}
		if (this.filter) search.dispatchEvent(new Event("input"));
		window.setTimeout(() => search.focus(), 0);
	}

	/** One character: `desc` is their bible text, null if missing from the bible, undefined with no bible. */
	private row(list: HTMLElement, c: CharacterStats, desc: string | null | undefined) {
		const r = list.createDiv({ cls: "st-chars-row", attr: { "data-name": c.name, role: "button", tabindex: "0", "aria-label": `Go to ${c.name}'s first line` } });
		const text = r.createDiv("st-chars-text");
		text.createDiv({ cls: "st-chars-name", text: c.name });
		const pages = c.pages.length ? ` · page${c.pages.length === 1 ? "" : "s"} ${pageRanges(c.pages)}` : "";
		text.createDiv({ cls: "st-chars-meta", text: `${c.balloons} line${c.balloons === 1 ? "" : "s"} · ${c.words} word${c.words === 1 ? "" : "s"}${pages}` });
		if (desc) text.createDiv({ cls: "st-chars-desc", text: desc });
		else if (desc === null) {
			const add = text.createEl("button", { cls: "st-chars-link", text: "Not in the bible: add" });
			add.addEventListener("click", (e) => {
				e.stopPropagation();
				void this.host.addToBible([c.name]).then(() => this.draw());
			});
		}
		const go = () => {
			this.close();
			this.host.jump(c.blocks[0]);
		};
		r.addEventListener("click", go);
		r.addEventListener("keydown", (e) => {
			if (e.key === "Enter" && e.target === r) go();
		});
		const rename = r.createEl("button", { cls: "clickable-icon", attr: { "aria-label": `Rename ${c.name} in this issue` } });
		setIcon(rename, "pencil");
		rename.addEventListener("click", (e) => {
			e.stopPropagation();
			new PromptModal(this.app, `Rename ${c.name} in this issue`, c.name, (to) => {
				const n = this.host.rename(c.name, to);
				new Notice(n ? `Renamed ${n} line${n === 1 ? "" : "s"} to ${to.toUpperCase()}. Other issues and the bible are unchanged.` : "Nothing to rename.");
				void this.draw();
			}).open();
		});
	}

	onClose() {
		this.contentEl.empty();
	}
}
