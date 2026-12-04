# Board zoom, part headers and connections

## Item 18

The three detail levels are built. At Middle the name and counts hold their screen size. At Far the mark sits to the left of the vertically centred name, with the point count in amber at the top right. Notes and open points each occupy one line below their card. Connection labels appear only at Near. The camera uses a 0.02 margin on both sides of each threshold, with a 160 ms cross-fade or an immediate switch for reduced motion.

All eleven names were measured on the copied plan. Chromium and WebKit gave the same minimum and maximum, rounded to 0.01 screen px. These photographs descend from 100%, so 60% retains Near and 35% retains Middle.

| Camera | Face | Smallest name | Largest name |
| --- | --- | ---: | ---: |
| 100% | Near | 13.00 | 13.00 |
| 60% | Near | 7.80 | 7.80 |
| 50% | Middle | 13.00 | 13.00 |
| 35% | Middle | 13.00 | 13.00 |
| 30% | Far | 13.00 | 13.00 |
| 20% | Far | 13.00 | 13.00 |

**Footprint limitation.** An old 280 px card leaves 56 screen px at 20%. The longest unbroken name needs more room even before the 22 px tile. The implementation reserves room for up to three lines of the actual name and for the Middle count row. On this plan the cards measure 470–695 board px wide, including 670 px for Core. Fit can move overlapping neighbours when the board first opens. All eleven card positions and dimensions then stayed identical across the six photographs. Below 20%, the surfaces can grow again to hold the type. The original Near footprints and fixed geometry below the photographed range remain unresolved.

The sketch shows five evenly sized cards. The real board shows eleven with different widths and shorter proportions. The longest name took two lines at 30% and three at 20%. At 30% Chromium used the allowed “Purpose” fallback and WebKit fit the complete sentence. At 20% both used “Purpose”. The six zoom photographs use the original copied plan. The separate “4 notes” and “4 points” photograph adds four notes through the service on the throwaway copy. The working photographs use a fixture session.

## Part header and Open key

Both header faults are fixed. In both engines the tile, text group and Open key on Core had vertical centres of **295.50, 295.50 and 295.50 screen px** for a one-line name, “17 new” and a work line. The key measured **28 × 28 px** at rest, over the card, over the key, selected and keyboard-focused. Every descendant kept its box when the pointer entered the card. The 16 px arrow changes colour in place and the hint appears to the right. A single press on the body or a picture preview selects the part. The Open key, Enter on the selected card and a double-click open the canvas.

## Connections

The same dashed connection measured **1.50 px stroke, 4.00 px dash and gap, 7.00 × 8.00 px arrowhead and 7.00 px port** at 100%, 50%, 30% and 20% in each engine. Across the four scales the greatest measured arrow-tip distance from a card edge was 0.016 px and the greatest shaft-to-base distance was 0.006 px. Rounded elbows use a 10 screen px radius bounded by the available segment lengths. The later connection specification supplied the 1.5 px stroke for all three levels.

[Photographs, 30% sketch comparisons, four-scale connection strips and commit](../../../shots/review-1203/built/far/index.html). Both approved stages were photographed before editing. The full windows are 1440 × 900 at device scale 2.

## Scope and verification

The UI edits are confined to the existing board, camera, part card and connection code in `ui/src/workspace`. The item 05 assertion is in `scripts/part-canvas-check.cjs`. The camera sequence and board-only capture option are in `scripts/same-page-look.cjs`. The additional hunks in `scripts/same-page-check.cjs` assert the absence of an empty facts line and zoom a scoped flow to reading size after checking its initial framing. On the unchanged base, WebKit already framed that wide flow at 0.81 and the subsequent flow-order assertion read an empty list. The check still verifies the original frame and exact flow order.

| Command | Final exit and result |
| --- | --- |
| In `ui/`, `npm run check`, `npm test`, `npm run build` | 0 each. TypeScript passed and each unit invocation passed 139 tests. |
| `node --check` on all three changed scripts | 0 each |
| `ruby scripts/workflows-test.rb` | 0, 13 runs and 409 assertions |
| `cargo build --manifest-path core/Cargo.toml --offline --features fixtures --bin align52 -j 3` | 0, one local fixture-service build |
| `node scripts/part-canvas-check.cjs`, then `node scripts/part-canvas-check.cjs --webkit` | 0 each, 25 s and 27 s |
| `node scripts/same-page-check.cjs --webkit` | 0, 8 s |
| `scripts/same-page-look.cjs --board-only` through the local measurement driver, separately with `--engines chromium` and `--engines webkit` | 0 each, 27 s and 32 s on independent temporary copies of the same plan |
| Gallery generation and footprint, line-count and endpoint measurements | 0 |
| `git diff --cached --check` | 0 |

Vite reported its large-chunk advisory and Cargo reported the existing future-compatibility warning for conch-parser. The scoped-flow check setup above was the only unrelated failure observed.

The worktree has no `core/target` or `host/target`. After cleanup, `df -h /System/Volumes/Data` exited 0 with 926 GiB total, 813 GiB used, 77 GiB available and 92% capacity.

The [full commit hash is in the gallery](../../../shots/review-1203/built/far/index.html#commit). It also resolves with `git log -1 --format=%H --diff-filter=A -- docs/build/review-far.md`.
