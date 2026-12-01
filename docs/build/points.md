# Package "Points": a finding is an open point with evidence, and the command can undo what it can do

## Built

- A point carries an optional detail (its evidence). Stored in `challenges.json` with the point, carried by `ChallengePoint.detail`, printed by `tasktap project read` under the point's sentence (indented lines), and changeable with `tasktap project change <point> --detail <text>` or `--detail-file <path>` (an empty text takes it away). The change and its take-back are record lines like every other write.
- Any agent raises a point without a challenge run: `tasktap project challenge <kind> --at <element> --says <sentence> [--detail <text> | --detail-file <path>]`. Outside a Tasktap terminal it works with `--as <agent>` and prints `Raised the point <uuid>.`. In a Tasktap terminal that is not the assigned challenger the same command raises the point as that session's agent. The assigned challenger's run keeps its path, its snapshot checks and `challenge finish`.
- `tasktap project remove <key>` removes a pin or a note (and any other board entry that `read` lists: picture, drawing, shape, connection) with its file under `board/pins/` and its place, as one record line that can be taken back. A pin that a connection or an attached entry still belongs to is refused with the key of that entry.
- A creation can be taken back after later changes to its entry, when each of those has itself been taken back (in reverse order) and the entry holds what the write left.
- `tasktap project pin --file` accepts Markdown, plain text and other UTF-8 text up to 64 KB: the pin becomes a note whose detail (`PinBody::Note.words`) is the file's text. Other files are refused with `Choose an image, a self-contained mock, a recording or a text file such as Markdown.`
- The part view's Challenges section shows a point's sentence; its detail stands under the sentence while the row is selected, in a block up to 440 px wide and 320 px high that scrolls inside itself. A path, a `file:line` and an address stay whole.
- The agents are told: the block written into `AGENTS.md` and the start brief (`PICTURE_INSTRUCTION` in `core/src/plan_runs.rs`), the challenger's reading brief (`--detail`), `docs/project-command.md` (usage block, writes table, Challenges section, refusals, receipts).
- Tests: `core/tests/project_plan.rs` (the four failures and the detail round trip) and `core/tests/plan_runs.rs` (a terminal session raising a point).

## Turned

- Raising by anyone is open; answering, setting aside, trying and reopening keep their rules (only the drawer of the part, or the person). The rule "the challenger must not be the part's drawer" stays where it protects the independent reading (starting a challenge run and its reports). A raised point is no reading: it never sets the reviewer or the finished reading, so it cannot make a part Tested, and an open point keeps a part from becoming Tested. The drawer may therefore raise a point at its own part.
- A raised point is attached to the part of its element (a part, or the part a step, state, look, package, decision or question belongs to). The purpose and the vision lines have no part and are refused with `Choose an element of a part.`
- Raising the same open point twice (same element, kind and sentence) returns the existing point.
- Who may change a point's detail: the agent that raised it, the agent that drew its part, and the person.
- The take-back rule is a stack per entry and file: the later records that touched the entry must pair up with later `took back` records, last in first out, and the entry must then equal what the write left (digest compare, as before). A later change that was not taken back (even one that restored the same words) still blocks, as the existing test `direct_writes_can_be_seen_per_device_and_stale_receipts_do_not_revive` requires. A file of the entry that the original write did not touch (a place added later) must hold no such entry.
- `remove` of a pin goes through `PlanEdit::Remove` in `Plan::authored`, so the terminal path (`plan.write` call) and the outside path share it.
- A text file keeps its text verbatim as the note's words; the pin's sentence is the writer's `--says`.
- In the window the detail block sits inside the point's sentence row (the grid column of the sentence), so it starts exactly where the sentence starts; the narrow layout keeps the agent mark beside the sentence.
- Path tokens (`/`, `\`, `name.ext`, `:line`) are wrapped in a no-break span in the stand-in block, because browsers allow a line break after a slash.

## Waits

- The stand-in detail block in `challenges.tsx` waits for the join: it carries the comment `// Join: replace with EntryDetail from board-pin.tsx`, and with it the `Evidence` helper and `.challenge-evidence`/`.evidence-whole` in `challenges.css`.
- `node scripts/verify-pages.cjs --fresh --stamp` was not run and is expected to fail (the site's frozen demo and photographs are not regenerated here; the join does that once).
- The page group `integration true` ran (flat, board, craft-default, countdown). `flat` timed out once at its package-result picture while it ran beside `board` on a loaded machine and passed alone (472 checks, exit 0). The groups `layout` and `workspace-pages` were not run.
- The in-window "Add a point" button was not touched; a person's point has no detail field in the window.

## Seam

- Field: `ChallengePoint.detail?: string` (`core/proto/src/project.rs`, generated in `core/proto/protocol.ts`; absent when there is none). The window gets it with the plan page it already reads: `PlanPage.challenges[].detail`, filtered by `part` as `challenges.tsx` does. "Outline" reads open points as `page.challenges.filter(p => p.resolution.state === 'open')`, grouped by `p.part`, and shows `p.detail` for the selected one.
- Protocol additions, each in one place: `ChallengePoint.detail` and `ChallengeReport::Raise.detail` (`core/proto/src/project.rs`, next to the other challenge types); `PointAction::Raise { at, kind, words, detail }` and `PointAction::Detail { point, detail }` (`core/proto/src/writes.rs`). "Entries" works in `BoardPin`, `BoardItem` and the board code of the same files; no overlap.
- Command syntax: `tasktap project [--as <agent>] challenge <gap|contradiction|assumption|unclear> --at <element> --says <sentence> [--detail <text> | --detail-file <path>]`; `tasktap project change <point-uuid> --detail <text> | --detail-file <path>`; `tasktap project remove <key>`; `tasktap project pin --file <md|txt|text file or picture> --at <part or pin> --says <sentence>`.
- A text-file pin is `PinBody::Note { words: <file text> }` with the sentence in `BoardPin.says`; `read` prints `words` as the detail when it differs from the sentence.
- Join step: in `ui/src/workspace/challenges.tsx` replace the block marked `// Join:` with `EntryDetail`, and delete `Evidence`, `.challenge-evidence` and `.evidence-whole` if `EntryDetail` keeps paths whole itself.
- Fixtures: `scripts/craft-scenes.cjs` gives the first challenge point of the `challenge`, `board`, `list` and `part` scenes a long detail; `scripts/points-sheets.cjs` photographs it (`node scripts/points-sheets.cjs output/board-order`).
- Record rule the join should keep in mind: the take-back check recognizes a take-back by the action word `took back` in `core/src/plan/writes.rs` (`inverse`).

## Done when

1. A point carries detail (stored, protocol, command, `read`, `change`): `a_point_keeps_its_evidence_through_read_change_and_take_back` in `core/tests/project_plan.rs`; the generated `protocol.ts` is current (`BLESS=1 cargo test -p tasktap-proto`, then a plain run).
2. Raise from outside, writer is the agent, answering keeps its rule: `an_outside_agent_raises_a_point_and_only_the_drawer_answers_it`; a terminal session: `an_ordinary_session_raises_a_point_with_its_evidence_and_no_reading_finishes` in `core/tests/plan_runs.rs`.
3. Remove what read lists, with take-back, file and place: `remove_takes_away_a_pin_and_a_note_that_read_lists`.
4. Take back after taken-back changes: `a_creation_can_be_taken_back_after_its_later_changes_were_taken_back`; the old refusal still holds: `direct_writes_can_be_seen_per_device_and_stale_receipts_do_not_revive`.
5. Pin a text file, refusal names what is accepted: `a_pinned_text_file_keeps_its_words_and_other_kinds_name_what_is_accepted`.
6. The window shows the sentence and the detail only while selected: `output/board-order/points-sheet-1.jpg` (Chromium and WebKit at 360, 720 and 1180 px, made by `scripts/points-sheets.cjs`, which asserts that the detail is hidden at rest, starts at the sentence's left edge, stays within 440 by 320 px, scrolls inside itself and never breaks a path).
7. The agents are told: `PICTURE_INSTRUCTION` in `core/src/plan_runs.rs` (checked by the existing tests that count the block in `AGENTS.md` and the start brief), `docs/project-command.md` (its usage block equals `tasktap project --help`, checked by `help_and_the_guide_name_the_project_commands_before_a_project_exists`).
8. Tests: the six tests named above.
