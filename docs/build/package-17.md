## Built

The 74-second Mac recording follows **Tea card** from an empty folder to a working Sencha card. Haiku proposes three parts. The person takes the draft, moves Tea picker, pastes a picture, writes a note, draws an arrow and hands off the selection. Haiku reads the pins, shows a mock, waits for **Agree**, builds `index.html`, pins it and points at it. Pressing the pointer opens the board beside the terminal. Both copies are H.264 at 1280 × 800. [Watch the phone copy](../../output/rebuild/first-run.mp4) or [open the MOV](../../output/rebuild/first-run.mov).

Each project has one board. Its purpose, parts, notes, pictures and hand drawings keep their places across windows. Labelled lines follow their endpoints. Dropping a pin on a part attaches it and puts it on the part’s page. Dragging it away detaches it. A hand drawing opens in Draw beside the board. Agreeing to its draw-back keeps the picture at the sketch’s position and uses the same file in the chosen part view. [Native board](../../output/rebuild/surface/native-board.png) and [Tea picker’s pins](../../output/rebuild/surface/part-with-pins-after.png).

## Learned

The full seven-part Project page went from **29 resting controls to 10**. Eight are the purpose and part cards. The other two are **Add** and **Fit**. Counting the rest of the window as well, the total went from 49 to 29. [Before inventory](../../output/rebuild/first-run-check/keys-at-rest.json) and [package 17 measurements](../../output/rebuild/first-run-check/package-17-checks.json).

| 200 board items, 170 measured frame intervals | Median | 95th percentile | Slowest |
| --- | ---: | ---: | ---: |
| Chromium | 8.3 ms | 8.9 ms | 9.3 ms |
| WebKit | 17 ms | 18 ms | 18 ms |

The check fitted the board, then alternated pan and pointer-centred zoom on successive animation frames. The board has no idle animation loop. Both engines recorded zero board attribute changes during the 300 ms idle check.

The default empty-project brief grew from **314 to 370 tokens** with one added sentence, measured with the same local Llama tokenizer and the user’s task excluded. A selected task carries the parts’ and pins’ paths and words. Other board contents stay available through `align52 project read --at <part>`.

## Turned

The first signed-in take exposed overlapping cards because their stored coordinates lacked CSS units. The second take selected Page shell through a sentence mentioning Tea picker. Haiku built the mock and pointed at the part, without making a pin. I fixed the selection to match the card’s name and changed the brief sentence to tell the agent to point at the key returned by `align52 project pin`. On the third take Haiku read both selected pin files before making the mock, also used the scoped read, and supplied its own pin and pointer.

One press selects a card. Double-click or Enter opens its part. Option-drag selects text, arrow keys move the selection and F fits the board. Delete and Command-Z remove and restore pins and lines while preserving parts. The plan service stores one sorted position line per thing and one file per pin. Attached positions are relative to the part, so moving it leaves its pins’ files untouched.

## Waits

All three signed-in attempts finished. The driver answered Claude Code’s trust question for the disposable folder. No operating-system prompt was answered. The Review windows closed. Of 39 watched files, 38 kept their checksums. Claude changed `~/.claude.json` from `8c0f4606a640` to `3764875fa070` by SHA-256 prefix. Its change was left in place. [Before](../../output/rebuild/first-run-check/package-17-before.sha256) and [after](../../output/rebuild/first-run-check/package-17-after.sha256).

## Stand-ins

The movie uses signed-in `claude-haiku-5-5` and driver-supplied human input. In that take the tin overlaps a corner of the purpose card and the followed pin sits low in the pane. The final captures show the revised placement and pointer centring. The native window check sent WebKit gesture events to the real WKWebView and verified that all seven positions reopened in its detached Project window. Physical trackpad input and a VoiceOver reading session remain unverified.

## Done when

- All **524 core, 58 host and 88 UI tests passed**. TypeScript, the production UI build, Rust formatting and all-target Clippy passed.
- The board, surface, start and picture checks passed in Chromium and WebKit. They covered deferred writes, selection and text copying, pin attachment and removal, undo, persisted positions, the Composer brief and the fixture agent’s pin and pointer.
- I inspected all eleven requested 1200 × 760 pictures in each engine and the native Mac picture. The user guide and site first steps describe the board. [Chromium pictures](../../output/rebuild/surface/) and [WebKit pictures](../../output/rebuild/surface/webkit/).
- Package 17 was committed locally on `build/p17`. The core and host target directories were removed. The owner’s installed Align52 and its running core were left alone.
