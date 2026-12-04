# Join of the plan and agent reviews

## Built

Merged `build/r-plan` at `83aacc58` into `build/join-plan` from `0308068d`. Both reviews started at `7c59eb49`. All five source conflicts are resolved. The remaining verification is the socket-dependent Rust integration suite.

## Learned

The window sends `package.build` as a device. The CLI sends `package.dispatch` as a session. Both calls and spoken builds now reach the same launcher with the project, package and attempt. The launcher reads the current Builds packages role and its model.

## Turned

| Overlap | Resolution |
| --- | --- |
| Package send-off | Both reviews added key-only dispatch while accepting a second argument. The CLI now takes exactly one key. The session protocol refuses a caller-supplied agent. Behaviour still determines whether the agent can dispatch. When permission is required, only the current Settings confirmation authorizes that attempt. |
| Help | Main supplied the usable report example. The plan review named the worker setting. Help keeps main’s report wording and single-line chime example, plus the exact “Builds packages” label from Settings. Both guides use the same label. |
| Challenge material | The agent review followed descendants and shortened drawing pins. The plan review collected material for many parts together. Scoped reads and challenges now share the attachment lookup. The challenger reads entries in file order, with captions, labels and paths for drawings. Tested uses fingerprints from one pass across the reviewed parts. Every stroke still counts toward the fingerprint and survives in the frozen file. |
| Start brief | One brief combines scoped reads, picture agreement, pin, point, join, the pad pointer and the command to send a ready package to its assigned worker. |
| Reports and Keep | Main’s bounded stdin read rejects malformed or oversized reports before connecting. One parser recognizes both departure headings. The plan review’s picture comparison and Keep logic preserve the distinction between a departure, a picture match and work with no comparison. |
| Files Git merged automatically | The plan writer keeps its recovery journal, revision checks and Record receipts. Agent reads retain one JSON line per proposal and clear Align52’s managed block when the last plan file goes. Store migration 14 and paginated package messages coexist. Both sets of run and project regressions remain. |

The CLI tests now expect exit 64 for an extra argument. The wire test rejects an agent on session dispatch. The permission test refuses an affirmed question naming the fixture worker. A new challenge test covers steps in nonalphabetical file order, a nested decision and a stroke-only edit that produces a short second reading with the updated drawing attached.

## Waits

The sandbox denied the shared Cargo target’s build lock and refused local socket creation. The complete Rust suite still needs a run where its fixture core and mock servers can listen.

## Stand-ins

None added.

## Done when

| Check | Result |
| --- | --- |
| Preserve both reviews’ repairs and tests | Partly verified. The Rust workspace compiled with four jobs in a temporary target. Across the workspace run and the registry check run after staging, 267 tests passed, 326 failed with “Operation not permitted” and 25 were ignored. The passing tests include all 65 core library tests, all 30 protocol tests and both report-help contracts. |
| Verify the window and user guide | Passed. `npm run check` type-checked the window and passed all 88 tests. `npm run build` produced the production window. `node scripts/guide-check.cjs` passed all 8 checks. |
| Check the merge | Passed. `cargo fmt --all --check`, workspace Clippy on all targets with warnings denied, and `git diff --cached --check` passed. `git ls-files -u` was empty before the registry test. |
| Close the branch | The merge and this record share one local merge commit. The checkout has no `core/target` or `host/target` directory. |

## For the window

The package pane and Build table still send `agent` and `local_model` with the device call. Remove both fields from those two callers and the device request together. The launcher already gets both values from Settings.

## For another area

No new items.

## Owner's call

No new decisions.
