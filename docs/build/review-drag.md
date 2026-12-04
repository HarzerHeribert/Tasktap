# Item 04. Repeat dragging

**Done on the project board and the part canvas.** The cause reproduced in WebKit was that the pointer handler lifted the card and disabled hit testing on its source before WebKit could start the native drag, so WebKit ended the drag while the mouse was still down and subsequent movement selected card text.

The worktree Review host opened the copied plan in a temporary home. Computer Use denied access to that isolated app, so the real WKWebView window was photographed at rest but was not driven. The event sequences below came from Playwright WebKit with real mouse input, in one page on the original production bundle.

| Attempt before the fix | Recorded sequence | Result |
| --- | --- | --- |
| First Core drag | `pointerdown → mousedown → selectstart → pointermove/mousemove → pointerup → mouseup` | Lifted and landed 57 CSS px right and 42 down |
| Second Core drag | `pointerdown → mousedown → selectstart → pointermove/mousemove → dragstart → dragend → pointermove/mousemove → pointerup → mouseup` | Stayed in place, 43 characters selected |
| Build card | Same failed sequence, with no `dragover` or `drop` | Stayed in place, 44 characters selected |
| Opened note body | `pointerdown → mousedown → pointermove/mousemove → pointerup → mouseup` | The press handler excluded the body. The note stayed in place and the preceding selection remained |

With the same small mouse movements, disabling selection alone still produced the interrupted drag. Restoring hit testing on the lifted source gave `dragstart → dragover → drop → dragend`. The fix lets the browser claim a native mouse drag before rendering its lift. Pointer-owned drags still lift at 3 px. An opened note can be dragged by its body, and its editor still accepts mouse text selection.

A native drop in WebKit can also leave the next press with `mousedown` and no fresh `pointerdown`. Diagram nodes now recognize that press. In Chromium, crossing a child can send `dragenter` and defer `dragover` until release. Both events now update the landing rectangle.

## Acceptance and photographs

Each engine landed ten consecutive drags on the copied plan. Core moved three times, followed by Build, Challenges, a note, a docked line out and back, and two moves on a part canvas. Every drop cleared `data-hand`, `data-drag-source`, `data-landing-for`, pointer capture and DOM selection. The largest landing-edge difference was 0.50 CSS px in Chromium and 0.141 CSS px in WebKit. Escape restored the starting rectangle and the next drag landed. Both engines also passed reduced motion, moving a flow board followed by two drags of its inner node, and selecting text in the editor.

The approved card is 220 × 88 px. At 150% the copied plan's Core card occupied 420 × 526 CSS px in Chromium and 420 × 528 in WebKit, including its thumbnails and docked rows. The rectangle follows the item's actual footprint and the board's grid. The docked line returned to a 420 px wide row in both engines. One Chromium picture initially grew from placeholder size as its SVG loaded. The final measurements used the loaded picture.

The folder is `../shots/review-1203/built/drag/` relative to the worktree. It contains the approved stage, before-fix traces and photographs, 34 full-window 2× photographs per engine, and side-by-side comparisons. [Open the photograph gallery](../../../shots/review-1203/built/drag/index.html).

## Files and verification

The shared hunks in `ui/src/workspace/board.tsx` handle press ownership, capture and native landing events. The hunks in `ui/src/workspace/board.css` set read-only card selection and the opened note's cursor. The only other implementation hunk is the node press handler in `ui/src/draw/diagram.tsx`. The existing `scripts/board-hands-check.cjs` now cancels one real drag, then checks five consecutive real drops in each engine.

| Command | Exit | Result |
| --- | --- | --- |
| `cargo build --offline --manifest-path core/Cargo.toml --features fixtures --jobs 3` | 0 | Worktree service |
| `cargo build --offline --manifest-path host/Cargo.toml --features review --jobs 3` | 0 | Isolated test identity, fixture service sidecar |
| `cd ui && npm run check && npm test && npm run build` | 0 each | TypeScript passed, 139 tests passed in both invocations, production bundle built |
| `node --check scripts/board-hands-check.cjs` | 0 | Syntax passed |
| `ruby scripts/workflows-test.rb` | 0 | 13 tests, 409 assertions |
| `node scripts/board-hands-check.cjs` | 0 | Chromium, 35 s |
| `node scripts/board-hands-check.cjs --webkit` | 0 | WebKit, 40 s |
| `git diff --check` | 0 | Clean |

The worktree's Rust targets, generated host sidecars and temporary test homes were removed. The data volume showed 926 GiB total, 813 GiB used, 76 GiB available and 92% capacity. The implementation and this hand-back share one commit on `build/rv-drag`. Its full hash is available with `git log -1 --format=%H -- docs/build/review-drag.md`.
