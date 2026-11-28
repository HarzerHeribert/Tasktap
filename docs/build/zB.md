# zB. The project surface

Package B of the realignment (direction of 2026-11-28, the lead's decisions 1 to 13, contract `docs/build/z0.md`).
The project surface now shows what agents and the person wrote. Nothing on it asks, waits or counts as owed.

## Built

- **No proposal anywhere.** The window no longer reads `PlanPage.proposals`. Take, Leave, Change proposal, Take draft, Project draft, Propose draft, dashed waiting entries, "Questions and proposals" and Project details' proposal lists are gone (`project.tsx`, `part.tsx`, `vision.tsx`, `picture.tsx`, `look.tsx`, `picture-data.ts`). What an agent writes is in its place: a written part is a card on the board, a written vision line stands in the Purpose card and in Vision, a decision stands at its part.
- **The agent's mark and "new".** `authored.tsx` draws the writer's product mark (`AuthorMark`, from `PlanElement.author` and `BoardPin.author`) beside every entry an agent or the helper wrote: board cards, rows, vision lines, packages, pins and the picture panel. The quiet new sign is the Arrived sign's still mark (`NewSign`), shown for each `PlanPage.unseen` pair. Selecting a card, opening a part or opening Vision sends exactly the displayed pairs with `plan.seen` (`PlanReader.acknowledge`). The writes acknowledged in that visit keep their sign and their keys for the visit. While the sign stands, the selected entry offers **Take back ⌥⌘Z** (`plan.take_back`) and **What changed** (reads the previous block from the record and shows the earlier and the current sentence). The board's selection keys offer the same, and each Record line that kept blocks offers Take back on hover or focus. The person's own Go back (⌘Z) takes back the person's own last write through its receipt.
- **One rail inside a part.** The part's rail is the board's rail: Select, Note, Pen, Picture, Connection, a hairline, then Flow, States, Look, Decision, Package, Challenge, each with the board's hint and shortcut. Note writes a question or mark at the selected entry, or a note pinned to the part. Pen opens the pad on the part. Picture pins files to the part. Connection offers the other cards and joins them. The plan tools open their entry in place at the end of the section where it will stand, with flat rows (Name, Sentence, Theme file for a look). The part's sentence and every row are edited in place by Return or a double-click, Delete removes the selected entry, Go back stands at the lower left. Resting on a tool lights its section, or shows the section's heading faintly where the first entry will go. The word keys Point, Change, Decide, Try and Agree are gone everywhere (rows, purpose card, packages). The Composer carries the selected entry, so asking an agent about a thing is the Composer with that thing selected. A part added from the board opens as its own page with its name and sentence written where they will stand.
- **Stages.** The stage mark reads Sketched, Drawn, Tested, Building, Built (`drawings/index.tsx`, `part-list.tsx`) on the board, in List, on the part and in the package path. Agreed is a separate free mark: a toggle beside the stage mark on the part (`plan.mark`, set or clear), a quiet check on cards and in List. The stage line and `projectStage` say "N of 4 lines written" and read `plan.facts`.
- **Challenges.** `challenges.tsx` shows the points as a conversation between two agents: the challenger's point with its mark, and under it the answer with the mark of whoever settled it (`resolved_by`), or the drawing agent with "Open". The count is a quiet fact in the Challenge tool's colour, never amber (`signs/index.tsx`). The person steps in by opening a point (answer, set aside, test assumption, draw answer, reopen) or adds a point at the part. The read-back chain and "Read answer back" are gone. A running reading shows Show terminal and Stop. All actions go through `challenge.change`.
- **Packages.** Build uses `package.launch`, needs no agreement and is a tool anyone may use. Mark ready writes the state only. "Agree to <package>" is gone. A building package shows its worker's mark, time and Show terminal (the pane itself is C's). A result shows Built, Learned, Changed from the plan and Open, the picture it was given, "Kept" once kept, the conflicting files and the worker's terminal when an automatic keep stopped, and Discard for a returned or a kept result. Keep and Stop and keep are gone. The Build table shows Returned as a quiet state. Fresh-eyes marks show the drawing agent as the one who answers; the person may still step in.
- **Questions.** A question is a quiet row at its element; its `Answer:` choices are plain Decision shortcuts. The live-question `Ask` keys on the plan are gone, and questions leave List's Open count.
- **Vision and Build.** The four lines are edited in place, carry their writer's mark and new sign, and offer Take back on the line while it is new. Nothing is taken or agreed. The Build table has no amber and no Result key.
- **Briefs written by the window** use the write verbs and never tell an agent to wait: the draft brief (`project-start.tsx`), the draw-back brief (`draw.tsx`, `drawing-request.ts`), the registry review (`registry.tsx`).
- **Amber** stays out of the surface: List's Open column, the registry's "Changed outside Tasktap", the picture points and the helper mark are neutral; the Project tab's unread mark uses the arrived colour.
- **Tests.** `ui/src/workspace/written.test.ts` (in `npm run check`): agent writes light their tool, the person's writes stay quiet, a change says what it changed, a block's earlier sentence leaves heading and metadata out.

## Learned

- WebKit does not focus a button on a press, so a selected row's keys (Return, Delete, ⌥⌘Z) are also answered at the page while the row is selected.
- An entry written in place makes its section appear before the write is saved; checks that waited for the section now wait for the saved entry.
- `.part-card span{display:block}` wins over inline marks inside a card; the card's marks need their own display rule.
- The z0 core registers the new calls and refuses them with `not_built`; the real-core checks run the person's paths through the stand-ins below, and every agent path (write verbs, `show` holding at once) waits for A.

## Turned

- **Seen during a visit.** The core clears a write's sign when the person selects its card or opens its part. The window keeps the sign, Take back and What changed for the acknowledged writes until the person leaves the part, deselects the card or leaves Vision, so the control can still stand "while the new mark stands" after the acknowledgement.
- **Take back's shortcut is ⌥⌘Z.** ⌘Z stays the person's own Go back; ⌥⌘Z takes back the selected agent write.
- **Note in a part.** With an entry selected, Note writes a question or mark at that entry (the former Point). With nothing selected, Note pins a board note to the part, so it also stands beside the card on the board.
- **Connection in a part** joins the part to another card with "joins"; the person changes the kind on the board.
- **The Challenge tool** still opens the part's challenge on its own (as before), now with the person's own points under the conversation; "Add a point" writes a question at the part.
- **Picture for the build.** Before a build the package shows the part's newest picture under "Picture for the build"; a result shows "Picture it was given".
- **Words added:** Take back, What changed, Added, Agreed, Agreement changed (on the toggle), Picture for the build, Picture it was given, Show terminal, Add a point, Open (open points), Kept, "The merge stopped on N files: … <agent> resolves the conflict in its terminal.", "Take back the kept result and its plan edits?", "Draft requested. The vision and parts appear on the Project tab as the agent writes them.", the tool line "A decision records what was settled, so no agent guesses again."
- **Ghost section.** Resting on a tool whose section is empty shows that section's heading faintly where the first entry will stand; it leaves with the pointer and takes no input.

## Waits

- **Package A (core and command):** `plan.write`, `plan.seen`, `plan.take_back`, `plan.mark` (clear), `plan.write_draft`, `picture.write`, `registry.write_review`, `challenge.change`, `package.launch`, `package.revert_turn`, `unseen` on `plan.read`, `blocks` on Record lines, `resolved_by`, `drawn` and `vision_lines_written` in the facts, automatic keep and `conflict_files`, the write verbs and `--as`. Until then the agent paths of `tools-check`, `project-picture-check`, `challenge-check` and `project-start-check` fail at their first agent write, and the window shows no new signs or Take back keys against the real core (the fixture shows them).
- **Package C (shell):** opening worker terminals as panes (`model.ts` `reconcile`, `layout.ts`); `PlanReader.planTerminalPending` stays in `plan-reader.ts` only for `model.ts` to read until C removes the read; the cue "Picture waiting" (`model.ts` reads `page.proposals`) and `deck.tsx`'s proposal lookup.
- **Package D (guide, site, checks):** the guide, `docs/project-command.md` and `docs/ui-rules.md` describe the surface; `project-start-check.cjs` (run by `flat-check`) still drives the old draft gate (agent `propose` verbs, `.project-draft`, Take draft, Home's Project draft row) and needs the new write verbs from A and Home's removal from C before it can be rewritten and run; `project-surface-check.cjs` likewise.
- **Join:** delete the stand-ins below; remove `PlanPage.proposals`, `ProposalId` uses and the deprecated calls from the protocol once A, C and D no longer read them.

## Stand-ins

| Stand-in | File | Replaced by |
| --- | --- | --- |
| `contract()`: a core that does not offer a new call, or answers `not_built`, gets the old device call with the same effect (`plan.write`→`plan.change`, `plan.take_back`→`plan.change` with the window's inverse, `plan.mark`→`plan.agree` (clearing refuses), `challenge.change`→`challenge.act`/`challenge.revise`, `package.launch`→`package.build`, `package.revert_turn`→`package.undo`, `plan.write_draft`→`plan.draft`, `registry.write_review`→`registry.reconcile`) | `ui/src/workspace/plan-reader.ts` | A's handlers; the join deletes the `legacy` branches |
| `see()` keeps the acknowledgement in the window when `plan.seen` answers `not_built` | `ui/src/workspace/plan-reader.ts` | A's seen store |
| `plan.facts` falls back to `plan.stages` for a core that does not offer it | `ui/src/workspace/stage-data.ts` | the join, once every core offers `plan.facts` |
| A result reads `open ?? waits` and `picture ?? agreed` | `ui/src/workspace/package-result.tsx` | A's renamed fields |
| The checks write the helper's draft, plan edits and challenge actions through the new calls and fall back to the old ones on `not_built` | `scripts/written-plan.cjs` | A's handlers; the join deletes the fallbacks |
| The craft fixture carries authors, unseen writes, `resolved_by`, Record `blocks`, `drawn` and `vision_lines_written` | `scripts/craft-scenes.cjs` | stays as fixture data |

Files touched outside B's list (small, named): `scripts/packages-check.cjs`, `plan-control-check.cjs`, `challenge-check.cjs`, `words-check.cjs` (D), `look-project-check.cjs`, `board-check.cjs`, `connection-story.cjs`, `tools-check.cjs`, `project-picture-check.cjs`, `craft-scenes.cjs`, the new `written-plan.cjs`; `ui/src/workspace/look.tsx`, `picture-data.ts`, `package-activity.ts` (unused `buildPackage` removed), `project-record.tsx` and its CSS, `ui/package.json` (test list). Each check change replaced an expectation that asserted a gate or the old form elsewhere; the comment beside it says which.

## Done when

The rows of the inventory's headings 1, 2, 4, 5 and 7, in the window:

| Row | Outcome in the window |
| --- | --- |
| 1.1 to 1.6 Agent writes purpose, vision lines, parts, steps, changes, decisions | Built: written entries stand at once with the writer's mark and new sign; What changed on request. Core and command: A. |
| 1.7 Agent shows a picture | Built: written pictures stand on their element; the view chip moves a written drawing. `picture.write`/`picture.present`: A. |
| 1.8 Card shows only agreed pictures | Built: `facesFor` takes the newest picture. |
| 1.9 `wait` | Built: "Wait for agreement." left the draw-back brief. Command: A. Guide: D. |
| 1.10 Take, 1.11 Leave, 1.12 Change proposal, 1.13 Try/Propose draft, 1.14 Take draft | Built: gone; Take back and editing in place replace them. Core calls: A. Home's draft row: C. |
| 1.15 Helper's first draft | Built: `plan.write_draft` (stand-in `plan.draft`). |
| 1.16 Draft brief, 1.17 Draw-back brief | Built: write verbs, no waiting. |
| 1.18 Review after "Changed outside Tasktap" | Built: brief uses the change verb; helper path `registry.write_review`. Core: A. |
| 1.19 Read-back after a challenge answer | Built: chain removed. |
| 1.20 Worker's plan edits on return | A (automatic keep); the result shows its plan changes. |
| 1.21 Tool light | Built: lights for written elements and new agent pins (`written.test.ts`). |
| 1.22 Proposals in Project details, 1.23 Pending writes inside a part | Built: gone. |
| 1.24 Read prints proposals | A. |
| 1.25 Outside agent's author | Built: the mark shows the credited agent by name. Credit: A. Wording: D. |
| 1.26 Pins and joins, 1.27 Direct-write refusal | Stay. |
| 2.1 Agree key | Built: gone; Agreed toggle on the stage mark (`plan.mark`). Command: A. |
| 2.2 Agreement words | Built: folded into the Agreed mark. |
| 2.3 Fingerprints, 2.4 Person's saved line, 2.5 Go back on a line | Stay; Go back no longer requires the line to read as agreed. |
| 2.6 Sketched, 2.7 Agreed, 2.8 Tested, 2.9 Building, 2.10 Built | Built: five facts Sketched, Drawn, Tested, Building, Built; Agreed separate. Facts: A. |
| 2.11 Lines taken | Built: "lines written". |
| 2.12 Project stage shown | Home row: C. Sidebar stays. |
| 2.13 What Build requires | Built: newest picture; the dependency wait stays a fact about workers. Core: A. |
| 2.14 Mark ready | Built: no agreement. Command: A. |
| 2.15 Agree to <package> | Built: gone. |
| 2.16 Package Changed | Stays as a quiet fact. |
| 2.17 Code digests | A; the board status is neutral. |
| 2.18 Record decisions | A. |
| 2.19 Picture agreement with numbered points | Built: no gate; points stay annotations. |
| 4.1 Start a challenge | Built: the tool uses `challenge.change` start. Command and plan text: A, D. |
| 4.2 Challenger reports | A (wording). |
| 4.3 Answer, 4.4 Set aside, 4.5 Test assumption, 4.6 Draw answer, 4.7 Reopen | Built: the person steps in on an opened point; answers show who gave them. Drawer's commands: A. |
| 4.8 Read answer back | Built: gone. |
| 4.9 Read current resolution, Compare edits | Stay. |
| 4.10 Where runs show | Built: the setters left `challenges.tsx` and `project-start.tsx`; Show terminal. Panes: C. |
| 4.11 Challenge counts in amber | Built: neutral. `docs/ui-rules.md`: D. |
| 4.12 Challenger differs | Stays. |
| 4.13 Drawer's brief | A. |
| 5.1 Create a package, 5.2 Edit a brief in place, 5.3 Mark ready | Built: Package tool writes in place; ready couples with nothing. Command: A. |
| 5.4 Build key | Built: `package.launch` (stand-in `package.build`). |
| 5.5 `tasktap package build`, 5.6 Saying build | A; stays. |
| 5.7 Where the worker runs | Built: Show terminal at the building package. Pane: C. |
| 5.8 Package messages | Stays; wording A/D. |
| 5.9 Result key | Built: quiet Returned state, no amber. |
| 5.10 Keep | Built: gone; "Kept" fact; conflict files and the worker's terminal shown. Automatic keep: A. |
| 5.11 Discard | Built: for returned and kept results. Reversal: A. |
| 5.12 Review changes | Stays. |
| 5.13 Undo a departure | Built: `package.revert_turn` (stand-in `package.undo`). |
| 5.14 Fresh eyes, 5.15 Automatic result check | Built: marks name the drawing agent as answerer. Visible reviewer run: A, C. |
| 5.16 Waits | Built: Open. |
| 5.17 Regular task result, 5.18 Remove working copy | C, A. |
| 5.19 Building mark | Stays. |
| 7.1 Rail inside a part | Built: eleven tools. |
| 7.2 to 7.7 Word keys, Point, Change, Decide, Try, Agree | Built: gone; Note, in-place edit with Delete, Decision tool, Agreed mark. |
| 7.8 Go back | Built: also takes back through the write's record. |
| 7.9 Board selection keys | Built: New part and the word keys left the purpose; Next picture, Delete, Project details stay; Take back and What changed added for a new write. |
| 7.10 Package row keys | Built: gone. |
| 7.11 Plan tool shortcuts, 7.12 Challenge tool | Stay; all eleven shortcuts work in a part. |
| 7.13 Agent tool lights | Built. |
| 7.14 Sections under their tool's drawing | Stays, with the hinted and faint sections. |
| 7.15 Registry rows | Built: Review writes at once. |
| 7.16 Composer at the foot | Stays; carries the selected entry. |
| 7.17 Theme file field | Built: in the in-place look entry. |
| 7.18 Which key duplicates which tool | Built: one system. |

### Checks

Run in this copy, against the z0 core of this branch (built with `--features fixtures`) and the JS fixture of the craft scenes.

| Check | Result |
| --- | --- |
| `(cd ui && npm run check && npm run build)` | Passes: type check and 89 tests, bundle built. |
| `align-check`, `type-check`, `value-check` | Pass. |
| `row-check`, `--webkit` | Pass. |
| `window-join-check`, `--webkit` (runs `plan-control-check`) | Pass. Changed expectation: no "Agree to" key before Build (row 2.15). |
| `record-check`, `--webkit` | Pass. |
| `vision-build-check`, `--webkit` | Pass. |
| `composer-check`, `--webkit` | Pass. |
| `packages-check` | Passes. Changed expectations: Open instead of Waits; no Keep or Stop and keep (decision 7); the part's newest picture shows as the build's picture (row 2.10). |
| `board-check`, `--webkit` | Pass. Changed expectation: the helper's draft holds at once, no Take draft (row 1.14). |
| `board-hands-check`, `--webkit` | Pass. |
| `connection-check`, `--webkit` | Pass. Changed expectation: the draft holds at once (`connection-story.cjs`). |
| `look-project-check` (runs Chromium and WebKit) | Passes. Changed expectations: the open challenge count uses the Challenge tool's mark, not amber (rule 6); the part's sentence is edited in place by a double-click instead of the Change key (row 7.4). |
| `tools-check` | Waits for A at its agent section: `tasktap project --as codex step …` answers "plan.write is not built yet." With that section left out, every other part passes in this copy (eleven tools by click and shortcut, plays, board writes, part sections, a new part with its step written in place, a state by shortcut, Challenge targeting, shapes). Changed expectations: outside agents write with the write verbs and are credited by name (decision 11), a question returns at once (decision 4), entries open in place as forms named New step and New state, and the loop waits for the saved entry. |
| `words-check` | Fails before its end on `no switch commands in core/src/agents/dialect.rs`: the z0 base removed Droid's switch (decision 10) and the check still reads it; that row is A's and D's. The project screens it visits before that point (challenge, part, package) pass; changed expectation: the person opens a point before Test assumption shows (rule 6). |
| `project-picture-check`, `--webkit` | Waits for A: the first `tasktap project show` makes a proposal in this core, so the panel finds no written picture. Changed expectations for the join: one receipt line and no proposal receipt, no "Picture waiting", no word keys on a row, no Agree keys in the panel, the drawing view moves a written picture, Agreed set and set again on the stage mark after an outside edit, the draw-back brief's new sentence. |
| `challenge-check` | Waits for A: the drawing agent's `tasktap project part` answers `not_built`. Changed expectations for the join: the agent writes its part and its correction with the write verbs, the person steps in by opening a point, no read-back chain, the draw-back holds on the part. |
| `flat-check` | Waits for A, C and D: its drivers include `project-start-check.cjs` (old draft gate throughout, see Waits), `project-picture-check.cjs` and `project-surface-check.cjs`. |
| `close-up-parts.cjs` on board, part, list, vision, build, package, challenge, record at 360, 720 and 1180 px in WebKit | All 24 runs finished; I looked at each page picture and a sample of the control sheets. Fixes from them: card marks inline, Agreed word hidden on a narrow part heading, List's Agreed as a check, result keys in one row, focus ring on challenge points. |
| Comparison sheets | `output/rebuild/zB-sheet-1.jpg` to `-6.jpg`, each under 300 kB. |
