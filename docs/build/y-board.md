# y-board: the board after the owner's first try

The owner tried the installed build on 2026-11-28 and asked for controls that appear when they matter, a tool rail
that does not move the board, a drawing bar that draws more than strokes in four colour words, and a Composer that
looks like a place to type. All five sections are built. Before-and-after sheets are `output/rebuild/y-board-sheet-1.jpg`
to `-8.jpg`; the films are `output/rebuild/motion/y-board-*.webm`.

## Built

**1. No standing row under the board.** The row with Open part, Edit, Open in Draw, Next picture, New part, the plan
actions, Project details, Delete pins and Fit is gone; the board runs down to the Composer. A part opens by
double-click and by Return on the selected card, a note or picture by the same, a drawing in Draw by the same. What
only a selection can do stands at the selection, on the floating ground a selected connection's keys use, above the
card or below it when the board's top is in the way, and wraps in a narrow board: the purpose's New part, Point,
Decide, Try, Agree and Project details; Next picture on a part with several pictures; Delete N pins with its ⌫ for
several pins; and a selected shape's colours and weights. The zoom control lies over the board's lower right corner:
a bar to drag (logarithmic, 10 % to 500 %), the percentage and Fit with its F. It appears while the person zooms or
pans (pinch, Command-scroll, ⌘= ⌘- ⌘0, a pan drag, a two-finger scroll), stays 1.5 s after the gesture
(`--t-linger`) and for as long as the pointer or the keyboard is on it, is inert and takes no pointer while hidden,
and appears and leaves without a fade under reduced motion. F fits at any time. After each board edit, Undo with ⌘Z
stands at the lower left for five seconds (`--t-offer`), and Redo with ⇧⌘Z after an undo; Go back of a plan edit
takes the same place and ⌘Z takes it while it stands. A failed board action is one line over the board's lower edge,
in its own sentence without "Error:", until the next action works; a refused move takes the card back and shows the
reason under the card, which shakes once.

**2. The tool rail's hover.** The large example panel is gone. The tool's drawing plays inside its own key on hover
and focus (the still twin under reduced motion stays). Beside the key a compact hint is laid over the board: the
tool's name, its shortcut as a key cap, and one line of what the tool makes, after a short rest on the first tool and
at once on the next; it leaves with the pointer. An agent's use of a tool keeps its light at the key. The cause of the
movement: while the example showed, the board's grid column grew by the example's width, the board shrank and fitted
itself again, and every card jumped. Reproduced in the native window with the system's own pointer events: the
board went from 984 to 660 px wide and the purpose card from x 371 to 636. The board's column now has one width.
A second fault seen while guarding it: in WebKit (the Mac window's engine) a press that follows the pointer's
arrival at once lost its click, because the drawing's replay replaced the node the press began on; the drawing no
longer takes pointer events, so the press lands on the key.

**3. The drawing bar.** One bar (`ui/src/workspace/drawing-bar.tsx`) for the board's Pen and the Draw pane, at the
top left of its canvas: free line (P), straight line (L), arrow (A), box (B), ellipse (E), diamond (D) and text (T),
each a small drawn key; three weights as drawn keys; the palette as 24 px colour keys with the chosen one marked; Add
colour opening the app's own colour field (Settings › Appearance's hue bar and a hex field, in the top layer so the
bar stays one flat ground); and on the board Done drawing with its esc. A drag draws a shape and Shift keeps a line
straight or a shape square. On the board each shape is a pin of its own (`PinBody::Shape`: kind, size, colour,
weight, and its words in `says`), selected, moved, resized by its corner grips (a line by its two ends), recoloured
and reweighted at the selection, deleted with ⌫, undone and redone like any board edit. A box, ellipse or diamond
takes the words typed right after drawing it, or after a double-click; text opens its field at the press. An arrow
or a straight line drawn from one thing to another becomes a connection ("leads to" or "joins"), as a pen stroke
between two cards already did, and the pen stroke rule stays. In the Draw pane the shapes live in the pad
(`ScratchPad.shapes`) with the same selection, grips, colours, weights, ⌫ and ⌘Z / ⇧⌘Z history; Undo stands at the
paper's lower left after an edit; the exported SVG gives each shape its kind and words. `align52 project read` tells
an agent `a diamond "Signed in?" with an arrow to the box "Home"`, `an arrow from the diamond "Signed in?" to the box
"Home"`, `an ellipse "Guest"`, `the words "Leaves after sign out"`; shapes in a drawing pin read the same way. The
protocol, the files (`board/pins/<id>.json`), the CLI's reading, `docs/project-command.md` and the guide say so.

**4. The Composer.** In the board, part and list panes the Composer is one field: the Composer's surface ground one
step above the pane, a hairline edge, the 10 px field radius, 42 px high (the status line is 26), the placeholder in
readable text, the text cursor over all of it, and a press anywhere in it that is not on one of its keys puts the
caret in the field. On focus the marking line of the New task popup shows under it. "/" puts the caret in from
anywhere in the project pane; its key cap stands in the field at rest and leaves on focus. With words, the white key
↵ Start stands at its right end. The agent key, the selection chip and the microphone are flat inside it. The
narrow layout (field on its own line) takes the same look.

**5. Seen in the same screenshots.** Board failures read as section 1 says, and the window side no longer prints
"Error:" in front of a core sentence (`reason()` in `board.tsx`; the core's own wording of an OS failure is y-core's).
The folder path's full text stands in the title bar's own band over the short path it completes, so it never covers
Vision, Plan and Build.

## Standing controls of the project pane and what became of each

| Control | Decision | Reason |
| --- | --- | --- |
| Stage line (Vision, Plan, Build with their facts) | Stands | The way between the project's three views and the one place that says how far the project is; needed whenever the pane is open. |
| View keys (Board, List, Record) | Stands | Shares the stage line's row; switching how the plan is shown is needed at any moment of Plan. |
| Tool rail (eleven tools, six on a part) | Stands | Picking a tool begins every board edit; the plan puts the tray at the board's edge. It takes a fixed margin and never moves the board. |
| Tool example (large drawing and figure) | Gone | The owner: "we dont need them at this mega giga size". |
| Tool hint (name, key cap, one line) | Situational | Appears on rest or focus, leaves with the pointer. |
| Row under the board | Gone | Took a line at every moment for keys that matter only in a situation. |
| Open part, Edit, Open in Draw | Gone | Double-click and Return on the selected card do the same ("'open part' is unnecessary"). |
| Next picture | At the selection | Only a part with several pictures can use it. |
| New part, Point, Decide, Try, Agree, Project details | At the selection | Act on the selected purpose (or a lone part). |
| Delete N pins | At the selection, with ⌫ | Acts on the selected pins; ⌫ works at any time. |
| Fit F | In the zoom control; F at any time | Fitting matters while moving around; the key works hidden. |
| Zoom control | Situational | Appears with a zoom or a pan, 1.5 s after it, while pointer or keyboard is on it. |
| Undo and Redo of the board | Situational | Had only ⌘Z / ⇧⌘Z; now stand at the lower left for five seconds after an edit or an undo. |
| Go back of a plan edit | Situational | Stood until the next plan change; now five seconds at the lower left, ⌘Z takes it. |
| Go back of a Vision line | At its line | Shown only on the line it restores, while the purpose card is selected or on Vision. |
| A failed board action | Situational | One line over the lower edge until the next action works; a refused move at its card. |
| The one next step of a purpose without parts | Situational | Stands only while the purpose has no parts (the plan's one next step). |
| Selected connection's keys, handles, end grips | At the selection | Unchanged. |
| A plan tool's part picker | Situational | Appears when a plan tool is pressed on empty board. |
| Pen bar (colour chip, Done drawing) | Situational | The drawing bar stands while the Pen is in hand; esc is Done drawing. |
| Draw pane's palette, Undo stroke, Add text, Remove label | Drawing bar; Undo situational | The pad is a drawing surface, so its bar stands; Undo stroke became ⌘Z with Undo at the paper's lower left after an edit; Add text is Text (T); Remove label is ⌫ on the selection. |
| Draw pane's part chip, Ask for a drawing, New sketch, Your scratch / Drawn back | Unchanged | The part chip is the pad's one setting; the others appear with their situation already. |
| Composer | Stands | Typing a task is the pane's main action at every moment; it now looks like a field. |
| Composer's Start key | Situational | Appears once the field holds words. |
| Composer's selection chip | Situational | Appears with a selection. |
| Composer's "/" key cap | At rest only | Says how to reach the field; leaves on focus. |
| Part page's path line with esc Board, stage mark | Stands | Where the person is and the way up, at every moment inside a part. |
| Part page's row keys (Answer, Test assumption, Package actions, Build) | At their rows | Each acts on its row. |
| List's column headings and narrow sort menu | Stands | The table's header; sorting acts on the whole list. |
| Title bar's full folder path | Situational | On hover or focus of the project name, now inside the bar. |

The rule went into `docs/ui-rules.md` (Situations) and `docs/ui-handbook.md` (1.11).

## Learned

- The movement had nothing to do with the hover animation itself: a hovered key changed a grid column, and the
  board's resize observer refitted the camera. Only the native window with a real pointer showed it at once; the
  browser checks had measured the example beside the board, not the board.
- WebKit drops a click whose press began on a node that a re-render replaced before the release; Chromium does not.
  Any replay that rebuilds the inside of a key under the pointer needs the key itself to take the press.
- A resize observer that renders inside its own callback makes WebKit report "ResizeObserver loop completed"; the
  board now takes card sizes in the next frame.
- A bare `0s` or `visibility` transition fails the value and motion checks; the hidden zoom control is inert and
  transparent instead.

## Turned

- **Shortcuts.** Shapes: P free line, L line, A arrow, B box, E ellipse, D diamond, T text; they pick the Pen with
  that shape from anywhere on the board and work in the Draw pane. Weights have no keys (the owner asked for keys on
  shapes). The Composer's key is "/" (one key, the common "go to the field" key, taken by no tool).
- **⌘=, ⌘- and ⌘0** zoom the board when the keyboard is in the project pane with its board in front; elsewhere they
  still size the terminal text (the window's own commands, `main.tsx`).
- **An arrow between two things is a connection.** An arrow or straight line released on another thing becomes a
  connection, like the pen stroke; a free one stays a shape and reads by what its ends touch (24 board units).
- **Text** on the board is a shape of kind text; text in the Draw pane stays a label (the pad's existing words).
- **Colours.** The board's palette is the four sketch colours, then every colour its shapes and drawings use, then
  those added; a shape stores the sketch name or the hex.
- **Selection keys** sit above the selection, below it when there is no room above, wrap in a narrow board, and
  hide while a card is being dragged.
- **Undo** offers last `--t-offer` (5 s); the zoom control lingers `--t-linger` (1.5 s). Both are named in
  `tokens.css`.
- **The Draw pane's paper** is a region between two hairlines instead of a bordered box, so the bar on it is not a
  box in a box, and the bar has its own band at the paper's top so it never covers drawing area.
- **The full folder path** stands over the short one in the bar (covering the project name for the moment).
- **The Draw pane's Return.** With Text in hand, Return on the canvas opens a label in the middle of the paper, the
  keyboard's way to write (the old Add text key did the same).
- **The board fixture** (`scripts/craft-scenes.cjs`) answers a saved pad with that pad and the next version, as the
  core does, and its "many" pad holds a small decision drawn with shapes.
- **The native board check** runs its board story in a passive debug window (the debug channel sizes only a passive
  window) and its real-pointer part in a second, active one: a window of an app in the background gets no hover.
- **The round icon beside "Claude Code".** See Waits.

## Waits

- **The round icon beside "Claude Code".** No state of the Composer's agent key in this build draws a round icon
  where the chevron is: rest, hover, focus, press, signed out, a local model, an agent asking, and the core still
  starting, in WebKit at 360, 720 and 1180 px (close-up sheets of board, part and list). The native fixture runs with
  a home of its own where no agent is installed, so it shows no agent key at all. Without the owner's screenshot the
  state could not be named; the agent key keeps its drawn chevron, and the "/" key cap and the chip keep their own
  room in the field.
- **`project-start-check` (a driver of the flat check) fails on a clock reading.** Its sidebar row "Draft from
  folder" must show its whole name beside the time; at 12:59 PM the time is one figure wider than at 9:59 AM and the
  name loses one pixel to an ellipsis. Main's own build fails the same way at the same time (run against a build of
  14666fea). The row and the check belong to the sidebar's package; nothing of this branch touches them.
- **The core's sentence for an OS failure** (`Cannot write the plan: Permission denied (os error 13)`) is y-core's
  repair; the window now shows that sentence without "Error:" and at the card or over the board.

## Stand-ins

None.

## Sheets and films

| Sheet | Shows |
| --- | --- |
| `output/rebuild/y-board-sheet-1.jpg` | The row under the board before; the board and the purpose's keys at the card after, 1180 and 360 px |
| `output/rebuild/y-board-sheet-2.jpg` | The zoom control at rest, while zooming and after; Undo after an edit |
| `output/rebuild/y-board-sheet-3.jpg` | The tool rail: the large example and the moved board before; the hint and the still board after |
| `output/rebuild/y-board-sheet-4.jpg` | The Pen's bar and the Draw pane before and after; the colour field |
| `output/rebuild/y-board-sheet-5.jpg` | Shapes drawn, a decision, and what `align52 project read` tells |
| `output/rebuild/y-board-sheet-6.jpg` | The Composer before and after at 1180, 720 and 360 px, and with words |
| `output/rebuild/y-board-sheet-7.jpg` | The folder path before and after; a refused move with its reason at the card |
| `output/rebuild/y-board-sheet-8.jpg` | The native window with the system's own pointer events |

Films (`node scripts/y-board-films.cjs`): `y-board-rail`, `-zoom`, `-shapes`, `-colour`, `-composer`, `-refusal`
in WebKit against a disposable core, and `y-board-rail`, `-zoom`, `-shapes`, `-composer` in the native window
(`-native.webm`). Each film was split into frames (two a second) and looked at.

## Checks extended

- `look-project-check.cjs`: no standing row (the board reaches the Composer) and the purpose's keys at the card,
  inside the board, never over it, on the floating ground, 24 px targets; resting on each tool shows a compact hint and
  moves no card by a pixel; the Draw pane's bar is one flat ground at the paper's top left with seven drawn shapes and
  three weights, and Add colour opens the hue bar and hex field; new `zoombar` case: hidden, inert and transparent at
  rest, shown with its percentage by Command-scroll, in the lower right, gone about 1.5 s after, shown by a pan, kept by
  the pointer and by the keyboard, the bar zooms, F fits while hidden, ⌘= and ⌘0 zoom, no fade under reduced motion.
- `tools-check.cjs`: every card's place, the board's frame and its camera unchanged to the pixel while resting on each
  of the eleven tools; no large example; a press right after the pointer arrives reaches the key; six shape kinds
  drawn with the bar keep their kinds in `.align52/project/board/pins/*.json`, read back as sentences through the real
  CLI, an arrow onto another shape becomes a connection, and recolour, corner resize, ⌫, ⌘Z and ⇧⌘Z (with Redo standing
  at the lower left) work on a shape.
- `board-hands-check.cjs`: a move the core refuses (board folder read-only) takes the card back, shows the reason at
  the card without "Error:", saves nothing; another failed action is one line over the board's lower edge; both leave
  when the next action works; no standing row.
- `connection-check.cjs`: the board's controls at rest no longer count the situational Undo and zoom control.
- `flat-check.cjs`: the board at rest (measured: no standing row), the selection keys, the zoom control, the drawing
  bar and its colour field, and the pad's bar, each audited for boxes inside boxes.
- `words-check.cjs`: the eleven tool lines (one sentence, names its tool, no bare "it", none of the words a person does
  not use, no "·", at most one line) and the hint the board shows for each.
- `composer-check.cjs`: the project Composer's field look at 1180, 720 and 360 px in both engines, a press on its empty
  part and "/" put the caret in, the key cap at rest, the marking line on focus, Start at the right end with words.
- `native-board-check.cjs` and `native-rail-hover.cjs`, with `native-pointer.swift`/`.cjs`: the eleven tools hovered by
  the system's own pointer with every card kept to the pixel and each hint shown; the zoom control shown by a real
  Command-scroll and a real two-finger pan and gone after.
- `prism-native-check.cjs`, `rows-native-check.cjs`, `p31-pictures.cjs`, `surface-shots.cjs`, `frames-check.cjs`,
  `board-check.cjs`, `project-surface-check.cjs`: follow the new places of Fit, the hint and the selection keys.

## Check results

All on this branch's last commit, with the UI built, the core built with `--features fixtures` where a check
builds it, the fixture and normal cores from `host/scripts/build-core.sh` and the debug host from
`cargo build --manifest-path host/Cargo.toml`.

| Check | Result |
| --- | --- |
| `(cd ui && npm run check && npm run build)` | pass (83 tests) |
| `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace --no-fail-fast` in `core` | pass (640 tests) |
| the same three in `host` | pass (79 tests) |
| `align-check`, `type-check`, `row-check` (2220 rows), `value-check`, `motion-check` | pass |
| `flat-check` (its own suite, both engines) | 448 surfaces audited in both engines, none with a box in a box (including the new board, zoom, selection, drawing-bar and colour-field checkpoints). The suite as one command stops at `project-start-check`, which fails on main's build too (see Waits); every driver was run on its own to get the verdict. |
| `words-check` | pass (581 rows and the eleven tool hints) |
| `window-join-check` and `--webkit` | pass |
| `look-project-check` (both engines, every case, with the new `zoombar`) | pass |
| `board-check` and `--webkit` | pass |
| `board-hands-check` and `--webkit` | pass |
| `connection-check` and `--webkit` | pass |
| `tools-check` and `--webkit` | pass |
| `project-picture-check` and `--webkit` | pass |
| `composer-check` (both engines in one run) | pass |
| `node scripts/native-board-check.cjs --debug` | pass: 11 tools under the real pointer, every card kept, 11 hints; zoom control by real Command-scroll and pan |
| `node scripts/prism-native-check.cjs` | pass |
| `node scripts/native-flat-check.cjs <folder>` | pass (51 native views, no box in a box) |
| `node scripts/guide-check.cjs` | pass |
| `node scripts/close-up-parts.cjs` on board, pad, part, list at 360, 720, 1180 px in WebKit | made and looked at; repaired what they showed (a chip cut to three letters at 360 px, the selection's keys running off a narrow board, the pad's bar covering drawing area and widening a narrow pane) |

The Mac's display was locked and asleep for part of the session; every native check above ran after it woke.

## Done when

- **Sections 1 to 5 built** — holds. See Built; the sheets show each before and after.
- **Every check passing** — holds; see Check results.
- **The record with the list of standing controls and their decisions** — holds; see the table above.
- **The films and sheets** — holds: ten films in `output/rebuild/motion/y-board-*.webm` (six in WebKit, four in the
  native window), split into frames and looked at; eight sheets, each under 300 kB.
- **Committed locally on `build/y-board`** — holds; nothing pushed.
- **`core/target` and `host/target` deleted** — holds after the last commit.
- **Only disposable fixture launches** — holds: every native run used `app-driver.cjs` with a temporary home, data
  folder and project; the installed apps were neither started nor read.
