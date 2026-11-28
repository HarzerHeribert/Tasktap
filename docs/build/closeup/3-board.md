# Close-up: the board, its tools, connections and drawing, by Claude Opus 5.5

## Looked at
All pictures named below are in /Users/eneas/projects/tapped-work/closeup/3-board/ (inventories in `inv/`, stills in `stills/`, my own interaction pictures in `lab/`, the check scripts' frames in `checks/` and `frames/`, evidence crops in `crops/`). I looked at every contact sheet and every picture cited.

- **board**: inventory `many` 720 px default Chromium (31 controls, 4 sheets) and `longest` 360 px large WebKit (30 controls, 4 sheets); extra inventory `empty` 720 px WebKit (purpose entry); stills `empty`, `one`, `failing` 720 px WebKit and `many` 1180 px WebKit and Chromium. Own WebKit runs at pixel ratio 3: the fixture board with one connection of each of the four kinds (joins, leads to, refers to, is a kind of) plus captions and an agent's line, at 1180 px default and 360 px large: every connection's ends and arrowheads, a wire at rest, under the lamp and under keyboard focus, selected-connection keys for three kinds with hover and focus on each key (WebKit and Chromium Tab walk), label editing with a long label, one, two and three selected things, Escape; Tab walk through cards and wires; tool rail with all eleven examples at 1180 px and three at 360 px large; Connection tool active; Pen stroke, Pen arrow across two cards and the Pen's floating bar; file drop target on a part; purpose entry disabled, typed and hovered. From the patched check copies (writing only into `checks/`): connection-check `--webkit` (kinds, words, handles and preview, selected keys, agent lines, zoomed in and out, arrowhead close-ups), board-hands-check `--record --shots --webkit` (183 frames: drag over a part, refused file, paste and drop, two pinned pictures, duplicate with Option-drag, multi-selection with "Delete selected pins and connections"), tools-check `--record --webkit` (films of every example play, six agent arrivals with the light travelling from the tool, a card drop on the spring; frames taken with ffmpeg and looked at around each change).
- **pad**: inventory `many` 720 px default Chromium (16 controls) and `longest` 360 px large WebKit (15 controls); stills `empty`, `one`, `failing` 720 px WebKit and `many` 1180 px both engines. Own WebKit runs: Tab into the canvas, swatch hover and focus, the Part menu open with hover, "Add colour" field empty, typed and closed, a stroke while drawing, "Add text" label editor empty and typed, colour-name field focus, sending for a draw-back. project-picture-check `--webkit --pictures` (real core): Draw pane with scratch, drawn-back answer with numbered points, sizes, states, formats.
- **picture**: inventory `many` 720 px default Chromium and `longest` 360 px large WebKit (6 controls each); stills `empty`, `one`, `failing` 720 px WebKit and `many` 1180 px both engines; own WebKit run at 720 px; the check's picture pictures (points, agreed, before-and-after, every format).
- **look**: inventory `many` 720 px default Chromium and `longest` 360 px large WebKit (8 controls each); stills `empty`, `one`, `failing` 720 px WebKit and `many` 1180 px both engines; own WebKit run with a theme file (`ui/src/tokens.css` served through the fixture) at 720 px, measured; the check's Look pictures (named look, missing theme, end).

Not covered, and why:
- Saved results after an edit on the fixture board: the state fixture answers board, pad and label writes with nothing, so each save shows the fixture's "TypeError: null is not an object (evaluating 'e.rev')" line (not reported, it is the fixture). Because of that I have no picture of a Pen arrow after it turned into a connection, of a renamed caption after saving, of Undo and Redo (⌘Z, ⇧⌘Z) restoring a board change, or of a custom colour added to the Draw palette. board-hands-check and connection-check pass those steps against the real core, but their saved frames are at pixel ratio 1 and I did not find a defect in them.
- Zoom by gesture: my Meta-plus-wheel input panned the fixture board away instead of zooming, so the zoom pictures are the connection-check's at pixel ratio 1.
- Numbered points in the picture review at pixel ratio 3: the fixture's Picture view does not render points from SVG metadata, so the points were seen only in the picture check's pixel-ratio-1 pictures.
- Card lift, drop and the 560 ms spring were seen only in the 30 fps WebKit film from tools-check (no defect seen, overshoot too small to judge at that size); reduced-motion twins and the native Mac window were not opened (the native crew covers the Mac host).
- The board-hands and connection checks were run in WebKit only; Chromium runs of them were not repeated.

## Findings

### 1. A short connection's label is put on the far side of its source card, away from its arrow
- Where: board, connection-check arrangement "kinds" at Fit and zoomed out, 1200 px, default text, WebKit; the `leads-to` connection Tea list → Steep timer, caption `g[data-caption]` inside `svg.board-wires`
- Seen: the two cards are stacked 19 px apart; the arrow sits in that gap, but the caption "starts" is drawn above the Tea list card (about 90 px from its arrow at Fit, 60 px zoomed out), where it reads as a title of Tea list or as the label of the `reads` connection arriving there.
- Expected: a caption sits on or beside its own line (as "reads time" does in the next arrangement); when the gap is too small, beside the arrow, not across the source card.
- Seen also: at 360 px, large text, after Fit, the captions keep their full size while the cards shrink to a few pixels, and "is the printed form of the running order" lands above the Purpose card, far from the line from the link note to Cue sheet (my fixture board with four connections, WebKit).
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/label-starts-detached-zoomedout.png, /Users/eneas/projects/tapped-work/closeup/3-board/crops/label-starts-detached-fit.png and /Users/eneas/projects/tapped-work/closeup/3-board/crops/lines-360-overview.png (middle frame)
- Kind: fault
- Likely place: `ui/src/workspace/connection-route.ts` (label placement), `ui/src/workspace/connections.tsx` `drawLine` caption

### 2. The selected-connection keys have no ground of their own; other wires run through the label field and "Delete connection"
- Where: board, a selected connection, 1200 px, default text, WebKit; `.connection-keys` (role group "Selected connection")
- Seen: the kind keys, the label field and the "Delete connection / claude" row are drawn straight onto the dotted board. Two neighbouring wires cross "Delete connection", another wire's arrowhead and a dashed end show at the left of the label field, and the end handle and a wire stub poke out beside the Tea list card. The board dots show through between the keys.
- Expected: rule 4 and rule 5 (layer 3): a popover gets a lighter ground, a fine translucent edge and two shadows, and covers what lies beneath it.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/connection-keys-frame2.png (and frame1 for the plain case)
- Kind: fault
- Likely place: `ui/src/workspace/connections.css` `.connection-keys`; `ui/src/workspace/connections.tsx` `ConnectionKeys`

### 3. Under the pointer's lamp, connection captions and the selected-connection keys show as hard-edged black boxes
- Where: board `many` with four connections added to the fixture, 1180 px, default text, WebKit; caption `g[data-caption] > rect` (fill `var(--bg)`) and `.connection-keys` (background `var(--bg)`)
- Seen: at rest the caption's backing rect matches the board, so "cites" simply interrupts its wire. When the pointer's lamp lights the board, the rects keep the unlit `--bg` and appear as black rectangles behind "cites" and "the running order" (crop frame 2); the open `.connection-keys` panel shows the same black slab with square corners against the lit board.
- Expected: a caption that only breaks its wire (for example the text's own `paint-order: stroke` halo, which the rule already sets) and a popover with its own lighter ground, edge and shadow (rule 4); no shape that appears only because the lamp passes.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/wire-rest-hover-focus.png (rest, lamp, keyboard focus) and /Users/eneas/projects/tapped-work/closeup/3-board/crops/label-edit.png
- Kind: polish
- Likely place: `ui/src/workspace/connections.tsx` `drawLine` (`<rect fill="var(--bg)" />`), `ui/src/workspace/connections.css` `.connection-keys`

### 4. The board's bottom edge jumps about 32 px and Fit moves when the selection gains an action key
- Where: board `many`, 1180 px, default text, WebKit; `.board-command-row` with `.board-actions` and `button.board-fit`
- Seen: with two parts selected the row is empty and Fit floats inside the board (Fit centre y 671). Adding a note to the selection brings "Delete pin": the row turns into an in-flow strip with a hairline, the board's bottom moves from y 695 to about 663, the line of feedback above it rises about 33 px and Fit drops to about y 679 on a different ground (readings from the 3× pictures). Clearing the selection reverses it, so every click on the board can resize the board.
- Expected: selecting things changes the selection, not the board's size; the row keeps one place (rule 10, "a key that shifts when its label changes" in the brief's friction list).
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/command-row-shift.png (top: two parts selected; bottom: two parts and a note)
- Kind: polish
- Likely place: `ui/src/workspace/board.css` `.board-command-row:has(.board-actions:empty)` (absolute) against `.board-command-row` (in flow)

### 5. The Composer's selection chip cuts "Rehearsal timer and …" to "Rehearsal timer a…" with most of the row empty
- Where: board `many`, two parts selected, 1180 px, default text, WebKit; the chip at the right of the Composer (`.project-composer`, selection chip with ×)
- Seen: the chip reads "Rehearsal timer a…" at about 150 px wide while some 900 px of the Composer row stand empty to its left.
- Expected: rule 1 and handbook 3.3: running text shortens only when the room runs out; the full selection name stays one interaction away.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/selection-chip-two.png
- Kind: polish
- Likely place: the Composer chip's max-width (`ui/src/workspace/board.css` `.board-task-chip` or the Composer styles)

### 6. "Turn around" is a small text arrow beside four drawn line keys
- Where: board, selected connection, 1180 px, default text, both engines; `.connection-keys > div > button.btn:nth-of-type(5)`
- Seen: the four kind keys are drawn 24×18 line samples with 1.5 px strokes; "Turn around" is the text glyph ⇄ at small type size, visibly thinner and about half the width of its neighbours, in a dimmer grey.
- Expected: one row, one hand (rule 12, handbook 9.2 "pieces that come from different hands"); the turn-around key drawn with the same stroke and box as the kind keys.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/keys-hover.png (middle frame shows its hover) and /Users/eneas/projects/tapped-work/closeup/3-board/crops/keys-focus-chromium.png
- Kind: polish
- Likely place: `ui/src/workspace/connections.tsx` `ConnectionKeys`, the "Turn around" button

### 7. The Draw pane's colour swatches are 12 × 12 px targets with no hover answer
- Where: pad `many` 720 px default text (Chromium) and `longest` 360 px large text (WebKit), and my own WebKit run; `div.scratch-pad > header.scratch-head > div.draw-palette > button.ink` (five buttons, "Draw in violet" … "Draw in #b79cf2")
- Seen: every swatch measures 12×12 px with 8 px gaps (parts.json flags small_target 12×12 on all five); the hit area is the drawn dot. Hovering a swatch changes nothing, while "Add colour" and "Undo stroke" beside them light a ground. At large text the swatches stay 12 px.
- Expected: rule 6 and handbook 3.6: every hit area at least 24 px even when the drawn thing is smaller; a hover answer like the neighbouring keys.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/pad-swatches-hover-focus.png (top frame: pointer on green, unchanged)
- Kind: fault
- Likely place: `ui/src/workspace/picture.css` `button.ink,.draw-legend i{width:12px;height:12px}`

### 8. Keyboard focus on the chosen swatch is invisible: the selection ring overrides the focus ring
- Where: pad `many`, 720 px, default text, WebKit and Chromium; `button.ink[aria-pressed=true]`
- Seen: focus on the violet (chosen) swatch looks exactly like rest, a white 1 px ring at 3 px offset; focus on an unchosen swatch shows the accent ring. In the inventory the violet swatch's rest, focus and press crops are identical.
- Expected: a focus mark that differs from the selection mark on every key (brief: "focus ring missing").
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/pad-swatches-hover-focus.png (middle: violet focused; bottom: pink focused)
- Kind: fault
- Likely place: `ui/src/workspace/picture.css` `.ink[aria-pressed=true]{outline:1px solid var(--fg);outline-offset:3px}` beats `ui/src/parts.css` `:focus-visible{outline…}` by specificity

### 9. The drawing canvas takes keyboard focus without any visible ring
- Where: pad `many`, 720 px, default text, Chromium inventory control 012 "Drawing canvas" `main.main > div.scratch-pad > div.scratch-paper > svg.scratch-ink` (tabindex 0)
- Seen: the canvas's focus crop is identical to rest; the ring that `:focus-visible` draws 1 px outside the svg is cut by `.scratch-paper{overflow:hidden}`, whose edges coincide with the svg's. In WebKit, Tab from "Add text" jumps past the canvas straight to the colour-name field, so the Mac engine never lands there by Tab.
- Expected: a visible focus mark on everything that takes focus; an inset ring or the paper's own edge lighting while the canvas has focus.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/pad-canvas-rest-focus.png (left rest, right focus)
- Kind: fault
- Likely place: `ui/src/workspace/picture.css` `.scratch-paper`/`.scratch-ink`; `ui/src/workspace/scratch-canvas.tsx` line 48

### 10. Opening "Add colour" shoves the swatches 172 px to the left, and the colour field has no edge
- Where: pad `many`, 720 px, default text, WebKit; `.draw-palette` with `input.scratch-field` ("Custom colour")
- Seen: closed, the palette sits at the right end of the header (first swatch at x 479). Pressing + inserts a field between + and "Undo stroke"; the palette, right-aligned by `margin-left:auto`, slides left and the first swatch lands at x 307 (measured), so the dot the person was about to press moves. The field itself is bare grey "#rrggbb" text with no hairline or ground, reading as a label rather than a field.
- Expected: the keys the pointer is on stay where they are (brief friction list); a field is a row with hairlines (handbook 1.3).
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/pad-colour-field.png (open empty, typed, closed)
- Kind: polish
- Likely place: `ui/src/workspace/draw.tsx` lines 227-262; `ui/src/workspace/picture.css` `.scratch-head .draw-palette{margin-left:auto}`

### 11. The menu chip's chevron is a text "⌄" that sits about 3 px below the label's centre line
- Where: pad header, "Part" chip "Rehearsal timer ⌄", 720 px and 360 px, both engines; `header.scratch-head > button.surface-chip` (MenuChip, shared with other screens)
- Seen: the chevron is the glyph ⌄ at small size; its centre sits about 3 CSS px lower than the label's x-height centre and it is thinner than the drawn chevron of the Composer's "Claude Code" menu two panes away.
- Expected: one chevron for one meaning, centred on the label (handbook 9.2 "the same action drawn in several shapes"; brief "icon off its text's optical centre line").
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/chevrons-compared.png (top: Part chip; bottom: Composer)
- Kind: polish
- Likely place: `ui/src/workspace/form.tsx:204` `<span aria-hidden="true">⌄</span>`

### 12. The picture review indents its picture 8 px inside its own heading, and its column differs from Look's
- Where: picture `many`, 1180 px and 720 px, WebKit; `header.part-heading.path-heading` against `figure[data-picture="timer.svg"]` and its caption
- Seen: at 1180 px the breadcrumb starts at x 147 and "esc Board" ends at x 1032, while the picture and its caption run from x 155 to 1024, 8 px in on both sides (at 720 px: heading text from x 29, picture from x 37; picture to x 682, "esc Board" to x 690). On Look, the same picture and caption share the heading's edges exactly (x 132 to 1047), so moving between the two screens also shifts the breadcrumb 15 px.
- Expected: handbook 3.7 "columns share edges"; one column for the project's sub-pages.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/picture-vs-look-edges.png (top Picture, bottom Look, both 1180 px WebKit)
- Kind: polish
- Likely place: `ui/src/workspace/picture.css` (the picture view's frame padding) and the picture page's column width against `ui/src/workspace/look.tsx` `.project-look`

### 13. The breadcrumb "Cuegrid" and the "esc Board" key give no hover answer, and their focus rings touch the letters
- Where: picture and look, `many`, 720 px, default text, Chromium inventory controls 004 and 005 (`header.part-heading.path-heading > h1 > button`, `button.path-up`), same at 360 px large WebKit
- Seen: rest and hover crops are identical for both, while every other key on the screen (Draw, New task, Settings) lights a ground on hover. The focus ring is drawn about 2 px from the glyphs of "Cuegrid" and of "esc Board" (box 69.5×28 and 60×24 with 0 px padding).
- Expected: a surface the person acts on looks worth pressing and answers the pointer (handbook 1.6); the focus ring keeps the same breathing room as the other keys.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/inv/picture-many-720-chromium/sheet-1.jpg (rows 004 and 005)
- Kind: polish
- Likely place: `ui/src/workspace/project.css` (`.path-heading h1 button`, `.path-up`)

### 14. Look's radius samples are too small for their labels: "10px", "20px" and "50%" run into the curved edge, and "20px" wraps alone
- Where: look with a theme file (fixture plus `ui/src/tokens.css`), 720 px, default text, WebKit; `.radius-specimens span`
- Seen: every sample is a 26×26 box (29.2 for the four-character ones) with no padding; the labels are 24–27 px wide, so "1px"…"6px" sit 1 px from their border and "10px", "50%" and "20px" cross the rounded corners. The eighth sample breaks onto a second line on its own. One sample is labelled "in".
- Expected: a label inside its frame with the shared key padding; a row that stays one line or a grid that fills evenly (rule 1).
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/lab/look-720-default-radii.png
- Kind: polish
- Likely place: `ui/src/workspace/picture.css:306` `.radius-specimens span{min-width:26px;min-height:26px}`

### 15. On Look's theme, each group's name sits about 4 px below the row of swatches it names
- Where: look with a theme file, 720 px, default text, WebKit; the "Surfaces", "Text", "Meaning" and "Colours" labels in `.theme-groups`
- Seen: measured centre lines: Surfaces label 143.8 against its swatch row 140.0, Text 170.7 against 166.8, Meaning 197.5 against 193.7, Colours 224.4 against the first swatch line 220.5. Key, Edge, Radii and Measures line up.
- Expected: handbook 3.7 "names share a baseline with the mark next to them".
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/lab/look-720-default-full.png (left column, top four groups)
- Kind: polish
- Likely place: `ui/src/workspace/look.tsx` `Theme` groups and their CSS in `ui/src/workspace/picture.css`

### 16. Pen ink runs underneath the cards while it is drawn, so the end of an arrow drawn onto a card disappears
- Where: board `many`, Pen tool active, 1180 px, default text, WebKit; the live stroke in `.board-wires` (layer `--layer-under`) against `.board-card`
- Seen: a stroke drawn from inside the Rehearsal timer card down into the Cue sheet card shows only between the cards; the part inside each card and the arrowhead drawn at the Cue sheet's top edge are hidden behind the card faces while the person is still drawing.
- Expected: the ink being drawn stays on top until the stroke ends, the more so because an arrow ending on a card is the gesture that turns a stroke into a connection.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/pen-stroke-under-cards.png
- Kind: fault
- Likely place: `ui/src/workspace/connections.css` `.board-wires{z-index:var(--layer-under)}` holding the ink preview; `ui/src/workspace/board.tsx` ink rendering

### 17. The Pen's floating bar puts a bordered "Done drawing" key inside a bordered bar
- Where: board, Pen tool after one stroke, 1180 px, default text, WebKit; `.board-ink-tools` with the "Ink colour" MenuChip and `button.btn` "Done drawing"
- Seen: the bar has its own 1 px `--line2` border and raised ground; inside it "Done drawing" draws a second border 3 px from the first, so two outlines run parallel along the top, right and bottom. The colour chip beside it has no border, and its value reads "violet" in lower case with the low "⌄" of finding 11.
- Expected: handbook 1.3 "no box inside a box"; keys inside a floating bar drawn flat like the chip beside them.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/lab/tray-1180-default-pen-ink-tools.png
- Kind: polish
- Likely place: `ui/src/workspace/board.css` `.board-ink-tools` (lines 39-60, 214) and the `.btn` inside it

### 18. At 360 px with a board selection, the Composer's "Describe a task" wraps to two lines and the second line is cut off
- Where: board `many` with connections, one connection selected, 360 px, large text, WebKit; the Composer row (`.project-composer` textarea placeholder) beside the selection chip
- Seen: the chip "1 c… ×" takes the right of the row, the field narrows to about 90 px and its placeholder breaks into "Describe a" / "task"; the second line sits below the row's bottom edge and is cut through the middle. The chip itself shows only "1 c…".
- Expected: rule 1: the row stays one line at every width; the least important piece (the chip's words) gives way first, the field keeps its one line.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/composer-360-chip-wrap.png
- Kind: fault
- Likely place: the Composer's field and chip layout (`ui/src/workspace/board.css` `.board-task-chip`, Composer styles in `ui/src/workspace/window.css`)

### 19. A link inside a note is an 18 px high target whose focus ring touches its first letter and overshoots its last
- Where: board `many`, 720 px, default text, Chromium inventory control 025 (`a` inside `.board-note-words`), and at 360 px large WebKit (182×21)
- Seen: the link measures 182×18 (182×21 at large text). Its focus ring sits on the "h" of "https" at the left (about 1 px) and on the underline at the bottom, yet runs some 33 px past the last letter on the right, because the link box is wider than its text; the note card around it focuses with the rounded lit edge instead.
- Expected: rule 6, every target at least 24 px; a focus ring with room and the radius of the other focus rings.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/note-link-target.png (rest, focus)
- Kind: polish
- Likely place: `ui/src/workspace/board.css` `.board-note-words a`

### 20. On the purpose card each label sits about 2 px above its value's baseline
- Where: board `many`, 1180 px, default text, WebKit; `.board-card .vision-line` rows (Purpose, For whom, Done when, Left out)
- Seen: the rows align their two cells to the top (`align-items:start`) with a 12/16 label beside a 13/18 value; measured, "For whom" ends at 207.6 while "The stage manager…" ends at 210.2, so every grey label rides about 2 px high against its value.
- Expected: handbook 3.7 "names share a baseline with the mark next to them"; `align-items: baseline` or a matched line height.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/purpose-label-baseline.png
- Kind: polish
- Likely place: `ui/src/workspace/board.css` or the shared `.card-lines .vision-line` grid

### 21. The stage tabs' focus rings sit on the letters and swallow the stage's lit underline
- Where: board (all states), 720 px default and 360 px large, both engines; stage tabs "Vision", "Plan", "Build" in the project toolbar (boxes 39×27, 27.5×27, 32×27, padding 0). The toolbar is shared with the plan screens, so the plan crew may report the same ring.
- Seen: the focus ring is drawn about 1–2 px from the first and last letter ("V…n", "P…n", "B…d"), its top edge lies on the toolbar's top hairline, and on the current stage the chromatic underline is squeezed inside the ring's bottom edge, merging with it. The view keys Board, List and Record on the same bar get a ring with 8 px side room.
- Expected: one focus treatment on one bar, with the room the neighbouring view keys get; the lit underline left whole.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/stage-tab-focus-webkit.png (Vision, Plan, Build focused, WebKit 720 px)
- Kind: polish
- Likely place: `ui/src/workspace/project.css` stage tab buttons (zero padding), `ui/src/parts.css:20` shared `:focus-visible`

### 22. In the numbered points under a drawn-back picture, the free answer is a filled box, unlike every other field
- Where: Draw pane, drawn-back picture with two numbered points (project-picture-check against the real core, 1200 px, default text, WebKit, pixel ratio 1); the "Your answer" field under point 2 "Left out"
- Seen: point 1 offers bordered keys "Review" and "Decision"; point 2's free answer is a grey filled rectangle with rounded corners and placeholder "Your answer", a field drawn as a box. The other fields on the board and Draw pane (connection label, colour names, "What does the sketch show?", the purpose entry) are bare rows with a hairline.
- Expected: handbook 1.3 "a text field is a row with hairlines"; one field treatment across the area.
- Picture: /Users/eneas/projects/tapped-work/closeup/3-board/crops/points-list.png (enlarged from the pixel-ratio-1 picture)
- Kind: polish
- Likely place: `ui/src/workspace/picture.tsx` numbered point answers, `ui/src/workspace/picture.css`

## Clean
- Tool rail: eleven keys at rest, hover, focus and press in both engines and sizes; the active tool's frame; every tool's example at 1180 px and at 360 px large text (heading, shortcut, drawing and sample all inside their popover, beside their key); the agent's light travelling from a tool to its place and the ice mark left on the tool.
- Arrowheads and line ends of all four connection kinds at Fit and zoomed in: tips land on the card edge, the hollow triangle of "is a kind of" and the open chevron of "refers to" are crisp; lines leave cards at mid-edge.
- Card selection: one card (lit edge and four handles), several cards, the drop-target ring on a part (outer radius = inner radius + gap).
- Part menu in the Draw pane: grows from its chip, raised ground with edge and shadow, the current part marked.
- Empty board purpose entry: field as a hairline row, disabled key clearly dim, enabled key white with the lit edge.
- Failing states of board (refused file with its reason at the drop place), pad ("The saved drawing could not be read." with one key) and picture and Look ("The timer drawing could not be read." with "Read picture again"): red mark, one sentence, one key, at the place.
