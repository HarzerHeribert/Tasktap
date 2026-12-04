# Drawing undo in Review

Completed on `build/rv-undo` against joined base `77f87dd1`. Every drawing surface passed the same three-stroke sequence in Chromium, WebKit and the native macOS Review window. Each keypress restored the expected SVG paths, newest stroke first. Shapes also passed Undo and Redo on all four surfaces.

| Place | After drawing, three undos, three redos |
| --- | --- |
| Draw pad | 3 → 2 → 1 → 0 → 1 → 2 → 3 |
| Project board, Pen tool | 3 → 2 → 1 → 0 → 1 → 2 → 3 |
| Part canvas, Pen tool | 3 → 2 → 1 → 0 → 1 → 2 → 3 |
| Saved drawing pin reopened in Draw | 6 → 5 → 4 → 3 → 4 → 5 → 6, preserving its three original strokes |

## Diagnosis and repair

On the joined base, both browsers delivered Command-Z to the focused board port. The project and part boards kept all three strokes because they only wrote a drawing on Done. The plain Draw pad already worked in both browsers. Undo in a reopened project drawing wrote a fresh edit to the Record. The detached pad also failed to find a part-scoped drawing pin.

In the original native window an in-page capture listener received zero of three Command-Z events and all three Shift-Command-Z events. Temporarily removing only the two predefined Edit menu items let all six events reach the page. That restored the scratch pad shortcut, while both boards still kept their strokes. The shared key table already matched the intended shortcuts.

Review now routes the Edit menu command to the focused drawing surface or to WebKit's text editor. In a text field Undo and Redo produced native `historyUndo` and `historyRedo` events and preserved the drawing. Each completed board stroke gets its own plan inverse, including strokes added to a saved pin. The Record on the copied plan showed three `undid` and three `redid` entries. The same shortcut routing also covered other board edits. In the native window Undo returned a moved item to its original position, restored a deleted wire, and removed a newly drawn connection. Redo restored the connection.

## Photographs

The evidence folder is `align52-work/shots/review-1203/built/undo/`. It holds 36 full-window drawing photographs at device scale 2, two Record photographs, the two approved stages, five side-by-side comparison sheets and the native and browser measurements. The three states for each surface and engine are `drawn`, `undo` and `redo`.

The approved page has no dedicated Undo stage. Stage 9 shows the Pen tray and stage 8 shows a removal in the Record. The built photographs use the owner's copied plan. The toolbar and board content stay aligned throughout the sequence. Restored board ink is ice while selected, the scratch pad retains the existing violet shape, and the saved pin retains its original three strokes. The live Record groups the actual undo and redo entries. The native run used a locally built Review window, a temporary home and process-local key events addressed to that window. Photographs came from its web view.

## Changed hunks

In `board.tsx` the changes are the shortcut import, `finishInk`, the tool-switch condition, the position of the Undo/Redo shortcut check and the ink-only branch on pointer release. In the named Draw files, `scratch-canvas.tsx` handles focus, snapshots and completed gestures, and `draw.tsx` connects saved pins to their backing store.

Outside those drawing components, `host/src/workspace.rs` and `ui/src/workspace/main.tsx` route native Edit commands, `board-keys.tsx` gives a focused Draw surface its shortcut, `connection-edit.ts` records each stroke in the board's existing history, and `pad-store.ts` loads scoped pins and reverses their saved edits. The existing `scripts/part-view-check.cjs` now exercises the four surfaces with real key presses in both engines.

## Verification

| Command or measurement | Exit | Result |
| --- | ---: | --- |
| In ui, `npm run check`, `npm test`, `npm run build` | 0 each | Type check and production build passed, 139 tests passed |
| `node --check scripts/part-view-check.cjs` | 0 | Script syntax |
| `ruby scripts/workflows-test.rb` | 0 | 13 runs, 409 assertions |
| `node scripts/part-view-check.cjs --drawing-history` | 0 | Both engines, all four surfaces, text, shapes and Record |
| `node scripts/part-view-check.cjs` | 1 | Existing dot-pixel assertion stops the complete check before drawing history. It also failed on an unmodified build of the joined base, exit 1. Pixels outside the expected radius were 141 here and 136 on the base |
| `cargo build --manifest-path core/Cargo.toml --features fixtures --offline -j 3` | 0 | Fixture service |
| `cargo build --manifest-path host/Cargo.toml --features review --offline -j 3` | 0 | Local Review host built with the fixture service as its bundled sidecar. The host also rebuilt after the temporary native input probe was removed |
| External browser and native drawing measurements, native move/delete/connection measurement | 0 each | Copied plan, exact path sequence and native command handling |
| `git diff --check` | 0 | Clean patch |

Removed the worktree's core and host targets and its temporary host binaries. After cleanup, `df -h /System/Volumes/Data` reported 926 GiB total, 816 GiB used, 71 GiB available and 93% capacity.

The full delivery hash is in `delivery-commit.txt` beside the photographs. It is also available with `git log -1 --format=%H -- docs/build/review-undo.md`.
