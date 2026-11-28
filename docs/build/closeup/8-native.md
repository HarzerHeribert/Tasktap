# Close-up: native Mac app, by Codex (GPT-6)

## Looked at

All pictures came from this checkout’s debug hosts with disposable data. The Mac reported a locked session, a sleeping display and zero active monitors. A window-number capture of the fixture failed. WKWebView supplied the pictures at native backing resolution. Widths and measurements below are logical pixels. The Review-feature fixture supplied the host resize command. The ordinary debug fixture supplied the notch.

| Native surface | Pictures and interactions inspected |
| --- | --- |
| Startup and Welcome | Slow-core startup, first ready window, collapsed idle notch, and the Projects, Agents and Voice steps. The first available page was dark. The interval before WKWebView’s first paint and any compositor white flash require an awake display. |
| Workspace title bar | Home and Project at 640 × 400, 360 × 760, 720 × 760 and 1180 × 760. The 360 px width was forced below the declared desktop minimum. Home was captured at all three text sizes at each width. Project was captured with large text, including a long folder name at 360. The title bar measured 38 px high and the project stage row measured 28 px. I sampled drag attributes across the title row and tried to focus the folder hint. Actual window dragging, the hint under a physical pointer, and traffic-light alignment need an unlocked window. |
| Home, Earlier and Result | Empty, one project, working and failed at 720 px, populated Home with five pending questions at 1180 and 720, and Earlier with a live project. I opened the failed task from the notch and expanded the same task on Home. |
| Menu bar | I pressed and cancelled the Tasktap, File, Edit, View and Window headings through the fixture process’s accessibility interface. All five headings had 0 × 0 frames. I compared their enumerated titles and shortcuts with the window command table. Two menu-flagged commands, Back to Home and Session details, were absent from that enumeration. Increase terminal text size exposed `*` where the command table prints `=`. The visible glyphs, actual key dispatch on this keyboard and the behaviour of macOS-added items still need an awake menu bar. These are follow-up checks. [Menu enumeration](/Users/eneas/projects/tapped-work/closeup/8-native/detail/menus.txt) |
| Notch | Count with one and five pending items, hover, click-through, fold, and recording with a synthetic tone and disposable local speech service. Hover kept the count. A click opened the pending item in the workspace. I also requested expansion through the debug host and captured the 548 × 280 view, which still painted only the count. Position against the hardware cutout needs the physical display. |
| Project board and detached Project | Board, List, tool hover example, reduced-motion example, agent arrival, selected and dragged connections, pointer follow, detached project with six persisted board positions, and the first and last board tools at minimum height. |
| Draw in a pane and in its own window | Empty canvas, answered drawing, detached drawing, four ink colours, Add colour and inline custom-colour input. Opened Settings from detached Draw and checked which window received the command. |
| Settings | The Settings menu command opened a sheet in the main workspace. The host listed only the workspace, or the workspace plus Draw when invoked from Draw. A separate Settings window could not be opened through either entry point. Inspected all nine sections with Still enabled. Expanded an About licence and scrolled to top, middle and end. |
| New task and other popups | Capture at all four widths, empty and typed, agent picker, project search, selection of five characters, caret collapse, six native Tab steps, Escape and focus return. Also inspected Move, Reply, Session, Settle, Send, Speech, Close tab, Stop and Close workspace, including their unavailable-content presentations. Even the active fixture reported an unfocused document under lock. Selection highlighting, caret blink and the active keyboard ring remain display checks. |
| Popup animation | WKWebView entry frames at 0, 220 and 440 ms, the settled sheet after the split light finished, exit frames at 0, 70 and 140 ms, and the view after removal. The driver sought the animations because the screen clock was suspended. Actual cadence requires an awake compositor. |
| Detached windows and relaunch | The same fixture data reopened Home, Project and Draw after the host exited. Main, Project and Draw had been resized to 720 × 760, 850 × 610 and 712 × 526. All reopened at 1920 × 1200 while the monitor list was empty. Exact size and position restoration on a connected display, stacking and switching the active window remain unverified. |
| Returned package | The fixture worker produced a result. I inspected the active Keep key, its pending state, the Kept row and the following steady frame. The film consists of WKWebView snapshots. [Keep frames](/Users/eneas/projects/tapped-work/closeup/8-native/keep-sequence/keep.jpg) |

The build-map smoke, flat/pointers, board, Prism, rows and package-return checks passed. The flat check followed all eight pointer destinations. Some full-motion captures had suspended popup layers, so I repeated the popup and Settings captures with Tasktap’s Still preference. The native snapshots have live control measurements from the browser inventory’s measurement function. Browser-engine control sweeps were outside this native assignment. [Contact sheets](/Users/eneas/projects/tapped-work/closeup/8-native/contact)

## Findings

### 1. The project title shrinks to “T…” while its folder path takes most of the title row.

- Where: Project board in the native Review fixture, 640 × 400 px, large text, WKWebView. The name is `main.main > header.bar > span.crumb.project-label:nth-of-type(2) > b` in `restore/parts.json`. The same truncation appears at 720 × 760.
- Seen: At the minimum size the title and path together have 266.5 px. The path receives 234.5 px and the gap uses 12 px, leaving 20 px for “Tea card”. The folder name remains fully legible at the end of the path beside the abbreviated title.
- Expected: Keep the short project name readable and give the path the remaining width. The handbook’s row and label-column rules give the name priority.
- Picture: [Minimum-width title row](/Users/eneas/projects/tapped-work/closeup/8-native/crops/project-title.png)
- Kind: fault
- Likely place: `ui/src/workspace/main.tsx`, `Bar`, and `ui/src/workspace/window.css`, `.crumb b` and `.crumb .path`.

### 2. The empty New task popup paints its disabled Start key exactly like the enabled key.

- Where: Home → New task, 1920 × 1200 px, default text, native WKWebView. The control is `form.capture > div.cap > div.cap-row.task-actions > button.key:nth-of-type(4)`, measured in `native/parts.json` under `popup-open` and `popup-selection`.
- Seen: Start is disabled with an empty field and enabled after typing “Choose green tea”. Both states paint the same 122 × 24 px white face, Return symbol, dark label and coloured edge. The two 138 × 38 px crops have zero differing pixels. The upper key in the picture is disabled.
- Expected: A person should be able to tell when Start accepts Return. The shared disabled key uses a muted face and label.
- Picture: [Start before and after typing](/Users/eneas/projects/tapped-work/closeup/8-native/crops/start-states.png)
- Kind: fault
- Likely place: `ui/src/parts.css`, `.capture .cap-row .key:disabled` overrides `.key:disabled`.

### 3. The Close key loses its Escape hint on the first frame of New task’s exit.

- Where: Home → New task → dismiss, 1920 × 1200 px, default text, native WKWebView with motion. The control is `div.popup-layer > div.sheet.sm.bare:nth-of-type(2) > header.sh-h > button.act`. The measured frames are `open-after` and `exit-0` in `settled/parts.json`.
- Seen: The last open frame reads “esc Close”. At 0 ms of the 140 ms exit, “esc” is already gone while “Close” is still at full opacity. The key shrinks from 78.5 to 50 px before the sheet shrinks. The two crops use the same coordinates.
- Expected: The departing sheet should fade and scale from its last painted appearance. Keeping the outgoing key face together avoids a separate text change at dismissal. The handbook’s motion rule specifies transform and opacity.
- Picture: [Last open frame above the first exit frame](/Users/eneas/projects/tapped-work/closeup/8-native/crops/popup-close-shortcut.png)
- Kind: polish
- Likely place: `ui/src/workspace/sheets.tsx`, `Sheets` creates the inert exit copy. The shortcut visibility rules are in `ui/src/parts.css`.

### 4. Detached Draw gives four ink colours a 12 px hit area.

- Where: Detached Draw, 720 × 560 px, default text, native Review WKWebView. In `detail/parts.json`, the first swatch is `div.scratch-pad > header.scratch-head > div.draw-palette:nth-of-type(2) > button.ink:nth-of-type(1)`. The inline editor is `input.scratch-field` in the same palette.
- Seen: Each colour is a 12 × 12 px button. The selected ring adds visible ink outside the button. A point 1 px beyond any side of the violet button hits the palette background. Add colour has a 24 × 24 px target. Opening Add colour reveals a 164.5 × 18 px field, and the area immediately above and below that field also hits the background.
- Expected: Keep the colour dots small and make the area a person can press at least 24 × 24 px. The neighbouring Add colour key and the handbook’s target rule establish that size.
- Picture: [Ink palette closed and open](/Users/eneas/projects/tapped-work/closeup/8-native/crops/draw-ink-controls.png)
- Kind: fault
- Likely place: `ui/src/workspace/picture.css`, `button.ink` and `.scratch-field`, rendered by `ui/src/workspace/draw.tsx`.

### 5. The Draw action in New task has a 16 px high target.

- Where: Home → New task, 720 × 760 px, default text, native Review WKWebView. `form.capture > div.cap > div.cap-row.task-actions > button.cap-draw:nth-of-type(2)` in `restore/parts.json`.
- Seen: Only the 29 × 16 px word “Draw” accepts the press. Hit testing 1 px outside its top and bottom reached the action-row background. Start on the same row is 24 px high. The same 16 px Draw target appeared at 1920 px.
- Expected: Make the full 24 px row height available to the Draw action. The label can keep its present size and baseline.
- Picture: [Draw beside the project selector](/Users/eneas/projects/tapped-work/closeup/8-native/crops/small-draw-button.png)
- Kind: fault
- Likely place: `ui/src/parts.css`, `.cap-draw`, and the capture action row in `ui/src/capture.tsx`.

### 6. At the native minimum height the board clips the lower tools, and focusing Challenge moves the entire board.

- Where: Project → Board, 640 × 400 px, large text, native Review WKWebView. Challenge is `div.board-worktable > div.tool-rail:nth-of-type(1) > div.tool-tray > button:nth-of-type(11)` in `rail/parts.json`.
- Seen: The board ends at y=331. States starts at y=324, leaving 7 of its 34 px above the clip. Challenge occupies y=460–494. The tray reports a 390 px client height and a 390 px scroll height, so scrolling the tray to its end moves it 0 px. Focusing Challenge instead scrolls the outer board page by 167 px. Challenge then appears at y=293–327, but Vision, Plan and Build disappear above the viewport.
- Expected: Scroll the eleven tools together within the available height. Reaching the last tool should preserve the stage row and the board’s position.
- Picture: [Tray after scrolling to the end, then after focusing Challenge](/Users/eneas/projects/tapped-work/closeup/8-native/crops/board-tray-before-after.png)
- Kind: fault
- Likely place: `ui/src/workspace/tool-tray.css`, `.board-worktable > .tool-rail` and `.tool-tray`, inside `.project-page.board-page`.

### 7. Clicking the notch for a failed task opens a Result pane that says the task started.

- Where: Notch count → Result for a failed fixture task, 1920 × 1200 px, default text, native WKWebView. `div.deck > section.pane.focus > section.result-pane > p.task-result` in `failnote/parts.json`. The same result text appeared at 720 × 760.
- Seen: One second after opening Result, the only body line says “Started on the prompt”. The 18 px line occupies a 1696 × 1106 px pane with no failure message or recovery key. On Home the very same task has the red sentence “The agent reported a failure” and an Open terminal key. Its recorded status was `failed`, its reason was `turn_failed`, and its results collection was empty.
- Expected: Show the known failure and a way to inspect the failed run at the destination of the notch click. The handbook’s Failed sign and the working Home row establish the treatment.
- Picture: [Result opened from the notch above the same task on Home](/Users/eneas/projects/tapped-work/closeup/8-native/crops/failed-task.png)
- Kind: fault
- Likely place: `ui/src/workspace/sheets.tsx`, `ResultContents` falls back to the session’s last activity when there is no result summary. The notch opens that pane from `ui/src/notch/main.tsx`, `firstNeed`.

## Clean

- **Popup placement.** The 480 × 212 px New task sheet sat at x=120 in the 720 px window and x=350 at 1180 px. At 360 px it narrowed to 328 px with 16 px margins. At the 760 px window height, its top edge stayed at y=188, within 6 px of one third of the free vertical space.
- **Keyboard routing.** New task focused its text field on entry. Native Tab reached the project, Draw, microphone, Start, Close and agent controls. Escape returned focus to the New task opener.
- **Settings scrolling.** The 629 px About pane scrolled through 2891 px of content to offset 2262. The last Libraries row and footer were visible at the end. The pane had no painted scrollbar in the inspected snapshots.
- **Notch contents.** The 24 × 24 px attention count centred its digit. Recording replaced the count with the live level and the project name, both of which fit in the 102.5 × 24 px reading.
- **Window contents after relaunch.** All three window identities returned. The restored Project contained the board and the restored Draw contained its canvas.
