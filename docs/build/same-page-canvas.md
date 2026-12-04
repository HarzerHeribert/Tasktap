# Same page: the part canvas

Package 2 of the round (branch `build/sp-2-canvas`, on `build/sp-1-service`). The specification is
`align52-work/briefs/same-page.md`, section 3.3, with the word "new" and the selection rules of 3.2. The check is
`scripts/part-canvas-check.cjs` (lane `workspace`, both engines); its photographs are in `output/same-page/canvas/`.

## What exists now

- **A part opens as a canvas of the same board.** `ProjectBoard` (`ui/src/workspace/board.tsx`) takes a `scope` (the
  part's key), the part as its `caption`, the visit's `fresh` and `leave`. One scope policy (`policyOf` in
  `part-canvas.ts`) says what differs: no tool tray, pen or part tools inside a part; a double-click on the empty
  canvas adds no part; a text docks under any board (on the project board only under a part's card). Everything else
  is the top level's: camera, wheel and pinch, dragging, box selection, keyboard, connections (a tie drawn by hand
  inside a part is written with the part's scope).
- **Boards from `PlanPage.canvases`.** `canvasBoards(page, scope)` makes one board item per `CanvasBoard`, with the
  place the person gave it when there is one. Faces (`BoardFace` in `part-canvas.tsx`):
  - mock: the picture file of a picture pin or a `picture/<file>` board, drawn by `FacePicture` as pictures are;
  - flow: the existing `FlowPicture` over the drawing's steps; the group's label carries "Play", which lights each step
    in turn (900 ms a step, one flow board after the other in that group);
  - states and architecture: the diagram module; the part is the subject (steel), a neighbouring part is dashed;
  - proof: its sentence, the command in the code face and "Run", which opens a terminal beside the Project pane with
    `newTerminal(project, { into: <Project's pane>, axis: 'x', title: <proof name>, type: <command> })`;
  - text: a free text pin as a board (file name and its first lines); a text pinned to a board docks under it as a row
    that opens in place, the mechanism of the project board unchanged.
- **The diagram module** (`ui/src/draw/`): the proof's layout (`poc/draw/src`) ported to typed code with the same
  coordinates; `draw.test.ts` holds its fault checks over the 13 samples and the 234 random graphs within the limits,
  the refusal, pins, stability and determinism. `diagram.tsx` feeds it from `Drawing {nodes, edges}`, reads the type
  roles (small and title; since “Readable at every zoom” no fine print) and their face from the page once `document.fonts` is ready, measures text with
  that face on a canvas, and draws an SVG whose colours are the app's variables (`board.css`, `.canvas-diagram`). The
  SVG has a `<title>` (the board's name) and a `<desc>` with one sentence per line ("Running becomes Paused when
  pause."). Above 24 things or 40 lines it shows one sentence instead: "This diagram holds N things and M lines; the
  app draws up to 24 things and 40 lines, so it reads best split into parts." A layout that takes longer than 50 ms is
  cached by its input (64 entries). The layout a board showed last is kept and hints the next one when the drawing
  changes; the same input always gives the same picture.
- **Groups laid out by the window** (`layoutGroups`): each group is a row of its boards under a label with its count,
  wrapping at the row width; groups go to the lowest free place, then the leftmost (target 3: Proof under Lifetime).
  The row width is the room the pane had when the part opened, at 100 % (clamped 960 to 1680 px), and stays for
  the visit. A board the person drops is written `{key, x, y, part: null, scope, by_person: true, pin: null}` (a pin
  board keeps its pin); dropped over anything it lands at the nearest free place. A board laid out in this visit
  keeps its slot when moved, so nothing else moves; the rows close up the next time the part opens. A group whose
  every board was moved has its label over the first of them.
- **Ties** are line pins with the part's scope, drawn by `Connections` as on the project board; they route around
  the boards, the caption and the group labels (with their Play key). Badges stand in a board's name line, inside its
  box, so no tie reaches them; an opened entry keeps clear of every tie.
- **Badges.** `entriesOf(page, scope)` counts decisions, open points and assumptions on the board that draws what they
  are at (the board itself, a node of its drawing, a pin docked under it, a picture of the entry), and on the caption
  for the part itself and for what no board draws. One badge per kind with its count and the tool's glyph (an
  assumption is a dashed check). A badge opens its entry (`EntryPanel`) in the free room beside the board: right,
  else left, under, over, else the nearest free place, never over a board, a label, a title or a tie; the camera
  moves by as much as needed to show it. It shows kind, writer, "new", the sentence, a point's detail, a rule's ground
  ("Said" with the person's words, or "Because" with the evidence), and the keys "Place as title", "Tell an agent"
  (selects the entry), "Take back" (removes the decision or assumption with `plan.write`) or "Set aside" (a point,
  `challenge.change` aside). Escape closes it; another badge replaces it. The point list of the part's List
  (`challenges.tsx`) lost its answer field, "Save answer", "Answer instead" and "Draw answer"; it keeps "Set aside",
  "Test assumption" and "Reopen point".
- **Titles.** An item with `title` stands as a large sentence (the thought role) with its kind and writer. One the
  window places (`by_person` absent) stands at its thing's right within the row width, else in the nearest free room
  under it; one the person drags keeps its place. A hairline joins it to its board (or the caption) while either is
  selected; selected, it shows "Back to badge" (a pin title loses `title`, any other title item is removed).
  "Place as title" writes `{key, x: 0, y: 0, part: null, scope, title: true, pin: null}`, or the pin with
  `title: true`. Titles stand on the project board too (the same component).
- **Caption.** The part's sentence at the top left; selecting it selects the part; its badges count the part's own
  entries.
- **Camera.** `useBoardView(project, scope)` keeps each canvas's camera per project and scope when it unmounts, the
  project board's too, and restores it on return. "Fit all" (F, the zoom control) frames everything inside the room the
  tool tray and the task field leave, on the project board as inside a part. A part opens as a page reads, from its
  caption at the top left, at 100 % (since “Readable at every zoom”, `docs/build/same-page.md`; F fits everything).
  `showOnBoard(project, key, { reading })` finds the canvas `key` lives on (`scopeOfKey`), switches the Project pane
  to that part's canvas, frames the board, title, caption or docked row that shows it (`pointHolder`), selects `key`
  and opens an entry's panel; with `reading`, the place is framed at 100 % or the largest zoom at which it fits, and a
  refit after a measurement keeps that size. A place shown without a glide wears its ring from the moment its board
  selects it (`ringSelected`).
- **Selection.** `enterCanvas(project, scope)` in `board-selection.ts`: going into a part or out of it starts the
  selection empty; a part's Canvas and List, like the project's Board and List, share theirs. `selectionBrief` names a
  canvas board, a point and a scoped pin for the task field's chip, with the reference line
  `About "<name>" in <Part> (align52 project read --at "<key>").`
- **"new".** A board's name, an opened entry and a title carry the word "new" while what they show is new to this
  device; project.tsx's visit keeps it for the visit (it now acknowledges the part's scoped items too).
- **List.** `part.tsx` is the part's List. For a part with a canvas it starts with the canvas's groups as rows
  (`PartGroups`): a thumbnail of the board's face fitted to 96 by 60, the name, and counts of decisions, points,
  assumptions and docked texts; a row travels to its board on the canvas (`showOnBoard`). The part view's sections stay
  under the rows, so every entry can still be read and changed by hand there. The switch "Canvas / List"
  stands in both headings.

## Decisions where the specification was silent

- A part opens as its canvas when `canvases` has boards for it or items are scoped to it; a part nothing is drawn for
  opens as its List. The choice is kept per part for as long as the window runs.
- A package or the challenge view of a part still opens in the List (`Part` with `initialPackage` or `challenge`).
- A tool used on a part (the project board's tray, the part's own tools) turns that part to its List, where the entry
  is written in place and then stands (`usePlanTool` in `project.tsx`).
- The row width is the pane's room at opening, clamped to 960 to 1680 px (the mock's cap is 960).
- A dropped board that would lie over another thing goes to the nearest free place, in steps of 16 px.
- "Set aside" sends the reason "by the person": the service requires a reason and the window asks for none.
- "Take back" on a rule or an assumption removes the entry (`plan.write` remove), not one write of it.
- A node the person drags in a diagram pins every node of that diagram where it stood and the dragged one where it was
  put, so that only it moves (the proof's pins move the unpinned rest together with the pins' average move, which with
  one pin moves the whole picture). Pins and the last layout are kept on this device (`localStorage`,
  `align52.diagram.<project>.<board>`); the service has no field for them.
- Inside a part, the tool tray does not stand; a double-click on a board frames it.
- Escape inside a part closes an opened entry, then clears the selection, then leaves for the project board.
- The flow plays by lighting the step the way a selected step is drawn (`aria-pressed` on `FlowPicture`'s node), with
  the flow's colour as its edge.
- The type roles: node text, words and box names small, the subject title (`FONTS` follows them).

## What the join must wire

- **Package 3 (composer block of `project.tsx`):** inside a part the composer still passes `part={part.key}` to
  `Capture`, so the chip is always the part. For "Tell an agent" and a selected board to become the chip, pass
  `part={selection(project).length ? undefined : part.key}` while the canvas shows (`canvasView`), as the spike did.
  `selectionBrief` already names canvas boards, points and scoped pins.
- **Package 3 (open beside):** call `showOnBoard(project, newestKey, { reading: true })` after the Project pane stands
  beside the terminal; it switches to the part's canvas by itself. Checks reach it as `__board.showOnBoard` and the
  selection as `__board.selection`.
- **Package 5:** the part card's branch of `board.tsx` is untouched; my branch stands before it (`board || i.title ?
  canvasFace(i) : e ? …`). The stage mark in the List's heading (`part.tsx`, `<PartMark facts={stage}/>` in
  `.part-marks`) stays for package 5 to take out with the other stage marks (3.5), together with the checks that read
  it (`rows-check` waits for `.part-heading .part-stage`, `challenge-check` watches its Tested burst).
- **Checks that open a part.** With the real service a part with steps, states or a picture has a canvas, so it
  opens as its canvas. The checks that read or edit the part view turn it to its List first with
  `scripts/part-list.cjs` (or the switch): `part-view-check`, `tools-check`, `project-picture-check`,
  `project-start-check`, `project-surface-check`, `project-registry-check`, `packages-check`, `surface-shots`. A tool
  used on a part turns that part to its List by itself. `challenge-check` sets a point aside with one key and no
  longer draws an answer; `plan-control-check` checks "Reopen point" against a resolution changed underneath.
  Scripts outside the lanes still describe the answer field and were left alone: `join-surface-check`,
  `points-sheets`, `join-4-native`, `challenge-signed-native`; native checks that open a part by a double-click
  (`z-join-native`, `zp-live-native`, `native-flat-check`) were not run.
- The real service's `canvases` drive everything; the page fixture (`scripts/part-canvas-fixture.cjs`) imitates its
  shapes from `docs/build/same-page.md`.

## Outside my files

- `ui/package.json`: `src/draw/draw.test.ts` in the `check` script.
- `ui/src/workspace/connection-edit.ts`: `useConnectionEdit(…, scope)` writes a tie drawn by hand with its canvas's scope.
- `ui/src/workspace/build-order.ts`: `boardOf` from `board-scope.ts` instead of `plan-reader.ts`, so that
  `vision-build-check` can import it in node again (the groundwork's import pulled in the page and failed there).
- `ui/src/workspace/project.tsx` outside the view switch: the visit acknowledges the part's scoped items too (one
  line), and `usePlanTool` turns a part to its List (one line).
- `ui/src/workspace/challenges.tsx` (no package owns it): the answer field and its keys are gone.
- `scripts/ci-pages.sh` (`both part-canvas-check` in the workspace lane) and `scripts/workflows-test.rb` (the same
  check in its list).
- Checks of other rounds, rewritten to this design: `challenge-check`, `plan-control-check`, `part-view-check`,
  `tools-check`, `project-picture-check`, `project-start-check`, `project-surface-check`, `project-registry-check`,
  `packages-check`, `surface-shots`; new helper `scripts/part-list.cjs`.

## Photographs

`node scripts/part-canvas-check.cjs --pictures <dir>` and the same with `--webkit` write them (since the join only when
asked, so that a lane leaves the tree as it was; `scripts/same-page-shots.cjs` writes them into `output/same-page/join/canvas/`), 1440 by 900 at
device scale 2 (the last at 560 by 900): `1-canvas-fitted`, `2-backend` (against target 3), `3-flow-playing`,
`4-board-dragged`, `5-badge-open`, `6-title-placed`, `7-text-open`, `8-list`, `9-narrow-560`, each `-chromium` and
`-webkit`, in `output/same-page/canvas/`.

## Verification

- `cd ui && npm run check` (types and 95 unit tests, the diagram's six among them) and `npm run build`: exit 0.
- `node --check` on every `scripts/*.cjs`, `ruby scripts/workflows-test.rb`: exit 0.
- `scripts/ci-pages.sh workspace-pages` (with `part-canvas-check` in both engines), `layout` and `integration false`
  (with the service built by `scripts/fixture-core.cjs`): exit 0 on the final code. During the work `entries-check
  --webkit` failed once inside the integration group (a framed card at 360 px) and passed alone, and `outline-check`
  failed one run in three on a race between its ring and the selection, which the last commit removes (four runs in a
  row pass since).

## Waits

- The chip in the task field inside a part (package 3's composer block) is not wired; the check proves the selection
  (`__board.selection`), not the chip.
- The page fixture imitates the service's `canvases`; no check opens a canvas drawn from a real service's plan.
- Diagram pins and the last layout live on this device only; the service has no field to share them.
- The 50 ms layout cache has no test of its own in the window.
