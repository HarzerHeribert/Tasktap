# Same page: the glance (package 5)

Branch `build/sp-5-glance`. Section 3.5 of the specification: the project at a glance shows facts, not stages.

## What exists now

- **A part's card on the top-level board** (`PartGlance` in `ui/src/workspace/part-face.tsx`, facts in `part-glance.ts`, look in `part-glance.css`). It shows the part's name; up to three thumbnails of what is inside it, taken from `PlanPage.canvases` (a mock shows its picture reduced, a flow, states, an architecture, a proof and a file each a small drawing); one line of counts by kind ("3 mockups, 1 flow", "2 diagrams, 1 proof, 2 rules"), with the count of open points at its end; when a session works there (`PlanPage.working`) the agent's mark and "<Agent> is working here"; and "N new" at the end of that line for entries new to this device. A part nobody has drawn for is its name alone on a dashed, transparent card, with no slot and no invitation.
- **No stage ladder and no Agreed mark in the window.** Removed from the board card, the List's stage column (now "Drawn": the same counts, short, "3 mocks, 1 flow"; it sorts by the total), the part header (`part.tsx`), the project head (`StageLine` and `StageMark` are gone from `drawings/index.tsx`, with their CSS in `parts.css`, `project.css`, `prism/prism.css`, `part-list.css`) and the "Agreed" line in a picture's tools (`picture.tsx`). The service still computes stages; nothing in it changed.
- **The project's head** (`project-facts.tsx`): "6 parts, 5 drawn", "2 agents working" (distinct sessions) and, when packages exist, a quiet key "N packages" that opens the Build table (the one destination the stage line gave that nothing else reaches).
- The arrows between parts are untouched.

## What counts as what

- Kinds: mockup (mock boards), flow, diagram (states and architecture), proof, rule, file (text boards). A rule counts when it binds: it has a ground or the person wrote it. Rules without a ground are "No ground" in the specification and are not facts.
- Thumbnails: mocks first, then the other boards in the service's order; at most three.
- "N new": distinct keys of `PlanPage.unseen` that stand on the part (the part itself, its entries through `onPart`, its boards, its pins and its points).
- "Drawn" in the project head: parts with at least one board in `canvases`.
- Working: distinct agents of `PlanPage.working[part]`; one agent "Claude Code is working here", two "Claude Code and Codex are working here", more "3 agents are working here".

## Decisions where the specification was silent

- The card's author mark is gone (the name stands alone, as in the target); the agent mark appears only on the working line.
- The purpose sentence stays as the card's accessible description, nothing shows it.
- The live line wraps its "N new" under the working words when both do not fit one line; the words themselves wrap only at spaces.
- The card's horizontal padding is 12 px (the other board cards 16 px) so "Claude Code is working here" and "5 new" share a line at the card's 254 px.
- "Vision" no longer has a button in the head. The Vision view is reached from Record rows; the board's purpose card shows and edits the vision lines.
- The sidebar's `projectStage` words in `stage-data.ts` are unused (dead) and left in place (not my file).

## Checks and photographs

- `scripts/glance-check.cjs` (fixture `scripts/glance-fixture.cjs`; registered in the `workspace` lane beside `outline-check`, in both engines; `ui/src/workspace/part-glance.test.ts` is in `npm run check`). `node scripts/glance-check.cjs [--webkit] --pictures output/same-page/glance` rewrites the photographs: the board fitted, one card of each kind, the List, the project's head, the board at 900 px wide, at 1440 by 900 and device scale 2.
- Thumbnails carry no box of their own (the flat check forbids a box in a card): a picture has its edge drawn on the picture, a glyph its frame inside the drawing.
- Checks that described the stage ladder were rewritten to the new design: `rows-check`, `challenge-check`, `look-project-check`, `plan-control-check`, `motion-check`, `project-start-check`, `p31-pictures`, `prism-compare`, `prism-record`, `fixtures/craft-motion.tsx`, and the native ones (`rows-native-check`, `prism-native-check`, `package-return-native-check`, `project-surface-check`, `native-board-check`), the last group and `project-start-check` not run here (they need a real service build).

## What the join must wire

- Nothing between packages: the card branch of `board.tsx` renders `PartGlance` with the count of open points; package 2 keeps that branch.
- If package 2 changes `part.tsx`, the header must not bring `PartMark` back (it is gone from `part-list.tsx`); the `stage` prop of `Part` is removed.
- `board.tsx` lost the "Next picture" key and its `faceIndex`, because the card no longer rotates pictures; `ProjectBoard` lost its `stages` prop (and `project.tsx` its argument).

## Changes to other checks forced by the new design

- `entries-check`: the card's name is `.glance-name`; the drop onto a part aims at the card's middle (the card is shorter).
- `board-check`: the free note that stood under the old tall card now stands just under the short card and takes the room of its docked rows (rows show only where there is room); the check moves the note clear first, waits for its save, and waits for the camera to rest before measuring the framed part.
- `surface-shots`: the card's pictures are thumbnails (the "Next picture" key and the rotating face are gone). `project-surface-check`: a new part shows "1 new" on its card instead of the writer's lit mark. `project-start-check`: no Vision stage button to wait for.
