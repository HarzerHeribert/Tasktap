# Package 14. Task names, first Home, named Look and the tree check

## Built

The sidebar and tab show **Draft the parts**, **Draft from folder** or **Draft from sketch**. All three names fit in full in both engines. Draw-back, part drawing, code mapping, reconciliation and package hand-off also name the action. For example, asking for a drawing on Project surface opens **Draw Project surface**. A task the person types keeps their words.

| Screen | Chromium | WebKit |
| --- | --- | --- |
| Typed purpose and proposed parts | [Picture](../../output/rebuild/surface/start-empty-purpose-after.png) | [Picture](../../output/rebuild/surface/webkit/start-empty-purpose-after.png) |
| First Flow after a folder draft | [Picture](../../output/rebuild/surface/part-first-flow-after.png) | [Picture](../../output/rebuild/surface/webkit/part-first-flow-after.png) |
| Home with no project | [Picture](../../output/rebuild/surface/home-first-after.png) | [Picture](../../output/rebuild/surface/webkit/home-first-after.png) |
| Home with one empty project | [Picture](../../output/rebuild/surface/home-one-empty-project-after.png) | [Picture](../../output/rebuild/surface/webkit/home-one-empty-project-after.png) |
| Instrument with theme, mood pictures and keys | [Picture](../../output/rebuild/surface/look-named-after.png) | [Picture](../../output/rebuild/surface/webkit/look-named-after.png) |

## Learned

At 1200 × 760, board 06 gives Home an 820 px column with 78 px on either side of it in the room beside the sidebar. The old first action was 480 px wide and touched the title bar. Both first states now start at x=302, y=60, 22 px below the bar. [Board 06, stored as 06-Main](../rebuild-boards/06-Main.png)

Board 09 ends its left column at Measures. The app adds Instrument below it. Previously the column was wider, the name used 13 px title type, and the keys fell below the Composer. The column now follows the board’s 280 px width and 36 px gap. Instrument uses the 11/14 section type, its description uses 13/18 body type, and Point, Change, Decide, Try and Agree fit on one row of 24 px keys. [Board 09](../rebuild-boards/09-Look.png)

## Turned

Tasktap puts the action on the first line of each generated brief. A package session also uses that line for its explicit name. Picture and result comparisons run through the helper and produce review marks without opening a task tab.

The draw-back request asks for the agent’s own clean shapes, the person’s words on the branches, and a clean symbol or words for what the hand drew. The tree check rejects copied paths and checks that each condition sits on a separate connector reaching its intended child. A clean fixture passed. Swapping the conditions or removing a connector made it fail.

## Waits

**The local model `qwen3-coder:30b` did not draw the tree back.** On both local Ollama runs it returned all nine original paths, including the wobbly diamond, question mark, arrows, boxes, check mark and return arrow. It kept “All clear” and “Has marks” and added a black fork labelled “Build path” and “Needs another drawing”. The final answer also added three numbered circles. The stricter check exited with an echo failure and saved no success picture. The Ollama server was stopped. [Package 13’s archived echo](../../output/rebuild/surface/draw-tree-ollama-echo-package-13.png)

## Stand-ins

The screenshots used headless Chromium and WebKit, disposable projects, the built UI and fixture agents. The two model runs used the product’s draw-back request and actual scratch SVG over local HTTP. No signed-in agent ran and no window opened on the owner’s screen.

## Done when

- Visually reviewed all ten new pictures and verified that each measures 1200 × 760.
- Both engines passed the project-start, project, part-face, picture, registry, package, Home, startup and alignment checks. After two local page-load timeouts, WebKit completed the full alignment sweep with a fresh process every 20 scenes.
- Passed 520 core tests, 58 host tests and 88 UI tests. The core suite retained its 25 ignored cases. TypeScript, the UI production build, Rust formatting and all-target Clippy passed.
- Committed locally on `build/p14` and removed `core/target` and `host/target`.
