# zP. See agents at work on the board

## Built

The board shows where an agent is reading, writing, drawing, building or testing. Opening a part shows activity at the entry concerned, at Challenges or under Code. A mark gives the agent’s name and start time. Activating a terminal agent’s mark opens its pane. A refused write briefly shows the same reason the agent received.

Agents can run `align52 project where` to read the person’s current stage, part and selected entries. The command help, agent brief, user guide, command reference, UI rules and plan of record describe the behaviour.

## Learned

A worker can have a task before it has a terminal. Its session supplies the terminal ID that makes the mark actionable. In the Mac fixture, the reopened board led back to that exact terminal, where the original worker printed a fresh line.

## Turned

- A mark stays for three seconds after the command, edit or worker ends. Repeated activity at the same place keeps its start time while the mark is visible.
- Three agents appear side by side. The overflow number opens the remaining agents. When one agent has several activities at a place, its refusal takes precedence, followed by its latest activity.
- A task sent with one selected entry starts with a reading mark there. Draws, challenges and package builds announce their own activity.
- An outside agent’s mark shows its name and activity. A Align52 terminal ID makes a mark actionable.
- When several windows show the same project, `where` uses the most recently active project view. Hiding or closing that view releases its selection.

## Waits

None for package P.

## Stand-ins

- `scripts/zp-live-native.cjs` supplies two fixture agents in temporary homes. They use the real command, core, project files and terminal panes. Installed agents occupy those panes in normal use.
- `scripts/close-up-parts.cjs` and `scripts/motion-pages.cjs` supply four simultaneous marks for repeatable WebKit measurements. The plan service reads a disposable copy of the frozen sample. The native films use live activity from the core.

## Done when

| Requirement | Result and evidence |
| --- | --- |
| 1. Live marks | **Holds.** One fixture agent read and wrote at Core and Site while another challenged Speech and a package worker built at Core. A read appeared in 61 ms against a one-second assertion. The native fixture also checked the challenger inside Challenges. The registry integration test observed a building mark at the part owning the edited file. [Board film](../../output/rebuild/motion/zP-board.webm) and [frames](../../output/rebuild/zP-sheet-1.jpg). |
| 2. Passing signals | **Holds.** `passing_work_is_visible_to_late_windows_without_changing_plan_or_record` checked a second window’s snapshot, the three-second lifetime, the plan revision, the Record version and every file’s bytes before and after. The native window also recovered standing marks after quitting and reopening. |
| 3. Refused writes | **Holds.** A missing picture produced the same refusal in the command and at its destination. The native fixture saw it on the Site card and at the selected decision inside Site, then watched the command mark leave. [Part film](../../output/rebuild/motion/zP-part.webm) and [frames](../../output/rebuild/zP-sheet-2.jpg). |
| 4. Mark to terminal | **Holds.** `node scripts/zp-live-native.cjs --film` activated the building mark after reopening, checked the selected terminal ID and read fresh output from its worker. [Terminal film](../../output/rebuild/motion/zP-reopen-terminal.webm) and [frames](../../output/rebuild/zP-sheet-3.jpg). |
| 5. Current selection | **Holds.** The native fixture read a selected card and a selected decision through `align52 project where`. Focusing the worker with the board hidden returned `nothing selected`. The core test also round-tripped two selected entries. |
| 6. Quiet, stable marks | **Holds.** Native measurements found identical card positions as marks arrived and left. WebKit checked all four mark controls, opened the fourth agent and verified that reduced motion stopped the working animation. The board and part close-ups covered 360, 720 and 1180 px. [Six close-ups](../../output/rebuild/zP-sheet-4.jpg). |

The window passed `npm run check` with 92 tests and `npm run build`. Core and host passed `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings` and `cargo test --workspace --no-fail-fast`. The core run reported 653 passes and 26 ignored tests. The host reported 79 passes. All 17 guide checks passed. The whole-screen close-up scan also reported clipped neighbouring cards and long existing labels. The 24 measured mark controls across the six views all fit, with clear hit targets.

The regression checks passed in Chromium and WebKit wherever supported. They covered `align-check`, `flat-check`, `words-check`, `value-check`, `window-join-check`, `look-project-check`, `board-check`, `board-hands-check`, `tools-check`, `project-surface-check`, `challenge-check` and `packages-check`. The Composer, voice, project-start and project-registry checks passed as well.

Package P is committed locally on `build/zP`. The working tree is clean. The final cleanup removed `core/target` and `host/target`.
