# Item 18. Board title cards

The title face, its 200 ms transition and the dock-aware connection are built on `build/rv-title`.

**Title cards.** On the owner’s copied plan, all eleven part names fit at 38 board px without hyphenation. They read at 17.1 screen px at 45%, 11.4 at 30% and 7.6 at 20%. The full purpose statement fits at 30 board px and the free note title at 22. In both engines, all eight zooms preserved the Near positions and dimensions of all thirteen surfaces. The bounds checks found no overlap or cut name. A separate capture of far2 with the same input confirmed the Near geometry.

**Transition.** The five-frame strips follow Project surface and the whole board in both directions. The second word moves down before moving left, so the two words stay clear as they wrap. The strips show one name per card, with no visible jump or text over text. Continuing the pinch and reversing it mid-transition preserved the moving word’s position and size to within 0.01 board px. Reduced motion switches faces immediately.

**Connection.** At 100% and 45%, the dashed connection from Project surface enters Core on its left edge. Core’s four docked notes stay clear of the line.

**Comparison with the approved sketch.** At 45%, the mark, name and dock labels have the sketch’s sizes and alignment. The sketch shows five cards of equal height. The owner’s plan has eleven cards, 187 to 223 board px tall, and a longer purpose statement. Its open-point counts are empty. A separate copy of the review plan supplies the amber counts and the resting, hovered and selected Open-key photographs. The key measured 44 px with a 24 px arrow and 12 px to the count in both active states. A note added through the service on a temporary review-plan copy shows the two-line dock. The 70% title-card photograph approaches from below, inside the hysteresis band.

One fixture card, Export, has a Near height of just 70 px. The specified 48 px tile, 14 px gap and one 30 px title line need more than 96 px. This card uses a smaller tile to preserve its box and whole name. Every part on the owner’s plan uses the full 48 px tile.

[Photographs, side-by-side comparisons and transition strips](../../../shots/review-1203/built/title/index.html) are in `shots/review-1203/built/title/`. The board and card originals are at device scale 2. Each zoom has a geometry file alongside its photograph.

## Scope

The face lives in `part-card.tsx` and `part-glance.css`. The threshold and board measurements live in `board-view.ts` and `board.tsx`. The existing far assertions and photograph sequence changed in `part-canvas-check.cjs` and `same-page-look.cjs`.

The additional hunks in `connection-route.ts` and `connections.tsx` select a free side and remove the previous partial reservation under the card. In `board.css`, a title card keeps its surface shadow. In `depth-check.cjs`, the existing shadow check compares every part’s shadow across the threshold and closes its page server if browser launch fails.

## Verification

| Command | Exit and result |
| --- | --- |
| In `ui`, `npm run check`, `npm test`, `npm run build` | 0 each. Both unit invocations passed 139 tests. |
| `node --check` on `scripts/part-canvas-check.cjs`, `scripts/depth-check.cjs` and `scripts/same-page-look.cjs` | 0 each |
| `ruby scripts/workflows-test.rb` | 0. 13 runs and 409 assertions. |
| `node scripts/part-canvas-check.cjs`, then with `--webkit` | 0 each |
| `node scripts/same-page-look.cjs --plan "$plan_copy" --core "$review_core" --out "$shots/look"` | 0. Both engines on the copied owner plan. The final board-only pass, review-plan pass and mixed-dock capture also exited 0. A temporary capture hook recorded the geometry, key states and animation frames. |
| `node scripts/depth-check.cjs`, then with `--webkit` | 1 each. Both stop at the existing Near check for CSS filters on three fresh writer-mark SVGs. The original check against the unchanged far2 build reproduced the same three failures. The changed assertion comparing every fixture part’s shadow across the threshold passed independently in both engines, exit 0 each. |
| `git diff --cached --check` | 0 |

The Review service reported its existing live-watch limit and read the plan on demand. Vite reported its chunk-size advisory. The supplied service binary was sufficient. After cleanup, `core/target` and `host/target` were absent. `df -h /System/Volumes/Data` reported 926 GiB total, 816 GiB used, 71 GiB available and 92% capacity.

[Final commit hash](../../../shots/review-1203/built/title/commit.txt). It also resolves with `git log -1 --format=%H --diff-filter=A -- docs/build/review-title.md`.
