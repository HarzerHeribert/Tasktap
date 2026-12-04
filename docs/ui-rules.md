# Align52 UI craft

Align52 is a dark drafting table. Use the shared rows, keys, drawings and signs. Show what exists and at most one next step. Separate groups with space and hairlines. Use amber where a terminal waits at its agent’s prompt. On the plan, amber marks a queued change or a picture whose source differs.

1. **Rows.** Keep the name and key on one line at every width. Drop the least important column first. Shorten running text with an ellipsis and expose the full text in one interaction. Prose may wrap.
2. **Space.** Use 4, 8, 12, 16, 24, 32 or 48 px. Leave more space between groups than within them.
3. **Corners.** Subtract the inset from the outer radius to get the inner radius.
4. **Depth.** Give floating surfaces a lighter ground, a fine translucent edge and two shadows.
5. **Layers.** Page 0, row or card 1, sticky bar 2, menu or popover 3, sheet and veil 4, toast 5.
6. **Type and targets.** Aim for three type sizes. Use tabular figures in columns. Give every target at least 24 px.
7. **Waiting.** Keep a loading key’s label. For the first second show no loader. At 2–10 seconds show a local spinner or page skeleton. Beyond 10 seconds show measured progress, an estimate and a way to stop.
8. **States.** Render empty, one, many, longest text and failing at three widths.
9. **Origin.** Grow a menu from its key, a popup from the middle of the window and a board item at its place. Leave by the same route.
10. **Timing.** Press, select and hover immediately. Switch in 100 ms. Menus enter in 220 ms. Panes, sheets and popups enter in 440 ms and accept input immediately. Both leave in 140 ms. Rows arrive in 380 ms. A dropped card settles in 560 ms with 16% overshoot. The gentler growth curve overshoots by 4%. Refusal and check drawing take 300 ms, sparks 700 ms, a tool play 1200 ms and an arrival light 1600 ms. Stagger related pieces by 70 ms. A working mark breathes every 2800 ms. After a 1000 ms delay, the loading light crosses in 1100 ms or the local spinner turns once in 800 ms. Show transfer progress at 10 seconds. Animate transform and opacity or draw a line. Input can interrupt each motion.
11. **Signs.** Show one sign at the thing it describes. Keep one thing moving at a time. A sign paints its mark on the surrounding ground. Give a live process a ten-second row with Undo; the countdown is the only behaviour before ending running work. Confirm discards in their existing dialogs.
12. **Drawings.** Use the shared 24-unit hand, Prism, to name a tool, show a stage or explain an empty pane once. White light draws what is there; one colour draws what a plan tool makes. Omit empty sections.

**Colour.** The six tool colours are `--tool-flow`, `--tool-states`, `--tool-look`, `--tool-decision`, `--tool-package` and `--tool-challenge`. Together they form `--ramp`. A part’s five-bar stage mark fills as the part advances. A tool colour is never amber or red. Amber marks a terminal that waits at its agent’s prompt, at the terminal and at its session. On the plan, the asks colour draws the dashed ring around an agent awaiting a change and the label on a picture whose source differs. The ring’s hover hint and accessible name identify the recipient. Folded sections gather one ring per recipient session. `--arrived` marks what an agent wrote until the person has seen it. Red marks a failure and the key that ends running work or discards work. White keys, selection, focus and the Composer may carry the chromatic lit edge. Ordinary dividers use the neutral line.

**Never ask.** No key, row, list, badge or screen asks the person to take, leave, agree, answer, permit or confirm before work goes on, and no key is a step that work waits for. An agent that wants the person’s word asks in its own terminal. The person changes, moves, removes or takes back anything at any time. The countdown with Undo before the person ends running work and the confirmation of a discard are the person’s own actions and stay.

**Visible workers.** Every run the core starts with an agent (a package, a challenge, a trial, a draft, a read-back, a reviewer) opens as a terminal pane beside the pane the person is in, from its first second, and as the selected tab in a narrow window. No agent works behind the board. A helper-model call without an agent shows only its mark.

**Marked until seen.** An agent’s write stands in its place at once with its writer’s mark lit. The light stays until the person opens the part or selects its card. Selecting a new entry shows its take-back key with its shortcut, and the Record line offers the same.

**A key says its outcome.** A key names its thing and its result in two to four words: Remove this rule, Undo Codex’s change, Add to my message, Close this point unanswered, Show as title, Run in a terminal. Nothing asks to confirm, so while a key that removes or undoes has the pointer or the keyboard, what it removes shows as about to go (faded, its words struck) and what an undo brings back stands where it returns, in room the entry kept for it so nothing moves. After the press, the way back stands at the lower left for a few seconds with ⌘Z: what happened in the quiet tone and the key that puts it back. Show what changed is one statement of whose change and to what, and a changed sentence once, whole and wrapped, with only the words that differ marked.

**Passing signals.** Place the agent’s own working mark and activity word at the entry and its board card. Three agents fit side by side. A number gives access to further agents. A refusal carries its reason. Keep the card’s position and words clear. Reduced motion leaves the mark still. The running core owns these signals until three seconds after work ends.

**One rail.** Inside a part one rail holds Select, Note, Pen, Picture and Connection, then the six plan tools, each with the board’s hint (name, key cap, one line). No row of word keys stands beside the rail. The part’s sentence is edited in place by double-click or Return, and Delete removes the selected entry.

**Situations.** A control appears where and when its situation arises, with its shortcut shown: the zoom control in the board's lower right while the person zooms or pans, the keys of a selection at the selection, Undo at the lower left for a few seconds after an edit, a failure at the thing it concerns. The control leaves a moment after the situation ends and stays while the pointer or the keyboard is on the control. A hidden control takes no pointer and no keyboard, and its shortcut still works. A standing row needs a reason that holds at every moment.

**An unknown kind still shows.** When a newer command writes a plan document, pin or Record entry, the board or Record shows its words and author using a plain card or line. Reading, opening and moving through the board preserves the original file.

**Project toolbar.** Stages and their inline facts share one row with Board, List and Record. At narrow widths the full facts stay in the stage names for assistive technology and in tooltips. A shortcut inside a key is plain text.

**Slats.** The large chromatic band went with Home and stands nowhere else. Popups use a plain ground. Use stripes on small surfaces only to read a level or usage.

**Effects.** An event starts each one and it comes to rest: split light on an arriving popup and at the place on the board where an agent used a tool, sparks when something is kept, when a part reaches Tested or Built and where a challenge hits, the lamp on the tray and the dots that light within 84 px of the pointer on the board, the large drawing leaning toward the pointer, an agent’s light travelling from its tool to its place, a dropped card settling. Leave an effect out behind rows a person works in, and where it would fire twice for one event. Only the breath of a working agent runs while the window rests.

| Sign | While motion is on | Still twin |
| --- | --- | --- |
| Working | The agent’s own mark lights its parts in turn (nine dots for a run that is nobody's), its words shimmer, its clock counts, and a soft light crosses the surface it works on about every three seconds, all on one clock. | Its mark stands still and bright, its words and clock stay. |
| Loading | After 1 second a light crosses the grey lines once. The lines stay until the page arrives. | The lines stay. |
| Arrived | An agent’s or an outside change lights its place once for 1.6 seconds in the cool end of the ramp. | Its ice-coloured mark stays until the person has seen the change. |
| NeedsYou | An amber mark stands at a terminal that waits at its agent’s own prompt, and at that terminal’s session, until the prompt is answered in the terminal. | Same. |
| Failed | A red mark, what failed and the next step stay at the failure. | Same. |
| Refused | The field shakes once for 300 ms, each swing smaller than the last. Its reason stays beside it. | Only the reason. |
| Done | The key names the outcome. Its check draws itself over 300 ms, with sparks at the press that kept the thing. | The completed check. |

Nothing blinks. Only Working repeats. Use the named values in `ui/src/tokens.css`. Keep meaning, focus and hit areas intact under Reduce Motion.

**Status menu.** Put a capture failure first, followed by one item per waiting terminal. Each item names its agent, project and prompt. Separate these items from Open Align52 and Settings, and separate Quit Align52 from both. A prompt takes the keyboard to its terminal. The icon uses the workspace amber for a waiting terminal and a live level for background recording.
