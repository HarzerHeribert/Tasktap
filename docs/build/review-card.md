# Card review, 3 December 2026

| Item | Result | Comparison with the approved stage |
| --- | --- | --- |
| 01 Selection | Done | The stationary ice glow and ice name show on the project board, a part’s canvas, pinned notes and pointed Record entries. List travel selects the destination. A real service work signal kept the work light running through selection. The keyboard focus ring is distinct, and reduced motion shows the end state immediately. |
| 02 Picture foot | Done | The last child is a four-column foot with 54 px cells, square pictures and a shared top hairline. One through four items get their own keys. More items leave three previews and a count. An empty part has no foot. The copied plan has a mixed remainder on Core, so the photograph reads `+2`. |
| 05 Zoom | Done | Full text and pictures remain at 100%, 80% and 60%. At 45% and 30%, Core keeps its tile, name and open-point count. The far face fills the original card footprint, which leaves more ground below the name than in the drawing. The camera switches below 0.48 on the way out and above 0.52 on the way back. Pinned notes show their first line. The smallest measured part name in the board check was 11.7 screen pixels at 30% in both engines. |
| 15 Open key | Done | The quiet arrow, hover, keyboard focus and selected key occupy one reserved column. The key, Enter on the selected card and double-click all opened the part canvas in both engines. Thumbnail keys reached their individual boards. |
| 16 Count columns | Done | Positive counts follow the approved order with open points at the right. Core needs five columns and uses the permitted 10 px gap. The other photographed cards use 18 px. The work line sits under the name, above the numbers. |

The photographed cards are 280 px wide, as in the Open-key stage. The larger examples in stages 02 and 16 use 296 px. The head uses 4 px of top padding and reserves a line beneath the name for new entries or work. This gives the two-line head room inside the existing board spacing. It uses a shorter work phrase when the full agent name and clock would reach the key. Core measured 205 px high both at rest and during work in both engines. The saved part cards had no intersecting rectangles.

## Photographs

The five approved stages, the 2× Chromium and WebKit photographs and five side-by-side comparison sheets are in [the card photograph folder](../../../shots/review-1203/built/card/). Each engine has a full-window photograph as well as state crops. The app ran against a temporary copy of the owner's plan and a local fixture service. A note, a fourth Site preview and a part without pictures were added through that service solely on the copy. A service signal supplied the work state on both the part and its opened note. Opening Core in Chromium marked its entries seen on the copy before the WebKit photographs.

## Outside the named files

- The project-board card is implemented in `ui/src/workspace/part-card.tsx` and `part-glance.css`. The count and footer inventory and its existing unit expectation are in `part-glance.ts` and `part-glance.test.ts`. The thumbnail selector in `kind-thumb.css` follows the foot to its new location.
- The small changes in `board-pin.tsx`, `part-canvas.tsx`, `project-record.tsx` and `arrivals.ts` remove selection and arrival sweeps and connect count arrivals to the columns.
- `ui/package.json` exposes the existing UI test suite through the requested `npm test` command. The seven existing page checks listed below follow the changed forms. The depth and drawing checks count the visible resting shadows separately from the glow layers, whose geometry stays fixed throughout the fade. The zoom behavior assertion lives in `part-canvas-check.cjs`.

## Verification

The service build, UI checks and individual page checks ran in this worktree. The browser checks used the same locally built fixture service and ran one at a time.

| Command | Exit | Result |
| --- | --- | --- |
| `cargo build --offline --locked --features fixtures --bin align52 --manifest-path core/Cargo.toml -j 3` | 0 | One service build, 28 seconds |
| `cd ui && npm run check && npm test && npm run build` | 0, 0, 0 | Type checking passed. All 139 unit tests passed in both invocations, about 7 seconds per invocation. Vite built the window in under a second. |
| `node --check scripts/<name>.cjs` for each of the seven scripts below | 0 each | Syntax passed for every changed script. |
| `ruby scripts/workflows-test.rb` | 0 | 13 runs, 409 assertions, about 2 seconds |
| `git diff --cached --check` | 0 | Staged patch passed the whitespace check. |

The initial `npm test` had no script to run. The new entry point runs the same suite as `npm run check`. Cargo reported a future-compatibility warning for `conch-parser`. Vite reported its usual large-bundle warning. Both builds succeeded.

Each row below was invoked as `node scripts/<name>.cjs` for Chromium and `node scripts/<name>.cjs --webkit` for WebKit. Each cell gives the exit code and rounded elapsed time.

| Script | Chromium | WebKit |
| --- | --- | --- |
| `outline-check` | 0 in 52 s | 0 in 55 s |
| `part-canvas-check` | 0 in 24 s | 0 in 25 s |
| `same-page-check` | WebKit-only in CI | 0 in 13 s |
| `arrivals-check` | 0 in 42 s | 0 in 43 s |
| `proof-check` | 0 in 15 s | 0 in 16 s |
| `depth-check` | 0 in 20 s | 0 in 21 s |
| `two-drawings-check` | 0 in 17 s | 0 in 18 s |

The real-plan photograph run also exercised both directions through the 48–52% band. It checked the work line against the Open key, the selected thumbnail’s destination, and the dimensions of the HTML preview against its cell. Both engines passed. No unrelated functional failure surfaced.

## Cleanup and commit

The worktree’s `core/target` and `host/target` are absent after cleanup. `df -h /System/Volumes/Data` exited 0 and reported 926 GiB total, 813 GiB used, 75 GiB available and 92% capacity. The final `pgrep -x perl` and `pgrep -x yes` checks found no processes.

The implementation and this hand-back share one commit on `build/rv-card`, attributed to OpenAI Codex (GPT-6). Its exact hash resolves from the report itself with `git log -1 --format=%H --diff-filter=A -- docs/build/review-card.md`.
