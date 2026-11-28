# Close-up: popups, sheets and menus, by Antigravity

## Looked at
- `capture`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement across 360/720/1180 px × default/large WebKit, tall viewport (720×380, 360×400) with 15-project `Places` list, inline `Places` and `WeightList` pickers (720 default, 360 large, no-match filter), `For later` destination switch, Follow-up sheet (`open({kind:'capture', session})`), `Tab`/`Shift+Tab`/`Escape` focus trap and return, and 30 fps open/close and mid-entry interrupt films in WebKit.
- `agent-menu`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes in WebKit and Chromium with empty vs non-empty draft (`.capture.has`), keyboard focus on options and `Standard`, 7+ agents with local models (`qwen3:4b`) and signed-out rows at 720 default and 360 large, no-match search filter, and 30 fps open/close film in WebKit.
- `move`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement across 360/720/1180 px × default/large, keyboard focus on row 1 at 360 large WebKit, and `Tab`/`Shift+Tab`/`Escape` focus trap.
- `reply`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement, long wrapping question and long choices (720 default, 360 large WebKit), `confirm`, `terminal`, and `text` question variants, two-step `Escape` from `.reply input`, and `Tab`/`Shift+Tab` focus trap.
- `session`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement, tall scrollable history (720×380 top and bottom scroll), 5-button worktree copy state with diffstat (720 default, 360 large WebKit), and `Tab`/`Shift+Tab`/`Escape` focus trap.
- `settle`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement and keep-while-running confirmation (`Stop the session and keep?`, 720 default WebKit).
- `send`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement, 13-project scrollable list (rows 10+ keycap alignment), and `Tab`/`Shift+Tab`/`Escape` focus trap.
- `speech`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement, tall scroll (720×420 top and bottom), `Another server` HTTP warning, empty-field validation error, existing saved-key state (`Turn off`) and edited state (`Use this service`), and `Tab`/`Shift+Tab`/`Escape` focus trap.
- `close-tab`, `stop`, `close-workspace`: inventories at `many` 720 px default Chromium and `longest` 360 px large WebKit; stills of `empty`, `one`, `failing` (720 px WebKit) and `many` (1180, 720, 360 large WebKit); probes for placement across 360/720/1180 px × default/large, scrim over workspace title bar (1180 WebKit), WebKit vs Chromium `Tab`/`Shift+Tab`/`Escape` focus trap on `stop`, and 30 fps `stop` open/close film in WebKit.
- `startup` core-update (`incompatible`, `draining`, `restarting`): inventories at 720 px default Chromium and 360 px large WebKit; stills at 720 and 1180 px WebKit; probes for `Restart now` hover/disabled colours in WebKit, plus `newer-core`, `read-error`, `action-error`, and live `retiring` banner over Home (720 WebKit).
- Menus (`MenuChip` popovers and native context menus): opened and photographed WebKit `MenuChip` popovers across `settings-models`, `settings-agents`, `settings-voice`, `settings-projects`, compact `settings-thoughts` and `settings-appearance` (360 large), `registry`, and `pad`, verifying keyboard arrows and `Escape` focus return. Native macOS `NSMenu` context menus (`sidebar-project`, `sidebar-session`, `terminal-tab`, `project-tab`, `tab-add`, `preview-tab` via `ui/src/workspace/menu.ts` `popup()`) could not be photographed in headless Playwright without the Tauri native host; their rendered item lists, shortcuts, separators, and disabled states were audited programmatically via `__ws.menu.dry = true`. The 600 ms `Frame` Return guard (`.sh-held`) only triggers when an already-mounted sheet's `↩` action changes asynchronously without user input, so it did not appear on initial sheet mount.

## Findings

### 1. Tab and Shift+Tab leak focus out of every popup onto `document.body` in WebKit, skipping buttons and breaking Escape dismissal
- Where: `stop`, `capture`, `reply`, `session`, `move`, `send`, `speech` (all sheets with buttons), `many`, 720 px, default text, WebKit; dialog `div.popup-layer > div.sheet.sm:nth-of-type(2)` and footer buttons `div.sheet.sm:nth-of-type(2) > footer.sh-f > span.sh-r > button.act:nth-of-type(1)` / `button.act.danger:nth-of-type(2)`.
- Seen: In `stop` (and identically in `session`, `move`, `send`, `reply`, `capture`, `speech`), pressing `Tab` once focuses the first button (`esc Cancel`, `inSheet: true`), and pressing `Tab` a second time lets macOS WebKit skip subsequent `<button>` controls and drops `document.activeElement` onto `BODY` (`inSheet: false`, `held: false`). All keycaps (`esc`, `⌘⌫`) disappear immediately and pressing `Escape` leaves the sheet stuck open (`sheetKind: "stop"`, `sheetInDom: true`). `Shift+Tab` leaks out of `.sheet` the same way. (In Chromium, `Tab` advances to `⌘⌫ Stop session` and `Escape` closes the sheet cleanly.)
- Expected: `Tab` and `Shift+Tab` must cycle across every focusable control inside the active `.sheet` without ever leaving it, and `Escape` must always dismiss the sheet on WebKit (the Mac app's engine).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/01-focus-trap-escape-stop.png
- Kind: fault
- Likely place: `ui/src/workspace/sheets.tsx` (`Sheets` `trap` listener only calls `e.preventDefault()` at index `-1`, `0`, or `all.length - 1`, leaving intermediate steps to native WebKit Tab, which skips `<button>` by default on macOS; `Frame` attaches `onKeyDown={keys}` only to `.sheet`).

### 2. Long answer choices in `reply` overflow horizontally, clip mid-letter, and push the `Talk` button off-screen
- Where: `reply`, long choices state, 720 px default and 360 px large, WebKit; `div#sheet-body.sh-b > div.ask-notch > div.qa.rows > button.ans` and `div.reply > button.mic`.
- Seen: Answer buttons stay on one line (`white-space: nowrap`) and expand to `681 px` inside a `480 px` sheet at 720 px default (`shbScrollW: 689`, `shbClientW: 480`, extending `209 px` past `sheetRight: 600`) and `767 px` inside a `328 px` sheet at 360 px large (`shbScrollW: 775`, `shbClientW: 328`, extending `447 px` past `sheetRight: 344`). Text clips mid-letter at the sheet's right edge with no wrapping or ellipsis, and `.reply` stretches to the same overflowing width so its `Talk` microphone button is pushed completely off-screen.
- Expected: Choice labels wrap cleanly inside the sheet width (matching `.qp` and `.qd` above them) without horizontal overflow, and `.reply`'s `Talk` button stays anchored inside the right edge of the sheet.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/02-reply-long-choices-overflow.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`.ans` sets `white-space: nowrap`) and `ui/src/workspace/window.css` (`.sheet .ask-notch .qa`).

### 3. `capture` popup spills outside its frame and below the window when the destination list is taller than the viewport
- Where: `capture` with open destination picker (`Places`, 15 projects), 720×380 px default and 360×400 px large, WebKit; `div.popup-layer > div.sheet.sm.bare:nth-of-type(2) > div#sheet-body.sh-b`.
- Seen: `.sheet` stops at `max-height: calc(100dvh - 32px)` (`348 px` at 380 px tall; `368 px` at 400 px tall), but `.sheet.bare .sh-b` sets `overflow: visible`, so the destination list paints straight over the sheet's bottom border and extends below the viewport (`listBottom: 793 px` in a `380 px` viewport; `879 px` in a `400 px` viewport) with no scrolling, leaving lower projects and `For later` unreachable.
- Expected: A popup taller than the window stays inside `.sheet` and scrolls its body cleanly (matching `session`, `speech`, and `send`).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/03-capture-tall-places-overflow.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.sheet.bare .sh-b { overflow: visible }`).

### 4. Danger buttons (`.btn.danger`) lose their red colour and turn bright white on hover and press
- Where: `startup incompatible`, `startup draining`, `startup restarting`, 720 px default (WebKit & Chromium) and 360 px large (WebKit); `Restart now (ends 2 sessions)` (`body.native-host.workspace-navigation > main.main.waiting-core > section.core-update > button.btn.danger:nth-of-type(2)`).
- Seen: At rest and focus, `Restart now (ends 2 sessions)` is red (`rgb(240, 113, 110)`). On hover and press, its text turns bright white (`rgb(242, 242, 243)`), matching the non-destructive `Wait for sessions to end` button beside it. When disabled while under the pointer in `startup restarting` (WebKit), it stays dimmed grey instead of dimmed red.
- Expected: A destructive key that ends running sessions must remain red (`--fail`) in hover, press, and disabled states (matching `.act.danger` in `stop`, `settle`, `close-tab`, and `close-workspace`).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/04-danger-btn-turns-white-hover.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`:is(.btn,...,.cap-list button):hover { color: var(--fg) }`, specificity `(0,2,1)`, overrides `.btn.danger { color: var(--fail) }`, specificity `(0,2,0)`).

### 5. Agent picker popover inherits a four-sided chromatic lit border and square corners from `.cap-row`
- Where: `agent-menu`, `many`, 720 px default, WebKit (whenever `#capture-input` has text, `.capture.has`) and Chromium (whenever open, via `:focus-within`); popover `div.cap-row.cap-list.agent-list`.
- Seen: Because `.agent-list` carries class `cap-row`, `.capture:is(:focus-within,.has) .cap-row` applies `border-image: linear-gradient(90deg, ...)` across all four edges of the floating menu and cancels its `6 px` border radius into sharp 90° corners.
- Expected: Plain `1px solid var(--line2)` with `6 px` rounded corners (`--r2`), matching `.surface-menu` and `.agent-list` when empty in WebKit; owner's rule permits the chromatic lit edge only on white keys and marking lines.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/05-agent-menu-chromatic-border.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`.capture:is(:focus-within,.has) .cap-row` and `.agent-list:popover-open`).

### 6. `Draw` button in `capture` and `agent-menu` is 16–18 px tall with zero padding and missing hover and pressed states
- Where: `capture` and `agent-menu`, `many` 720 px default Chromium (`29×16 px`) and `longest` 360 px large WebKit (`33×18 px`); `Draw` (`form.capture.has > div.cap > div.cap-row.task-actions > button.cap-draw:nth-of-type(2)`).
- Seen: `Draw` measures only `16 px` high at default text (`18 px` at large text) with `0 px` padding so its focus outline hugs the glyphs, and its rest, hover, and pressed states are visually identical. Neighbours on the same row (`Cuegrid` `28 px`, `Talk` `28 px`, `Start` `24 px`) all meet `>= 24 px` and show clear hover and pressed fills.
- Expected: Target height at least `24 px` (`docs/ui-rules.md` rule 6), horizontal padding matching adjacent controls, and distinct hover and pressed states.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/06-capture-draw-small-nostates.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`.cap-draw`).

### 7. `Key` input in `speech` is 240 px wide instead of 360 px like `Address` and `Model`, clipping its placeholder at 360 px large text
- Where: `speech`, `many` 720 px default Chromium and `longest` 360 px large WebKit; `Key` (`div.terms > div.set:nth-of-type(4) > div.c > input.text`).
- Seen: `Address` and `Model` use `.text.wide` (`360 px` at 720 px; `304 px` full column width at 360 px), while `Key` uses `.text` (`240 px` fixed). At 360 px large text, `Key` stops `64 px` short of the fields above it and truncates `"Paste a key, if the service wants one"` mid-word to `"Paste a key, if the service wants on"`.
- Expected: `Key` shares `.text.wide` (`min(100%, 360px)`) with `Address` and `Model` so all three form fields align on the right and the placeholder fits cleanly.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/07-speech-key-narrow-clipped.png
- Kind: fault
- Likely place: `ui/src/workspace/consent.tsx` (`Key` `<input class="text">` missing `wide`).

### 8. In `session` at <= 520 px, rows 2–3 keep a 190 px label column that misaligns them by 8 px and makes the worktree copy label collide with the diffstat
- Where: `session`, `longest` and worktree 5-button state, 360 px large (and 720 px default), WebKit; metadata rows `div.sx > div.line`.
- Seen: At 360 px large text, row 1 (`Claude Code`) matches `@media (max-width:520px)` (`cols: 20px 134.3px 141.7px`, `iconX: 33`, `labelX: 52`), while rows 2 (`Model`) and 3 (`A copy of ...`) lack `.sx-turns` and stay on `28px 190px minmax(0,1fr) auto` (`iconX: 39`, `labelX: 60` — `8 px` further right). On row 3, the hardcoded `190 px` label column squeezes column 3 (branch name) to `0 px` (`28px 190px 0px 78px`), hiding the branch completely and making `"A copy of The rehearsal t..."` overlap `"4 files +180 −1"` (`t...es +180 −1`). At 720 px default, `.line` has `gap: 0`, so the truncated copy label touches the branch name with `0 px` separation.
- Expected: All `.sx .line` rows share one aligned icon/label grid and non-zero column gap at both wide and narrow widths, with no overlapping text.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/08-session-narrow-grid-overlap.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.line` and `@media(max-width:520px)` `.sx .line:has(.sx-turns)`).

### 9. `speech` unencrypted HTTP warning renders in muted grey instead of amber, and its validation error mixes a red dot with amber text
- Where: `speech` (`Another server` with `http://127.0.0.1:8080`, and empty `Address`/`Model` submit), 720 px default, WebKit; `p.hint.warn[role=alert]` and `p.warn[data-sign=failed]`.
- Seen: The unencrypted HTTP alert renders in muted grey (`rgb(124, 125, 132)`, `--fg3`) instead of amber (`--asks`), looking like passive helper text. Submitting empty `Address`/`Model` renders a red failure dot (`--fail`) beside amber text (`--asks`, `A speech service needs an address and a model.`), combining two conflicting semantic colours in one sign.
- Expected: The HTTP warning renders in amber (`--asks`), and a `Failed` validation sign uses one consistent failure colour (`--fail`) for both dot and label (matching `Failed` signs elsewhere).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/09-speech-warn-and-error-colors.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.set .hint { color: var(--fg3) }` beats `.warn`) and `ui/src/workspace/consent.css` (`.sheet .terms > p.warn { color: var(--asks) }` beats `[data-sign=failed]`).

### 10. `move` sheet renders an empty dialog with a dangling preposition when only one pane exists
- Where: `move`, `one`, 720 px default, WebKit; `div.sheet.sm > header.sh-h`, `div#sheet-body.sh-b`.
- Seen: The dialog title reads `Move “Fix the flaky export test” to`, followed directly by an empty body, the footer divider, and `esc Cancel`, with zero destinations listed.
- Expected: Either do not offer `move` when no destination pane exists, or show a complete title and a clear one-line statement that no other pane is open (`docs/ui-rules.md` — a screen shows what exists).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/10-move-one-empty-dialog.png
- Kind: fault
- Likely place: `ui/src/workspace/sheets.tsx` (`Move` sheet).

### 11. First choice row's focus ring top edge is clipped and wrapped focused choices have 0 px vertical padding in `move` and `send`
- Where: `move` and `send`, `longest`, 360 px large, WebKit; `div.sheet.sm:nth-of-type(2) > div#sheet-body.sh-b > div.choices > button.act:nth-of-type(1)`.
- Seen: `.choices` has `0 px` top padding (`padding: 0 12px 8px`) inside `.sh-b { overflow: auto }`, slicing off the entire top edge of row 1's `1.5 px` focus ring (`outline-offset: 1px`). When a long choice expands to multiple lines on `:focus-visible`, `.act` retains `padding: 0 8px` (`spanTopGap: 0`, `spanBotGap: 0`), so wrapped text touches the bottom of the outline.
- Expected: All four sides of the focus ring remain visible unclipped, and wrapped focused choices keep vertical padding (`>= 4 px`) inside their outline.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/11-move-choice-focus-clip.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` (`.choices` and `:focus-visible` wrapping rule) and `ui/src/parts.css` (`.act`).

### 12. `#capture-input` max-height under-counts vertical padding, slicing the 4th line's ascenders into view at 360 px large text
- Where: `capture`, `longest`, 360 px large, WebKit; `div#sheet-body.sh-b > form.capture.has > div.cap > textarea#capture-input`.
- Seen: `max-height: calc(3 * round(22px * var(--ts), 1px) + 20px)` resolves to `95 px`, while actual padding is `12px + 12px = 24 px` and line-height is `25 px` (`3 × 25 + 24 = 99 px`, `4 px` taller than `max-height`). With 4+ lines (`scrollH: 124`, `clientH: 95`), the top pixels of line 4 peek beneath line 3 cut horizontally in half.
- Expected: `max-height` accounts for the full `24 px` vertical padding (`+ 24px`) so exactly 3 lines sit cleanly inside the box without sliced ascenders from line 4.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/12-capture-textarea-4th-line-clip.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`.cap textarea` `max-height`).

### 13. Agent picker search input slams into the popover's left border, misaligns the search icon and empty state, and jumps 200+ px upward while typing
- Where: `agent-menu` (7+ agents), 720 px default and 360 px large, WebKit; `div.agent-list > label.cap-find` and `p.cap-empty`.
- Seen: `#agent-find` inherits `margin-left: -8px` inside `.agent-list:popover-open` (`padding: 8px`), pushing its left edge flush against the popover border (`findBox.left: 137` vs popover `left: 136`) while stopping `9 px` short on the right (`427` vs `436`), and offsetting the search icon `8 px` left of the agent icons (`145` vs `153`). Typing a non-matching query places `"No agent by that name."` flush at `x = 41` (`8 px` left of icons) and causes the popover to teleport from below the trigger (`y = 297`) to above it (`y = 149` at 720 px; `y = 148` at 360 px) mid-typing as its height shrinks.
- Expected: The search field spans evenly inside the popover's `8 px` padding with its icon aligned to the option icons (`x = 153`), and the popover keeps a stable anchor side while the user types into its filter.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/13-agent-menu-search-and-jump.png
- Kind: fault
- Likely place: `ui/src/parts.css` (`.cap-find`) and `ui/src/rings.tsx` (`AgentList` popover placement).

### 14. `CoreUpdate` merges heading, core status, and state text into one flat unpunctuated line, splits its buttons across lines, keeps a stale headline while restarting, and sits at 50% height with 0 px radius
- Where: `startup incompatible`, `startup draining`, `startup restarting` (plus `newer-core`, `read-error`, and live `retiring` banner), 720 and 1180 px default and 360 px large, WebKit & Chromium; `section.core-update`.
- Seen: `<strong>` inherits `font-weight: 400`, so `Finishes updating when running work ends`, `Core earlier build, 2 live sessions`, and `Restarting the core…` run together on one line in identical `400 13px rgb(242,242,243)` separated only by an `8 px` gap and no punctuation. In `restarting`, the headline still says `Finishes updating when running work ends` right next to `Restarting the core…`. In `incompatible` at 720 px, `Wait for sessions to end` stays on line 1 while `Restart now (ends 2 sessions)` wraps alone to line 2 on the left. On `waiting-core`, `.core-update` sits vertically at `ratioY: 0.5` (`y = 337` in 760 px) with `border-radius: 0px`.
- Expected: Distinct title vs status hierarchy (bold title, muted secondary status), an accurate headline while restarting, action buttons kept together on one keys row, `border-radius: var(--r2)`, and 1/3 vertical placement matching popups.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/14-core-update-flat-and-stale.png
- Kind: fault
- Likely place: `ui/src/workspace/core-update.tsx` and `ui/src/workspace/window.css` (`.core-update`, `.waiting-core`).

### 15. Popup dismissal strips keycaps on frame 1 of the exit fade, jumping buttons rightward mid-animation
- Where: All sheets (`stop`, `capture`, etc.) on `Escape` dismissal, 720 px default, WebKit (`motion/popup-stop-open-close-wk/frames/0074.png` → `0075.png`, `motion/popup-open-close-wk/frames/0081.png` → `0086.png`).
- Seen: On the first exit frame after pressing `Escape`, the cloned fading sheet loses `[data-held]`, hiding every `<kbd class="keycap">` (`esc`, `⌘⌫`) immediately (`display: none`) while the sheet is still fading out, causing `Cancel`, `Stop session`, and `Close` to jump ~30–35 px right mid-fade.
- Expected: The exit clone preserves its last painted state (keeping keycaps visible or locked) so labels do not jump horizontally during the 140 ms fold-out.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/15-exit-keycap-jump.png
- Kind: fault
- Likely place: `ui/src/workspace/sheets.tsx` (`Sheets` exit clone keeps `data-keys` without preserving `data-held`) and `ui/src/parts.css` (`[data-keys]:not([data-held]) kbd.keycap`).

### 16. Popover menus (`.agent-list` and `.surface-menu`) pop in and out in one frame with zero motion
- Where: `agent-menu` (`div.cap-row.cap-list.agent-list:popover-open`) and all `MenuChip` dropdowns (`div.surface-menu`), 720 px default, WebKit (`motion/agent-menu-open-close-wk/frames/0080.png` → `0081.png`, `0092.png` → `0093.png`).
- Seen: At 30 fps, the agent picker jumps from closed (`0080`) to 100% opacity and final size in one frame (`0081`), and disappears in one frame (`0092` → `0093`). Neither `.agent-list:popover-open` nor `.surface-menu` defines any transition, animation, or `@starting-style`.
- Expected: `docs/ui-rules.md` rule 10 specifies: "Menus enter in 220 ms. ... Both leave in 140 ms."
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/16-menu-no-motion.png
- Kind: polish
- Likely place: `ui/src/parts.css` (`.agent-list:popover-open`) and `ui/src/workspace/form.css` (`.surface-menu`).

### 17. Agent picker truncates local model names at 60% width into empty space, wraps status under the icon with 0 px vertical padding, and leaves signed-out icons white
- Where: `agent-menu` (7 agents + local models at 360 px large, and `failing` at 720 px default), WebKit; `div.cap-row.cap-list.agent-list > div.agent-options > button`.
- Seen: `.agent-name { max-width: 60% }` cuts `Claude Code on qwen3:4b` to `Claude Code on qwen...` at 360 px large text while leaving ~100 px of unused space on the right. Multi-line readings (`3 working, one needs you`) wrap directly beneath the Claude icon with `padding: 0 8px` (`0 px` top/bottom padding). In `failing`, signed-out `Claude Code` renders amber text next to a white starburst inside the menu, contradicting the trigger button directly below which tints both icon and text amber.
- Expected: Agent names use the available row width before ellipsizing, wrapped readings align under the agent name with vertical padding, and signed-out menu rows tint their icon consistently with the trigger.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/17-agent-menu-truncation-and-wrap.png
- Kind: polish
- Likely place: `ui/src/parts.css` (`.agent-list [data-s=off] span`, `.agent-list:popover-open .agent-name`, `.agent-list:popover-open [role=option]`).

### 18. Agent picker `Standard` and `Sign in` rows shift text 4 px right of agent names, and `Standard`'s top divider curves downward at both ends
- Where: `agent-menu`, `many` and 7-agent state, 720 px default & 360 px large, WebKit; `div.cap-row.cap-list.agent-list > button.cap-agent.cap-weight` and `button.sign`.
- Seen: Agent option labels start at `spanX: 173` (720 px) / `69` (360 px), while `Standard` and `Sign in to OpenCode…` start at `spanX: 177` / `73` (`4 px` further right). In addition, `button.cap-agent.cap-weight` keeps `border-radius: 8px` (overriding `.cap .agent-list .cap-weight { border-radius: 0 }`), so its `border-top: 1px solid var(--line)` divider droops downward into curved corners at both ends.
- Expected: All rows inside `.agent-list` share one text column (`spanX: 173` / `69`), and the divider above `Standard` is a straight horizontal hairline.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/18-agent-menu-weight-divider-shift.png
- Kind: polish
- Likely place: `ui/src/way.css` (`.cap .agent-list .cap-weight`) and `ui/src/parts.css` (`.cap-agent`, `.agent-list .sign > .i`).

### 19. Scrim double-dims the workspace title bar (`.bar`) when any sheet is open, creating a brightness seam against the sidebar header
- Where: Every popup over the workspace (`capture`, `stop`, `session`, etc.), 1180 px & 720 px default, WebKit; `div.win.dimmed > main.main > header.bar::after`.
- Seen: `.popup-layer` (`z-index: 4`) already dims the entire window with `.scrim` (`rgba(0,0,0,0.5)`), and `.win.dimmed .bar::after` stacks a second `rgba(0,0,0,0.5)` layer onto `.bar` (75% total darkening), creating a visible brightness step at the vertical seam between `.side-top` (50% dimmed) and `.bar` (75% dimmed).
- Expected: A single uniform scrim across `.side-top` and `.bar` with no double-darkening seam.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/19-scrim-double-dimmed-topbar.png
- Kind: polish
- Likely place: `ui/src/workspace/window.css` (`.win.dimmed .bar::after`).

### 20. Every `MenuChip` dropdown draws curved `(` marks on checked items, opens 0 px flush against its trigger, and uses a low-hanging Unicode `⌄` chevron
- Where: All `MenuChip` controls across Settings (`Models`, `Agents`, `Voice`, `Projects`, compact `Thoughts`/`Appearance`), `Registry`, and `Pad`, 720 px default & 360 px large, WebKit; `button.surface-chip` and `div.surface-menu`.
- Seen: `.surface-menu button[aria-checked=true]` paints `box-shadow: inset 2px 0 var(--accent)` on a button with `border-radius: 3px`, producing curved `(` brackets on checked items that double up against `:focus-visible` on a focused checked item; the menu sits `0 px` flush against the chip border (`gapAnchorToMenu: 0`, vs `4 px` on `.agent-list`); and `.surface-chip` uses raw Unicode `⌄` which hangs low near the baseline instead of optical centre.
- Expected: A straight selection mark (or check) that does not curve around corners or collide with focus rings, a small `4 px` separation between trigger and popover matching `.agent-list`, and `<I n="chev" />` centred optically like `.cap-agent` and `.cap-to`.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/20-menuchip-brackets-chevron-flush.png
- Kind: polish
- Likely place: `ui/src/workspace/form.css` (`.surface-menu`, `.surface-menu button[aria-checked=true]`) and `ui/src/workspace/form.tsx` (`MenuChip`).

### 21. `speech` form rows always stack vertically and jut 4 px left of the title and prose at every width, and its last line sits 4 px above the footer
- Where: `speech`, `many` & `longest`, 360, 720, and 1180 px, WebKit & Chromium; `div.sheet.md > div#sheet-body.sh-b > div.terms > div.set` and `div.seg > button`.
- Seen: `.sheet.md` is `640 px` wide (`--sheet-m`), which is always `<= 660 px`, so `@container settings-sheet (max-width:660px)` always triggers even at 1180 px, stacking labels over fields and changing `.set` `padding-inline` to `12 px` (`--sp3`) while the sheet header, intro prose, and `Data sent to` block use `16 px` (`--sp4`) — shifting `Service`, `Address`, `Model`, and `Key` `4 px` left. At the bottom of the scrolled body, `Sent to ...` sits only `4 px` (`gapToFooter: 4`) above the footer hairline. Also, `.seg button` (`OpenAI`, `Groq`, `Another server`) has no `:active` pressed fill (hover and press look identical).
- Expected: Consistent `16 px` left margin across header, form rows, and prose; breathing room (`12–16 px`) above the footer divider; and distinct pressed feedback on `.seg` buttons.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/21-speech-4px-left-shift-and-bottom-cramp.png
- Kind: polish
- Likely place: `ui/src/workspace/window.css` (`@container settings-sheet (max-width:660px)`), `ui/src/workspace/consent.css` (`.terms`), and `ui/src/parts.css` (`.seg button`).

### 22. `capture` `Start`/`Send` key strands the return arrow 30 px left of the label, and at 360 px the `Talk` mic sits flush on the left edge of its button
- Where: `capture` (New task and Follow up), `many` 720 px default Chromium & WebKit and `longest` 360 px large WebKit; `form.capture.has > div.cap > div.cap-row.task-actions > button.key:nth-of-type(4)` and `button.mic:nth-of-type(3)`.
- Seen: On `Start` (`122×24 px`), the return icon sits `8 px` from the left edge while `Start` sits `30.2 px` away (`rightPadTextToEdge: 38.2 px`) because `.capture-action::after { content: "Save for later" }` reserves extra width inside the text span alone; the same `30 px` gap appears on `Send` in Follow up. At 360 px (`@container (max-width:440px)`), `.mic` drops `padding-inline` to `0` (`24×28 px`) without `justify-content: center`, gluing its `16 px` icon to the left edge (`svgLeftGap: 0 px`, `svgRightGap: 8 px`) off-centre inside its hover pill and focus ring.
- Expected: Icon and label stay grouped tightly (`4–6 px` gap) centred inside the white key, and the narrow `Talk` mic icon is horizontally centred (`svgLeftGap === svgRightGap === 4 px`).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/22-capture-start-gap-and-narrow-mic.png
- Kind: polish
- Likely place: `ui/src/parts.css` (`.capture-action`) and `ui/src/workspace/window.css` (`@container (max-width:440px)` `.sheet.bare .cap-row .mic`).

### 23. Inline `Places` and `WeightList` rows in `capture` protrude 8 px past the left hairline while stopping 2 px short on the right
- Where: `capture` with open destination picker (`Places`) or weight picker (`WeightList`), 720 px default & 360 px large, WebKit; `div.cap-row.cap-list > button`.
- Seen: `.cap-list` spans `x = 136..584` (`448 px` at 720 px) and `x = 32..328` (`296 px` at 360 px), whereas its buttons span `x = 128..582` (`454 px`) and `x = 24..326` (`302 px`), overhanging the bottom hairline by `8 px` on the left while ending `2 px` short on the right (`margin-left: -8px; max-width: calc(100% + 6px)`).
- Expected: Symmetric left and right overhang (or flush alignment with both ends of the hairline).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/23-capture-inline-list-asymmetry.png
- Kind: polish
- Likely place: `ui/src/parts.css` (`.cap-list button`).

### 24. Footer `.act` buttons (28 px) and primary white `.key` buttons (24 px) have mismatched heights on the same row
- Where: `session` (`Open terminal` beside `Close`) and `speech` (`Allow` / `Use this service` beside `Not now` / `Close`), 360, 720, and 1180 px, default and large text, WebKit & Chromium; `footer.sh-f > span.sh-r > button.act:nth-of-type(1)` and `button.key:nth-of-type(2)`.
- Seen: Footer `.act` buttons are `28 px` tall (`--row-h`, `y: 493`) while the adjacent primary white `.key` on the same row is `24 px` tall (`--ctl-h`, `y: 495`), creating a `4 px` height step between neighbouring keys.
- Expected: Neighbouring action keys on the same footer row share one consistent height (`28 px` or `24 px`).
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/24-footer-key-vs-act-height.png
- Kind: polish
- Likely place: `ui/src/parts.css` (`.key`, `.act`).

### 25. `reply`'s `.reply:focus-within` chromatic underline runs directly across the bottom of the `Talk` button's focus ring
- Where: `reply`, `many` 720 px default Chromium and `longest` 360 px large WebKit; `div.qa.rows > div.reply > button.mic`.
- Seen: When keyboard focus lands on the `Talk` microphone button inside `.reply`, `.reply:focus-within`'s bottom chromatic rule (`border-image: var(--lit) 1`) cuts directly across the bottom edge of the button's white focus outline (`24×24 px` inside the `28 px` `.reply` row).
- Expected: Focus on the `Talk` button shows a clean, unbroken focus ring without the text field's bottom underline cutting across it.
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/25-reply-mic-focus-underline-cross.png
- Kind: polish
- Likely place: `ui/src/parts.css` (`.reply:focus-within`, `.reply .mic`).

### 26. `settle` keep-while-running copy uses bare "it" / "its" across sentences
- Where: `settle` (`keep` while session is running), 720 px default, WebKit; `div.sheet.sm > div#sheet-body.sh-b > p`.
- Seen: The body reads `"Claude Code is still running in its terminal. Its changes can be kept once it has stopped; its history stays."` — the second sentence uses `"Its"`, `"it"`, and `"its"` without naming Claude Code or the session.
- Expected: Owner's copy rule: every sentence names its thing (no bare "it").
- Picture: /Users/eneas/projects/tapped-work/closeup/6b-popups/crops/26-settle-bare-it-copy.png
- Kind: polish
- Likely place: `ui/src/changes.tsx` (`running()` / `Told`).

## Clean
- **Popup horizontal and vertical placement:** All 10 modal sheets (`capture`, `move`, `reply`, `session`, `settle`, `send`, `speech`, `close-tab`, `stop`, `close-workspace`) are horizontally centred (`hDiff: 0 px`) at 360, 720, and 1180 px across default and large text, and positioned exactly one third down the padded free room (`paddedRatioY: 0.333`, `ratioY: 0.342–0.349` on normal-height sheets). Home's chromatic `.band` is properly absent behind sheets.
- **Standard confirmation sheets (`close-tab`, `stop`, `close-workspace`, and `settle` default/discard states):** Clean typography, crisp hairlines, consistent keys-row ordering (`esc Cancel` left of the red destructive action), no white key on destructive confirmations, and correct use of red strictly for actions that end running work or discard work (while `speech`'s `⌘⌫ Turn off` is appropriately neutral grey).
- **Scrollable tall sheets (`session`, `speech`, `send`, `close-workspace`):** `.sh-h` and `.sh-f` remain pinned while only `.sh-b` scrolls, top/bottom fades (`data-more`) and scrolled header shadow appear properly, and scrolling to the bottom reveals the last row cleanly (`lastFullyVisible: true`).
- **`send` list with >9 projects:** Rows 10+ omit the shortcut digit while preserving the `30 px` keycap column so all project names align on one vertical edge (`spanX: 178`).
- **`reply` standard states (`confirm`, `terminal`, `text`, and `empty`):** Wrapping of multi-line questions (`.qp` and `.qd`) works cleanly across 360/720/1180 px; two-step `Escape` from `.reply input` moves focus to `[data-question]` first and closes on the second `Escape`, returning focus to the opener.
- **Layered `Escape` and scrim click dismissal:** Pressing `Escape` inside `capture`'s `AgentList` or `Places` closes only the inner picker and returns focus to `#capture-input`; a second `Escape` closes the sheet and returns focus to `.bar .newt`; clicking the scrim dismisses the sheet cleanly; `MenuChip` `Escape` closes the popover and returns focus to its trigger chip across every tested screen. Mid-entry popup interruption cancels the opening spring and folds out cleanly without orphaned split-light ghosts.
- **Native context menu definitions (`ui/src/workspace/menu.ts` via `dry=true`):** `sidebar-project`, `sidebar-session`, `terminal-tab`, `project-tab`, `tab-add`, and `preview-tab` emit clean, well-grouped item lists with appropriate separators, shortcuts, and disabled states (`Copy` disabled when no selection).
