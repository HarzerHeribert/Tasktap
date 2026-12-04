# Board drag on the 120 Hz Review window

**The drag repair is implemented. The strict frame-time acceptance remains open.** On the copied plan, the native window showed 116 distinct Core positions per second. Every other part card stayed at zero renders, and the window sent zero service messages before release. One interval after the first lifted frame took 14 ms against the 12 ms limit.

**Proven cause.** Each native drag update replaced the board’s top-level preview, reran all eleven picture-bearing part faces and scheduled page-wide scroll measurements. WebKit’s default workspace configuration also scheduled rendering near 60 Hz. The tests did not reproduce the owner’s reported 3 FPS, so they cannot establish the native macOS drag-event frequency in that session.

## Two-second Core drag

The isolated worktree host used a temporary home and a copy of the owner's plan with eleven part cards, docked rows, 26 loaded thumbnail images and four stored connections. The report from the installed window described six connections. The native window remained behind the owner's work. Its temporary workspace label was “Tea card”.

| Native WKWebView, 2× and 120 Hz display | Joined base | After drag repair |
| --- | ---: | ---: |
| Animation frames/s | 59.4 | 118.5 |
| Distinct Core positions/s | 58.0 | 116.0 |
| Median frame interval | 17 ms | 8 ms |
| Worst interval including first lift | 40 ms | 44 ms |
| Worst interval after first lifted frame | 19 ms | 14 ms |
| Median script time per move | 5 ms | <1 ms |
| Part-face renders, per card including Core | 121 | 0 |
| Instrumented layout and hit-test reads, entire drag | 5,949 | 39 |
| Service messages before release | 0 | 0 |
| Native backing tiles exchanged per sampled move | 6 of 6 | 6 of 6 |

The in-page runner dispatched the original drag handlers and the new pointer handlers at animation-frame boundaries. JavaScript cannot start a trusted macOS drag session. Playwright drove real mouse input in each browser. The position column counts distinct card positions observed on animation frames. The native JS clock had 1 ms resolution. Chromium reported no long tasks during the measured drag. WebKit did not expose the Long Tasks API.

The native paint sample followed two discrete moves with intervening idle controls. All six backing tiles changed on each move and zero changed while idle. This establishes that native compositing work extends beyond the card. The backing identifiers do not reveal which individual pixels WebKit rasterized inside each tile.

| Real browser mouse | Frames/s | Positions/s | Median / worst interval | Median move script | Renders per part | Layout reads | Service messages |
| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| WebKit before | 59.5 | 57.4 | 16 / 41 ms | 4 ms | 248 | 12,178 | 0 |
| WebKit after | 59.5 | 53.1 | 17 / 42 ms | <1 ms | 0 | 27 | 0 |
| Chromium before | 120.0 | 79.5 | 8.3 / 10.4 ms | 3 ms | 330 | 16,188 | 0 |
| Chromium after | 120.1 | 115.7 | 8.3 / 10.3 ms | 0.1 ms | 0 | 27 | 0 |

WebKit missed the 20 ms bound three times after lift. Its idle control also contained a 31 ms interval. A paint-driven lift experiment reduced the worst post-lift interval to 21 ms in WebKit. It still missed the limit, and its native sharpness was unverified, so the approved transition remains. Chromium ran its animation clock at 120 Hz on this machine and stayed within 20 ms. The raw traces distinguish the joined version’s drag events from the repaired version’s pointer events. The counters cover part faces and the sampled canvas faces. Individual wrapper and dock-row components were not separately metered.

## Camera

| Two-second camera gesture | Native base FPS, median / worst | Native after drag repair FPS, median / worst |
| --- | --- | --- |
| Two-finger pan event path | 60.1, 17 / 19 ms | 71.2, 14 / 26 ms |
| Zoom from 100% to 30% | 47.3, 17 / 43 ms | 50.8, 16 / 50 ms |

Native pan moved the viewport with zero part renders and zero instrumented layout reads. Zoom passed two face-detail boundaries and rendered each part twice. Removing the dot grid in the fixture left median pan at 14 ms. Hiding the board plane as well reduced it to 13 ms and reduced worst zoom from 50 to 23 ms. Whole-view rendering and zoom-dependent layout contribute to this separate cost.

The final camera pass keeps the grid origin out of the card subtree and updates the zoom control and connection stroke geometry directly. The Mac locked before this pass could be timed in the native window. WKWebView then withheld animation frames. The native after column above is the last unlocked measurement, before those final camera edits.

| Final browser camera | Pan FPS, median / worst | Zoom FPS, median / worst | Zoom layout reads, base → final |
| --- | --- | --- | --- |
| WebKit | 60.1, 17 / 20 ms | 45.7, 17 / 79 ms | 2,754 → 1,231 |
| Chromium | 120.0, 8.3 / 10.3 ms | 74.7, 16.5 / 18.5 ms | 4,725 → 1,985 |

A separate stack sample found that the page-check ResizeObserver guard scans every observed element before and after each delivery. The browser performance tables use ordinary Playwright engines with the native ResizeObserver. Both acceptance checks ran with their guard enabled. The performance readings with the guard are also in the photograph folder.

## Interaction and visual comparison

Both browsers landed ten consecutive Core drags. Escape restored the starting rectangle without selected text. A board inside Core landed at the previewed rectangle with zero canvas-face renders from press to release. Reduced motion kept the resting card dimensions. The board-hand check now observes actual part-face execution through Preact and outgoing messages at the fixture transport, from before the press to just before release. Both counts were zero while dragging a note. In-window Composer and terminal reference drops passed. Pointer-owned drags end within their document, so native text export into a separate application is a difference from the previous HTML drag.

The stage uses a 220 × 88 CSS px card. At the photographed 150% view, the plan's Core is 420 × 528 CSS px in native Review and WebKit, or 420 × 526 in Chromium. Its picture foot and docked rows explain the extra height. The 1.03 lift gives native Core a 432.6 × 543.84 px footprint. The ice rectangle follows the actual footprint and grid. The title, picture foot, docked baselines and stationary selection keys stayed aligned through the comparison.

An explicit compositing hint on the lifted card changed 17,980 native device pixels outside the shadow envelope of the unconnected Build card. It was removed. The final physical-window comparison counted **zero** changed pixels there for Build during lift and after Escape. Core's lift changed 876 pixels there, all accounted for by its incident wire. Core after Escape also had zero there. The envelope includes the original and new bounds, the landing rectangle and 96 CSS px for the painted shadows. With geometric boxes alone, the Build lift changed 348,716 exterior pixels and Core changed 433,390, principally in their shadows. The full masks and counts accompany the photographs.

[Open the approved stages and the 2× before-and-after photographs](../../../shots/review-1203/built/smooth/index.html). The same folder contains traces, native compositor observations and frame-by-frame measurements.

## Files and verification

The shared board hunks cover pointer ownership, capture and cancellation, drop, cached collision geometry, memoized part and canvas faces, and the state passed to moving items. The new board-hand-motion module updates the lifted item, landing rectangle and incident wires. The camera, selection keys, live marks and connections reuse the existing board components and routing function. The landing component accepts a ref. The board stylesheet removes the unused drag image.

Outside those board files, the workspace host disables WebKit’s near-60-fps preference on versions exposing its private feature selector. The prism pointer-light handler holds still during a board drag. The only modified check is the existing board-hand check. The browser fixture reported that its file-watch limit had been reached and it would read plan changes on demand. The copied plan also exposed a fractional dock height rejected by the integer-coordinate service. The drop path now rounds the saved height. [WebKit preference definition](https://github.com/WebKit/WebKit/blob/main/Source/WTF/Scripts/Preferences/UnifiedWebPreferences.yaml) and [per-view selector](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/API/Cocoa/WKPreferencesPrivate.h).

| Verification | Exit |
| --- | ---: |
| `cargo build --offline --manifest-path core/Cargo.toml --features fixtures --jobs 3` | 0 |
| `cargo build --offline --manifest-path host/Cargo.toml --features review --jobs 3` with the isolated identity | 0 |
| `cd ui && npm run check && npm test && npm run build` | 0 each, 139 tests passed in both test invocations |
| `node --check scripts/board-hands-check.cjs` | 0 |
| `ruby scripts/workflows-test.rb` | 0, 13 tests and 409 assertions |
| `node scripts/board-hands-check.cjs --webkit` | 0, 41 s |
| `node scripts/board-hands-check.cjs` | 0, 38 s |
| `git diff --check` | 0 |

The worktree service and host targets, generated host sidecars and temporary measurement directory were removed. The data volume showed 926 GiB total, 809 GiB used, 80 GiB available and 91% capacity.

The implementation and report share one commit on `build/rv-smooth`. Its full hash is available with `git log -1 --format=%H -- docs/build/review-smooth.md`.
