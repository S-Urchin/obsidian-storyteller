# Storyteller Comic Drafter

Write comic scripts in Obsidian with drag-and-drop pages, panels and lettering blocks, keep a series of issues in order, and export each script to an editable Word file.

Scripts are `.comic` files with their own editor. The layout follows Greg Pak's comic script template: Courier 12pt, `PAGE ONE`, `Panel 1:` running into its description, and numbered dialogue hanging at 2".

![The editor: block palette, pages list, script and comments](docs/editor.png)

**New in 0.8.0:** [find & replace, a character list and bible, blank pages for forewords, spreads, page templates, act dividers and zoom](#whats-new-in-080).

**New in 0.7.1:** [float a reference image](#floating-images) in a window you can drag and resize while you keep writing, a tidier image button, *Add image to panel…* in the right-click menu, and every setting in Obsidian's settings search.

**New in 0.7.0:** [reference images on any line](#reference-images), an idea by Yodamon.

**Contents:** [What's new](#whats-new-in-080) · [Quick start](#quick-start) · [Writing](#writing) · [Reference images](#reference-images) · [Organising a script](#organising-a-script) · [Projects](#projects) · [Exporting to Word](#exporting-to-word) · [Keyboard shortcuts](#keyboard-shortcuts) · [Settings](#settings) · [Install](#install) · [Tips](#tips) · [Privacy](#privacy) · [Credits](#credits)

## What's new in 0.8.0

### Find & replace

Press **Ctrl+F** to find, **Ctrl+H** to replace, or click the search icon. Matches are highlighted on the page, and **Enter** / **Shift+Enter** step through them. Search all text, only lettering, only descriptions, or just one character's lines, with *match case* and *whole words* options. Replacing keeps bold, italics and highlights, and comments stay on their words. **Ctrl+Z** undoes a *Replace all* in one step.

![Replacing a word everywhere, then searching only MAYA's lines](docs/find.gif)

### Characters and the character bible

Click the people icon in the toolbar to see everyone who speaks in this issue: their lines, words and pages. Click a name to jump to their first line, or the pencil to **rename them throughout this issue** (other issues stay as they are).

Scripts in a [project](#projects) share a **character bible**: a Markdown note (`<Project> - Characters.md` in the project folder) with a `## NAME` heading per character. The character list shows each description, adds missing characters for you, and the names are suggested as you type a speaker.

![Opening the character list and renaming MAYA to MAYA CHEN](docs/characters.gif)

### Deleting a character's line asks first

Deleting a dialogue or thought block with a speaker offers to keep the words instead: change the block's type, make it freestyle without a name, or give it to another speaker. You can still delete it, and turn the question off (*Settings → New pages and panels*).

![Deleting MAYA's line and keeping the words as a freestyle block](docs/delete-line.gif)

### Blank pages, spreads, page templates and zoom

- **Blank pages** have no number and no panel labels, for a foreword, afterword or notes. Right-click a page → *Insert blank page before*, or tick *Blank page* on any page. Page numbering skips them, in the editor, Read mode and Word.
- **Spreads:** right-click a page → *Double-page spread*. It becomes `PAGES FOUR–FIVE` and the pages after it move on by one.
- **Page types** in the palette's Structure group: a default page, a blank page, an *n-panel page* (it asks how many), and your own templates. Right-click any page → *Save page as template…*; right-click a template to rename or delete it.
- **Zoom** the paper with **− 100% +** in the toolbar or **Ctrl+scroll**. It doesn't change the export.

![Adding a foreword page, making page one a spread, adding a 3-panel page and zooming](docs/page-types.gif)

### Act dividers in Projects

Group a series' issues into acts or parts: *Add divider* under the issue list, or right-click an issue → *Add divider above…*. Drag issues across dividers or move them with the menu; drag a divider onto an issue to move it. Issue numbers stay continuous.

![Adding Act I and Act II, then moving issue 2 into Act II](docs/acts.gif)

### Fixes

- Typing in a script opened in its own window (*Open in new window*): Backspace no longer sends the cursor to the start of the text, and selecting words for highlighting works.
- **0.8.1:** comments line up with their words at any zoom (they drifted down the page when zoomed). The cards are simpler: a short summary until you click one, then it opens and slides to its line. The grey column behind them is gone.
- **Next update:** small fix: a page, panel or block no longer stays greyed out after a very quick drag, or after a cancelled drag in its own window.

## Quick start

1. **New script:** click the book icon in the ribbon, or right-click a folder → *New comic script*.
2. **Write:** type the panel description after `Panel 1:`. Add dialogue, captions and SFX with the **+** buttons under a panel, or drag them in from the palette on the left.
3. **Review:** press **Ctrl+E** to see the script as it will print.
4. **Export:** click **Export .docx**. The Word file opens, ready for final edits.
5. **Writing a series?** Click the library icon in the ribbon to open **Projects** and keep your issues in order.

Press **?** in the editor at any time for help and every shortcut.

## Writing

- **Pages → panels → blocks.** Page, panel and balloon numbers fill themselves in and update as you rearrange.
- **Block palette.** Description, Dialogue, Caption, Thought, SFX and Freestyle, plus any block types you make. Save finished blocks to reuse them, and group them into sections.
- **Quick-add row.** Star (☆) the blocks you use most and they appear as **+** buttons under every panel.
- **Speaker field.** Type `MAYA (off)` and it splits into speaker and modifier. Names autocomplete from the script.
- **Formatting you see as you type.** Bold, italic, underline and highlights in five colours, from shortcuts or the bar over selected text. No `**` markers to type, and styles combine.
- **Freestyle blocks** for anything else (title cards, TO BE CONTINUED, notes): align, indent, box or resize them.
- **Reference images** on any line, kept beside the page (see [below](#reference-images)).
- **Read mode** (Ctrl+E) shows the clean script. Double-click any line to edit it.

![Adding a line of dialogue, then bolding and highlighting words](docs/writing.gif)

## Reference images

Attach a sketch, layout or character reference to any line of the script, so the artist sees exactly what you mean. *This was Yodamon's idea.*

![Adding a sketch to a line, enlarging it, then hiding it to a chip](docs/images.gif)

- **Add:** hover a line and click the image button that appears just outside the paper's left edge, then pick a PNG, JPEG, GIF or BMP from your vault. One image per line.
- **Right-click** any line for *Add image to this line…*, *Replace image…*, *Float image* and *Remove image*. *Add image to panel…* puts an image on the panel's first line without one, or on a new description line if every line already has one, so a panel can hold as many as you need.
- **See it:** the thumbnail sits in a column left of the paper, level with its line, the way comments sit on the right. Point at it to highlight its line.
- **Enlarge** by clicking the thumbnail or the ⤢ button.
- **Float** it to keep it in view while you write ([see below](#floating-images)).
- **Hide** it to a small chip when you need the room, and show it again any time. The choice is saved with the script.
- **Replace** or **remove** it with the thumbnail's buttons (Ctrl+Z brings it back). The image file stays in your vault.
- **The page stays clean.** Images never appear on the page, in Read mode or in the script part of the Word file, so what you see is still what Word gets. To send them along, see [Exporting to Word](#exporting-to-word).
- Renaming or moving an image in your vault updates every script. A missing image says so instead of disappearing.

### Floating images

Keep a reference in view while you write: click a thumbnail's picture-in-picture button, choose *Keep open while writing* in the enlarged view, or right-click the line → *Float image*.

![Floating a sketch, dragging it beside the page, resizing it and typing while it stays open](docs/float.gif)

- **Move** it by its title bar and **resize** it from the bottom-right corner.
- **Keep typing:** clicking the window never takes the cursor out of your line.
- Open as many as you like. Each stays put through edits and in Read mode, and closes with its ×.

## Organising a script

- **Drag anything.** Move blocks, panels and pages with the ⠿ grip, even into another page.
- **Pages list.** Jump to a page, drag to reorder, or collapse it to a rail of page numbers.
- **Swap or move pages** from a picker, without dragging (right-click a page).
- **Comments** in a margin like Google Docs. Comment on a whole item or on just some words (Ctrl+Alt+M), reply in threads, and link notes with `[[links]]`.
- **Revise, pin and lock** any page, panel or block from the right-click menu.
- **Undo** every change, deletes included.

![Commenting on a word, then replying](docs/comments.gif)

| Dragging a block | Read mode |
| --- | --- |
| ![Dragging the SFX block up; balloon numbers follow](docs/drag.gif) | ![Read mode, then double-clicking a line to edit it](docs/read.gif) |

## Projects

A project keeps a series together, like Longform but simpler. Open the **Projects** tab with the library icon in the ribbon, or *Open comic projects* in the command palette.

![Creating a project from a folder of scripts, moving the Annual to the end, then adding issue #4](docs/projects.gif)

**Setting up**
- **Click + to make a project.** Give it a name, a **scripts folder** for its `.comic` issues, and a **Word files folder** for its exports (a vault folder, or any folder on your computer in the desktop app).
- **Existing folders work.** Scripts already in the folder become issues, numbered by file name ("Issue 2" before "Issue 10"). Subfolders count too.

**Issues**
- **Numbered in reading order.** Drag an issue to reorder, or right-click → *Change issue number…*.
- **One project per issue.** An issue can't be added to a second project.
- **New issue** creates the next one ("The Lighthouse - Issue 4") in the project folder and opens it.
- **Nothing gets lost.** Renaming or moving an issue keeps its number. Scripts added to the folder later wait under *Not in the index*, ready to add. *Remove from project* never deletes the file.
- **Add a script from anywhere:** right-click a `.comic` file → *Add to project…*.

**Exporting**
- **Export .docx** on any issue saves it straight to the project's Word folder.
- **Export all** writes every issue's Word file in one go.

**Stats**

<img src="docs/stats.gif" alt="The Stats tab: totals, averages, pages and words per issue, the cast and a table of issues" width="344" align="right">

- **Totals:** issues, pages, panels and words.
- **Averages:** pages per issue, panels and words per page, balloons per panel.
- **Warning signs:** the most crowded panel, open comments and pages marked for revision.
- **Per issue:** bar charts of pages and words. Click a bar to open the issue.
- **Cast:** every speaker by number of balloons, and which issues they appear in (hover).
- **Table** of every issue with totals.

Stats update as you write.

<br clear="right">

## Exporting to Word

- **Export .docx** writes the template's styles: a page break per comic page, margin comments, red `[REVISE]` markers and your highlights.
- **The script never contains images.** To send [reference images](#reference-images) along, turn on *Settings → Word export → Visual references appendix*: after the script, a new page shows each image (scaled to fit) under its page and panel, with the line it belongs to. Hidden images are included. Off by default. GIFs export as a still image; a missing or unreadable attachment stops the export with an error.
- **Opens in Word** when done (you can turn this off).
- **Choose where files go.** Add vault folders, *next to the script*, or folders on your computer. The ▾ arrow beside the button picks one and remembers it. Projects can have their own folder.

![Export folder menu](docs/export-menu.png)

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl/Cmd + B / I / U | Bold / italic / underline |
| Ctrl/Cmd + Shift + H | Highlight |
| Ctrl/Cmd + Alt + M | Comment on the selected words |
| Ctrl/Cmd + E | Edit / Read mode |
| Ctrl/Cmd + F / H | Find / find and replace |
| Ctrl/Cmd + scroll | Zoom the paper |
| Ctrl/Cmd + Enter | New block of the same type |
| Ctrl/Cmd + Shift + Enter | New panel |
| Alt + ↑ / ↓ | Move the current block |
| Alt + PageUp / PageDown | Previous / next page |
| Ctrl/Cmd + Z / Shift + Z | Undo / redo (outside text fields) |
| ? or Ctrl/Cmd + / | Help and all shortcuts |

Commands in the command palette: *New comic script*, *Open comic projects*, *New issue in the current project*, *Export current script as .docx*, *Find and replace in this script*, *Show characters in this issue*, *Add blank page at the start (foreword)*, *Zoom in / out*, and more.

## Settings

| Section | What you can change |
| --- | --- |
| Block types | Your own block types, and which blocks a new panel starts with |
| New pages and panels | Panels on a new page, blocks in a new panel, asking before deleting a character's line |
| Numbering | `PAGE ONE` or `PAGE 1`; balloon numbers per page, per panel, or off |
| Editor appearance | Draft font and size, light / dark / auto paper, animations, your name |
| Word export | Comments, revision markers, highlights, visual references appendix, page breaks, Word font, open after export, export folders |
| New scripts | Folders new scripts can be created in |

Project folders are set per project, from the ⚙ button in the Projects tab. On Obsidian 1.13 or newer, every setting also turns up in Obsidian's settings search.

## Install

**From a release:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/S-Urchin/obsidian-storyteller/releases/latest) into `<vault>/.obsidian/plugins/storyteller-comic-drafter/`, then enable *Storyteller Comic Drafter* under *Settings → Community plugins*.

**From source:**

```bash
npm install
npm run build   # then copy main.js, manifest.json and styles.css as above
```

`npm run dev` rebuilds on save, `npm run lint` runs Obsidian's review rules and `npm test` runs the unit tests.

`npm run test:images-ui` checks reference images in an isolated Chrome instance with a stubbed Obsidian host; it never opens a vault. Set `CHROME_PATH` if Chrome is not at its default Windows location. `npm run test:e2e` still requires a running Obsidian test vault (see the test file's setup instructions).

Needs Obsidian 1.5.7 or newer.

**Check a download:** releases are built by GitHub Actions from the tagged source and come with signed build attestations. To confirm a file is the one built from this repository, run `gh attestation verify main.js --repo S-Urchin/obsidian-storyteller` (the same works for `styles.css` and `manifest.json`).

## Tips

- **Can't see the .docx in Obsidian?** Turn on *Settings → Files and links → Detect all file extensions*, or use **Show in file manager** in the export message.
- **Exact template match:** set *Word font* to Courier Final Draft if you have it.
- **Touch screens:** long-press → *Move up / Move down* instead of dragging.
- **Spelling suggestions:** Shift+right-click inside text for the normal menu.

## Privacy

- No network access and no telemetry.
- Reads and writes your `.comic` scripts and the `.docx` files you export, and reads vault images you attach as references. Image files are never modified or deleted by the plugin. Files leave the vault only if you choose an export folder on your computer.
- Project lists and settings are stored in the plugin's own `data.json` in your vault.

## Credits

- **Reference images** were Yodamon's idea. Thank you!
