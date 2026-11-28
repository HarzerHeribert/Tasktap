# Close-up: Vision, Build, packages, challenges, the Record and the plan’s lists, by GPT-6 (Codex)

## Looked at

On every screen I inspected both inventories: **many** at 720 px/default text in Chromium, and **longest** at 360 px/large text in WebKit. I reviewed all **99 contact sheets** covering **940 control entries**, with rest, hover, keyboard focus and held press where applicable. I also inspected all **52 whole-screen WebKit stills**: empty, one and failing at 720 px, and many at 1180 px, all at default text size. The counts beside each screen are for the two inventories combined. [Inventories](/Users/eneas/projects/tapped-work/closeup/4-plan/inventory) and [Whole screens](/Users/eneas/projects/tapped-work/closeup/4-plan/stills)

| Screen | Additional WebKit interactions and coverage limits |
| --- | --- |
| Vision (28 controls) | Opened Purpose, For whom, Done when and Left out individually. Typed, cancelled, saved, used Go back, compared an outside edit, and retried a refused save. Hovered over Vision, Plan and Build with the narrow facts collapsed. Verified the saved text returned after activating Go back from the keyboard. |
| Build (34) | Inspected draft, ready, changed, dependency waiting, building, returned, kept and discarded rows. Pressed Build, observed a pending dispatch and a refusal, opened Result from the table and retried the activity read. |
| List (240) | Sorted Part, Stage, Open, Package and Changed in both directions. Opened the compact sort menu with pointer and keyboard, moved to its last option, selected, reopened and dismissed with Escape. Scrolled to and opened the last row. Switched Board/List and stages, opened the Composer agent menu, typed into the Composer and retried the stage read. |
| Part (263) | Opened all six tool hints, the part and flow row actions, the five creation forms and the Challenge view. Opened Point, Change, Decide and Try. Resized a textarea by dragging, saved, compared an outside edit, expanded and collapsed source, and retried a failed picture. |
| Challenge (50) | Inspected open points, disabled Save answer, Set aside, Answer instead, saved answer, corrected answer, reopened point and an outside resolution change. Pressed Test assumption and Stop, and inspected the 11-second progress state. Opened supplied Holds and Does not hold trial results. The Stop fixture did not return a new worker outcome. Draw answer was visible and activated with pointer and keyboard. The WebKit page stopped answering before the destination could be photographed, including in a separate attempt with the stock fixture. |
| Project details (20) | Opened Look, source, Map code, Show code, Map with agent, Choose part and Review. Expanded populated Open questions and Decided rows and inspected their action keys. Retried a failed code read. |
| Package (50) | Inspected the title, Outcome, Left out, Already settled, Reuse, agreed picture, breadcrumbs, Package actions, and brief keys in draft, ready, changed, waiting, building, kept and discarded states. Dispatched, waited, retried and inspected a running single-package brief. Opened messages, paginated with More messages, collapsed, retried after a refusal, and opened the fresh-eyes Answer field. |
| Package-edit (46) | Opened the name and all four brief fields. Checked multiline and empty required text, disabled Save, Escape, a refused save, and Read current brief after an outside edit. Inspected the new-package form in empty. |
| Package-return (44) | Opened and closed Result, viewed the agreed picture, clicked Discard, cancelled and confirmed on separate runs. Opened Keep on a live session and confirmed Stop and keep. Retried a failed result read. Opened and closed retained results for kept and discarded copies. The native file-opening destination and durable worker settlement were outside the browser fixture. |
| Record (26) | Switched All/Decisions, opened the historical decision at 360 and 720 px, used Back to record, opened a live row destination and loaded Earlier entries. Watched a delayed read and recovery, retried a failed read, and hovered a shortened row. |
| Registry (26) | Opened Map with agent, Choose part and Review, selected a part and a review option, opened and collapsed source, scrolled to the final entry, and retried a refused code read. A fixture handled the selections. The review agent did not run. |
| Draft (28) | Inspected the empty Purpose entry and the proposed draft. Typed multiline text, compared field height at 360 and 720 px, opened the part proposal, chose Change proposal, cancelled, took the draft, and retried a failed plan read. |
| Editor (85) | Opened the board’s inline Purpose editor, emptied and refilled the field, checked disabled Save, cancelled with Escape and retried a failed plan read. Also inspected the full Point, Change, Decide and Try forms from Part, including resize, save and conflict comparison. |

I inspected frame sequences for Vision editing and undo, stage/view switching and sort selection, compact sort opening and dismissal, and Record loading and arrival. The four recordings produced 18 timeline sheets. The delayed reads, given trial results, outside edits and worker transitions used fixture responses. Headless WebKit captured the in-app tool hints. Hovering stage facts and Record rows did not produce a photographable operating-system tooltip. I could not verify the native tooltip text, size or placement visually. [Interaction close-ups](/Users/eneas/projects/tapped-work/closeup/4-plan/interactions) and [film frames](/Users/eneas/projects/tapped-work/closeup/4-plan/frames).

## Findings

### 1. The package breadcrumb cuts the keyboard focus ring into two brackets.

- Where: Package, longest, 360 px, large text, WebKit. Middle breadcrumb, `div > header.part-heading.path-heading > h1 > button:nth-of-type(2)` (#005). The first and third crumbs show the same fault.
- Seen: Only the two vertical sides of the outline are visible around the middle 68.5 × 32 px key. The first crumb shows only its right edge and the last only its left. The neighbouring 28 × 24 px Part key has a complete outline.
- Expected: Each focused breadcrumb should have a continuous outline, including its horizontal edges. UI handbook §1.6 requires visible keyboard feedback.
- Picture: [Middle breadcrumb in focus](/Users/eneas/projects/tapped-work/closeup/4-plan/inventory/package/longest/parts/005-focus.png)
- Kind: fault
- Likely place: `ui/src/workspace/part.tsx` breadcrumb header and the heading overflow rules in `ui/src/workspace/project.css`.

### 2. The top edge of the keyboard focus ring disappears on the three stage keys.

- Where: Vision, longest, 360 px, large text, WebKit. Plan, `div.project-page > header.stage-head > nav.stage-line:nth-of-type(1) > button:nth-of-type(2)` (#005). Also visible on the shared toolbar in Build, List, draft and the board editor.
- Seen: The 31 × 27 px Plan key begins at y=38. Its white outline stops against the upper hairline on both sides, leaving the entire top open. Board on the same toolbar is 24 px high and has a closed ring.
- Expected: Moving keyboard focus between stage and view keys should preserve the complete focus indicator. UI handbook §1.6.
- Picture: [Plan stage in focus](/Users/eneas/projects/tapped-work/closeup/4-plan/inventory/vision/longest/parts/005-focus.png)
- Kind: fault
- Likely place: `.stage-line` in `ui/src/parts.css` and `.stage-head` in `ui/src/workspace/project.css`.

### 3. Reading a changed challenge resolution leaves the previous answer in the active editor.

- Where: Challenge, answered → set aside in another window, 360 px, large text, WebKit. The third point’s settled key is `div.challenge-points > div.challenge-point:nth-of-type(3) > div.challenge-row > button.challenge-result:nth-of-type(2)` (#018 in longest). The refresh key is `.challenge-detail [role=alert] button`.
- Seen: After pressing Read current resolution, the saved line says “Set aside — Wait for the next rehearsal.” The 274 × 43 px Answer field still contains “The conductor gives the final cue.” Save answer is enabled again. The editor was untouched before the outside change.
- Expected: Refresh an untouched editor to the saved reason and the Save reason action. If an unsaved local answer exists, identify the two versions before enabling a write. The neighbouring plan editor explicitly identifies the current wording during a conflict.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/interactions/challenge-stale-360-refreshed.png)
- Kind: fault
- Likely place: `ui/src/workspace/challenges.tsx`, the Read current resolution handler.

### 4. The package label column is four pixels too narrow for “Already settled.”

- Where: Package and package-edit, populated brief, 360 px, large text, WebKit. `div.plan-row.package-brief > div.brief-lines > div.brief-line:nth-of-type(3) > button` (#017 in the package stress inventory).
- Seen: The label uses two lines and measures 38 px high. Its single-line text measures 97.34 px, its column is 94 px, and the value beside it gets 168 px. The other label boxes are 20 px high.
- Expected: Give the longest label at least 98 px at this size and let the adjacent prose wrap. UI handbook §3.3 sizes the column to its longest label.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/interactions/package-changed-agreement-360-label.png)
- Kind: polish
- Likely place: `ui/src/workspace/project.css`, `.brief-line`, and `PackageLines` in `ui/src/workspace/packages.tsx`.

### 5. The compact sort control hides the ordering direction for hidden columns.

- Where: List, longest, 360 px, large text, WebKit. Sort parts, `div > div.part-list > div.compact-sort > button.surface-chip` (#010).
- Seen: Selecting Changed twice reverses the five rows. Cue sheet moves from first to last. Both states show exactly the same 90.7 × 24 px “Changed ⌄” key. The caret opens the menu and stays pointed down. None of the three remaining headers carries an arrow.
- Expected: Expose ascending or descending on the compact control when its column is hidden. At 720 px the Changed header already displays the direction.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/sort-direction.png)
- Kind: fault
- Likely place: `ui/src/workspace/part-list.tsx`, compact `MenuChip` and column header rendering.

### 6. The Record hides the timestamp even after a narrow historical entry is opened.

- Where: Record, many → Decisions → historical decision, 360 and 720 px, large text, WebKit. Opened from `div > section.project-record > section.record-day:nth-of-type(1) > button.record-row:nth-of-type(2)` (#009 in longest). The detail uses `.record-entry .record-tool`.
- Seen: At 360 px the 328 px wide detail jumps from the decision straight to the replaced wording. Widening the same entry restores a 21 px line with the tool, date and time. Both layouts have space below the entry.
- Expected: The narrow summary can drop columns. Its opened detail should show the full metadata, as the wide detail does. UI handbook §3.1 calls for one-interaction access to shortened information.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/record-time.png)
- Kind: fault
- Likely place: `ui/src/workspace/project-record.css`, the 680 px container rule for `.record-tool`, and `ProjectRecordView`.

### 7. Slow package requests show a disabled key without a local loading sign.

- Where: Package, ready → Build and open messages → More messages. WebKit, 720 px/default for Build and 360 px/large for messages. Build is `div.package-browser.single-package > div.package-detail > div.plan-actions:nth-of-type(2) > button.key` (#020 in many). More messages is a transient `section[aria-label="Package messages"] > button:last-child`.
- Seen: After more than two seconds, the 52 × 24 px Build key is dim. The 126 × 24 px More messages key also only dims during its delayed read. Both retain their labels. In the same fixture harness a delayed Record read shows a local loading sign.
- Expected: Show local activity at the pending request after the initial delay, alongside its existing label, per UI rules §7.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/interactions/package-message-retry-360-pending.png)
- Kind: fault
- Likely place: `ui/src/workspace/packages.tsx` (`act`) and `ui/src/workspace/package-messages.tsx` (`busy`).

### 8. A refused package build exposes an “Error:” prefix in the failure sentence.

- Where: Package, ready → refused Build, 720 px, default text, WebKit. Build is `div.package-browser.single-package > div.package-detail > div.plan-actions:nth-of-type(2) > button.key` (#020 in many). The transient notice is `.package-browser > [role=alert]`.
- Seen: The 18 px-high alert reads “Error: The worker could not start.” next to the red mark. The fixture supplied the plain sentence “The worker could not start.” Build becomes available again above it.
- Expected: Render the plain reason once, as the Build table does for the same refused dispatch. UI handbook §2.5 explicitly excludes the Error prefix.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/package-error.png)
- Kind: polish
- Likely place: `ui/src/workspace/packages.tsx`, `act` converts the exception with `String(e)`.

### 9. A changed, buildable brief gives Agree and Build equal primary emphasis.

- Where: Package, many with a changed agreement, 720 px, default text, WebKit. The normal Build key is `div.package-browser.single-package > div.package-detail > div.plan-actions:nth-of-type(2) > button.key` (#020). The changed row contains two `button.key` siblings.
- Seen: The 232 × 24 px Agree to Build the rehearsal timer key and the 52 × 24 px Build key have the same white face, lit edge and type. Only 8 px separates them. One accepts the wording and the other starts a worker.
- Expected: Reserve the white face for one primary action. The other action can remain available as a secondary key. UI handbook §1.5.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/package-actions.png)
- Kind: polish
- Likely place: `ui/src/workspace/packages.tsx`, the changed-agreement and Build buttons inside `canStart`.

### 10. The compact sort menu opens and closes in a single recorded frame interval.

- Where: List, longest, 360 px, large text, WebKit, normal motion. Sort parts, `div > div.part-list > div.compact-sort > button.surface-chip` (#010). Its popup is `.surface-menu[role=menu]`.
- Seen: Arrow Down opens all 128 × 140 px between adjacent frames. Escape removes the entire panel between adjacent frames. The frames during the open hold show the same bounds and opacity. The WebKit recording captured 25 frames/s, giving approximately 40 ms of timing resolution.
- Expected: Menus enter over 220 ms and leave over 140 ms while accepting input immediately. Both movements should be visible across several recorded frames. UI rules §10.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/sort-motion.png)
- Kind: polish
- Likely place: `ui/src/workspace/form.tsx`, `MenuChip` calls `showPopover` and `hidePopover`. See `.surface-menu` in `ui/src/workspace/form.css`.

### 11. Stage and view keys, list headers, Record filters and editable brief values give no pointer feedback.

- Where: Vision, List, Record and Package, longest, 360 px, large text, WebKit. Plan, `div.project-page > header.stage-head > nav.stage-line:nth-of-type(1) > button:nth-of-type(2)` (#005). Further examples are List’s `thead > tr > th:nth-of-type(2) > button` (#012) and Record’s `section.project-record > header.part-heading.path-heading > nav.plan-view-switch > button:nth-of-type(2)` (#006).
- Seen: Rest, hover and held press have identical pixels on the 31 × 27 px Plan key, the 37 × 24 px Stage column header and the 78.5 × 24 px Decisions filter. The List view key and editable Left out value also remain identical in all three frames. The neighbouring Package actions key changes visibly.
- Expected: Give these controls immediate hover and press feedback within their existing bounds. UI rules §10 and handbook §6.2 specify that both gestures answer immediately.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/pointer-feedback.png)
- Kind: polish
- Likely place: `.stage-line` in `ui/src/parts.css`, `.plan-view-switch` and table headers in `ui/src/workspace/part-list.css`, and `.brief-line` in `ui/src/workspace/project.css`.

### 12. A single-package brief drops the Build key without showing that its worker has started.

- Where: Package, many, 360 px, large text, WebKit, ready → refused → successful dispatch → building. The origin is `div.package-browser.single-package > div.package-detail > div.plan-actions:nth-of-type(2) > button.key` (#020 in the package inventory). The running brief is `.package-browser.single-package .package-detail`.
- Seen: The 56 × 24 px Build key disappears on the successful retry. The open brief shows Package actions, the agreed picture and blank space, with no local state or worker mark. The Build table’s 34 px-high row explicitly says “Building, 14 min” for a running package.
- Expected: Show the working state at the place where the person launched the package. The Build table already has suitable wording. UI rules’ Working entry and handbook §7 call for a working mark at the place of work.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/package-working.png)
- Kind: fault
- Likely place: `ui/src/workspace/packages.tsx`, the `canStart` guard and the Packages navigation condition `elements.length > 1 || run?.result`.

### 13. Result remains clickable on settled packages when expanding it reveals nothing.

- Where: Package-return, many with a kept or discarded run and its retained result, 360 px, large text, WebKit. Result, `div.package-browser.single-package > div.package-detail > section > button.btn` (#015 in longest).
- Seen: Pressing the 64 × 24 px Result key and pressing it again produces pixel-identical 274 × 451 px result sections in both settled states. The summary and picture are already visible. This result has no reversible changes or additional details to expose. On a pending return the same key reveals Discard and Open.
- Expected: Render the disclosure when opening it reveals details or an action. When the whole result is already visible, leave the visible result in place without an empty step. UI handbook §1.1.
- Picture: [Close-up](/Users/eneas/projects/tapped-work/closeup/4-plan/evidence/settled-result.png)
- Kind: fault
- Likely place: `ui/src/workspace/package-result.tsx`, the unconditional Result button and the conditional actions below it.

## Clean

- **Vision and draft.** The four line editors held their label and field alignment with multiline text. The draft field reflowed after moving from 360 to 720 px. Save, cancel and restore exposed the expected wording in the completed fixture changes.
- **List and Build.** The last list row remained reachable and opened the matching part. The compact sort menu stayed inside the narrow window, showed the keyboard-focused option, and returned focus to the origin on Escape. Wide sort headers showed direction. The Build table kept dependency, running and returned states readable when columns dropped.
- **Part, Project details and Registry.** All six illustrated tool hints fit the narrow pane. The action rows for questions and decisions, the source excerpt, and the open Choose part, Review and Map with agent menus remained legible and within the viewport.
- **Challenge and editor.** Answer, Set aside, correct and reopen had distinguishable settled states. The trial results and the 11-second Stop row fit. The plan editor’s outside-edit comparison showed the saved wording, and resizing the field kept its actions reachable.
- **Package and Record.** The returned picture and summary remained legible in the narrow layout. Discard copy and Stop and keep had distinct destructive keys beside Cancel. The next message page appended, the last historical Record row was reachable, and the delayed Record read showed a local loading state.
