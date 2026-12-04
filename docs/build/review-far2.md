# Board zoom review, 3 December 2026

**Item 18 is done.** All eleven part cards measure 280 board px wide. Near content sets their height. The compact faces, the note preview, the purpose preview and the dock summaries contribute no width or height to placement.

## Comparison

At 100%, the eleven cards, the purpose and the free note match the positions and dimensions of the fit build on the copied plan. The title, writer’s tile and 28 px Open key share a vertical centre. The Near title keeps fit’s 118 px line measure, so “Workspace window” still wraps and Build keeps its original place. A read title has balanced padding where its “new” line clears. Those two details also preserve the arrangement after opening parts. The hint and the connection treatment come from far.

At 30%, item 18 shows five broad cards with the mark beside each name. The real plan has eleven cards, each 84 screen px wide. Names sit in the centre at 12 px. Cards at least 64 screen px tall have a 16 px tile above the name. Shorter cards show just the name and any open-point count. The current plan supplies the docked notes. The separate review-plan photographs show the amber counts and docked points.

At 20%, each card is 56 screen px wide. The 70 px face scales down to 80% of its size, giving every name 9.6 px type. Three names need an internal break in both engines, in the words “Workspace” of “Workspace window”, “Challenges”, and “command” of “Project command”. All names remain whole. WebKit prints a hyphen in “Chal-lenges”. Chromium uses its anywhere-wrap fallback for that word. At 30%, WebKit fits the full purpose statement and Chromium uses “Purpose”. At 20%, both use “Purpose”.

The dock labels stay centred at 11 screen px and switch to the count alone when the words exceed the card width. The compact Open key sits beside the selected surface so its hit area stays clear of the wrapped title.

## Measurements

Smallest and largest of all eleven rendered card widths in screen pixels, rounded to 0.01 px. The camera descends through the thresholds.

| Zoom | Face | Chromium min–max | WebKit min–max | Name size |
| ---: | --- | ---: | ---: | ---: |
| 100% | Near | 280.00–280.00 | 280.00–280.00 | 13 px |
| 80% | Near | 224.00–224.00 | 224.00–224.00 | 10.4 px |
| 70% | Near | 196.00–196.00 | 196.00–196.00 | 9.1 px |
| 60% | Row | 168.00–168.00 | 168.00–168.00 | 13 px |
| 45% | Row | 126.00–126.00 | 126.00–126.00 | 13 px |
| 30% | Stacked | 84.00–84.00 | 84.00–84.00 | 12 px |
| 20% | Scaled stack | 56.00–56.00 | 56.00–56.00 | 9.6 px |

In both engines, board-space positions and dimensions stayed fixed through all seven captures. No visible dock label or board surface overlapped another. Every rendered name stayed inside its own card, including those outside the near camera’s viewport.

[Photographs and side-by-side comparisons](../../../shots/review-1203/built/far2/index.html). Both proposal stages were captured before editing. The full windows are 1440 × 900 at device scale 2. Each board photograph has a JSON file with its measured boxes and text ranges.

## Scope and verification

The UI edits are in the board camera, board, part card and part-glance stylesheet. The two script changes are the existing part-canvas assertion and the camera sequence in same-page-look. No hunks outside the package files. The published demo was untouched.

| Command | Exit and result |
| --- | --- |
| In ui, `npm run check`, `npm test`, `npm run build` | 0 each. TypeScript passed and each unit invocation passed 139 tests. |
| `node --check scripts/part-canvas-check.cjs` and `node --check scripts/same-page-look.cjs` | 0 each |
| `ruby scripts/workflows-test.rb` | 0. 13 runs, 409 assertions. |
| `node scripts/part-canvas-check.cjs`, then `node scripts/part-canvas-check.cjs --webkit` | 0 each. Includes the 25% boundary, the number-only dock at 12%, and the 280 board px width at every tested project scale. |
| `node scripts/same-page-look.cjs --plan "$owner_plan" --core "$review_core" --out "$shots/look"` | 0. Full fit command with a local screenshot measurement hook, both engines, temporary plan and service home. |
| Review-plan capture with `--board-only`, geometry audit and comparison gallery | 0 each |
| `git diff --cached --check` | 0 |

The supplied Review service was sufficient. The service reported its live-watch limit and read plan changes on demand. Vite reported its existing chunk-size advisory. One visual issue remains in the retained connection routing. At 100%, the dashed connection from Project surface enters Core from below and runs between the marks in its docked note rows. The fit photograph has the earlier horizontal approach. The notes remain legible.

No service build directories remain in this worktree. After cleanup, `df -h /System/Volumes/Data` reported 926 GiB total, 813 GiB used, 76 GiB available and 92% capacity.

[Final commit hash](../../../shots/review-1203/built/far2/commit.txt). The same hash resolves with `git log -1 --format=%H --diff-filter=A -- docs/build/review-far2.md`.
