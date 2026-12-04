# Title tiles on the project board

**Done on `build/rv-tile`.** At 68%, Core measures 280 × 153.31 board px and Project surface measures 280 × 196.63. All eleven parts on the owner’s plan use one of those two heights. The extra 43.31 px is exactly one line at the board’s 38 px name size.

| Item | Result on the copied plan in Chromium and WebKit |
| --- | --- |
| Part tiles | Done. The 48 px mark and the name share a left edge 24 px inside the surface. The mark-to-name gap is 14 px. The last line has 24 px beneath it. |
| Threshold and motion | Done. The bottom edge changes height over the existing 200 ms face change in both directions. The five-frame strips show one moving name. Reduced motion switches straight to the final box. |
| Placement | Done. Fit measures the intrinsic Near faces, including when a board opens zoomed out. All thirteen top-left corners matched across the six requested scales and after reopening at 20%. No surfaces overlapped. |
| Connections | Done. The surface and the router use the same height each frame. Across 66 Chromium and 24 WebKit live samples, the greatest endpoint distance from an edge was under 0.012 screen px. Ports and heads retained their screen size at all six scales. |
| Count, Open key and selection | Done. The owner’s plan has no open-point counts. A separate copy of the review plan shows Core’s amber 4 at rest, beside Open on hover, and inside the selected tile’s glow. |
| Purpose and free note | Done. The complete purpose statement takes four lines and 184.75 board px. The free note grows from 55 px in Near to 70.16 px for its two-line title. Both keep their top-left corner. |

The approved sketch gives its example cards equal heights. The package brief calls for a fitted bottom edge, most visible on one-line titles such as Core and Site. The owner’s plan has eleven parts and a longer purpose statement than the sketch. Photographs at 100%, 72%, 68%, 45%, 30% and 20%, both transition directions, and the side-by-side comparisons are in [the 2× gallery](../../../shots/review-1203/built/tile/index.html).

## Files

The implementation is in `part-card.tsx`, `part-glance.css` and the shared `board.tsx` hunks for intrinsic measurements, placement, visible bounds and landing targets. The existing assertion in `scripts/part-canvas-check.cjs` now requires identical dimensions within each face and identical origins across both. Those four files and this hand-back are the complete tracked change.

## Verification

| Command | Final exit and result |
| --- | --- |
| In `ui`, `npm run check`, `npm test`, `npm run build` | 0 each. Both unit runs passed 139 tests. |
| `node --check scripts/part-canvas-check.cjs` | 0 |
| `ruby scripts/workflows-test.rb` | 0. 13 runs, 409 assertions. |
| `node scripts/part-canvas-check.cjs`, then `node scripts/part-canvas-check.cjs --webkit` | 0 each |
| `node scripts/same-page-look.cjs --plan "$owner_plan" --core "$review_core" --out "$shots/look"` | 0. Full real-plan run, both engines. Temporary capture instrumentation recorded the geometry, the strips and the reopened board. |
| Same script with `--board-only` on the review plan, then on the owner’s plan in the larger window | 0 each. Amber-count states, complete-board photographs and live transition measurements. |
| `git diff --cached --check` | 0 |

An early browser run caught a resize-observer write during delivery. The final implementation measures the two faces on the board’s scheduled frame and uses one transition for the boxes and their routes. The final browser runs passed the resize guard. The Review service reported its existing watch limit and read the plan on demand. Vite emitted its chunk-size advisory.

After cleanup, `core/target` and `host/target` were absent. `df -h /System/Volumes/Data` reported 926 GiB total, 816 GiB used, 73 GiB available and 92% capacity.

The [final commit hash](../../../shots/review-1203/built/tile/commit.txt) also resolves with `git log -1 --format=%H --diff-filter=A -- docs/build/review-tile.md`.
