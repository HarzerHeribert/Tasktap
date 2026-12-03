# Craft, package V: the List, packages, open points, Rules, Record and Document

The round's study drew every component beside its approved sketch; this package builds the sketches of “In der
Liste”, “Rules”, “Record” and “Document” into the window on the foundation (`docs/build/craft-foundation.md`). It uses
the foundation's surface, head, tile, key, well, cut string, fact columns, work sign, shimmer, clock and light, and
builds none of them a second time. The service is not touched.

## What each place is now

| Place | Form | Where |
|---|---|---|
| The List of parts | One surface. Columns only where a part has something in them; what is new (“18 new”, in the tint of a new writer's mark) has the last column. Every row lies on one grid (`subgrid`), so the columns keep one edge. A part an agent works in shows the work sign, “Claude Code writes here” (or “writes in States”) and the clock under its name; that row alone grows, every cell of it stays on the name's line. “Show on board” stands on the selected row alone, in the last column, which the head's hidden sizer makes as wide as the key, so nothing moves. Under 560 px each row is the name over its facts (“2 mocks, 4 open”) and the heads leave. | `part-list.tsx`, `part-list.css` |
| A package in the List | The form of the purpose: a head (its state in the tile: open ring for Draft and Changed, half disc for Ready, tick for Returned and Kept, square for Discarded, the worker's work sign while it is built with “Codex builds it since 3:52 PM” and the clock), its name, its facts (state word, part, writer), the key at the right (“Open package”, “Show its terminal” while it is built, one width); under it the outcome whole in the question role and Left out, Already settled, Reuse (and Depends on) as fact columns. While it is built, the foundation's light crosses it. Selected, its keys (Change, take back, Show on board) stand under the columns. | `packages.tsx` (`PackageEntry`), one hunk in `project.tsx` |
| An open point | A head: the kind's glyph in the tile, the sentence whole, its kind, part and day (from its id), “new” in the accent while new, and “Show on board” at the right while it is selected (its room kept, so the sentence never rewraps). Opened, its evidence in the well with the writer's mark: each item a path (cut at the letter, whole under pointer and keyboard) over its words, quotes set as quotes, inline code in the code face; “To do” as a fact under the well. | `part-list.tsx` (`evidenceOf`) |
| Rules | One surface per part. Each rule's sentence whole, its ground under it: “Proven” (green, with the tick) and the proof, line or path it stands on; “You said” and the person's words whole (no longer clamped at three lines: a sentence is never cut); “Your rule”; “No ground” (quiet), standing last on its part's surface; “Assumption” with the dashed tick. The writer's mark before it, lit while new, with “new” in the accent. The selected row is lit a step and offers “Add to my message” and the flat key that takes the rule back, red where it removes (“Remove this rule ⌥⌘Z”). | `project-rules.tsx`, `project-rules.css` |
| The Record | Each run one surface: the writer's mark in the tile (lit while the run holds a new line), “Claude Code wrote 39 things”, its day, time and part, and “Show all 39”, which opens the rest of the lines by a fold. The lines stand in the well: the kind's glyph, what was written, the kind at the right; the key that takes a line back stands over the kind while the pointer or the keyboard is on the line, a column gap before the delivery ring. A single line is a surface whose head is the line. Where an agent writes now, its newest run's head says “Claude Code writes in Core”, “Writing since 7:02 PM” and the clock, the light crosses it, and its lines settle in one by one; an agent whose first line has not arrived stands above the days as a head of its own. | `project-record.tsx`, `project-record.css` |
| A proof's run | As the proof on the canvas: the verdict (or the nine dots while it runs) in the tile, “You ran “The service's tests pass””, “Passed 9:05 AM 3 min 12 s”, “Failed, exit 1 …”, “Stopped Today 4:14 PM” or “Running since 4:13 PM” with the clock; “Run again” (the canvas's own `plan.prove`), “Show its terminal” while it runs; the command in the well, cut, with the mark of who ran it. | `project-record.tsx` |
| The Document | The word “new” is gone: the writer's mark in the margin is lit while new and grey once read. Where an agent writes now, its work sign stands in the margin and “Claude Code writes here” with the clock over the words. The outline counts what is new in the same tint as a lit mark, marks the part an agent writes in with its work sign (still marks for agents only working there), lights the part being read on the well's ground, and steps back on a narrow pane. A package's fields are fact columns. | `document.tsx`, `document.css` |

## Differences from the sketch, and why

- The package and the open point in the List stand flat on the List's surface, not on surfaces of their own: they open
  inside the table, and a surface in a surface is the nested box the owner turned down.
- In the List, a working row's other cells stay on the name's line (the sketch centres them between the name and the
  work line): they keep the line every other row reads them on.
- The List's kinds stand under the part's name as before (the sketch indents them a step further): the outline's
  columns of marks and sentences stay one.
- The selected List row's key stands in the New column in place of its count, as drawn; the column is as wide as the
  key at every width.
- Column heads use the section role, a fact's text the text role, the package's outcome the question role (16 px; the
  sketch has 15): the type check holds every page to the app's roles.
- A run's “Show all” opens its further lines by the house's fold (smooth folds are the one sanctioned exception).
- The day headings of the Record became each run's first fact (“Today”, “Dec 1”); the days stay as sections for a
  reader.
- The foundation's key had no pressed depth; it now presses as every key of the house does (`craft.css`, one line).

## Proven by

`rules-check` (surfaces per part, the ground's state words, sentences and quotes whole, the path cut on one line, new
lit, the keys on the selected row with the red removal, the late undo key under the resting pointer; the Record's
surfaces, its lines in the well with kinds at one edge, the take-back moving nothing, Show all at one width, new lit),
`record-check`, `row-check` (`checkRecordHover` for a line and a single), `part-delivery-shots`, `part-view-check`,
`proof-check` (a proof's run as the proof), `depth-check` (the rule's key pressed, the run's fold), `one-entry-check`
(unchanged in meaning), `outline-check` (one surface, only filled columns, each with one edge, New last and counted,
no key before selection, the narrow row as name over facts, the point's head, well and keys), `glance-check`,
`arrivals-check` (the List's work line under the Core's name, other rows keeping their height, the Core's cells on its
name's line), `same-page-check` (the Rules against a real service), `document-check` (no word “new”, marks lit and
grey, the outline's tint, and a new step: an agent writing in the Core with the reading place still in every frame
as the work begins and ends).

## Outside this package's files

`ui/src/craft/craft.css` (the key's pressed depth, one line) and `ui/src/workspace/project.tsx` (one branch in `row()`
that draws a package of the List as `PackageEntry`, and its import).
