## Built

The 75-second Mac recording follows **Tea card** from the flat purpose question to Haiku’s finished tea picker. The person takes the draft, moves Tea picker, pastes the tin, adds and connects the steep-time note, zooms, then hands off the selection. Haiku reads both pins, shows a mock, waits for **Agree**, builds the page and points at its own pin. Following the pointer opens the board beside the terminal and centres the pin. [Watch the MP4](../../output/rebuild/first-run.mp4), [open the MOV](../../output/rebuild/first-run.mov) or [inspect the five-second contact sheet](../../output/rebuild/first-run-check/package-18-contact.jpg).

A picture pin now has one surface for the picture and its caption. Selection changes the card’s existing frame. On a part’s page, pictures keep their proportions and notes read as text in rows. The purpose field, editors, Settings and sheets use hairlines and keyboard focus to show where to type. The draft retains its heading, folder evidence and **Take draft** key. [Project draft](../../output/rebuild/surface/draft-after.png) and [Tea picker with pins](../../output/rebuild/surface/part-with-pins-after.png).

The Composer sits at the foot of the board or part that supplies its selection, including in a detached Project window. Its empty field reads **Hand off a task**. In a narrow pane the hints disappear first, then the control names give way to their marks. The selection chip stays on the line. Moving keyboard focus to the adjacent terminal preserves the board’s height and gives the terminal its full pane. [Split window](../../output/rebuild/surface/board-in-pane-after.png) and [user guide](../../site/docs/index.html).

## Learned

With a terminal alone, the visible, enabled keys at rest went from **36 to 32** in each engine. The project, agent, weight and microphone moved off the resting terminal. Draw moved into the top bar beside the split keys. [Terminal](../../output/rebuild/surface/terminal-no-composer-after.png) and [New task](../../output/rebuild/surface/new-task-after.png).

| From the terminal | Where the action lives |
| --- | --- |
| Enter a task or choose its project | **New task** (⌘N). Its project chip opens with ⌘K. Home uses the same sheet. |
| Choose the agent or weight | In New task, ⌘J opens agents and ⌘L opens configured weights. |
| Dictate | In New task, press the microphone or hold the configured speech key, ⌥Space by default on Mac. |
| Draw | The top-bar pen opens the pad. New task also keeps its Draw key and carries any words already entered. |

The table gives the number of nested boxes per rendered state **before** the change, at 1200 × 760. A single count applies to both engines. The seven-part board is the one case where they differed. **Afterwards every count was zero**, both at window width and with the content constrained to 480 pixels. The measurement file gives each checkpoint by name. [Per-page measurements and terminal key inventories](../../output/rebuild/first-run-check/package-18-flat.json).

| Page | Nested boxes before |
| --- | --- |
| Home and Welcome | First Home, one empty project, draft Home, active Home and Earlier 0 each. Welcome’s Projects, Agents and Voice pages 3 each. |
| Project start | Empty question, typed question, empty-folder draft, folder with source and helper, folder with source and no helper, and first board after taking the draft 0 each. |
| Board | Project overview 1. First layout 0. Seven-part board with faces 3 in Chromium and 11 in WebKit. Picture, note and drawing pins together 7, including each zoom level. Selected group 11. Agent pin, split board and board following a pin 2 each. |
| Part | Bare part and first Flow 0. Pinned rows 1. Part with faces 2. Flow with its picture 2. Flow, States, Looks, Decisions and Packages text views 0 each. A project proposal 2. |
| Look, registry, packages and results | First Look 0, named Look and populated Look 1 each, missing theme file 37. Registry, unmapped code, reconciliation, package detail, package editor, returned package and standalone result 0 each. |
| Draw, pointers and terminals | Empty pad, scratch, flow and tree 0 each. Tree draw-back 5. Pointer line, followed element and pointer to pad 0 each. Standalone terminal and terminal opened by a task 0 each. Dedicated Draw, Look and registry windows with empty, draft and full plans 0 each. |
| Picture review | SVG, PNG, JPEG, WebP, GIF, HTML, PDF, local web page and examples 0 each. Audio, video, shader, text and thumbnail 1 each. Before/after and sizes/themes 2 each. Frames, states and agreed picture 4 each. Numbered points 5. |
| Settings | Tasks 0. Agents 0, expanded agent 7, agent editor 9. Behaviour 5. Models 0. Projects 1 with one listed project and 3 in the busy fixture. Voice 0, Appearance 0, Terminal 1, About 0. |
| Sheets | New task 1, project list 2, agent and weight lists 1 each. Speech 3. Open workspace, create folder, find, move, reply, session, settle, send, close tab, stop and close workspace 0 each. |

## Turned

In package 17, Haiku first passed an SVG in Claude’s external scratchpad to `project show`. It then tried twice to make a folder and copy the mock directly into `.tasktap/project/mocks`. The first path was outside the project and the hook refused both direct writes. The brief and CLI help now name a working path, `./mock.html`, and tell the agent that **show** places a copy, **wait** takes that copy’s path, and the copy stays after agreement.

On package 18’s first take, Haiku read the general plan and pointed at the part without pinning a result. On the second, it read the pins and supplied its own pin and pointer. The HTML preview grew after the board centred it, leaving the pin about 78 pixels low. The board now centres again when the followed card acquires its final size, and pin placement leaves room for a part’s first picture above its note.

On the third take, Haiku’s first shell call for the selected task read both pin records and the tin SVG. Showing the mock, waiting for agreement, pinning the build and pointing at the returned key all worked on the first try. Two other commands did fail inside shell calls that reported success. `tasktap package build --help` printed usage with a failure status, and `tasktap project map ./index.html --at part/tea-picker` rejected the leading `./`. Haiku retried the map as `index.html` successfully. Both original forms now pass directly, including the mapping in a fresh Tea card folder.

With the same local Llama tokenizer as package 17 and the person’s task excluded, the default empty-project brief fell from **370 to 310 tokens**. With the same Tea picker selection it fell from **379 to 376**. The board instruction sits beside the selected paths. The filmed version of that comparison was 380 tokens. The four-token trim and the two CLI corrections were verified after the third take.

## Waits

Three signed-in attempts used Claude Code on `claude-haiku-5-5`. The driver answered Claude’s trust question for the exact disposable folder. No operating-system prompt was answered. Of 39 watched paths, 37 kept their original checksum or missing-file status. Claude changed `~/.claude.json` and `~/.claude/plugins/known_marketplaces.json`. Both changes were left in place. The Review windows closed. [Checksums before](../../output/rebuild/first-run-check/package-18-before.sha256) and [after](../../output/rebuild/first-run-check/package-18-after.sha256).

## Stand-ins

The movie shows the real Mac window and the signed-in agent. A driver supplied the person’s gestures, typing and agreement. Browser fixtures and an isolated native fixture agent supplied the reproducible gallery states. The native flat check found zero nested boxes in 52 states, including the package editor, live session sheet and detached pad. A separate Mac check opened SVG, sealed HTML, video, audio, PDF and Quick Look previews through the app’s file transport. [Native start](../../output/rebuild/surface/native-start-question.png), [board](../../output/rebuild/surface/native-board.png), [terminal](../../output/rebuild/surface/native-terminal.png) and [native measurements](../../output/rebuild/first-run-check/package-18-native.json).

## Done when

- The board, surface, start, picture and flat checks passed in Chromium and WebKit. I inspected the full-window and narrow pictures. The flat check covers 116 states at two widths in each engine. [Chromium pictures](../../output/rebuild/surface/) and [WebKit pictures](../../output/rebuild/surface/webkit/).
- Both movie files are H.264 at 1280 × 800. In the inspected frames the question lies flat, the terminal has its own writing line, the cards and tin stay clear of one another, and the connecting line stays outside the words.
- All 524 core, 58 host and 88 UI tests passed. TypeScript, the production UI build, Rust formatting and all-target Clippy passed. The package, code-registry, task-routing and slow-start checks also passed.
- Committed locally on `build/p18`. Removed `core/target` and `host/target`. The owner’s installed Tasktap and its running core were left alone.
