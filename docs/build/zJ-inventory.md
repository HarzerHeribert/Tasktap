# zJ inventory verification

Row numbers and subjects follow the lead’s inventory in order. Each evidence cell names the executable check, Rust suite, or inspected source. The two Windows rows distinguish automated coverage from a native run.

Browser checks live in `scripts/` with the suffix `-check.cjs`. The native journeys are `scripts/z-join-native.cjs`, `scripts/z-join-workers.cjs` and `host/scripts/smoke.sh`. Rust suite names refer to `core/tests/` or the host workspace.

## 1. Plan writes

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 1.1 | Agent drafts the purpose | Holds. | project_plan, project-surface, z-join-native |
| 1.2 | Agent drafts a vision line | Holds. | project_plan, project-surface, z-join-native |
| 1.3 | Agent proposes a part | Holds. | project_plan, project-surface, z-join-native |
| 1.4 | Agent proposes a step | Holds. | project_plan, project-surface, z-join-native |
| 1.5 | Agent proposes new text for an element | Holds. | project_plan, plan-control |
| 1.6 | Agent writes a decision | Holds. | record, z-join-native |
| 1.7 | Agent shows a picture | Holds. | project-picture, board, project_contract |
| 1.8 | Part card shows only agreed pictures | Holds. | project-picture, board, project_contract |
| 1.9 | Agent waits for agreement of its picture | Holds. | project-picture, board, project_contract |
| 1.10 | Take key | Holds. | plan-control, project-surface, project_contract |
| 1.11 | Leave key | Holds. | plan-control, project-surface, project_contract |
| 1.12 | Change proposal | Holds. | plan-control, project-surface, project_contract |
| 1.13 | Try, then Propose draft | Holds. | plan-control, project-surface, project_contract |
| 1.14 | Project draft and Take draft | Holds. | project-start, project_plan |
| 1.15 | Helper's first draft | Holds. | project-start, project_plan |
| 1.16 | Draft brief to the drawing agent | Holds. | project-start, project_plan |
| 1.17 | Draw-back brief | Holds. | project-picture, join-surface |
| 1.18 | Code review after "Changed outside Tasktap" | Holds. | project-registry |
| 1.19 | Read-back after a challenge answer | Holds. | challenge, z-join-workers |
| 1.20 | Worker's plan edits on return | Holds. | packages, package-return-native |
| 1.21 | Tool light for a proposal | Holds. | tools, board-hands |
| 1.22 | Proposals in Project details | Holds. | project-surface, project_plan |
| 1.23 | Pending writes inside a part | Holds. | project-surface, project_plan |
| 1.24 | Read prints pending proposals | Holds. | project-surface, project_plan |
| 1.25 | Outside agent's author | New agents retain their names. Migration retains historical author text. | project_plan, board, z-join-native |
| 1.26 | Agent pins and joins | Holds. | project_plan, board, z-join-native |
| 1.27 | Direct-write refusal | Holds. | plan_runs |

## 2. Agreement and stages

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 2.1 | Agree key on a row | Holds. | project_plan, plan-control |
| 2.2 | Agreement words on rows and cards | Holds. | project_plan, plan-control |
| 2.3 | Fingerprints | Holds. | project_plan, plan-control |
| 2.4 | Person's saved vision line counts as agreed | Holds. | vision-build, project_plan |
| 2.5 | Go back on a vision line | Holds. | vision-build, project_plan |
| 2.6 | Fact Sketched | Holds. | vision-build, plan-control |
| 2.7 | Fact Agreed | Drawn is the second fact. Agreed is an independent mark. | vision-build, plan-control |
| 2.8 | Fact Tested | Holds. | challenge, z-join-workers |
| 2.9 | Fact Building | Holds. | packages, vision-build |
| 2.10 | Fact Built | Holds. | packages, vision-build |
| 2.11 | "Lines taken" | Holds. | vision-build, z-shell |
| 2.12 | Project stage shown | Holds. | vision-build, z-shell |
| 2.13 | What Build requires | Holds. | packages, project_contract |
| 2.14 | Mark ready | Holds. | packages, project_contract |
| 2.15 | "Agree to <package>" key | Holds. | packages, project_contract |
| 2.16 | Package "Changed" | Holds. | packages |
| 2.17 | Code agreed digests and "Changed outside Tasktap" | Holds. | project-registry |
| 2.18 | Record decisions | Holds. | record, project_plan |
| 2.19 | Picture agreement key with numbered points | Holds. | project-picture |

## 3. Questions

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 3.1 | Pinned project question | Writing a plan question returns at once. | project_plan, project-surface, z-join-native |
| 3.2 | Pinned question on its row | The question appears at its element. | project_plan, project-surface, z-join-native |
| 3.3 | Open questions in `open.md` | Holds. | plan-control, project-surface, tools |
| 3.4 | Point (the person's question or mark at an element) | Holds. | plan-control, project-surface, tools |
| 3.5 | Decide on an open question | Holds. | plan-control, project-surface, tools |
| 3.6 | Home "Answer" and "Look" rows | Holds. | z-shell, window-join |
| 3.7 | Numbered points on a draw-back | Holds. | project-picture |
| 3.8 | Fresh-eyes marks | Holds. | packages, package-return-native |
| 3.9 | Default start sentence "Do not invent a rule or a fallback. Ask." | Holds. | guide, plan_runs |
| 3.10 | Question strip below a terminal | Holds. | questions, terminal-controls, host smoke |
| 3.11 | Terminal-only question | Holds. | questions, terminal-controls, host smoke |
| 3.12 | Reply sheet | Holds. | questions, terminal-controls, host smoke |
| 3.13 | Global answer shortcuts ⌃⌥J, ⌃⌥Y, ⌃⌥N | Holds. | settings-rows, host smoke |
| 3.14 | Asks line in the title bar | Holds. | windows, z-shell, host smoke |
| 3.15 | OS notification "X asks" | Holds. | windows, z-shell, host smoke |
| 3.16 | Tab, sidebar and rail cue "asks" | Holds. | windows, z-shell, host smoke |
| 3.17 | `tasktap ask` | Holds. | questions, host smoke |
| 3.18 | Send-off confirmation | Holds. | packages, plan_runs |
| 3.19 | Departure "stop and ask" | Holds. | packages, plan_runs |
| 3.20 | Host presence "Needs you on Home" | Holds. | host smoke, z-shell |
| 3.21 | Guide's agent table | Holds. | guide |

## 4. Challenges and trials

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 4.1 | Start a challenge | Holds. | challenge, project_plan, z-join-workers |
| 4.2 | Challenger reports | Holds. | challenge, project_plan, z-join-workers |
| 4.3 | Answer a point | Holds. | challenge, project_plan, z-join-workers |
| 4.4 | Set aside with a reason | Holds. | challenge, project_plan, z-join-workers |
| 4.5 | Test assumption (plan text "Try it") | Holds. | challenge, project_plan, z-join-workers |
| 4.6 | Draw answer | Holds. | challenge, project_plan, z-join-workers |
| 4.7 | Reopen or correct a point | Holds. | challenge, project_plan, z-join-workers |
| 4.8 | Read answer back (retry) | The text-answer read-back key is gone. A failed drawing dispatch can retry without rewriting the answer. | join-surface, words, challenge |
| 4.9 | Read current resolution, Compare edits | Holds. | challenge, z-join-workers |
| 4.10 | Where challenge and trial runs show | Holds. | challenge, z-join-workers |
| 4.11 | Challenge counts in amber | Holds. | challenge, z-join-workers |
| 4.12 | Challenger differs from drawer | Holds. | challenge, z-join-workers |
| 4.13 | Drawer's brief | Holds. | challenge, plan_runs |

## 5. Packages and workers

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 5.1 | Create a package | Holds. | packages, project_contract |
| 5.2 | Edit a brief in place | Holds. | packages, project_contract |
| 5.3 | Mark ready | Holds. | packages, project_contract |
| 5.4 | Build key | Holds. | packages, project_contract |
| 5.5 | `tasktap package build <key>` | Holds. | packages, project_contract |
| 5.6 | Saying "build <name>" | Holds. | packages, project_contract |
| 5.7 | Where the worker runs | Holds. | z-join-workers, host smoke |
| 5.8 | Package messages | Holds. | packages |
| 5.9 | Result key | Holds. | packages, window-join |
| 5.10 | Keep | Holds. | isolate, package-return-native, z-join-workers |
| 5.11 | Discard | Holds. | isolate, package-return-native, z-join-workers |
| 5.12 | Review changes, Result/Changes view | Holds. | isolate, package-return-native, z-join-workers |
| 5.13 | Undo a reported departure | Holds. | packages, project_contract |
| 5.14 | Check with fresh eyes | Holds. | packages, surface-shots, host smoke |
| 5.15 | Automatic result check | Holds. | packages, surface-shots, host smoke |
| 5.16 | Report heading Waits | Holds. | packages, guide |
| 5.17 | Regular task result with changes | Holds. | isolate, host smoke |
| 5.18 | "Remove working copy" | Holds. | isolate, host smoke |
| 5.19 | Building mark | Holds. | packages, vision-build |

## 6. Workspace and terminal attention

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 6.1 | Home screen | Holds. | z-shell, window-join, words |
| 6.2 | Needs you section | Holds. | z-shell, window-join, words |
| 6.3 | Plan need rows | Holds. | z-shell, window-join, words |
| 6.4 | Result rows | Holds. | z-shell, window-join, words |
| 6.5 | Projects section | Holds. | z-shell, window-join, words |
| 6.6 | Earlier (result history) | Holds. | earlier, host smoke |
| 6.7 | Usage | Holds. | settings-rows, z-shell |
| 6.8 | Other Home numbers | Holds. | z-shell, window-join |
| 6.9 | For later | Holds. | z-shell, window-join |
| 6.10 | Band of light (Slats) | The chromatic band has no destination. | flat, z-shell, motion |
| 6.11 | Working band | Holds. | flat, z-shell, motion |
| 6.12 | New task | Holds. | composer, z-shell, host smoke |
| 6.13 | Empty window "Open a project" | Holds. | composer, z-shell, host smoke |
| 6.14 | Notch count | Holds. | z-shell, z-join-native |
| 6.15 | Windows edge tab | The renderer and host unit tests passed. The native Windows host was unreachable. | windows, host Rust |
| 6.16 | Tray icon | Holds. | host Rust, host smoke |
| 6.17 | Sidebar Home row | Holds. | z-shell, window-join |
| 6.18 | Sidebar project count and stage | Holds. | z-shell, window-join |
| 6.19 | Rail footer | Holds. | z-shell, window-join |
| 6.20 | Back to Home | Holds. | z-shell, window-join |
| 6.21 | Host presence | Holds. | host Rust, z-shell |
| 6.22 | Welcome | Holds. | window-join, starting, z-shell |
| 6.23 | What the app opens into | Holds. | window-join, starting, z-shell |
| 6.24 | Router question on Home | Holds. | window-join, starting, z-shell |
| 6.25 | Home part in the owner's plan | Changed the portable example in the checkout. Migration ran on a copy of the owner’s plan. | portable plan, z-join-native |

## 7. Inside a part

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 7.1 | Rail inside a part | Holds. | tools, board-hands |
| 7.2 | Word keys on the part's sentence | Holds. | plan-control, tools, board-hands |
| 7.3 | Point | Holds. | plan-control, tools, board-hands |
| 7.4 | Change | Holds. | plan-control, tools, board-hands |
| 7.5 | Decide | Holds. | plan-control, tools, board-hands |
| 7.6 | Try | Holds. | plan-control, tools, board-hands |
| 7.7 | Agree | Holds. | plan-control, tools, board-hands |
| 7.8 | Go back | Holds. | board-hands, z-join-native |
| 7.9 | Board selection keys | Holds. | board, board-hands |
| 7.10 | Package row keys | Holds. | packages, words |
| 7.11 | Plan tool shortcuts inside a part | Holds. | tools, challenge |
| 7.12 | Challenge tool | Holds. | tools, challenge |
| 7.13 | Agent tool lights | Holds. | tools, board-hands |
| 7.14 | Sections with content under their tool's drawing | Holds. | rows, tools |
| 7.15 | Registry rows on a part | Holds. | project-registry |
| 7.16 | Composer at the foot | Holds. | composer |
| 7.17 | Theme file field | Holds. | look-project |
| 7.18 | Which key duplicates which tool | Holds. | tools, words |

## 8. Settings

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 8.1 | Behaviour › When a task's size is unclear: Do the task / Do the task and leave a note / Show the plan first. Default: Do the task and leave a note | Holds. | settings-rows, plan_runs, guide |
| 8.2 | Behaviour › Sending off work: Agents never / Agents ask you / Agents decide. Default: Agents ask you | Holds. | settings-rows, plan_runs, guide |
| 8.3 | Behaviour › When a build leaves its plan: Finish and say so / Stop and wait. Default: Finish and say so | Holds. | settings-rows, plan_runs, guide |
| 8.4 | Behaviour › Before ending a running session: Count down 10 s / Ask / End at once. Default: Count down 10 s (`PREF_DEFAULTS.before_ending`) | Holds. | countdown, closing, host smoke |
| 8.5 | Behaviour › Told to every agent at its start (list of sentences) | Holds. | settings-rows, plan_runs |
| 8.6 | Agents › roles: Draws the plan, Challenges the plan, Builds packages, Checks the result. Defaults: claude, codex, codex, claude | Holds. | dialect, settings-rows, models |
| 8.7 | Agents › Droid "Build without asking" | Holds. | dialect, settings-rows, models |
| 8.8 | Agents › Pi "Load project extensions" | Holds. | dialect, settings-rows, models |
| 8.9 | Agents › approval mode at launch | Holds. | dialect, settings-rows, models |
| 8.10 | Agents › New tasks start with | Holds. | dialect, settings-rows, models |
| 8.11 | Models › helper jobs: First draft, A part for loose code, Sentence against picture, Fresh-eyes check, One line for a result. Default: all on, helper unset | Holds. | models, packages |
| 8.12 | Projects › Where its agent works: A copy when busy / Always a copy / In this folder. Default: A copy when busy (`Isolate::Busy`) | Holds. | isolate, host smoke |
| 8.13 | Projects › plan in Git, AGENTS.md block | Holds. | project_plan, settings-rows |
| 8.14 | Tasks › answer shortcuts, display for the Windows tab, Return key, retention | Window and host tests cover the preferences. Native Windows display verification remains open. | settings-rows, windows, host Rust |

## 9. Words

| Row | Inventory subject | Joined result | Evidence |
| --- | --- | --- | --- |
| 9.1 | "Take", "Leave", "Change proposal" | Holds. | words, plan-control |
| 9.2 | "Take draft", "Project draft" | Holds. | words, plan-control |
| 9.3 | "Propose draft" | Holds. | words, plan-control |
| 9.4 | "Point", "Change", "Decide", "Try", "Agree", "Pin" | Holds. | words, plan-control |
| 9.5 | "Agree in <view> on <part>", "Agree on this picture", "Leave", "Picture left", "Agreed" | Holds. | project-picture, words |
| 9.6 | "Leave" on a vision line | Holds. | vision-build, words |
| 9.7 | "Agree to <package>", "Mark ready", "Waits for <package>" | Holds. | packages, words |
| 9.8 | Fresh-eyes "Answer", "Decide" | Holds. | packages, words |
| 9.9 | Challenge "Answer", "Your answer", "Save answer", "Set aside", "Answer instead", "Test assumption", "Read answer back", "<agent> raised this point." | Holds. | challenge, join-surface, words |
| 9.10 | "Needs you", "Answer", "Look", "Result", "Earlier" | Holds. | z-shell, earlier, words |
| 9.11 | "Keep", "Discard", "Review changes" | Holds. | package-return-native, guide, host smoke |
| 9.12 | "Stop the session and keep?", "Stop and keep", "Discard the changes of …?", "Stop and discard", "Remove the copy" | Holds. | package-return-native, guide, host smoke |
| 9.13 | "Discard the worker's copy and its returned plan edits?", "The build matches its agreed picture.", "The build differs from its agreed picture.", "Agreed picture" | Holds. | package-return-native, guide, host smoke |
| 9.14 | Rail "N needs you", "N to keep" | Holds. | z-shell, windows, host smoke |
| 9.15 | "Show the question on Home" | Holds. | z-shell, windows, host smoke |
| 9.16 | Sidebar "1 needs you" / "N need you" | Holds. | z-shell, windows, host smoke |
| 9.17 | Notch "Open next item. N items need attention" | Holds. | z-shell, windows, host smoke |
| 9.18 | Cue "Needs your answer", "Picture waiting", "Ended, changes to keep" | Holds. | z-shell, windows, host smoke |
| 9.19 | "Agents ask you", "Stop and wait", "Show the plan first", "Ask" | Holds. | settings-rows, guide |
| 9.20 | "N of 4 lines taken" | Holds. | vision-build |
| 9.21 | Briefs written by the window | Holds. | project-start, project-registry, challenge |
| 9.22 | Command help: `propose …`, `ask`, `wait`; footer "Pass the printed picture path to wait. Keep the placed picture after agreement." | Holds. | project_contract, project_plan, guide |
| 9.23 | Outputs `Proposed <name> (<id>).`, `Agreed.`, `Tasktap picture proposal <uuid>`, `The person declined the build.` | Holds. | project_contract, project_plan, guide |
| 9.24 | Refusals `Ask the person before sending off this package.`, `Agents never send off work in Behaviour.`, `The project question ended without an answer.`, `That picture has no pending proposal or agreement.`, `Two draft entries have the same key. Leave one before taking the draft.`, `Start a challenge with the Challenge tool.` | Holds. | project_contract, project_plan, guide |
| 9.25 | Brief texts `LEVELS`, `COMMAND` ("Use tasktap project propose with text…", "build after Agreed"), "Ask the person before sending off work.", "If the build leaves its plan, stop and wait for the person.", "Stop and ask the person about the departure.", "Report a disagreement under Waits." | Holds. | plan_runs, guide |
| 9.26 | Stage words "Vision — N of 4 lines taken" | Holds. | vision-build |
| 9.27 | Guide: From a sketch to Keep | Holds. | guide, site freshness |
| 9.28 | Guide: Questions | Holds. | guide, site freshness |
| 9.29 | Guide: Results, Keep and Discard | Holds. | guide, site freshness |
| 9.30 | Guide: workspace window | Holds. | guide, site freshness |
| 9.31 | Guide: Agents table and Settings | Holds. | guide, site freshness |
| 9.32 | Guide: Effects "Home's band of light stays still at rest." | Holds. | guide, site freshness |
| 9.33 | Site title and hero "Agree on the picture before agents build." | Holds. | story, guide, site freshness |
| 9.34 | Site story "The count opens the question. Answer in Tasktap.", "Keep or discard the changes.", "Keep merges the changes. Discard removes the working copy.", alt texts naming Keep and Discard | Holds. | story, guide, site freshness |
| 9.35 | README | Holds. | guide, README |
| 9.36 | `docs/project-command.md` | Holds. | project_contract, guide |
| 9.37 | `docs/rebuild-plan.md`: Powers over the plan ("A change by an agent is a proposal until the person takes it."), Settings › Behaviour table, Home section, Foundry stages ("Vision stands when the person has taken its four lines", "the person agreed", "the person has kept its result"), changes 5, 7, 15, 18, 19, 21 | Holds. | rebuild plan, guide |
| 9.38 | Checks that assert the old words | Holds. | words, guide, window-join |

## Script checks

Each name below expands to `scripts/<name>-check.cjs`. Browser checks ran in the engines their drivers support. The Windows-named browser check uses simulated Windows records.

| Area | Checks | Result |
| --- | --- | --- |
| Project, board and work | board, board-hands, challenge, connection, join-controls, join-surface, late-cleanup, look-project, package-return-native, packages, plan-control, project-picture, project-registry, project-start, project-surface, record, tools, unknown-kinds, vision-build | Passed. |
| Window and terminals | closing, composer, countdown, earlier, links, popup, starting, terminal-controls, terminal-size, window-detail, window-join, windows, z-shell | Passed. |
| Visuals and settings | align, cadence, carry, flat, flow, frame, frames, look-settings, models, motion, row, rows, settings-rows, states, subpixel, type, value, words | Passed. |
| Mac fixture | native-board, native-flat, native-menu, popup-native, rows-native | Passed. |
| Guide, speech and cleanup | guide, speech, speech-app, speech-language, story, test-folder, voice | Passed. |
| Pointer targets | native-pointer | Passed through the native-flat driver with `--pointers`. |
| Mac animation | prism-native | End frames passed. Elapsed playback and popup exit timing were skipped on the locked display. |
| Physical writing-button samples | native-orb | Eleven samples passed while the Mac was awake. The locked-display repeat failed its display prerequisite. |
| Physical compositor measurement | cost | Blocked by the sleeping or locked display. |
