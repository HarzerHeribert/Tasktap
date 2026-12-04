# Filled part canvases, 3 December 2026

**Done.** At 100%, 60%, 40% and 20%, Project surface keeps its four numbered steps in order: Draw back, Point, Agree and Check the result. Core keeps both pictures, their heads and all four notes. In each engine the visible text on each canvas matched its own 100% reading at every photographed scale.

## What changed

| Former zoom behavior | Result |
| --- | --- |
| Below 86%, flows, lanes, states, components and choices hid node text, notes, numbers, lane names and marks, state subjects, group names, handover words, choice captions and grounds, the taken-option glyph and play ticks. | The camera scales the same drawing throughout. Internal strokes, including a line arriving in segments, and arrowheads scale with their diagram. Hand-drawn shapes and their previews also scale with the part. Connections between items retain their screen-sized strokes and heads. |
| The middle level hid badges, new markers, proof heads and commands, text contents, picture heads, dock-row contents and connection captions. It substituted a one-line free title and moved a picture’s name outside its head. | Proofs, pictures, mockups and notes keep their original surfaces. Names, titles and associated keys keep their 100% layout. |
| Below 43%, the window hid boards, group headings, titles and wires and drew group blocks with counts. Work text could disappear with the far face. | The boards, headings, work marks, titles, connections and captions stay present. The group blocks and their layout calculation are gone. |
| Counter-scaling changed caption and group-heading sizes, name wrapping, spacing and the size and placement of an opened entry. | These items share the part’s coordinates and shrink together. The project board still switches to title cards around 70%, including its existing 68–72% hysteresis. |

## Photographs and performance

[Photographs and comparisons](../../../shots/review-1203/built/filled/index.html) are in `shots/review-1203/built/filled/`. The approved page’s stage 05 depicts project cards. Screenshot 91 ends just below the Flow heading. The gallery therefore pairs the 2× originals with the stage and matching views from the unchanged build. At 60% the old Flow has four empty boxes. At 20% the old group is a plain block. The built Flow keeps its left insets, number-to-name spacing, baselines, fills and three arrows. At 20% the letters are correspondingly small.

Project surface was the largest service canvas, with ten boards. Using the built workspace window on a throwaway copy of the owner's plan, the capture sampled 120 animation-frame intervals while sending wheel-pinch input from 100% to 20%. These are browser frame rates at device scale 2.

| Engine | Before | After | Final idle rate |
| --- | ---: | ---: | ---: |
| Chromium | 119.9 fps | 120.1 fps | 119.9 fps |
| WebKit | 60.0 fps | 60.0 fps | 60.1 fps |

## Scope and verification

The shared-file hunks are in `board-view.ts` (camera detail), `board.tsx` (group substitutes and opened-entry placement), `board.css` (zoom-dependent presentation and scoped shape strokes) and `arrivals.ts` (growing line segments). The part face and diagram rules are in `part-canvas.tsx` and `draw.css`. The four existing page checks below were the only check files edited.

| Command | Exit and result |
| --- | --- |
| `cargo build --offline --locked --features fixtures --bin tasktap --manifest-path core/Cargo.toml -j 3` | 0. One service build. |
| In `ui`, `npm run check && npm test && npm run build` | 0 each. Both unit runs passed all 139 tests. |
| `node --check` on each changed page script, `ruby scripts/workflows-test.rb`, `git diff --cached --check` | 0 each. Ruby passed 13 tests and 409 assertions. |
| `same-page-look.cjs` with temporary capture instrumentation, before and after | 0 in both engines. Sixteen final full-window photographs, sixteen matching baseline views and detail crops. |
| `node scripts/part-canvas-check.cjs`, then with `--webkit` | 0 in both. The content, placement, entry interaction, reduced-motion and project-card checks passed. |
| `node scripts/two-drawings-check.cjs`, then with `--webkit` | 1 in both. The project-wide rest assertion counts one tool-tray arrival animation. The unchanged Chromium build reproduced it. An isolated run omitting the two project-wide rest assertions passed in both engines, including lane names, shapes, handover words, choice labels and grounds through zoom. |
| `node scripts/depth-check.cjs`, then with `--webkit` | 1 in both at the existing project-board filter assertion on three glyphs. The canvas-only run also encountered its old seven-board fixture wait. The changed assertion comparing the visible drawing surfaces and their depth at 100% and 20% passed independently in both engines. |
| `node scripts/same-page-check.cjs --webkit` | 1. Its four Flow labels passed at the opening 81% zoom. It failed later reading the project-card title as `Workspacewindow`. The unchanged build reproduced this failure. |

The service reported its existing live-watch limit and read the plan on demand. After cleanup, `core/target` and `host/target` were absent. `df -h /System/Volumes/Data` exited 0 with 926 GiB total, 813 GiB used, 75 GiB available and 92% capacity.

[Final commit hash](../../../shots/review-1203/built/filled/commit.txt) on `build/rv-filled`, attributed to OpenAI Codex (GPT-6).
