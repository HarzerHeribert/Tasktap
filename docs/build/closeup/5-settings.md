# Close-up: Settings (all nine sections), by Sonnet 5.5

Pictures: `/Users/eneas/projects/tapped-work/closeup/5-settings/shots/` (states opened by my own scripts), `/Users/eneas/projects/tapped-work/closeup/5-settings/inv/` (parts inventories). Scripts: `/Users/eneas/projects/tapped-work/closeup/5-settings/*.cjs`. Engine for everything marked "WebKit" is Playwright WebKit at pixel ratio 3 (stills at 2). Fixture data is the app's own (`craft-scenes.cjs`).

## Looked at

- Inventories (`inv/<section>-many-720-chromium`, `inv/<section>-longest-360-webkit`, large text): all nine sections, `parts.json` flags read for all 18; contact sheets looked at: thoughts-many (2 of 2), thoughts-longest page, agents-longest (2 of 2), agents-many page + stills, behaviour-longest (2 of 2), models-longest (sheet 2 of 3), about-longest (sheet 2 of 3); the other sheets I only read through their flags in `parts.json` (no small targets, no cut-by-ancestor, no overlaps except the About licence buttons under the scrolled nav, which is a scroll artefact) and through my own larger pictures of the same controls. Sheet-looking is therefore NOT complete for: models-many, projects, voice, appearance, terminal (both widths), about-many, models-longest sheets 1 and 3, about-longest sheets 1 and 3.
- Whole-screen stills (WebKit, 720; 2x): empty, one, failing, many for all nine sections (`shots/still-<section>-<state>-720.png`) and many at 1180 for all nine. I viewed: agents (all four), behaviour (many, failing, empty, one), models (all four), projects (empty, failing, many), voice (all four), appearance many, terminal many, about many, thoughts (one, failing, many, copy without global keys), plus 1180 for behaviour and about. Appearance, terminal and thoughts have identical empty/one/failing pictures to many (hash-checked) except thoughts one/failing.
- Navigation: rest, hover, Tab focus, Arrow focus, Cmd-4 jump (720); horizontal strip with cut last tab (360).
- Recorder (Tasks, Voice): rest, listening, one modifier held, two held, refusal for a clash with Tasktap's own key, refusal for a key taken by the system, refusal for Cmd+single key, success with "Use ^⌥Space" appearing, Escape leaving it, and the hidden-keycap state (finding 2).
- Choice menus (opened, Arrow, Escape, Enter, focus return): Return key, Delete finished tasks (including a 12345-day value at 360), role menus in Agents, Behaviour "Before ending a running session", Colour, Voice languages (4 of 8 disabled at the limit), Voice where-it-turns-speech-into-text, Models agent-model chip; Projects project menu (3 items, 720 and 360 large, no fault found: opens under its chip, left edge on the chip).
- Agents: role chips and menu, agent details for both agents (version, account, start command, Light/Standard/Heavy ladders), "Add your own agent" form with refusal, Cancel (focus returns to Add), "Check now" loading and after, failing state with "Sign in" (720 and 360 large).
- Behaviour: hover (remove x), focused/expanded sentence, edit and commit, Tab order (switch, text, remove), remove x keyboard focus, Add a sentence, typed, saved, removing the added one, empty and one-sentence lists, 720 and 360 large.
- Appearance: Colour menu (720, 360), Hue slider focus by keyboard, drag to both ends, hover, Lumen on, Effects hint in the foot, microphone try (headless WebKit leaves it waiting for a permission; only the dimmed "asking" key could be photographed).
- Models: Change (fields open, focus lands in Address), Use with empty address (refusal), Cancel (focus returns to Change), Set up in the empty state with typed address, switch save, ChatGPT sign-in click (key unchanged in the fixture). Local-model "Remove" was not pressed.
- Voice: empty with Download model pressed (Downloading 0% and red Stop), languages menu, where-menu, "At a speech service" opens the consent sheet (720 and 360 large), Escape returns to Settings.
- Projects: names field focus and typing, folder path keyboard focus, switch.
- Terminal: font field focus and typing, switch off, size choice.
- About: update row in 9 states (looking, unknown, current, downloading, installing, restarting, restart_failed, failed, off) at 720 and 360, Check again from failed, release notes open, licences open, scrolled to the bottom (last row fully reachable: pane scroll height ends 16 px above the foot), 360 large.
- Not covered: "Remove working copy" in Projects does not exist in this build (searched `ui/src`: no such key; the pane has only Project, Folder, Keep the plan in Git, Write AGENTS.md, Other names, Agent working folder); a real microphone permission; real model download progress; the notch; the native Mac window; the Windows tab display row (hidden on Mac); recorded films and frames of animations (no film was made; only still states).

## Findings

### 1. Row labels are cut with an ellipsis while the value column is mostly empty
- Where: every Settings section with long labels, 720 px, default text, Chromium and WebKit. Tasks ("Key to start a task, from any ...", "Open Tasktap when the com...", the three answer keys), Behaviour ("Before ending a running ses..."), Agents ("Check which agents are sign..."), Voice ("Where your speech become...", "Key to hold while you talk" at 360), Terminal ("Show bold text in brighter co...", "Space between lines in termi..."). `.set .t`.
- Seen: label column is a fixed 190 px (grid `190px 316.4px`); `.t` has scrollWidth above clientWidth. The value column (316 px) holds a key of 55 to 122 px, so more than 190 px stand empty beside a cut label. At 1180 px the same labels fit.
- Expected: "Label columns take the width of their longest label; they do not truncate while the value column has room" (handbook 3.3).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/t-rec-rest.png (and /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-behaviour-many-720.png)
- Kind: fault
- Likely place: `ui/src/workspace/window.css` `.set` grid-template-columns; `ui/src/workspace/form.tsx` Row.

### 2. Every key cap in the Settings sheet vanishes (and the recorder key shrinks) once focus falls to the page body
- Where: Voice, empty state, after pressing "Download model" (the pressed key is replaced by "Stop", so focus is lost); About, failed update, after "Check again" (key replaced). WebKit, 720. `button.rec` in "Key to hold while you talk", also all recorders on Tasks in the same condition (Chromium inventory "rest" crops show the same: only "Change").
- Seen: before, `⌥Space Change` 111 px wide; after, `kbd.keycap` is `display:none`, the key reads just "Change" and is 55 px wide, so the recorded shortcut (the setting's value) is no longer shown anywhere. `document.activeElement` is BODY after the click; no focus ring anywhere. The rule `[data-keys]:not([data-held]) kbd.keycap{display:none}` hides every cap inside the sheet when the keyboard is not inside it.
- Expected: a recorder always shows its current shortcut; focus after an action that removes the pressed key goes to a neighbour (the Stop key, the switch), not to the body.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/vo-rec-wk-initial.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/vo-rec-wk-after.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ab-720-failed.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ab-720-after-check.png
- Kind: fault
- Likely place: `ui/src/parts.css:242`, `ui/src/page.ts markHeld`; `ui/src/workspace/consent.tsx OnThisMac act()`; `ui/src/workspace/update.tsx` failed/current branches.

### 3. Menu choice mark is a bent bracket "[" at the left edge
- Where: every menu opened from a chip (Return key, role menus, Colour, Languages, Models), WebKit, 720 and 360. `.surface-menu button[aria-checked=true]`.
- Seen: the checked item has a 2 px inset bar (`box-shadow: 2px 0 inset`) that follows the item's rounded corner and ends as a "[" with curled tips; with a focused neighbour its ring touches the bar. The keyboard focus ring of the next item fills the menu width and touches the menu border.
- Expected: a straight lit edge or a plain mark; an inner ring one step inside the menu edge (rule 3, corners).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-menu-1.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-menu-kbd.png
- Kind: polish
- Likely place: `ui/src/workspace/` menu styles for `.surface-menu` (form.css).

### 4. Role chips in Agents lose their agent mark and chevron at narrow width
- Where: Agents, many, 360 px, large text (and default text), WebKit: "Draws the plan", "Challenges the plan", "Builds packages", "Checks the result". `.set.agent-role > div.c > button.surface-chip`.
- Seen: the mark `svg.amark` and the chevron span are `display:none` (width 0), the chip is just a grey box with "Codex" in it, indistinguishable from a read-only value; the same row at 720 shows mark and chevron. Other chips at 360 (Return key, Delete after) keep their chevron.
- Expected: a key that opens a menu keeps its chevron at every width (rule: acted-on surfaces look worth pressing); the agent's own mark stays (handbook 1.6).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-360-chip.png, /Users/eneas/projects/tapped-work/closeup/5-settings/inv/agents-longest-360-webkit/page.png
- Kind: fault
- Likely place: `ui/src/workspace/window.css` narrow rules for `.agent-role .surface-chip` / `.amark`.

### 5. The chevron in every menu chip sits about 4 px below the text's centre line
- Where: all chips, 720 and 360, WebKit; measured on Agents "Claude Code ⌄" at pixel ratio 6.
- Seen: chip centre 16.0 px, text ink centre 16.4, chevron ink centre 20.25 (it spans 18.3 to 22.2 px, hanging below the baseline at 20.8).
- Expected: icon on the text's optical centre line (handbook 4, review brief).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-chip-evidence.png
- Kind: polish
- Likely place: `ui/src/workspace/form.tsx MenuChip` (`<span aria-hidden>⌄</span>`, a text glyph) and its CSS.

### 6. The Hue slider shows no keyboard focus
- Where: Appearance, Colour = Custom, many, WebKit, 720 (and 360). `input.hue`.
- Seen: Tabbing onto it (`:focus-visible` true) gives `outline: none`; neither thumb nor track changes. Arrow keys move the hue by 1 (thumb moves 1 px), also without any ring.
- Expected: every focusable control shows the focus ring that the neighbouring chip, switch and keys show (1.33 px light outline).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ap-slider-kbd.png
- Kind: fault
- Likely place: slider rules for `input.hue` (window.css / form.css).

### 7. After an Arrow key in the Settings navigation the focus ring is gone
- Where: any section, WebKit, 720: focus the "Tasks" tab (ring shown), press ArrowDown or Cmd-4.
- Seen: the next tab is selected and has the keyboard (`document.activeElement` is `#set-tab-agents`) but `:focus-visible` is false, outline `0px none`; only the selection fill remains.
- Expected: the same ring as after Tab.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/nav-tab-focus.png (ring), /Users/eneas/projects/tapped-work/closeup/5-settings/shots/nav-arrow2.png (no ring)
- Kind: fault
- Likely place: `ui/src/workspace/settings.tsx go()` (`page.focus` set by script, after a re-render) and `.set-nav button:focus-visible`.

### 8. The sheet's text starts on three different left edges
- Where: all sections, 720, WebKit. "Settings" title x = 32 px; nav text x = 24; the foot hint (shown on hover or focus of a row) about x = 36; labels x = 169.6.
- Seen: title, nav items and foot text share no edge.
- Expected: columns share edges (handbook 3.7).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ev-topleft.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ev-foot.png
- Kind: polish
- Likely place: `ui/src/workspace/sheets.tsx` Frame header and `.sh-f` padding against `.set-nav button` padding.

### 9. Behaviour sentence list: doubled hairlines, hairlines that stop short, and edges off the page's columns
- Where: Behaviour, many, 720 and 1180, WebKit. `.sentence-list > .behaviour-sentence`.
- Seen: each sentence has a line above and below its text and the lines of neighbours stand about 8 px apart, so a pair of lines appears between two sentences instead of one; the lines start right of the switch (not under it) and end 52 px short of the pane edge where the page's row hairlines run full width; "46 words a run" is right-aligned to the pane edge, 35 px beyond the list's right edge.
- Expected: one hairline between rows, full width like the rows above (flat rows between hairlines).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ev-hairlines.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-behaviour-many-720.png
- Kind: polish
- Likely place: `ui/src/workspace/behaviour.css` `.sentence-text`, `.sentence-list`.

### 10. New-sentence field and its key
- Where: Behaviour, press "Add a sentence", 720 and 360, WebKit. `input.text[aria-label="New start sentence"]`.
- Seen: the field is two bare hairlines with no placeholder; it starts under the switch column (x = list left edge) while the sentences' text starts about 70 px further right; the "Add a sentence" key disappears and nothing replaces it until a character is typed, then "Save sentence" appears (the list grows by one key height). No Cancel; Escape works.
- Expected: field text on the sentence column; a visible next step at every moment (one key).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/be-720-add.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/be-720-add-typed.png
- Kind: polish
- Likely place: `ui/src/workspace/behaviour.tsx` (`adding`, `draft.trim()` condition), `behaviour.css`.

### 11. Switch rows in Projects are 8 px shorter than every other Settings row
- Where: Projects, many, 720, WebKit. "Keep the plan in Git" and "Write AGENTS.md" (`.project-settings .set`) are 41 px high; all other rows in all sections are 49 px (Terminal and Appearance switch rows are 49).
- Expected: one row height.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ev-proj-rows.png
- Kind: polish
- Likely place: `ui/src/workspace/project-settings.tsx` / `.project-settings` CSS.

### 12. Projects, empty state: the whole pane is blank
- Where: Projects, empty, 720, WebKit.
- Seen: nothing at all right of the navigation, no row, no sentence, no key (the pane renders `null` without folders).
- Expected: a screen shows what exists and at most one next step; a section with nothing to show should say so by one key (for example Find folder), or be omitted from the list.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-projects-empty-720.png
- Kind: polish
- Likely place: `ui/src/workspace/projects.tsx` (`if (!p) return null`).

### 13. Failure lines in Behaviour, Models and Projects hang in the pane's gutter and are shorter than a row
- Where: Behaviour failing, Models failing, Projects failing (error between Folder and Other names), 720, WebKit. `Failed` outside a `Row`.
- Seen: the red dot is 3 px from the navigation divider (outside the 16 px page gutter), the line is about 28 px high where rows are 49 px, and it sits flush under the hairline. Thoughts failing renders its failures inside rows (label, dot, sentence, key below), a different shape.
- Expected: the failure at the place of the failure, on the label column, row height (handbook 2.5).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-behaviour-failing-720.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-models-failing-720.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-projects-failing-720.png
- Kind: polish
- Likely place: `behaviour.tsx`, `models.tsx` (`readError`), `project-settings.tsx`.

### 14. Two treatments of a failure sentence
- Where: Voice failing ("The speech model could not be read." in red text, key "Try again") against Models, Behaviour, Projects, About, Thoughts (red dot, muted text). WebKit, 720.
- Expected: one sign for one meaning (handbook 7); red is for the failure mark.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ev-voice-failing.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ev-models-failing.png
- Kind: polish
- Likely place: `consent.tsx OnThisMac` (`<Failed class="v warn">`) against `class="hint err"` and plain `Failed`.

### 15. Own-agent form: the refusal stands under the wrong field
- Where: Agents, many, "Add your own agent", press "Add" empty, 720 and 360, WebKit.
- Seen: "Give the agent a name of up to 40 characters." appears under "Command that runs it", while the Name field is the empty one; at 360 an empty 70 px band follows before Add/Cancel.
- Expected: the reason beside the field it is about (rules: Refused).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-720-own-refused.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-360-own-refused.png
- Kind: fault
- Likely place: `ui/src/workspace/agents.tsx Own` (single `error` under the Command row; empty `<Row name="">` for keys).

### 16. A refused shortcut pushes the rows below it down
- Where: Tasks, recording a key that clashes (Control-Option-J, or Command-K, or a key the system holds), 720, WebKit.
- Seen: the red sentence stands under the recorder inside the row, the row grows from 49 to about 68 px (two lines for "Tasktap already uses that combination to go to an agent's question."), everything under it moves. The rule shows the reason beside the field; the row also keeps the sentence until the next try.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/t-pane-after-clash.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/t-pane-after-taken.png
- Kind: polish
- Likely place: `form.tsx Recorder` (`<Refused class="hint err">`).

### 17. The foot hint is cut with an ellipsis, at both widths
- Where: Appearance "Effects" row hovered: one line at 720, two lines at 360 large, both ending in "…" ("...While Reduce Motion or Low Power Mode is on…", "…everything that moves by itself…"); Tasks "Delete finished tasks after" at 360 ("with thei…"); Agents rows at 360. WebKit.
- Seen: the sentence that says what a choice does cannot be read in full anywhere; the foot is the only place it is said.
- Expected: hint shown fully (it is the one place that explains a row), or the cut text one interaction away.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ap-720-effects-hint.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ap-360-effects-hint.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/t-menu-360.png
- Kind: fault
- Likely place: `ui/src/workspace/sheets.tsx` foot (`.sh-f`) clamp.

### 18. The Colour chip and its menu show no colour
- Where: Appearance, many, 720 and 360, WebKit. The segmented form draws a swatch per palette (`<i class="sw">`), but at these widths the row is the chip: "Custom ⌄" and a menu of the words Chrome, Chromatic, Warm, Cool, Custom.
- Expected: a colour choice that shows its colours.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ap-720-colourmenu.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ap-360-colourmenu.png
- Kind: polish
- Likely place: `form.tsx Choice` (`names = wordsOf(label)` drops the swatch), `settings.tsx AppearancePane`.

### 19. Agent details: no hairlines, a repeated version, and Model/Effort fields start at different x
- Where: Agents, many, open a row with the chevron, 720, WebKit. `.ag-d .set`.
- Seen: the ten detail rows (Version, Account, Start command, Light/Standard/Heavy with Model and Effort) have 0 px borders while the main rows carry 1 px lines; "Version Claude Code 2.1.326" repeats the version shown in the row head; the two hairlines of each field (top and bottom) read as a ladder of lines; Model fields start at x 414.4 and Effort fields at 411.3 (labels 34.8 and 31.7 px wide).
- Expected: rows between hairlines; columns share edges.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ev-ag-detail.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-720-detail2.png
- Kind: polish
- Likely place: `agents.tsx Ladder` (`label.fld`), agents CSS `.ag-d`.

### 20. Agent list rows are off the settings columns
- Where: Agents, many, 720 and 360 large, WebKit.
- Seen: at 720 the agent mark is at x 174.6 (labels at 169.6), the version column at 387.6 (values at 371.6, a 16 px offset against the role chips above); at 360 the "Add your own agent" row's plus is at x 39 against the agent marks at 25 and its text at 60 against the names at 52.
- Expected: columns share edges.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-agents-many-720.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ag-360-detail1.png
- Kind: polish
- Likely place: `window.css` `.line.ag`, `.fold-l`.

### 21. About: the keys that follow values start at a different x in every row
- Where: About, many, 720 and 1180, WebKit: "Agents ›", "Models ›", "Voice ›", "Tasks ›" start at x 980, 711, 826, 942 (2x picture), because each key follows its value text.
- Expected: keys on one edge (handbook 3.7).
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-about-many-720.png
- Kind: polish
- Likely place: `settings.tsx AboutPane` (`<span class="v">` then `<To>`).

### 22. Voice at 360 large: the first row neither stacks nor keeps its label
- Where: Voice, longest, 360 px, large text, WebKit: "Where your speech becomes text" with a long speech service name.
- Seen: label cut to "Where your speec..." beside a 148 px value column that wraps the service text onto nine lines, while the next rows ("Key for speech.example", "Languages you speak") stack their label above their control at full width.
- Expected: one layout rule for a row at a width: stack when the answer is long.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/inv/voice-longest-360-webkit/page.png
- Kind: fault
- Likely place: `window.css` narrow `.set` rules; `consent.tsx Speech`.

### 23. Models at 360 with a long model name: the row's label has no width
- Where: Models, longest, 360 large, WebKit, row "Agents on the local model": grid `0px 292px`, label width 0, so the row has no readable label; its chip and switches are indented 12 px from the page column. "The helper does" is cut to "The helper ..." beside its switches.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/mo-360-longest-agents.png
- Kind: fault
- Likely place: `window.css` `.set` grid at narrow widths with a wide control (`min-content` of `.model-jobs`).

### 24. Speech-service consent: the key field's placeholder is cut in the middle of a word
- Where: Voice, many, choose "At a speech service", 360 large, WebKit. Placeholder "Paste a key, if the service wants one" reads "…wants on" (field 240 px).
- Expected: ellipsis or a shorter text; no clipped word.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/vo-360-key-placeholder.png
- Kind: fault
- Likely place: `consent.tsx` (`Key`, `placeholder`), `.terms input.text`.

### 25. Models, empty: the helper is Off but its job switches look on and active
- Where: Models, empty, 720, WebKit: "The helper runs on" shows a single option box "Off"; below, five switches are on and fully lit; "Agents on the local model: No local model".
- Expected: a part that does nothing right now looks inactive; one lone option should not be drawn as a choice.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-models-empty-720.png
- Kind: polish
- Likely place: `models.tsx` (`fieldset.model-options` not disabled when provider is off).

### 26. The same kind of choice is a segmented row in one section and a dropdown chip in another
- Where: Behaviour and Tasks use chips ("Do the task and leave a note ⌄", "Sends the task ⌄") at 720; Agents "New tasks start with", Models "The helper runs on", Appearance, Terminal show the segmented form for 2 to 5 options; the choice depends on whether the options' text joins to more than 23 characters. At 1180 Behaviour is segmented too.
- Expected: one treatment for a choice among a few at a given width.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-behaviour-many-720.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/still-models-many-720.png
- Kind: polish
- Likely place: `form.tsx Choice` (`compact` rule).

### 27. At 360 the rows follow no single rule for label above or beside the control
- Where: 360 large, WebKit: Agents "Check which agents are signed in" wraps to its own line above "Check now", while "Check which agents are sign..." elsewhere truncates; Projects "Agent working fold..." and its chip "A copy when bu..." are both cut while "Project" and "Folder" stack; Appearance "Text size", "Form", "Effects", "Microphone" stack, "Colour" and "Lumen" do not.
- Expected: one rule; a row is one line high or stacks.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/inv/projects-longest-360-webkit/page.png, /Users/eneas/projects/tapped-work/closeup/5-settings/shots/ap-360-effects-hint.png
- Kind: polish
- Likely place: `window.css` narrow `.set` rules.

### 28. Models, Change: the old address shows twice
- Where: Models, many, press "Change" under "Local model", 720: the row keeps "http://127.0.0.1:11434/v1" as a value above the Address field that holds the same text.
- Picture: /Users/eneas/projects/tapped-work/closeup/5-settings/shots/mo-720-change.png
- Kind: polish
- Likely place: `consent.tsx OwnRow` (value span stays while `own.open`).

## Clean

- Switches (all sections): rest, hover, focus, pressed; 30 x 24 px; focus ring complete; the off state is clearly off (Terminal, Appearance, Tasks, Models, Behaviour sentence off).
- Segmented choices (Text size, Form, Effects, terminal size and line space, agent start, helper runs on): the selected box is clear; no layout shift when selected changes; Arrow keys move the choice.
- Close key and nav items: rest, hover, focus, press (inventory sheets); no small targets in any of the 18 inventories (all controls at least 24 px high).
- Menus: they open from their chip, left edge on the chip, stay inside the window at 360; Escape closes and returns focus to the chip; Enter on an item commits and closes; Return key and role menus behave identically.
- Recorder: rest, listening ("Press the keys" + esc with the lit edge), held modifiers, "and a key", success and "Use ^⌥Space" appears; Escape leaves recording without closing the sheet.
- About: all nine update states fit one row (restart_failed wraps its key under the sentence), no clipped text, last row reachable, release notes and licence blocks scroll inside the pane.
- Behaviour edit cycle: focus, expand, edit, blur saves, add, remove; focus after remove goes to a neighbouring sentence.
- Terminal pane at 720 and 360: no cut except the intended long font name.
- Terminal pane at 720 and 360, Appearance and Projects at 720: no horizontal overflow seen in the pictures I looked at.
