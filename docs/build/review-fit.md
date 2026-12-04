# Fit review, 3 December 2026

**1. Project board spacing — done.** The original run found Menu bar icon overlapping Site among 13 board objects. After the fix, the smallest measured clearance across all 13 objects was **27 board pixels** at 100%, 50% and 30% in Chromium and WebKit. Reopening the copy produced identical part positions. Site and Core kept their saved places. Challenges moved 24 px right and 20 px up. Menu bar icon moved 46 px right and 44 px up. Connections use the displayed rectangles.

The service reads existing project positions from `board/places.jsonl`. For a missing part it tries three columns at 290 px intervals and rows at 265 px intervals, budgeting 254 px of width and 16 px of clearance. The window previously drew its 280 px cards directly in those slots, shrinking the nominal horizontal gap from 36 px to 10 px. Inside a part it already lays out unsaved boards in groups with a 40 px board gap, preserves hand placements, and uses `besideSpot` to try an opened entry on each side with a 20 px gap before falling back to `freeSpot`. Workspace `layout.ts` arranges split panes. The project board now measures each card with its dock, gives explicitly marked hand placements priority, then visits parts in plan order. A clear coordinate stays exact. On collision the shared `freeSpot` uses padded rectangle intersections to choose the nearest point on the 24 px grid. Equal-distance candidates prefer the smaller vertical displacement, then a stable coordinate order. Opening the board issues no placement write. Legacy project parts can have saved coordinates without a hand-placement flag.

At 100% the 280 px cards keep their count rows and picture feet, with dotted ground between Site and Menu bar icon. At 50% the counts, pictures and attached notes remain visible. At 30% all eleven part names fit in the viewport and each card has a separate footprint. The approved zoom sketch isolates Core. The real plan adds connected cards and docked notes, and its far faces keep the room occupied by their full-size cards.

**2. List group arrows — done.** In the opened Board part, Decisions points down and Mockups points right. Both 10 px chevrons start at the outer row arrow’s x-coordinate in the 18 px column, 24 px before the writer’s mark. Each is vertically centred on its mark and uses the quiet text colour. The proposal omits the group arrow. The package specifies it. The photographed plan contains three mockups.

[Side-by-side 2× photographs and the original failure](../../../shots/review-1203/built/fit/index.html). Stages 05 and 06 were captured before editing. The full-window photographs use a temporary plan copy and the supplied Review service with isolated data and home directories.

## Files and verification

Board placement and connection geometry use `ui/src/workspace/board.tsx` and the existing `freeSpot` in `part-canvas.ts`. The List change is confined to the opened group toggle in `ui/src/workspace/part-list.css`. The requested regression assertion and its two legacy slots are in `scripts/part-canvas-check.cjs`. Outside those files, three navigation steps in `scripts/outline-check.cjs` now choose List after leaving a part through the project breadcrumb. The joined breadcrumb returns to Board. The existing assertions are intact.

| Command | Exit and result |
| --- | --- |
| In `ui/`, `npm run check`, `npm test`, `npm run build` | 0 each. TypeScript passed and both unit invocations passed 139 tests. |
| `node --check` on `scripts/part-canvas-check.cjs` and `scripts/outline-check.cjs` | 0 each |
| `ruby scripts/workflows-test.rb` | 0. 13 runs and 409 assertions. |
| `node scripts/part-canvas-check.cjs` and separate `--webkit` invocation | 0 each. Two saved part slots 270 px apart clear each other by at least 24 board pixels. |
| `node scripts/outline-check.cjs` and separate `--webkit` invocation | Chromium initially exited 1 waiting for a List row on Board. With the setup corrected, 0 in each engine. |
| Requested `node scripts/same-page-look.cjs --plan … --core … --out …/fit/look` | 1 before the fix with the reported overlap. 0 on the final build in both engines. |
| Real-plan reopen, gap measurements and opened List photographs | 0. Both engines reproduced the same part positions and arrow geometry. |
| `git diff --cached --check` | 0 |

The service reported its live-watch limit and read the plan on demand. Vite emitted its large-chunk advisory. Neither affected verification. No unrelated functional failure surfaced.

The worktree has no `core/target` or `host/target` directory. `df -h /System/Volumes/Data` exited 0 and reported 926 GiB total, 816 GiB used, 74 GiB available and 92% capacity.

The [full commit hash is in the photograph index](../../../shots/review-1203/built/fit/index.html#commit). It also resolves from this hand-back with `git log -1 --format=%H --diff-filter=A -- docs/build/review-fit.md`.
