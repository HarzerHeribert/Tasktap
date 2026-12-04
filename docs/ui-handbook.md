# UI handbook

Rules, measures and working habits for building interfaces with agents. Collected while rebuilding Align52, written so that another project or session can use them as they are. Sections 1 to 9 hold for any app. Section 10 lists the values Align52 chose, as one worked example.

How to use this file: give it to the agent that designs or builds a screen, and name it in every UI brief. A rule here wins over an agent's habit. The project's owner wins over this file.

## 1. What a screen shows

1. **Show what exists and at most one next step.** Nothing stands in an empty place. An empty section is left out. What an agent drafted stands in its place with the agent’s mark, without a key to take the draft.
2. **No standing explanations.** No muted sentence around or inside an element that explains it. A row is its label and its control or value. If a control needs a note, its words are wrong.
3. **Flat, not nested.** No box inside a box: no bordered field inside a card inside a raised panel. Lay content on the page as a heading, rows between hairlines, and one key. A text field is a row with hairlines. Set groups apart with space.
4. **Each kind of data has its own place.** Use a column and an alignment instead of joining project, agent and state into one muted line. No "·" between two things: separate by tone, spacing or wording.
5. **One bright thing per screen.** One primary key. One accent colour that means "a terminal waits for the person at an agent’s prompt", used nowhere else. Red marks a failure and the key that ends running work or discards work.
6. **A surface the person acts on looks worth pressing.** The whole card or row is the target and answers pointer and keyboard focus. A known product is shown by its maker's own mark, not by letters or a generic icon.
7. **Set-once choices go into Settings**, not onto the surface the person works on every day.
8. **Work opens beside work.** In an app built around panes, a new view is a pane or tab. A sheet over everything is only for Settings and for confirming a discard the person asked for. For running work use a ten-second row at its pane or window, with Undo and a red immediate action; the countdown is the one behaviour, not a choice.
9. **A feature is a tool with a drawing of what it makes.** When a feature is unclear, do not rename it. Show a drawing of the result and a small example. People learn features by seeing an agent use them, not from invitations in every corner.
10. **Decoration has a job or goes.** A drawing names a tool, shows a stage, or explains an empty pane once. One hand draws them all.
11. **A control appears with its situation.** Zoom keys appear while the person zooms, the keys of a selection at the selection, Undo for a few seconds after an edit, a failure at the thing that failed. Each shows its shortcut, stays while the pointer or keyboard is on it, and leaves a moment after the situation ends. A hidden control takes no pointer events, and its shortcut works anyway. A row that stands at every moment needs a reason that holds at every moment; a control that might be needed one day is no such reason.
12. **The surface shows; it never asks.** In an app where agents work, no key, row, list, badge or screen asks the person to take, leave, agree, answer, permit or confirm before work goes on. Agents work in their own unattended mode. An agent that wants the person's word asks in its own chat, the way its own tool does. A list of things the person owes (an inbox) is the wrong shape for this: show the work where it happens instead.
13. **An agent's write holds at once and is marked.** What an agent writes stands in its place immediately, with its writer’s own mark lit until the person has looked at it. The person can change anything directly, and each change by an agent can be taken back in one step at the changed place and in the record.
14. **A worker is always visible.** Work an agent does on the app's behalf runs where the person can watch it from its first second: in a pane beside the person's own, or as the selected tab where the window is narrow. Nothing that runs an agent runs out of sight.
15. **One system in one place.** A page that has a rail of tools has no second row of word keys that does the same things. Each action on a thing is a tool in the rail with the rail's hint, and text is edited where it stands.

## 2. Words

1. Lead with what the person gets, in words a stranger to the product uses. Mechanics second.
2. Every sentence, heading and label names its thing. No "another", "that one", "this" or "it" whose thing stands in a different sentence.
3. Short is good. Cryptic is not.
4. A key says what happens to which thing ("Remove this rule", "Undo Codex’s change", "Read again", "Find folder…"). After the action the key names the outcome.
5. A failure is one plain sentence without "Error:", a red mark, and one key for the next step, at the place of the failure.

## 3. Rows, space and type

1. **Rows.** A row is one line high at every width. The least important column leaves first. Running text shortens with "…". The name and the key never leave. The full text is one interaction away. Prose may wrap.
2. **Paths** shorten in the middle, so the file name stays.
3. **Label columns** take the width of their longest label; they do not truncate while the value column has room.
4. **Space.** Every gap is a step of one scale: 4, 8, 12, 16, 24, 32, 48. The space inside a group is smaller than the space between groups.
5. **Type.** About three sizes. Digits that are compared use tabular figures.
6. **Targets.** A hit area is at least 24 px, also when the drawn thing is smaller.
7. **Columns share edges.** Text in neighbouring rows starts on the same line, independent of the width of the keys beside it. Names share a baseline with the mark next to them.

## 4. Shape: corners and round keys

**Nested corners.** Inner radius = outer radius − the gap between the two edges. Equal radii on nested corners look pinched.

**Floating things.** A lighter ground, a fine half-transparent edge, and a two-layer shadow (one tight, one wide).

**Layers.** Six named layers and nothing between them: 0 page, 1 row or card, 2 sticky bar, 3 menu or popover, 4 sheet with veil, 5 toast.

### Icon and text in a round-ended key

Source: a reel by Ariakit (ariakitjs), 2026-11-27, "You (and Claude) have been styling pill buttons wrong all along." (https://www.instagram.com/reel/DgQdaYhCFeA/). The rule and the CSS below agree with its pictures, its code and its spoken text.

Equal padding on both sides of a pill is wrong twice.

**The icon side.** An icon next to a round end looks off-centre unless the icon is concentric with the curve. Its distance to the left edge must equal its distance to the top and bottom, which is the vertical padding, not the horizontal one.

**The text side.** The round end cuts the corners away, so text beside it has more room than the padding says in the middle and less at the top and bottom. What the eye reads is the average. A semicircle of radius r leaves, averaged over the key's height, `r × (1 − π/4)` less room than a square end, about 0.215 r. With a 40 px high pill (r = 20) and 16 px padding the text looks as if it had 12 px. Add the lost amount back: 16 + 4 = 20.

**For any radius.** Two quarter circles of radius r cut `2 × r² × (1 − π/4)` from an end. Spread over the full height (2 × half-height) this is

```
extra space on a text side = r² × (1 − π/4) / half-height
```

For a full pill r equals the half-height and the formula becomes `r × (1 − π/4)`. For a small radius the correction is tiny: r = 5 on a 24 px key gives 0.45 px, which is why this only matters for pills and large radii.

The CSS from the reel, in its final form:

```css
button {
  --py: 0.5em;
  --px: 1em;
  --pill: calc(var(--py) + 0.5lh);   /* half the key's height */
  --r: var(--pill);                  /* or any smaller radius */
  padding: var(--py) var(--px);
  gap: max(var(--py), var(--px) - (1lh - 1cap) / 2);
  border-radius: var(--r);
}
.icon {
  width: 1lh;
  height: 1lh;
  --edge: calc(var(--py) - var(--px));   /* pulls the icon in until it sits concentric */
}
.label {
  --edge: calc(var(--r) * (1 - pi / 4) * var(--r) / var(--pill));
}
button > :first-child { margin-inline-start: var(--edge); }
button > :last-child  { margin-inline-end: var(--edge); }
```

Notes for use:
- Do not write `border-radius: 999px` when the radius enters a calculation. Use the real half-height, as `--pill` does.
- The same rule covers icon left, icon right, text only and icon only, because the first and the last child each bring their own `--edge`. A margin written on the icon or the label itself only knows "start" and "end", so it breaks as soon as the icon moves to the other end. That is why each part only names its room at the edge and the two child rules apply it.
- `lh`, `cap`, `pi` and dividing one length by another inside `calc()` need a recent browser engine. Check the target, or compute the factor once and write the number.
- The gap between icon and text subtracts the empty space inside the icon's line-high box, so icon and text do not drift apart.

## 5. States and waiting

1. **Five states for every screen:** empty, one, many, longest text, failing. Draw each at three widths (a narrow pane, a middle width, a full window). Add a loading state where a page can take more than a second.
2. **Waiting.** Under 1 s: no loader. 2 to 10 s: a spinner for one part of the screen, or a skeleton for a whole page. Past 10 s: measured progress, an estimate and a way to stop. A loading key keeps its label.
3. **Narrow widths.** A board or canvas opens at reading size on its most important thing, with the rest reachable by panning. It does not shrink everything until text is unreadable.

## 6. Motion

1. A thing arrives from where it belongs and leaves the same way: a menu grows out of its key, a popup from the middle of the window, an item on a board at its place.
2. Press, select and hover answer at once. Arriving may take time; leaving is fast.
3. Only `transform` and `opacity` move. A line may draw itself.
4. Every motion can be interrupted by the next input. A popup takes keys from its first frame.
5. One thing moves at a time. Nothing blinks. Nothing loops without a cause: "a page is loading", and work going on, which shows in three motions only, each on the element that carries the work: the parts of the agent's own mark lit in turn (or nine dots for a run that is nobody's), its words shimmering, and one soft light crossing the surface where it works about every three seconds, all on the window's one clock (`ui/src/craft/`, `scripts/motion-check.cjs`). Never a ring or a tint over a place. When the work ends they stop, and with nobody acting and nothing pressed the views are still.
6. Every effect starts on an event and comes to rest. Leave an effect out behind rows a person works in, and where it would fire twice for one event.
7. Reduced motion shows a still twin of every sign. Meaning, focus and hit areas stay the same.
8. All times and curves are named values in one token file. No bare millisecond value in a component.

## 7. Signs

One sign for one meaning, at the place the sign is about. The sign paints its stroke, mark or words directly onto the surface. Check the transparent spaces on dots as well as on a card.

| What happened | What the person sees | With motion reduced |
| --- | --- | --- |
| An agent is working | Its own mark lights its parts in turn at the place of work, its words shimmer, its clock counts, and a soft light crosses the surface it works on | The mark stands still and bright, the words and the clock stay |
| A page loads for more than a second | Grey lines with a light passing over them | The lines without the light |
| Something arrived that the person did not do | The place lights once and fades, a mark stays | The mark stays |
| A terminal waits for the person at an agent's prompt | The accent mark at that terminal and its session, standing still, until the prompt is answered in the terminal | The same |
| Something failed | A red mark, what failed, and the next step, at the place | The same |
| An entry was refused | The field shakes once, the reason stands beside the field | Only the reason |
| An action worked | The key names the outcome, a check draws itself once | The check stands |

## 8. Colour and cost

1. All colours come from one token file. A new look fits the app's existing theme: it uses the app's ground, lines and palette instead of bringing its own.
2. Colours with a meaning (accent for "a terminal waits", red for a failure or the key that ends running work or discards work) are never reused for decoration or for a category. Check category colours at their smallest size against the meaning colours.
3. Graphics cost is judged against what the person gets for it, not against zero. A few watts while something animates is a fair price. Something drawing while nothing on screen changes is worth a look.

## 9. Working with agents on UI

1. **Passing checks say nothing about how a screen looks.** Look at pictures of every screen before calling the screen done. Look as the owner would.
2. **What looks machine-made:** a wrapped row, an uneven gap, a box in a box, two bright things on one screen, two pieces that visibly come from different hands, the same action drawn in several shapes (for example five kinds of "back").
3. **Make the rules executable.** A script that fails on a box inside a box, a script that measures that every row is one line high, a script that renders the five states at three widths. Keep the list of known exceptions empty.
4. **Contact sheets.** At most six captioned screens per sheet, so a person can judge a build in minutes.
5. **Stills do not show a workflow.** Show a run as a recording or a build the person can try. Take frames out of every recording and look at them: the effect must be visible, at the right place, and gone at rest.
6. **Proposals are pictures.** Show a UI change as a page with the screen now beside a mock-up, not as a list of words.
7. **Briefs for UI workers** say: no system form controls, build from the app's own pieces, no demo data in the product, compare a picture of each screen with its drawing, and name this handbook.
8. **A second pair of eyes.** After a join of several packages, let a reviewer that did not build them go through the pictures against these rules, and keep the owner's open decisions apart from the repairs.

## 10. Align52's values, as an example

Align52 is a dark drafting table: rows between hairlines, numbers in columns, amber where a terminal waits at an agent’s prompt. On the project page the asks colour also marks a queued change and a difference from a shown picture. Its values live in `ui/src/tokens.css`; the short form for briefs is `docs/ui-rules.md`.

| Motion | Value |
| --- | --- |
| Check and switch | 100 ms |
| Menu | in 220 ms, out 140 ms |
| Pane, sheet, popup | in 440 ms on a spring, out 140 ms |
| A row arrives | 380 ms |
| A card dropped on the board | 560 ms spring that passes its end by 16 % |
| A thing that grows | passes its end by 4 % |
| A tool's drawing plays once | 1200 ms |
| A working mark's turn, the words' shimmer, the light across a working surface | 1.2 s, 2.4 s, 3.2 s |
| Something arrived | lights once for 1.6 s |
| Refused entry, drawn check | 300 ms |
| Curve | `cubic-bezier(.16, 1, .3, 1)` |

Drawings use one 24-unit hand. White light draws what is there; one muted colour per plan tool draws what the tool makes, and the six colours together form the ramp that a stage mark fills. No tool colour is amber or red.


The project toolbar puts stages and facts on one line beside the view keys. A narrow pane moves the stage facts into the tooltips and accessible names. A key and its shortcut share a single face.

Slats belong in readings such as voice level and usage. Popups use a plain ground. Keep plain dividers neutral. Reserve lit edges for white keys, selected rows, stages and cards, keyboard focus and the Composer.

**Status menu.** Put a capture failure first, followed by one item per waiting terminal. Each item names its agent, project and prompt. Separate these items from Open Align52 and Settings, and separate Quit Align52 from both. A prompt takes the keyboard to its terminal. The icon uses the workspace amber for a waiting terminal and a live level for background recording.
