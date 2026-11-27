# Package 30. Prism, the picked hand

Branch `build/prism`. Source of the look: `docs/design/prism-hand.html` and `docs/design/prism-hand.md`.

## Built

- **Colours** (`ui/src/tokens.css`). One new value, `--patina:#9bcba7`. Names for the stops `--lit` and `--bloom` already held: `--lit-white`, `--bloom-white`, `--lit-ice`, `--bloom-ice`, `--lit-steel`, `--bloom-steel`, `--lit-mauve`, `--bloom-mauve`. The six tool colours `--tool-flow` to `--tool-challenge`, `--ramp`, `--tool-line` and `--arrived`. `scripts/value-check.cjs` now fails when a file under `ui/src/prism`, `ui/src/drawings`, `ui/src/signs` or `tool-tray.css` names a colour, and when a tool colour leaves the patina and the cool stops.
- **Drawings** (`ui/src/drawings/`). `index.tsx` keeps its exports (`Drawing`, `StageMark`, `StageLine`, `tools`, `ToolName`). `hand.ts` holds the eleven tools and the board as a line layer and a light layer, `plays.ts` what each tool's drawing plays, `figures.ts` the eleven examples. `Drawing` takes a new optional `large`.
- **Tray** (`ui/src/workspace/tool-tray.*`). Prism's drawings at 24 px. Resting on a tool plays its drawing once and shows its example: the large drawing, which leans toward the pointer, and the example figure, whose pieces arrive one after another. The tool in the hand has a fine ring from white into its colour.
- **Signs** (`ui/src/signs/`). The seven signs in Prism's look, with the same names and the same resting markup. The arrival mark is a point of ice light, the light that passes is the cool end of the ramp, the refusal's shake gets smaller with each swing.
- **Stage mark and stage line.** Five rising steps, 16 px high, filled from the ramp; a step skipped on the way to a later one is hollow. Each stage of the line has a bar that fills a third of the ramp as far as its fact holds.
- **Motion values.** Prism's times and curves on the existing names, and five new names (`--t-row`, `--t-cheer`, `--t-play`, `--t-step`, `--ease-glide`). See Turned for the table.
- **Effects** (`ui/src/prism/`: `scene.ts`, `sparks.ts`, `effects.tsx`, `prism.css`). Split light on an arriving popup and at the place on the board where an agent used a tool. Sparks when something is kept, when a part reaches Built and where the challenge hits in its large drawing. The lamp under the pointer on the tray and the board. The agent's light travelling from its tool to its place. A dropped card settling. Hooks outside the package's home: three lines in `board.tsx` (import, `<Lamp />`, `settle(...)`), two changed lines in `sheets.tsx` (the popup's curve and first frame).
- **Checks and rules.** `motion-check.cjs` also reads every play's keyframes in the browser and allows only transform, opacity and a line drawing itself. `frames-check.cjs` expects the popup at 440 ms in and 140 ms out. `docs/ui-rules.md` states Prism's times, colours and effects. The user guide's sentence on the stage mark changed.
- **New scripts.** `prism-compare.cjs` (app beside the page), `prism-frames.cjs` (every play frozen at eight moments), `prism-record.cjs`, `prism-film-frames.cjs`, `prism-sheets.cjs`, `prism-native-check.cjs`. `.gitignore` keeps `output/rebuild/prism/` and `output/rebuild/prism-sheet-*.jpg`.

## Learned

- `--spring`, `--spring-drop` and `--t-card` were defined and used nowhere: a dropped card had no settling before this package.
- The picture fixtures (`craft-scenes.cjs`) run with effects still, and they keep no board move. Scripts that film motion set `data-effects="full"`; the dropped card is filmed by `tools-check.cjs --record` against the real core.
- The built styles write a time as `.22s`: a check that reads a token compares its worth, not its text.
- The debug Mac window needs `host/scripts/build-speech.sh` before `cargo build`, beside the two core builds.
- One shared `<svg>` of gradients, glow and clips in the page serves every drawing in Chromium, WebKit and the Mac window.
- With the bloom's low saturation, six steps of colour differ about as much as the app's four blues did. The patina buys a nameable hue, not a larger distance.

## Turned

- **The working sign stays the agent's own mark.** The app marks a working agent by its product mark breathing (`Working` in `ui.tsx`, used by `Glyph` and `Brand`). Prism's page drew a ring in the ramp's colours instead. The app keeps the product mark; only the breath is Prism's (2.8 s). A ring would replace the mark the owner wants products shown by.
- **Motion mapping.** `--t-menu-in` 180 to 220 ms. `--t-menu-out` 120 to 140. `--t-pane-in` 240 to 440. `--t-pane-out` 180 to 140. `--t-card` 350 to 560. `--t-working` 2400 to 2800. `--t-loading` 1500 to 1100. `--ease` to `cubic-bezier(.16,1,.3,1)`. `--spring` to Prism's soft curve (4 % past the end). `--spring-drop` to Prism's spring (16 % past the end). `--t-switch`, `--t-feedback`, `--t-arrived` and `--ease-fold` already matched. Rule 10's "bounce 0 everywhere except a dropped card" is replaced by these two curves.
- **The popup rises and settles in two dimensions.** The page tipped the popup in with perspective and a blur. The app moves transform and opacity only, and a perspective transform left on a sheet risks soft text in WebKit, so the popup starts 14 px lower at 0.9 and lands on the spring. Its words do not arrive one after another: it takes keys from its first frame.
- **Split light marks the place, not the card.** An agent's change may land on a card that already stands there, so the card itself does not shrink or fade; two ghosts of its edge close on it once.
- **Sparks for "kept" belong to the press.** `Done` also shows when a kept thing is merely opened again, so sparks fly only within about a second of a press and within 160 px of it.
- **The tool in the hand is no longer a metal key.** A light key hides a drawing made of light. It has the selected ground and a fine ring.
- **A row arriving keeps the app's quiet fade** plus the Arrived sign. The page's sliding row with rows making room would move rows a person works in.
- **The lamp lies under the cards on the board** and over the keys on the tray.
- **The stage line's Build bar** shows built parts of all parts; its words stay "N building, M returned". The current stage is said by its brighter words, not by a glow.
- **The example** is 324 px wide (was 262) to hold the figure at its drawn size, with the large drawing at 64 px. Package 30 kept the one-line descriptions. Join 5 removed them and kept the figures from the hand’s page.
- **Animation names stay** (`tool-stroke`, `arrived`, `refused`, `done`, `working`, `loading`), so `tools-check.cjs` and `motion-record.cjs` count plays as before.

## Waits

These were the waits at the package handoff. [Join 5](join-5.md) records their disposition.

- **Sparks where a challenge hits on the board.** Challenge records are package 26's. `sparksAt` in `ui/src/prism/sparks.ts` is ready to call from there.
- **Tested and Built in the real app.** "Tested" is false until package 26, so no real part reaches the third step, and a part reaching Built is shown only in the specimen (`prism-built.webm`).
- **The plan's own table of rule 10** (`docs/rebuild-plan.md`, "Twelve rules of craft") still states the old times. `docs/ui-rules.md` carries Prism's.
- **Join.** Packages 26 to 29 may add drawings or signs in the provisional hand's way (`stroke="currentColor"` only): at the join their new uses should go through `Drawing`.

## Stand-ins

None added. The stand-ins `docs/build/join-3.md` lists for packages 26 and 27 are untouched.

## Done when

| Line | Result | What showed it |
| --- | --- | --- |
| The tray, the tool examples, the signs, the stage marks and the stage line match the page side by side at 24 px and at full size, in Chromium and WebKit | **Holds.** | `node scripts/prism-compare.cjs` wrote `output/rebuild/prism/compare-{chromium,webkit}-{1,2,3}.png`; I looked at the Chromium sheets in full and at the WebKit tray and examples. Differences are the ones under Turned. |
| The same in the real Mac window | **Holds.** | `node scripts/prism-native-check.cjs` passed in this checkout's debug window on a throwaway project and core: eleven drawings with line and light, token colours and times, seven 16 px stage marks, three stage bars, one play and its still twin, an agent's tool with split light, the popup at 440 ms with the keyboard inside. The app's own pictures are `output/rebuild/prism/native-*.png`. `rows-native-check.cjs` passed, `native-flat-check.cjs` listed no issue in 51 views. |
| Every motion of the page plays in the app at its place and is recorded | **Holds, with two limits.** | `motion-record.cjs` (21 clips), `tools-check.cjs --record` (`tray-example`, `tray-agent`, `prism-drop`), `rows-check.cjs --record`, `prism-record.cjs` (`prism-built`, `prism-kept`, `prism-lamp`), all in `output/rebuild/motion/`. `prism-frames.cjs` froze all eleven plays at eight moments in both engines (`output/rebuild/prism/frames-*.png`). Limits: the page's menu growing out of its key exists in the app only as the tool example; the page's sliding row is not built (see Turned). |
| Reduced motion shows the still twin everywhere | **Holds.** | `motion-check.cjs` (no animation for any sign or tool under the system setting and under the app's setting), `tools-check.cjs` (no animation in the tray with motion reduced), `prism-native-check.cjs` (none in the Mac window with effects still). |
| All state pictures are made again | **Holds.** | `TASKTAP_STATE_OUT=output/rebuild/states sh scripts/ui-check.sh`: 690 pictures, 46 screens, five states, three widths. I looked at the board, the List and a part at 1280 px in four states; I did not look at each of the 690. |
| Contact sheets `output/rebuild/prism-sheet-1.jpg` and following | **Holds.** | `node scripts/prism-sheets.cjs`: 1 the tray and a tool's example, 2 the board with an arriving card and a popup arriving, 3 the signs, the List with stage marks and the stage line, 4 the same in the Mac window. |

Join 5 reran the checks against the merged checkout. The UI passed all 88 tests and built successfully. `scripts/ui-check.sh` passed with an empty exception list. `tools-check.cjs`, `rows-check.cjs` and `frames-check.cjs` passed in Chromium and WebKit. The two-engine `flat-check.cjs` run passed 468 cases. The native checks, timings and film review are recorded in [Join 5](join-5.md).

## Not verified

- **Rust tests were not run:** the package touches no Rust. The cores and the host were built only to open the Mac window.
- **`host/scripts/smoke.sh` was not run.**
- **Windows** was not built or opened.
- **Frame rate and power** while effects run were not measured.
- **The WebKit sheets 2 and 3** (stage line, List, signs) were made and not looked at one by one; the Mac window's pictures of the same things were.
- **Text size large and small** in the app's tray example was not looked at; the roles follow `--ts` and `row-check.cjs` passed at its three widths.
- **The frames picked for contact sheet 2** come from one recording by time; a new recording may need new times in `prism-sheets.cjs`.
