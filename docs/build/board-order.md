# Board order, the join: one sentence on the board, open points as the backlog, the List as the way to the board

## Built

- **Merged** `build/bo-entries`, `build/bo-points` and `build/bo-outline` into `build/board-order`, in that order, each as a merge commit of its own. Entries and Points merged without a conflict (the generated `protocol.ts`, `project.rs`, `board.rs`, `challenge.rs` and `project_plan.rs` merged line by line: `BoardItem.by_person` and `ChallengePoint.detail` sit in different types). The one conflict was `scripts/workflows-test.rb`, where Entries and Outline each added one check to the list of checks that run in both engines; the list keeps both (`entries-check` and `outline-check`). `scripts/ci-pages.sh` merged by itself: `both entries-check` in the board lane, `both outline-check` in the workspace lane. Outline's ring rules and Entries' dock rules in `board.css` merged by themselves.
- **One detail block.** `EntryDetail` from `board-pin.tsx` is the detail on the board, in the part view's Challenges and pins, and in the List; the stand-ins are gone with their styles (`Evidence`, `.challenge-evidence`, `.evidence-whole` in Challenges; `Detail`, `.outline-detail` in the List). A point's evidence stands in the sentence's column of its row; in the List the detail stands under the sentence and the keys under the detail at every width.
- **The List's pins and notes** are one-sentence rows (`entryOf(item).sentence`, the speaker's mark by `writerOf`), and the selected row opens `EntryDetail` with the pinned words, the address, the file's name or the picture. A drawing's detail is its strokes, without the caption that repeats the sentence.
- **Show on board for a docked entry.** `boardTarget` returns a docked pin's own key while its part has a card on the board (no key otherwise); `showOnBoard` frames the part's card, the board selects the entry, and the ring stands on `[data-dock-key=…]` (on the row, or on its opened face while the detail shows). A free entry and a part ring on their card; a point and a plan entry go to their part's card.
- **The part view's pin editor** shows the sentence in a field with the hint "Sentence" and, for a note, its detail in a second light field with the hint "Detail", only while the note is edited. Keeping a changed sentence keeps the detail; an emptied detail makes the note its sentence.
- **A pinned text file keeps its name.** `tasktap project pin --file notes.md …` stores `PinBody::Note { words, file: "notes.md" }`; `read` prints the name above the text; the window's detail shows the name and then the text.
- **The opened face waits for the press to end.** Selecting an unselected entry by a press opens its detail when the press is released, and the opened line drags like the row beneath it, so a docked row or a free entry with detail drags onto the board, a terminal or the Composer again (found by `board-hands-check`: the opened picture lay over the row the drag started from).
- **Checks.** `board-hands-check`, `connection-check` and `look-project-check` follow the docked design and now run on GitHub: `both board-hands-check` and `both connection-check` in the board lane (group `integration`, real core), `check look-project-check` in the workspace lane (group `workspace-pages`); `workflows-test.rb` lists them, each exactly once per engine, on the same five Macs. `outline-check` now also drives Show on board for a docked note and asserts the ring on its row, the part in view, and the detail under its sentence; `entries-check` asserts that the part view's editor keeps a note's detail; `points-sheets` reads the shared block.
- **The site's frozen demo** is photographed again from the joined window (`render-site.cjs`, stamp checked by `verify-pages.cjs --fresh --stamp`). The landing page's note plane is now the timer's dock: the note made at the timer is a row under its card, so the plane is that row, cut after the card so its place takes the board's ground.
- **The guide** (`docs/project-command.md`) says that a pinned text file's detail is its name and its text, and that `read` prints the name above the text.
- **One fixture for the whole design** (`scripts/join-sheets.cjs`, on Entries' scene, now exported by `entries-check.cjs`): the rehearsal timer with five docked pins (three rows and "2 more"), the cue sheet with two pins and two open points with evidence, a free entry joined to the timer, the List with "Open points 4". Seven states at 360, 720 and 1180 px in Chromium and WebKit: `output/board-order/join-sheet-1.jpg` to `-7.jpg`.

## Turned

- The text file's name is a field of the note (`PinBody::Note.file`), not a kind of its own: the text is the note's words, the name comes with it. Its glyph stays the note's, and in the List it stands under Notes.
- In the List a link whose sentence is its address shows the address in its detail, because a link inside the row's button cannot open.
- The editor's hint is "Sentence" for every pin being changed (it was "Note" or "Caption"); a new note keeps the one field "Note".
- The ring on a docked row stands one step outside the row, or outside the opened face while the detail shows, and fades like the card's ring.
- Show on board waits up to thirty frames for a docked row that was folded into the counted row: the board shows a selected row in the last row's place.
- An entry pressed while it is already selected keeps its opened face during the press, so a press on an open entry does not flicker.
- `connection-check` attaches its note with `by_person: true`, the person's own place: the note stays a free entry beside its part and moves with it, which is what the check measures. An attached note without that mark docks, and a connection to a docked note is drawn to its part.
- `board-hands-check` counts pictures dropped on a part as docked rows plus the counted row's number, and drags a docked row (`.dock-entry`) where it dragged a card.
- The token checks in `outline-check` and `points-sheets` count the lines a path or address stands on across its text nodes, and allow a break only when the whole token is longer than its line, which is Entries' rule ("only a token longer than the whole line breaks, after a slash or a dash").
- `connection-check` writes its pictures into the lane's folder (`$RUNNER_TEMP/pages/connections`) when it runs in a page lane, so a group run at a desk leaves the checkout clean; run by hand it refreshes `output/rebuild/surface` and `output/rebuild/connection-check` as before.
- The join sheets add a seventh state, the free entry selected with its hairline, because the fixture holds one and the six named states never select it.

## Waits

- `scripts/rows-native-check.cjs` was not run: it opens the native debug window (`app-driver.cjs`, the host's debug build) and needs a display; on this Mac it would open windows on the owner's desktop. For the same reason `board-hands-check --native` and the native recordings that share `board-story.cjs` (`native-board-check`, `native-flat-check`, `native-first-run`) were not run.
- The first `scripts/ci-pages.sh integration true` failed in the flat lane: `surface-shots.cjs` waited 12 s for the package result's picture while a reviewer's terminal had taken the foreground after the result's first paint (the page's visible text at the failure was that terminal's output; Points saw the same timeout once). The check returned to the project tab only before that paint; it now does so until the picture is loaded and shown, before and after the result is scrolled into view. With that repair the group passed, unloaded and under four `yes`.
- The first run under load failed in the countdown lane (`countdown-check.cjs:171`, the ending row of a closed terminal not shown within 8 s). That run did not stand under four `yes` alone: another worker on this Mac ran twelve `yes` and its own page groups at the same time (load average 168 to 195). Under four `yes` on the quieter machine the lane passed. The countdown check was not changed; the terminal countdown is outside this round.
- `pkill -x yes` ends every `yes` on the Mac, so the load runs of this round and of the other worker ended each other's `yes`.
- No page run printed a size observer that resized what it observes (`ro-guard.cjs`).

## Seam

- **`ui/src/workspace/board-pin.tsx`**: `EntryDetail` takes `children` (a drawing's strokes, shown first); `BoardPinView` takes `caption` (default true); `entryOf` reads `body.file` of a note into `Entry.file` and keeps the words as detail when there is a file; `EntryDetail` shows a file's name before the words; `EntryLine` takes `draggable`, and `EntryOpen` sets it.
- **`ui/src/workspace/board.tsx`**: state `held` (an entry pressed while not selected) keeps `opened()` false until the press ends (`release`, `onPointerCancel`, `onDragEnd`); `onDragStart` also starts from `.entry-open > .entry-line[draggable=true]`.
- **`ui/src/workspace/board-view.ts` `showOnBoard(project, key)`**: reads the item from `planFor(project).page`; a docked item (`docks`) is framed by its part's card and marked on `.board-plane [data-dock-key=key]`; everything else as Outline built it.
- **`ui/src/workspace/board.css`**, under `/* Outline: the momentary mark */`: the ring on `.dock-row.board-marked` and on `.dock-row.board-marked > .entry-open`.
- **`ui/src/workspace/part-list.tsx`**: `boardTarget(page, key)` returns a docked pin's key only while its part has a card; `pointDetail`, `pinAuthor` and `Detail` are gone.
- **`ui/src/workspace/project.tsx`**: the form `Entry` has `detail?: string`; `changePin` fills `text` with the entry's sentence and `detail` with a note's words; `saveNote` writes `says` from the sentence and the note's words from the detail. The detail field is `textarea.entry-more` (styles in `project.css`).
- **Proto**: `PinBody::Note.file: Option<String>` (`file?: string` in `protocol.ts`), skipped when absent. Written only by `pin --file` with a text file; `read` prints `<file>\n<words>` as the pin's detail.
- **Site**: `scripts/landing-pictures.cjs` cuts the layers vision, timer, note, list in that order; the note layer is `[data-board-key="part/timer"] > .board-dock`. `scripts/surface-shots.cjs` waits for the package result with `resultShown()` before and after scrolling it into view.
- **Checks**: `scripts/ci-pages.sh` board lane runs `both board-hands-check` and `both connection-check`; the workspace lane runs `check look-project-check`. `entries-check.cjs` exports `scene` and runs only as the main module.

## Done when

| Task | Check or sheet |
| --- | --- |
| 1. Merge the three packages | Merge commits `a5fbbfe4`, `1dd5b115`, `f18726cb`; `workflows-test.rb` lists `entries-check` and `outline-check` (both kept); every group below passes. |
| 2. Close the seams | `EntryDetail` everywhere: `points-sheets` (`.challenge-says .entry-detail`), `outline-check` (`.entry-detail` under the sentence), `entries-check`; Show on board for a docked row: `outline-check` (ring on `[data-dock-key]`, part in view), `join-sheet-6.jpg`; List rows: `outline-check`, `join-sheet-5.jpg`; pin editor: `entries-check` (sentence changed, detail kept); text file name: core test `a_pinned_text_file_keeps_its_words_and_other_kinds_name_what_is_accepted` and the round trip below. |
| 3. Run what the packages did not | `board-hands-check` (both engines), `look-project-check` (both engines in one run), `connection-check` (both engines) pass and now run in their lanes; `rows-native-check` not run (Waits). |
| 4. One fixture that shows the whole design | `scripts/join-sheets.cjs`; `output/board-order/join-sheet-1.jpg` to `-7.jpg`. |
| 5. Verify everything | All with a fresh short `RUNNER_TEMP` under `/private/tmp/claude-501/` and `CI=true`: `npm run check && npm run build` exit 0 (10 s); `node --check` on every script exit 0 (18 s); `ruby scripts/workflows-test.rb` exit 0 (14 s, 413 assertions); `cargo fmt --check` 0 (12 s), `cargo clippy --all-targets -- -D warnings` 0 (4 s, incremental), `cargo test --workspace --no-fail-fast` 0 (185 s, 660 tests); `ci-pages.sh layout` 0 (550 s); `ci-pages.sh workspace-pages` 0 (435 s); `ci-pages.sh integration true` 1 (593 s, flat) then 0 after the repair (563 s); under four `yes` 1 (741 s, countdown, with another worker's load) then 0 (561 s); the round trip below; `render-site.cjs` 0 (21 s) and `verify-pages.cjs --fresh --stamp` PASS. On the final code (`a7ad83f5`, after `connection-check` moved its pictures into the lane's folder): `integration true` 0 (559 s) and under four `yes` 0 (558 s). |
| 6. Record | This file. |

The owner's seven complaints against the join sheets:

1. A pin showed every word at full size: on the board each pin is one sentence of at most two lines, and the words open only for the selected entry (`join-sheet-1.jpg`, `join-sheet-2.jpg`).
2. The order was upside down: the sentence stands first in the bright text, the detail under it in the quieter grey, on the board, in the List and in the part view (`join-sheet-2.jpg`, `join-sheet-5.jpg`, `join-sheet-7.jpg`).
3. Nothing showed a pin's part: pins stand docked under their part's card, a free entry is joined to its part by a hairline while either is selected, and no dock covers a card or a connection (`join-sheet-1.jpg`, `join-sheet-3.jpg`).
4. Cards did not fit their words: a free entry is as wide as its sentence up to 280 px, a detail at most 440 px, and a path that fits its line stays whole; one longer than the line breaks only after a slash or a dash (`join-sheet-2.jpg`, `join-sheet-3.jpg`, `join-sheet-5.jpg`).
5. There was no form for a backlog: "Open points 4" stands above the parts with each part's count in the Open column, and opens to every open point under its part (`join-sheet-4.jpg`, `join-sheet-5.jpg`).
6. Every card looked alike: each entry carries its kind's glyph, docked rows differ from cards and from the free entry, and a picture keeps its picture (`join-sheet-1.jpg`).
7. Structured navigation: the List opens part by part and to the backlog, and Show on board leads to the entry on the board with a ring (`join-sheet-4.jpg` to `join-sheet-6.jpg`); the part view shows a point with its evidence (`join-sheet-7.jpg`).

## The command's round trip

A throwaway project (the frozen sample plan of `core/tests/fixtures/project-plan` copied into `/private/tmp/claude-501/rt/proj`), a throwaway `HOME` and `TASKTAP_DATA`, no Tasktap terminal (`env -i`, no `TASKTAP_SOCKET`), the debug core of this branch. The move is the window's: a person's drag writes the place through the core (`plan.board_write`), which the command cannot do without the plan's revision.

```
$ tasktap project --as codex challenge gap --at Core --says "Taking back a creation fails after a taken-back move." --detail-file /private/tmp/claude-501/rt/evidence.md
Raised the point 01a22fb4-21d8-76bf-a3d1-f87147fed72d.
[exit 0]
$ tasktap project read --at part/core
part/core — Sketched true, Drawn false, Tested false, Building false, Built false, Agreed false
part/core — The Rust service keeps the plan, runs agents and terminals, and serves the windows over a local connection.
[the part's questions and its package, unchanged, left out here]
part/core — codex raised gap at part/core: Taking back a creation fails after a taken-back move. — Open (01a22fb4-21d8-76bf-a3d1-f87147fed72d)
  The record keeps only the digests of the files a write touched.
  - core/src/plan/writes.rs:212 compares the whole file.
  - A move that was taken back still counts as a change.
[exit 0]
$ tasktap project --as codex change 01a22fb4-21d8-76bf-a3d1-f87147fed72d --detail "The digests compare the whole file; core/src/plan/writes.rs:212 needs the entry's own state."
Recorded the challenge action.
[exit 0]
$ tasktap project read --at part/core
[the part's two lines, questions and package left out here]
part/core — codex raised gap at part/core: Taking back a creation fails after a taken-back move. — Open (01a22fb4-21d8-76bf-a3d1-f87147fed72d)
  The digests compare the whole file; core/src/plan/writes.rs:212 needs the entry's own state.
[exit 0]
$ tasktap project --as claude pin --text "Three rows show; the rest fold into the count." --at Core --says "A dock shows three rows."
pin/01a22fb4-2247-72aa-a1e2-fe2b77036f9f
[exit 0]
$ tasktap project read --at part/core
[the part's two lines left out here]
pin/01a22fb4-2247-72aa-a1e2-fe2b77036f9f — A dock shows three rows. — Three rows show; the rest fold into the count. — From claude (.tasktap/project/board/pins/01a22fb4-2247-72aa-a1e2-fe2b77036f9f.json)
[the part's questions, package and point left out here]
[exit 0]
$ tasktap project --as claude remove pin/01a22fb4-2247-72aa-a1e2-fe2b77036f9f
Removed pin/01a22fb4-2247-72aa-a1e2-fe2b77036f9f.
[exit 0]
$ tasktap project read --at part/core
[the part's two lines, questions and package left out here; no pin line]
part/core — codex raised gap at part/core: Taking back a creation fails after a taken-back move. — Open (01a22fb4-21d8-76bf-a3d1-f87147fed72d)
  The digests compare the whole file; core/src/plan/writes.rs:212 needs the entry's own state.
[exit 0]
$ tasktap project --as claude pin --text "The scheduler keeps no state of its own." --at Core --says "The scheduler holds no state."
pin/01a22fb5-247c-7691-b419-688fd3e9f8e8
[exit 0]
$ node move.cjs   (the window's move of the pin through the core: plan.read, then plan.board_write with x + 400 and no part)
Moved pin/01a22fb5-247c-7691-b419-688fd3e9f8e8 (0001796096730627-01a22fb5-2603-73f2-a2a7-d690abeea270).
[exit 0]
$ tasktap project record
[newest first; the two newest lines, shortened to id, who, action and place:]
{"id":"0001796096730627-01a22fb5-2603-73f2-a2a7-d690abeea270","who":"you","tool":"Note","action":"moved","place":"pin/01a22fb5-247c-7691-b419-688fd3e9f8e8", …}
{"id":"0001796096730236-01a22fb5-247c-7691-b419-6890a7f66a30","who":"claude","tool":"Note","action":"added","place":"pin/01a22fb5-247c-7691-b419-688fd3e9f8e8", …}
[exit 0]
$ tasktap project --as claude take-back 0001796096730236-01a22fb5-247c-7691-b419-6890a7f66a30
tasktap: The entry changed after this write. Read its record.
[exit 1]
$ tasktap project --as claude take-back 0001796096730627-01a22fb5-2603-73f2-a2a7-d690abeea270
Took back 0001796096730627-01a22fb5-2603-73f2-a2a7-d690abeea270 (pin/01a22fb5-247c-7691-b419-688fd3e9f8e8).
[exit 0]
$ tasktap project --as claude take-back 0001796096730236-01a22fb5-247c-7691-b419-6890a7f66a30
Took back 0001796096730236-01a22fb5-247c-7691-b419-6890a7f66a30 (pin/01a22fb5-247c-7691-b419-688fd3e9f8e8).
[exit 0]
$ tasktap project read --at part/core
[the part's two lines, questions and package left out here; no pin line]
part/core — codex raised gap at part/core: Taking back a creation fails after a taken-back move. — Open (01a22fb4-21d8-76bf-a3d1-f87147fed72d)
  The digests compare the whole file; core/src/plan/writes.rs:212 needs the entry's own state.
[exit 0]
$ tasktap project --as claude pin --file /private/tmp/claude-501/rt/notes.md --at Core --says "The take-back stack in a few words."
pin/01a22fb5-2772-7663-9101-2543313881f8
[exit 0]
$ tasktap project read --at pin/01a22fb5-2772-7663-9101-2543313881f8
pin/01a22fb5-2772-7663-9101-2543313881f8 — The take-back stack in a few words. — notes.md
# Notes

The take-back stack pairs each change with its own take-back.
 — From claude (.tasktap/project/board/pins/01a22fb5-2772-7663-9101-2543313881f8.json)
[exit 0]
$ cat .tasktap/project/board/pins/01a22fb5-2772-7663-9101-2543313881f8.json
{
  "author": {
    "kind": "agent",
    "agent": "claude"
  },
  "says": "The take-back stack in a few words.",
  "agent": "claude",
  "body": {
    "kind": "note",
    "words": "# Notes\n\nThe take-back stack pairs each change with its own take-back.\n",
    "file": "notes.md"
  }
}
```
