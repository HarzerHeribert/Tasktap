# A redraw that resumes inside a size delivery

The fourth hosted failure with `ResizeObserver loop completed with undelivered notifications.` came from run 46563472924, job "Mac pages (layout)", lane craft-small, WebKit, small text, state `list many` (`scripts/state-pictures.cjs:280`). For the first time the detector from [ci-green5.md](ci-green5.md) named something:

```
callback: n=>{for(let e of n)t.add(e.target);e||=requestAnimationFrame(()=>{e=0;let n=[...t];t.clear(),_(n),at(…
target:   div.board-thing.part[data-board-key=part/timer data-element=part/timer]
before:   [254, 150.953125]   after: [254, 140.953125]
```

The callback is the Board card observer (`ui/src/workspace/board.tsx`). It only collects its targets and asks for a frame, so it cannot have shrunk the timer card by itself.

## The chain

| Step | What happens | Where |
| --- | --- | --- |
| 1 | The timer card shows the part's drawing. While the drawing is read, `Loading` shows nothing; after `--t-loading-delay` (1000 ms) it shows a loading bar, 8 px and its border. At small text in WebKit the card grows from 140.95 to 150.95 px, and the card observer has news. | `FacePicture`, `Loading` (`ui/src/workspace/picture.tsx`, `ui/src/signs/index.tsx`) |
| 2 | The drawing's text arrives. The rest of `read()` in `useAsset` resumes after `await bytes.text()`, sets the picture and asks Preact for a redraw, which Preact runs as a microtask. | `useAsset` |
| 3 | The redraw replaces the bar with the `<img>`, which has no height until the image has loaded: 150.95 back to 140.95 px. Later the image loads and the card reaches about 225 px. | Preact |
| 4 | When step 2 resumes in the microtasks of a size observer callback, step 3 happens inside the delivery, after the browser took the card's notification. WebKit reports the loop error, and the detector names the callback in whose microtasks it ran. | the delivery |

The 10 px are the loading bar: a probe that logs the card's parts shows `part-faces` at 0, 10 (bar), 0 (`<img>` waiting) and 84 px (image), and the card at 141, 151, 141 and 225 px. No other part of the card is 10 px: the status row is 19 px with its gap, the challenge count 17 px.

Two conditions of the page checks make the order possible:

- The bar needs the drawing to take more than 1000 ms after the card appeared. In `list many` the board holds 201 cards and stays until the check clicks List. The page checks fix the date with `page.clock.setFixedTime`, which replaces `setTimeout` and `requestAnimationFrame` with the test clock's timers. After a stalled main thread that clock catches up in a burst, so on a slow runner the bar's timer can fire before the drawing's read has finished.
- With `requestAnimationFrame` replaced, no animation-frame callback of the page runs in a rendering update. A size observer callback is the first page code there, so a microtask that waits at that moment runs right after it.

The analysis in the brief was partly wrong. A redraw queued by an earlier callback does not flush after a later one: both engines drain the microtasks after every callback (a scratch page logs A's callback, A's microtasks, B's callback, B's microtasks in that order in Chromium and WebKit). Such a redraw lands before the next callback's first measure, so it cannot make a later callback look guilty. What the detector could not see was a redraw more than three microtask turns after a callback, below. The port observer's path through `boardview` can redraw and write layout during a delivery (table below), but that is a second member of the class, not the hosted one.

## What I could not establish

Why the rest of `read()` ran inside a delivery on GitHub's Mac. On this Mac (macOS 27, the locked Playwright 1.60 engines) every way it can resume ran in its own task with its own microtask checkpoint, never waiting for the next delivery: `Blob.text`, `Blob.arrayBuffer`, `crypto.subtle.digest`, `fetch`, a Playwright binding's reply, a `page.evaluate`, `locator.focus` and `locator.click`, each tried on a scratch page in both engines with a size observer waiting for the next resize. The orders I tried without a held reply never produced a record or the page error:

| Tried | Runs |
| --- | --- |
| The `record`, `board`, `list` batch of `many` at small text in WebKit, six processes at once under four `yes` | 90 batches |
| The same with a stack and checkpoint probe on every callback | 32 batches |
| `board` and `list` with random main-thread stalls (10 % of turns, up to 150 ms) and a random delay of up to 2 s before List | 240 batches |
| The drawing's bytes delayed 950 to 1300 ms on `list` and `board` (on `board` the bar shows, then the picture arrives) | 33 runs |
| Every core reply 0, 40 or 150 ms late, List delayed 0.3 to 1.5 s | 27 runs |

Where a probe logged the page's DOM changes inside deliveries, the only ones were the board camera's own style writes. The reproduction below therefore fixes the order that the hosted record shows instead of finding what produced it there.

## Reproduction

The fixture is the one `state-pictures` uses for `list many` with small text, at 1280 × 760 with `dpr: 1`. A page init script, added by wrapping `open` from `scripts/motion-pages.cjs`, holds the timer drawing's text and lets it arrive at the start of the first size delivery after the card shows its loading bar. The check then clicks List and captures the three widths as `state-pictures` does.

```js
const readText = Blob.prototype.text;
let release = null;
window.__held = 'waiting';
Blob.prototype.text = function () {
  return new Promise((resolve, reject) => readText.call(this).then((svg) => {
    if (!svg.includes('Rehearsal timer') || window.__held !== 'waiting') return resolve(svg);
    window.__held = 'held';
    release = () => resolve(svg); // the page's `await` resumes one microtask after the release
  }, reject));
};
const Observer = window.ResizeObserver;
window.ResizeObserver = class extends Observer {
  constructor(callback) {
    const delivered = (entries, observer) => {
      if (release && document.querySelector('[data-board-key="part/timer"] [data-sign=loading]')) {
        const go = release;
        release = null;
        window.__held = 'released';
        go();
      }
      return callback(entries, observer);
    };
    delivered.toString = () => String(callback); // the detector names the page's callback
    super(delivered);
  }
};
```

`open` waits until `__held` is `released` and the card has its `<img>`, then returns the page to `visit`.

On the window as GitHub tested it (`8f84563d`), WebKit raised the hosted page error in every run, and the detector printed the hosted record unchanged: the card observer, the timer card, `[254, 150.953125]` to `[254, 140.953125]`. Chromium drew the same change at whole pixels (151 to 141). It sends the loop error to the page's `error` listeners, but Playwright does not report it as a page error, so the detector's record is the only sign there.

| Window | Engine | Runs | Page error | Detector records |
| --- | --- | --- | --- | --- |
| `8f84563d` | WebKit | 10 | 10 | 10 |
| `8f84563d` | Chromium | 10 | 0 | 10 |
| repaired | WebKit | 10 | 0 | 0 |
| repaired | Chromium | 10 | 0 | 0 |

Earlier versions of the same hook ran 19 more times in WebKit and 12 more in Chromium on `8f84563d`, with the same page errors and records of the same card, and 10 more times in each engine on the repaired window without an error or a record.

## Repair

The window now holds every redraw that is asked for during a delivery until the delivery is over, whatever asked for it.

| Part | Change |
| --- | --- |
| `ui/src/frame.ts` | `sizeObserver(callback)` makes a ResizeObserver whose callback marks the delivery, from the first callback until the next task (a `MessageChannel` message). Preact's `options.debounceRendering` keeps each redraw asked for meanwhile and runs it once in that task; outside a delivery a redraw stays a microtask. `afterDelivery(work)` does the same for code that writes layout directly. |
| All 14 observers | Made through `sizeObserver`. A unit test fails when a source file other than `frame.ts` contains `new ResizeObserver`. |
| `ui/src/workspace/board-view.ts` | The port observer still moves the camera at once (a transform) and refits an open editor in the same delivery ([ci-green3.md](ci-green3.md)). The `boardzoom` and `boardview` events it used to send at once now follow after the delivery when they are sent during one; outside a delivery (wheel, gesture, the card observer's frame) they are sent at once as before. |

The redraw waits for a task, not for `nextFrame`. A task posted during the delivery runs after the browser has painted that frame and before the next one, so the redraw shows one frame later, as with `nextFrame`. Unlike an animation frame it also runs while WebKit suspends animation frames in a covered window ([deck.tsx](../../ui/src/workspace/deck.tsx)), and under the test clock, which turns animation frames into timers.

The other way, observing a box whose size does not depend on what the card shows, does not fit: the card observer exists to measure exactly that content (the thumbnail, the status row) for the camera's fit.

## The 14 observers, by what they cause to be redrawn

ci-green5 read what each callback writes. This table follows what each one causes: the events it sends and the state it sets, directly or through its listeners.

| Observer | What runs during the delivery | Verdict | Repair |
| --- | --- | --- | --- |
| `capture.tsx` Composer field | Asks for a frame; the frame fits the field | Clean | `sizeObserver` |
| `picker.ts` menu | `nextFrame` places the menu | Clean | `sizeObserver` |
| `workspace/settings.tsx` sections | `nextFrame`; the frame redraws the open section | Clean | `sizeObserver` |
| `workspace/part-sections.tsx` flow grid | `nextFrame`; the frame redraws the column count | Clean | `sizeObserver` |
| `workspace/board-hands.tsx` transfer label | `nextFrame` places the label. The label also listens to `boardview`, which the port observer sent during its delivery: `place` then wrote `left` and `top` of this observed label, which can change its width | Fault through the port observer (read, not triggered) | `boardview` after the delivery |
| `workspace/agents.tsx` Agents list | `nextFrame` marks the lines | Clean | `sizeObserver` |
| `workspace/board-view.ts` board port | Moves the camera and refits an open editor, then sent `boardzoom` and `boardview` at once. Their listeners: the zoom control set its state whenever the zoom changed (a redraw in the delivery); the connection keys wrote `left` and `top` of the observed keys and sent `connectionkeys`, whose listener moves the line labels; the transfer label, the tool label and the selection keys placed themselves | Fault: a redraw and layout writes of observed elements during the delivery | Camera at once, events after the delivery |
| `workspace/connections.tsx` connection keys | `nextFrame` places the keys; the same keys followed `boardview` at once, above | Fault through the port observer (read, not triggered) | `boardview` after the delivery |
| `workspace/board-keys.tsx` selection keys | Writes `transform` and `visibility` of the keys; no state | Clean | `sizeObserver` |
| `workspace/deck.tsx` deck | A timer measures and sets the deck's size in a later task | Clean | `sizeObserver` |
| `workspace/board.tsx` Board cards | Collects cards and asks for a frame; the frame refits and measures | Clean. Named on GitHub because the picture's redraw ran in its microtasks | `sizeObserver` |
| `workspace/terminal.ts` terminal viewport | A 100 ms timer fits the terminal | Clean | `sizeObserver` |
| `workspace/form.tsx` Choice rows | `nextFrame`; the frame fits and redraws the rows | Clean | `sizeObserver` |
| `motion/engine.ts` motion view | Sets `data-small` (only `visibility`) and wakes the engine's frame loop | Clean | `sizeObserver` |

Any code that resumes inside a delivery (an `await` in a component, as in the hosted failure) and sets state is covered by the held redraw, whichever callback it runs after.

## The detector

`scripts/ro-guard.cjs` still measures every observed element at the start of each callback and three microtask turns later. It now also:

| Addition | Why |
| --- | --- |
| Names every callback of the delivery so far (`delivered`) | The hosted record named one callback whose own code could not have done it. The list shows what ran before it in the same delivery, and whether it was the first callback, the one after which a waiting microtask runs. A delivery ends at the next real animation frame or the next task, whichever comes first; the detector keeps the real `requestAnimationFrame` from before the test clock replaces it. |
| Compares the last measure of one callback with the first measure of the next one in the same delivery | Only the rest of the first callback's microtasks run in between. A redraw deeper than three turns was seen by neither window. |
| Listens for the browser's own loop error and compares the delivery's last measure with the sizes then | A redraw deeper than three turns after the last callback. If no measured element changed, it still records the error with the delivery's callbacks. |
| Says when the change happened (`when`) | "during the callback or its first three microtask turns", "in a later microtask of that callback", "in a later microtask, after the last measure of the delivery", or "the browser reported an undelivered notification". |

On a scratch page whose first callback resizes a second observer's element five microtask turns later, WebKit raised the loop error in both versions; the earlier detector recorded nothing, the new one names the callback in Chromium and WebKit. A callback that resizes at once is named in both, and one that only asks for a frame is not.

## Verification

All commands ran from the worktree root with `CI=true` and a fresh short `RUNNER_TEMP`.

| Command | Exit | Time |
| --- | --- | --- |
| `npm run check` in `ui/` (tsc and 91 tests, two of them new in `frame.test.ts`) | 0 | 1 s |
| `npm run build` in `ui/` | 0 | 1 s |
| `node --check` on every `scripts/*.cjs` | 0 | |
| `ruby scripts/workflows-test.rb` (12 runs, 409 assertions) | 0 | 3 s |
| The reproduction above, 10 runs per engine on each window | see the table | 15 to 20 s per set |
| `scripts/ci-pages.sh layout` | 0 | 9 min 7 s |
| `scripts/ci-pages.sh integration true` | 1 | 6 min 14 s |
| `scripts/ci-pages.sh integration true`, again | 0 | 5 min 39 s |
| `scripts/ci-pages.sh workspace-pages` | 0 | 3 min 33 s |
| `scripts/ci-pages.sh layout` with four `yes` processes | 0 | 11 min 39 s |
| `node scripts/render-site.cjs`, then `node scripts/verify-pages.cjs --fresh --stamp` | 0, 0 | 22 s; PASS |

No lane printed a detector record. Lane times: layout settings 237 s, alignment 250 s, type 194 s, small pictures 103 s; loaded layout 342, 417, 197 and 85 s; integration flat 172 and 153 s, board 241 and 230 s, default pictures 96 and 84 s; workspace rules 120 s, workspace 115 s, large pictures 93 s. Another agent's worktree ran its own layout lane on this Mac during the first layout run.

The failed integration run passed flat, board and default pictures and failed countdown after 10 s: in Chromium, the idle shell's tab was still there 8 s after ⌘W (`countdown-check.cjs:88`). The same check fails on the window as GitHub tested it. Countdown alone, both engines per run:

| Window | Load | Runs | Failed |
| --- | --- | --- | --- |
| repaired | none | 16 | 1 (line 88) |
| repaired | four `yes` | 6 | 2 (line 171, the new session's ending row) |
| `8f84563d` | none | 16 | 4 (three at line 171, one at line 88) |
| `8f84563d` | four `yes` | 3 | 1 (line 171) |

[ci-green3.md](ci-green3.md) recorded the line 171 timeout before. Both lines wait on the real core and its shell, and both fail on the old window as well, so I did not count them against this repair, and I did not repair them.

## What remains unverified

- Why the drawing's text resumed inside a delivery on GitHub's Mac. The reproduction fixes that order; this Mac never produced it on its own.
- A hosted run of the repaired window.
- The connection keys and the transfer label moving during a delivery through `boardview`: found by reading, closed by the repair, not reproduced.
- The real app in WKWebView. The page checks run Playwright's WebKit with the test clock; the app runs real animation frames, in which a waiting microtask would usually run before the deliveries.
