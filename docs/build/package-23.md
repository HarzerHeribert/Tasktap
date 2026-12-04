## Built

New project opens the Mac folder picker directly. The project header shows Vision, Plan and Build with a fact from the core under each name. A part takes over the Project tab’s name, and its path keeps the way back visible. Find searches the terminal beneath it. Pressing the notch count opens the waiting item in Align52. [Project](../../output/rebuild/states/board/one-1280.png) and [terminal Find](../../output/rebuild/states/find/many-768.png).

Popups grow from their centre in 240 ms and shrink back in 180 ms. Dismissing one immediately releases its keyboard handlers, timers and microphone. Reduce Motion shows the final frame immediately. [Opening and closing New task](../../output/rebuild/motion/popup.webm).

## Learned

I reviewed **600 pictures** covering 40 screens in five states at 360, 768 and 1280 px. At 360 px the first New task frame clipped Start, and a long recording destination ran past the edge of the display. Both now fit. I also corrected a sidebar count that fell below its project name and a Settings frame that changed height between sections. [Narrow New task](../../output/rebuild/states/capture/one-360.png), [recording destination](../../output/rebuild/states/notch/longest-360.png) and [Settings](../../output/rebuild/states/settings-agents/empty-360.png).

| Pictures reviewed | What I saw |
| --- | --- |
| Home, Earlier, sidebar, terminals and Find | The empty Home gives the folder key room. Find stays over its own scrollback and leaves the neighbouring pane visible. |
| Board, Vision, Build, part, package, editor and draft | The purpose card remains readable in a narrow pane. Long path steps shorten on one line. An empty Build shows the stage header and clear space below it. |
| Draw, pictures, Look, registry, preview and results | The result pictures revealed a second copy of the terminal summary below the report. Opening a result now marks it read and shows its content once. |
| Decisions, questions, New task, Settings and Welcome | Short popups leave more room below than above. Tall Settings sections scroll inside a stable frame. The dimmed window leaves the popup’s action distinct. |
| Notch | At rest the desktop is clear. A waiting item adds a single count. While recording, the level and destination occupy the space beside the camera. |

## Turned

- I measured the popup’s vertical position against the free space after reserving a 16 px window margin. A tall popup can use that space.
- An empty Home shows the folder key. If someone saves a thought before opening their first project, Home shows the For later row so they can send that thought to a folder.
- When fitting every card would take the board below 88% scale, the opening view fits the purpose card, or the first card if there is no purpose. The Fit key always shows the complete layout.
- The notch opens the first waiting question, then a plan item, then a result. Tapping the existing capture shortcut opens New task. Holding it for 180 ms records for the last open project, or saves the thought in For later when there is no project.

## Waits

The Mac window checks used the repository’s disposable picker selection. The voice check used a generated tone and fixture transcript. Physical microphone input, manual use of the macOS New Folder control and Windows desktop operation remain unverified.

## Stand-ins

- The Vision destination shows the saved purpose or the current project-start question. Package 27 supplies the four editable vision lines. [Project view](../../ui/src/workspace/project.tsx)
- The Build destination opens existing packages from a plain list. Package 27 supplies the ordered package table. [Project view](../../ui/src/workspace/project.tsx)

## Done when

| Change | Result and verification |
| --- | --- |
| 1. Centred popups | **Holds.** Chromium and WebKit checked placement, entry, exit and reduced motion. The dismissal checks verified immediate microphone and shortcut cleanup. |
| 2. New project | **Holds.** The real-core folder checks exercised opening and creating a folder. The passive Mac host opened the selected folder directly. |
| 3. Terminal Find | **Holds.** A three-match scrollback produced 1 of 3, 2 of 3 and 1 of 3 with Return and Shift+Return. Escape restored terminal focus. |
| 4. Empty Home | **Holds.** The project-start check measured the centred heading and single folder key, then opened the folder. |
| 8. Part path | **Holds.** The package path had three pressable steps. Escape returned to the part and then the board. The tab showed the part’s name. |
| 12. Board fit | **Holds.** The narrow-pane check located the whole purpose card on opening and every card after Fit. The 200-item board recorded zero idle board mutations. |
| 15. Notch | **Holds.** The idle notch had no controls. Pressing the count opened the exact question, plan item or result. The passive Mac smoke test followed the fixture agent’s question and result into the workspace. Holding the shortcut captured one spoken thought for the selected project, and releasing it stopped the microphone. |
| 16. Sidebar | **Holds.** The sidebar showed the core’s project stage and kept the name, stage and count on one row. The decorative shapes are gone. |
| 17. Stage line | **Holds.** All three displayed facts matched a disposable core’s `plan.stages` reply. Each stage opened its view. |

`scripts/ui-check.sh` passed with 2,004 row measurements and zero named exceptions. The alignment check passed, and the flat-surface suite passed 464 checks. The typography check measured 892 keys across small, default and large text. Over 150 seconds, the working Home kept 190 elements, one canvas and an 8.3 ms median frame time. The core passed 526 tests with 25 conditional tests skipped. The host passed 58 tests and the UI passed 88. Rust formatting, Clippy, TypeScript and the production window build passed.

`node scripts/project-surface-check.cjs --native` verified the folder picker and detached Project tab. `host/scripts/smoke.sh --only 'A thought saved,Capture in a project,The run,Where Align52 shows itself'` passed with the fixture agent in a temporary home. [Frame checks](../../scripts/frames-check.cjs), [real-core and native window checks](../../scripts/project-surface-check.cjs) and [all state pictures](../../output/rebuild/states).

Package 23 is committed locally on `build/p23`. Both Cargo target directories were removed.
