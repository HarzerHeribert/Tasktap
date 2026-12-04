# Photographing Align52

Run from the checkout root. Build the pages with `(cd ui && npm ci && npm run build)`, install the root browser dependencies with `npm ci` and, if needed, install the two browsers with `npx playwright install chromium webkit`. Define this shell function in the terminal you use for photographs.

```sh
shot() { node scripts/close-up.cjs "$@"; }
```

`shot agent-menu longest --webkit --width 360 --text large` opens an interactive fixture in a real browser. Chromium, 720 px and default text are the defaults. Use 360, 720 or 1180 for an inventory width and small, default or large for text. Press Return in the terminal to finish. Add `--still /tmp/menu.png` for a headless still, or `--film /tmp/menu.webm` to record your interactions until Return. Still fixtures hold ambient motion. Films and `--motion` enable it. Browser fixtures start with fresh records on each invocation.

## Screens and panes

Every row uses `scripts/close-up.cjs` and the route of the same name in `scripts/state-pictures.cjs`. **Each inventory route has five named states** — `empty`, `one`, `many`, `longest`, `failing`. Replace the last argument to switch. Each scene uses the application's ordinary parent or empty view when its object is absent. A failure specific to a read or action appears on the screen that owns it.

| Screen or pane | Open with fixture data |
| --- | --- |
| Home overview | `shot home many` |
| Agent picker | `shot agent-menu many` |
| Earlier history | `shot earlier many` |
| Terminal | `shot terminal many` |
| Task result | `shot result many` |
| File preview | `shot preview many` |
| Project record | `shot record many` |
| Project board | `shot board many` |
| Parts list | `shot list many` |
| Part detail | `shot part many` |
| Challenge points | `shot challenge many` |
| Project details | `shot project-details many` |
| Package brief | `shot package many` |
| Edit package outcome | `shot package-edit many` |
| Returned package | `shot package-return many` |
| Look | `shot look many` |
| Code registry | `shot registry many` |
| Picture review | `shot picture many` |
| Drawing pad | `shot pad many` |
| Project draft | `shot draft many` |
| Plan editor | `shot editor many` |
| Vision | `shot vision many` |
| Build | `shot build many` |
| Settings › Tasks | `shot settings-thoughts many` |
| Settings › Agents | `shot settings-agents many` |
| Settings › Behaviour | `shot settings-behaviour many` |
| Settings › Models | `shot settings-models many` |
| Settings › Projects | `shot settings-projects many` |
| Settings › Voice | `shot settings-voice many` |
| Settings › Appearance | `shot settings-appearance many` |
| Settings › Terminal | `shot settings-terminal many` |
| Settings › About | `shot settings-about many` |
| New task | `shot capture many` |
| Move task | `shot move many` |
| Answer question | `shot reply many` |
| Session details | `shot session many` |
| Settle changes | `shot settle many` |
| Send task | `shot send many` |
| Speech service | `shot speech many` |
| Close terminal | `shot close-tab many` |
| Stop session | `shot stop many` |
| Close workspace | `shot close-workspace many` |
| Find in terminal | `shot find many` |
| Welcome › Projects | `shot welcome-projects many` |
| Welcome › Agents | `shot welcome-agents many` |
| Welcome › Voice | `shot welcome-voice many` |
| Notch | `shot notch many` |
| Core connection and restart | `shot startup waiting`, `shot startup incompatible`, `shot startup draining`, `shot startup restarting`. In the waiting fixture, evaluate `__fake.welcome()` in the workspace console to film the first connection. |
| Empty project purpose entry | `shot board empty` |
| Question and terminal split | `shot terminal many`, then activate the open question or its terminal tab |
| Project or Draw in its own pane | `shot board many` or `shot pad many`. These use the same project-only route as the detached native window. |

For states outside the four walls of a still, `node scripts/window-join-check.cjs --webkit` visits startup while the welcome is held, incompatible versions, restarting, retry after update failure, stopping from the sidebar and closing from a tab. Set `ALIGN52_JOIN_PICTURES=/tmp/join-frames` for its saved frames. `node scripts/frames-check.cjs` exercises sidebar navigation, terminal scrollback, project navigation and the notch in both engines. `node scripts/terminal-size-check.cjs` drives split panes and terminal sizing. `node scripts/project-picture-check.cjs --webkit` opens picture formats, the sealed HTML preview, scratch drawings, numbered answers and Agree backed by a disposable service. For detached Draw, a sidebar pointer, and keyboard focus in the Mac window, use the native fixture below.

## Controls

Paths in this table are relative to `ui/src/`. A directory ending in a slash contains the component and its associated drawings or styles.

| Family | Drawing or component | Where to photograph |
| --- | --- | --- |
| Keyboard keys, buttons, icons and shortcut hints | `ui.tsx`, `parts.css`, `workspace/chrome.tsx`, `workspace/form.tsx` | Workspace bar, project commands, Settings, sheet actions, capture |
| Project, terminal, preview, result and Draw tabs, splits and dividers | `workspace/deck.tsx`, `workspace/layout.ts`, `workspace/window.css` | Open project, terminal, result, preview, pad |
| Stage and view tabs, sort controls | `workspace/project.tsx`, `workspace/part-list.tsx`, `workspace/build-table.tsx` | Vision, Plan, Build, Board, List |
| Home, Earlier, Record and sidebar rows | `workspace/home.tsx`, `workspace/project-record.tsx`, `workspace/sidebar.tsx` | Home and Earlier, Project Record, workspace sidebar |
| Menus, agent readings, context menus | `capture.tsx`, `workspace/menu.ts`, `workspace/sidebar.tsx`, `workspace/deck.tsx` | New task agent menu, project Composer, terminal tab, session row |
| Popups, modal actions, scrim and focus trap | `workspace/sheets.tsx`, `workspace/settings.tsx`, `workspace/welcome.tsx` | New task, move, reply, send, settle, stop, close, Settings and Welcome |
| Text, speech, search and inline editing fields | `capture.tsx`, `question.tsx`, `workspace/terminal-find.tsx`, `workspace/vision.tsx`, `workspace/packages.tsx`, `workspace/draw.tsx` | Capture, Composer, Reply, Find, Vision, package edit, drawing pad |
| Switches, segmented choices, Hue slider, model menus and shortcut editing | `workspace/form.tsx`, `workspace/settings.tsx`, `workspace/behaviour.tsx`, `workspace/agents.tsx`, `workspace/models.tsx` | Settings panes, Behaviour sentence list and agent details |
| Window, project, preview and drawing toolbars | `workspace/main.tsx`, `workspace/project.tsx`, `workspace/preview.tsx`, `workspace/draw.tsx` | Workspace, board/list, preview, pad |
| Eleven board tools, active tool and hint | `workspace/tool-tray.tsx`, `drawings/`, `prism/` | Board tool rail: rest on a key for its drawing's play and the hint beside it |
| Controls that come with their situation: zoom control, keys at a selection, Undo after an edit, a failed action's line | `workspace/board-keys.tsx`, `workspace/board.css` | Board: Command-scroll or pan for the zoom control, select the purpose or several pins, move a card |
| Drawing bar, shapes and the colour field | `workspace/drawing-bar.tsx`, `workspace/shapes.tsx`, `workspace/scratch-canvas.tsx`, `workspace/board.tsx` | Board with Pen (P), and the pad; Add colour opens the colour field |
| Board cards, selection, pins, attachments and drop target | `workspace/board.tsx`, `workspace/board-hands.tsx`, `workspace/board-pin.tsx`, `workspace/part-face.tsx` | Board, part, picture |
| Connections, anchors, label, arrow and stroke | `workspace/connections.tsx`, `workspace/connection-route.ts`, `workspace/connection-edit.ts` | Board with Connection or Pen selected |
| Countdown row and cancel/retry controls | `workspace/countdown.tsx`, `workspace/deck.tsx`, `workspace/sidebar.tsx` | Running terminal tab or background session after Close or Stop |
| Terminal question, answer keys and expanded answer labels | `question.tsx`, `ui.tsx`, `workspace/window.css` | `shot terminal longest --width 360`. Open the question, then focus an answer with the arrow keys. |
| Status marks, readings, model and stage marks | `signs/`, `drawings/`, `workspace/card.tsx`, `workspace/stage-data.ts`, `workspace/tool-arrivals.ts`, `workspace/light.tsx`, `notch/main.tsx` | Home working band, agent picker, notch, Record, Build, stage line and tool arrival |
| Numbered decisions, challenge actions and package return | `workspace/picture.tsx`, `workspace/challenges.tsx`, `workspace/package-result.tsx` | Picture, Challenge, Build and returned brief |
| Permission and update actions | `workspace/consent.tsx`, `workspace/update.tsx`, `workspace/core-update.tsx` | Models, About, incompatible-core window |

## Recording changes

The single-screen commands use the film option above. The automated commands operate actual controls, and several run a real core with a disposable folder and CLI agent. The latter are useful for photographs of saved changes. The state fixture answers reads from a fixed scene.

| Change | Trigger and recording |
| --- | --- |
| Popup opens, takes focus, closes, focus returns | `shot home many --film /tmp/popup.webm`. Activate New task, type, press Escape. `node scripts/motion-record.cjs /tmp/align52-motion` also records the popup clip, sidebar, arrival, tools and signs. |
| Sidebar or pane opens, tab changes, terminal splits or moves | `shot terminal many --film /tmp/terminal.webm`. Use the sidebar toggle and tab context menu. Drag a tab by its title to a pane edge or another tab strip and release. Use its menu to bring it back. |
| Countdown starts, cancels, expires or fails and retries | `node scripts/countdown-check.cjs --record` records the real countdown in `output/rebuild/motion/close-countdown.webm`. The check sets Before ending, starts the terminal action, cancels, lets it expire and exercises failure and retry. |
| Card lift, drag, drop, multiple selection, file paste, pin and undo | `node scripts/board-hands-check.cjs --record --shots` operates the board with a disposable project and records the successive frames. Add `--webkit` for the other engine. |
| Connection preview, snap, reroute, edit, delete, Undo and Redo | `node scripts/connection-check.cjs` drives two actual endpoints, the pen-to-connection gesture, label editing and history. `--frames-only` captures its comparison frames. For a filmed gesture start `shot board many --film /tmp/connection.webm`, select Connection, drag from one card to another and release. |
| Board/tool drawing, hover hint, agent uses tool, split light and spark | `node scripts/motion-record.cjs /tmp/align52-motion` films one play per drawing. `node scripts/prism-native-check.cjs` captures the native tool, example, agent arrival, popup and still twin. |
| Task leaves capture, working band advances on Home | `shot home many --film /tmp/capture.webm`. Open New task, type and send, then close the sheet. `node scripts/flow-check.cjs` measures typing and the uncovered band separately. |
| Selection, focus moves, keyboard dismissal and return | `shot agent-menu many --film /tmp/focus.webm`. Use arrows, Return, Tab and Escape. On `shot capture many`, Tab cycles the live dialog. `node scripts/window-join-check.cjs` checks focus after retry. |
| Loading, loaded, empty, refusal, retry | `SLOW_CORE=800 shot home many --film /tmp/loading.webm` delays fixture replies. Open a folder or Settings. `shot record failing --film /tmp/record-retry.webm` records a refused read and its retry. `window-join-check.cjs` clears individual injected faults and confirms successful retries. |
| Draw, answer, settle a numbered point, agree | `shot picture many --film /tmp/picture.webm` opens the reviewer. `node scripts/project-picture-check.cjs` operates the proposal and the stored decisions with the real core. |
| Build finishes, review result, Keep and new Record entry | `node scripts/package-return-native-check.cjs --record` records the native fixture worker's result and Keep. |
| Notch count, expansion, recording and reduced motion | `shot notch many --film /tmp/notch.webm` opens the notch. `shot notch longest` opens its recording fixture. `node scripts/motion-check.cjs` checks the still drawings. |

`node scripts/terminal-controls-check.cjs` measures the countdown, question, Find, project Composer, Result, title bar and moving sidebar at all three widths and text sizes. Add `--webkit` to run the same checks in WebKit. Set `ALIGN52_TERMINAL_PICTURES` to a temporary directory to save control close-ups.

For a slow first visit, reload, usage retry and a 360 px Composer with a long board selection, run `SLOW_CORE=1200 ALIGN52_JOIN_PICTURES=/tmp/align52-join node scripts/join-controls-check.cjs`. Repeat with `--webkit`. The fixture holds the retry for 2.8 seconds. It saves the working and finished states and the Composer at each text size.

In Settings, open Appearance and arrow down on Colour to photograph the selected swatch and ring. A short choice shows its options side by side while they fit. Resize or narrow the pane to see its menu. On List the sort headers give way to the same menu in a narrow pane. In a wide workspace, split the project pane to reach it. At 360 px, a half-width pane puts Board, List and Record below the stage names. `node scripts/look-settings-check.cjs` covers the Settings close-ups in both engines. For the speech Key, open the speech-service sheet and choose **Another server**.

## Native window with disposable data

On this Mac, `host/scripts/smoke.sh` builds the pages, normal and fixture cores, speech helper and debug host. It starts and removes its own test home. For a short build and native launch use `host/scripts/smoke.sh --only 'Capture in a project'`. For photos, run `node scripts/native-flat-check.cjs /tmp/align52-native --pointers` after the build. It photographs the native panes and operates the eight pointer destinations. `node scripts/native-board-check.cjs /tmp/align52-board.png --debug --window-content` saves the WKWebView content directly.

`ALIGN52_JOIN_PICTURES=/tmp/align52-native node scripts/native-menu-check.cjs` compares the fixture’s actual macOS menu with the command table, saves the shortcut readings and photographs the count, then the expanded notch with two rows. The native board check resizes its fixture to 640 × 400 and hit-tests Challenge. The native flat check photographs the detached ink controls and checks their press areas.

For a window that stays open for photography, run this in an interactive terminal after building. The fixture agent, project, preferences, sockets and shell home belong to the temporary launch. Return closes it.

```sh
node -e 'const {launch,DEBUG}=require("./scripts/app-driver.cjs"); (async()=>{const app=await launch({exe:DEBUG,fixture:true,front:true}); try {await app.prepare(); console.log("Press Return to close"); await new Promise(r=>process.stdin.once("data",r));} finally {process.stdin.pause(); await app.quit();}})().catch(e=>{console.error(e);process.exitCode=1})'
```

Use an awake, unlocked physical display for compositor cadence, energy, and a real permission prompt. The debug host can still check DOM geometry and save WKWebView content on a locked display.

## The board after the owner's first try (y-board)

`node scripts/y-board-films.cjs` films, in WebKit against a disposable core and in the native debug window with real pointer events, the hover along the tool rail, the zoom control appearing and leaving, each shape drawn with the drawing bar and read back with `align52 project read`, picking and adding a colour, and the Composer at rest, after its "/" key and with words. The films are `output/rebuild/motion/y-board-*.webm`; `node scripts/y-board-films.cjs --webkit-only` or `--native-only` films one side. `BEFORE_DIST=<folder>/ui/dist node scripts/y-board-sheets.cjs` makes the before-and-after sheets `output/rebuild/y-board-sheet-1.jpg` to `-8.jpg` from those films and from fixture pictures of a build of `main` as it was (the head of the script says how to build that folder). `node scripts/native-board-check.cjs --debug` runs its board story in a passive debug window (only a passive one takes the debug channel's `resize`) and then, in a second, active window, hovers the eleven tools with the system's own pointer events (`scripts/native-pointer.swift`) and requires every card to keep its place to the pixel, then shows and hides the zoom control with a real Command-scroll and a real two-finger pan.

## Board saves and the Mac Composer (y-join)

Run `node scripts/y-board-films.cjs --join` in an unlocked Mac session with the debug host and core built. The disposable fixture records a saved drag, a refused drag, the rail, zoom, drawing, CLI readback and slash-to-Start. The film names begin with `output/rebuild/motion/y-join-`. The agent-key check compares macOS window captures with WKWebView snapshots while an installed fixture agent is selected. Use `--join --composer-only` to repeat it. See the [six comparison sheets and check results](y-join.md).
