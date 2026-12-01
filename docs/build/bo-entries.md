# Board order, package Entries: an entry on the board is one sentence and stays with its part

## Built

- **Sentence first (D1).** A pin or note on the board is its writer's mark, the glyph its tool has in the tool tray and its sentence, in three columns, at most two lines, in the regular text style. A free entry's width follows its words up to 280 px. For a pin made with `--text … --says …` the sentence is `says` and the words are detail; a file pin's detail is its file's name; a link's detail is its address (a link whose sentence is its address opens from the sentence). A picture pin keeps its picture: on a free card the picture with the sentence under it, in a docked row the picture under the sentence.
- **Detail on selection (D1).** Selecting an entry opens it in place: its line again with the whole sentence, and the detail under the sentence, on the raised ground over what lies beneath. Nothing on the board moves and the board neither scrolls nor jumps (asserted). The detail is at most 440 by 320 px, kept inside the board's view, and scrolls inside itself with the house's edge fade. Line breaks are kept, list items hang from their bullet, Markdown code, links and strong words show as such, and a path, `file:line` reference, code or address moves to the next line whole together with the punctuation that touches it. On a free entry the opened face is the selected card grown, with the same violet edge.
- **Docked rows (D2).** Pins and notes of a part are flat rows between hairlines directly under the part's card, in the card's width, marks and sentences in their own columns so every sentence starts at the same place. Up to three rows show and the rest fold into one counted row ("2 more"), which carries the lit marks of writers with new entries folded into it; double-click or Return on it opens the part. A row is selectable, opens its detail like any entry, keeps the selection keys over it, opens its editor in place (Return, double-click), and can be deleted, taken back and dragged.
- **Free entries (D2).** Dragging a docked row onto the board writes its place with `by_person: true` and keeps its part; only such places are drawn free. Dropped on a part, an entry docks with that part again. While a free entry or its part is selected, a hairline in the connection's line style joins them (no head, no label). Places written before this package carry no mark and are docked. The core clears the mark on every write by an agent or helper.
- **The part card** keeps its own content and its challenge count; nothing about pins is written on it.
- **Part view (task 6).** Pin and note rows hold the sentence; the selected row shows `EntryDetail` under it, then its keys.
- **Core.** The mark is `by_person` on the board's places; a docked pin takes no place of its own, and a card's size estimate includes its dock, so new parts are placed clear of docks.
- **Checks and pictures.** `scripts/entries-check.cjs` (both engines, 360/720/1180 px, in the board lane) and `scripts/entries-sheets.cjs`; `output/board-order/entries-sheet-1.jpg` to `-5.jpg`. The board story, board check, tools check, part delivery shots and status window check were rewritten to docked entries.

## Turned

- Docked kinds are notes, pictures and files, and pins of a newer kind. Drawings and shapes keep the place they were drawn at; a connection keeps its own path.
- A dock shows as many rows (up to three) as there is room for under the card before the next thing below it, so it never covers another card or entry; the counted row always shows what is folded. A selected or edited row always shows, in the last row's place. Row heights are estimated from their content until measured.
- Rows in a dock follow the tool tray's order (notes, then pictures and files, then newer kinds) and within a kind the part view's reading order.
- A file pin is a picture body whose file is not an image, mock or recording; it shows the picture tool's glyph, and its detail is the last segment of its path.
- A connection to a docked entry is drawn to its part. A part with a dock offers no lower connection handle (the dock holds that edge), and an opened entry shows no connection handles over its detail.
- A docked row has no place to nudge with the arrow keys.
- Changing a note's sentence on the board keeps pinned words that say more than the sentence as its detail.
- In the part view a row's mark is the speaker's (an agent quoted by the person shows that agent), as on the board.
- Detail headings in an agent's words are set in the label weight in the detail's grey, so the sentence stays the brightest line.

## Waits

- `node scripts/verify-pages.cjs --fresh --stamp` fails in this worktree because the site's frozen demo was not regenerated (`render-site.cjs` was not run, by instruction); the join regenerates it.
- The part view's pin editor (`project.tsx`, `saveNote`) still writes the field into both `says` and the note's words; changing an agent's note there replaces its detail. `project.tsx` is outside this package.
- `scripts/board-hands-check.cjs`, `scripts/look-project-check.cjs` and `scripts/connection-check.cjs` are in no page group and were not run; the first still queries `.board-note-words` and `.board-author` on notes.
- The native recordings that share `scripts/board-story.cjs` (`native-board-check`, `native-flat-check`, `native-first-run`) were not run; the story now drags the docked note out before the rest of its steps.
- Boards laid out before this package can have parts closer together than a dock needs; such docks fold to the counted row until the person moves a card.

## Seam

- **Proto** (`core/proto/src/project.rs`, `protocol.ts` regenerated): `BoardItem.by_person: Option<bool>` (`by_person?: boolean`), skipped when absent. Points adds `detail` to points in the same file; the two changes touch different types.
- **Core** (`core/src/plan/board.rs`): `Place.by_person: bool`, written to `board/places.jsonl` as `"by_person":true` and left out otherwise; `fn docked(&BoardItem) -> bool`; `fn dock_height(pins) -> i32`; `Board::size` is `(0, 0)` for a docked pin; `Board::sync_cards` adds `dock_height` to a card's size; `Plan::board_action` clears `by_person` on every put by an agent or helper. Test `only_the_persons_drag_frees_an_entry_from_its_part`.
- **`ui/src/workspace/board-pin.tsx` exports:** `type Entry`, `entryKinds`, `docks(item)`, `writerOf(item)`, `entryOf(item)`, `hasDetail(entry, picture?)`, `detailOf(entry, picture?)`, `EntryWords({ text })`, `EntrySentence({ entry })`, `EntryLine({ item, entry, fresh, hidden })`, `EntryDetail({ words, address, file, picture, sentence, project, rev })`, `EntryOpen({ item, page, fresh, pictureFirst })`, `BoardPinView`. Points and Outline show a point's detail with `<EntryDetail words={point.detail} />` under the point's row; by default it starts at the sentence column (`--entry-text-inset`).
- **DOM of a docked row:** inside its part's `[data-board-key="part/…"]` thing, `.board-dock > .dock-row[data-dock-key="pin/…"][data-owned-by="part/…"]` (`.selected` when selected) holding `.dock-entry` (the row itself) and, opened, `.entry-open`. The counted row is `.dock-more`. Docked rows carry `data-dock-key`, not `data-board-key`, so `fit()` in `board-view.ts` never sees them: **Outline's `showOnBoard(key)` frames the part for a docked entry** (`docks(item)` with its part on the board) and selects the entry; the board already does so for `reader.boardPoint`. The momentary mark for a docked entry belongs on `[data-dock-key="…"]`, for anything else on `[data-board-key="…"]`; this package does not style `.board-marked`.
- **Classes:** `.entry-line`, `.entry-glyph`, `.entry-sentence`, `.entry-open`, `.entry-detail`, `.entry-words`, `.entry-text`, `.entry-item`, `.entry-bullet`, `.entry-token`, `.entry-glued`, `.board-dock`, `.dock-row`, `.dock-entry`, `.dock-more`, `.board-thing.entry`, `.board-thing.holds-selection`, `.board-tie`; `--entry-lead` on `.project-board`. Shared detail styles are in `project.css`; `.entry-detail` is one of the scrollers in `ui/src/scroll.ts`.
- **Board lane:** `both entries-check` in `scripts/ci-pages.sh`; `scripts/workflows-test.rb` lists it.

## Done when

| Task | Check or sheet |
| --- | --- |
| 1. Sentence first | `entries-check` (marks and sentences in their columns, two lines at most, card words unchanged, free entry ≤ 280 px); `entries-sheet-1.jpg`, `-3.jpg` |
| 2. Detail on selection | `entries-check` (nothing on the board moves, no scroll, sentence starts where the row's does, detail ≤ 440 × 320 and scrolls, no token broken in its middle, keys over the entry); `entries-sheet-2.jpg`, `-3.jpg`, `-4.jpg` |
| 3. Docked rows | `entries-check` (three rows and "2 more", two rows, rows in the card's width, counted row opens the part by double-click and by Return); `tools-check`, `board-check`; `entries-sheet-1.jpg` |
| 4. Free entries | `entries-check` (drag out writes `by_person: true` with the part, drag back docks, hairline only while either end is selected); `board-check` with the real core; core test `only_the_persons_drag_frees_an_entry_from_its_part`; `entries-sheet-4.jpg` |
| 5. The part card | `entries-check` (card text without pins, "2 challenges" on the card) |
| 6. Part view | `entries-check` (sentence in the row, detail only under the selected row, sentences aligned); `part-delivery-shots`; `entries-sheet-5.jpg` |
| 7. Fixture and photographs | `scripts/entries-check.cjs --pictures`, `scripts/entries-sheets.cjs`; `output/board-order/entries-sheet-1.jpg` to `-5.jpg` |

The sheets against the owner's complaints:

1. A pin no longer shows every word it holds: the board shows one sentence of at most two lines, and the words open only on selection (sheets 1 and 2).
2. The order is the right way up: the sentence stands first in the regular text style, the detail under it in the detail's grey (sheets 2, 4 and 5).
3. A pin shows its part: it is docked under the part's card, or, once the person drags it out, joined to it by a hairline while either is selected; a dock never covers the next card, connections pass around it, and an opened detail keeps inside the board's view (sheets 1 to 4).
4. Entries fit their words: a free entry is as wide as its sentence up to 280 px, a detail up to 440 px, and paths such as `core/proto/tests/project/wire.rs:130` move to the next line whole (sheets 2 and 4).
5. The count per part is the counted row; the backlog of open points is the Points and Outline packages' part.
6. Entries no longer look alike: each carries its kind's glyph, docked rows differ from free entries, and a picture keeps its picture (sheets 1 and 3).
7. Navigation: the counted row opens the part, and the part view lists every pin and note with its detail under the selected one (sheet 5); the List outline is the Outline package's part.
