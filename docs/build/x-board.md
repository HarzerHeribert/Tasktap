# x-board: close-up repairs of the board, its tools, connections, Draw, the picture review and Look

Findings from `closeup/3-board` (all but 21), `closeup/7-motion` 2 and 7, and `closeup/8-native` 4 and 6. All of them are repaired. None was declined.

Each finding was first reproduced in a picture of my own (fixture screens at pixel ratio 3 in WebKit and Chromium, at 1180, 720 and 360 px and at default and large text where width or size matters; the real-core checks for saves, films and numbered points), then repaired at the shared rule, then photographed again.

## Comparison sheets

| Sheet | Shows |
| --- | --- |
| [`output/rebuild/x-board-sheet-1.jpg`](../../output/rebuild/x-board-sheet-1.jpg) | Motion 7 and 2: frame strips 40 ms apart from the release, real core, WebKit and Chromium |
| [`output/rebuild/x-board-sheet-2.jpg`](../../output/rebuild/x-board-sheet-2.jpg) | Findings 1 and 3: caption placement and scale, captions under the lamp |
| [`output/rebuild/x-board-sheet-3.jpg`](../../output/rebuild/x-board-sheet-3.jpg) | Findings 2, 6, 16, 17 and 11: selected-connection keys, Turn around, Pen ink, the Pen's bar |
| [`output/rebuild/x-board-sheet-4.jpg`](../../output/rebuild/x-board-sheet-4.jpg) | Findings 4, 5, 18, 19 and 20: the row under the board, the Composer chip, note links, the purpose card |
| [`output/rebuild/x-board-sheet-5.jpg`](../../output/rebuild/x-board-sheet-5.jpg) | Findings 7, 8, 9, 10, 11 and native 4: the Draw pane |
| [`output/rebuild/x-board-sheet-6.jpg`](../../output/rebuild/x-board-sheet-6.jpg) | Findings 12, 13, 14, 15 and 22: picture review and Look |
| [`output/rebuild/x-board-sheet-7.jpg`](../../output/rebuild/x-board-sheet-7.jpg) | Native 6: the tool rail in a 640 by 400 window, large text |

## Findings

| Finding | Result | What changed for the person | Files |
| --- | --- | --- | --- |
| Motion 7 (dropped card jumps back) | repaired | A dropped card stays at the drop point while the board saves; the 560 ms drop spring plays there; with reduced motion it simply stays. A native drag (part cards) now shows the card at the drop point at once instead of after the save. A refused move takes the card back with its reason. An Option-drag keeps the dragged cards at the drop point until the copies arrive there. | `ui/src/workspace/board.tsx`, `ui/src/workspace/board-hands.tsx` |
| Motion 2 (snapped wire vanishes) | repaired | The accepted connection is drawn from release until the page carries the saved one, for a new connection and for a moved end. Escape or a tool change during the save no longer removes it. | `ui/src/workspace/connection-edit.ts`, `ui/src/workspace/connections.tsx`, `ui/src/workspace/board.tsx` |
| 1 (short connection's caption across the source card) | repaired | Captions scale with the board as card words do. A caption sits on the middle of its own line; when that place is taken it moves along or beside its line, preferring the arrow's half, and never to a place where a card stands between it and its line. It also keeps off its own arrowhead, so on a line too short for words it stands beside the arrow. | `ui/src/workspace/connections.tsx` |
| 2 (keys without a ground) | repaired | The selected connection's keys float on the popover ground: raised fill, fine edge, two shadows, a 4 px inset, layer 3. | `ui/src/workspace/connections.css` |
| 3 (black boxes under the lamp) | repaired, with 2 | A caption no longer paints a box or a halo: it cuts its own wire through the wire's mask, so the paper and the lamp show around its words. | `ui/src/workspace/connections.tsx`, `ui/src/workspace/connections.css` |
| 4 (board edge jumps with the selection) | repaired | The row under the board stays in place whatever is selected; Fit keeps one place and one ground. The tool rail now ends with the board, so it never covers that row's keys. | `ui/src/workspace/board.css`, `ui/src/workspace/tool-tray.css` |
| 5 (chip cut short with room to spare) | repaired, with 18 | The board selection chip in the Composer shows its whole name where there is room (up to 40 % of the row or 36 characters). | `ui/src/workspace/project.css` |
| 6 (Turn around a text arrow) | repaired | Turn around is drawn with the kind keys' line and box. | `ui/src/workspace/connections.tsx` |
| 7 and native 4 (12 px colours, no hover) | repaired | Each colour is a 24 px key that draws its 12 px dot and lights a ground under the pointer. | `ui/src/workspace/draw.tsx`, `ui/src/workspace/picture.css` |
| 8 (focus hidden by the chosen mark) | repaired | The chosen colour rings its dot; keyboard focus rings the key, so the chosen colour shows both. | `ui/src/workspace/picture.css` |
| 9 (canvas focus invisible) | repaired | The canvas never took the keyboard at all: Preact wrote `tabIndex` as an SVG attribute of that exact spelling, which SVG ignores. It is now `tabindex`, Tab reaches the canvas in both engines, and the paper's edge carries the focus ring. | `ui/src/workspace/scratch-canvas.tsx`, `ui/src/workspace/picture.css` |
| 10 (Add colour shoves the colours) | repaired | What appears in the palette (Undo stroke, the colour field) opens on its left, so the colours and Add colour stay under the pointer; the palette holds one line and the field narrows first. The colour field is a row with a hairline. In a pane narrower than one palette line it wraps instead of scrolling sideways. | `ui/src/workspace/draw.tsx`, `ui/src/workspace/picture.css` |
| 11 (text chevron off centre) | repaired | Menu chips use the drawn chevron of the Composer's agent key, centred on the name. This is the shared chip, so every menu chip changed. | `ui/src/workspace/form.tsx`, `ui/src/workspace/form.css` |
| 12 (picture indented, Look on another column) | repaired | The picture review's picture runs on the heading's edges, and Look keeps the sub-pages' column, so the breadcrumb no longer shifts between them. | `ui/src/workspace/picture.css` |
| 13 (breadcrumb without hover, rings on the letters) | repaired | The breadcrumb's keys and esc Board light a ground under the pointer, and their focus rings have 4 px of room; the words keep the column edge. This is the shared heading of Part, Record, Package, Picture and Look. | `ui/src/workspace/project.css` |
| 14 (radius labels cut by the curve) | repaired | Each radius sample is a square that fits its label inside a full circle, laid out as an even grid. A sample whose value is a calculation is named by its token (`r-in`), not by the token's tail (`in`). | `ui/src/workspace/picture.css`, `ui/src/workspace/look.tsx` |
| 15 (group names 4 px low) | repaired | Each theme group's name stands on the centre line of its first row of swatches. | `ui/src/workspace/picture.css` |
| 16 (pen ink under the cards) | repaired | The ink being drawn lies above the cards until Done drawing. | `ui/src/workspace/board.tsx`, `ui/src/workspace/connections.css` |
| 17 (bordered key in a bordered bar) | repaired | Done drawing is flat like the colour chip beside it. The chip names its colour with a capital, as the Draw pane's colour names do. | `ui/src/workspace/board.css`, `ui/src/workspace/board.tsx` |
| 18 (field wraps beside the chip at 360 px) | repaired, with 5 | The Composer's field keeps the room of its one line; the agent's name and the selection chip give way first. | `ui/src/workspace/project.css` |
| 19 (18 px link target, ring on the letters) | repaired | A link in a note is a 24 px target as wide as its words, with room around its focus ring. | `ui/src/workspace/board.css` |
| 20 (purpose labels 2 px high) | repaired | On the purpose card each label shares its value's baseline. Only the board card changed; the Vision stage keeps its own rows. | `ui/src/workspace/board.css` |
| 22 (free answer drawn as a box) | repaired | A numbered point's free answer is a row with a hairline, as the other fields are. | `ui/src/workspace/picture.css` |
| Native 6 (tools cut off, page scrolls) | repaired | In a short window the eleven tools scroll together inside their rail, which ends with the board; reaching the last tool moves neither the stage row nor the board. | `ui/src/workspace/tool-tray.css` |

## Seen beside the reported faults, repaired with them

- Undo stroke appeared at the palette's right end after the first stroke and pushed the colours left, the same fault as finding 10; it now opens on the left.
- The tool rail reached below the board into the row of selection keys (Open part, Delete pin); it now ends with the board.
- A caption on a short line lay on its own arrowhead (connection check's Tea list to Steep timer, seen at pixel ratio 3); it now keeps off it.

## Readings I chose

- "On the side of its arrow" (lead's note for finding 1): when a caption must leave the middle of its line, it prefers the half that ends in the arrow, and on a line too short for words it stands beside the arrowhead. "Scales with the board": captions are board paper like the cards' words; wires and arrowheads keep their screen weight as before.
- Finding 4: the row under the board stays in the layout at every selection rather than floating over the board at every selection, because floating keys would cover cards and need a floating ground of their own.

## Checks extended (measured, not pictures)

- `scripts/board-hands-check.cjs`: drops the Purpose card by pointer and a part card by a native drag, samples the card's place in every frame for 1.4 s from the release and fails on any frame with the card back at its start; the last frame and the saved plan must hold the new place; Undo must take both back. Fails on the old build ("purpose was back at its start in frame 0 of 169").
- `scripts/connection-check.cjs`: for a new connection and for both moved ends, samples every frame from just before the release and fails on any frame without a wire between the two cards. Fails on the old build (a run of frames without the wire). Waits for the saved place, not the place on screen, after a drop.
- `scripts/connection-arrangements.cjs` (run by the connection check): a caption must cut its own wire and paint no box, must not lie on its own arrowhead, and must stay in sight of its line (the way from its centre to the nearest point of its wire crosses no card). The old build fails with "caption behind card".
- `scripts/look-project-check.cjs`, at 1280, 720 and 360 px and three text sizes in both engines: the connection keys have their own ground; Turn around is drawn; the selection row stands under the board; the Composer field fits its placeholder on one line with the chip; the chip shows its whole name above 720 px (new `connection` assertions). New cases: `pad` (24 px colours, focus ring on the chosen colour, Tab reaches the canvas and the paper shows it, opening Add colour leaves the colours in place, the colour field has a hairline), `column` (picture on the heading edge, Picture and Look share one column padding, theme names on their swatches' centre line, radius labels inside their frames, esc Board lights under the pointer), `tray` (640 by 400, large text: focusing the last tool leaves the page unscrolled and the rail ends with the board). All fail on the old build.

## Check results

All on this branch's last commit, with the Rust core built with `--features fixtures`:

| Check | Result |
| --- | --- |
| `(cd ui && npm run check && npm run build)` | pass |
| `node scripts/align-check.cjs`, `type-check.cjs`, `row-check.cjs`, `flat-check.cjs`, `words-check.cjs`, `value-check.cjs` | pass |
| `node scripts/window-join-check.cjs` and `--webkit` | pass |
| `node scripts/look-project-check.cjs` (both engines, all cases including the new `pad`, `column`, `tray`) | pass |
| `node scripts/board-hands-check.cjs` and `--webkit` | pass |
| `node scripts/connection-check.cjs` and `--webkit` | pass |
| `node scripts/project-picture-check.cjs` and `--webkit` | pass |
| `node scripts/board-check.cjs <folder>` and `--webkit` | pass |
| `node scripts/tools-check.cjs` and `--webkit` | pass |

## Left open

- Merging into the current `main` (which has since taken the Home, plan and terminal repairs) gives two small text conflicts in the shared menu chip: in `ui/src/workspace/form.tsx` keep main's `onMouseDown={mouseFocus}` and this branch's drawn chevron `<I n="chev" />`; in `ui/src/workspace/form.css` keep main's two new `.surface-chip` hover and press lines and this branch's `.surface-chip>.i` rule in place of `.surface-chip>span:last-child`.

- The native Mac window was not rebuilt; native findings 4 and 6 were reproduced and repaired in the WebKit engine the Mac window uses (sheet 7), not in the debug host.
- The stage tabs' focus rings (board finding 21) belong to the plan worker.
