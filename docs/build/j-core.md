The default sandbox refused local sockets. The full Rust suites and native smoke ran in the approved local test environment with disposable Align52 data and agent homes.

## Built

| Item | Fault, repair and regression |
| --- | --- |
| 1 | A private temporary directory gave a writer its own lock. The CLI and core now lock the same canonical project. A two-process test uses different temporary directories and verifies that only one writer enters. |
| 2 | Agree could parse one binding and overwrite a newer one. Registry writers compare the bytes they parsed. The interleaved mapping test preserves the newer binding. |
| 3 | A standalone Codex shell could print a receipt without a recipient. It now exits with recovery instructions. An authenticated hook can queue a return for its own task. Direct calls say “delivered” after the core accepts them. Fixture sessions returned a pointer, a package report and a challenge point through credential-free shells. |
| 4 | A missing filename could become a note. The CLI retains shorthand and adds explicit `pin --file` and `pin --text`. The CLI regression rejects a missing file and distinguishes the same spelling as text and as an existing picture. Help and the command guide cover both forms. |
| 5 | An abandoned upload appeared in the project, and a Git pull could hide local work. Uploads stay private until an accepted reference exists. Undo retains the file. Private drafts and completed Record entries follow their originating branch. Tests cover an abandoned upload, a refused standalone file pin before retry, Undo, branch switches and a populated plan arriving from Git. |
| 6 | A rename could lose an outside save or its directory entry. The writer syncs new files and Unix parent directories, checks the displaced bytes and retains competing saves. Tests inject an editor write after the final comparison and interrupt publication on either side of its receipt. |
| 7 | Undo trusted a window-supplied inverse and there was no Redo. The core now records both operations, issues single-use action IDs and rejects stale history. Tests paste and cut groups, reverse actions in both directions and replace a pin with an identical new pin. |
| 8 | A settled challenge could never be corrected. A person can replace its answer or reopen it using the resolution they observed. The stale-answer test verifies conflict, correction and reopening. |
| 9 | Saving Behaviour in one window overwrote edits from another. The core merges supplied fields and can compare the observed sentence list. Two-window tests preserve independent choices and reject a stale sentence edit. |
| 10 | Keep could commit and then describe a cleanup failure only in prose. The outcome now distinguishes a remaining copy, a changed checkout, another branch and a copy in use. Isolated Git tests retry a locked worktree and verify where its commit landed. |
| 11 | Restart failure offered installation again. About receives the failed operation and installed version, and can retry the launch alone. Host state tests reject a second install or restart. Immediate core retirement also checks the confirmed set of terminals. A real terminal replacement at the same count invalidates confirmation. |
| 12 | A large package conversation could prevent the board from loading. Summary pages contain runs, checks and message counts. Conversations page separately. Tests exceed a protocol frame and add a message between summary pages. Vision’s Go back also restores just the named line and its previous agreement, verified against an unrelated edit. |
| 13 | Agent startup, permission, speech, update, notification and opener failures now name the action or target. OS opener details travel separately from the short refusal. Host and CLI tests exercise missing programs, refused paths, speech failures and the Windows tray. Wording and row checks cover named controls and accessible full values. |
| 14 | Provider windows and challenges now use singular and plural correctly. Registry review failures name the part and its recovery action. Count tests cover zero, one and two. |
| 15 | The native menu now reads shortcut labels directly from the same command table as the window. Shortcut tests retain the Mac and Windows bindings. |
| 16 | The package reader, writer, worker brief and repository plan use **Left out**, **Already settled** and **Reuse**. Worker reports accept both departure headings. Behaviour uses **Do the task**, **Do the task and leave a note** and **Show the plan first**. Package round trips and existing-data tests preserve personal sentences, enabled states and stored choice values. |

## Changed calls

- `plan.board_edit` returns `{rev, action_id}`. `plan.board_history {project_id, action_id, direction}` takes `undo` or `redo` and returns the next action ID with its revision.
- `challenge.revise {project_id, part, point, expected, resolution}` and `plan.restore {project_id, at, change_rev, if_rev}` return `{rev}`.
- `settings.behaviour {set?}` accepts any combination of `unclear`, `send_off`, `departure` and `sentences`, with optional `expected_sentences`. It returns the saved settings.
- `thought.settle` exposes `kept_copy_remains`, `kept_checkout_changed`, `kept_other_branch` and `copy_in_use`.
- `host.update` failures carry `operation`, `why`, `details` and `version`. An installed update can enter `restart_failed`. `host.restart {}` retries that version. `core.status` supplies `terminal_set` for `core.retire {when, expected_terminal_set?}`. Host opener errors can carry optional `details`.
- `package.summary {project_id, cursor}` returns `{runs, checks, choose_reviewer, message_counts, next}`. `package.messages {project_id?, package, after}` returns `{messages, next}`. `package.build {project_id, package, attempt}` uses the worker selected in Settings.

## For the window

Caller locations are relative to `ui/src/`.

- Board history uses `workspace/board.tsx:150`, `workspace/plan-reader.ts:101` and `workspace/connection-edit.ts:107`. Vision and challenges use `workspace/vision.tsx:98` and `workspace/challenges.tsx:89`.
- Packages use `workspace/package-activity.ts:15`, `workspace/package-activity.ts:31` and `workspace/package-messages.tsx:23`. The generated contracts replace the former `workspace/surface-protocol.ts` declarations. Behaviour writes its edited fields at `workspace/behaviour.tsx:51`.
- Keep uses structured codes at `changes.tsx:28`. About reads update status at `workspace/update.tsx:28` and retries restart at line 55. `workspace/core-update.tsx:47` passes the confirmed terminal set. `client.ts:32` uses the generated host update calls and `client.ts:337` retains error details. `workspace/consent.tsx:180` shows speech download recovery from the retained bytes.

## Learned

Equal counts can describe different live terminals. Identical pin contents can belong to different actions. The core now checks the identity the person saw in both cases.

## Turned

Legacy private work without a recorded branch is adopted by the first branch that opens it. New work records its branch immediately. The owner’s package-heading decision takes precedence over the reviews’ compatibility suggestion. Existing Behaviour choices keep their wire values. A package summary page fits one frame and at most 64 entries. The core retains 32 paged snapshots. Ending a worker closes its return route and preserves unconfirmed bytes.

## Waits

Earlier’s time column is a window stylesheet change outside this package’s caller-only UI scope. At `ui/src/workspace/window.css:377`, the fixed 48 px column overflows for “12:14 AM”. Changing its last track to `minmax(48px,max-content)` in the browser reduced overflow from 5.0 px in Chromium and 6.4 px in WebKit to zero at 720 and 1180 px, including 2× density.

## Stand-ins

None in production. Automated agent, updater and speech checks use the repository’s fixtures.

## Done when

- **Core, protocol and host repairs hold.** `cargo test --no-fail-fast` passed 600 core tests, 32 protocol tests and 79 host tests. The core suite had zero failures and 25 tests marked ignored. Protocol generation and committed wire samples matched, including the original bootstrap samples. The full core and protocol workspace also passed on Linux with 629 passed, zero failures and 25 ignored. Its offline container used read-only sources and a copy of the worktree index for the registry test.
- **Build and static checks hold.** Rust formatting and Clippy with warnings denied passed. The core and protocol also passed Clippy for the Windows GNU target. The Windows host type-checked with installer resources disabled. The window type check, all 83 UI tests, the production build and all 11 guide checks passed.
- **Focused interaction checks hold.** Chromium and WebKit passed the joined surface, board history and Settings recovery checks. The row check passed 2,301 measurements with zero named exceptions. The wording check covered 566 Settings rows.
- **The combined smoke criterion does not hold.** The native macOS job passed `ALIGNED=elsewhere host/scripts/smoke.sh`, including relaunch and closing a named project with a running job. Its separate `node scripts/align-check.cjs` job failed in five cases, all from the Earlier time column described under Waits. The display was asleep or locked, so the native fixture skipped capture timing and the page-level microphone prompt.
- **Local delivery holds.** Work is committed on `build/j-core`. The checkout is clean and both target directories have been deleted.

## Not checked

No machine power cut, signed release installation, physical microphone or personal agent sign-in was exercised. Windows installer packaging and native execution were outside this run. Windows runtime evidence for the earlier lifetime repairs is in `faults-core.md`. An outside process can keep writing through a previously opened file descriptor after an atomic exchange. On filesystems without atomic exchange, readers may briefly see the filename absent while Align52 checks the displaced file. Windows’ standard file API does not supply the Unix parent-directory sync used here.
