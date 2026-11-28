# Close-up: popups, sheets and menus, by Claude Haiku 5.5

## Looked at
- New task (capture): inventory at 720 default and 360 large (WebKit, 3x); whole-window and sheet stills for empty, one, many, longest, failing (720) and many at 1180 and longest at 360 large; keyboard Tab, Shift+Tab, Escape trace; Talk press; disabled Start against enabled Start; scrim click; agent and destination listboxes opened and pictured.
- Move task: inventory 720 and 360 large; stills of all states at 720 and many at 1180; Tab trace; Escape with focus on a choice and on the body.
- Reply, Session details, Settle changes, Send task, Speech consent, Close terminal, Stop session, Close workspace: inventory at 720 many and 360 large longest (every control, rest/hover/focus/press, WebKit); whole-sheet stills at the five states, 720 WebKit, plus many at 1180 and longest at 360 large. Geometry (top, bottom, centring, scroll) read for every sheet; Tab and Escape traces were run for each sheet, but I looked at the pictures of Reply, Session, Settle, Send and Speech only through their inventory sheets.
- Agent picker (agent-menu): inventory at 720 and 360 large; its listbox opened in WebKit.
- Menus opened by script, WebKit: agent picker and destination listbox (New task, Board, Agent menu), Part menu (Pad), Agent model (Settings Models), Behaviour (first trigger only), Agents (first trigger only), Voice (first trigger only), Appearance Colour, Projects (first trigger only), each at 720 default and 360 large. Popups for the second and later triggers on the same settings pane did not open: the first popup stayed open and blocked the next click, so those triggers are not covered.
- Core-update screen: incompatible, draining (after Wait for sessions to end), restarting (after Restart now) at 720 default and 360 large; before and after pictures looked at for draining 720 and 360 and restarting.
- Not covered: system context menus (drawn by the host through Tauri menu.ts, never opened in the page); the window menu button (same host menu); the Preview actions button opens no popup inside the page (focus stayed on body), so it is likely a host menu too; the restarting before/after pictures for 360 were not examined one by one.

## Findings
### 1. In Move, Tab cycles only between the first choice and the page body, so the second choice and Cancel cannot be reached from the keyboard
- Where: Move task, many, 720 default, WebKit. Controls: "Beside Make the rehearsal timer readable on mobile" (choice 1), "Beside zsh" (choice 2), "Cancel".
- Seen: Tab sequence after opening: choice 1, BODY, choice 1, BODY, choice 1, BODY. Choice 2 and Cancel never receive focus. All three buttons are visible, enabled and not inert.
- Expected: Tab moves through every control of the dialog and wraps inside it (the dialog is aria-modal).
- Picture: /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/probe-move-tab.png
- Kind: fault
- Likely place: ui/src/workspace/sheets.tsx (sheet keys and focus handling, around the Frame component and the choice list)

### 2. In Move, Escape does nothing while focus is on the body after Tab, so the sheet stays open
- Where: Move task, many, 720 default, WebKit.
- Seen: after two Tab presses focus is on BODY; Escape leaves the sheet open (sheet count 1). With focus on choice 2 Escape closes the sheet. Same run shows Escape working when focus is on a choice.
- Expected: Escape closes the sheet from any focus position inside it, as "Cancel" promises (esc key cap shown).
- Picture: none beyond the probe record in probe3.json (moveEscOnBody)
- Kind: fault
- Likely place: ui/src/workspace/sheets.tsx (key handler is bound to the sheet element, so focus on body never reaches it)

### 3. In New task, Tab reaches only Close and the text field; the chip, Cuegrid, Draw, Talk and Start are skipped
- Where: New task, many, 720 default, WebKit.
- Seen: Tab sequence: BODY, Close, textarea, BODY, Close, textarea. Shift+Tab from Close reaches Start, then textarea, then BODY. The controls "Claude Code" (cap-agent), "Cuegrid" (dest-chip), "Draw", "Talk" and "Start" are visible and enabled in the DOM with no tabindex, yet Tab never lands on them.
- Expected: every visible control of the dialog takes Tab in document order, and focus wraps inside the dialog.
- Picture: /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/probe-start-many.png (the Start key in the same dialog)
- Kind: fault
- Likely place: ui/src/capture.tsx (the Tab handling of the live dialog and the focus order of the control row)

### 4. The disabled Start key in an empty New task looks exactly like the enabled one
- Where: New task, empty, 720 default, WebKit; control "Start" (button.key, disabled true).
- Seen: disabled Start has the same white gradient background as the enabled key (background-image starts "linear-gradient(90deg, rgb(185, 138, 94) ...") with opacity 1 and the same inset white top edge; same 122x24 box and the same label colour rgb(13, 13, 14) as when enabled. The picture of the disabled and enabled keys cannot be told apart.
- Expected: a disabled key reads as disabled (the chromatic lit edge only on active white keys per the rules; a disabled key should be dimmed or flat).
- Picture: /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/probe-start-empty.png (disabled) next to /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/probe-start-many.png (enabled)
- Kind: fault
- Likely place: ui/src/ui.tsx and ui/src/parts.css (the .key rule has no disabled state)

### 5. Pressing and holding Talk in New task removes the whole action row and opens Settings at Voice
- Where: New task, many, 720 default, WebKit; control "Talk" (button.mic) in the row with Cuegrid, Draw and Start.
- Seen: at rest and hover the row shows Cuegrid, Draw, mic and Start (mic at 418,362, 32x28). On mouse down the row is empty (no task-actions buttons left), the New task sheet is gone, and the window shows the Settings sheet on Voice with "Where your speech becomes text: On this Mac" and "Checking...". On release the row is still empty and the picture is blank. Whether the Voice pane is meant to open when speech is not set up cannot be decided from the pictures.
- Expected: a press on Talk shows its pressed state and keeps the New task sheet with its row; no other sheet opens.
- Picture: /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/probe-talk-down-window.png (Settings Voice on press), /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/probe-talk-hover.png (the mic before press)
- Kind: fault
- Likely place: ui/src/capture.tsx (mic press handler and the voice state that swaps the row)

### 6. The agent and destination listboxes have a chromatic gradient edge, against the rule that only white keys and marking lines carry the lit edge
- Where: New task, 720 default, WebKit; the "Choose agent, Claude Code" listbox (cap-row cap-list agent-list) opened under the chip; the same edge appears on the destination listbox.
- Seen: the listbox outline shows an orange-to-blue gradient on its left, right and bottom edge, the same lit edge as a white key. Its open row for "Claude Code" is highlighted with a flat grey fill.
- Expected: a plain hairline or no edge on a menu; the lit edge only on white keys and marking lines (docs/ui-rules.md).
- Picture: /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/menu-capture-720-default-0-popup.png
- Kind: fault
- Likely place: ui/src/capture.tsx (agent-list and cap-list styles in ui/src/workspace/window.css or capture styles)

### 7. The 29 by 16 px Draw control is a small target whose focus ring hugs its text
- Where: New task, many, 720 default, WebKit; control "Draw" (button.cap-draw), 28.9 x 16 px; in longest at 360 large it is 33 x 18 px.
- Seen: the focus ring (Tab focus) is drawn tight around the word with almost no padding; rest, hover and press show only the word on an unchanged background. Target height is 16 px, under the 24 px used by neighbouring keys (Talk 32x28, Start 122x24).
- Expected: at least 24 px target height, with the focus ring given padding around the label, as the neighbouring Cuegrid chip has.
- Picture: /Users/eneas/projects/tapped-work/closeup/6a-popups/inv/capture-many-720/sheet-1.jpg (row 005 Draw, focus column)
- Kind: polish
- Likely place: ui/src/capture.tsx (the cap-draw button) and ui/src/parts.css

### 8. On the core-update screen at 720, the Wait button sits on the message line while Restart falls to a second row; at 360 both stack, so the two actions are not laid out the same way at each width
- Where: core-update section (incompatible and draining), 720 default, WebKit; buttons "Wait for sessions to end" (btn, 159.7 x 24, at 496.7,352) and "Restart now (ends 2 sessions)" (btn danger, 194.1 x 24, at 24,384).
- Seen: at 720 the Wait button is inline at the right end of the message line and Restart is alone on the next row at the left; the picture shows the two buttons at different left edges. At 360 both buttons are at the same left edge (x 24), one under the other.
- Expected: the two actions share one alignment rule at each width (both on one row, or both stacked on the same edge).
- Picture: /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/core-draining-720-default-before.png (720), /Users/eneas/projects/tapped-work/closeup/6a-popups/pics/core-draining-360-large-before.png (360)
- Kind: polish
- Likely place: ui/src/workspace/core-update.tsx (the action row layout)

## Clean
- Sheet placement: every sheet of the ten kinds sits horizontally centred (centreX 0 at 360, 720 and 1180, default and large text) and its top is about 0.34 of the free room above and below it, close to the one-third the owner asked for. The scrim covers the window and a click on the scrim closes New task.
- Sheet keys rows: Cancel is white and unmarked; the red keys are only Stop session, Stop and close, Stop and discard, Restart now (each ends running work or discards work), and their label colour and red are consistent across Session, Stop, Close terminal, Close workspace and Settle at 720 and 360 large.
- Focus rings on the keys of the sheet inventories were complete, not cut, on Cancel, Stop, Close, Follow up, Open terminal, Allow and Not now (crops only; whole-sheet pictures were not all examined).
- No horizontal page overflow at any width checked (docOverflowX false everywhere).
- Speech consent sheet: its radio row, fields and Not now and Allow keys lay out with no overlap at 360 large and 720.
- Reply: the three numbered answers and the Reply field wrap without cut text at 360 large; focus on the numbered rows shows the outline (inventory sheet, reply-longest-360).
- Agent picker (New task agent chip): rest, hover, focus and press states of the chip are consistent with its neighbours.
