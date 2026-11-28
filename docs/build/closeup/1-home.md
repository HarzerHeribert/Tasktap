# Close-up: Home, Earlier, agent picker, notch, Welcome and startup, by Sonnet 5.5

## Looked at
- Home: inventories `many` 720 Chromium (11 sheets; looked at sheets 1 and 11 and the page, the rest are the 199 repeated Rehearsal rows) and `longest` 360 large WebKit (both sheets and page); stills `empty`, `one`, `failing` at 720 WebKit and `many` at 1180; my own WebKit scripts at 3x/4x for hover, focus rings (toggle, New task, Earlier, Settings, sidebar Home and New project), double-hairline and key-gap crops, the For later row opened, usage failure row, usage at 720 and 1180, sidebar at 1180 (many) and 1180 large (longest), session and project row hover.
- Earlier: inventories `many` 720 Chromium and `longest` 360 large WebKit (sheets 1; page); stills at 720 (`empty`, `one`, `failing`) and `many` 1180; script: search typed, no-match, Escape, row hover, Keep/Review focus, scroll to the end, 360 large and 360 default overlap crops.
- Agent picker (New task sheet): inventories `many` 720 Chromium, `longest` 360 large WebKit; stills at 720 and 1180; script: opened the agent menu in `many` 1180, `failing` 720 and `longest` 360 large (ArrowDown, Escape, focus return), the project list at all three, Start disabled and enabled, field typing. The weight menu ("Standard") only exists inside the agent menu and was seen there.
- Notch: inventory `many` 720 and `longest` 360 (no controls), stills, my script at 4x next to a simulated 185 px cutout: count 5 and 1, large text, hover, keyboard focus, recording form (long label, four frames), and after recording.
- Welcome (projects, agents, voice): inventories `many` 720 Chromium and `longest` 360 large WebKit (sheets for agents and voice, pages), stills in all states, DOM positions of heading/key/Skip on each page.
- Startup: inventories and stills of waiting, incompatible, draining, restarting (720 WebKit; 360 large stills of the three core-update states); script: waiting at 1180 with New task clicked, and the arrival frames after `__fake.welcome()`.
- Toolbar row and status line: crops at 1180 and the focus/hover sheets.
- Not opened: the sidebar's context menus (a right click shows no menu in the fixture, native menu), native tooltips (`title`) for cut text, drag and drop, films and frame-by-frame animation checks (the motion crew has them), the real notch hardware and the real window (WKWebView) with its own Tab behaviour. Tab order itself could not be tested in Playwright WebKit (it does not tab to buttons; the host sets tabFocusesLinks), so keyboard focus was set programmatically after a key press.

## Findings
### 1. Home Projects rows: the status column starts at a different x in every row
- Where: Home, `many` 720/1180 and `failing` 1180, WebKit and Chromium; project rows (`main > .home ... button` rows 11-13 in parts.json), middle status text ("Plan, 0 of 2 parts tested").
- Seen: left edge of the middle text differs row by row. 1180 `many`: "Plan, 0 of 2..." at x=560, "Build, 4 of 6..." 558, "Vision, 2 of 4..." 560, and the 199 Rehearsal rows at x=586 (26 px further right than the first three). 1180 `failing`: "Build" at 534, "Vision" at 536, and the red mark of "Folder unavailable" at 564 (30 px right of "Build"). Rows that carry the right-hand readings ("3 need you", "1 working") and rows that carry none lay their columns out differently, so the column has no shared edge.
- Expected: a column shares one left edge in all rows (handbook 3.7); the Usage rows below also start their value column at another x (958 vs 945 at 1180).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-col-projects.png (also stills/home-many-1180.png)
- Kind: polish
- Likely place: ui/src/workspace/home.tsx, the project row grid.

### 2. Home Projects and Usage headings sit over a double hairline
- Where: Home, any state with Projects or Usage; 720, 360 large, 1180.
- Seen: under "Projects 202" there are two rules 8 px apart (heading rule and the first row's top rule); the same under "Usage". "Needs you" and "For later" show one rule only.
- Expected: one hairline between a heading and its rows, same in all four sections ("a hairline that stops short or doubles").
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-home-projects-rules.png
- Kind: polish
- Likely place: ui/src/workspace/home.tsx / home css, section heading border plus list border-top.

### 3. Needs-you sentence runs into the key: the ellipsis touches "Answer"/"Result"
- Where: Home Needs you rows with a long sentence, 720 default and 1180; WebKit and Chromium; rows 5 and 6 in parts.json (`clipped_text`, `ellipsis`).
- Seen: the "…" ends 2 px from the key's border (3x crop: text ends at 577, key border at 583). At 360 large the text ("k…") and the key border touch (0 px).
- Expected: at least the 8 px row gap between a text column and a key (ui-rules 2).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-home-needs-key.png (360 large: c-home360-names.png)
- Kind: polish
- Likely place: ui/src/workspace/home.tsx, needs-you row sentence column (needs a right gap or a min gap in the grid).

### 4. "Earlier" key and "Needs you" mark are on different edges than the rows below them
- Where: Home, 720 `many`, 1180, 360 large.
- Seen: the "Earlier" key ends at the section's outer edge (x=698 at 720) while the "Answer"/"Look"/"Result" keys below end 8 px inside it (x=690). The amber dot of the heading is at x=38 while the dots of the rows are at x=33 (5 px).
- Expected: columns share edges (handbook 3.7); the heading key and the row keys form one right edge.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-hdr-edge.png
- Kind: polish
- Likely place: ui/src/workspace/home.tsx / home css, heading row padding versus row padding.

### 5. For later rows: the real button is the 16 px text, focus ring wraps only the text
- Where: Home and Earlier "For later" rows; 720 default and 360 large; parts.json items 215/216 (720) and 016/017 (360): `small_target` 574.5x16 and 219.5x18.
- Seen: keyboard focus draws a small ring around the title text only (16-18 px high), while the Needs-you and Projects rows draw a ring around the whole 34 px row. Hover lights the whole row (c-later-hover-text.png), so the row looks like one target but the focus target is a text strip.
- Expected: a row the user acts on is one whole target with one focus ring (handbook 1.6, ui-rules 6: at least 24 px).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/inv-home-longest-360-webkit/parts/016-focus.png
- Kind: polish
- Likely place: ui/src/workspace/home.tsx `.later-title` button inside `.hr.later`.

### 6. A For later row grows and its content falls out of line when it opens
- Where: Home `failing` 1180 (same on the other widths): click "Try a warmer amber for the stage-light preview".
- Seen: the row jumps from 33 to about 40 px, pushing the rows below down. Inside it, the title (y=161 in the 3x crop) and the time ("12:05 PM", y=162) sit on the upper line while the keys "Send to project…" and "Drop" are centred 9 px lower; title, time and keys are on three different baselines. The unopened second row keeps its single line.
- Expected: a row keeps its height when its state changes; items on one row share a centre line.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-later-expanded.png
- Kind: fault
- Likely place: ui/src/workspace/home.tsx, `.hr.later` open state (keys appended in the same flex row; row min-height and align-items).

### 7. Usage failure row is glued to the Projects list and starts left of the column edge
- Where: Home `failing`, 720 and 1180 ("The agent usage could not be read." and "Read usage again").
- Seen: the row has no heading, no hairline and 0 px gap to the last project row's hairline (text 22 px under it); everything else is separated by 48 px between groups. Its red mark is at x=507 while the project names start at x=515 (3x crop 1180: 8 px left of the column).
- Expected: groups separated by more space than rows (ui-rules 2); a failure at the place it belongs, on the section's own column.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-usage-fail-row.png
- Kind: polish
- Likely place: ui/src/workspace/home.tsx, usage failure line.

### 8. Usage row cuts its reset time while the column before it has 160 px unused
- Where: Home `one` at 720 WebKit (usage row "codex 12.5 / 100% Weekly Resets Nov 17 at 1:00 …").
- Seen: "Resets Nov 17 at 1:00 AM" ends in an ellipsis at 720 although the gap between "Weekly" (ends x=365) and the start of "Resets" (x=528) is about 160 px empty. At 1180 the full text fits.
- Expected: running text shortens only when its row is out of room; the columns should give the long text the free space.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-usage-720.png
- Kind: polish
- Likely place: ui/src/workspace/home.tsx, usage row grid template (fixed centre column).

### 9. At 360 large the names are cut first and the explanatory columns stay
- Where: Home `longest`, 360 px, large text, WebKit; Needs you, Projects and Usage rows (parts 5-15).
- Seen: "ledger-…", "The re…", "fieldno…", "The rehearsa…" and "Claude Co" lose their name while the sentence ("The rehearsal timer k…"), the status ("Build, 4 of 6 …", "5-hour win…") and the detail column keep their share. Even a short name like "ledger-api" is cut to 6 characters.
- Expected: the least important column leaves first, the name and the key never leave (ui-rules 1, handbook 3.1, 3.3).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-home360-names.png, c-home360-usage.png
- Kind: polish
- Likely place: ui/src/workspace/home.tsx / home css, narrow-width column rules (drop the status or sentence column below a width, widen the name column).

### 10. Home toolbar and status line: focus ring of "Settings" is cut at the window's bottom edge
- Where: all screens with the status line; keyboard focus on "Settings" (key 69x24 at y=735..759 of 760), 720 and 1180, WebKit.
- Seen: the focus ring is closed on the left, right and top but its bottom line is missing; the key's box ends at the last pixel row of the window, so the ring (drawn outside the key) is cut. Same flush-to-edge at the left of the sidebar rows ("Home" row ring touches x=0).
- Expected: a focus ring that is complete (checklist "ring that is cut").
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-f-settings.png
- Kind: fault
- Likely place: ui/src/workspace/ status line key (`.status` / `.stat-settings`), give the key 2 px air or draw the ring inside.

### 11. Sidebar: three different right edges for the stage word and the time column
- Where: Home, sidebar at 1180 `many` (visible at any width with the sidebar open).
- Seen: stage words ("Plan", "Build", "Vision") of projects that have sessions end at x=200 (3x crop 599); the same word on the projects without sessions ("Rehearsal 1 … Vision") ends at x=206 (619); the session times ("2 min", "12:40 PM") end at x=211 (632). Three right edges in one column of rows.
- Expected: columns share edges (handbook 3.7).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-sb-stage-edges.png
- Kind: polish
- Likely place: ui/src/workspace/sidebar.tsx project row trailing slot (the hover count/action slot is reserved only for some rows).

### 12. Sidebar at large text: a session row shows two cut fragments ("The reh…  The …")
- Where: Home `longest`, text large, 1180, sidebar row of the first session of "The rehearsal ti…" (above "2 min").
- Seen: the title is cut to "The reh…" and a second mono fragment "The …" (a second text) stands before "2 min"; neither is readable. Other rows show only the title.
- Expected: a row drops the least important column first, it does not show an unreadable fragment of it.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-sb-large-fragment.png (context: c-sb-longest.png)
- Kind: polish
- Likely place: ui/src/workspace/sidebar.tsx session row (label plus secondary text).

### 13. Earlier's column is left-aligned and 82 px off the centre line Home uses
- Where: Earlier `many` at 1180 WebKit versus Home `many` 1180.
- Seen: Home's column is 812 px wide and centred in the pane (x=296..1108, pane centre 702). Earlier's column is 720 px wide, starts at x=260 and ends at 980 (centre 620): 36 px from the sidebar, 200 px of empty space on the right. Toggling Home and Earlier makes the content jump sideways.
- Expected: two neighbouring screens of one pane share one column treatment.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/stills/earlier-many-1180.png (Home: stills/home-many-1180.png)
- Kind: polish
- Likely place: ui/src/workspace/home.tsx Earlier column max-width/margin.

### 14. Agent picker: the Claude Code row wraps onto a second line
- Where: New task, agent picker open, Home `many`, 720 and 1180, default text, WebKit (menu is 300 px wide, row reading "3 working, one needs you").
- Seen: the first row is two lines: "Claude Code ⌘J" and under it "3 working, one needs you", indented 9 px from the icon; the highlight is double height while the "Codex  1 working" row below is one line. The same menu in `failing` ("3 working, signed out") fits on one line.
- Expected: a row is one line at every width; the least important column (the reading) shortens or leaves (ui-rules 1).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-am-many1180-agent.png
- Kind: fault
- Likely place: ui/src/capture.tsx agent menu row / reading span (white-space and menu width).

### 15. New task: the disabled "Start" key looks exactly like the enabled one, and its label is off-centre
- Where: New task sheet from Home (agent-menu screen), empty field, all widths; Start key 122x24 at x=692, `button disabled=true`.
- Seen: with the field empty the key is `disabled` but is painted bright white with its lit edge, pixel-identical to the enabled key after typing "Fix the timer" (c-start-disabled.png vs c-start-enabled.png). The Return icon sits at the left end and the word "Start" is centred in the remaining space, so the word's centre is 7 px right of the key's centre (760 vs 753).
- Expected: a disabled state that does not look active; a label centred in its key (icon and word as one group).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-start-disabled.png and c-start-enabled.png
- Kind: fault (disabled look), polish (label centre)
- Likely place: ui/src/capture.tsx Start key (`.capture-action`, `.key-ret`) and the white key's disabled style in ui/src/parts.css.

### 16. New task: the "Draw" key is 29x16 px (33x18 at large text)
- Where: New task sheet, Draw next to the project chip; parts.json agent-menu `many` 720 item 8 and `longest` 360 item 7, `small_target`.
- Seen: the key is 16-18 px high and has no visible edge or hover plate, while its neighbours (project chip 28 px, mic, Start 24 px) are bigger.
- Expected: every target at least 24 px (ui-rules 6).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/inv-agent-menu-many-720-chromium/parts/008-rest.png (hover: 008-hover.png)
- Kind: polish
- Likely place: ui/src/capture.tsx Draw key.

### 17. "Show sidebar" key: its focus ring is cut to a left arc whenever the sidebar is hidden
- Where: toolbar of every screen at 720 and 360 px (sidebar collapsed), keyboard focus on the 28x24 key `main.main > header.bar > span.lead > button.ib`; WebKit and Chromium. In every inventory sheet 001-focus (home, earlier, welcome) the ring is a bracket "(" or missing.
- Seen: the ring (1.5 px, offset 1 px) shows only its left arc; the top, bottom and right segments are cut off by the parent `span.lead` (computed `overflow: hidden`). In the 360 WebKit sheets no ring is visible at all.
- Expected: a complete focus ring on every key (the first key a keyboard user reaches).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-toggle-webkit-720.png (Chromium: c-toggle-chromium-720.png; sheet: inv-home-many-720-chromium/parts/001-focus.png)
- Kind: fault
- Likely place: ui/src/workspace/main.tsx `.lead` and its rule in ui/src/workspace/window.css (overflow hidden clips the outline; add padding or clip only the title).

### 18. Earlier at 360 px: the task title is squeezed to "T…" and at large text the project name is printed over it
- Where: Earlier `longest`, 360 px, WebKit; large text (parts.json rows 10, 12, 13: `clipped_text`). Default text shows the same squeeze without the overlap.
- Seen: large text: the title cell is 12 px wide (`hr-t`, x=50) and the project label "fieldnotes" / "ledger-api" (`hr-p`, 220 px wide) starts at the same x=50; the two words are drawn on top of each other ("T" over "fieldnotes", "T" over "ledger-api") and the first row shows a smudged "T". Default text: the title is "T…" (35 px) while the project label keeps 193 px.
- Expected: no text over text; the title (the thing) keeps room and the project label leaves first (ui-rules 1).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-er-overlap-360-large.png (default: c-er-overlap-360-default.png; whole screen c-er-long360.png)
- Kind: fault
- Likely place: ui/src/workspace/home.tsx Earlier row (`.hr-t` / `.hr-p` grid, min width of the title column).

### 19. Earlier search: the typed text has the colour of the placeholder
- Where: Earlier, "Find in Earlier" field, any width, WebKit.
- Seen: computed colour of the empty field's placeholder and of the typed query are both rgb(124,125,132); the rows below use rgb(242,242,243). The typed "timer" reads as dim as the hint, so field content and hint cannot be told apart.
- Expected: entered text brighter than its placeholder.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-er-search-typed.png
- Kind: polish
- Likely place: ui/src/workspace/home.tsx / home css `#find-thought`.

### 20. Earlier search: Escape inside the field with text leaves Earlier and drops the query
- Where: Earlier, type "exp", press Escape (WebKit, 720).
- Seen: one Escape closes the whole screen back to Home (toolbar reads "Home New task ⌘N"), focus lands on a button, and the typed query is gone. The field has a clear key (x in the circle at its right), but Escape does not use it first.
- Expected: Escape clears a non-empty field first and leaves the screen on the second press (a lost query is a lost state).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-er-search-esc.png (state after) and c-er-search-typed.png (before)
- Kind: polish
- Likely place: ui/src/workspace/home.tsx Earlier key handler.

### 21. New task: opening the project list makes the sheet jump and grow
- Where: New task sheet from Home, activate the project chip ("Choose destination, Cuegrid"); 1180 `many`, 720 `failing`, 360 large.
- Seen: the sheet is 212 px high and top at y=188; with the list open it is 728 px (202 projects) and top at y=16 at 1180; 352 px and y=141 at 720; 375 px at 360. The heading "New task" moves up 47-172 px under the pointer in one step; the agent chip and the text field move with it.
- Expected: a sheet that does not move when a list opens inside it (anchored top, or the list scrolls inside a fixed height).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-dest-failing.png (closed: c-am-many1180-after.png)
- Kind: polish
- Likely place: ui/src/capture.tsx destination picker (sheet height from content, vertically centred).

### 22. New task project list: its rules and rows start 8 px left of the sheet's content column
- Where: same list, 1180 and 720; WebKit.
- Seen: the sheet's rule above the agent chip starts at x=272 (2x crop), the "Find a project" underline and the row highlight start at x=256: 8 px further left; on the right they end 2-3 px short of the column (row highlight 1164 vs rule 1168). The folder icons (x=275) sit 3 px right of the text column used by the field ("Describe a task" x=273).
- Expected: one left and one right edge for the sheet's content.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-dest-edges.png
- Kind: polish
- Likely place: ui/src/capture.tsx destination list container (negative margin / padding).

### 23. New task heading band: more space below the heading than above it
- Where: New task sheet, any state, 720/1180 (also `agent-menu empty`).
- Seen: heading "New task" sits 30 px under the sheet's top edge but 42 px above the rule below it (empty band, nothing sits in it; 3x crop heading at y=570, rule at y=697, sheet top y=480).
- Expected: equal padding top and bottom, or no empty band.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-am-many1180-after.png
- Kind: polish
- Likely place: ui/src/capture.tsx sheet header (fixed height under a one-line heading).

### 24. New task: three treatments for the three controls on one row of the sheet
- Where: New task sheet (agent-menu screen), 720 `many`; parts.json 002, 007, 008.
- Seen: the agent chip is a filled plate 117x24; the project chip is plain text 90.5x28 (plate only on hover); "Draw" is plain text 29x16. Three heights (24, 28, 16) and two looks for chips that open or start something.
- Expected: one treatment for one kind of control, all at least 24 px (see finding 16).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-am-many1180-after.png
- Kind: polish
- Likely place: ui/src/capture.tsx chip classes.

### 25. Core-update window (incompatible, draining, restarting): three clauses run into each other, the keys sit on different lines, and the panel changes height between states
- Where: `startup` incompatible, draining, restarting; 720 and 360 large; WebKit.
- Seen: "Finishes updating when running work ends", "Core earlier build, 2 live sessions" and "Waiting for sessions to end" stand in one run separated by 8 px only, so they read as one sentence; "Core earlier build" does not say what it is. At 720 the first key "Wait for sessions to end" sits at the end of the sentence line (x=497) and "Restart now (ends 2 sessions)" wraps alone to the line below at x=24, so the two choices have different left edges and baselines. Between incompatible and draining the box shrinks from 80 to 74 px high and the red key moves 3 px up (y 396 to 393); the panel shows no heading and nothing else in the window.
- Expected: each fact in its own line or column (handbook 1.4); keys together; a state change does not move the key the person is pointing at.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-su-incompat-crop.png and c-su-drain-crop.png (360 large: stills/startup-incompatible-360-large.png)
- Kind: polish
- Likely place: ui/src/workspace/core-update.tsx and its css.

### 26. Startup `waiting`: New task already opens a bare sheet with a live-looking Start
- Where: `startup waiting` (holdWelcome), 1180 and 720: status line says "Starting…"; click "New task".
- Seen: the toolbar key is live, the sheet opens without agent chip and without project chip (only heading, field, mic and a white "Start"), while the page behind still offers "Open a project / Open a folder…" under "Starting…". Nothing tells that the core is not connected yet, and the white Start looks ready.
- Expected: while the core is not there, keys that need it wait (a loading key keeps its label) or the sheet shows what is missing; the empty-page invitation should not stand next to "Starting…".
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-su-waiting-newtask.png (without sheet: c-su-waiting-1180.png)
- Kind: fault
- Likely place: ui/src/workspace/main.tsx / welcome.tsx startup gate, ui/src/capture.tsx.

### 27. Welcome: the primary key and the heading change position from page to page
- Where: welcome-projects, welcome-agents, welcome-voice; 720 `many`/`one`, WebKit.
- Seen: the heading is at y=315, 260 and 274 and the primary key ("Open a folder…", "Continue", "Done") at y=383, 438 and 424 on the three pages because each page is centred on its own height. Pressing the key and moving on means finding it again each time; the pager dots and "Skip" move too (441, 496, 482).
- Expected: the primary key and the pager stay on one place across the three pages.
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/stills/welcome-projects-one-720.png, stills/welcome-agents-many-1180.png, stills/welcome-voice-one-720.png
- Kind: polish
- Likely place: ui/src/workspace/welcome.tsx layout (vertical centring of content).

### 28. Welcome agents `empty`: a lone hairline hangs under the heading
- Where: welcome-agents `empty`, 720 WebKit (no agent found).
- Seen: "Your agents", then one 592 px hairline with no row, then Continue; the rule is the top of the list that has no rows.
- Expected: an empty section is left out (ui-rules 12 / handbook 1.1).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-wel-welcome-agents-empty.png
- Kind: polish
- Likely place: ui/src/workspace/welcome.tsx agents list (border on the container, not on the rows).

### 29. Welcome voice `failing`: the failure is said three times (word, key, sentence)
- Where: welcome-voice `failing`, 720 WebKit.
- Seen: "Speech recognition  Failed" (white word, no mark), the key "Download 1.6 GB", and a red-marked sentence "The speech model could not be read." all stand on one row. The row also grows to 536 px wide so the whole block (label grid and heading) shifts 4 px up and the page moves relative to the `one` state.
- Expected: one plain sentence with a red mark and one key for the next step (handbook 2.5).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/stills/welcome-voice-failing-720.png
- Kind: polish
- Likely place: ui/src/workspace/welcome.tsx voice page row.

### 30. Notch count pill: the focus ring is cut at the top of the screen
- Where: notch `many`, keyboard focus on the 24x32 count (`.notch-count`), simulated 185 px cutout at the window top; WebKit, 1180.
- Seen: the ring runs down both sides and under the bottom corners but has no top edge because the pill touches y=0.
- Expected: a visible, closed focus mark (here: ring inside the pill or only the visible sides, drawn deliberately).
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-notch-focus.png
- Kind: polish
- Likely place: ui/src/notch/notch.css `.notch-count:focus-visible`.

### 31. Notch count and voice pill: both bottom corners are rounded where the pill meets the cutout
- Where: notch `many` and `longest` (recording), simulated cutout of 185x32 px with radius 10 drawn next to the pill (the fixture draws no hardware notch, so this is how the two would meet).
- Seen: the pill's bottom-left corner is rounded (radius 10) as its right corner, so between the black cutout and the black pill the bottom edge shows a small cleft where the two shapes touch.
- Expected: the pill continues the cutout without a notch of its own on the joining side. Not verified on the real display (see "Could not cover").
- Picture: /Users/eneas/projects/tapped-work/closeup/1-home/c-notch-many-default.png and c-notch-rec-long-0.png
- Kind: polish (unverified on hardware)
- Likely place: ui/src/notch/notch.css `border-radius` (symmetric 0 0 r r) and ui/src/notch/shape.ts.

## Clean
- Toolbar row at 1180 (Draw icon, "+ New task ⌘N": icon and text on one centre line, 28 px row, hover and pressed plates equal to the neighbours) and the status line text (spacing, no separators, amber only on "need you").
- Focus rings at 1180 of New task, Earlier, sidebar Home and New project, Keep, Review changes, Open terminal, Start, Close, the agent chip, welcome keys: complete and equal in all engines checked (the cut ones are findings 10, 17, 30).
- Home Needs you rows: whole row is the target, hover lights the row, "Answer/Look/Result" keys fit one line at every width (gap and edge issues are findings 3, 4, 9).
- Earlier rows: time column right edges equal, tabular times, "4 files +180 -1" aligned under the time, red failure line with its one key, whole-row hover, last row fully visible at the end of the scroll.
- Agent picker: selected row, focus ring on arrow selection, Escape closes only the menu and puts focus in the task field; the sign-in row on `failing`; the amber reading colour only where something is signed out.
- Welcome pager dots and Skip: dots and Skip are centred as one group; Skip hover plate equals other plain keys.
- Notch count: digit centred in its 24x32 pill, amber only on the number, black ground; recording pill keeps its 160 px width across frames.
- Startup `restarting`: the disabled "Restart now" key reads as disabled.
