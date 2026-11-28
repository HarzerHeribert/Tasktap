# Close-up: terminals, tabs, panes, the Composer and the countdown, by Gemini 4 Neon

## Looked at
- `terminal`: control inventories at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit); whole-screen stills of `empty`, `one`, `failing` (720 px, WebKit) and `many` (1180 px, WebKit); interactive WebKit 3× captures of all five tab types (`Project`, `Terminal`, `Preview`, `Result`, `Draw`), tab hover/focus/click, tab drag ghost & drop targets, pane divider hover/drag/narrow split, `Focus pane` mode, `Move tab to…` sheet, title-bar `.project-label .full-path` popover, terminal slim scrollbar & `.term-more` pill (rest/hover/focus), multi-line terminal selection, and `⌘`-held vs plain file-path link hover.
- `result`: control inventories at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit); whole-screen stills of `empty`, `one`, `failing` (720 px, WebKit) and `many` (1180 px, WebKit); interactive WebKit 3× captures of expanded `Result` details, `Discard` confirmation, and `Changes` diff view at 720 px and 360 px split.
- `preview`: control inventories at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit); whole-screen stills of `empty`, `one`, `failing` (720 px, WebKit) and `many` (1180 px, WebKit); interactive WebKit 3× captures of keyboard-focused `.pv-h` buttons (`Reload preview`, `Preview actions`), Markdown preview, fitted image preview in a split pane, truncated text preview (`.pv-cut`), and offline web preview.
- `find`: control inventories at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit); whole-screen stills of `empty`, `one`, `failing` (720 px, WebKit) and `many` (1180 px, WebKit); interactive WebKit 3× captures of `.terminal-find` in a 720 px split pane (including scrollbar layering) and a 360 px narrow split pane.
- `close-tab`: control inventories at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit); whole-screen stills of `empty`, `one`, `failing` (720 px, WebKit) and `many` (1180 px, WebKit); 30 fps WebKit film (`motion/sheet-close-tab.webm`) inspecting enter and Escape-exit frames.
- `stop`: control inventories at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit); whole-screen stills of `empty`, `one`, `failing` (720 px, WebKit) and `many` (1180 px, WebKit).
- `close-workspace`: control inventories at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit); whole-screen stills of `empty`, `one`, `failing` (720 px, WebKit) and `many` (1180 px, WebKit); interactive WebKit 3× verification scrolling `.sh-b` at `longest` 360 px large to the last item.
- Question strip under a terminal (`.strip.attn`): interactive WebKit 3× captures at 360 px large and 720 px default covering 3-line collapsed prompt, expanded prompt, hovered and keyboard-focused answer rows, typed `Reply` input, reply-via-terminal state, and `ResultStrip`.
- Countdown rows (`.ending-rows`): interactive WebKit 3× captures at 720 px default and 360 px large covering `Close` and `Stop` active countdowns (split and full-width `Close Cuegrid`), `Undo` focus, hover description tooltip, in-flight `sending` (`Stop…`), and failed `Close again` / `Stop again` / `Close Cuegrid` retry forms; 30 fps WebKit film (`motion/countdown-enter-undo.webm`).
- Project Composer & Capture Composer: interactive WebKit 3× captures at 1180 px, 720 px, and 360 px large covering rest, typed prompt, task-chip row, narrow split collapse, open agent picker popover & keyboard focus, voice recording active state, refusal message, and Capture Composer (`New task`) with `Draw` and microphone controls.
- Context menus & sidebar session row: inspected live WebKit session row (`srow`) in rest, hover, and focus; inspected menu item lists in dry mode via `__ws.menu.items` for all five tab types, `+` button, sidebar session row, and sidebar workspace row. Native macOS popup menus are drawn by the OS host outside the WebView, so their OS-rendered pixels could not be photographed in Playwright.
- Motion films (30 fps WebKit, extracted frames inspected around start, middle, end, and post-end): `sidebar-slide.webm`, `sheet-close-tab.webm`, `countdown-enter-undo.webm`, `tab-drag-split.webm`.
- Not opened visually: native OS-drawn popup menu surfaces (items verified in dry mode only); OSC 8 hyperlink hover tooltip (the synthetic OSC 8 link rendered with its dashed underline in `G5`, but xterm's hover callback did not fire at the synthetic probe coordinate); transient `ui.openErrors` / `ui.full` capacity banners.

## Findings

### 1. Countdown row overflows split panes and narrow windows, burying `Undo` and `Close now`/`Stop now` behind the neighbouring pane or off-screen
- Where: `terminal`, `many` (720 px, default, WebKit) and `longest` (360 px, large, WebKit), plus full-width `close-workspace` countdown (720 px, default, WebKit); `section.pane.focus > div.ending-rows > div.ending-row` (`Undo`, `Close now`, `Stop now`).
- Seen: In a 720 px split, Pane 1 is `395.4 px` wide while `.ending-row` lays out at `663.3 × 34 px`, pushing `Undo` (`x: 526.6–573.0`) and `Close now` (`x: 581.0–655.3`) behind Pane 2's `.xterm-screen` (`elementFromPoint` hits `xterm-screen`, making both buttons invisible and unclickable). In a 360 px large split, Pane 1 is `197.4 px` wide while `.ending-row` stretches to `1043.7 px` (`Undo` at `x: 894.1–944.9`, `Close now` at `x: 952.9–1035.7`), and even the failed `Close again` row overflows to `272.2 × 325 px`, pushing `Close again` (`x: 173.1–264.2`) behind Pane 2. On a full-width 720 px `Close Cuegrid` countdown, `Undo` and `Close now` run off the right edge of the 720 px window.
- Expected: `.ending-rows` and `.ending-row` must stay constrained to the width of their pane or window so `.ending-what` and `.ending-program` ellipsize and `Undo` + `Close now`/`Stop now` remain visible and clickable at every split and window width (Handbook Rule 1).
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/01-countdown-overflow.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.main` line 10 and `.pane` line 127 omit `grid-template-columns: minmax(0, 1fr)`; `.ending-rows` / `.ending-row` at lines 821–826 lack `min-width: 0; max-width: 100%`).

### 2. In-flight countdown button (`Stop…`) looks active while `aria-disabled="true"`, and retry buttons (`Close again`, `Stop again`) drop their red danger styling
- Where: `terminal`, `many` (720 px, default, WebKit) and `close-workspace` retry (720 px, default, WebKit); `div.ending-row > button.btn.danger[aria-disabled="true"]` (`Stop…`) and `div.ending-row > button.btn` (`Close again`, `Stop again`).
- Seen: While a stop request is in flight, `Stop…` has `aria-disabled="true"` yet paints at full bright red opacity (`opacity: 1`), visually identical to an enabled action button. After a close or stop failure, `Close again` (`81.8 × 24 px`) and `Stop again` render in white (`--fg`) instead of red (`--fail`).
- Expected: A disabled control must visibly look disabled (`.is-off` / `opacity: .38` as in `parts.css:22`), and every key that ends running work must use red (`--fail`, owner rule: "red only for a failure and for a key that ends running work or discards work", matching `Close now` and `Stop now`).
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/02-countdown-disabled-and-retry-color.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`:is(:disabled, .is-off)` line 22 omits `[aria-disabled="true"]`) and `ui/src/workspace/countdown.tsx` (lines 62–72: retry button uses `class="btn"` instead of `class="btn danger"`).

### 3. Failed and sending countdown rows have zero vertical padding, wrap text under the red dot, and leave action buttons stranded mid-row
- Where: `terminal`, `many` (720 px, default, WebKit) and `close-workspace` retry (720 px, default, WebKit); `div.ending-row` in `failed` and `sending` phases.
- Seen: In the 720 px split failure row (`395.4 × 49 px`), `padding-block` is `0 px`, so the first line (`Close Make the rehearsal timer`) touches the top hairline and the third line (`process refused to stop.`) touches the bottom hairline, while lines 2 and 3 wrap directly underneath the red `<Failed>` dot instead of aligning with the first line's text edge. In the full-width `Close Cuegrid` failure row (and the `sending` row), `Dismiss` and `Close again` sit mid-row right after the sentence instead of right-aligned.
- Expected: Multi-line failed rows should keep symmetric vertical padding (e.g. `var(--sp2)`), align wrapped lines with the text start rather than under the status dot, and keep trailing action buttons consistently right-aligned across all countdown phases.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/03-countdown-failed-row-layout.png
- Kind: polish
- Likely place: `ui/src/workspace/window.css` (lines 825, 872: `margin-right: auto` sits only on `.ending-time`, which is unrendered in `sending`/`failed`, and `.ending-row:has([data-sign=failed])` sets `height: auto` with no `padding-block`).

### 4. Countdown hover description tooltip has square corners and overflows into the neighbouring split pane behind the divider
- Where: `terminal`, `many` (720 px, default, WebKit); `section.pane.focus > div.ending-rows > div.ending-row::after`.
- Seen: Hovering `.ending-what` opens the description tooltip (`Close Make the rehearsal timer readable on mobile — tail -f rehearsal-cue-sheet.log`) with sharp `0 px` corners instead of rounded floating-panel corners, and because its parent `.ending-row` overflows Pane 1, the tooltip extends across Pane 2 with the vertical divider cutting straight through it.
- Expected: Floating popovers use `border-radius: var(--r2)` (6 px, matching `.project-label .full-path`) and remain contained within their pane's horizontal bounds without bleeding across neighbouring splits.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/04-countdown-tooltip-overflow.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.ending-row:has(.ending-what:is(:focus-visible,:hover))::after`, line 846, missing `border-radius: var(--r2)` and bounded parent width).

### 5. `Draw` tab paints its close `×` directly on top of the pad icon on hover/focus/click, and sets its label in shell monospace font
- Where: `terminal`, `many` (1180 px, default, WebKit) with Draw open; `div.tabw.shl > button.tab[data-id="draw"]` and `button.x` (`Close Draw`).
- Seen: At rest, `Draw` renders in monospace (`--f-code`, 12 px) alongside sans-serif `Project`, `Result`, and `cues.md`. On hover, keyboard focus, or after clicking the tab, the `24 × 24 px` close `×` at `left: 8px` fades in directly on top of the pad icon (`<I n="pad" />`), producing a muddy collision of both glyphs.
- Expected: `Draw` should use the standard tab sans-serif role (`--f-small`, matching `Project`, `Result`, and `Preview`), and its pad icon should hide whenever the close `×` appears (`visibility: hidden` on `.tabw:is(:hover,:focus-within)`), matching terminal and preview tabs.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/05-draw-tab-overlap-and-mono.png
- Kind: fault
- Likely place: `ui/src/workspace/deck.tsx` (lines 262, 271 treat `L.DRAW` as `c.s === 'shell'` adding `.shl`; line 293 renders `<I n="pad" />` without a `.st` wrapper so `window.css:143` does not hide it).

### 6. `Result` tab shows a shell prompt icon (`>_`), omits `Move tab to…` and `⌘W`, non-terminal tabs keep their close/pop-out icon stuck after clicking, and `Move tab to…` mislabels preview panes as "Beside Terminal"
- Where: `result`, `many` (720 px, default, Chromium) and `terminal`, `many` (1180 px, default, WebKit); `div.tabw.on > button.tab[data-id^="result:"]`, `div.tabw.plan-tab > button.tab`, and `Move tab to…` sheet (`div.choices`).
- Seen: At rest, `Result` tabs display the `>_` shell glyph (`71 × 29 px` in `result many` Chromium). Clicking `Project`, `Result`, or `Draw` and moving the pointer away leaves keyboard focus on `.tab`, so `:focus-within` permanently hides the tab mark and leaves the pop-out window icon (on `Project`) or `×` (on `Result`/`Draw`) showing at rest. In dry-mode context menu checks (`__ws.menu.items`), `Result` offers only `Close result tab` (missing `Move tab to…` and `⌘W`; `Draw` also omits `⌘W`), and in the `Move tab to…` sheet, option 4 names the pane showing `cues.md` as `Beside Terminal`.
- Expected: `Result` should show a non-shell icon and match other closable tabs in menu actions (`Move tab to…`, `⌘W`); clicking a tab should not leave the hover-only close/pop-out button stuck over its icon once the pointer leaves; `Move tab to…` should name preview panes by their active preview title (`cues.md`).
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/06-result-tab-icon-and-stuck-close.png
- Kind: fault
- Likely place: `ui/src/workspace/deck.tsx` (lines 62–67 context menus, line 278 focus on click, lines 293–294 fallback `<Seat s="shell">`), `ui/src/workspace/window.css` (lines 141–143 `:focus-within`), and `ui/src/workspace/sheets.tsx` (line 255 `label(p.active)` omits `records.previews`).

### 7. Keyboard focus rings are clipped on `+` (`New terminal`), `Show sidebar`, `Settings`, and Preview header buttons (`Reload preview`, `…`)
- Where: `terminal`, `result`, `preview`, `find` at `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit), plus `preview` `many` (720 px, default, WebKit);
  - `div.deck > section.pane.focus > div.tabs > button.tab-add.ib` (`New terminal`, `30 × 29 px`),
  - `main.main > header.bar > span.lead > button.ib` (`Show sidebar`, `28 × 24 px`),
  - `div.win.solo > footer.rail > span.rail-r > button` (`Settings`, `69 × 24 px` at 720 default; `80.5 × 24 px` at 360 large),
  - `div.pv-h > span.pv-do > span.pv-tools > button.btn` (`Reload preview ⌘R`, `137 × 24 px`) and `button.btn.pv-more` (`Preview actions`, `33.5 × 24 px`).
- Seen: All four control groups draw their `1.5 px` focus ring with `outline-offset: 1px` outside bounds that are clipped by an immediate ancestor or viewport edge: `.tab-add` loses its top, bottom, and right ring edges inside `.tabs { overflow-x: auto }`; `Show sidebar` loses its entire right ring edge inside `.bar .lead { overflow: hidden; justify-content: flex-end }`; `Settings` loses its bottom ring edge against the bottom of the 26 px `.rail` / window edge; and in both Chromium and WebKit (`X2`, `X3`), `Reload preview ⌘R` and `…` lose top, bottom, and outer ring edges inside `.pv-do { overflow-x: auto }` and `.pv-h { overflow: hidden }`, leaving only a single `]` or `[` bracket.
- Expected: Every keyboard-focusable control should show a complete, unclipped 4-sided focus ring (`outline-offset: -2px` like `.tab` / `.row` or sufficient room inside its clipping container).
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/07-clipped-focus-rings.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (line 27 inset-outline list omits `.tab-add`, `.bar .lead .ib`, `.rail button`, and `.pv-h .btn`; `.bar .lead` line 80, `.pv-h` line 218, `.pv-do` line 223).

### 8. Terminal vertical scrollbar (`z-index: 11`) paints on top of the Find in terminal bar (`z-index: 3`)
- Where: `terminal`, `many` (720 px, default, WebKit) with Find open and terminal scrollback near top; `div.deck > section.pane.focus > div.terminal-find` overlapping `.xterm-scrollable-element > .scrollbar.vertical > .slider`.
- Seen: With `.terminal-find` positioned at `y: 76–104` (`z-index: 3`) and `.surface` having `z-index: auto`, xterm's vertical scrollbar (`z-index: 11`) paints directly over the right side of the Find bar next to `×`, slicing a grey vertical bar across both borders of `.terminal-find`.
- Expected: The floating `.terminal-find` bar must sit cleanly above every layer inside `.surface` (including xterm's scrollbar and search decorations).
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/08-find-scrollbar-overlap.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.surface` line 145 lacks `isolation: isolate` / `z-index: 0`, and `.terminal-find` line 789 uses `z-index: var(--layer-menu)` = 3, below xterm's `z-index: 11` scrollbar).

### 9. Find in terminal input is 19 px tall with no focus highlight, and `‹`, `›`, `×` buttons are left-aligned with zero hover/press feedback
- Where: `find`, `many` (720 px, default, Chromium) and `longest` (360 px, large, WebKit), plus `terminal` narrow split (360 px, default, WebKit); `div.terminal-find > input#find-text` and `div.terminal-find > button:nth-of-type(1..3)` (`Previous match`, `Next match`, `Close Find`).
- Seen: `#find-text` measures `114.5 × 19 px` at 720 default (`129 × 22 px` at 360 large), below the 24 px target minimum, and its `#33343a` bottom hairline does not light up or change when focused. The three `24 × 24 px` icon buttons (`‹`, `›`, `×`) inherit `text-align: left` with no centering, no `border-radius`, and no `:hover` or `:active` styling: rest, hover, and pressed states are pixel-identical, the glyphs sit flush against the left edge of their focus rings (producing uneven visual spacing `1 of 5 ‹    ›    ×    `), and the `outline-offset: 1px` focus ring brushes past the `28 px` bar height.
- Expected: The input should meet the 24 px target height and indicate focus (e.g. `--lit` underline like `.sheet .field:focus-within` and `.reply:focus-within`); `‹`, `›`, and `×` should be centered inside `24 × 24 px` buttons with `--hover` / `--sel` pointer states and inset or unclipped focus rings (matching `.ib` buttons).
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/09-find-controls-alignment-and-input.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.terminal-find input` line 790 and `.terminal-find button` line 792).

### 10. Split image preview clips `Reload preview ⌘R` and `…` off the header; preview error and truncated-file recovery buttons lose button borders/tone, and `…` sits low
- Where: `preview`, `failing` (720 px, default, WebKit), `many` (720 px, default, Chromium), and split image / truncated-text previews (720 px, default, WebKit); `div.pv-h`, `div.pv-s button.btn`, `div.pv-cut button.btn`, and `button.btn.pv-more`.
- Seen: In a ~324 px split image preview (`E4`), `Show original size`, `Reload preview ⌘R`, and `…` exceed the header width and get clipped by `.pv-h { overflow: hidden }`, slicing `⌘` in half and cutting off `R` and `…` completely (`@container (max-width: 280px)` has not triggered yet). In `preview failing` (`Reload preview`) and truncated text `.pv-cut` (`Open in editor`), `.pv .btn { box-shadow: none; color: var(--fg2) }` strips borders and dims labels on body recovery buttons so they look like plain grey text, and `Open in editor` sits indented 12 px right of the sentence above it (`padding-inline: 12px`). In `preview many` (`018-hover`), the `…` glyph sits noticeably below vertical centre inside its `33.5 × 24 px` hover box.
- Expected: Header actions should collapse to `…` before clipping off the right edge; `.pv-h`-only flat button overrides should not strip borders/contrast from recovery `.btn` controls in `.pv-s` and `.pv-cut`; and `…` should sit optically centered in its button.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/10-preview-header-clip-and-flat-buttons.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.pv .btn` line 226 should scope to `.pv-h .btn`; `@container (max-width: 280px)` line 811 is too narrow when `.pv-tools` holds two buttons; `ui/src/workspace/preview.tsx` `pv-more` uses text `…`).

### 11. Question strip below a terminal clips answers and `Reply` off the bottom when expanded at 360 px large, wraps `.meta` to two lines, drops vertical padding on wrapped answers, and styles `T` differently from `1`/`2`/`3`
- Where: `terminal`, `longest` (360 px, large, WebKit) and `many` (720 px, default, WebKit); `div.strip.attn`, `div.strip.attn > div.meta`, `div.ask-pane > div.qa > button.ans`, and `label.reply > kbd.keycap`.
- Seen: Expanding `.question-toggle` in the 360 px large split grows `.strip.attn` past the pane bottom with no internal scroll, pushing Answer 3 and the `Reply` input completely below the pane behind the footer rail. In narrow splits (`360 px` large), `.strip .meta` wraps both `Claude Code asks` and `2 min ago` onto two lines (and in a narrow split during tab drag, `ResultStrip` `.strip .meta` wraps `12:40 PM` and clips `−1` at the right edge). When a focused or hovered answer expands to 3 lines (`137.5 × 63 px`), `padding: 0 8px` leaves `0 px` vertical padding so text ascenders and descenders touch the focus ring and hover background, while the `1` keycap vertically centers on line 2 instead of aligning with line 1. At 720 px, `1`, `2`, `3` keycaps inside buttons have no background box while `T` inside `<label class="reply">` retains a `--raised` pill box in the same left column.
- Expected: Expanding a long question must stay reachable (capped `max-height` with scroll); `.strip .meta` should keep single-line metadata cleanly; wrapped `.ans` rows should add `padding-block` and top-align their keycap with line 1 (matching `.qa.rows > .ans` in `parts.css:258`); and all shortcut keycaps in the same answer column should share one treatment.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/11-question-strip-clip-wrap-and-keycaps.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.strip` line 193 lacks `max-height` / `overflow-y: auto`; `.strip .meta` line 196 lacks `white-space: nowrap`; `.ask-pane .qa .ans:is(:focus-visible,:hover)` line 818 lacks `padding-block` and `align-items: baseline`) and `ui/src/parts.css` (line 306 `button kbd.keycap` excludes `label.reply kbd.keycap`).

### 12. Result pane: `Keep` label sits left of centre, `Result`/retry buttons sit 0 px below prose, empty `Changes` draws a blank bordered band, and narrow `Changes` diffs misalign edges and overflow
- Where: `result`, `many` (720 px, default, Chromium), `longest` (360 px, large, WebKit), `empty` / `one` / `failing` (720 px, WebKit), and `Changes` view (720 px & 360 px split, WebKit); `button.key` (`Keep`), `section.result-pane > section > button.btn` (`Result`), `.files`, and `.code`.
- Seen:
  - `Keep` (`52 × 24 px`) inherits `.key`'s asymmetric `padding: 0 12px 0 8px`, visibly shifting the text-only label to the left.
  - The secondary `Result` button (`59 × 24 px`) sits `0 px` below `"The build matches its agreed picture."`, so its focus ring touches the text descenders; in `result failing`, `Read result again` touches the failure line above it and the `<Failed>` line sits flush against the header controls.
  - In `result empty`, `.files` renders an empty bordered band and hairline even when zero files exist.
  - In `Changes`, left edges step across four different x-offsets (`24 px` heading, `40 px` `.code h4`, `44 px` `.file`, `72 px` hunk header); at 360 px split, the diff table overflows right beyond `.code h4`, two fixed `48 px` line-number columns (`96 px` total) crush code into ~10 characters per line, and `.file .path` truncates filenames down to `...ts` / `....ts`. (Also in `result longest 360`, narrowing the window leaves the active `Result` tab scrolled out of view in Pane 1's `.tabs`.)
- Expected: Text-only `.key` buttons should use symmetric horizontal padding; buttons following prose need vertical margin (`var(--sp2)`–`var(--sp3)`); `.files` should not render when empty; and `Changes` should share one left alignment rail and stay within narrow split bounds without fixed `96 px` line-number gutters crushing the code.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/12-result-pane-spacing-padding-and-diff.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`.key` line 71), `ui/src/workspace/package-result.tsx` (button spacing), `ui/src/workspace/sheets.tsx` (line 168 renders `.files` unconditionally), `ui/src/workspace/window.css` (`.files` / `.code` lines 626–644), and `ui/src/workspace/deck.tsx` (line 148 only scrolls `.tabw.on` on `[id]` change, not resize).

### 13. Composer `Start` key leaves an ~30 px void after `↵`, `Draw` is 16 px tall with no hover feedback, one row mixes heights/radii into a skinny `24×34` key, and narrow splits crush the input
- Where: Project Composer (`terminal` `many` Project tab, 720 px, 360 px large, and narrow split, WebKit) and Capture Composer (`New task`, 720 px & 360 px large, WebKit); `button.key.lg`, `span.capture-action`, `button.cap-draw`, `.cap-agent`, `.board-task-chip`, `.mic`, and refusal message.
- Seen:
  - Because `.capture-action::after { content: "Save for later" }` reserves ~92 px and centers `Start`, an ~30 px empty gap opens between `↵` and `Start` in both Capture Composer and Project Composer (even though Project Composer never switches to `"Save for later"`).
  - In Capture Composer, `Draw` (`.cap-draw`) measures `28.9 × 16 px` at 720 default (`33.1 × 18 px` at 360 large), below the 24 px target minimum, with `padding: 0` and identical rest and hover appearances.
  - On Project Composer's single row, controls mix heights and corner radii: `24 px` `.cap-agent` (`8 px` radius), `24 px` `.board-task-chip` (`3 px` radius), `24 px` `.mic`, and `34 px` `.key.lg` (`8 px` radius). Below `680 px` container width (`D6-360-large`), `.key.lg` drops its label and shrinks horizontally to `24 px` while keeping `34 px` height (forming a tall skinny vertical pill), squeezing the textarea to ~50 px wide; in a ~140 px narrow split (`A11`), the textarea collapses to 1–2 characters (`D / e / sc`).
  - Refusal copy (`"The project folder is not available."`) sits ~2 px above the bottom rail with zero bottom padding and misaligned from the controls above it.
- Expected: `Start` should not inherit a ~30 px gap where `"Save for later"` cannot occur (or should align cleanly with `↵`); `.cap-draw` should be at least 24 px tall with a `:hover` state matching neighbour quiet controls; controls sharing one compact row should share height and radius (matching `24 px` at narrow widths) and wrap gracefully before collapsing the text field to 1–2 characters; refusal copy needs bottom padding and aligned left edge.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/13-composer-start-gap-draw-target-and-row.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`.capture-action::after` line 222, `.cap-draw` lines 274–280), `ui/src/workspace/project.css` (`.project-composer` lines 160–179; `.task-actions .key` keeps `height: var(--ctl-l)` when narrowed to `min-width: var(--ctl-h)`).

### 14. Project Composer agent picker loses its popover padding and border, clips row focus rings flat at both sides, and wraps status text under the agent icon
- Where: Project Composer agent picker (`terminal` `many` Project tab, 720 px default & 360 px large, WebKit); `div.cap-row.cap-list.agent-list:popover-open` and `[role="option"]`.
- Seen: Computed styles on the open popover in Project Composer show `padding: 0px` and `border: 0px none` (`300 px` wide), because `.capture.raised .cap-row` (`window.css:319`, specificity `0,3,0`) overrides `.agent-list:popover-open`'s `padding: var(--sp2); border: 1px solid var(--line2)` (`parts.css:297`, specificity `0,2,0`). Each option stretches the full `300 px` width flush to the popover edges, so keyboard focus on `Codex 1 working` clips flat on both left and right edges. On row 1 (`Claude Code`), `"3 working, one needs you"` wraps onto line 2 flush left directly underneath the Claude Code star icon instead of aligning under `"Claude Code"`.
- Expected: `.agent-list:popover-open` should keep its `8 px` padding and `1 px` border so option rows and their keyboard focus rings have full breathing room inside the popover, and wrapped secondary status text should align with the agent name column rather than under the icon.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/14-agent-popover-clip-and-wrap.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.capture.raised .cap-row` line 319 overrides `.agent-list:popover-open` because `rings.tsx:125` gives the popover class `cap-row`) and `ui/src/parts.css` (lines 297–304).

### 15. Terminal link hover tooltip overlaps the `.term-more` scrollback pill, uses bare `"it"`, and omits floating surface styling
- Where: `terminal`, `one` (720 px, default, WebKit, scrolled back 96 lines with `⌘` held over `src/rehearsal/timer.css`); `div.term-link` and `button.btn.term-more`.
- Seen: `.term-link` (`x: 14–471.6, y: 486–508`) and `.term-more` (`x: 304.8–415.0, y: 484–508`) both sit at `bottom: 10px` with `z-index: var(--layer-bar)`, so hovering a path while scrolled back paints `.term-link` directly on top of `↓ 96 lines ⌘↓`. The hint text reads `"⇧ shows it in Finder"`, using bare `"it"`. The tooltip also paints flat `--bg` (`#0a0a0b`) with an inset border and no drop shadow.
- Expected: `.term-link` and `.term-more` must never collide (for example, offset `.term-link` above `.term-more` when scrolled back); the hint must name its thing instead of bare `"it"` (e.g. `"⇧ shows file in Finder"`, owner rule); and floating tooltips should use `--raised`, `--floating-edge`, and `--floating-shadow` (Handbook Rule 4).
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/15-terminal-link-overlap-and-copy.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.term-link` line 170, `.term-more` line 175) and `ui/src/workspace/terminal.ts` (line 212).

### 16. Title bar `.project-label .full-path` hover popover is sliced in half by vertical pane dividers and intercepts clicks on the tab strip beneath it
- Where: `terminal`, `many` (1180 px & 720 px, default, WebKit) and `longest` (360 px, large, WebKit); `div.win > main.main > header.bar > span.crumb.project-label > span.full-path`.
- Seen: Hovering the project name opens `.full-path` (`y: 37–71`) directly over the tab strip (`y: 38–67`). Because `.bar` creates a stacking context at `z-index: var(--layer-bar)` (2) below `.divider`'s `z-index: var(--layer-menu)` (3) inside `.deck`, the vertical pane divider draws straight through the popover. In addition, `.full-path` has `pointer-events: auto`: `elementFromPoint` at the centre of the `Project` tab hits `span.full-path`, keeping the popover open and blocking clicks onto tabs beneath it when moving downward from the title bar.
- Expected: Hover path popovers must paint above pane dividers and set `pointer-events: none` (or not sit over clickable tabs as a pointer-capturing child) so they never block clicking the tab strip below.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/16-project-label-divider-slice.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.bar` line 72 `z-index: var(--layer-bar)`, `.divider` line 177 `z-index: var(--layer-menu)`, and `.project-label .full-path` line 833 missing `pointer-events: none`).

### 17. `Focus pane` mode hides all other panes with no visible indicator or on-screen way back
- Where: `terminal`, `many` (720 px, default, WebKit) after activating `Focus pane` (`__ws.command('focus')`); `main.main > header.bar` and `div.deck`.
- Seen: Activating `Focus pane` reduces `visiblePanes` from 3 to 1 and expands the active pane to fill `.deck`, while the title bar (`Cuegrid ~/projects/cuegrid`, Draw, Split right, Split down, New task) and tab strip show zero visual indication that other panes are hidden or how to restore the split.
- Expected: When panes are hidden by `Focus pane`, a quiet indicator or toggle in the title bar / pane chrome should make the focused state obvious and offer a one-click way back alongside the shortcut.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/17-focus-pane-no-indicator.png
- Kind: polish
- Likely place: `ui/src/workspace/deck.tsx` and `ui/src/workspace/main.tsx` (bar chrome when `ui.focus` is true).

### 18. Sidebar slide-out animation leaves a 224 px black void, flashes two `Show sidebar` icons at once, and snaps all terminal panes 224 px left on the final frame
- Where: `terminal`, `many` (720 px, default, WebKit, 30 fps film `motion/sidebar-slide.webm`); `.win[data-slide=out] .side`, `.bar .lead`, and `.deck`.
- Seen: On frame `0046` (start of collapse), `.bar .lead` immediately mounts a second `Show sidebar` button while `.side-top`'s toggle is still sliding away. Across frames `0046`–`0049`, `.side` slides left via `translateX` while `.main` / `.deck` remain fixed at `x = 224`, exposing a widening empty black gap. On frame `0052`, the entire title bar and split terminals snap `224 px` left in a single frame.
- Expected: Collapsing the sidebar should keep a single sidebar toggle icon and either overlay `.deck` cleanly during the slide (`.win.peek` style, already covering full-width `.main`) or smoothly coordinate the transition without a 224 px black void and abrupt terminal jump at the end.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/18-sidebar-slide-jump-and-double-icon.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (lines 7–15 `.win[data-slide=out] .side` keeps the `224px` grid track until the animation ends) and `ui/src/workspace/main.tsx` (mounts `.bar .lead` toggle while `.side` is still animating out).

### 19. Closing confirmation sheets (`close-tab`, `stop`, `close-workspace`) strips `esc` and `⌘⌫` keycaps on the first exit frame, shifting footer buttons ~70 px right mid-fade
- Where: `close-tab` (shared `Frame` exit used by `stop` and `close-workspace`; 720 px, default, WebKit, 30 fps film `motion/sheet-close-tab.webm`); `.sheet.leaving .sh-f`.
- Seen: Comparing resting frame `0048` with the first exit frame `0063` after pressing `Escape`, both `esc` and `⌘⌫` vanish immediately when the leaving sheet clone is created, causing `Cancel` and `Stop and close` to jump ~70 px to the right in the middle of the fade-out.
- Expected: A closing sheet should fade out visually unchanged from its final open frame without stripping keycaps or reflowing its footer buttons mid-animation.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/19-sheet-exit-keycap-jump.png
- Kind: fault
- Likely place: `ui/src/workspace/sheets.tsx` (line 320 clones the closing sheet as `inert` without preserving `[data-held]`, triggering `[data-keys]:not([data-held]) kbd.keycap { display: none }` in `ui/src/parts.css:242`).

### 20. Tab drag ghost (`.drag-ghost`) renders as a flat rectangle with no floating edge or shadow
- Where: `terminal`, `many` (1180 px, default, WebKit) while dragging a tab; `div.drag-ghost`.
- Seen: During tab drag, `.drag-ghost` draws only flat `background: var(--sel)` (`#1a1a1d`) with no border/edge and no shadow, causing it to visually merge into the tab strip and terminal surfaces beneath it.
- Expected: Floating overlays should carry `--floating-edge` and `--floating-shadow` (Handbook Rule 4) so the dragged tab visibly separates from the pane underneath.
- Picture: /Users/eneas/projects/tapped-work/closeup/2-terminal/crops/20-drag-ghost-no-floating-edge.png
- Kind: polish
- Likely place: `ui/src/workspace/window.css` (`.drag-ghost`, lines 186–187).

## Clean
- `close-tab`, `stop`, and `close-workspace` confirmation sheets (static states): across all 5 states (`empty`, `one`, `many`, `longest`, `failing`), 3 widths (`360`, `720`, `1180`), and Chromium + WebKit inventories, titles wrap cleanly, long session lists scroll all the way to the last item without hiding it (`close-workspace longest 360 large` verified scrolled to bottom with top hairline and scroll-fade mask working), footer buttons have consistent 24 px height, clear hover/focus/press feedback, and proper red danger styling (`Stop and close` / `Stop session`). (Only the exit-fade keycap jump is reported in Finding 19.)
- Terminal multi-line selection (`G4`): clean high-contrast highlight across wrapped lines with no clipping or offset artifacts.
- Terminal slim scrollbar and `.term-more` scrollback pill standalone (`G1`–`G3`): hairline `2 px` scrollbar slider appears only while scrolling and fades cleanly; `↓ 96 lines ⌘↓` pill is centered, 24 px tall, with clean hover and keyboard focus states (only colliding when `.term-link` opens simultaneously, reported in Finding 15).
- Terminal plain-hover link suppression (`G5`): holding no modifier suppresses pointer underline/hand on URLs and file paths while preserving xterm's dashed underline on OSC 8 hyperlinks, matching design rules.
- Pane split dividers (`A9`–`A10`): clean 1 px `--seam` at rest, smooth accent hover band, crisp live resize without visual tearing, and clean drop-zone overlays (`.drop` and `.drop.at-tab`) during tab dragging.
- `ResultStrip` at wide widths (`B10`, 720 px): aligned icon, summary, diffstat, and `Review result` key with clean spacing.
- Countdown enter and Undo transition on a single-pane terminal (`motion/countdown-enter-undo.webm`): enters cleanly and clears cleanly on `Undo` without flicker when the row fits its pane.
- Sidebar session rows (`X6`–`X8`): crisp icon alignment, clean swap from timestamp to close `×` on hover without shifting the title start, and complete `outline-offset: -2px` focus ring.
