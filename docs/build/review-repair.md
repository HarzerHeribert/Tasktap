# Review repair, 3 December 2026

Branch `build/rv-repair` starts at `475885f2` on `build/same-page`. [Final commit hash](../../../shots/review-1203/built/repair/commit.txt). [Photographs and approved stages](../../../shots/review-1203/built/repair/index.html)

| Item | Finding | Repair | Regression guard |
| --- | --- | --- | --- |
| A | Confirmed | The board acquires capture before starting a gesture. A single finish handler commits valid releases and cancels interrupted hands, restoring selection, geometry or camera as appropriate. | Board Hands interrupts a real shape drag six ways, rejects capture, starts the next shape, loses capture during resize and connection, and cancels box and pan with Escape. |
| B | Confirmed | Edit resolves the focused field or visible drawing surface. A native folder chooser owns editing until it closes. The Mac menu sends clicks to the workspace and leaves physical shortcuts with the focused responder, including the terminal. | Drawing history checks body and terminal suppression and a caption's own undo and redo. The host test checks nested workspace and detached-window choosers. |
| C | Confirmed | The project board, each part canvas and each pad own their histories. The standing Undo key belongs to the surface that produced the edit. | Undo in an untouched part leaves the project's latest Record ID intact. The same check reverses edits on the board, part and pinned pad separately. |
| D | Confirmed | A new stroke uses the current drawing and revision. A conflict refreshes the complete plan, resumes its live watch and retries once. Refused ink stays visible alongside the existing write failure. | After Undo, a concurrent note forces exactly two attempts. The second uses the note's revision and retains the drawing ID. A separate refusal leaves a visible path and the failure sign. The next shape can still be undone and redone on screen. |
| E | Confirmed | All three drawing histories keep the newest 200 steps. Closing a part drops its history. Closing a pad releases its store after pending writes, and closing a project releases all its histories. | Pad-store tests check all 200 surviving steps in order, undo 200 of 201 saved pin edits and close one of two pads. Drawing history verifies that leaving a part releases its stack and preserves the project's. |
| F | Confirmed | A hand-placed card keeps its stored coordinates inside the former 24 px clearance. On overlap the later placement yields. Drag, resize and nudge use displayed coordinates. The window still gives automatic card placements clearance. | The card check places a part 10 px from a pin and overlaps it with a later card. It verifies the first position and the later card's nudge from its displayed position. Board Hands checks drag origins and landing. |
| G | Confirmed | Each part card is a named, focusable group with an Open button and named count links. Keyboard focus survives the face switch. Closing a picture returns focus to its opener, strip or originating view. | The card check exercises group and link names, Tab into the title face, Space on a count, and focus at the zoom boundary. Document checks return to a live opener and fallback after removing it. |
| H | Confirmed | List disclosure and contents use the same test for pin ownership. A part containing only a Files pin can expand. | The card check opens the file-only part with Arrow Right, opens its section and finds the file row. |
| I | Confirmed | Removed the second copy of the project-board projection rule. | Source inspection finds one selector. The existing card check exercises projection across the zoom boundary. |

## Photographs

The [2× gallery](../../../shots/review-1203/built/repair/index.html) pairs the approved stages with Chromium and WebKit on a temporary copy of the owner's plan. The copy has an Appendix part, a neighbouring box and a single file pin to make F and H visible. The failure photograph uses a refused write. The actual plan's counts, pictures and chapter text differ from the examples. Both engines show the stored 10 px gap. The zoomed title keeps the existing larger type. Stage 15 puts the Open label in a wide key. Keyboard focus in the joined card reveals the arrow key in both faces and the existing “Open Core” hint beside it. The List uses its existing Pictures section for this file. The interaction faults have no separate drawn error or cancellation state.

The Mac's native Edit commands appear without key equivalents so a terminal or folder panel receives the physical keystroke. Native modal routing was verified in the host unit test. The browser photographs show the built workspace. This round did not launch the installed desktop app.

## Outside the named files

- `host/src/presence.rs` tracks native folder panels and tests Edit ownership.
- `ui/src/workspace/chrome.tsx` sends Windows menu Undo and Redo through the shared command.
- `ui/src/workspace/plan-reader.ts` owns board histories, part disposal and the fresh read that resumes the watch.
- `ui/src/workspace/model.ts` handles pad-route, tab and project closure. `draw.tsx` passes the existing store into the canvas. `pad-store.test.ts` checks the bound and disposal.
- `scripts/motion-pages.cjs` preserves the service's error code through the page fixture so the real conflict path is exercised.
- Shared check hunks are in Board Hands' gesture story and selection lookups, Part View's drawing-history section, Part Canvas' card and file fixtures, and Document's picture-close assertion. The board hunks cover gesture start and finish, placement and nudge, undo routing, refused ink, part semantics and focus after a plan action.

## Verification

| Command | Exit |
| --- | --- |
| `cd ui && npm run check && npm test && npm run build` | 0 each, 141 UI tests |
| `node --check` on the five changed CJS files | 0 each |
| `ruby scripts/workflows-test.rb` | 0, 13 runs and 409 assertions |
| `cargo build --offline --manifest-path core/Cargo.toml --features fixtures -j 2` | 0 |
| `cargo test --offline --manifest-path host/Cargo.toml -j 2 folder_panels_take_edit` | 0 |
| `node scripts/board-hands-check.cjs` and `--webkit` | 0 each |
| `node scripts/part-view-check.cjs --drawing-history` | 0, both engines sequentially |
| `node scripts/part-canvas-check.cjs` and `--webkit` | 0 each |
| `node scripts/document-check.cjs` and `--webkit` | 0 each |
| Two-engine photograph run on the plan copy | 0 |
| `git diff --check` | 0 |

Removed this worktree's `core/target`, `host/target` and temporary `host/binaries`. After cleanup, `df -h /System/Volumes/Data` reported 926 GiB total, 813 GiB used, 76 GiB available and 92% capacity.

The copied-plan Files case exposed a separate thumbnail issue. The board card correctly says “1 File” but tries to render the Markdown file as an image. Chromium shows a broken thumbnail and clipped alt text. The List groups the same pin under Pictures. H repairs disclosure only.

Source inspection also found that changing or erasing an existing wire looks it up on the project board even inside a part canvas. Scoped wires can therefore be missed. The cancellation checks cover the live hand. This separate edit path was not exercised in a browser.
