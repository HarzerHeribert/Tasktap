## Built

A plan edit now goes to the session that wrote the entry and the sessions working in its part. Each receives the changed sentence with the existing plan instruction. The editor gets no echo. Other sessions get one line naming the changed parts at their next prompt. Challenge readers keep their frozen snapshot.

A dashed agent mark shows who still has a change queued. Selecting the entry names each waiting agent. Folding a section gathers its marks at the right edge. Hand-over clears the marks even when the plan revision stays the same.

Both stop cases now let the turn end. **No part yet** opens to the changed files and their authors. **The result differs** appears below a large picture while its source differs. The next prompt carries the relevant observation once, with model-made placing hints when available.

Plan questions have one sentence and an asker’s mark. The command, plan format, window and guide use that form. The project instructions and normal session brief both ask the agent to explain with a picture when a picture says it faster.

## Turned

- I counted authenticated entry writes, package assignments, successful file mappings and the place attached to a task from the Composer. A nested entry counts toward its containing part. Two sessions of the same agent have separate inboxes. An outside edit carries no inferred session identity.
- A full session `tasktap project read` collects its queued entries and clears its summary. A project-wide change without a containing part uses “Project” in the summary. Repeated edits to an unread entry deliver the latest sentence.
- A ring records hand-over to the agent’s context, including completion of Antigravity’s existing terminal paste. A failed paste keeps the change queued. The device database keeps the original checkout and file fingerprints so the two file status indicators survive a core restart.
- I removed the unplaced-code stop refusal, the differing-picture stop response and the adapters’ stop retries. I also removed Goose’s use of a denied tool call to carry ordinary updates. `PlanHookAnswer.refuse` still protects direct tool writes into the managed plan folder at `Tool` and `CheckWrite`. Stale-edit checks, challenge authorship checks, Codex queued-return validation and package launch prerequisites apply to the requested operation. None requires a person to release a turn.

## Waits

An adapter without an answering hook can collect queued entries with a full project read. Goose’s observer hooks cannot add model context, and returning a denial would interrupt its tool call. During a one-task Goose run, the change stays queued until the agent runs `tasktap project read` or the session ends. Automatic mid-turn hand-over is unavailable on that adapter. [Goose hook contract](https://github.com/aaif-goose/goose/blob/main/documentation/docs/guides/context-engineering/hooks.md)

## Seam

Line numbers refer to this branch before the Surface join.

- `ui/src/workspace/project.tsx` line 1 imports the delivery components. Line 277 constructs a question with its place. Lines 404–405 place the package ring and caption, 417 places the flow ring after the step name, 420 places the ordinary row ring, and 424 places the selected caption below the text. The old answer-key block after the picture list is gone. Line 483 mounts the unplaced-files disclosure below the project stage header.
- `ui/src/workspace/part.tsx` line 15 imports the rings. Lines 40–56 implement folding on this branch. At the join, use Surface’s disclosure state and place `DeliveryRings` at the closed row’s trailing edge. Lines 231 and 252 supply the enclosed entry and pin keys. Line 259 places a pin’s ring and line 284 places a package’s ring.
- `ui/src/workspace/part-face.tsx` lines 1 and 63 and `picture.tsx` lines 1 and 389 put `Difference` beside the large picture caption. The removed `.question-answers` rule is the only change in `project.css`. Core added no lines to `authored.tsx`.
- Keep `delivery.tsx`, `delivery.css` and the activity merge in `plan-reader.ts`. Where Surface supplies a trailing slot, insert the ring there once. The flow name can shorten while its ring stays visible. Regenerate the site’s embedded release demo from the joined window so it includes both packages.

## Done when

1. **Three-session routing holds.** `three_sessions_receive_only_their_part_and_never_their_own_change` checks the entry writer, a session that mapped a file into the part, and an unrelated session. It checks the exact detailed sentence, the one-line prompt summary, no echo, no repeat and an idle session’s turn count.
2. **Unread marks hold.** The same Rust test reads the recipient session IDs through `plan.read` and checks that hand-over empties the list. `scripts/part-delivery-shots.cjs` checks the selected row, flow name, closed section and live removal at an unchanged revision.
3. **Both stops finish.** The `plan_runs`, `registry` and `own_model` tests cover the empty stop response, the next prompt, a second quiet prompt, placement hints, restored sources and a restarted core. The six sheets show both surface states and their resolution. [Chromium 360](../../output/part-view/pv-core-sheet-1.jpg), [720](../../output/part-view/pv-core-sheet-2.jpg), [1180](../../output/part-view/pv-core-sheet-3.jpg). [WebKit 360](../../output/part-view/pv-core-sheet-4.jpg), [720](../../output/part-view/pv-core-sheet-5.jpg), [1180](../../output/part-view/pv-core-sheet-6.jpg).
4. **Sentence-only questions hold.** `questions_have_a_sentence_and_reject_answer_options` runs the CLI, checks rejection of `--answer`, and reads an old choice without rewriting the file. The browser check finds the question row without answer keys or a reply field.
5. **Picture instructions hold.** The first-write test reads a new project’s `AGENTS.md`. The launch test checks that the start brief contains the picture sentence exactly once and omits the agreement step.
6. **Build and regression checks hold.** The core workspace passed 653 tests, with 26 explicitly ignored. Rust formatting, Clippy, UI type checks, 88 UI tests and the production build passed. The guide, Record navigation, project controls, 472 flat surface checks, project start, project surface, picture, registry, tools, challenges, packages, Vision/Build and rows checks passed. Six inspected sheets cover ten states each at 360, 720 and 1180 px in both engines. Each JPEG is under 105 kB.
