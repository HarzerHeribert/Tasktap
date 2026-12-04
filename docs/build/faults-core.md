# Core lifetime, updates and data folders

All four reported faults are repaired on `build/f-core`. The full macOS smoke check still has an unresolved capture-motion failure.

## Built

1. **A crashed core’s terminals stop before they appear as Lost.** The macOS replay of the reviewer’s test saw a hang-up-resistant child write into the project after the replacement reported Lost. A Unix cleanup process now owns each terminal, waits for the core’s control pipe to close, and ends the terminal’s process groups. The replacement waits for cleanup before opening the store. Windows already enforces the corresponding rule with a kill-on-close Job Object assigned when the child starts.
2. **An older window preserves a newer core.** The socket regression showed a 2.9.0 host asking a compatible 2.10.0 core to retire. Its first request is now a subscription. Both packagers stamp the numeric release version and a source fingerprint. Only a strictly newer host requests idle retirement, and the running core decides when its last terminal ends.
3. **A data move keeps both folders closed.** On macOS a second core started in the old folder while the mover was still rewriting the database in the new one. The Windows code also released its locks before rename. A single lock outside both folders now covers backup, rename, the database transaction and Git repair. A journal beside each folder records the move. After a process dies, Align52 resumes its normal takeover on reopening. A direct move can be completed by repeating the original `align52 move-data --from … --data …` command.
4. **The two unused settings are gone.** The old settings test accepted `show_target=false`, and both placing preferences were writable without a runtime reader. The protocol, defaults, generated TypeScript and fixture writers now omit `route_by` and `show_target`. Existing locations discard those two settings on opening and keep the rest.
5. **Stop and discard releases the worker’s copy.** The native smoke check and a new Rust regression both found the same refusal. Although the terminal had exited, its cleanup process still had the worktree as its working directory. Only the terminal command now starts in the worktree. The host also rejects invalid bootstrap frame lengths and build names that escape the data folder. Additional tests cover concurrent takeovers, nested move destinations, linked partial journals and stale backups.

## Learned

The supervisor inherits the recovery lock when it starts. It keeps the exited session leader waitable until cleanup finishes, which prevents the OS from reusing its process ID during cleanup.

## Turned

- The lock is per user. Unix uses the effective user ID, and Windows uses the access token to locate the account’s profile even when a process has a private `USERPROFILE`.
- Two local fingerprints at the same version have no release order. Unknown or equal ordering leaves a compatible core in service.
- Unix ownership follows the terminal’s session. A program that deliberately leaves the session with `setsid()` has detached itself.
- Four host tests used Ctrl+Shift+U as a free shortcut. Align52 assigns it to Switch Project and terminal on Windows. The fixtures now use Ctrl+Shift+F9.

## Done when

- **Lost terminals can no longer write. Holds.** `a_terminal_reported_lost_cannot_still_write_to_the_project` and `a_crash_ends_a_background_group_before_recovery` passed on macOS, Linux and Windows. `the_core_stays_while_a_terminal_lives_and_retires_after_it` passed on macOS and Linux.
- **Keep newer cores running. Holds.** The macOS host tests checked the first wire request and the incompatible-version case. The macOS and Windows host suites both verified the live terminal survived the update and its core retired after it ended.
- **Keep the move locked through completion. Holds.** `cargo test --test relocate` took both endpoints through interruptions before rename, after rename and after the database commit on all three systems.
- **Existing data folders open without either retired setting. Holds.** The migration passed on macOS and Windows. The 2.0.0 fixture retained its original backup and its other preferences. The generated protocol passed its wire checks and the UI type check.

## Verified where

| Environment | Result |
| --- | --- |
| macOS 27.0.1, ARM64 | `cargo test` passed 577 core and protocol tests, with 25 ignored, and all 76 host tests. Both used four build jobs and the shared target. All 13 move checks in `host/scripts/takeover-check.sh` passed. Core and host Clippy, the five workflow tests, `npm run check` with 88 UI tests, and `npm run build` passed. |
| Linux, ARM64 | The offline container passed all 38 terminal tests, all nine move tests and the Stop and discard regression. |
| Windows 11, ARM64 | Both ARM64 and x64 cores passed nine move tests, two crash tests and the settings migration. All 73 x64 host tests passed on the VM. The test executable was cross-built on the Mac because the VM lacked ARM64 Clang and ran out of space compiling x64. The temporary drive mapping and test files were removed. No software was installed. |

## For the join

- No `ui/src` file refers to either removed setting. The generated `site/app/stage.js` still mentions `route_by` at lines 208–209, 236 and 242–243. Regenerate the embed from the updated `scripts/motion-pages.cjs`.
- At `ui/src/client.ts:227`, `:308` and `:333`, allow bootstrap calls while the workspace waits for a compatible protocol. The connection can then show the versions and live-session count and offer an explicit restart for an older core.
- The full Mac `host/scripts/smoke.sh` reported five failures. Subsequent native runs passed Earlier-result opening, the capture shortcut, Stop and discard, and project-close confirmation. The close fixture now selects Ask and supplies a running job. One intermediate run also missed the page-ready deadline, question pane and clipboard. All three passed in the final scoped run. The outstanding full-suite issue is capture motion. `scripts/flow-check.cjs:122` asks for Home’s band while the capture sheet is open. `ui/src/workspace/light.tsx:121` hides it then, and `scripts/cadence-check.cjs:23` expects frame data. Measure typing in the sheet and the band’s cadence on Home.

## Waits

The incompatible-version screen, generated site embed and capture-motion smoke fixture remain for the join.

## Stand-ins

None in production. Agent, move and lifecycle tests use disposable processes and data folders.

## Not checked

The concurrency tests cover process death with the OS running. They do not simulate a machine power cut. The full core formatting check still reports an existing difference at `core/tests/project_contract.rs:173`. All touched Rust files passed formatting.
