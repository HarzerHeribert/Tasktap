# Canvas review, 3 December 2026

**03. Nothing goes soft. Done.** A native 2× window capture showed that WKWebView resampled the shared, transformed board layer when a work animation or camera glide promoted it to a compositing layer. Disabling the light, sign, filters, and `will-change` individually still produced the soft crop. The ordinary WebKit screenshot and WKWebView snapshot both missed it.

The camera now paints magnified content at viewing density and aligns its origin to device pixels. Below 100%, the native window projects each item independently so text keeps its original layout. At 12%, 30%, 60%, and 90%, every measured part-canvas item stayed within half a screen pixel of its original projected bounds.

| Native Retina comparison, 340 × 80 device pixels | Changed before | Changed after |
| --- | ---: | ---: |
| 150%, idle versus work on a neighboring card | 8,055 | 0 |
| 90%, idle versus work on a neighboring card | 7,233 | 0 |
| Immediately after a glide versus settled | 8,055 | 0 |

The copied plan had no docked row. I added a temporary note through the service to exercise the pinned-row arrival. ScreenCaptureKit recorded its first and second displayed frames after the glide. Both matched the settled text pixel for pixel. Four samples from the work cycle and a 12 px pan also matched. The approved stage describes the fault in words. The native before-and-after crops supply the visual comparison.

**04. Dragging lifts the card and shows where it lands. Done.** A 3 px move starts the 120 ms lift to 1.03×. Each moved thing gets its own landing rectangle. The card follows the pointer, and the 160 ms drop eases into the preview. Escape restored the starting position. With reduced motion the rectangle appeared at full opacity and the card landed immediately. Connections followed the moving board items and diagram nodes.

The sketch's card measures 220 × 88 px and its grid pitch is 22 px. The real Core card measured 254 × 194 px and used the board's 24 px pitch at 100%. The rectangle follows the actual item's dimensions and ground pitch. On a part canvas it also respects occupied space. A note returning to its dock previews the actual 254 × 37 px row. Both browser engines put it precisely in that slot.

## Photographs

From the worktree, the folder is `../shots/review-1203/built/canvas/`. It contains the approved stages, 2× Chromium and WebKit windows, native display captures, and side-by-side comparisons. Start with `comparisons/03-native-crops.png` and `comparisons/04-webkit-project.png`. Both engines include a group drag, a part board, an inner node, a shape, a sketch, a note, docking in both directions, Escape, and reduced motion.

## Verification

| Command | Exit | Result |
| --- | ---: | --- |
| `cd ui && npm run check` | 0 | TypeScript and 139 tests passed |
| `cd ui && npm test` | 0 | 139 tests passed |
| `cd ui && npm run build` | 0 | Production bundle built |
| `node --check scripts/board-hands-check.cjs` | 0 | Syntax passed |
| `node --check scripts/part-canvas-check.cjs` | 0 | Syntax passed |
| `ruby scripts/workflows-test.rb` | 0 | 13 tests, 409 assertions |
| `node scripts/board-hands-check.cjs --webkit` | 0 | 34 s. Text-region equality, saved target, and all four edges sampled for 1.4 s after release with 0.5 px tolerance |
| `node scripts/part-canvas-check.cjs` | 0 | 21 s. Chromium, including node landing and layout across zooms |
| `node scripts/part-canvas-check.cjs --webkit` | 0 | 23 s. Same assertions in WebKit |
| `cargo build --offline --manifest-path core/Cargo.toml --features fixtures --jobs 3` | 0 | Worktree fixture service |
| `cargo build --offline --manifest-path host/Cargo.toml --jobs 3` | 0 | Worktree host for native captures |
| `git diff --check` | 0 | Clean |

## Outside the package files

- `ui/src/draw/diagram.tsx` owns the inner-node gesture and its attached arrows.
- `ui/src/prism/effects.tsx` contained the retired drop spring.
- `ui/src/workspace/connections.tsx` and `live-work.tsx` pass the world position of a connection end and a live mark to the fractional-zoom camera.
- `scripts/board-hands-check.cjs` and `scripts/part-canvas-check.cjs` contain the updated behavior assertions.
- `ui/package.json` lacked the requested `npm test` entry point. It now exposes the existing suite, which also runs under `npm run check`.

No unrelated failure surfaced in the requested checks. The worktree's `core/target`, `host/target`, and generated `host/binaries` were removed. After removing the temporary capture files as well, the data volume showed 926 GiB total, 809 GiB used, 79 GiB available, and 92% capacity. The implementation and this hand-back share one commit on `build/rv-canvas`. Its full hash is available with `git log -1 --format=%H -- docs/build/review-canvas.md`.
