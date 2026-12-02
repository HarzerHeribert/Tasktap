# Many views: the Document, and one entry found in every view

Package D of the work order `tapped-work/briefs/views-build.md` (branch `build/mv-doc`, from `build/same-page`): windows 1 and 2 of the proposal the owner approved ("sieht super aus den will ich haben"). The Document reads the plan from the first part to the last; an entry selected in any reading is found, lit and in sight, in the reading the person switches to.

## The Document

`ui/src/workspace/document.tsx`, `document.css`, `document-read.ts` (with `document-read.test.ts`). "Document" stands in the Project view switch between List and Rules whenever the page carries the service's reading order (`PlanPage.document`); it opens like the Rules and the Record, as its own page with "tapped › Document" and "esc Board".

- **One reading order.** `readDocument(page)` turns the service's `document` into chapters: what belongs to the whole project (purpose, vision lines, its looks, pins, rules), then every part in the order the service gives. Inside a part the sections come as the service lists them, under the headings To be built, What it looks like, Pinned, Rules, Assumed and Still open. Consecutive entries one board draws are one drawing; a pin docked under that board reads after it as itself. An entry the page no longer holds is left out. Nothing is ordered or kept by the window.
- **Every paragraph is an entry.** One column for the writer's mark (lit while new, grey once seen) and one for the words, as on the other readings. The purpose stands in the thought role; a vision line with its name in a column of its own; a part's sentence opens its chapter; a package with its name, its state, its outcome and what it leaves out, settles first, reuses and depends on; a proof with its sentence and "Shown by `command`" (how it is shown, not that it passed); a rule with its ground ("You said “…”", "Your rule.", "Proven by …", "No ground, so it binds no one."); an assumption with "Claude Code assumes this, and it binds no one."; an open point with its kind; a question; a pin with its sentence and, while selected, its detail.
- **What it looks like.** A picture stands whole: its own size at its own density up to the canvas's cap (960 by 960), its proportions kept, never wider than the column, one hairline, nothing cut and no inner scroll, its sentence under it. A drawing is drawn by the diagram module's public entry (`Diagram` in `ui/src/draw/diagram.tsx`) on the board surface the canvas uses, for whatever drawn kind `page.canvases` gives; the sentences of its entries follow it as rows, each an entry of its own. A drawing wider than the column scrolls sideways in its own row, as the List's flow does; a diagram above the module's limits is refused in its one sentence.
- **The outline.** A narrow column of the parts, "Purpose" first under a hairline, each with what is new in it ("18 new") and the still mark of an agent working there now (`page.working`, its name in the row's title). The part being read is lit as the person scrolls, and the part of an entry brought from another reading is lit on arrival; a press brings that part to the top. Under 760 px the outline steps back and the text takes the width; under 600 px the heading leaves the new count to the parts' headings and the marks; on a phone's width a vision line's or a drawn entry's name stands over its sentence.
- **New since you last read.** The service's unseen marks, counted in the header ("53 new since you last read"), per part in the outline and on each part's heading, and marked "new" where they stand. The marks hold for the whole visit, so nothing changes under the reader. An entry that stood at least half in view for 0.8 s counts as read when the person leaves: the board, the List and the next visit no longer mark it new. Selecting an entry acknowledges it at once, as in the other readings.
- **No editor, no version, no approval.** A selected entry shows one quiet key, named by where it goes and what happens: "Show on Core’s canvas" (`showOnBoard` at reading size: the canvas opens on the entry, opened from its badge), "Show on the board" for what stands on the project board, "Open package", "Show in Rules" for a rule of the whole project, "Show in the List" for a question. A double press does the same. Enter and Space select, the arrow keys walk the entries, Escape lets the selection go.
- **Calm, and live when an agent writes.** At rest nothing runs. When an agent's write arrives (the arrivals' own test, `agentWrote` in `arrivals.ts`) a new entry in view settles in by opacity and 8 px (`--draw-settle`, 70 ms apart, within the burst's 1.2 s), a changed sentence shows its old words struck for a second and then the new ones (the canvas's own times), and what lands out of view is only marked new. With reduced motion or still effects an arrival is its end state with one still outline for `--draw-still`. The reading place never moves: what stands at the top of the view keeps its place while anything above it changes size (an arrival, a picture that loads, a sentence that changes). The window keeps it by hand in both engines (the scroller's own anchoring is off, WebKit has none): after every render of the Document, after each step of a changed sentence and each picture that learns its size, in the same frame, with a size observer for anything else; the view's own scrolling (to an entry brought from another reading, or to keep the place) never picks a new reading place, only the person's does. An entry brought from another reading stands in the middle of the view and stays there while the pictures above it load.

### Measure and line height, chosen on his plan

Running text is the text role (13 px, the app's type scale) on a 21 px line and a measure of 520 px, about eighty characters, scaled with the person's text size. Tried on his plan's Core rules beside it: 720 px on 18 px (the dense rows: lines of 115 characters, the eye loses the next line), 600 px on 20 px (95 characters, still long), 480 px on 22 px (comfortable but airy, more lines for one-sentence rules). The purpose stands in the thought role (20 px), a part's name and its sentence in the question role (16 px), labels and grounds in the small role in the secondary tone (8 : 1). Drawings and pictures may take the column's whole width (884 px at 1440).

## One entry found in every view

Where the selection was dropped, and the repair:

| Switch | Before | Now |
| --- | --- | --- |
| Rules to anything | the Rules kept their own selection and dropped it on leaving | the Rules open on the entry selected elsewhere (under Assumptions for an assumption) and their selection is the one carried |
| List to anything | the List's selection was the page's own and never left it | selecting a row carries it |
| A canvas to the project board | going out of a part emptied the board's selection | the board's selection still starts empty on another canvas (Escape, Delete and ⌥⌘Z act on it there), and the carried entry outlives it |
| An opened badge on a canvas | opening an entry from its badge selected nothing | it carries the entry |
| The Record | opened at its top | opens the run that holds the newest line that wrote the carried entry and stands on it; pressing a line carries its entry |
| Back to the Board from the Rules, the Record, the Document, or from the List by the switch | the project board as it was | the carried entry is found on the board: on the project board where it stands there (the camera brings it into sight and rings it), or on its part's canvas with its badge opened, as the proposal's first window shows; an entry no board shows (a package, a question) stays carried for the readings that show it |

The mechanism lives with the board's own selection (`ui/src/workspace/board-selection.ts`): `carry(project, key)` and `carriedEntry(project)`; `selectBoard` carries a single selection and lets go of none or several. Every reading reads the carried entry on arrival and carries what the person selects there; the travel to the board is `showOnBoard`. Each reading lights the entry its own way, as the app's tokens give it (`--sel` behind the row, the opened entry on a canvas).

## What of the mock changed, and why

- The entry's way stands while the entry is selected, at its right where there is room and under its words where there is not; the mock showed it under the pointer. Nothing appears or moves under a passing pointer, and the key is one press from the keyboard.
- The margin holds the writer's mark, not a glyph per kind: the app's rows put the writer's mark in one column and the words in the next, and the section headings name the kind.
- The Core's components are drawn by the diagram module and their sentences follow the drawing, where the mock listed them without a drawing: the work order asks for every drawing drawn as on the canvas.
- An open point's kind stands under its sentence, like a rule's ground, where the mock put it before the sentence.
- A package's state reads as the app names it ("Draft"), not "Draft, not sent to a worker".
- The views switch stands on the project board and the List, as today; the Rules, the Record and the Document leave by "esc Board", which finds the carried entry on the board. The mock's first window drew the switch over the Rules.
- The working mark in the outline is the agent's still mark; the mock's spinning ring would loop without a cause.

## Needs that could not be provided

- **The last outcome of a proof.** Not in this build (the work order): a proof keeps its command, not whether it passed. The Document says how a thing is shown ("Shown by `cargo test …`").
- **A part's own reader and finish line.** Not in this build: For whom and Done when exist once, for the whole project, and read there.
- The reading order of the parts was the third need; the service gives it (`document-service.md`).

## Limits

- A drawing wider than the column scrolls sideways in its own row; at a phone's width the Core's states drawing does, with no fade at the edge where it continues.
- The Document carries no task field: asking an agent about an entry goes by its way to its canvas or to another reading, where the task field stands. The mock drew none.
- The view switch stands where it stood (the project board and the List); the Rules, the Record and the Document leave by "esc Board".
- What counts as read is my choice, not measured with the owner: at least half the entry in view for 0.8 s.
- A removed entry goes at once, with the reading place kept; the canvas lets a removed board fade where it stood.
- An entry no board shows (a package, a question) is not found on the Board; it stays carried for the List and the Document, which show it.
- Native checks were not run.

## Seam

Shared files this package touched, each in its smallest hunk: `ui/src/workspace/project.tsx` (the switch's Document key and route, the Board reached from another reading, the List's and the Record's selection carried), `board-selection.ts` (`carry`, `carriedEntry`; `selectBoard` carries), `board.tsx` (an entry opened from its badge carries), `part-list.tsx` (the List's arrival reads the carried entry), `project-rules.tsx` (the Rules' arrival and selection), `project-record.tsx` (the Record's arrival by place), `ui/package.json` (the new unit test), `scripts/ci-pages.sh` and `scripts/workflows-test.rb` (the two new checks in the workspace lane, both engines). The diagram module and the service are untouched; another package's drawing kinds render here through `Diagram` when their board carries a drawing, and their surface comes from `draw.css` by `data-kind`.

## Proven by

- `scripts/document-check.cjs` (new, workspace lane, both engines), on `scripts/document-fixture.cjs` (the canvas project with vision lines, a rule of the whole project on the person's words, Claude Code working in the Core, a record of one line per agent's entry and the reading order with the Core second where the plan lists it last): the entries in exactly the service's order; every kind of entry; the timer's six section headings; a package's name and state, a proof's command, a point's kind, a question; a rule on the person's words, the person's own, one without a ground, one proven by a file and line, the project's rule, an assumption; six or more pictures whole (own proportions within 1 %, the picture filling its frame, no inner scroll, not past the column, not past its own capped size, the phone's page whole at 960 px high); seven drawings without a fault by the module's own fault reading and the 26 states refused; the outline's counts and header total from the unseen marks, the Core's working mark and its title; the ways named for a package, a question, the project's rule, a pinned note, a part and a rule, one at a time, the lit fill, and Show on Rehearsal timer’s canvas opening the rule beside its board; an agent's write (a new rule and a changed sentence above, a new assumption in view) sampled every frame: the reading place moved in none of about 290 frames (Chromium) and 146 (WebKit), the assumption settled in, the old words were struck; nothing running at rest before and after; the same with reduced motion: nothing moved, the still outline stood; leaving counts what stood in view as read and not what never came into view; at 720 and 390 px the outline steps back, nothing scrolls sideways and the way stands under the words.
- `scripts/one-entry-check.cjs` (new, workspace lane, both engines): each of the five readings once as the place of selection and once as the place it is found: Rules to the canvas (the badge opened, the board's selection), the canvas to the List, the List to the Document, the Document to the Record (the run opened, the line lit), a canvas badge to the List, the List to the Document, the Document to the Rules (under Assumptions), the Record to the Document; each found entry whole inside its view.
- `ui/src/workspace/document-read.test.ts`: chapters and blocks in the page's order, a drawing holding the entries its board draws and a docked pin after it, a picture with the sentence of the entry that holds it, a page without the order.

## Photographs

His plan (a copy of `tapped-review` served by this branch's service), Chromium and WebKit at device scale 2, 1440 by 900 and 390 wide, in `/Users/eneas/projects/tapped-work/shots/document/`: the Document's top, the Core, its pictures, its rules, the Project surface, the Core's rule selected with its way, the canvas reached by it, the List, the Rules and the Record each opened on that rule, the Document opened on it again, and the narrow Document. The fixture's photographs come from `node scripts/document-check.cjs --pictures <dir>` and `node scripts/one-entry-check.cjs --pictures <dir>`.

## Verification

On the branch's last code (commit 7a1bd331), one command after the other; each page lane with a fresh short `RUNNER_TEMP` and `CI=true`. `core/` is unchanged by this package, so its cargo commands were not run.

| Command | Exit | Time |
| --- | --- | --- |
| `cd ui && npm run check` (types, 112 unit tests) and `npm run build` | 0, 0 | 8 s |
| `node --check` on every `scripts/*.cjs` | 0 | 5 s |
| `ruby scripts/workflows-test.rb` | 0 | 3 s |
| `scripts/ci-pages.sh workspace-pages` | 0 | 10 min 52 s |
| `scripts/ci-pages.sh layout` | 0 | 9 min 10 s |
| `scripts/ci-pages.sh integration false` | 0 | 10 min 36 s |
| `scripts/ci-pages.sh integration true` | 0 | 11 min 57 s |
| `scripts/ci-pages.sh behavior` | 0 | 20 s |

An earlier `workspace-pages` run on the first three commits also passed (11 min). Faults found on the way, repaired before the runs above: the reading place moved by one line when a changed sentence's struck words gave way to the new ones (the scroll event of the view's own correction picked a new reading place before the size observer could correct; the view's own scrolling no longer picks one, and each step corrects in its own frame); the Document opened on its top instead of on the entry brought from another reading (the page's own scroll on a change of view found no pointed entry); on his plan the entry brought there drifted out of view as the pictures above it loaded (the view's first scroll to it picked a new reading place); the outline stood on Purpose after such an arrival; the outline did not step back under 760 px (a later rule set its display); a command in a ground scrolled the Document sideways at 390 px. None failed once and passed alone.
