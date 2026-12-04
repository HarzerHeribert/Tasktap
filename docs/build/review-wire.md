# Wire review, 3 December 2026

Both package items are done on `build/rv-wire`, based on `a7111981`. The new regressions pass in Chromium and WebKit. The full connection check still exits 1 in an older routing assertion. [Final commit](../../../shots/review-1203/built/wire/commit.txt) and [2× comparison gallery](../../../shots/review-1203/built/wire/index.html)

1. **Part connections.** On a temporary copy of the owner's plan, selecting the wire between Draft and Review opened its editor. Before the fix, changing the kind or label, dragging its end to Publish, and pressing Backspace all left the saved wire intact. The editor called `boardOf(page)`, which filters out every part-scoped item. Editing, erasing, remembering the kind at a connected endpoint, and settling the saved preview now use the active canvas. The regression selects the stroke with the mouse and checks the on-screen connection and the complete saved board item after every edit and ⌘Z.
2. **Pin thumbnails.** Chromium rendered the Markdown pin as a completed image with no source and zero natural width. File thumbnails now use the tool tray's folded-sheet drawing and the uppercase extension. A missing or undecodable image uses the picture drawing. The copied-plan card shows `MD`, the decoded diagram, and `PNG`. The same rendering serves the List rows, part strip and Record. A Record entry can show the current file at the latest write for that pin. The card regression waits for the real picture to decode and the missing picture to resolve, checks the Markdown cell has no image, and rejects broken images across the cards.

## Photographs and differences

The gallery in `align52-work/shots/review-1203/built/wire/` pairs the reference stages with photographs from both engines at 2×. The temporary Release materials part supplied three pins and three named boxes for the gestures. Stage 2 has a 296 px card. The app's 280 px card keeps the 54 px foot, four equal column positions and flush edges. With three pins there is no overflow count. The file and missing-picture signs sit above their extension, centred on the ordinary cell ground. WebKit wraps the card description one word earlier than Chromium. Both show the whole sentence. Stage 19 draws connections between part cards. The photographs show the real editor, its endpoint handles, the erased wire and all four restored states. Neither stage has a dedicated drawing for the reported fault.

## Files and shared hunks

The package named no exclusive source-file list. The connection change is four scope arguments in `connection-edit.ts`. The thumbnail work uses `picture.tsx` and `picture.css`, pin-file lookup in `board-scope.ts`, and the card's thumbnail selection in `part-glance.ts`. Small call-site changes are in `part-list.tsx`, `part-canvas.tsx`, `part.tsx`, `part-face.tsx` and `project-record.tsx`.

The shared check hunks are the scoped wire story, its call after project setup, and browser lifetime in `scripts/connection-check.cjs`, plus the mixed-pin fixture and image assertions in `placedCardsAndFiles` in `scripts/part-canvas-check.cjs`.

## Verification

| Command | Exit and result |
| --- | --- |
| `cd ui && npm run check && npm test && npm run build` | 0 each, 141 UI tests |
| `node --check scripts/connection-check.cjs` and `node --check scripts/part-canvas-check.cjs` | 0 each |
| `ruby scripts/workflows-test.rb` | 0, 13 runs and 409 assertions |
| `cargo build --offline --manifest-path core/Cargo.toml --features fixtures -j 2` | 0 |
| `node scripts/connection-check.cjs` and `node scripts/connection-check.cjs --webkit` | 1 each, after all new wire assertions passed |
| `node scripts/part-canvas-check.cjs` and `node scripts/part-canvas-check.cjs --webkit` | 0 each, 33 s and 36 s |
| Copied-plan photograph run, Chromium and WebKit sequentially | 0 each, 20 s and 21 s |
| `git diff --check` | 0 |

The existing Diagonal arrangement measures elbow radii against fixed board-unit limits. It reported 5.94 in Chromium and 12.38 and 4.05 in WebKit. Package green is handling that zoom-sensitive assertion. The project List still groups the file under Pictures, as recorded by repair.

Removed this worktree's build targets. After cleanup, `df -h /System/Volumes/Data` reported 926 GiB total, 816 GiB used, 74 GiB available and 92% capacity.
