# Three Mac failures in run 46526510629

The first five-Mac run on `rebuild-phase-2` took 22m 46s. Smoke passed in 22m 25s and the Windows core passed in 12m. Mac core, Layout and Board failed. The three failures reproduced locally on the code GitHub tested, `311cd446`. The two window failures depended on the order in which real events arrived. The shell failure occurred during test teardown. [Hosted run and job times](https://github.com/HarzerHeribert/Tasktap/actions/runs/46526510629)

The local repetitions used macOS 27 on Apple silicon, the locked Playwright engines, a disposable home and five concurrent `yes > /dev/null` processes. For the two browser races, the fixture also controlled one arrival. The comparison used the same ordering on the repaired UI.

| Failure | Before | After |
| --- | --- | --- |
| Mac shell state test, 16 test processes at a time | 5 close timeouts in 1,680 runs | 1,680/1,680 passed. Five further runs of the entire 39-test terminal suite passed. |
| WebKit, small text, List, longest state | 6/6 reproduced the native resize error with the registry reply held until the thumbnail refit | 8/8 passed with that ordering. The ordinary Record/Board/List capture batch also passed 15/15. |
| Chromium challenge draw-back | 5/5 timed out when the read-back terminal arrived during the stroke-to-caption interval | 6/6 finished the draw-back with that ordering, plus 5/5 after the final editor adjustment. Five unmodified challenge runs also passed. |

## Mac core waited on a shell that had returned to its prompt

The Mac Test step took 5m 44s. The other 38 cases in this file passed. In `a_shell_says_what_runs_in_it_and_nothing_when_it_waits_for_a_command`, the foreground sleep, interrupted job, background job, stopped job and final return to idle all passed before the panic. At the failing line, `Screen::ended` was waiting for a terminal-close frame. Its helper returned the same boolean for EOF and a socket read timeout. The hosted message “the core went away first” could describe either.

Forty isolated loaded repetitions passed. To reproduce the failure, build `cargo test --manifest-path core/Cargo.toml --test terminals --no-run`, then launch 16 copies of its test executable together, each with the full test name and `--exact --nocapture`. Repeat the batch under CPU load. Logging the read error and terminal bytes on the original code gave errno 35 (`WouldBlock`) after the existing 20-second read deadline. The transcript ended with the following exchange.

```text
$ kill -9 %1 %2
$ wait
$ exit
logout
There are stopped jobs.
$
```

Bash still had a stopped job in its own job table after the OS had killed the processes. It refused the first exit and waited for another command. The repair uses `exec true` after the same idle assertion, then observes the real close frame and checks `RunState::Ended`. The core's process detection and the deadline stay as they were. A future failure in `ended` prints the actual I/O error and the terminal transcript. [Terminal test](../../core/tests/terminals.rs) · [Screen helper](../../core/tests/common/mod.rs)

## WebKit reported a Board card resize on the way to List

The hosted assertion was `list longest` in the small-text picture lane. Its complete page error was `ResizeObserver loop completed with undelivered notifications.` One engine had already validated 645 pictures. The shared log interleaved the engines and asserted after all three widths (360, 720 and 1180 px), so it gives no single failing width or explicit engine tag. With the locked engines and the same Playwright error listener, WebKit emitted that exact native page error. The Chromium comparison did not emit it. Future picture capture failures identify their engine and size in the job log. [Capture assertion](../../scripts/state-pictures.cjs) · [Engine workers](../../scripts/ui-check.sh)

List opens a project on Board and then switches views. The error collector covers that entire page lifetime. Fifteen ordinary loaded WebKit passes over the longest Record/Board/List batch passed on the original code. Instrumenting the observer showed the Board viewport and its six cards on entry. The affected element was the timer card, `[data-board-key="part/timer"]`. Its SVG thumbnail and its “Changed outside Align52” registry row finish independently.

To repeat the ordering, use `fixture('longest', 'list')` with the small text preference and open the project tab at 1280 × 760 in WebKit. Install a context init script before navigation. Hold the genuine `registry.read` fixture reply, delay the timer SVG's `Blob.text()` completion by 90 ms, and release the reply on the first `boardview` event at which the timer image has a nonzero `naturalWidth`. Record observer entries and page errors, wait for the registry row, open List, and capture the three widths. This changes when data arrives. The fixture contents, card rendering, native observer and zero-page-errors assertion are the same.

The ordering can be installed with the following Playwright context hook. Pass that context to the project's `open` helper, then wait for the “Changed outside Align52” row before switching to List.

```js
await context.addInitScript(() => {
  const readText = Blob.prototype.text
  Blob.prototype.text = async function () {
    const svg = await readText.call(this)
    if (svg.includes('Rehearsal timer')) await new Promise(resolve => setTimeout(resolve, 90))
    return svg
  }

  let fixture = window.__projectFixture
  let releaseRegistry
  let released = false
  Object.defineProperty(window, '__projectFixture', {
    configurable: true,
    set(value) { fixture = value },
    get() {
      return async (name, ...args) => {
        const reply = await fixture(name, ...args)
        if (name === 'registry.read' && !released) {
          await new Promise(resolve => { releaseRegistry = resolve })
        }
        return reply
      }
    },
  })
  document.addEventListener('boardview', () => {
    const image = document.querySelector('[data-board-key="part/timer"] img')
    if (releaseRegistry && !released && image?.naturalWidth) {
      released = true
      releaseRegistry()
    }
  }, true)
})
```

| WebKit trace, CSS pixels | Original | Repaired |
| --- | --- | --- |
| Timer card on entry | 172.95 px | 172.95 px |
| Timer thumbnail appears | 256.95 px | 256.95 px |
| Camera refit releases pending registry reply | Inside card resize delivery | In the next animation frame |
| Registry row appears | 275.95 px, native undelivered-notifications error | 275.95 px, no page error |

The card observer used to refit the camera immediately and defer only the measurement. It now coalesces affected cards, refits and measures in the next frame. The viewport still refits an open editor as soon as its pane changes size. A first version deferred that refit too. The full WebKit default-text capture caught the editor outside its pane after a resize. With deferral limited to the card observer, the timer trace passed another eight times and the editor bounds passed five loaded runs through four states at every width. The trace establishes a way to produce the hosted error in the actual window. GitHub did not record individual observer callbacks. The earlier Composer and flow-grid repairs remain in place. [Board card observer](../../ui/src/workspace/board.tsx) · [Board camera](../../ui/src/workspace/board-view.ts) · [Earlier investigation](ci-green.md)

## A late Chromium worker covered the drawing caption

The Board lane reached `scripts/challenge-check.cjs` and timed out after 16,000 ms on `getByLabel('What the sketch shows').fill(...)`. The lane runs Chromium first. It had printed neither a successful challenge check nor the start of the WebKit challenge. The test had already clicked **Draw answer** and drawn on the canvas. [Challenge check](../../scripts/challenge-check.cjs)

Eight ordinary loaded runs on the original UI passed. For the timed reproduction, hold the last fixture reader just before `challenge finish` when its material contains “Draw the elapsed clock.” Give the fixture agent and driver the same absolute marker path in their disposable folder. Immediately after the driver's `mouse.up()`, record its existing count of `.xterm` elements, create the marker, and wait for that count to increase before filling the caption. The real core then starts the read-back worker while Draw is open.

The saved 1280 px layout had the project on the left, with the right half split again between workers and Draw. The drawing pane was too narrow to split, and its worker neighbor was on its left. Worker placement looked only immediately to the right, fell back to the selected pane and activated the arriving terminal there. Draw still existed as a background tab. The caption had zero matching elements and remained hidden for the full timeout.

Placement now prefers the worker pane immediately to the right where present, then reuses another existing worker pane before falling back to the selected pane. On all six timed reruns the read-back terminal appeared, the caption still had one match, and the real agent returned the expected drawing. The layout unit test exercises a rightmost Draw pane and checks both active tabs and the pane count. [Worker placement](../../ui/src/workspace/layout.ts) · [Layout regression](../../ui/src/workspace/layout.test.ts)

## Where each Mac spends its time

The old grouping put up to four lanes on one roughly three-core runner. The picture lane itself starts two engines and each engine opens up to three pages at once. The neighboring Mac jobs have their own VMs. The timing comparison below is for lanes sharing a single job. [Original measurements](ci-fast.md) · [One required check](ci-one-light.md)

| Old group | Earlier desk measurement | First hosted run |
| --- | --- | --- |
| Board | Flat 3m 13s, operations 4m 09s, default pictures 1m 42s, countdown 27s | Flat 13m 38s, operations failed, pictures 9m 12s, countdown 37s |
| Layout | Alignment 4m 22s, Settings 4m 16s, small pictures 1m 52s | Alignment 7m 23s, Settings 7m 46s, small pictures failed |
| Workspace | Workspace 2m 26s, rules 2m 16s, type 3m 24s, large pictures 1m 44s | Workspace 8m 33s, rules 9m 13s, type 7m 04s, pictures 9m 28s |

Default and large captures took over five times their desk times under that grouping. Earlier hosted WebKit captures took roughly 5–6¼ minutes per size. The revised groups let ordinary lanes run two at a time, wait for both to finish, then give both picture engines the whole runner. Type moves to Layout, which can start before Mac core finishes. Countdown follows the default pictures and all fixture launches on Board. The core-only Board selection still omits the pictures.

| Mac slot on a full run | Order within the slot | Expected wall time on a three-core runner |
| --- | --- | --- |
| Public site → Host | Site build and browser checks, then host lint, release build and native tests | Site 1–2m, Host 13–15m. About 14–17m combined. |
| Mac core → Workspace | Core format, Clippy and tests. Then Workspace alongside rules, followed by large pictures alone. | Core 6–8m, Workspace 11–16m. About 17–24m combined. |
| Layout → Mac installer stand-ins | Settings alongside Alignment; Type follows Alignment. Both tracks finish before small pictures. Installer runs after Layout. | Layout 14–20m, installer 1–2m. About 15–22m combined. |
| Board and real-core page checks | Flat alongside board operations, then default pictures, then countdown in each engine | About 17–23m including setup. |
| Smoke | Production and fixture cores, debug app, then real-app smoke | About 21–24m, based on the 22m 25s hosted job. |

These are warm estimates. They allow about 5–8m for each isolated two-engine picture pass and use the old hosted times to bound the competing lanes. A full required-check run around 23–25 minutes is plausible. Cache misses and runner queues can extend it. On main, publication follows the required check. The live Mac installer runs after publication in a separate slot, historically budgeted at ½–2m. The Linux and Windows jobs run independently.

The workflow tests enumerate the dependency graph, find a group of five independent Mac jobs and reject any group of six. They execute the production lane scripts against command recorders and compare the complete command and engine inventory, including the conditional default capture, six picture validators, and failure propagation. Six distinct engine/size pairs each cover 43 screens × 5 states × 3 widths, or 3,870 pictures. The tests now also check picture-wave ordering, the placement of Type and the two final countdown invocations. [Page groups](../../scripts/ci-pages.sh) · [Workflow tests](../../scripts/workflows-test.rb)

## Local verification of the final window and schedule

The Mac core passed the hosted commands `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test --workspace --no-fail-fast`. The UI build, TypeScript check and all 88 unit tests passed. The workflow suite passed 12 tests and 406 assertions. Actionlint passed on the verification and publication workflow.

The page jobs used their production shell entry points and mandatory WebKit. These are local job-body timings with the UI already built. Parts of Board and Layout overlapped on this Mac.

| Job | Elapsed | Final lane results |
| --- | ---: | --- |
| Board | 6m 12s | Flat 198s, board operations 264s, default pictures 81s, countdown 27s. |
| Layout | 8m 43s | Settings 265s, alignment 249s, type 193s, small pictures 80s. |
| Workspace | 3m 04s | Rules 103s, workspace controls 101s, large pictures 81s. |

All six picture passes validated 645 PNGs each. An interim Board replay also hit a Chromium countdown timeout waiting for the new session's ending row at `countdown-check.cjs:171` while additional stress experiments shared this Mac. The hosted countdown had passed. The complete final Board replay passed the same countdown in both engines with its existing deadlines. Its earlier timeout remains a separate observation.

The published demo and photographs were regenerated from the final UI commit. The installer filenames, site build, 17 guide tests, landing page and window-turn checks passed, as did `node scripts/verify-pages.cjs --fresh --stamp`. The branch has only local verification so far. The next hosted run will establish the actual three-core timings and publication status.
