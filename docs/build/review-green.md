# Green review, 3 December 2026

Branch `build/rv-green`, joined base `475885f2`. Each browser invocation had its own exit status and deadline. All page checks used the same fixture executable, an isolated home, and one browser at a time.

## Product repairs

- WebKit discarded the inline space at the soft wrap between two animated title words when reading rendered text. The title faces preserve the separator with `white-space: pre-wrap` and allow text selection within the draggable card. The same-page check exercises the accessible button name and the text a selection copies.
- The Project composer sits beside the picture wrapper. Its slash shortcut now finds the field in its pane, including the standalone project window.
- The board defers a resize-driven camera fit to the next animation frame. Its resize observer had caused new board and connection control observations during delivery.
- A board-only import of Preact’s React compatibility module remapped every text field’s native change event to input. Settings saved each prefix of a typed agent command before rejecting its final form. The card now compares its incoming props in Preact’s native `shouldComponentUpdate`. An intermediate hook kept the DOM but still entered two neighbouring card renders during a note drag. Both engines caught it. The original drag assertion requires zero neighbouring renders and zero service messages.
- A terminal pointer received before the first plan read now resolves an attached note to its owning part canvas. The camera also finishes measuring a place the person explicitly requested during an agent’s arrival. On the copied plan, the note otherwise stayed at screen y=1943 in a 770 px viewport. Waiting for the arrival before following the same note put it at y=407. Later agent writes continue to leave the camera alone. The board check verifies the selected note’s contents and the centre of the available room.
- Removed the unused `records` import, formerly used to identify a question’s session agent. Removed `create`, which wrote and selected a new board item. Its last caller was the old drawing completion path, now handled by the drawing history operation.

## Checks rewritten

- Board, flat and surface photographs follow the note and picture counts into their part canvas, move the exact entries back to the project board and verify the resulting placement. A fixture agent reads the note named by its task brief. The 200-object exercise counts visible board objects.
- Connection fixtures read the expanded board at 100%, where wire captions are shown. The wide-barrier case uses a freely placed pin against the barrier so automatic part placement cannot separate the endpoints from the obstruction. The original underpass, route and label assertions still execute. Flat’s child drivers open the plural Decisions and Packages regions and require the sole remaining project breadcrumb on an empty Look page.
- Part view creates the two unread decisions after touring the drawing histories. Visiting the part legitimately acknowledges its existing decisions. The List still has to report exactly two new entries.
- Beside, keys, join-surface, project-registry, project-surface, rules, unknown-kinds and vision-build now use the joined canvas, List switch, part counts, visible card face, path heading or named action. Join-surface still exercises an outside edit and the stale resolution guard.
- Two-drawings asks which animations run in each arrived drawing and its descendants. A tray’s independent entrance had been counted as work in the drawing. The motion source check accepts the approved finite transitions only on their declared selectors, inside the OS and application motion guards.
- In an intermediate full run, tools observed five animation starts in Chromium and all six in WebKit. Opening the picture’s part unmounted its tray between the sign entering the DOM and Chromium dispatching `animationstart`. The driver now waits for that event before navigating. The exact ordered six-event assertion remains.
- Closing uses the platform’s button-navigation chord. Links serves the fixture’s localhost preview. Speech and voice use their existing synthetic oscillator without asking WebKit for an unsupported permission override.
- The value check now reads named spacing and timing values from the existing token sheet. The original measurements, transition durations and source gate are preserved.
- Drivers with hard-coded engines or internal two-engine loops accept an explicit engine. Each invocation has a separate verdict. Defaults remain available to CI.

## Removed as a look

- Depth scanned the board plane for literal shadow layers, filters and backdrop filters. That rejected the approved writer marks; the scan measured how they were painted.
- Part-view subtracted screenshots with and without board dots, then counted and measured the spread of differing pixels. Its keyboard, drawing-history, touch, opening and camera checks still run.
- Connection arrangements compared an SVG elbow’s radius against fixed board-unit limits. The approved zoom rule keeps the radius in screen units, subject to the room on short runs. Tangency, endpoint, label clearance, routing and topology checks remain.

## Photographs

The [2× photographs and comparison sheet](../../../shots/review-1203/built/green/) show the owner’s copied plan in Chromium and WebKit. Both title faces break between “Workspace” and “window”, like proposal 18. The arrow and ice edge appear because the photographed part is selected. Its real counts and images follow the copied plan. The near-face description wraps one word earlier in WebKit. The title’s rendered text, selected text and accessible name agree in both engines at 100% and 40%. The additional state photographs show a freshly added fixture note centred in the Workspace window part and the start-command refusal in Settings on this temporary copy. Proposal 1 supplied the selected-state reference. The shortcut and refusal are behaviour changes with no separate sketch.

## Verification

The first run produced 71 passes, 43 failures and two timeouts. For each engine column, the command was `node scripts/<name>-check.cjs --chromium` or `node scripts/<name>-check.cjs --webkit`. Board and settings-rows also received their temporary photographs directory as the first positional argument. The final per-invocation limits were 10 minutes for flat and type, seven minutes for settings-rows, look-project, part-canvas, part-view, windows, words, starting and late-cleanup, and three minutes otherwise. The runner waited for each process to exit before launching the next.

| Check | Initial Chromium | Initial WebKit | Final Chromium | Final WebKit | First initial failure |
| --- | ---: | ---: | ---: | ---: | --- |
| arrivals | 0 | 0 | 0 | 0 | — |
| beside | 1 | 1 | 0 | 0 | Opening beside selected the latest entry while the assertion expected only the part. |
| board | 1 | 1 | 0 | 0 | A saved note appeared inside its part. The check waited for a dock row under the part card. |
| board-hands | 0 | 0 | 0 | 0 | — |
| challenge | 0 | 0 | 0 | 0 | — |
| closing | 0 | 1 | 0 | 0 | Tab skipped sidebar buttons under the macOS WebKit keyboard preference. |
| composer | 1 | 1 | 0 | 0 | Pressing / left the project composer unfocused. |
| connection | 1 | 1 | 0 | 0 | Diagonal elbow outside 8–12 board units. Chromium measured 5.94, WebKit measured 12.38 and 4.05. |
| countdown | 0 | 0 | 0 | 0 | — |
| depth | 1 | 1 | 0 | 0 | Three writer marks had a CSS filter. |
| document | 0 | 0 | 0 | 0 | — |
| earlier | 0 | 0 | 0 | 0 | — |
| flat | 1 | 1 | 0 | 0 | Its board child waited for the retired dock row. |
| frames | 0 | 0 | 0 | 0 | — |
| guide | 0 | 0 | 0 | 0 | — |
| join-surface | 1 | 1 | 0 | 0 | The challenge test waited for the List section toggle on the part’s Canvas. |
| keys | 1 | 1 | 0 | 0 | The check waited for exactly seven canvas boards. |
| late-cleanup | 0 | 0 | 0 | 0 | — |
| links | 0 | 1 | 0 | 0 | The fixture’s localhost preview had no responding server. |
| look-project | 1 | 1 | 0 | 0 | A board resize callback registered more observations during delivery. |
| models | 0 | 0 | 0 | 0 | — |
| motion | 1 | 1 | 0 | 0 | The source gate rejected the finite selection shadow transition. |
| name-reveal | 0 | 0 | 0 | 0 | — |
| one-entry | 0 | 0 | 0 | 0 | — |
| outline | 0 | 0 | 0 | 0 | — |
| packages | 0 | 0 | 0 | 0 | — |
| part-canvas | 0 | 0 | 0 | 0 | — |
| part-view | 1 | 1 | 0 | 0 | Dot screenshot subtraction reported 2,705 changed pixels in Chromium and 471 in WebKit. |
| popup | 0 | 0 | 0 | 0 | — |
| project-picture | 0 | 0 | 0 | 0 | — |
| project-registry | 1 | 1 | 0 | 0 | The details breadcrumb no longer contained the old Board key. |
| project-start | 0 | 0 | 0 | 0 | — |
| project-surface | 1 | 1 | 0 | 0 | Two part-card faces matched the exact Purpose sentence. |
| proof | 0 | 0 | 0 | 0 | — |
| record | 0 | 0 | 0 | 0 | — |
| rows | 0 | 0 | 0 | 0 | — |
| rules | 1 | 1 | 0 | 0 | The carried selection returned to its canvas. The test looked for the root Rules button. |
| same-page | 0 | 1 | 0 | 0 | WebKit returned Workspacewindow from the wrapped title. |
| settings-rows | 1 | 1 | 0 | 0 | Rejecting --resume persisted a partially typed start command. |
| speech | 0 | 1 | 0 | 0 | Playwright WebKit rejected its microphone permission override. |
| starting | 0 | 0 | 0 | 0 | — |
| statistics | 0 | 0 | 0 | 0 | — |
| story | 0 | 0 | 0 | 0 | — |
| terminal-controls | 0 | 0 | 0 | 0 | — |
| terminal-size | 0 | 0 | 0 | 0 | — |
| test-folder | 0 | 0 | 0 | 0 | — |
| tools | 0 | 0 | 0 | 0 | — |
| two-drawings | 1 | 1 | 0 | 0 | One running animation was counted after the lane drawing had arrived. |
| type | 124 | 124 | 0 | 0 | The 150-second limit expired before the typography matrix returned a verdict. |
| unknown-kinds | 1 | 1 | 0 | 0 | Both zoom faces matched the same unfamiliar document’s sentence. |
| value | 1 | 1 | 0 | 0 | The source gate found a literal 180 ms selection transition. |
| vision-build | 1 | 1 | 0 | 0 | The navigation check waited for the former Project path label. |
| voice | 0 | 1 | 0 | 0 | Playwright WebKit rejected its microphone permission override. |
| window-detail | 0 | 0 | 0 | 0 | — |
| window-join | 0 | 0 | 0 | 0 | — |
| windows | 0 | 0 | 0 | 0 | — |
| words | 0 | 0 | 0 | 0 | — |
| z-shell | 0 | 0 | 0 | 0 | — |

The final run completed on 4 December. All 58 rows exited 0 in each engine, with 116 consecutive successful invocations. The preceding complete run returned 115 passes and the Chromium picture-event race described above.

| Other verification | Exit | Result |
| --- | ---: | --- |
| In `core`, `cargo build --features fixtures` | 0 | Built the fixture service once and reused it throughout. |
| In `ui`, `npm run check`, `npm test`, `npm run build` | 0 each | TypeScript passed. Each unit run passed 139 tests. |
| `node --check` for all 40 changed JavaScript files | 0 each | Includes the engine selector and the immediate child drivers. |
| `ruby scripts/workflows-test.rb` | 0 | 13 runs and 409 assertions. |
| In `core`, `cargo test --workspace --no-fail-fast` | 0 | 721 passed, 26 marked ignored by the suite. |
| In `host`, `cargo test` | 0 | All 56 passed, including live-terminal upgrade and retirement. |
| `python3 scripts/build-site.py` | 0 | Prepared local static inputs for story. |
| Copied-plan photographs using `scripts/same-page-look.cjs` with temporary capture instrumentation | 0 | Both engines at device scale 2. |
| `git diff --cached --check` | 0 | Staged patch passed the whitespace check. |

## Scope and other observations

All 70 matching filenames were inventoried. The 58 table rows include 55 browser drivers and three engine-independent checks (`guide`, `test-folder`, `value`) invoked under both flags. The following twelve have no Chromium/WebKit page mode.

| Outside the browser table | What the check actually drives |
| --- | --- |
| `cost` | Native app processes, process memory, idle wakeups and the compositor |
| `native-board`, `native-menu`, `native-orb`, `native-pointer`, `native-status`, `package-return-native`, `popup-native`, `rows-native` | The macOS host, its WKWebView or AppKit controls |
| `speech-app`, `speech-language` | The native speech app/helper and local speech model |
| `usage-real` | The owner’s actual agent history and an independent usage reader |

**Unproven.** Those native, device and real-account checks are unverified here. Every browser failure observed in this round has a documented cause. The typography check’s first two 150-second runs timed out during their full multi-size traversal. They have individual 600-second deadlines in the final table. Initial host setup exposed a missing sidecar, then an unstamped development core: the upgrade test correctly declined to retire a version without a build identity. The host test used the bundled binary whose build stamp matches this checkout’s source fingerprint. The fixture service was built once. Vite issued its existing chunk-size advisory and the service reported its existing live-watch limit during large-board exercises.

### Changed files outside `ui/src/workspace/board.tsx`

- Product changes in `ui/src/workspace/arrivals.ts`, `board-view.ts`, `project.tsx`, `part-glance.css` and `part-card.tsx` cover camera scheduling, composer focus, title selection and shared durations. `ui/src/tokens.css`, `workspace/board-hands.tsx`, `board.css`, `document.css`, `document.tsx`, `part-list.css`, `project-rules.css` and `statistics.css` name existing numeric values for the unchanged value gate.
- Under `scripts/`, the changed browser assertions and their immediate drivers are `beside-check`, `board-check`, `board-story`, `closing-check`, `connection-arrangements`, `connection-check`, `depth-check`, `flat-check`, `join-surface-check`, `keys-check`, `links-check`, `motion-check`, `outline-check`, `part-view-check`, `project-registry-check`, `project-surface-check`, `rules-check`, `same-page-check`, `speech-check`, `surface-matrix`, `surface-shots`, `tools-check`, `two-drawings-check`, `unknown-kinds-check`, `vision-build-check` and `voice-check` (all `.cjs`).
- Explicit engine selection also touches `check-engines`, `composer-check`, `earlier-check`, `frames-check`, `late-cleanup-check`, `look-project-check`, `record-check`, `rows-check`, `settings-rows-check`, `starting-check`, `terminal-size-check`, `verify-pages`, `windows-check` and `z-shell-check` (all `.cjs`).

## Cleanup and commit

Removed both Rust target directories and the worktree’s temporary sidecars. Final `df -h /System/Volumes/Data` output follows.

```text
Filesystem      Size    Used   Avail Capacity iused ifree %iused  Mounted on
/dev/disk3s5   926Gi   816Gi    74Gi    92%    9.4M  780M    1%   /System/Volumes/Data
```

The [final commit hash](../../../shots/review-1203/built/green/commit.txt) also resolves with `git log -1 --format=%H --diff-filter=A -- docs/build/review-green.md`.
