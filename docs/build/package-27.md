## Built

Purpose, For whom, Done when and Left out are editable on the Vision page and the board card. An empty folder starts with “What is this project for?” In a folder with code, the helper drafts from the README and sources. With the helper off, the person can start the draft with their agent. The person can reword a line before pressing **Take draft**. Agents read the saved words through `align52 project read`. [Four-line draft](../../output/rebuild/states/draft/one-768.png) and [Board card](../../output/rebuild/states/board/many-1280.png)

Build lists every package in one table with Package, Part, Waits for, Agent, State and Used. A row opens its package. **Start** dispatches ready work and **See result** opens the returned report. The Mac window displayed a fixture worker’s 180,418 tokens as `180k`, opened its result and kept the returned SVG. [Build table](../../output/rebuild/states/build/many-1280.png)

## Learned

I reviewed 75 pictures covering Vision, the draft, the board, the purpose editor and Build at 360, 768 and 1280 px. The first wide table clipped a token figure and the result key. Both now fit. At 360 px the package name and action stay on one line. The longest draft scrolls to its Take draft key. Long vision sentences wrap on the page and shorten on the board. A refused save leaves the person’s words and the reason together. [Narrow Build](../../output/rebuild/states/build/longest-360.png) and [Refused save](../../output/rebuild/states/vision/failing-360.png)

## Turned

- Existing projects keep Purpose in `purpose.md`. The three additional entries live in `vision.md`. Each line has its own agreement. Editing a file outside Align52 reopens just the changed line.
- A “leads to” connection can pass through a free pin or a part without a package. A connection to an attached pin belongs to its part. Package names settle ties during traversal. A cycle keeps every member visible once. Dispatch still checks the package’s declared dependencies, readiness and build permissions.
- Used sums the token readings workers report for that package. Repeated observations count once. A reported zero displays as zero, and a package without a reading has a blank cell. The full count is available on the figure.

## Waits

The join with package 26 supplies the configured drawing and building agents. Package 27 used fixture agents and a local helper response for verification. Its screens reuse the existing drawings, signs and motion.

## Stand-ins

- `ui/src/workspace/project-start.tsx` uses the Composer agent for an agent-led first draft until the drawing role is available.
- `ui/src/workspace/build-table.tsx` uses the package picker’s default agent and model for Start until the building role is available.

## Done when

| Package condition | Result and evidence |
| --- | --- |
| An empty folder asks one question and the answer becomes four lines. | **Holds.** `node scripts/project-start-check.cjs` and its `--webkit` run entered a harbour project’s purpose, received the other three lines from its worker and took the draft. |
| A folder with code shows the four lines as a draft with Take draft. | **Holds.** The same check read a two-source folder, reworded proposed Purpose and verified the folder stayed untouched until Take draft. It also exercised the explicit drafting key with the helper off. |
| The four lines are edited in place on the board’s vision card and agents read them through the CLI. | **Holds.** The browser check edited all four on the card and verified the exact words and “4 of 4 lines taken” with `align52 project read`. The core project-plan test also took a vision draft while preserving a separate part proposal. |
| Build is one table ordered by “leads to”, with tabular usage figures, and pressing a row opens the package. | **Holds.** `node scripts/vision-build-check.cjs` checked order, cycles, dispatch, figures, row bounds and navigation in Chromium and WebKit. `node scripts/package-return-native-check.cjs` followed the row through Keep and saved a vision line in the local Mac window. |

The core suite passed 531 tests with 25 marked ignored. The host passed 58 tests. The UI type check, 88 UI tests, production build, Rust formatting and Clippy passed. `node scripts/flat-check.cjs` passed 464 checks. One concurrent craft run saw the loader at its 950 ms check. The isolated `scripts/ui-check.sh` run passed all 2,208 row measurements and verified all 690 pictures. `scripts/ui-check-known.json` is empty. The work is committed on `build/p27`. The working tree is clean, and this copy’s `core/target` and `host/target` were removed after verification.
