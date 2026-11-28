# Close-up: motion and state changes, by GPT-6 (Codex)

## Looked at

- Split terminal and sidebar, WebKit at 1100 × 760, default text, both motion preferences. Opened and closed the sidebar, activated a tab, dragged its title to the edge, released over the split preview and moved it again through the tab menu command. The host menu itself uses the fixture’s command chooser.
- Terminal countdown, WebKit at 1100 × 760, both preferences. Started the close row, used Undo, forced a refusal, retried and closed the tab. A separate real-core recording kept a running shell through ten seconds and verified that expiry ended the process.

- **Home, 720 × 760.** Reloaded a populated Home with delayed initial data, opened Earlier history, retried a refused usage read with 1.65 s and 3.2 s delays, and opened an existing project row. From empty Home, opened a folder in a real disposable core. The fixture supplied the chosen path to the macOS folder-picker callback.
- **New task and Composer, 720 and 1100 × 760.** Opened with the keyboard, typed during entry, chose an agent with Arrow Down and Return, cycled Tab, dismissed with Escape and checked return focus. In a real project, chose a destination, sent a task, and watched the sheet close and Home show the working band and count.
- **Settings, 720 × 760 and 360 × 760.** Switched from Behaviour to Appearance and Models, delayed the model read, forced a refusal, retried and watched the controls load. At 360 px with large text, used Arrow Down, End, Home and Escape.
- **Project Record, 720 × 760.** Opened Record with the read delayed, saw the refusal, retried, opened Decisions and reloaded the rows. Opened a separate empty Record with a delayed reply. Also opened Record after Keep in the real-core Build run.
- **Plan board, 1180 × 760.** Lifted, dragged and dropped cards, extended selection, pasted SVGs, dropped a file onto a part as a pin and used Undo. Dragged a connection handle to a second card, released, edited its label, rerouted, deleted, undid and redid. Drew a pen arrow between cards, converted the stroke, undid back to ink and redid the connection. Repeated a Purpose card drop with a slow pen-pointer gesture.
- **Board tools and signs, 1180 × 760 on the board and 440 × 180 in the specimen.** Played all eleven tool drawings. Opened and left the Flow hover example and opened Decision. A real CLI proposal triggered the agent’s Flow arrival at the part. Reviewed the popup and board split light, the Keep spark, and the Working, Loading, Arrived, Refused, Done, NeedsYou and Failed signs. Loading included the local spinner and the page lines.
- **Picture reviewer, 1200 × 760.** Opened Draw, drew strokes, requested a draw-back, opened its numbered point, entered and settled an answer, then agreed to the picture using a real core.
- **Build and result review, 1100 × 760.** Started a real fixture worker, waited for its return, opened the result, pressed Keep, checked the saved SVG and opened the resulting Record entries. Also inspected the Keep sequence from the native debug host at 1280 × 800. Its reduced-motion twin is the WebKit run.
- **Notch, 560 × 180.** Decreased the count from five to four, held voice capture with a fixture tone, expanded the wing through a host geometry event, released capture and watched the count return. The physical display cutout, microphone permission prompt and macOS compositor cadence were outside the fixture recording.

The 22 WebKit scenarios each have a full-motion film and a reduced-motion film. The native Keep sequence adds a 45th recording. Frame numbers below refer to 30 fps extractions and dimensions are CSS pixels unless stated otherwise. The films, selected frames for each gesture, and measured control paths are in the [evidence folder](/Users/eneas/projects/tapped-work/closeup/7-motion/).

## Findings

### 1. The terminal countdown cuts off the immediate close key in a split pane.

- Where: Terminal, many, 1100 × 760, default text, WebKit, both motion settings. “Close now” at `.pane .ending-rows .ending-row > button.danger`. Measured path: `section.pane.focus:nth-of-type(3) > div.ending-rows:nth-of-type(2) > div.ending-row > button.btn.danger:nth-of-type(2)`.
- Seen: The countdown row begins at x = 706.3 and measures 447.8 px across. The pane ends at the window edge, x = 1100, leaving 393.7 px and clipping 54.1 px of the row. The timer and Undo fit. The 74.4 px-wide “Close now” key starts at x = 1071.7, leaving 46.1 px offscreen. Only the beginning of the label is visible. The cut persists after the row settles.
- Expected: Keep the action and its full label inside the pane. The program name is a lower-priority column under UI rules 1 and 11.
- Picture: [01-countdown.png](/Users/eneas/projects/tapped-work/closeup/7-motion/evidence/01-countdown.png)
- Kind: fault
- Likely place: `ui/src/workspace/countdown.tsx`, `EndingRow`, and the `.ending-row` layout in `ui/src/workspace/window.css`.

### 2. A snapped board connection disappears when the pointer is released.

- Where: Plan board, populated real-core project, 1180 × 760, default text, WebKit, both motion settings. Tea picker → Tea list. The live path is `.connection-preview .wire` and the saved path is `[data-edge] .wire`. Measured path: `div.board-plane > svg.board-wires > g.chosen.connection-preview > path.wire`.
- Seen: The line spans about 157 CSS px between the two card edges. Frame 276 shows the snapped preview. Frames 277–280 show bare board between the same endpoints. Frame 281 restores the line. The gap lasts about 133 ms in both films.
- Expected: The accepted connection should remain visible from release through save. Handbook §6 requires continuous feedback at the item and rules out blinking.
- Picture: [02-wire.png](/Users/eneas/projects/tapped-work/closeup/7-motion/evidence/02-wire.png)
- Kind: fault
- Likely place: `ui/src/workspace/connection-edit.ts`, `track` clears the drag before `make` finishes saving. `ui/src/workspace/connections.tsx` draws the preview and saved wires.

### 3. Home keeps showing the usage failure throughout a successful retry.

- Where: Home, failing → loaded, 720 × 760, default text, WebKit, both motion settings. “Read usage again” at `.dashboard [data-sign="failed"] button.btn`. Measured path: `div.cols > div.col > p > button.btn`.
- Seen: During a 3.2 s read, the 24 px-high key and the red failure sentence stay in the same place and look available. Even two seconds after pressing the key, the row gives no indication that another read is under way. Usage figures then replace the row.
- Expected: Show the local loading indication during a 2–10 s read and keep the retry label. Record already distinguishes a pending retry from a refused read. UI rules 7 and 11.
- Picture: [03-read-again.png](/Users/eneas/projects/tapped-work/closeup/7-motion/evidence/03-read-again.png)
- Kind: fault
- Likely place: `ui/src/home-data.ts`, `useHomeData` and `homeFigures.retry`, and `ui/src/workspace/home.tsx`, the usage error/loading branches.

### 4. The New task agent picker opens and closes in a single recorded frame.

- Where: New task on Home, many, 720 × 760, default text, WebKit, full motion. The agent key is `.cap > .cap-agent`. Its list is `.agent-list:popover-open`. Measured path: `div#sheet-body.sh-b > form.capture.has > div.cap > div.cap-row.cap-list.agent-list:nth-of-type(1)`.
- Seen: Frame 67 shows the agent key alone. Frame 68 already shows the entire 300 × 83 px list with both rows. Its edges match the settled frame. Return removes the whole list between frames 98 and 99. The reduced-motion twin looks the same. A separate frame callback measured the list at its full size and full opacity from the first sample, with zero active animations.
- Expected: The list should grow from its key over 220 ms and fold back in 140 ms with full motion. Keyboard input should still work from the first frame. UI rules 9 and 10.
- Picture: [04-agent-list.png](/Users/eneas/projects/tapped-work/closeup/7-motion/evidence/04-agent-list.png)
- Kind: polish
- Likely place: `ui/src/rings.tsx`, `AgentList`, and `ui/src/parts.css`, `.agent-list:popover-open`.

### 5. Tab leaves the New task dialog and cycles past Start and the agent key.

- Where: New task on Home, many, 720 × 760, default text, WebKit with its default keyboard settings, both motion preferences. `.sheet[role="dialog"] #capture-input`, `.sheet .cap-agent` and `.sheet button[type="submit"]`. Measured paths: `div#sheet-body.sh-b > form.capture > div.cap > textarea#capture-input` and `form.capture.has > div.cap > div.cap-row.task-actions > button.key:nth-of-type(4)`.
- Seen: In the 480 × 212 px dialog the caret disappears on the first Tab. The next two Tabs show Close focused, then the field again. Six consecutive presses repeat that three-stop cycle twice. The focus trace confirms that the invisible stop is the document body. In the longer picker sequence, Escape at that stop leaves the dialog open.
- Expected: Each Tab should move to a visible enabled control inside the dialog, including Start, with Escape dismissing the dialog and returning focus to New task. Handbook §6 and the map’s keyboard-dismissal case.
- Picture: [05-tab.png](/Users/eneas/projects/tapped-work/closeup/7-motion/evidence/05-tab.png)
- Kind: fault
- Likely place: `ui/src/workspace/sheets.tsx`, the Tab handler in `Sheets`. Settings explicitly moves focus at every Tab in `ui/src/workspace/settings.tsx`.

### 6. Home offers to open a first project while existing projects are still loading.

- Where: Home, many, fresh connection, 720 × 760, default text, WebKit, both motion settings. “Open a folder…” at `.dashboard.empty-home > button.key`. Measured path: `div.win.solo > main.main > div#main.home.dashboard.empty-home > button.key`.
- Seen: After reloading a populated Home with 1.2 s fixture transit, frames 97–170 show “Open a project” and its 134 × 24 px white key for about 2.47 s. The footer says “Starting…”. Frame 171 replaces the invitation with 202 existing projects and five outstanding needs. The reduced run reproduces this from frames 99–172.
- Expected: Reserve the empty action for a completed read with zero projects. A waiting window should show its pending state, with a loading indication for a wait over two seconds. UI rules 7 and 8 and handbook §1.
- Picture: [06-home-start.png](/Users/eneas/projects/tapped-work/closeup/7-motion/evidence/06-home-start.png)
- Kind: fault
- Likely place: `ui/src/workspace/home.tsx`, `emptyHome()` and the empty branch of `Home`, and `ui/src/workspace/main.tsx` where the initial subscription sets `ui.ready`.

### 7. A dropped Purpose card jumps back to its starting position before the board saves the move.

- Where: Plan board, populated real-core project, 1180 × 760, default text, WebKit, both motion preferences. Purpose at `.board-thing.purpose .board-card`. The recording uses pen-pointer events. Measured path: `div.project-board:nth-of-type(2) > div.board-plane > div.board-thing.purpose:nth-of-type(1) > div.board-card`.
- Seen: The drag moves the card 48 px right and 32 px down. In the reduced-motion film the card is still at the drop point in frame 276. On release it jumps the entire distance back and stays there for frames 277–283, about 233 ms. Frame 284 puts the card back at the drop point. The surrounding cards stay fixed. The full-motion run shows the same reversal under the drop spring.
- Expected: Keep the dropped card at the pointer destination while saving. The 560 ms spring belongs at that destination. Reduced motion should leave the card there immediately. UI rules 9 and 10 and handbook §6.
- Picture: [07-card-drop.png](/Users/eneas/projects/tapped-work/closeup/7-motion/evidence/07-card-drop.png)
- Kind: fault
- Likely place: `ui/src/workspace/board.tsx`, `release` clears the move preview before writing the new coordinates.

## Clean

- **Terminal navigation.** The tab-edge drop preview clears on release, the tab appears in its destination pane, and the move dialog closes after returning the tab. Sidebar opening and closing left the terminal content aligned at rest.
- **Countdown timing.** Undo restores the running terminal. At expiry the real shell stops and its tab closes. After an injected refusal the retry closes the tab. The clipped immediate action is recorded in finding 1.
- **New task and Home.** The first typed character reaches the opening dialog. Escape from the draft returns focus to New task. A submitted task exposes Home’s working band and increases the working count.
- **Settings and Record.** The Models retry and Record retry both clear their failure on press and render the requested controls or rows. The narrow Settings navigation kept the selected section reachable with Arrow Down, End and Home.
- **Board, picture and Build.** Pen conversion, Undo back to ink, Redo, connection label editing and file-pin Undo reached the expected visual states. The reviewer retained the settled answer through agreement. Keep produced its saved result and Record entries.
- **Drawings and notch.** The tool specimens left a legible still mark with motion reduced. The notch returned to four after recording.
