# Board order, Outline: the List is the project's outline and leads to the board (D5)

## Built

The List is the project's outline. A part's row opens in place under its name to the part's entries: one closed counted row per kind that has entries, built from the part view's own pieces (the `Section` row with its glyph, count, writers' marks and delivery rings; the entry row `row()` from `project.tsx` with its mark column, sentence column, selection, keys, in-place editor, Delete and Take back). Kinds without entries are left out, and a part without any entry shows no disclosure. The table keeps its five columns; the opened rows span the table under the part, their glyphs and marks standing under the part's name.

Above the parts stands one row, “Open points”, with the project's count of open points in the Open column, set apart by weight. It opens to every open point under its part's name, the parts sorted as the table is sorted. A point's row is its kind's glyph, its writer's mark and its sentence; selected, it shows its evidence (`detail`, when the point has one) and its keys.

A selected part row, entry, pin or point offers “Show on board”. The board takes the pane, the camera glides from where the board opens to the card (the entry's own card for a pin, its part's card for every other entry), at the zoom `fit` gives a single card, selects it, and a hairline ring in the accent tone marks it and fades (`board-marked`). With reduced motion, or with the window's Still effects, the camera jumps and the ring stands without fading. The List keeps which rows were open and what was selected while the board stands in its place and restores them, with the keyboard on the selected row. A part or pin the person selected on the board opens its part's row (and kind row) in the List, becomes the selection and comes into view; a board selection left untouched since the List was left does not take the selection over again.

The keyboard walks the outline: Up and Down move through the visible rows across parts and kinds, Right opens a row or moves into it, Left closes a row or moves to its parent, Enter on a part opens its part view as before, Enter on an entry does what it does in the part view (an element's editor opens in place, a pin or point shows its detail), and Escape closes the innermost open row around the keyboard (a selected entry first loses its selection, by the page's own Escape). Closing a row that holds the keyboard hands the keyboard to that row.

`scripts/outline-check.cjs` drives all of it at 360, 720 and 1180 px in Chromium and WebKit on the fixture in `scripts/outline-fixture.cjs`; `scripts/outline-sheets.cjs` arranges its photographs.

## Turned

- **Order of kinds.** The part view's order: the plan tools as numbered in the tool tray (Steps, States, Screen drawings, Decisions, Packages, Open points), then Questions, then what is pinned (Notes, Pictures, Drawings, Pins). The tray itself shows the board tools first and the brief's list differs again; the outline follows the page it mirrors. Kind names are plural nouns with their count (“Decisions 3”).
- **A press selects a part's row.** Before, a press opened the part view. A part row must be selectable to offer its key, so a press now selects (a second press lets go), a double press and Enter open the part view, and the chevron opens the row in place. `rows-check`, `look-project-check` and `rows-native-check` follow the new design.
- **The part row's key floats over the row's end** on the selection's own ground, over Changed and Package at wide panes and over Stage and Open at 360 px, so selecting a row moves no row. A second press that lands on the key belongs to the row's double press and opens the part view.
- **Up and Down move the keyboard, not the selection.** Selecting by keyboard is Space or Enter as in the part view. Details then open only where the person asks, and rows do not jump while the keyboard walks.
- **Steps show their name** as the small title line above their sentence, like states and packages in the part view, since no flow picture stands above them in the List. Enter edits a step's sentence in place; its name is changed in the part view's flow.
- **Points in a part's outline** read like the part's other entries (mark and sentence; the kind's glyph is on the kind row). In the project-wide backlog each row adds the glyph column, as the brief asks.
- **A pin's sentence** is its `says`, or the first line of a note's words when `says` is empty; its detail is the part view's `BoardPinView` without the caption that repeats the sentence. A pin's Change stays in the part view, where its editor lives.
- **The glide** runs from the board's opening framing to the target over `--t-card` with `--ease`; the ring follows the arrival and lasts `--t-arrived` (1.6 s). The glide is a CSS transition of the plane's transform, switched on by `data-travel` on the board for the one travel; a wheel, press or pinch ends it. The dot ground is drawn by the camera's own background position, which the motion rules do not let move, so it takes its new place in the frame the board appears.
- **No shortcut for Show on board.** No key switches the project view to the board today, so the key has none.
- **Narrow columns collapse to zero width** instead of `display: none`, so an opened row's `colspan` always matches the table's columns in both engines.
- **The Open points count** comes from the plan's open points whose part exists; the parts' Open column still comes from the stage facts.
- **One selection, two places.** An open point stands in the backlog and under its part; selected, it shows as selected in both. Closing one of the two rows keeps the selection while the point still shows in the other.
- **The ring stands on the card's holder** (`.board-thing`, `::after`, 4 px outside the card), because the card clips its own content; it fades by opacity, the only property besides transform the motion rules let move. While an agent's tool arrives at the same card, its own arrival mark stands there instead.

## Waits

- `node scripts/verify-pages.cjs --fresh --stamp` fails in this worktree by instruction: the public site's frozen demo and photographs are not regenerated here; the join regenerates them once.
- `scripts/rows-native-check.cjs` (the native window) now opens the part by a double press; it was changed to the new design but not run here.
- The seam with “Entries” (docked pins) and “Points” (`detail` in the protocol) is untested against their code; the fixture carries `detail` on its points and pins with their own places.

## Seam

- **`showOnBoard(project, key)`**, the last function in `ui/src/workspace/board-view.ts`. `key` is a board item key: the element `.board-plane > [data-board-key="<key>"]`. It finds the board through the module's `boards` set, sets `planFor(project).boardPoint = key` (the board's existing pointed effect in `board.tsx` runs `fit(key)` and selects it), adds `data-travel` on `.project-board` for the glide (a transition of the plane's transform only; the dot ground takes its place with the board's arrival), then the class `board-marked` on the `[data-board-key]` element for `--t-arrived`. Existing camera code is unchanged. The momentary mark's rules (glide and ring) are in `ui/src/workspace/board.css` under `/* Outline: the momentary mark */`.
- **`boardTarget(page, key)`** in `ui/src/workspace/part-list.tsx` resolves an outline key to the board key Show on board travels to: a pin (any board item with a `pin`) is its own target; a point (`challenge/<id>`) goes to `point.part`; a part to itself; any other plan element to its part (through `partOf`); a target only counts when `page.board` holds it, otherwise the key is not offered. For docked entries the join changes the pin branch: return the part's key, or the docked row's key once the docked row can be framed (note that `fit` measures `offsetLeft/offsetTop` against the offset parent and `showOnBoard` looks for a direct child of `.board-plane`, so a row inside a card needs both).
- **Point detail**: `pointDetail(point)` in `part-list.tsx` reads `detail` as an optional field. The point's detail and the pin's detail render inside `Detail` (`.outline-detail > div`, at most 440 × 320 px, scrolling inside) at the two places marked `// Join: replace with EntryDetail from board-pin.tsx`.
- **State**: the outline's open rows live in the module map `outlines` in `part-list.tsx`, per project: `{ parts, kinds, points, selected, shown, left }` (`kinds` holds `part + "\n" + kind id`). The selection itself is `ProjectPage`'s `selected`, passed in; `shown` holds the board key a Show on board selected and `left` the board's selection as the List was left, so that coming back keeps the outline's own selection unless the person chose something on the board.
- **`project.tsx`**: `row(e, pictures, section, more)` gained `more` (keys appended to a selected row's keys) and the section `'outline-entry'`; `PartList` receives `selected`, `select`, `row`, `newWrite` and `toBoard`; a selected `challenge/<id>` reports its part as the view's part to `project.view`.
- **Markup**: part and points rows are `tr.outline-row` with one `button.outline-button[data-outline=part|points][data-key]` (`aria-expanded`); opened rows are `tr.outline-open[data-outline-content=<key>] > td > .outline-body`; the backlog is `.outline-body.outline-points` with `.outline-group-name` labels and `.plan-line[data-glyph]` rows; entry rows carry `data-element=<key>`; the part row's key is `td.row-end > .row-end-key > .show-on-board`.
- **Checks**: `outline-check` runs in both engines in the `workspace` lane of `scripts/ci-pages.sh` (group `workspace-pages`); `scripts/workflows-test.rb` lists it.

## Done when

| Task | Check or sheet |
| --- | --- |
| 1. Rows open in place | `outline-check`: kinds in order with counts, kinds without entries absent, marks under the part name, sentences in one column, nothing cut, Enter edits in place; [sheet 2](../../output/board-order/outline-sheet-2.jpg). |
| 2. Open points across the project | `outline-check`: count 4 in the Open column, groups in table order, glyph, mark and sentence per row and nothing else until selected; [sheet 3](../../output/board-order/outline-sheet-3.jpg), [sheet 4](../../output/board-order/outline-sheet-4.jpg). |
| 3. Show on board | `outline-check`: selected and ringed target in view at zoom ≥ 0.75, the ring gone after its time, the List restored with the keyboard on the selection; glide through ≥ 4 camera frames, a jump with reduced motion; [sheet 5](../../output/board-order/outline-sheet-5.jpg), [sheet 6](../../output/board-order/outline-sheet-6.jpg). |
| 4. From the board to the outline | `outline-check`: a note selected on the board opens Cue sheet and its Notes, is selected, has the keyboard and is in view. |
| 5. Keyboard | `outline-check`: Up, Down, Right, Left, Escape and Enter through parts, kinds and entries, the keyboard kept on the row that closes. |
| 6. Narrow panes | `outline-check` at 360 px: columns reduce, opened rows keep mark and text columns, no words cut; [sheet 1](../../output/board-order/outline-sheet-1.jpg) to sheet 6, left column. |
| 7. Fixture and photographs | `scripts/outline-fixture.cjs`; six sheets in `output/board-order/`, 360, 720 and 1180 px in Chromium and WebKit. |
| Verification | `npm run check` and `npm run build` in `ui/`, `node --check` on every script, `ruby scripts/workflows-test.rb`, and `scripts/ci-pages.sh` with `workspace-pages`, `integration true` and `layout` all passed on the final code. |
