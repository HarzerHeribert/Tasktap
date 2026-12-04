# Craft, package S: Statistics and what stands around the views

The craft round's wave two, built on the foundation (`docs/build/craft-foundation.md`, `ui/src/craft/`) from the
study's items under “Statistics” and “Rundherum”. It changes how these places look and move, not what they do. The
service is not touched.

## What was built

| Item | Where | What shows |
|---|---|---|
| Limits | `statistics.tsx` `AgentLimitsBlock`, `MeterRow` | One `Surface` per agent with a `Head`: the agent's mark, its name, its plan, “read at 2:37 PM” and “measured” where a window has a figure. A meter per window: label and figure, the bar, the time gone as a tick on the bar, “resets …” and “28.6 % of the week gone” with “estimated”. A window the plan does not have is one sentence (“This plan has no such window.”, “Spending beyond the plan is switched off.”), an unknown one says “unknown” and why; neither draws a bar. A model's own window after them. An agent with none read: “No limits read” under its name. |
| Now | `NowRow` | One surface, a head per session, a hairline between two. The statement has the agent as its subject: “Claude Code waits on you in its terminal” (amber, still, first, with “Show its terminal”, which brings that terminal forward), “Claude Code writes in Workspace window” and “Codex builds the package Board order” (work sign, shimmering words), “Antigravity is at its prompt” (still). Facts: project, “since 2:31 PM”, “9 M tokens” or “tokens unknown”. |
| Who did what today | `Lanes` | The lanes on one surface. A stretch shows its name whole or none (measured after every render, since the lanes move with the clock); its card names it whole under the pointer and the keyboard. The running stretch carries the foundation's `Light`; waits amber; now in ice at the right. |
| The strip under a terminal | `deck.tsx` `PutsStrip`, `beside.ts` `putFacts` | One surface, square to the pane. After a write: the agent's mark in the tile (ice while new), “Codex put 3 things in Cue sheet export and 1 other part”, facts “4:21 PM 2 steps 1 component” (the kinds of the session's unseen entries), “Open the plan beside ⇧⌘U”; a part a picture was shown on counts once, as that picture. While the agent writes in a part (the page's `working`): its work sign, “Codex writes in Cue sheet export”, “Writing” shimmering and the clock, the surface's light. Both forms stand in one grid cell, so the strip keeps its height. In a pane under 520 px the key stands under the words. |
| The task field | `capture.tsx`, `rings.tsx`, `project.css`, `window.css` | A faint tint and a top light, radius 12, no ring and no lit line. Empty: the agent and “Task”, the microphone and its key. With words: the part as a chip (a small well), and “Send to its terminal” where the microphone stood; the key stands only while there are words. Listening: the agent stays, “Listening” shimmers where the words will stand, five bars follow the voice's level, the microphone in the accent. The agent's name stands alone; the task stays in its title. Typing, paste and sending are the same code as before. |
| The preview of a change | `authored.tsx` `WhatChanged`, `change-words.ts` `pictureChange` | Under the floating keys: a head with the writer's mark, “Codex changed this part's picture” and “Nov 27 12:59 PM”; the sentence in a well with its changed words marked, or the picture before and now side by side in a well, the old one at .45. |
| A session in the sidebar | `sidebar.tsx` `Task`, `Told`, `FactWords` | The task across the row's whole width in two lines at most (cut after a whole word beyond that, whole under the pointer, `craft/cut.ts`), and under it on one line “Writes in Rehearsal timer” shimmering, “Waits on you” amber and still, or the state, its words cut after a whole word where the row is too narrow (whole under the pointer) and its time whole at the line's end, where the row's cross stands under the pointer. Shells stay one line. |
| A tab | `deck.tsx` `Tab` | “Claude Code Rehearsal timer”: the agent, then the part it writes in or last wrote to in the quiet tone; where no part is known, the task's first words, whole; a worker keeps its own name. |

`model.ts` `partOf` says where a terminal's agent is in the plan (the part it writes in now, else the one it last
wrote to); the strip, the sidebar and the tab read it.

## Differences from the sketch, and why

- The preview's undo key is the floating keys' own, which stand at the preview's head on the same ground; a second
  undo key in the head would stand twice, one under the other. The floating keys are unchanged.
- The preview opens on the floating keys' ground, under its keys and a hairline, not as a surface of its own: the
  ground is placed as a whole inside the board above the selection (`board-keys.tsx`), and a surface on it would be a
  box in a box.
- The strip's clock while writing counts from the session's turn, the only start the window knows; the sidebar's the
  same, so both agree.
- The sidebar's task is in the session role (12 px), not 13 px: the sidebar is 224 px wide, and two lines of 13 px hold
  too few words. Its time stands at the facts line's right end, where the cross takes its place under the pointer.
- The task field keeps the voice keys it had while listening (Edit first, Cancel, Done): they are how a recording ends.
- The tab bar keeps its form; the sketch's pill row would change every pane's chrome, which is not this item.
- Limits keep “measured” and “estimated” quietly in the facts, as the brief asks; the sketch shows none.

## Outside the package's files

- `ui/src/craft/craft.css`: `.craft-shimmer` clips its crest (`overflow: clip`); without it a page that scrolls round a
  shimmering word scrolled sideways at 390 px.
- `ui/src/parts.css`: the shared writing-surface rule no longer names the raised task field.
- `ui/src/workspace/model.ts`: `partOf`.
- `scripts/flat-check.cjs`: the craft manner's one inset in a surface (a head's tile, a well) is not a box in a box;
  anything inside a tile or a well still is.
- `scripts/instrument-fixtures.cjs`: the beside scene's record ids begin with their time, as the service's do.
- `scripts/project-start-check.cjs`: a sidebar row's time is read in its facts.
- `scripts/depth.cjs`: a faint top light alone over a tint ranks as a field, as the one hairline did.
- `scripts/depth-check.cjs`: the chip in the task field is a small well (one hairline, a wash under the pointer).
- `scripts/same-page-check.cjs`: the strip's written form, its facts adding up to the statement, the agent's mark
  instead of the kinds' pictures (and no comparison of the strip's pictures with the cards'), the field's new words.

## Proven by

- `scripts/statistics-check.cjs`: Now on one surface, the waiting row first, amber, still on every frame and in its
  place, its key showing its terminal; the working rows' signs and words running; facts and “tokens unknown”. Limits:
  a surface per agent, the head's facts, fill and tick at their figures, the words, absent and unknown windows as one
  sentence with no bar, no bar without a fill anywhere. Lanes: on one surface, every name whole or none, the narrow
  wait named whole under pointer and keyboard; the rest as before (every frame, reduced motion, 390 px).
- `scripts/beside-check.cjs`: the strip's surface, mark in ice, statement, facts, the foundation's key and its pressed
  depth; writing (sign, words, Writing, clock, light, the written form holding its room) and the strip's and terminal's box on every frame through
  five changes; the tabs' words; the sidebar's task across the row's width (its first line holding every word that
  fits before the text edge) and its facts on one line with the time whole at its end, at the usual and the large text
  size, working, waiting and at its prompt, the cut words whole under the pointer; the sidebar's two lines, Working, Writes in, Waits on you still in amber, a long task
  cut after a whole word and whole under the pointer; the field's tint, radius and missing ring, the microphone empty
  and the key with words, listening.
- `scripts/composer-check.cjs`: tint and top light, no ring, radius 12, no lit line at rest or with the keyboard, the
  tint lighter with the keyboard.
- `scripts/keys-check.cjs`: the preview's head and well; a picture before and now side by side, the old one stepped
  back, the undo key once.
- `scripts/closing-check.cjs`: every session row's task whole in two lines or cut after a whole word; an agent's tab
  with no part known says its first words whole.
- `scripts/same-page-check.cjs` (against a real service): the strip's written form and its facts by kind, adding up
  to the statement, while the agent still writes and after; the field's agent alone and “Send to its terminal”.
- `scripts/depth-check.cjs`: the task field ranks as a field, its chip as a small well.
- `scripts/flat-check.cjs`: no box in a box beyond the craft manner's one inset.

## Photographs

`align52-work/shots/craft/around/`, outside the repository: `<item>-<engine>.png` (limits, now, lanes, strip, field,
change, sidebar) each beside its sketch, and `real-<engine>-<window>-<width>-<n>.png` on his own figures (a throwaway
data folder, his home read-only under `sandbox-exec`).
