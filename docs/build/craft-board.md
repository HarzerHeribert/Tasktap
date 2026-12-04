# Craft: the project board (package B)

The second wave of the craft round builds the study's items “On the project board” on the foundation
(`docs/build/craft-foundation.md`): a part's card, the purpose, and a note pinned to the board. The forms, measures and
motion are the study's sketches in the app's tokens. The service is not touched.

## A part's card (`workspace/part-card.tsx`, `part-glance.css`)

One foundation surface (`.board-card.part-card.craft-surface`), 254 px wide as before, holding:

| Piece | Form |
|---|---|
| Head (`Head`) | the 28 px tile, the part's name in the statement's weight, one line of facts under it |
| Tile | the writer's mark (`WriterMark`): quiet (`--fg3`) when read; lit (`--craft-active`) when something in the part is new, the mark of the newest unseen write's writer; the agent's `WorkSign` while an agent works there |
| Facts | “18 new” in the accent first, then “Claude Code is working here” (a session busy in the part, still), then the counts in words, separated by space only |
| Work | while the service marks the part live: the words of the work, shimmering (“Claude Code writes States”: the board or entry it writes, or only who and what where that does not fit the facts' room), and its clock |
| Sentence | the part's sentence, whole, under the name (`.glance-says`, `--f-small`) |
| Well (`Well`) | up to three small pictures of the part's drawings (mocks first), each on its own dark tile, and “+ 1 proof” for what has no picture (a proof, a text) |

Work starting or ending moves nothing: the counts at rest give the facts their room, and the work stands over that room
without enlarging it (the counts hidden under it, the facts keeping one line where they are empty). The work and its
clock stand from the room's first line, and the counts go on standing on the lines under it, as many as fit there whole,
what is new first: where the counts take one line at rest the work takes their place; where they take two the work
keeps the first and the counts the second; where they take three (“Claude Code is working here” among them) the work
may take two. The words of work are the longest statement that leaves the counts their lines, a line breaking between
its phrases first (“Claude Code writes” / “Click the icon 0:18”), and no line of the room stands empty
(`glance-check` measures every card and every part of it on every frame through four starts and ends). Above a part's card stands only a refusal (`LiveMarks refusal`); the words of work moved into the head. They
are the card's own words: a press on them selects the card and a double press opens the part, as anywhere on it.

Selected (form A): the name and the tile's mark turn ice, the light crosses once, nothing is set off from the card; the
keyboard's place on a card reads the same way, with no outline round it. Every other thing on the project board is
selected the same way (`board.css`, form A): the purpose (its statement), a note closed or opened, a picture, a docked
row under a card (its sentence and mark; its row is crossed), a drawing's writer. A thing with no name and no surface to
cross, a free shape or a hand drawing, turns its own ink ice: the shape's own edge and words, the drawing's strokes; the
shape's grips are ice as well. Nothing wears a ring or a fill: no violet outline, no dashed frame, no arrival ring on
the project board (a thing arrived at from the List is selected and crossed as the camera arrives). At the far level,
where a name may not show, a selected thing's own edge turns ice as a hairline on its own surface, as a part's card's
does. A chosen connection is its own line in ice. The one name in ice on the board is what Delete, a connection and
⌥⌘Z act on (`glance-check`, form A).
Below near the card is its name, held at its size on the screen at the card's top left as before, and the rest steps
back; at the far level nothing that shows work moves.

## The purpose (`workspace/vision.tsx`, card mode, `purpose.css`)

One surface, 600 px wide, no rail: the statement whole in `--f-question`; For whom, Done when and Left out under it as
`Columns`, each a quiet label with its writer's mark over its whole text, the mark lit on a line new since the person
last looked; the statement carries its writer's mark only while it is new. In a board narrower than the purpose and
the room beside the tool tray (680 px), the purpose is as wide as that room and its three lines stack, so that the board
still opens on it at reading size (`board-view.ts`, the opening framing: “if seeing the whole board would shrink the
type, start at its purpose”); in the narrowest board (460 px) it takes the board's width as before. Selected, every line is a key that opens its
editor in place, as before; the way back on a change of the person's own stands under its line at the line's end, away
from where Save was pressed.

The service keeps 398 by 164 px for the purpose when it lays parts out under it (`core/src/plan/board.rs`,
`sync_cards`). The whole purpose is taller, so at rest it grows upwards from the foot of that room (`PURPOSE_ROOM` in
`board.tsx`): nothing placed under it, by the service or by the person, comes to lie beneath it. While it is selected it
holds its top where the person reaches it and grows downwards over what is under it, as a selected card lies over its
neighbours. The opening framing follows the purpose once it takes that place, as it follows a card's first size.

## A note pinned to the board (`workspace/board-pin.tsx`, `EntryCard`, `EntryCardOpen`, `entry-card.css`)

A free entry without a picture is one surface with a head: the tile says what it is (a note, a file), the statement is
its sentence whole, the facts say what it is, the agent that wrote it if the plan knows one, and the day it was made
(“Note Nov 28”: the pin's key is a UUID v7 that begins with that time; a key of another form gives no day). Opened (the
entry selected, with more than its sentence), the head again and the words whole in the well with the writer's mark; it
lies over the note as the note grown and takes no room. A docked row under a part's card keeps its row form, and an
entry on a part's canvas keeps its form until the canvas's package takes it up (`EntryCard` is ready for it).

## Writer's marks (`workspace/writer-mark.tsx`)

`WriterMark` is the window's one writer's mark: an agent's own mark, the terminal prompt of an agent outside Align52 that
gave no name, and a figure for the person, as the study draws them; quiet when read, lit when new. It takes the writer
as a plan author or as a Record line's speaker (`who`). On a surface (a part's card, the purpose, an opened note, the
Record's runs, an entry on a part's canvas) it is the 16 px glyph in the colour it stands in; in a row (`row`: the
Rules, the Document, the List, a docked entry) it is the agent's 14 px mark, lit and glowing while new, and none for the
person's own words or an unknown writer (`AuthorMark` is that form). The Record, the Rules, the Document and the List
draw it with no change to how they look: their photographs before and after are the same to the pixel in both engines.
`writerAt` (in `part-card.tsx`) names the writer of a key: an entry's last writer, a pin's speaker, a point's
challenger.

## Differences from the sketch, and why

- The card is 254 px wide, not the study column's 298: the service lays parts out 290 px apart and keeps 254 px for each
  card; a wider card would lie over its neighbour. The facts and the sentence wrap one line more for it, and the small
  pictures are 50 by 31 px, not 58 by 36, so three of them and “+ 1 proof” fit the well.
- The facts count every kind (rules too), except what the well counts beside its pictures; the sketch left the rule out.
- The purpose is 600 px wide, not the reference's 640, and its statement is set in `--f-question` (16 px on 22), not
  17 on 25: the type check holds every page to the app's roles.
- A note written by an agent the plan knows names it in its facts (“Note Claude Code Nov 28”); the sketch's note was
  written outside Align52 and names no one.

## Proven by

- `scripts/glance-check.cjs` (rewritten): each card in the new form at 1440, 900 and 640 px; the writer's marks read and
  new; the pictures and “+ 1 proof”; nothing cut; one measure for every card; nothing overlapping; the purpose's columns,
  marks and stacking; the note closed and opened; the work in the head on every frame through four starts and ends,
  motion and reduced motion, still at the far level, the counts standing under the work with no line empty; form A for
  the part's card and for the purpose, a note, a picture, a docked row, a shape and a drawing, selected and under the
  keyboard (the one name in ice is the selected thing's, nothing set off, no violet), and the far level's ice edge; the
  middle and far levels.
- `scripts/outline-check.cjs`: a docked row arrived at from the List is its sentence in ice and one crossing, no ring.
- `scripts/same-page-check.cjs`, `arrivals-check.cjs` (the card part), `entries-check.cjs` (the names and the whole
  purpose at every width), `part-canvas-check.cjs`, `depth-check.cjs` (a card is a surface; the purpose read at 100 %),
  `board-hands-check.cjs` (a note's credit).
- `scripts/same-page-look.cjs` fails on a real plan when two things on its project board lie over each other or words
  in a card are cut (run on a copy of the owner's plan: 13 things, none over another, in both engines).
- `scripts/flat-check.cjs`: inside one craft surface, the tile and the well are that surface's own parts, not a card in
  a card.
