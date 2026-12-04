# Same page: the terminal and beside

Package 3 of the round "Same page" (branch `build/sp-3-beside`, from `build/sp-1-service`). Sections 3.1 and 3.2 of `align52-work/briefs/same-page.md`: the strip under an agent's terminal, Open beside, the pairing of a terminal with the Project pane, and the task field that addresses the paired terminal.

## Built

- **The strip under a terminal** (`deck.tsx` `PutsStrip`, words in `beside.ts` `putWords`). Under the terminal in front, from `PlanPage.puts` of its session: up to three thumbnails of the newest entries, one sentence, and the key "Open beside" with its chord (⇧⌘U on the Mac, Ctrl+Shift+Y on Windows, spelled by `keys.ts`). The sentence names what the session did: "Claude Code put 3 things, set 1 rule and made 1 assumption in Rehearsal timer"; several parts: "Codex put 3 things in Cue sheet export and 1 other part". The strip goes once the service no longer counts those entries as unseen, by whatever way they were seen. A pane shows one strip: an open question first, then a result, then this strip.
- **Words that are never cut.** Each piece is measured once per sentence and text size on one line, out of the flow; the pane's width then decides what stands: the thumbnails go first, then "and M other parts", and what is left wraps between words beside the key. No size observer.
- **Open beside** (`model.ts` `openBeside`, `layout.ts` `besideTerminal`, `main.tsx` command `open-beside`). The project's one Project tab moves into a pane at the terminal's right taking 60 % of the terminal's width (split ratio 40), wherever it stood before; its old pane closes if it held nothing else. The terminal's pane stays selected and keeps the keyboard. If Project already stands paired with this terminal, it becomes the tab in front of its pane and nothing moves. Project then opens the part and calls `showOnBoard(project, <newest entry>, {reading: true})`. Without unseen entries it opens at the part the session works in now (`page.working`), else the part this window last saw it write to, else the board. With the plan in its own window, the host brings that window forward with `at: 'beside:' + JSON {project, key, part}`, and that window opens the part the same way (`main.tsx` `arrive`).
- **The pairing** (`model.ts`). Made only by Open beside: the terminal, its pane and the Project pane. It ends when Project leaves its pane (to another pane or its own window) or the terminal leaves its pane, which includes either pane closing; it is checked on every layout change and on every read. A terminal without a running agent session pairs to nothing. Exported: `besideOf(project)` (terminal and session) and `besideSession(project)`.
- **The task field addressed to the paired terminal** (`capture.tsx`, `rings.tsx`, the composer block of `project.tsx`). The who-place shows the agent's mark, its name and the terminal's title (the tab's name). The key reads "Send to terminal". The words go as a follow-up (`session_id`) with `about` holding the keys of the selected entries, one chip each; with nothing selected inside a part, the part is the one chip. No `board_context` and no `work_at` go with it. A chip's × takes a selected entry out of the selection, or the part out of this field. While that session has an open question of its own, the field keeps the words, sends nothing, and says in place of the key: "Claude Code waits for an answer in its terminal." Without a pairing the field starts a new task as before.
- **Fixtures and check.** `instrument-fixtures.cjs` `scene('beside')`: cuegrid with Claude Code (three things, one rule, one assumption in Rehearsal timer) and Codex (three things in Cue sheet export and Stage clock), one above the other, and the plan page with `puts` derived from the unseen writes. `scripts/beside-check.cjs` runs in the `workspace` lane in Chromium and WebKit; with a directory argument it photographs every state at 1440 by 900, device scale 2.

## Turned

- The sentence joins what the session did with commas and "and" in one sentence: "put N things", "set N rules", "made N assumptions". N counts all its unseen entries across parts; the part named is the part of its newest entry. Entries of the whole project name the project ("in cuegrid") and open Project at the board.
- A thumbnail is the drawing of the tool that makes the entry's kind (the tool tray's), in a small tile; a mock shows the picture glyph, not the picture.
- The strip keeps the look of the question and result strips (a hairline above, the pane's ground), not the boxed strip of the mock.
- Today a question and a result could both stand under one terminal; now the question stands alone until it is answered.
- The terminals' window reads the plan also while the plan is out in its own window, so the strips still show there.
- The key pressed in a preview's tab acts for the preview's terminal; pressed in Project, it acts for the paired terminal or the one last used, and the keyboard stays in Project.
- Open beside empties the selection before it opens the part: going into a part starts with nothing selected there.
- The key of the paired field reads "Send to terminal". The terminal's title stands after the agent's name in a quieter tone, cut after 18 characters with its whole name in the control's title; the agent's name is never cut.
- One chip stands in the field's line when the field is 760 px or wider; several chips, the waiting sentence or a narrower field give chips and keys a row of their own under the words, where chips wrap between words.
- The field waits only for a question the agent itself asks (`source: 'agent'`), exactly where the service refuses a follow-up (`core/src/state.rs` `unfit`); a permission request does not stop it.
- After a send the selection empties, as it does for a new task with the board's selection.
- The pairing lives in the window's memory for the visit; it is not stored with the layout.

## Waits

- **Framing at reading size** is package 2's `showOnBoard(…, {reading: true})`. Until the join, `showBeside` passes the option through a cast, and the photographs show the part in today's part view, not the canvas. The join photographs "after Open beside" again against target 2.
- **The keyboard with the plan in its own window.** The host's `front` gives that window the keyboard (`host/src/workspace.rs` `make_or_raise` calls `set_focus`). Keeping it in the terminals' window needs a host change: a `front` that raises without focus. Rust is outside this package; not done.
- Ctrl+Shift+Y was not pressed in a Windows web view; the key table and its spelling are covered by `keys.test.ts`.
- Real agents receiving the words and the reference lines (proof D) are not verified here.

## Seam

- `model.ts` `showBeside`: drop the cast around `showOnBoard` once `board-view.ts` takes the third parameter.
- `besideOf(project)` / `besideSession(project)` from `model.ts`; the composer block of `project.tsx` reads `besideOf`, `label` (one added import line) and `selection(project)`. The canvas must keep its selection in `selectBoard` and empty it when the scope changes, as the specification says.
- The strip goes because opening a part acknowledges its new entries (`project.tsx` visit effect → `plan.seen`) and the service then drops them from `puts`. If the canvas changes how entries are acknowledged, the strip follows the service unchanged.
- `beside.ts` `entryOf` names a key by element, canvas board (`PlanPage.canvases`), pin on any canvas, point or picture; chips and thumbnails use it.
- `beside-check.cjs` finds the opened part by `planFor(project).review` and the part's name in the Project page's `h1`; if the canvas renames that heading, the join adjusts those two lines.
- Photographs: `node scripts/beside-check.cjs output/same-page/beside` and the same with `--webkit`.

## Done when

1. The strip with thumbnails, words and key: `beside-check` "Claude Code at full width", "Codex at full width"; `output/same-page/beside/*-01-strip.png`.
2. Words never cut down to 360 px, shortening by rule: `beside-check` at 720, 480 and 360 px; `*-02-strip-360.png`.
3. One strip per pane: `beside-check` "the question strip stands alone under its terminal".
4. Open beside at 60 %, pairing, keyboard in the terminal, the part: `layout.test.ts` "Open beside puts Project…", `beside-check` after the click; `*-03-open-beside.png`.
5. Already paired, and the key without a strip: `beside-check` "a paired Project pane stays where it stands", "the keyboard stays in the terminal".
6. The second terminal takes Project over: `beside-check`; `*-07-takes-over.png`.
7. The pairing ends when Project moves; a shell pairs to nothing; nothing written opens the board: `beside-check`.
8. The paired field, one chip and three, sent with `about` and no brief: `beside-check`; `*-04-paired-one-chip.png`, `*-05-paired-three-chips.png`.
9. The field while the agent waits: `beside-check` "Return sends nothing while the agent waits"; `*-06-waits.png`.
10. The plan in its own window: `beside-check` the `front` call and the arrival; `*-08-plan-window.png`.
