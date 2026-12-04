## Built

The part opens on its flow. A person's step and an agent's step share the same name column. Selecting a step shows its sentence below the flow. A dashed agent mark at the right identifies who still needs the edit. Hand-over clears the ring in place and keeps the step selected.

Folded sections collect their delivery rings. Opening one puts each ring beside its entry. **No part yet** opens to the changed files and their writers. **The result differs** appears beside the affected picture. Both stops let the agent finish. Plan questions show the asker's sentence and mark. The guide and embedded release demo show the joined window.

## Turned

- One-column flows point down between steps. At a wrap, the outgoing arrow disappears. The insertion control remains reachable by pointer and keyboard. The final step offers a plus on hover or focus.
- A folded section shows each recipient session once, even when several entries are queued for it. The ring's hover hint and accessible name give the recipient's name.
- A package list carries the ring beside its package name. A single package carries it on the brief or returned result. Record uses the latest visible row for the entry and keeps **Take back** to the left of its ring.
- The release demo uses a frozen rehearsal plan so visitors can open a part and inspect a queued change.

## Waits

All seven join tasks are complete. The local `build/pv-join` branch is clean, and both Rust target directories were removed. Goose's observer hook cannot deliver context mid-turn. A Goose session can collect a queued edit with `align52 project read`. Its turn can finish while the edit is queued.

## Seam

- `part-sections.tsx` places rings after flow names and before the closed section's chevron. `part.tsx` supplies the entry, question and pin keys and renders each open pin's ring. Surface's disclosure state controls both views. `project.css` sets the flow gutter and connector direction.
- `project.tsx` places an ordinary row's ring after its challenge count, passes the single-package ring into its brief, constructs sentence-only questions and mounts **No part yet** at the project root. The selected step's sentence shares the ring on its flow box.
- `challenges.tsx`, `packages.tsx`, `vision.tsx` and `project-record.tsx` use the trailing slots. `project-record.css` reserves space for the row action. `authored.tsx` supplies Surface's writer mark throughout.
- `plan-reader.ts` merges Core's activity across pages and refreshes delivery at an unchanged plan revision. `delivery.tsx` and `delivery.css` own the rings and stop indicators. `part-face.tsx` and `picture.tsx` place **The result differs** beside the picture caption. The verification workflow runs both package checks.

## Done when

1. **Merge holds.** Commit `c1310afb` joins both package tips. `git merge-base --is-ancestor` passed for each branch.
2. **Ring placement holds.** `part-delivery-shots.cjs` checked the flow, folded and open sections, pins, challenge points, packages, Vision and Record. Hand-over removed the ring at the same plan revision.
3. **Marks, keys and fields hold.** `part-view-check.cjs`, `ui-check.sh`, the native fixture and all 472 flatness checks passed with Surface's author marks, keys and fields.
4. **All three picture repairs hold.** The browser checks measured equal flow-name offsets, checked arrow direction at each wrap and end, and verified that the delivery sentence appears only as the ring's hint and accessible name.
5. **Release demo and frozen pictures hold.** `render-site.cjs` regenerated the embedded window and product pictures. `verify-pages.cjs --fresh` passed in both browsers at six widths. `story-check.cjs` opened the embedded part and found its ring.
6. **Regression checks hold.** Rust formatting and Clippy passed. The core workspace passed 652 tests with 26 marked ignored. UI type checking, all 88 UI tests and the production build passed. The project, picture, board, canvas, registry, challenges, packages, native fixture and site checks passed.
7. **Photographs hold.** Six inspected sheets cover flow selection and hand-over, sections, decisions, insertion, both canvas editors, the dot ground, both stop outcomes and a plan question. Each is under 300 kB. [Chromium 360](../../output/part-view/pv-join-sheet-1.jpg), [720](../../output/part-view/pv-join-sheet-2.jpg), [1180](../../output/part-view/pv-join-sheet-3.jpg). [WebKit 360](../../output/part-view/pv-join-sheet-4.jpg), [720](../../output/part-view/pv-join-sheet-5.jpg), [1180](../../output/part-view/pv-join-sheet-6.jpg).
