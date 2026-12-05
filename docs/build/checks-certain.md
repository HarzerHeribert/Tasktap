# Certain checks and timing telemetry

Checks must not fail because a machine is slower than a hardcoded sampling window or fixed sleep. This document records the principle adopted after `depth-check` failed on a slow GitHub runner by one frame (`520 ms` / 26 frames, five settled frames instead of six), the product and test changes made across the `flat`, `rules`, `board`, and `workspace` lanes, and a full audit of every file in `scripts/`.

## Principle

1. **One source of truth for timing declarations.** Durations, delays, staggers, and easings live once in product CSS tokens (`ui/src/tokens.css`, `ui/src/draw/draw.css`). Checks read them from the running page (`getComputedStyle` or `Animation.effect.getTiming()`) and never repeat timing literals such as `220`, `300`, `4000`, or "6 settled frames".
2. **Explicit START -> END states, awaited by event.** Product code exposes real motion lifecycle states (`data-fold-state`, `data-arrival-state`, `data-arrivals-state`, `data-title-state`, `data-sheet-state`, `data-rise-state`, `data-picture-state`, `data-travel`, `data-ring`, `data-live`, etc.). Checks wait for the end state by DOM/animation event (`MutationObserver`, `transitionrun`, `Animation.finished`), never by a check-local timeout or sampling window. The only wall-clock limit is the lane watchdog in `scripts/ci-pages.sh`.
3. **Driven time for intermediate values.** When a check asserts behaviour mid-flight (monotonic fold opening, camera glide transform, burst stagger, hover linger retention, flow sweep), it drives time via Web Animations (`pause()`, `currentTime`, `finish()`) or Playwright `page.clock` instead of racing frames against the wall clock.
4. **Always measure and record; never fail on speed ratio.** Every converted movement records `measuredMs` (START -> END wall time), `declaredMs` (computed from CSS tokens by an explicit formula), and `ratio = measuredMs / declaredMs`. Each measurement prints one line to stdout and appends JSONL to `ALIGN52_TIMINGS_LOG` (`$RUNNER_TEMP/pages/timings-<lane>.jsonl`). At the end of every lane, `scripts/ci-pages.sh` runs `node scripts/certain.cjs --summary "$ALIGN52_TIMINGS_LOG"` to print the slowest ratios, and `.github/workflows/verify-and-publish.yml` uploads `$RUNNER_TEMP/pages/timings-*.jsonl` with `if: always()`. A slow runner is visible in the telemetry instead of failing a check.

---

## Product changes for certainty

### Hardcoded timing literals moved into CSS tokens

| File | Token | Value | Previous hardcoded location |
| --- | --- | --- | --- |
| `ui/src/tokens.css` | `--t-fold-grace` | `120ms` | `ui/src/workspace/fold.tsx` fallback settle margin (`+ 120`) |
| `ui/src/draw/draw.css` | `--draw-word-step` | `30ms` | `ui/src/workspace/arrivals.ts` per-word title stagger (`WORD_STEP`) |
| `ui/src/draw/draw.css` | `--draw-word-cap` | `600ms` | `ui/src/workspace/arrivals.ts` word stagger cap (`WORD_CAP`) |
| `ui/src/draw/draw.css` | `--draw-arriving` | `1500ms` | `ui/src/workspace/arrivals.ts` arriving state duration |
| `ui/src/draw/draw.css` | `--draw-stagger` | `70ms` | `ui/src/workspace/arrivals.ts` burst arrival stagger |
| `ui/src/draw/draw.css` | `--draw-burst` | `1200ms` | `ui/src/workspace/arrivals.ts` burst total budget |
| `ui/src/draw/draw.css` | `--draw-title-strike` | `1000ms` | `ui/src/workspace/part-canvas.tsx` & `document.tsx` struck title phase |
| `ui/src/draw/draw.css` | `--draw-title-now` | `700ms` | `ui/src/workspace/part-canvas.tsx` & `document.tsx` replacement title phase |
| `ui/src/draw/draw.css` | `--draw-dwell` | `800ms` | `ui/src/workspace/document.tsx` changed-title dwell before strike |
| `ui/src/draw/draw.css` | `--draw-play-step` | `1500ms` | `ui/src/workspace/board.tsx` flow playback step interval (`PLAY_STEP`) |
| `ui/src/tokens.css` (reused) | `--t-settle-short` | `160ms` | `ui/src/workspace/board.tsx` drop-settle duration literal (`160`) |

### Explicit product motion states exposed

| File | Attribute | States | Lifecycle moment |
| --- | --- | --- | --- |
| `ui/src/workspace/fold.tsx` | `data-fold-state` | `closed` \| `opening` \| `open` \| `closing` | Set synchronously on toggle, settled on `grid-template-rows` `transitionend` (or immediately under reduced motion) |
| `ui/src/workspace/arrivals.ts` | `data-arrival-state` | `arriving` \| `settled` \| `leaving` | Set on arriving/leaving elements; cleared to `settled` once their Web Animation / CSS animation finishes |
| `ui/src/workspace/arrivals.ts`, `ui/src/workspace/document.tsx` | `data-arrivals-state` | `idle` \| `arriving` \| `burst` | Container-level state on `.board-plane`, `.part-canvas`, `.project-document`, `.project-outline`, `.project-rules`, `.project-record` |
| `ui/src/workspace/part-canvas.tsx`, `ui/src/workspace/document.tsx` | `data-title-state` | `was` \| `now` (removed at rest) | Set across struck-previous and new-title phases when an agent edits a title or sentence |
| `ui/src/workspace/sheets.tsx` | `data-sheet-state` | `opening` \| `open` \| `closing` | Set when a sheet enters, settles (`Animation.finished`), or leaves |
| `ui/src/workspace/statistics.tsx` | `data-rise-state` | `rising` \| `settled` | Set on usage bars while their `--t-rise` entry animation runs |
| `ui/src/workspace/picture.tsx` | `data-picture-state` | `loading` \| `ready` \| `error` | Set on `FacePicture` so board layout settlement waits for async fixture image decode and `ResizeObserver` `fit()` |

### Shared measurement library (`scripts/certain.cjs`)

- `readTokens(page, names)` — parses CSS `<time>` tokens (`ms` / `s`) from `getComputedStyle(document.documentElement)`.
- `recordTiming({ check, engine, movement, states, measuredMs, declaredMs, formula })` — prints structured stdout telemetry and appends JSONL to `ALIGN52_TIMINGS_LOG`.
- `summarizeLog(file)` / `--summary <file>` — prints lane-end count and slowest ratios.
- `waitState`, `waitGone`, `waitFinite`, `waitAtRest`, `finishMotion`, `nextFrames` — watchdog-bounded (`timeout: 0`) event waits with zero hardcoded durations.
- `waitPlaneSettled(page)` — waits for `[data-picture-state="loading"]`, board `<img>` decodes, active camera/card animations, and two consecutive matching board geometry frames.
- `observeFold`, `observeTravel`, `observeSheet`, `driveAnimationPhase` — observe real START -> END state transitions and record timing telemetry against CSS tokens; `driveAnimationPhase` pauses, samples at exact fractional `currentTime`, and restores `startTime` cleanly.

---

## Inventory summary (all 186 files in `scripts/`)

| Bucket | Count | Meaning |
| --- | ---: | --- |
| Converted lanes (`flat`, `rules`, `board`, `workspace`) | 44 | 28 scripts converted/hardened in this pass + 16 lane scripts already free of wall-clock timing assumptions |
| Other CI / workflow / smoke scripts with wall-clock sites | 21 | Audited below under `(b) convertible`, `(c) genuinely about real time`, or `(d) cannot be made certain` (includes `speech-app-check.cjs`, fixed in Part B) |
| Helper and standalone scripts with wall-clock sites | 58 | Includes `certain.cjs` itself plus manual photography, film, profiling, and native review scripts |
| Other scripts with zero wall-clock sites | 63 | Pure static/unit/fixture/build/sheet scripts with no wall-clock calls |
| **Total files in `scripts/`** | **186** | Every file in `scripts/` is listed by name below |

---

## (a) Converted now — `flat`, `rules`, `board`, and `workspace` lanes (44 files)

### Converted and hardened in this pass (28 scripts)

| Script | Lane | States observed (START -> END) | Tokens / declarations read | Declared formula | Literal timings removed |
| --- | --- | --- | --- | --- | --- |
| `depth-check.cjs` | `workspace` | `data-fold-state`: `closed -> opening -> open`, `open -> closing -> closed`; `data-sheet-state` | `--t-part`, `--t-fold-grace`, `--t-pane-in`, `--t-pane-out` | `--t-part` (fold); `--t-pane-in` / `--t-pane-out` (sheets) | `520 ms` / 26-frame window, 6 settled frames, `waitForTimeout(260/300/450)` |
| `arrivals-check.cjs` | `board` | `data-arrival-state`, `data-arrivals-state`, `data-title-state`, `[data-live]` | `--draw-appear`, `--draw-stroke-in`, `--draw-word-step`, `--draw-word-cap`, `--draw-word-in`, `--draw-title-strike`, `--draw-title-now`, `--draw-leave`, `--draw-stagger`, `--draw-burst`, `--draw-still` | Per-movement exact formulas (e.g. `max(--draw-appear, gap + --draw-stroke-in)`, `min((n-1)*--draw-word-step, --draw-word-cap) + --draw-word-in`, `--draw-title-strike + --draw-title-now`, `min(--draw-stagger*9, --draw-burst - --draw-appear) + --draw-appear`, `--draw-leave`, `--draw-still`) | Every `waitForTimeout` in CI path (`70/100/200/350/500/700/1200/1600/2000`), hardcoded ms bounds (`<= 1200`, `<= 1600`), fixed frame polling (`film`/`filmBoth` remain `--frames` manual-only) |
| `packages-check.cjs` | `board` | `data-travel`, `[data-board-key]`, `waitPlaneSettled` | `--t-card` | `--t-card` via `observeTravel` | All `waitForTimeout` sleeps |
| `same-page-check.cjs` | `board` | `data-picture-state`, `data-travel`, `waitPlaneSettled`, `waitAtRest` | `--t-card` | `--t-card` via `observeTravel` | Fixed post-navigation sleeps and hardcoded `setTimeout` settle waits |
| `proof-check.cjs` | `board` | Proof run clock `0:00 -> 0:01` (`MutationObserver`), `waitAtRest` | `1000 ms` (real 1 s elapsed clock tick) | `1s clock tick` | Hardcoded `waitForTimeout(1300)` and bounded clock poll timeout |
| `tools-check.cjs` | `board` | `[data-sign=arrived]` `::after` `arrived` `Animation.finished`, `waitAtRest` | `--t-arrived` | `--t-arrived` | Hardcoded `waitForTimeout` in CI path and `{ timeout: 6000 }` caps (`--record` film branch remains manual-only) |
| `board-hands-check.cjs` | `board` | `[data-ring]` clear, drop `landing -> landed` animation, core-persisted layout record `paneOf(...)` | `--t-arrived`, `--t-settle-short` | `--t-arrived`, `--t-settle-short` | `wait(400)` layout race, `wait(1800)` ring clear, `125 * 80 ms` and `50 * 80 ms` poll caps (`--record` video branch remains manual-only) |
| `connection-check.cjs` | `board` | Wire release -> core save receipt, `waitPlaneSettled`, `waitAtRest` | Recorded wall latency (`release -> save receipt`) | `release -> save receipt` | Fixed post-edit sleeps, `{ timeout: 10000 }`, `{ timeout: 15000 }` (retains 180-frame informational FPS print; never asserts on FPS) |
| `challenge-check.cjs` | `board` | Core plan/challenge facts via watchdog-bounded `until` | None (service/agent round-trip) | — | `200 * 100 ms` poll cap (retains fixture agent simulated work pauses `600/800 ms` and `--record` beat `1450 ms`) |
| `composer-check.cjs` | `workspace` | `waitAtRest`, `finishMotion`, DOM focus/selection predicates | — | — | All `waitForTimeout` sleeps |
| `rules-check.cjs` | `workspace` | `data-pointed="true"`, `waitAtRest`, `finishMotion` | — | — | All `waitForTimeout` sleeps and `{ timeout: 5000 }` cap |
| `keys-check.cjs` | `workspace` | `waitAtRest`, `finishMotion`, focus/DOM state | — | — | All `waitForTimeout` sleeps |
| `one-entry-check.cjs` | `workspace` | `data-sized` / picture ready, `waitAtRest`, `finishMotion` | — | — | All `waitForTimeout` sleeps |
| `beside-check.cjs` | `workspace` | `window.__ws?.ui.ready`, `waitAtRest`, `finishMotion` | — | — | All `waitForTimeout` sleeps |
| `closing-check.cjs` | `workspace` | `window.__fake.closed`, `data-sheet-state`, `finishMotion` | `--t-pane-in`, `--t-pane-out` | `--t-pane-in` / `--t-pane-out` | All `waitForTimeout` sleeps and fixed close waits |
| `name-reveal-check.cjs` | `workspace` | `!e.opening`, `document.fonts.ready`, `finishMotion`, 2-RAF stable geometry | — | — | Swallowed `10 s` timeout and `waitForTimeout` sleeps |
| `document-check.cjs` | `workspace` | `data-arrived`, `data-title-state` (`was -> now`), `data-sized`, `waitAtRest` | `--draw-still`, `--draw-title-strike`, `--draw-title-now` | `--draw-still`; `--draw-title-strike + --draw-title-now` | All `waitForTimeout` sleeps and fixed title-change waits |
| `look-project-check.cjs` | `workspace` | `.board-zoom[data-shown]` linger (via `page.clock` for retention + real-time telemetry), `waitAtRest`, `finishMotion` | `--t-linger` | `--t-linger` | Fixed linger sleeps, `{ timeout: 1500 }`, `{ timeout: 20000 }` |
| `outline-check.cjs` | `workspace` | `data-travel`, `[data-ring]`, way-back offer (`stands -> gone`), driven-time camera glide | `--t-offer`, `--t-card` | `--t-offer`, `--t-card` | Fixed ring/offer/glide sleeps and `{ timeout: 4000 }` caps |
| `part-canvas-check.cjs` | `workspace` | `data-travel` (with `data-effects="still"` detection), driven-time `diagram-sweep` & `comet`, `waitPlaneSettled` | `--t-card`, `--draw-sweep`, `--draw-comet` | `--t-card` via `observeTravel` | Fixed sweep/travel sleeps and `{ timeout: 4000 }` caps |
| `statistics-check.cjs` | `workspace` | `data-rise-state` (`rising -> settled`), `.stat-now-line[data-at]`, `waitAtRest` | `--t-rise` | `--t-rise` | Fixed rise/update sleeps |
| `two-drawings-check.cjs` | `workspace` | `data-arrivals-state` (`arriving -> settled`), `observeTravel`, `waitPlaneSettled` | `--draw-burst`, `--t-card` | `<= --draw-burst`, `--t-card` | Fixed arrival/settle sleeps |
| `frames-check.cjs` | `rules` | `data-sheet-state` (`opening -> open -> closing -> gone`), `__speech.audio().frames >= rate * 0.15` | `--t-pane-in`, `--t-pane-out` | `--t-pane-in`, `--t-pane-out` | Fixed `300 ms` recording sleep and sheet `waitForTimeout` sleeps |
| `flat-check.cjs` | `flat` | `waitState`, `finishMotion`, 2-RAF paint commit | — | — | All `waitForTimeout` sleeps (retains `Date.now()` elapsed driver log & `ALIGN52_FLAT_DRIVER_TIMEOUT` watchdog) |
| `board-check.cjs` | `flat` | `.board-zoom[data-shown]` gone (`timeout: 0`), `waitPlaneSettled` | — | — | Fixed zoom/settle sleeps and `{ timeout: 30000 }` (retains 180-frame informational FPS log; never asserts on FPS) |
| `surface-shots.cjs` | `flat` | `waitPlaneSettled`, `finishMotion`, `package.activity` kept-state poll | — | — | Fixed animation sleeps |
| `project-surface-check.cjs` | `flat` | Watchdog-bounded `until` for core writes | — | — | `100 * 100 ms` poll cap |
| `project-picture-check.cjs` | `flat` | Media readiness/decode events, `waitAtRest`, `finishMotion` | — | — | Fixed transition sleeps (retains explicit media-load watchdogs, seek/pause video checks, and Chromium out-of-process PDFium iframe 2-RAF settle — see Category `(c)`/`(d)`) |

### Lane scripts already free of wall-clock timing assumptions (16 scripts)

These scripts run in `flat`, `rules`, `board`, or `workspace` and contain either zero wall-clock sites or only 2-RAF paint fences / non-timing subprocess fixtures:

- `flat`: `media-range-check.cjs` (0 hits), `media-canary-check.cjs` (0 hits), `surface-matrix.cjs` (0 hits), `project-start-check.cjs` (only file-handshake waits between the check and its spawned fixture agent inside `45 s` guard; replaceable with a watchdog-bounded poll if desired, listed under `(b)` below).
- `rules`: `value-check.cjs` (0 hits), `motion-check.cjs` (0 hits), `record-check.cjs` (0 hits), `test-folder-check.cjs` (child keep-alive `setInterval` only, to test signal cleanup), `window-join-check.cjs` (2-RAF paint fences only; imports `popup-check.cjs` listed under `(b)`), `ui-check.sh` (runner shell script, 0 hits).
- `board`: `part-view-check.cjs` (2-RAF paint fences only), `part-delivery-shots.cjs` (0 hits), `vision-build-check.cjs` (0 hits).
- `workspace`: `z-shell-check.cjs` (0 hits), `rows-check.cjs` (0 hits), `terminal-controls-check.cjs` (2-RAF paint fences only).

*(Count check: 28 converted/hardened scripts listed in the table above + 16 already-clean lane scripts = 44 scripts in the four target lanes.)*

---

## (b) Convertible — wall-clock sleeps/timeouts that should move to states, events, and tokens

### Other CI / workflow / smoke lanes (12 scripts)

| Script | Lane(s) | Current wall-clock sites | Conversion method |
| --- | --- | --- | --- |
| `earlier-check.cjs` | `behavior` | `waitForTimeout(1200)`, `waitForTimeout(350)`, `{ timeout: 15000 }` | Replace sleeps with `observeSheet` / `waitAtRest` and `{ timeout: 0 }` bounded by lane watchdog |
| `project-registry-check.cjs` | `behavior` | `{ timeout: 120000 }` on `.project-page` text | Use `{ timeout: 0 }` (lane watchdog is `600 s`) |
| `instrument-shots.cjs` | `alignment` | `waitForTimeout(700)` before screenshots | Replace with `document.fonts.ready` + `finishMotion` + `waitAtRest` |
| `windows-check.cjs` | `alignment` | 12 `waitForTimeout(100..300)` calls between window actions | Wait on DOM state changes (`data-sheet-state`, focus, layout pane count) + `finishMotion` |
| `settings-rows-check.cjs` | `settings` | 6 `waitForTimeout(150..400)` calls after Settings switches | Wait on active tab/panel state, `observeSheet`, and `finishMotion` |
| `starting-check.cjs` | `settings` | Custom `Date.now() + ms` poll loop (`50 ms`) | Make poll watchdog-bounded (no check-local ms ceiling) |
| `words-check.cjs` | `settings`, `smoke` | 3 `waitForTimeout(250..450)` calls after opening Settings views | Wait on Settings view selector + `finishMotion` / `waitAtRest` |
| `type-check.cjs` | `type`, `smoke` | `waitForTimeout(500)` after opening each screen | Replace with `document.fonts.ready` + `finishMotion` + `nextFrames(page, 2)` |
| `links-check.cjs` | `smoke` | 7 `waitForTimeout(150..900)` calls around terminal output & modifier hover | Wait for terminal content / link decoration DOM state (`cursor: pointer` / hover target) instead of fixed sleeps |
| `project-start-check.cjs` | `flat` (driver) | `Date.now() + 45000` busy-wait file handshakes & `{ timeout: 120000 }` | Remove `45 s` / `120 s` local caps so the flat driver watchdog (`600 s`) is the sole limit |
| `popup-check.cjs` | helper (`window-join-check.cjs`) | `{ timeout: 10000 }` on session ready; `sleep 0.05` fixture script | Change `waitForFunction` timeout to `{ timeout: 0 }` |
| `speech-check.cjs` | `smoke` | Fixed `waitForTimeout(60..450)` UI waits + `waitForTimeout(2200)` recording holds | Replace UI waits with `waitAtRest`/`observeSheet`; replace recording sleeps with `waitAudioSamples` (`__speech.audio().frames >= rate * minSec`), keeping the audio-clock check under `(c)` |

### Shared helpers & standalone picture/review scripts (48 scripts)

All of these use fixed `waitForTimeout` / `sleep` pauses to let UI transitions or fake-core replies settle before taking screenshots, films, or assertions, and can switch to `scripts/certain.cjs` (`finishMotion`, `waitAtRest`, `waitPlaneSettled`, `observeSheet`, `driveAnimationPhase`) or watchdog-bounded polls:

- **Shared helpers (10):**
  - `app-driver.cjs` (startup/window sleeps `500/600/800 ms`, `15 s` fixture timer -> wait on `ready`/`shown` host events)
  - `board-story.cjs` (human-paced `pause(550/600/650)` between gestures -> event-driven waits in check mode; optional pacing only in `--record`)
  - `connection-story.cjs` (`sleep(pace)` / `sleep(pace * 8)` -> wait on wire/save DOM state when `pace === 0`)
  - `look-settings-states.cjs` (`waitForTimeout(1200)` for `loading` state -> wait on `.loading` / spinner state or pause Web Animations)
  - `motion-pages.cjs` (fake-core simulated delays `lateMs`, `said.ms || 600`, `subMs` -> expose deterministic flush hooks so checks don't race fake-core timers)
  - `native-rail-hover.cjs` (`sleep(200..520)` hover pauses -> wait on tooltip / `[data-shown]` state)
  - `page-microphone.cjs` (`500 ms` `Promise.race` on `ctx.resume()` -> await `ctx.resume()` directly with watchdog)
  - `rebuild-loop.cjs` (`pause(180/400)` and `agentTimeout` poll -> await ready state and let lane watchdog bound the run)
  - `y-join-scenes.cjs` (`sleep(220/500/900)` scene steps -> wait on DOM/session state)
  - `certain.cjs` (measurement helper library itself — uses `performance.now()` and `requestAnimationFrame` solely for telemetry and 2-RAF paint commits, not wall-clock assertions)
- **Standalone browser / screenshot / sheet scripts (20):**
  - `calm-rows-shots.cjs`, `close-up-parts.cjs`, `close-up.cjs`, `depth-shots.cjs`, `flow-shots.cjs`, `join-5-sheets.cjs`, `look-project-pictures.cjs` (2-RAF only), `look-settings.cjs` (2-RAF only), `look-window-keys.cjs`, `look-window.cjs` (2-RAF only), `motion-record.cjs`, `p31-pictures.cjs`, `prism-compare.cjs`, `prism-frames.cjs`, `prism-record.cjs`, `prism-sheets.cjs`, `rules-shots.cjs`, `same-look.cjs`, `same-page-look.cjs`, `state-pictures.cjs` (2-RAF only), `terminal-size-check.cjs`, `welcome-shots.cjs`, `y-board-films.cjs`, `y-board-sheets.cjs` *(24 files; the 4 2-RAF-only picture helpers already have no sleep calls)*.
- **Standalone native-app walkthrough/verification scripts (10):**
  - `challenge-signed-native.cjs`, `join-4-native.cjs`, `linux-status-check.py`, `native-board-check.cjs`, `native-connections.cjs`, `native-first-run.cjs`, `native-project-start.cjs`, `native-status-check.cjs`, `package-return-native-check.cjs`, `popup-native-check.cjs`, `rows-native-check.cjs`, `z-join-workers.cjs`, `z-shell-native.cjs`, `zp-live-native.cjs` *(14 files — replace fixed sleeps with `app.until(...)` DOM/event waits; remove fixed `Date.now() + ms` ceilings in favour of a process watchdog)*.

---

## (c) Genuinely about real time — and how to test them reliably

These checks genuinely test real-time clocks, real audio/media streams, real OS process lifecycles, or real-time video capture:

| Script | Lane(s) | Why it is genuinely about real time | Reliable testing method |
| --- | --- | --- | --- |
| `countdown-check.cjs` | `countdown` | Verifies the real terminal auto-close countdown (`in 1 s`, detached after grace period) against real core processes | Drive the core/UI clock via `fixture.clock` / `page.clock` (or assert the countdown sequence `in 3 s -> in 2 s -> in 1 s -> detached` with `{ timeout: 0 }` and record elapsed vs declared grace duration instead of `timeout: 3000` / `8000` and `waitForTimeout(950)`) |
| `late-cleanup-check.cjs` | `settings` | Verifies that unmounted components clean up timers and do not fire after `--t-offer` (`5000 ms`, currently `waitForTimeout(5100)`) | Install Playwright `page.clock`, read `--t-offer` from CSS tokens, fast-forward past `--t-offer` via `clock.runFor(offerMs + 100)`, and assert zero stale callbacks |
| `speech-app-check.cjs` | `smoke` | Records real WebAudio PCM from the built Mac app's WKWebView through CoreAudio into the real/fixture speech helper | **Fixed in Part B:** `ui/src/speech/record.ts` no longer opens/closes orphaned `AudioContext`s before recording; `speech-app-check.cjs` waits on actual delivered worklet samples (`waitAudioSamples`, `>= 0.18 s` above `Loud`'s `0.10 s` / `3200 B` floor) instead of blind `sleep(1200)` / `sleep(600)`, retries once with a fresh `AudioContext` if the runner's soundless HAL stalls at `0` frames, and fails with full audio-clock diagnostics naming the missing runner precondition if it stays stalled |
| `voice-check.cjs` | `smoke` | Records 16 kHz mono PCM tone via headless Chromium's WebAudio `AudioWorklet` (`waitForTimeout(2200/1500/1200/900)`) | Replace fixed `waitForTimeout` holds with `waitAudioSamples` checking delivered sample count (`__speech.audio().frames >= rate * targetSec`), recording wall vs audio pace |
| `verify-pages.cjs` | `workflow:verify-and-publish`, `workflow:release` | Tests the published static site: WebGL2 top-bar morph canvas (`#markfx`), `#plan` auto-play walkthrough, and reduced-motion / no-WebGL fallbacks | Replace `{ timeout: 6000/8000 }` and `waitForTimeout(250..2400)` with explicit state attributes from the site script (`data-morph-state`, `data-plan-step`) or `page.clock` for `#plan` autoplay; keep WebGL2 capability probe explicit (already skips morph cleanly when WebGL2 is absent) |
| `same-page-service.cjs` | `behavior` | Uses `Date.now()` only for UUIDv7 timestamps and `fixture.clock` initialization (no sleeps or timing assertions) | Already deterministic; can pass a fixed epoch timestamp to `fixture.clock` for full reproducibility |
| `install-check.sh`, `workflows-test.rb`, `test-folder.cjs` | `workflow:verify-and-publish` / helper | Uses `sleep 1` / `sleep 60 &` strictly inside dummy background processes (`install-check.sh`, `workflows-test.rb`) and a `10 s` `.unref()` signal-exit fallback (`test-folder.cjs`) to test/ensure cleanup | Already deterministic (not waiting on wall clock for assertions) |
| `instrument-fixtures.cjs`, `projects-fixtures.cjs` | helpers | Default `now = Date.now()` parameter for relative timestamps in fixture data | Deterministic whenever callers pass an explicit `now` |
| `native-pointer.cjs`, `native-recording.cjs`, `z-join-native.cjs` | `smoke` / helpers | Real OS event injection (`sleep(12)` between CGEvent steps) and real-time screen-recording frame capture (`80..90 ms` frame cadence) | Inherently real-time OS input/recording; separate assertion waits from video-frame capture pacing |
| `usage-real-check.cjs` | standalone | Reads this machine's own agent logs and reports real scan duration in seconds | Manual real-environment benchmark; not in CI |
| `project-picture-check.cjs` | `flat` (driver) | Measures real `<video>` decode, play/pause, range-seek, and slow-network timeout behaviour (`delay`, `setTimeout` media timeouts, `movie.pause()`) | Media element events (`loadeddata`, `seeked`, `error`) are real-time by nature; keep media watchdogs generous and report measured decode latency without asserting speed |

---

## (d) Cannot be made certain — candidates for removal from required lanes or manual-only

No script has been deleted. The following checks/measurements inherently depend on real host hardware, GPU/CPU scheduling, AppKit real-time idle windows, or unobservable out-of-process browser plugins and cannot be made fully deterministic:

| Script | Current location | Why it cannot be made certain | Recommendation |
| --- | --- | --- | --- |
| `native-orb-check.cjs` | `smoke` (required on macOS smoke job) | Waits two real-time `5000 ms` idle windows (`Date.now() - rest < 5000`, `Date.now() + 5000`) while polling `sleep(450)` to observe whether macOS / AppKit interrupts the native Writing Tools orb, plus `sleep(600/1500)` around OS panels | Keep as an informational/manual native macOS diagnostic or replace the fixed 5 s idle wait with an explicit host callback event if macOS exposes one; candidate to move out of blocking smoke if it flakes on virtualized runners |
| `project-picture-check.cjs` (PDFium iframe sub-check only) | `flat` (required) | Chromium renders `<iframe src="...pdf">` via the out-of-process PDFium plugin (`contentDocument === null`, no document-level `load` completion signal for page rasterization); only iframe attachment + 2-RAF is observable | Keep the rest of `project-picture-check.cjs` in `flat`; do not add pixel-timing assertions on the out-of-process PDFium frame |
| `gpu-round.cjs` | standalone (not in CI) | Measures live macOS GPU power/utilisation over fixed real-time windows (`sleep(400..30000)`) | Keep manual-only; never put in a required CI lane |
| `cost-check.cjs` | standalone / `measure-all.cjs` (not in CI) | Measures live CPU and idle wakeups over fixed `4 s / 6 s / 8 s` sampling windows | Keep manual-only; never put in a required CI lane |
| `preview-cost.cjs` | standalone (not in CI) | Measures live CPU cost of an open preview over a `5 s` window | Keep manual-only; never put in a required CI lane |
| `motion-fidelity.cjs` | standalone (not in CI) | Benchmarks live frame render latency (`ms` per 40 frames) and compares against the motion lab over `1.5 s` windows | Keep manual-only; never put in a required CI lane |

*(Note: `connection-check.cjs` and `board-check.cjs` also log a 180-frame `requestAnimationFrame` FPS reading to stdout, but neither asserts on the FPS number — both pass regardless of frame rate.)*

---

## Zero-wall-clock scripts (63 non-target scripts)

The remaining 63 files in `scripts/` contain zero wall-clock calls (`waitForTimeout`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `sleep`, `Date.now`, `performance.now`, or numeric `timeout:`):

`.gitignore`, `agent-checksums.cjs`, `build-site.py`, `check-browser.cjs`, `check-engines.cjs`, `check-tree-drawing.cjs`, `ci-pages.sh`, `ci-rustc.sh`, `ci-scope.rb`, `ci.sh`, `connection-arrangements.cjs`, `craft-motion.cjs`, `craft-scenes.cjs`, `craft-source.cjs`, `depth.cjs`, `displays.swift`, `document-fixture.cjs`, `fixture-core.cjs`, `fixture-counts.cjs`, `gpu-sample.swift`, `guide-check.cjs`, `install-check.ps1`, `install-names.sh`, `join-4-sheets.cjs`, `join-surface-check.cjs`, `look-project-sheets.py`, `mark-pictures.cjs`, `matrix-browser.cjs`, `measure-all.cjs`, `models-check.cjs`, `native-menu-check.cjs`, `native-pointer-check.cjs`, `native-pointer.swift`, `native-tree.cjs`, `outline-fixture.cjs`, `outline-sheets.cjs`, `p31-sheets.py`, `part-canvas-fixture.cjs`, `part-delivery-sheets.py`, `part-list.cjs`, `part-view-sheets.cjs`, `points-sheets.cjs`, `prism-film-frames.cjs`, `record-hover.cjs`, `release-feed.cjs`, `render-site.cjs`, `results-card-shots.cjs`, `ro-guard.cjs`, `rules-fixtures.cjs`, `same-page-shots.cjs`, `speech-language-check.cjs`, `surface-compare.cjs`, `surface-end.cjs`, `surface-fixtures.cjs`, `surface-inventory.cjs`, `terminal-blocks.py`, `test-folder.ps1`, `test-folder.sh`, `text-sizes.sh`, `unknown-kinds-check.cjs`, `usage.swift`, `window-detail-check.cjs`, `written-plan.cjs`.
