The default sandbox refused local sockets. The full Rust suites passed with Unix and loopback sockets enabled in the approved test environment.

## Built

Removing `.tasktap/project` now leaves it absent. An outside `tasktap project read` exits 78 with “Run it from …”, while the device’s Record still shows what was removed.

The package pane and Build table now send only the project, package and attempt. The launcher reads **Builds packages** from Settings. The device request, generated `core/proto/protocol.ts`, protocol sample and user guide match both controls.

## Learned

1. **A read recreated the deleted plan.** The plan review added observation to Record reads in `67ccff27` and shared the checkout-reading path with the watcher in `bfda7088`. The observer still wrote outside-removal receipts into the project. Once it recreated the folder, the outside CLI found a plan and exited 0. The regression test now explicitly reads Record on both sides of deletion. Outside receipts use the device’s first-draft folder when the plan is absent. Record confirms an outside change on a second reading so it can see a recursive deletion finish. A pending receipt can create the Record directory only while its parent plan exists.
2. **The restart fixture had no plan.** Commit `67ccff27` deliberately kept ordinary runs in an empty project on the device until the first plan write. The fixture therefore had no portable Record to rename. The restart test now begins with a saved Purpose. It still takes Record offline, restarts mid-turn, verifies that nothing relaunches, and recovers both attempts after a retry. The first-run browser check had the same outdated assumption. It now verifies the running receipt while the folder is empty and the identical portable receipt after Take.

## Turned

I compared both review diffs from `7c59eb49`. The five automatically merged files yielded no further lost repair.

| File | Repairs checked together |
| --- | --- |
| `plan.rs` | Writes retain journal recovery and revision checks. Reads emit one JSON line per proposal. Removing the last plan file clears only Tasktap’s instructions from `AGENTS.md`. |
| `plan/board.rs` | Grouped transfers preserve placement and order. Scoped reads and challenges include attached descendants and concise drawing descriptions. A stroke-only edit still changes the review fingerprint, and the frozen file keeps every stroke. |
| `store.rs` | Migration 14 and the retry history for each attempt coexist with paginated package messages. A board read still succeeds when the messages exceed one reply. |
| `roles/project.rs`, `effects.rs` | The plan review made no edits in either file. Agent reads retain scoped plan text and paginated stage facts. Challengers receive the ordered frozen reading and enabled Behaviour rules. |

The device accepts older windows’ extra worker fields and ignores them. Existing stored jobs keep the agent and model assigned at launch.

## Waits

No join work remains. Cargo left 25 opt-in core tests ignored.

## Stand-ins

None added. Integration checks used the repository’s fixture agents and temporary homes.

## Done when

| Check | Result |
| --- | --- |
| `cargo test --no-fail-fast` in `core` and `core/proto` | Core passed 577 with 25 ignored. Protocol passed 31. Zero failures. |
| Repeat the deletion and checkout checks | All 30 `project_plan` tests passed in each of three further runs. |
| `cargo test` in `host` | 70 passed with the bundled core and speech helper. |
| Rust formatting and Clippy | `cargo fmt --all --check` and all-target Clippy with `-D warnings` passed for the core workspace and host. |
| Window and guide | `npm run check` passed type checking and all 88 tests. The production build and all 8 guide checks passed. |
| Browser checks | Package pane, Build table, project start and Record passed in Chromium and WebKit. The surface screenshot run completed. |
| Close the branch | Changes committed locally on `build/join-plan-2`. Working tree clean. Both requested target directories removed. |
