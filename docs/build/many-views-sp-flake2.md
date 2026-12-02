# Many views: five intermittent failures, proven one by one

Branch `build/sp-flake2` (from `build/same-page`, merged again at f098d4bf). Each failure was reproduced and its cause
proven before anything changed; where the app was at fault the app changed, where the check was, the check now waits
for what it asserts. No assertion was loosened.

## The countdown row that never came (`countdown-check`, Chromium)

Three waits of the check gave `page.waitForFunction` an async predicate. This Playwright (1.60) takes the Promise such a
predicate returns as true at once: a predicate that always answers false returned after 9 ms in Chromium and 108 ms in
WebKit. So `run()` never waited for `tail -f` to start and `idleShell()` never waited for the shell to be idle. Under
load the Stop came before zsh had started the command, the service rightly said the shell was idle, and the terminal
ended at once without a countdown. Bisected, sixteen runs each with all cores busy: 7 of 16 passed on b6ed221e (before
the round's terminal change) and 8 of 16 on the merge 614f0375, so the terminal change did not cause it. A service
change made on a wrong reading of the first logs was taken back; the service is unchanged. The check now asks again
until the service names the typed command among what runs (8a2c7226, on main).

## Every other wait on a Promise

A scan of every `waitForFunction` in `scripts/` for an async predicate, `await`, `.then(` or a service call inside it
found two more: `surface-shots.cjs` (the contract kept and read by both reviewers) and `board-hands-check.cjs` (the
copied picture and its name on the clipboard). The other waits take synchronous expressions. Both now ask again until
the answer holds. The board hands check then failed every time in Chromium: the picture it pastes, a 1-pixel PNG, has a
data chunk whose check fails, which a page still draws and Chromium's clipboard refuses (“Failed to read or decode
ClipboardItemData”); the old wait had hidden that the picture never reached the clipboard. It now pastes a sound one.
`scripts/workflows-test.rb` refuses any page check that waits on an async predicate (`test_no_page_check_waits_on_a_promise`;
it lists `board-hands-check.cjs` and `surface-shots.cjs` on the old scripts).

## A sentence handed to the Draw pad that went missing (`project-picture-check`, line 315)

The failing run on GitHub shows the pad open, without the sentence the other window handed over. Two ways to lose it
are proven, each by a test that fails on the old code:

- **The pad's store** read the sentence only with the first reading of the pad: a sentence that came while that
  reading was still on its way was dropped (`pad-store.ts`, `load`). Now it is kept and taken once the reading is in,
  when the pad has no sentence of its own. `ui/src/workspace/pad-store.test.ts` holds the first reading back, hands a
  sentence over meanwhile and then answers: on the old store the pad's sentence stays empty.
- **An open pad** never heard of a sentence handed over later: the Draw view reads it only as it opens
  (`model.ts`, `openPad`). Now the hand-over gives it to the pad's store. The picture check clears the open pad's
  sentence and hands a second one over: on the old code it never arrives.

The check's own flow reads the pad once, after the hand-over, even with the first reading held back 2.5 s, so neither
path is proven to be the one that failed on GitHub; both are repaired. A run of the check under load also found it
asserting a settled point's field gone before the service had answered the settling; it now waits for that answer.

## Two hundred roles at once on Windows

On Windows the service listened with one pipe instance at a time: a client that found it taken waited in
`WaitNamedPipeW`, and every waiting client was woken together and raced for the next instance, which existed only once
the core had accepted the last client (`sys.rs`, `Listener::accept`; Microsoft's documentation of `WaitNamedPipe`: a
`CreateFile` after it “can fail … because the instance was … opened by another client”). So a client's wait was bounded
by the whole burst, in no order, where on a Mac the socket's listen queue lets clients in while the core is busy. Now
thirty-two instances listen at once, and the core takes connected ones in turn. The new test
`sys::queue_tests::clients_that_come_at_once_connect_while_the_core_answers_none` connects sixteen clients while the
core accepts none: on the Windows VM it failed 2 of 2 on the old listener and passed 5 of 5 on the new one; on the Mac
it passes as before. The two-hundred-roles test itself did not fail on the VM either way (old 10 of 10 and 20 of 20
with the host loaded; new the same), so the GitHub failure was not reproduced; what is proven is the mechanism that made
one client wait for all the others.

## A slow reader's connection that ended (`records.rs`)

`a_snapshot_larger_than_the_queue_bound_reaches_a_slow_reader_with_every_change_after_it` failed with
`UnexpectedEof` at `tests/records.rs:79` after 60 s. Reproduced four of four with some thirty programs wanting the
Mac's twelve cores: the slow reader received its whole snapshot and every change after it at 55 s, and at 60 s the
tests' watchdog killed the core (“still holds its core after 60s: killing it”) while the second subscription was still
on its way. The service closes a connection only when what is queued for it passes `MAX_QUEUED` in bytes, never for
time, and it closed none. Neither did the round make the snapshot slower: the old service (d9485489) and the new one
take the same time, 5.8 to 6.8 s idle and 9 to 10 s with ten cores busy. The test keeps its 32 MiB and its assertions
and gets a patience of 180 s, which a core that hangs still outlasts.

## Loops

With at most ten self-ending loads beside them (`perl -e 'alarm 240; 1 while 1'`), twenty runs in a row per engine,
the first eight of each with the loads: `countdown-check` 20 and 20, `board-hands-check` 20 and 20, `surface-shots`
20 and 20, `project-picture-check` 20 and 20 after its last change. On the Windows VM (ARM64): the queue test 2 of 2
failing on the old listener and 5 of 5 passing on the new one; two hundred roles at once 10 and 20 (host loaded) of
each passing on the old and the new listener; the whole core suite with format and Clippy, exit 0 (7 min).

## Verification

On the last code commit, merged with `build/same-page` at b45b987d, one after the other: `cd ui && npm run check`
exit 0 and `npm run build` exit 0; `node --check` on every `scripts/*.cjs` exit 0; `ruby scripts/workflows-test.rb`
exit 0; in `core/` `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings` and
`cargo test --workspace --no-fail-fast` exit 0 (3 min); `scripts/ci-pages.sh integration true` with a fresh short
`RUNNER_TEMP` and `CI=true` exit 0 (12 min: flat, board, craft-default and countdown passed). `node scripts/render-site.cjs`
refreshed the demo and `node scripts/verify-pages.cjs --fresh --stamp` passes after the last commit.
