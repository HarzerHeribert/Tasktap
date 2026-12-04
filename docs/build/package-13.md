# Package 13. A project that starts with nothing

## Built

An empty folder opens on “What is this project for?” Write the purpose, or open Draw and sketch it. The Composer’s selected agent proposes the parts when asked. Each dashed part can be taken, changed or left on its own. A shell can run in that folder before the first plan entry exists. [Empty folder](../../output/rebuild/surface/start-empty-after.png) and [proposed parts](../../output/rebuild/surface/start-empty-purpose-after.png)

A folder with code shows its README, source count and top folders. With the first-draft helper enabled, it also shows a proposed purpose and parts with their source folders. With the helper off, the agent key, purpose field and Draw are available. A refused helper request or an agent that finishes without parts leaves a message on the page. A folder that already contains a plan opens on its entries. [Real helper draft](../../output/rebuild/surface/start-code-helper-after.png), [helper off](../../output/rebuild/surface/start-code-no-helper-after.png) and [accepted draft](../../output/rebuild/surface/board-code-taken-after.png)

Each part view offers its first entry. Look opens with “Name the first look”. The registry offers to map the actual number of loose source files and then shows a part chooser beside each path. A package result with no picture opens its changes for review. Home offers to open the first project or return to the one already open. [Part views](../../output/rebuild/surface/part-first-flow-after.png), [Look](../../output/rebuild/surface/look-first-after.png), [unmapped files](../../output/rebuild/surface/registry-unmapped-after.png), [first Home](../../output/rebuild/surface/home-first-after.png) and [one project](../../output/rebuild/surface/home-one-empty-project-after.png)

Pressing the empty picture area of a project card opens Draw on that part. Pressing the name opens its page. The part page and its pad both offer “Ask for a drawing”. The named Instrument look ends the left column with a flat divider, its description and its actions. The pad calls ink a colour in its palette, its naming field and its follow-up questions. The first steps in the guide follow the new screens. [Project cards](../../output/rebuild/surface/project-faces-after.png) and [guide](../../site/docs/index.html)

## Learned

The old plan watcher made a directory just to observe it. The new check records every path and file-content hash before folder selection and compares them again after opening, after automatic or requested proposals, and after editing a proposal. This caught writes that a populated-project check would miss. It also covers a pre-existing empty plan directory, a cloned plan and a restart with outstanding proposals.

The local helper ran on a disposable archive of `aictl` at `ffd0438e84b4ad8f07e0b4a41ead613c9fdf72c1`. It found `README.md`, three recognised source files and the folders `bin/`, `examples/` and `swiftbar/`. An early draft called this macOS tool cross-platform. The revised request asks for a short user purpose and limits platform claims to the README. The captured result names macOS and proposes Installation, Service Management, Service Registration and User Interface. Every part names its evidence. The archive still matched its opening snapshot.

Ollama’s first drawing labelled a two-condition fork as Flow. The revised drawing request distinguishes the drawing kind from the Flow tab and asks for a separate labelled edge to each child. The returned SVG kept “All clear” and “Has marks” on the person's original strokes. Package 14 verified that this was an echo. [Package 13 model output](../../output/rebuild/surface/draw-tree-ollama-echo-package-13.png)

## Turned

- The core watches the existing folder. Before the first entry, it stores proposals in Align52’s device data. Taking an entry writes it and moves the remaining proposals into the project together. Writing a replacement purpose requests fresh parts. Device drafts survive a core restart.
- The folder inventory supplies both the visible evidence and the helper’s input. An empty folder makes zero model requests on opening. With code, the enabled helper makes one inference. The agent starts only on the drafting key.
- The Mac host sizes a fresh Workspace to 90 percent of the main display width and 86 percent of its height, capped at 1920 by 1200. A detached Project page preserves terminal focus. Popping out Draw activates the pad, and returning it restores the workspace terminal.

## Waits

The Mac and Ollama observations are complete. The core suite retains its 25 intentionally ignored cases, including signed-in providers and system credential-store tests. The local Ollama model download remains available for another run. The test server was stopped.

## Stand-ins

Chromium and WebKit used the built UI, an isolated core, temporary folders, a scripted CLI agent and a provider whose inference calls could be counted or refused. The automated picker supplied the disposable directory. The native observations used the packaged app and its production sidecar with a temporary home and data folder. The check measured AppKit window order and activation, inspected the WKWebView’s focused terminal input, and sent the calculation through xterm. The helper screenshot and the returned tree both came from `qwen3-coder:30b` on Ollama. The Mac pictures are captures of Align52’s own on-screen windows, fitted to 1200 by 760.

To repeat the model checks with Ollama serving locally, run `node scripts/project-start-check.cjs --ollama-repo <repo> --pictures <folder>` and `node scripts/project-picture-check.cjs --ollama-tree --pictures <folder>`. To repeat the window observations on an unlocked Mac, build the app with `host/scripts/build.sh` and run `node scripts/native-project-start.cjs <folder>`.

## Done when

- Chromium and WebKit opened all three folder starts, used a shell before there was a plan, checked both drafting routes and refusals, reviewed proposals, opened each first part editor, and exercised Look, unmapped code, both Homes, packages and a result without a picture. The imported plan and the unaccepted drafts passed the folder comparisons.
- On the Mac’s 2560 by 1440 main display, the first window measured 1920 by 1200. Draw opened in a second pane beside the shell. Popping it out produced a frontmost, active 1696 by 1200 pad above the Workspace. The label “Choose a harbour” travelled with it. Docking left one window, returned focus to the terminal input and allowed the shell to compute 29 + 34 as 63. Both the empty folder and the folder with code opened in the native window. The disposable app closed after the observations. [First window](../../output/rebuild/surface/native-first-window.png), [Draw beside the terminal](../../output/rebuild/surface/native-draw-pane.png), [detached pad](../../output/rebuild/surface/native-pad-popped-out.png) and [empty project](../../output/rebuild/surface/native-start-empty.png)
- The final runs passed 520 core tests, 58 host tests and 88 UI tests. Protocol generation, TypeScript, the UI production build, Rust formatting and all-target Clippy passed. One intermediate 200-hook stress run hit a process-spawn error during overlapping builds. The complete rerun passed. The site and guide passed at six viewport sizes in both engines, along with the story and source-freshness checks. Chromium’s idle trace measured zero frames and 1.2 ms of script in ten seconds on the final run. The browser motion check reads Home’s project status when the ambient light is off. All 20 final pictures were visually reviewed and measured 1200 by 760.
