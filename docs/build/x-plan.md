# Vision, Build, packages, challenges, the Record and plan lists

## Built

All 13 findings were reproduced and repaired. The links compare the same control before and after the change. Source filenames below are relative to `ui/src/workspace/`.

| Finding | Result | What changed | Files | Pictures |
| --- | --- | --- | --- | --- |
| 1 | Repaired | Each package breadcrumb keeps a complete keyboard focus ring, including when its name is shortened. | `project.css` | [Focus](../../output/rebuild/x-plan-sheet-1.jpg) |
| 2 | Repaired | Vision, Plan and Build keep all four edges of their focus rings. The same rule protects controls against the edges of plan steps and table cells. | `project.css` | [Focus](../../output/rebuild/x-plan-sheet-1.jpg) |
| 3 | Repaired | Read current resolution loads both the saved wording and its Answer or Reason field. With a local draft, Compare edits shows the saved wording above the draft before Save becomes available. | `challenges.tsx` | [Challenge](../../output/rebuild/x-plan-sheet-2.jpg) |
| 4 | Repaired | The longest brief label sets the column width in both the brief and its editor. “Already settled” fits on one line at large text. The value wraps alongside it. | `project.css` | [Brief](../../output/rebuild/x-plan-sheet-1.jpg) |
| 5 | Repaired | The compact List sort key shows the selected column and order arrow, including when the column is hidden. Its accessible name gives the direction. | `part-list.tsx`, `form.tsx` | [Sort](../../output/rebuild/x-plan-sheet-3.jpg) |
| 6 | Repaired | Opening a historical Record entry reveals its tool, date and time at every width. | `project-record.tsx`, `project-record.css` | [Record](../../output/rebuild/x-plan-sheet-2.jpg) |
| 7 | Repaired | A slow Build or More messages request shows activity on the key that started it. The label stays visible and the mark clears on completion or refusal. | `packages.tsx`, `build-table.tsx`, `package-messages.tsx`, `package-result.tsx`, `project.css` | [Pending requests](../../output/rebuild/x-plan-sheet-5.jpg) |
| 8 | Repaired | A refused package action displays the worker’s reason once. Build becomes available for a retry. | `packages.tsx` | [Refusal](../../output/rebuild/x-plan-sheet-5.jpg) |
| 9 | Repaired | Agree is the single white key on a changed, buildable brief. Build stays available as a secondary action and becomes white after agreement. | `packages.tsx`, `project.css` | [Agreement](../../output/rebuild/x-plan-sheet-5.jpg) |
| 10 | Repaired | The shared choice menu opens over 220 ms and closes over 140 ms. Keyboard input works immediately. Escape returns focus, and reduced motion makes both transitions immediate. | `form.tsx`, `settings.tsx` | [Menu frames](../../output/rebuild/x-plan-sheet-3.jpg) |
| 11 | Repaired | Stage and view keys, list headers, Record filters and editable brief values visibly respond to hover and held press within their existing bounds. Related plan rows and menu choices use the same feedback. | `project.css`, `form.css` | [Pointer states](../../output/rebuild/x-plan-sheet-4.jpg) |
| 12 | Repaired | Starting a worker from a single-package brief shows the worker’s mark and Building at the launch site. The brief and Build table use the same elapsed-time wording. | `packages.tsx`, `build-table.tsx`, `project.css` | [Running brief](../../output/rebuild/x-plan-sheet-5.jpg) |
| 13 | Repaired | A settled package keeps its report and agreed picture visible. Result appears when it can reveal an action, including a valid undo after Keep. A single returned package shows its name and state as a heading. | `package-result.tsx`, `packages.tsx`, `project.css` | [Kept and discarded](../../output/rebuild/x-plan-sheet-6.jpg) |

The [user guide](../../site/docs/index.html) now describes challenge refresh and comparison, sorting, historical timestamps, package agreement, worker activity and return actions.

## Learned

The narrow Record lost its timestamp because the rule for summary rows also matched the opened entry. A package report can outlive the worker’s copy. The Result disclosure now uses the same checks as the actions it reveals.

## Turned

Focused breadcrumbs shorten their own text. Keys flush with a clipping edge draw the ring inside the key. The compact sort keeps its menu caret and uses the wide header’s separate arrow for direction. A settled result keeps an undo only while the corresponding plan change can still be reversed. The shared menu gives a pointer-pressed option focus on mouse-down so WebKit delivers the completed click to that option.

## Waits

None of the 13 findings remain open.

## Stand-ins

No product stand-ins were added. Browser fixtures supplied delayed replies, refusals and edits from a second window. The native return check used the repository’s scripted worker in a temporary home and kept its SVG in a disposable Git project.

## Done when

- **Findings and pictures hold.** Before and after capture produced 1,188 close-ups across Chromium and WebKit at 360, 720 and 1180 px with small, default and large text. The compact menu was photographed at 360 px, where it is offered. Six comparison JPEGs are linked above. The largest is 109,021 bytes.
- **Builds and tests hold.** `(cd ui && npm run check && npm run build)` passed, including 83 UI tests. The core workspace passed 632 tests with 25 ignored. All 79 host tests and all 11 guide checks passed.
- **Window and screen checks hold.** The `align`, `type`, `row`, `flat`, `words` and `value` checks passed. `window-join-check.cjs` passed in Chromium and with `--webkit`. Its new assertions measure focus geometry, pointer states, menu timing and input, conflict handling, local activity, primary actions and result availability. Vision/Build, list rows, challenges, Record, packages, joined project routes and the Settings controls that share the menu passed in both engines. The project review also passed its 3,002-line diff case in both engines. `package-return-native-check.cjs` verified the return through Keep.
- **Handoff holds.** The work is committed locally on `build/x-plan`. The working tree is clean, the state inventory has no diff, and `core/target` and `host/target` have been removed.
