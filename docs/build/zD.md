# zD. Guide, site, documents and checks for "Terminals first"

## Built

- **The plan of record.** `docs/rebuild-plan.md` ends with "Terminals first: the surface shows, it never asks (2026-11-28)": the owner's words (the message, Home, the part page, the correction), the eleven rules with the countdown exception, the lead's thirteen decisions, and a table of the sixteen earlier rules that no longer hold (the five powers, proposals that hold when taken, Take draft, the seal, agreement before Build, the picture panel's Agree key, waiting questions, the person answering challenges, Keep and Waits, Home, the asking choices in Behaviour, the three levels, amber as "needs you", the old five stage steps, the helper's proposals, headless reviewers). The 65 superseded passages keep their text and carry one line each: `*Superseded on 2026-11-28 by [Terminals first](#…): <what holds now>*`.
- **The rule books.** `docs/ui-rules.md` gains Never ask, Visible workers, Marked until seen and One rail. Amber marks a terminal that waits at its agent's prompt, NeedsYou and Arrived say so, the countdown is the one behaviour, and the band of light went with Home. `docs/ui-handbook.md` gains rules 12 to 15 (the surface shows and never asks, an agent's write holds at once and is marked, a worker is always visible, one system in one place). "A draft is one thing with one key", the accent as "needs you", the confirmation-or-immediate behaviour choice, "Take draft" as the example key and the Home band are rewritten.
- **`docs/project-command.md`** is rewritten from `docs/build/z0.md`. It covers every write verb and its output, who is credited (session, the calling tool's environment, `--as`), new until seen, take-back, the free agreed mark, questions that return at once, pictures and draw-back points as annotations, challenges that the drawing agent answers, packages that are kept automatically with Open, the five stage facts, Record with its blocks, the conversion of an old `proposals/` folder, and the refusal table with the contract's new refusals. The help block is today's `HELP` without the `propose`, `ask` and `wait` lines. It matches the text handed to A below, so `core/tests/project_contract.rs` holds once A's help matches.
- **The guide `site/docs/index.html`.** The guide opens with "How work goes", seven rows: agents work in terminals, the board shows their plan, you change anything, take back any change, agents check each other, workers in plain sight, nothing waits for you. "From a sketch to a kept build" replaces "From a sketch to Keep". "Terminals that wait" replaces "Questions", and "Results and Discard" replaces "Results, Keep and Discard". The workspace, agents, Windows, settings and effects sections lose every sentence that told the person to take, leave, agree, answer, keep or confirm, and everything about Home, Earlier, Back to Home and the asking Behaviour rows. The guide now describes one rail in a part, edits in place, Take back, the new mark, the agreed mark on the stage mark, visible workers, automatic keep with the conflict path, usage in Settings › Agents, For later and its find field, and unattended agents.
- **The product page `site/index.html`** carries the new title, description and headline "See what your coding agents plan and build." and a new lead. The story chapters "An agent asks in its terminal. The count takes you to the terminal." and "Clean changes are kept. Discard takes the changes back." replace "Answer in Tasktap" and "Keep or discard". The chapter list reads Say, Start, Work, Ask, Result. The facts and the alt texts lose Keep and "agreed". **`README.md`** opens with the same story.
- **Checks.**
  - `scripts/guide-check.cjs` has 16 tests. They cover the 38 gate words of heading 9 across the guide, the product page and the README (Take, Leave, propose, Agree, Needs you, Answer on a plan question, Keep as a step, the asking Settings choices, Earlier, Waits, Home), confirmations that are no discard, the new "How work goes" rows, the manual's verbs, outputs and missing gates, the plan section with its 11 rules, 13 decisions and at least 40 pointers, and the rule books.
  - `scripts/words-check.cjs` fails on Behaviour's choices, a start sentence ending in "Ask.", Droid's "Build without asking", a part without its eleven-tool rail or with word keys, a challenge's "Read answer back" and a package's "Agree to". `--before-join` lists the assertions that need A, B or C as WAIT.
  - `scripts/story-check.cjs` and `scripts/verify-pages.cjs` read the new headline, chapter names and thirteen guide sections.
- **Fixtures.**
  - The state fixture's scenes (`scripts/craft-scenes.cjs`) drop the Home screen. Every entry carries its writer, and "many" states carry unseen pairs. The draft screen shows the drawing agent's entries holding with their mark. Resolved points carry `resolved_by` (the drawing agent), and Record lines carry `blocks`. `plan.facts` answers with `drawn` and `vision_lines_written`. A result carries `picture` and `open`. Settings › Agents states read per-agent usage, and the contract's write, seen, mark, take-back, challenge and launch calls return their receipts.
  - The fake core (`scripts/motion-pages.cjs`, a seam, additions only) answers `agents.usage`, `project.startup`, `settings.sentences` and `plan.facts`, answers `plan.seen` and `challenge.change` without a project fixture, and lists the seventeen new calls.
- **Window-driving checks** written against the contract:
  - `project-surface-check.cjs` converts an old proposal on open (credited to Codex, new until its part is opened, `proposals/` gone). It also checks that no Take, Leave, Agree or word keys stand, that an outside agent's `--as codex decide` holds, shows by name in Record › Decisions and is taken back from its line, that the helper's draft holds with `By: helper`, and that a part typed in the native terminal stands at once.
  - `challenge-check.cjs`: the drawing agent writes the part and starts the challenge, the challenger and the read-back run in panes, the drawing agent answers, sets aside and tries, the person sets one point aside, Tested follows a changed-only rereading, the challenger is never the drawer, and a draw-back holds.
  - `packages-check.cjs`: `package.launch`, Open, the picture given at dispatch, no Keep, Discard.
  - `plan-control-check.cjs`: Build is the one key and no "Agree to" stands.
- **Retired** `scripts/home-layout-check.cjs` and `scripts/home-shots.cjs`, with their calls in `window-join-check.cjs` and `.github/workflows/verify-and-publish.yml`.
- **Pictures.** The new guide sections and the product page are photographed in Chromium and WebKit at 360, 720 and 1180 px, beside the same views before the change. The sheets are `output/rebuild/zD-sheet-1.jpg` to `zD-sheet-5.jpg` (108 to 198 kB).

## Learned

- `core/tests/project_contract.rs` compares the manual's `text` block line by line with `tasktap project --help` and asserts the footer "Pass the printed picture path to wait." Manual and help therefore change together: the manual now has the new block, and A gets the exact help text below.
- The fake core in `scripts/motion-pages.cjs` sends every `plan.*`, `package.*` and `challenge.*` call to the page's project fixture. The new calls outside those prefixes (`agents.usage`, `project.startup`, `settings.sentences`) needed answers of their own, or Settings › Agents and the window's start would hang in every page check.
- The window before the join reads `PlanPage.proposals.length` (`plan-reader.ts`, `tool-arrivals.ts`). A fixture page without the field breaks it, so the scenes keep `proposals: []` until B is joined.
- `verify-pages.cjs` counts the guide's sections (now 13). `story-check.cjs` holds the headline and the five chapter heads word for word.
- The site's pictures of the app (`site/app/shots`) are rendered from the window by `render-site.cjs`. Rendering them from this branch would show Home, Keep and Take, so the render waits for B and C. `verify-pages.cjs` notes the stale pictures and passes.
- With the new fixtures, the window before the join already shows no "Agree to" on the package screen (the brief is unagreed), no word keys on a part at rest and no "Read answer back" without a failure. The assertions for those three hold today and guard the join.

## Turned

- The guide keeps its section ids (`first-package`, `questions`, `results`) so links stay valid, and adds `terminals-first` as rows (`dl.rows`), not prose, following "structure instead of sentences".
- The product headline is "See what your coding agents plan and build." The chapter list says Ask and Result. The alt text of the result still describes the kept state; the picture follows when the join renders the site.
- A superseded passage gets its pointer on the same line (a list item, a table cell) or as a line of its own after a paragraph, so the numbered lists and tables of the plan stay intact.
- The person's control for the agreed mark is named "the Agreed step of a part's stage mark" (decision 3). The take-back control is named "Take back" everywhere. "Open" replaces "Waits".
- Effects (decision 6, inventory b11): the guide says Effects governs the voice light and the usage stripes.
- Assertions that need another package fail by default. `words-check.cjs --before-join` and `packages-check.cjs --before-join` print them as WAIT with the package, so a branch before the join stays checkable and the join cannot pass by accident.
- In the scenes, Droid gets no switch (decision 10). `plan.facts` and `plan.stages` share one answer, and `package.result` carries both `picture`/`open` and `agreed`/`waits`, so that the window before the join and after it both render.
- In `challenge-check.cjs` the drawing agent's read-back finds each point's UUID on the line of `read --at <part>` that holds the point's words (or the two lines before). The drawing agent leaves the unclear point open so the person's step-in is exercised.
- `ui-check-known.json` stays `[]`: no screen is a known failure, and `states-check.cjs` accepts only entries of packages 23 to 28.
- `surface-fixtures.cjs` holds no gate word (pictures of a rehearsal timer only) and is unchanged.

## Wording handed to package A

These are the exact texts for A's files.

1. **`tasktap project --help`** (`core/src/roles/project.rs` `HELP`): today's text without the lines `propose purpose`, `propose vision`, `propose part`, `propose step`, `ask`, `wait` and `propose change`, in today's order. The footer becomes:
   ```text
   Create the picture in your project or worker folder. The show command copies the picture into the plan.
   A step needs a part or a preceding step. An element can be named by its heading or its key.
   ```
   `core/tests/project_contract.rs` then drops its `help.contains("Pass the printed picture path to wait.")`.
2. **The `AGENTS.md` block** (`core/src/plan.rs`, the lines passed to `files::managed`): the last line `The project plan is in `.tasktap/project/`. Change the plan through the `tasktap project` command.` becomes these three lines:
   ```text
   The project plan is in `.tasktap/project/`. Change the plan through the `tasktap project` command; `tasktap project --help` lists its verbs.
   A write holds at once and shows on the project board with your name. The person watches the board and may change or take back any entry.
   Nothing on the board waits for the person. When you want the person's word, ask in your terminal.
   ```
3. **`LEVELS`** (`core/src/plan_runs.rs`):
   ```text
   Do the task. Leave a note for a small turn with tasktap project note --at <element> <sentence>. For a visible change, show a picture with tasktap project show and go on without waiting.
   ```
4. **`COMMAND`** (`core/src/plan_runs.rs`):
   ```text
   Read the part with tasktap project read --at <part>, or the whole plan with tasktap project read. Change the plan only through tasktap project: purpose, vision, part, step, state, look, change, decide, question and package each write at once and print the entry's key. Write a missing purpose, and a part for code no existing part covers. For a visible change, show the picture with tasktap project show <file> --at <element> --says <sentence>. Your writes carry your name and show as new on the project board; the person watches the board and may change or take back any of them, and you take back your own with tasktap project take-back <record-id>. Nothing on the board waits for the person: when you want the person's word, ask in your terminal, and when the person agreed there, mark the entry with tasktap project agree <element>. When you consider a part drawn, have another agent test it with tasktap project challenge start --at <part>, and answer each point of a challenge on your part with tasktap project challenge answer, aside or try <point>. Put a note or file on the board with tasktap project pin <file-or-words> --at <place> --says <sentence>. Point to your result with tasktap project point <place> --says <sentence>, or point to pad when a sketch answers faster than words. Connect parts with tasktap project join <from> <to> --as <kind> --says <verb>. Send ready work to the worker set in Builds packages with tasktap package build <package-key>; the worker's terminal opens beside the person's pane, and a clean result is kept when its turn ends. See tasktap project --help for keys and kinds.
   ```
5. **`behaviour::instructions`** (`core/src/behaviour.rs`): the three choice lines go and one fixed line stays before the sentences: `If the build leaves its plan, finish and say so in the result.`
6. **The default start sentence** (`core/src/behaviour.rs` `defaults`, fourth, on): `Do not invent a rule or a fallback. Say in your terminal what is missing, and carry on with what is clear.` The sample `core/proto/samples/reply-settings.behaviour.json` follows, because `words-check.cjs` reads Behaviour from it.
7. **Departure** (`core/src/plan_runs.rs` `departure`): always `Show the changed result or name the departure in your result.`
8. **The worker's brief** (`core/src/packages.rs`, launch): `Agreed picture: {file} — {sentence}` becomes `Picture given: {file} — {sentence}`, and the closing line becomes:
   ```text
   Build in this copy. Return Built, Learned, Changed from the plan and Open. Submit plan edits and any undo with tasktap package report (JSON on stdin; see tasktap package --help). When your turn ends with a clean merge, Tasktap keeps the code and the plan edits together. Name what stays unresolved under Open, and bring a disagreement to the agents on the package with tasktap message. Use tasktap message --help for package messages.
   ```
9. **The drawing agent's read-back** (new, decision 5):
   ```text
   Another agent challenged <part>. Answer each point at its place with tasktap project challenge answer <point> --says <sentence>, set a point aside with tasktap project challenge aside <point> --says <reason>, or send an assumption to a trial with tasktap project challenge try <point>. Correct the plan with the ordinary write verbs. Points:
   <point-id> <kind> at <element>: <words>
   ```
   `challenge-check.cjs` relies on each point's UUID standing on the line of `tasktap project read --at <part>` that holds its words, or within the two lines after them.
10. **Refusals:** `A proposed step needs --at <part> or --after <step>.` becomes `A step needs --at <part> or --after <step>.` `Start a challenge with the Challenge tool.` becomes `Start a challenge with tasktap project challenge start --at <part>.` The manual's refusal table carries both.

For B (`project-start.tsx`, `draw.tsx`, `drawing-request.ts`, `registry.tsx`), the window's briefs in the same voice:
- Draft: `Write one purpose with tasktap project purpose --says <sentence>, the vision lines with tasktap project vision <line> --says <sentence>, and the functional parts one by one with tasktap project part <name> --says <sentence>. Each write holds at once.`
- Draw-back: `If the part is new, write it with tasktap project part before showing the drawing.` and `Show the drawing and go on; the person answers a point on the board if they want to.`
- Review: `Write the revised text with tasktap project change <element> --says <sentence>; the change holds at once.`

For C (`host/src/tray.rs` and its test at line 428): `Tasktap: 1 terminal waits, 2 tasks running`.

## Waits

**Assertions that wait for the join.** Each holds once the named package is joined.

| Check | Assertion | Waits for |
| --- | --- | --- |
| `words-check.cjs` (`behaviour-asks`) | Settings › Behaviour has no `[role=radiogroup]` and none of "When a task's size is unclear", "Show the plan first", "Do the task and leave a note", "Sending off work", "Agents ask you", "Agents never", "When a build leaves its plan", "Stop and wait", "Before ending a running session", "Count down 10 s", "End at once" (on a Mac and on Windows) | C (`behaviour.tsx`) |
| `words-check.cjs` (`behaviour-sentence`) | No start sentence in Behaviour matches `fallback. Ask.` | A (`behaviour.rs` defaults and `reply-settings.behaviour.json`) |
| `words-check.cjs` (`part-rail`) | A part's page shows `.tool-tray [data-tool]` for select, note, pen, picture, connection, flow, states, look, decision, package and challenge (today: only the six plan tools) | B (`part.tsx`, `tool-tray.tsx`) |
| `words-check.cjs` (`part-word-keys`, `challenge-read-back`, `package-agree`) | No Point, Change, Decide, Try or Agree key on a part; no "Read answer back"; no "Agree to" before Build | B; these hold on today's fixture states and guard the join |
| `packages-check.cjs` | After pressing Result on a returned package, no key named Keep or Stop and keep | B (`package-result.tsx`) |
| `plan-control-check.cjs` | Build is the package's one enabled key and no "Agree to" stands | B |
| `project-surface-check.cjs` | An old proposal converts on open with Codex's author and an unseen pair, and its folder goes; `plan.facts` reads "N of 4 lines written"; no proposal, Take, Leave, Agree or word key stands on a part or the purpose; opening the part clears its unseen pair; `project --as codex decide` prints `Wrote … (decided/…).`, writes `By: codex`, shows in Record › Decisions with Codex's name and a "Take back" key that removes it; the helper's draft holds through `plan.write_draft` with `By: helper`; a terminal's `tasktap project part` stands at once | A and B |
| `challenge-check.cjs` | The drawing agent's `part`, `step` and `challenge start` hold and run; the challenger and the read-back open terminal panes; the drawing agent's `challenge answer`, `aside` and `try` are credited to it; the person's set-aside is credited to the person; Tested after "Challenge changes"; a swapped role is refused; the draw-back stands on the part as a picture | A, B and C |
| `states-check.cjs` | The saved inventory under `output/rebuild/states/` has no `home` pictures | The join (it makes the inventory again) |
| `core/tests/project_contract.rs` | The manual's help block equals `tasktap project --help` | A (help text above) |

**Before-join runs on this branch.** `node scripts/words-check.cjs --before-join` passes with 7 WAIT lines (B part-rail; C behaviour-asks and its gate words, twice; A behaviour-sentence, twice). Without the flag the same seven fail (exit status 1, 7 FAIL lines and the summary). `node scripts/packages-check.cjs --before-join` passes with one WAIT line (B). The plain run fails on that line. The core-driven checks (`project-surface-check`, `challenge-check`) need A's handlers and were checked for syntax only (`node --check`).

**Left for the join, with the reason:**
- `node scripts/render-site.cjs` and a commit of `site/app`: the pictures come from the window that B and C change. After the render, run `verify-pages.cjs --fresh` and `story-check.cjs`.
- The state inventory without Home (`scripts/ui-check.sh`): z-common gives it to the join.
- Other checks that still open Home or read `before_ending` are C's or shared: `close-up.cjs`, `close-up-parts.cjs` (`fixture('many','home')`), `flow-check.cjs`, `gpu-round.cjs`, `calm-rows-shots.cjs`, `app-driver.cjs` (`__ws.show('home')`), `countdown-check.cjs`, `closing-check.cjs`, `window-join-check.cjs` (its `before_ending` pref).
- The scenes' `proposals: []`, their `plan.stages` answer, and `agreed`/`waits` on a result stay until B no longer reads them. The join removes them with the deprecated fields.

## Stand-ins

| Stand-in | File | Replaced by |
| --- | --- | --- |
| `proposals: []` on every fixture plan page | `scripts/craft-scenes.cjs`, `scripts/motion-pages.cjs` | Removed at the join once B's `plan-reader.ts` and `tool-arrivals.ts` no longer read `PlanPage.proposals` |
| `plan.stages` answered like `plan.facts` | `scripts/craft-scenes.cjs`, `scripts/motion-pages.cjs` | `plan.facts` alone once B's stage line reads it |
| `agreed` and `waits` beside `picture` and `open` on a result | `scripts/craft-scenes.cjs`, `scripts/packages-check.cjs` | `picture` and `open` alone at the join (z0 deprecations) |
| The site's app pictures from before the realignment | `site/app/shots/*` | `node scripts/render-site.cjs` on the joined window |

## Heading 9, row by row

| Row | Outcome |
| --- | --- |
| "Take", "Leave", "Change proposal" (`project.tsx`) | Handed to B; asserted by `project-surface-check.cjs` |
| "Take draft", "Project draft" | Handed to B; the draft scene shows entries that hold with their mark; asserted by `project-surface-check.cjs` (helper draft) |
| "Propose draft" | Handed to B; `project-surface-check.cjs` asserts no Try at the purpose |
| "Point", "Change", "Decide", "Try", "Agree", "Pin" | Handed to B; `words-check.cjs` part-word-keys, `project-surface-check.cjs` |
| "Agree in <view> on <part>", "Agree on this picture", "Leave", "Picture left", "Agreed" (`picture.tsx`) | Handed to B; the guide's picture paragraph rewritten; `challenge-check.cjs` asserts the draw-back holds |
| "Leave" on a vision line | Handed to B; the guide says Go back restores the previous wording |
| "Agree to <package>", "Mark ready", "Waits for" | Handed to B; `plan-control-check.cjs`, `words-check.cjs` package-agree |
| Fresh-eyes "Answer", "Decide" | Handed to B; guide: the drawing agent answers marks, the person may |
| Challenge keys and "Read answer back" | Handed to B; guide rewritten; `words-check.cjs` challenge-read-back; `challenge-check.cjs` |
| Home "Needs you", "Answer", "Look", "Result", "Earlier" | Handed to C; Home checks retired, Home screen out of the scenes; guide and README without Home |
| "Keep", "Discard", "Review changes" | Handed to B and C; guide and site say kept automatically, Discard takes back; `packages-check.cjs` |
| Settle sheet keep and discard words (`sheets.tsx`) | Handed to C; guide keeps the discard confirmation only; `guide-check.cjs` allows a confirmation only beside a discard |
| "Agreed picture" words (`package-result.tsx`) | Handed to B; guide and `packages-check.cjs` say "the picture the worker was given" |
| Rail "N needs you", "N to keep" | Handed to C; `guide-check.cjs` forbids both in the guide |
| "Show the question on Home" | Handed to C |
| Sidebar "N need you" | Handed to C; guide: a folded project counts terminals that wait |
| Notch "N items need attention" | Handed to C; guide: the notch counts terminals that wait |
| Cue "Picture waiting", "changes to keep" | Handed to C; guide: no picture waits |
| Behaviour "Agents ask you", "Stop and wait", "Show the plan first", "Ask" | Handed to C; `words-check.cjs` behaviour-asks; guide and README rewritten |
| "N of 4 lines taken" | Handed to B (window) and A (core); scenes answer `vision_lines_written`; `project-surface-check.cjs` reads "lines written"; manual says "Vision lines written" |
| Briefs written by the window | Handed to B with wording above |
| Command help `propose`, `ask`, `wait` and footer | Manual built; help text handed to A |
| Outputs `Proposed …`, `Agreed.`, `Tasktap picture proposal`, `The person declined the build.` | Manual documents the new outputs only; A changes the core |
| Refusals of the gated build | Manual lists the new refusals; wording handed to A |
| Brief texts `LEVELS`, `COMMAND`, send-off, departure, Waits | Wording handed to A |
| Stage words in `stages.rs` | Handed to A; manual's stage facts table |
| Guide: From a sketch to Keep | Built ("From a sketch to a kept build") |
| Guide: Questions | Built ("Terminals that wait") |
| Guide: Results, Keep and Discard | Built ("Results and Discard") |
| Guide: the workspace window | Built |
| Guide: Agents table and Settings | Built |
| Guide: Effects | Built |
| Site title and hero | Built |
| Site story, facts and alt texts | Built (pictures re-rendered at the join) |
| README | Built |
| `docs/project-command.md` | Built |
| `docs/rebuild-plan.md` | Built |
| Checks that assert old words | `guide-check.cjs` built; `story-check.cjs` and `verify-pages.cjs` follow; host test `tray.rs:428` handed to C with its new words |

## Done when

- **Heading 9 holds.** Every row above is built here or handed to A, B or C with the check that asserts it. Shown by `node scripts/guide-check.cjs`: 16 tests pass. With the seven documents of `15be398d` put back, 12 of the 16 fail, so the check fails on the old words.
- **The checks assert the new words and fail on the old.** `node scripts/words-check.cjs --before-join`: PASS, 577 rows in 39 states, 7 WAIT lines (listed under Waits); the plain run fails on exactly those. `node scripts/packages-check.cjs --before-join`: passes with one WAIT. `node --check` passes for every changed script.
- **The window builds.** `(cd ui && npm run check && npm run build)`: the type check and all 85 tests pass, and the build succeeds.
- **The site holds.** `python3 scripts/build-site.py`, then `node scripts/verify-pages.cjs` and `node scripts/verify-pages.cjs --webkit`: PASS, with the NOTE that the app pictures are older than the app. The render waits for the join (see Waits). `node scripts/story-check.cjs`: PASS, 34 parts in Chromium and WebKit, with the new headline, the chapter heads and the list's Ask and Result.
- **Pictures looked at.** `output/rebuild/zD-sheet-1.jpg` to `zD-sheet-5.jpg` show the product page top, "How work goes", the first steps, "Terminals that wait" and "Results and Discard" in Chromium and WebKit at 360, 720 and 1180 px, beside the same views before the change. The rows keep their columns, nothing scrolls sideways, and no picture shows a gate word.
- **Committed and cleaned.** All work is committed on `build/zD`. `core/target` and `host/target` are deleted.
