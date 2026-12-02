# Same page

The before and after photographs of the look and style rounds that this record names under `output/same-page/look/` and `output/same-page/style/` (about 240 MB) are kept outside the repository.

The round that puts the person and the agents on the same page: an agent shows its plan and reasoning digestibly, the person can look before anything is built, a rule has an author, and any agent can continue from the plan. The specification is `tapped-work/briefs/same-page.md`; this file records what each package built.

## Service groundwork

Package 1 (branch `build/sp-1-service`). The four window packages start from here.

### What exists now

- **Board items with a scope.** `BoardItem` and its line in `board/places.jsonl` carry `scope` (the key of the part whose canvas holds the item; absent on the project board), `group` (a free name) and `title` (the entry stands as a large sentence). A scoped item keeps its own coordinates; the service never places it, and it takes no room on the project board: the automatic placement of cards and the height of the docks under the cards skip it. `part` of a scoped item names the board it docks under. The service knows the boards it draws inside a part and keeps a place the person gave one while the board has something to show: `flow/<part>` (the unnamed flow), `flow/<part>/<flow>` (a flow named with `step --in`), `states/<part>`, `architecture/<part>`, each proof by its key and each picture as `picture/<file>`; `<part>` is the part's key without `part/`. A tie (`join … --as joins`) between two boards of one part is a line pin with that scope; a tie across canvases is refused.
- **Who wrote it, per session.** Every record line written from a Tasktap terminal names `session` and `terminal`. Each unseen mark (`SeenWrite`) names the writer's `session`. The page that ends a read carries `puts`, per live session of the project, its entries this device has not seen, by part, counted as things, rules and assumptions, newest first, with up to three keys; and `working`, per part, the live sessions that are working and whose latest plan or code write belongs to that part. A session's start, turn and end wake the project's readers.
- **New elements and verbs.** `component`, `proof`, `group`, `assume`, `change <entry> --as title|badge`, `--in` on `show`, `step`, `state`, `component`, `proof` and `pin`, `pin --at <board>`, and `join` between two states, two steps or two components of one part (kept with the entry it starts at). Files: `components/<part>.md`, `proofs/<part>.md`, `groups/<part>.md`, `assumed.md`; metadata `In:`, `Leads to:`, `Joins:`, `Refers to:`, `Kind of:`, `Run:`. The page that ends a read carries `canvases`: per part that has any, its groups and boards, each drawn board with its nodes and labelled, directed edges.
- **Rules with a ground.** A decision carries `ground`: the person's words (`said`) or evidence (`because`). An agent's `decide` (and `note`, the same verb) needs `--said` or `--because`; the person's needs none; without `--at` a rule binds the whole project. `--said` runs the quote check proven in `poc/said` (`core/src/plan/said.rs`, with Unicode NFKD in place of the PoC's accent fold) against what the person typed in the project; a match keeps the person's original words as whole sentences and the task they were typed in. Outside a terminal the running Tasktap checks the words (`plan.said`). `--because` resolves a proof's key, a record line's id or a `path:line` of the project. `read` and the start brief print the binding rules with their grounds, the rules without a ground as binding no one, and the assumptions apart. A worker's turn that changed the plan is kept as an assumption (`assumed/turn-<result>-<index>`), no longer as a decision.
- **A follow-up types the person's words and its references.** `Capture.about` names what a follow-up to a session is about; the agent receives the person's words, a blank line and one line per key, `About "<name>" in <Part> (tasktap project read --at "<key>").` (without ` in <Part>` for a part itself and for what belongs to the whole project), and nothing of the board's selection brief, nor the words a second time. A new task keeps its brief.
- **What agents are told.** The `AGENTS.md` block and every start brief carry three paragraphs (`TALK_INSTRUCTION`, `PICTURE_INSTRUCTION`, `RULES_INSTRUCTION` in `core/src/plan_runs.rs`): ask in the terminal, in plain words, only what only the person can answer; no invented codes; say in one sentence where something went; a mockup for what the person will see, states, components or a proof for a backend; at most about eight things in a diagram; one sentence per entry; a rule needs a ground and states an aim, not an arbitrary number; an assumption binds no one and its replacement is said in one sentence; a contradiction with a rule is named with its ground in the terminal.
- **The key.** `open-beside`, ⇧⌘U on the Mac and Ctrl+Shift+Y on Windows (`WINDOWS_KEYS`), in the Mac menu (View, after Switch between Project and terminal) and in the Windows menu. It reaches `command()` in `ui/src/workspace/main.tsx` and does nothing there yet.
- **The window's types.** `core/proto/protocol.ts` is regenerated. `boardOf(page, scope?)` (defined in `ui/src/workspace/board-scope.ts`, exported by `plan-reader.ts`) returns the items of one canvas, the project board by default; every reader of `page.board` uses it, but the reader's own assembly of pages and its local merge after a write, which keep every canvas, and one memo dependency in `board.tsx` (`[page.board, …]`), which is an identity. The window's two tables keyed by `ElementBody['kind']` (`project.tsx` names, `tool-arrivals.ts`) name the four new kinds; nothing else in the window changed.

### The new protocol types

As the window sees them in `core/proto/protocol.ts`:

```ts
type BoardItem = { key: string, x: number, y: number, part: string | null, by_person?: boolean,
  scope?: string, group?: string, title?: boolean, pin: BoardPin | null };
type PlanPage = { /* as before */ puts?: Array<SessionPuts>, working?: Record<string, Array<LiveAgent>>,
  canvases?: Array<PartCanvas>, next: string | null };
type LiveAgent = { session: SessionId, terminal: TerminalId | null, agent: string };
type SessionPuts = { session: SessionId, terminal: TerminalId | null, agent: string, parts: Array<PartPuts> };
type PartPuts = { part: string | null, things: number, rules: number, assumptions: number, keys: Array<string> };
type PartCanvas = { part: string, groups: Array<string>, boards: Array<CanvasBoard> };
type CanvasBoard = { key: string, kind: CanvasKind, name: string, group: string, drawing?: Drawing };
type CanvasKind = "flow" | "states" | "architecture" | "proof" | "mock" | "text";
type Drawing = { nodes: Array<DrawnNode>, edges: Array<DrawnEdge> };
type DrawnNode = { key: string, name: string, says: string, role: NodeRole, group?: string };
type NodeRole = "entry" | "subject" | "neighbour";
type DrawnEdge = { from: string, to: string, kind: EdgeKind, says: string };
type EdgeKind = "next" | "leads-to" | "joins" | "refers-to" | "kind-of";
type ElementBody = /* as before, and: */
  | { kind: "step", part: string, flow?: string, ties?: Array<ElementTie> }
  | { kind: "state", part: string, group?: string, ties?: Array<ElementTie> }
  | { kind: "component", part: string, group?: string, ties?: Array<ElementTie> }
  | { kind: "proof", part: string, run: string }
  | { kind: "assumption", at: string }
  | { kind: "group", part: string }
  | { kind: "decision", at: string | null, ground?: RuleGround };
type ElementTie = { to: string, relation: ConnectionKind, says: string };
type RuleGround = { kind: "said", words: string, thought?: ThoughtId, when?: Time }
  | { kind: "because", evidence: string };
type SeenWrite = { at: string, record: string, session?: SessionId };
type ProjectRecord = { /* as before */ session?: SessionId, terminal?: TerminalId };
type Capture = { /* as before */ about?: Array<string> };
type PinAt = { /* as before */ group?: string };
type PlacePicture = { /* as before */ group?: string };
type EditBoard = { /* as before */ project_id: ProjectId | null };   // a session may omit its own project
type SaidQuote = { folder: string | null, quote: string };           // plan.said, Anyone → RuleGround
```

The board kinds' default groups are Flow, States, Architecture, Proofs, Mocks and Texts. `PartCanvas.groups` lists the groups made with `group` in file order, then the names the boards stand in, in board order. `PartCanvas.boards` lists flows (the unnamed one first, then named ones by their first step), states, architecture, proofs in file order, pictures, then the part's free canvas pins (a picture pin is a mock, a note pin a text); a pin docked under a board, a title and a line are no boards. A flow's edges are `next` between its steps in file order, then its branches; the states board's are the transitions; the architecture's nodes are the part (`subject`), its components (`entry`) and the parts it is joined to on the project board (`neighbour`), and its edges the components' ties and those joins. An edge appears only between nodes of its board: a branch to a step of another flow is left out.

### The refusals

Exactly, after `tasktap: ` on stderr:

- `A rule needs a ground: the person's words (--said) or a proof (--because). Without one, write an assumption (assume).`, followed by ` State what the project is after rather than a number, unless the number is a measured edge.` when the sentence holds a digit.
- `These words were not found in what the person typed. Quote them as the person typed them, five words or more, or write an assumption (assume).`
- `The person's words are checked by the running Tasktap, which this command cannot reach. Run it with Tasktap open, or write an assumption (assume).`
- `The ground <ground> does not resolve. Name a proof's key, a record id or a path:line of the project.`
- `Give one ground: --said <the person's words> or --because <proof, record or path:line>.` (exit 64)
- `Only a rule has a ground.` (exit 64, `change --said|--because` on anything else)
- `A tie stays on one canvas: <from> is on <canvas> and <to> is on <canvas>.` where a canvas is `the project board` or `the canvas of <Part>`.
- `A tie between entries joins two states, two steps or two components of one part.`
- `A transition between states and a branch between steps lead to: use --as leads-to.`
- `<from> and <to> belong to different parts: a tie stays inside one part.`
- `<entry> has two ties to <target>.`
- `The flow name <flow> is taken by the step <step>. Choose another flow name.`
- `The key <key> names a board. Choose another name.`
- `The <field> is one line.` (field: flow, group, command, name, words)
- `A pin docked under a board stands in that board's group: leave out --in.`
- `A group stands on a part's canvas.`
- `A group's name is one line.`
- `Only a decision, an assumption, a point or a note stands as a title.`
- `A title is marked with true or left out.`
- `Only a board or an entry of <Part> stands on its canvas.`
- `Dock a pin under a board of <Part>.`
- `Only a pin, a title or a place inside a part leaves the board.`
- `Use --as title or --as badge.` (exit 64)
- `A component needs --at.`, `A proof needs --at.`, `A proof needs --run.`, `A proof needs --says.`, `A group needs --at.`, `An assumption needs --at.` (exit 64)

### What the window packages may rely on

- `puts`, `working` and `canvases` ride only on the page that ends a read (`next` null). `PlanReader.read` spreads that page, so `planFor(project).page` carries them without a change to the reader. When they do not fit beside the rest, they come alone on one more page.
- A session's strip: `page.puts.find(p => p.session === session)`; N is `things + rules + assumptions` of a part; the strip goes when the device has seen those entries by any way (`plan.seen`, as today). The record of the newest entry of each part sorts the parts; `keys` are its newest three. A card the service placed beside a write never counts; any other place an agent wrote (a title, a board moved inside a part) does.
- Unseen marks: `SeenWrite.session` names the writer; send the marks back to `plan.seen` as given.
- A board inside a part is moved by the person with `plan.board_write` putting `{key, x, y, scope, by_person: true, group?}` for its key; a title is `{key, scope, title: true}` (scope absent for a title of the whole project); removing a title or a place inside a part puts the key in `remove`. Groups change by putting the item with another `group`. The service validates every field and answers with the sentences above.
- A follow-up with references: `thought.capture` with `session_id` and `about: [keys]`; `board_context` is ignored for a follow-up.
- The proof's command is `body.run` of its element; the person's original words of a rule are `body.ground.words`, the task they were typed in `body.ground.thought`.
- A rule binds when it has a ground or `author.kind === 'person'`; a rule without either is listed under "No ground" and binds no one.
- `boardOf(page, scope)` is the only way the window reads board items; the project board is `boardOf(page)`.
- `open-beside` arrives as `command('open-beside')` from the menu and from ⇧⌘U / Ctrl+Shift+Y.

### Choices the specification left open

- `--in` names a flow on `step`, a box on its board on `state` and `component`, and a canvas group on `show`, `proof` and `pin`; only flows are drawn per name.
- A named flow's board key `flow/<part>/<flow>` shares its form with step keys: a new step's key passes a flow's board key by, and a flow named like an existing step of its part is refused.
- A tie between entries is kept on the entry it starts at (`Leads to:` and its kin), one per target; it is taken back with `take-back` or goes with its first entry, and a tie to a removed entry is left out of the drawing.
- A board inside a part that the person never moved has no stored place; a scoped item's coordinates are its own, never relative to a card.
- A pin on a part without `--in` docks under the part's card on the project board as before; `--in` puts it on the part's canvas, `--at <board>` docks it under that board.
- The architecture board shows the part as its subject and the parts it is joined to on the project board as neighbours.
- `puts`, `working` and `canvases` ride on the page that ends a read, so the reader needs no change to carry them.
- Working sessions are found from memory: the place of each session's latest plan write (as the page publishes it) or code write (as the code registry sees it).
- A rule binds when it has a ground or the person wrote it. An agent's rewrite of a rule whose sentence and ground did not change passes without a new ground; a changed sentence keeps its ground unless `--said` or `--because` replaces it.
- `--because` takes a proof's key, a record id with or without `record/`, or `path:line` of a file under the project root with at least that many lines.
- The quote check returns the first match in the person's messages, newest first; the original words are the whole sentences around the matched words, cut at `.`, `!`, `?` and line ends, on one line.
- Outside a terminal, `--said` asks the running Tasktap through `plan.said` (open to any local caller, as `project.where` is); it answers only with whole sentences that hold at least five of the quoted words.
- A worker's turn that changed the plan is kept as an assumption; a worker's reported plan edits keep landing as they are, so a rule among them stays without a ground until someone grounds it.
- A follow-up's line for a part itself and for what belongs to the whole project leaves out ` in <Part>`; an unknown key keeps its key as its name.
- On Windows `open-beside` is Ctrl+Shift+Y; `settings-rows-check` used Ctrl+Shift+Y as a free key a person records and now uses Ctrl+Shift+H.
- `boardOf` is defined in `board-scope.ts` and exported by `plan-reader.ts`, because `tool-arrivals.ts` has a unit test that runs without a page.

## Readable at every zoom

Branch `build/same-page-look` (from `build/same-page`). The owner looked at the joined round in Tasktap Review: "zooming
out almost transforms into senselessness"; "muted text on this background is horrendous and not easy to read. The
Graphics are in ugly boxes not easy to read or understand and are outright kinda ugly. Also they are tiny even though
the canvas is big enough to show them in high detail." His plan (`tapped-review`, eleven parts with screenshots and
drawings placed by agents) was photographed before anything changed and after, by `scripts/same-page-look.cjs`, which
serves a copy of the plan from the Review build's service on a throwaway data folder: `output/same-page/look/before/`
and `output/same-page/look/after/`: each part as it opens, at 100 %, at 50 % and at 20 %, and the project board at
100 %, 50 % and 20 %, in Chromium and WebKit at device scale 2, 1440 by 900; after also an entry opened from a badge, the
project board at 30 %, and its List, Rules and Record.

### Faults, causes and repairs

| Fault | Cause | Repair |
|---|---|---|
| A screenshot showed tiny inside a rounded box that cut it. | Every mock was a fixed 300 × 190 frame on a raised fill with a border and a 10 px radius; the picture was letterboxed inside it (a 1800 px screenshot at a sixth of its pixels), and what reached the frame's edge was cut by its hidden overflow. A phone's long page showed a sliver. | A mock is its picture (`MockFace` in `part-canvas.tsx`): its own size at its own density, up to 960 × 960 with its proportions, one hairline (`box-shadow`, no border, so nothing of the picture is covered), radius 6, no padding, no inner scroll. The density comes from the file (a PNG's `pHYs`, a JPEG's JFIF density, `@2x` in the name; `densityOf` in `picture.tsx`), an SVG's size from its width and height or its view box. A double-click frames a mock to fill the room. |
| The board's sentence was a quiet grey line far wider than its picture, with a dot before it. | The name used the secondary tone at 12 px on one line (`white-space: nowrap`), so a sentence of 150 characters made its board 1100 px wide over a 300 px picture. A picture shown on a part had no writer the board could find, and the writer's mark drew the unknown writer's dot. | The name stands over its board in the bright tone (`--f-label`), at most two lines as wide as the board, broken between words (never inside one), ending in "…" after a whole word. A picture's writer is the writer of the entry it is shown on; nobody known, no mark. |
| Diagrams, flows and proofs stood in boxes inside boxes. | Every board kind had the same raised, bordered, padded frame round its own boxes. | A drawing stands on the ground as itself; a proof is its sentence over its command and Run between hairlines. A selected board wears a violet outline 8 px out. |
| Text under 12 px at 100 %. | Diagram words and group names used the fine-print role (11 px); the text file's name and the badges' numbers the figure role (11 px); the group label's 13 px was overridden to 11 px by `.project-page h2`, and the proof's command's 12 px to 11 px by `.project-page code` (same specificity, loaded later). | Diagram words and group names use the small role (12 px) in the drawing and in its measurement (`ROLES` in `diagram.tsx`); the file name the code role (12 px); the badge 12 px; the group label and the command win with `.board-plane` before their selectors. |
| A part opened at 83 % or 88 %. | A part opened fitted when fitting stayed above 80 % (`OPEN_ZOOM`). | A part opens at 100 % on its caption and first group, never shrunk; F still fits everything. The row width is the room at 100 %, never under 960 px, so a row of large boards wraps. |
| Zooming out made everything tiny and then senseless. | Every word on a canvas scaled with the plane: at 50 % names were 6.5 px, at 20 % 2.6 px; the words of connections scaled too ("captions are paper"). | Three levels of detail (below). Below 100 % names, group labels, the caption, badges and the words of connections hold their size on the screen (`--hold`, 1 / zoom); a level changes only what shows, never a place. |
| A badge read as two tiny stacked numbers. | `.project-page :is(p,strong,figcaption,code,dd,span){overflow-wrap:anywhere}` reached the badges through their `span` row; a long caption squeezed the row in its flex line to its minimum, which `anywhere` made one digit wide: "16" stood as "1" over "6". | The badge row and each badge never shrink and never wrap; a badge is its glyph and its number side by side at 12 px, one per kind; its name says what it counts ("16 decisions on Core"). |
| Muted text on the dotted ground. | Names, sentences and a rule without a ground used `--fg2` or `--fg3`; counts and secondary words were 11 px in `--fg3`. | Everything a person reads is `--fg` (17.7 : 1 on the ground `#0a0a0b`); counts and secondary words are `--fg2` (8.0 : 1) at 12 px or more; `--fg3` (4.8 : 1) is left for nothing that must be read. Applied to the canvas, the cards, the strip, the Rules view (counts, column heads, a rule without a ground, a code ground), the Record (times, day headings) and the opened entry (its detail and ground). |
| On the project board below 100 % card names shrank and, held, broke inside words ("Challe / nges") or were cut by their card. | Names scaled with the board; held inside the card's width they broke anywhere and the card's hidden overflow cut them. | A copy of the name in the card's flow (`.glance-room`, never shown) keeps the card's layout still at every zoom; the name stands over it, held, wraps only between words and may reach past its card into free ground; where it would reach another card, another name or a connection's words it steps back at that zoom (`data-crowded`). Below near a part's card is its name; pictures, counts and the small text of other cards and docked rows step back. |
| The Record named a moved picture by its file path. | The service writes a board inside a part with its key when no element has that key (`picture/.tasktap/project/scratch/…/core-what-talks.svg`). | The Record names a board inside a part as its canvas names it, in quotes (`actionText` in `project-record.tsx`), for the lines already written too. |

### Caps and thresholds

- **Mock cap 960 × 960.** 960 px is the widest picture that leaves an opened entry (340 px) room beside it at 100 % in
  a window 1440 px wide. His screenshots of the app are 1800 px wide, taken at double density without saying so in
  the file: they show at the cap, 960 px, their 13 px type at 14 px; a file that says its density (the fixture's PNG at
  144 dpi) shows at half its pixels, 900 px. As tall as it is wide, the cap shows a phone's whole page (780 × 2672) at 280 × 960, readable, where a lower
  height would make it a sliver. Smaller pictures keep their own size.
- **Name band 48 px.** A board's name stands at the foot of a band of fixed height over the board, 6 px above it, so a
  level never moves a board: two held lines of 18 px fit its 42 px down to a zoom of 0.86, one line down to 0.43.
- **Levels.** Near at 0.86 and above: every board whole. Middle from 0.43 to 0.86: a board is its name on one line at
  a constant size over its picture or its diagram's silhouette (boxes and lines, no words), flows and proofs keep their
  shapes; badges of boards, "new", docked rows' words, the words of ties and an opened entry step back; tie lines stay;
  a title is its sentence on one line. Far below 0.43: each group is one block with its name and count (the name may
  reach over the free room at the block's right, and its count goes under it when the room is narrow); boards, titles
  and ties step back; the caption and its badges stay, held. The thresholds follow from the band: below 0.86 two lines
  no longer fit it, below 0.43 one line does not. Trying them on his plan: at 0.86 a diagram's 12 px words are 10 px,
  the smallest that still reads; at 0.5 his screenshots are 450 px wide, recognisable but not readable.
- **On the screen.** Below 100 % held text is 12 px or more on the screen at every zoom (names 13 px, the caption 20 px,
  connection words 12 px). While a pinch moves, the held size follows in steps (as the words of connections did before,
  so that a wheel tick repaints no caption); 90 ms after the last frame it is set exactly, once, and a level changes at
  once when the zoom crosses a threshold. A level fades in 100 ms by opacity alone, at once with reduced motion or still
  effects.

### Verification

`scripts/part-canvas-check.cjs` (lane `workspace`, both engines) opens the cue sheet of the fixture
(`scripts/part-canvas-fixture.cjs`: a 1800 × 1100 PNG at 144 dpi, an 1800 × 1125 SVG, a 390 × 1300 phone page, two
drawings with a tie, 17 rules on the caption, a connection with words on the project board) and asserts: the part
opens at 100 % on its caption and first group; each mock's size against its picture and the cap (900 × 550, 960 × 600,
288 × 960), its density, the picture filling its board with its proportions, no padding, no inner scroll, one hairline,
its name in two lines at most over it; the smallest text per board at 100 % (12 px or more for every role); at 1, 0.6,
0.3, 0.12 and 0.9 the level, that no board or label moved, which roles show, that names, labels, counts, badges, the
caption, tie words and blocks are 12 px or more on the screen, and that nothing lies over anything; the contrast of
every text role against what it stands on (7 : 1 for names and sentences, 4.5 : 1 for the rest); each badge's glyph and
number on one line at 12 px with its name, also squeezed to 120 px; a double-click filling the room; the fade and
reduced motion; and the project board at 1, 0.6 and 0.3 (card names and connection words 12 px or more, no name over
another card, another name or the words, no name broken inside a word). `rules-check` now holds a rule without a ground
to the tone of every other rule.

Checks of other rounds rewritten to this design: `rules-check` (a rule without a ground in the tone of every other);
`connection-arrangements.cjs` (a caption's cut is read with its scale, since words hold their size below 100 %);
`board-check` and `connection-check` (an idle board writes nothing once the held size has settled, 90 ms after the last
frame, where before it wrote nothing from the last frame on).

On the branch's last code: `cd ui && npm run check` (100 tests) and `npm run build` exit 0; `node --check` on every
`scripts/*.cjs` exit 0; `ruby scripts/workflows-test.rb` exit 0; `scripts/ci-pages.sh` `workspace-pages` (7 min),
`layout` (9 min), `integration false` (8 min), `integration true` (10 min) and `behavior` (1 min), one after another,
each with a fresh short `RUNNER_TEMP` and `CI=true`: exit 0. In an earlier run of `integration true` on the code before
the last two small commits, `countdown-check` failed once in Chromium (it waited 8 s in vain for a terminal's countdown
to show) and passed alone in both engines and in every other run; this round does not touch the countdown. The site:
`node scripts/render-site.cjs` exit 0 and `node scripts/verify-pages.cjs --fresh --stamp` PASS. `connection-check`
rewrites the committed pictures under `output/rebuild/` on every run; they were left as committed.

## Join

Package 6 (branch `build/same-page`, from `build/sp-1-service`). The five packages are one branch; the seams between them are closed, the faults the reviews found are repaired, and the round is proven against a real service in both engines.

### What was merged

Merge commits, in this order: `build/sp-5-glance` (e25cc425), `build/sp-2-canvas` (20ebaf5c), `build/sp-3-beside` (43df0c43), `build/sp-4-rules` (288a42ed). Conflicts were resolved by what the window does: the part card keeps the glance's facts and the canvas's faces stand before it (`board || i.title ? canvasFace(i) : e ? …`); the part's List keeps the Canvas/List switch and loses the stage mark; `ProjectBoard` has no `stages` prop; the project head is the glance's facts with the Rules key beside Board, List and Record; the composer reads the pairing and also stands in the Rules view; `boardKeys` reads the selection on a canvas and in the Rules view; the lanes and `workflows-test.rb` list every package's check.

### The seams

| Seam | Commit | Proven by | Photograph |
|---|---|---|---|
| Open beside opens the part as its canvas, framed on the newest entry at reading size. `showBeside` calls `showOnBoard(project, key, {reading: true})` without a cast, only when the entry's canvas is the part's (an entry no canvas draws leaves the part to open as it would). The part's own key, which a picture shown on the part writes too, is passed by. | 749969f5, 077e42e8 | `same-page-check` "Open beside pairs Project with the terminal and opens Menu bar icon as a canvas of the service's boards … at 1.00 on the newest entry; the keyboard stays in the terminal" (selection is the newest entry, its board in view, zoom 1 or the largest that fits); `beside-check`, whose part has no canvas, failed on the merge commit at "the keyboard stays in the terminal" (Open beside went to the project board) and passes | `join/target-2-*.png` |
| The task field's chip on a part's canvas is the part while nothing is selected and the selected boards or entries otherwise, paired or not; Tell an agent from a badge and from a rule puts its entry there. | 749969f5 | `same-page-check`: paired chips (the newest entry, the part, the badge's assumption, the selected board); unpaired on Core's canvas (Core, States, Core again; this failed on the merge commit); the Rules view's Tell an agent (`.board-task-chip`) | `join/target-2-*.png` |
| A proof link in the Rules view travels to the proof's board on its part's canvas. | (worked as merged) | `same-page-check` "a proof travels to its board on Core's canvas" (selection is the proof, its board in view) | `join/target-3-*.png` |
| The List of a part and the top-level List carry no stage mark. | bd4ba39b | `glance-check` "the part header and the part's List name no stage"; `same-page-check` checks the board, the part's canvas, the part's List, the Rules view and the project's List | `join/glance/3-list-*.png`, `join/canvas/8-list-*.png` |
| The plan in its own window comes forward without taking the keyboard: `host.window {do: 'front', focus: false}`; `make_or_raise` raises a `Keyboard::Keep` window with `front_keeping_keyboard` (the Mac's `orderFrontRegardless`, Windows' `SW_SHOWNOACTIVATE`), the same way a new plan window is first shown. | 749969f5 | `beside-check` "the plan's own window comes forward without taking the keyboard from the terminal" (the `front` call carries `focus: false`); the host's keyboard itself needs the real app (see What is not verified) | `join/beside/*-08-plan-window.png` |
| The strip's and the cards' thumbnails are one small picture per kind (`kind-thumb.tsx`): a mock its picture, a flow, states, an architecture, a proof and a file their drawing; an entry no board draws its tool's drawing in the same frame. The strip shows one picture per thing: two steps of one flow are that flow once, a part's own key its newest picture. | bd4ba39b, e9e1cc23 | `same-page-check` "the strip and the cards draw the same pictures per kind" (same size, same drawing) and the strips' kinds; failed on the merge commit | `join/target-1-*.png`, `join/target-5-*.png` |
| One real-service proof of the whole round. | 077e42e8, e9e1cc23 | `scripts/same-page-check.cjs`, lane `behavior`, both engines | `join/target-1…5-*.png` |

`same-page-check` starts a real service on a throwaway data folder (`planService`), launches two fixture sessions from typed tasks (Claude Code and Codex, `Capture.agent`), and Claude Code's session writes with the real command: components and their ties, states with transitions, a proof, a text file docked under the architecture, a rule on a `path:line`, a rule on a proof, an assumption and a point in Core; three rules of the whole project on the person's typed words; mocks and flows in Project surface and Speech, and the joins between parts. The person's own rule is written through `plan.write`; this device then sees all of it. Claude Code then draws Menu bar icon (the waiting mark and the menu as mocks in the groups States and Menu, a tie between them, a rule on the person's words, an assumption, a flow of four steps named "From a question to its terminal", two more mocks), and Codex draws in Workspace window. The window, with the beside scene's two agents made the service's two sessions, shows: the strips' words from `page.puts` and their pictures; Open beside and the canvas of the service's `canvases`; the paired field's chips; a follow-up that the fixture launcher delivers, whose brief (what the session receives) is the person's words, a blank line and `About "A terminal waits" in Menu bar icon (tasktap project read --at "picture/…").`; the cards' facts; Core's canvas with every board kind, the badges and the docked protocol; the Rules view with each ground; and no stage word anywhere. `--pictures <dir>` keeps the five situations of the target pictures.

### Faults repaired

| Fault | Cause | Repair | Commit | Proven by |
|---|---|---|---|---|
| An opened run of the Record repeated the writer's name on every line. | `row()` drew the name for lines inside a run as for a single line. | Lines inside a run keep the writer's mark (it is lit while the line is new) and leave the name to the run's row. | bd4ba39b | `rules-check` "an opened run repeats the writer's name on its lines"; `join/rules/*-record-run-opened.png` |
| "Earlier entries" was an outlined key. | It used the plain `.btn` with its inset edge. | Borderless and tinted like the house's keys. | bd4ba39b | `rules-check` reads its computed edge and ground |
| "esc Board" in a part's head stood with an outline. | Opening a part put the keyboard on the way back (`.path-up`), and its focus ring read as an outlined key. | A part's canvas takes the keyboard itself (its Escape leaves); a page without a canvas still gives it to the way back. | 749969f5 | `join/canvas/*.png`, `join/target-3-*.png` |
| "Send to terminal" | Checked: it is the task field's own submit key (`.key`), the same element and look as "Start". | None needed. | | `join/target-2-*.png` |
| A part card showed "1 challenge" with a dot in the code face. | The glance kept `ChallengeCount` beside its words. | The card's line of counts says "1 open point" in plain words. | bd4ba39b | `glance-check` (no `.challenge-count` in the counts); `same-page-check` "2 diagrams, 1 proof, 2 rules, 1 open point" |
| The sidebar printed a stage word beside a project; `projectStage` was dead. | The sidebar still read `useStages(…).facts.current`. | `.side-stage`, its CSS and `projectStage` are gone. | bd4ba39b | `frames-check` (no `.side-stage`, no stage word in the tree); `same-page-check` `noStages` |
| Documents said "Decisions" for the Record's filter. | Written before the filter was renamed. | "Rules" in `docs/project-command.md`, `docs/core-design.md` and the guide; the guide brought to the round (canvas, strip and Open beside, Rules view, card facts, no stage ladder, Agreed or answer field); `guide-check`'s stage-word assertion rewritten to the round's names. | ec66bd99 | `node --test scripts/guide-check.cjs` |
| A picture shown on a part also writes the part, so the strip drew a generic glyph for the part's key and Open beside could frame the part instead of the newest entry. | `puts.keys` names the part among the newest keys. | Open beside passes the part's own key by; the strip shows the part's newest picture for it, once. | 077e42e8, e9e1cc23 | `same-page-check` the strips' pictures; failed before |
| Core's architecture counted Menu bar icon's rule and assumption as its badges and stood "new" with Codex's mark for a change in Workspace window. | An architecture draws neighbouring parts as nodes, and badges, newness and the board's writer were read from every node. | Only a board's own nodes (`role: entry`) bring entries, newness and the writer; `scopeOfKey` and the thumbnails read the same. | 077e42e8 | `same-page-check` (no badge and no "new" on Core's architecture); failed before |
| Codex's strip showed the same flow twice. | Two steps of one flow were two thumbnails. | One picture per thing. | e9e1cc23 | `same-page-check` "Codex's strip shows its flow and its mock once each" |
| `rules-check` failed twice at "The record stands on the grounding line" (its first run on the joined branch, and once in the workspace lane), and passed alone. | The Record stands on the line in the render after the one that read it; the check read the mark as soon as the line was in the page. | The check waits for the line to be marked (5 s) before it asserts. | 3df4c905 | `rules-check` in both engines in the workspace lane |
| `connection-check` failed on the joined code, alone too, and passed on `build/sp-2-canvas` and on `build/sp-5-glance`. | The glance's small bare cards let the board fit at a larger zoom, so the check's pan before choosing the note left the note under the board's edge (the click landed on the worktable). | The check frames the board again (Fit) before it chooses the note. | 47d0703e | `connection-check` in both engines, in the integration lanes |
| `entries-check` read "2 challenges" on a card. | It described the card before the glance. | It reads "2 open points". | 47d0703e | `entries-check` in both engines |
| Every run of the workspace lane rewrote the canvas package's committed photographs. | `part-canvas-check` always wrote into `output/same-page/canvas/`. | It photographs only with `--pictures <dir>`. | e9e1cc23 | the lanes leave the tree as it was |

### Open decisions for the owner

- The Vision view has no button since the stage line went; it is reached from Record rows, and the board's purpose card edits the vision lines. Keep it that way, give it a key in the project head, or fold it into the purpose card.
- Open beside selects the newest entry, so the task field's chip starts on that entry (as target 2 shows a selected board as the chip); package 3 had planned the part as the first chip.
- The strip's count includes a part's own change when a picture is shown on it ("put 10 things" for nine boards and the part). Counting it once needs the service to leave the part out of `puts` when the same write adds a picture board.
- The Rules view stands under its own heading ("tapped › Rules", the filter, "esc Board") rather than in a tab row "Board Rules Record" as in target 4.
- A rule without a ground counts in its part's decision badge (Core shows 3 with two grounded rules).

### What is not verified

- Native checks that need the real app, touched by this round: `join-4-native`, `native-board-check`, `package-return-native-check`, `prism-native-check`, `rows-native-check` (rewritten by packages 4 and 5), and those that open a part by a double-click or read an answer field: `z-join-native`, `zp-live-native`, `native-flat-check`, `challenge-signed-native`. None was run.
- The host's raise without the keyboard (`front_keeping_keyboard` for an existing plan window) is built and linted, not watched in the real app on the Mac or Windows.
- Real agents receiving the person's words with one reference line (proof D) need the owner's login; the fixture launcher's delivery is proven.
- Ctrl+Shift+Y was not pressed in a Windows web view.
- Tasktap Review was not built in this join.

### The five targets, built

`node scripts/same-page-shots.cjs --targets <folder of the target pictures>` makes every photograph of the round again into `output/same-page/join/`: `target-N-chromium.png` and `target-N-webkit.png` (from `same-page-check`, real service), `target-N-sheet.jpg` (target left, WebKit right), and the packages' states in `glance/`, `canvas/`, `beside/` and `rules/`.

1. **The terminal says where.** Built as the target, with Codex's terminal below and its own strip. Differences: the strip keeps the flat look of the question and result strips rather than a boxed row (package 3's choice); it shows two pictures, because the part's own change and its newest mock are one thing; its count includes the part's change ("put 10 things" for nine boards and ties).
2. **The plan beside the terminal.** Built: Project at the terminal's right, Menu bar icon as its canvas at reading size on the newest entry, the chip "A terminal waits" and Send to terminal. Differences: at reading size the pane shows the flow board alone and the States and Menu groups lie beyond it, where the target shows all three groups smaller; the flow board sets its four steps two to a row with a turn-down arrow at the row's end, where the target draws one row; the task field stands over the canvas's lower part.
3. **The backend part.** Built from the service's own canvas: the architecture with Core as its subject and the parts it is joined to dashed, the lifetime's states with their transitions, the proof with Run, the protocol docked under the architecture. Differences: the service names a drawn board and its group by its kind ("States", "Architecture"), so the writer's names of the target ("Lifetime", "What talks to the Core") cannot be given; a component cannot be tied to the part itself, so Socket and its components stand apart from Core; the text file docks as a row with its sentence, not as a chip with its line count; the caption carries the part's rule badge.
4. **Rules with their origin.** Built: the groups Whole project, Core, Menu bar icon and No ground, each ground beside its rule (the person's typed words, a `path:line`, a proof that links to its board, "You"). Differences: the view has its own heading with "esc Board" rather than the tab row of the target; the filter offers Proven and Assumptions rather than "Agents'"; the writer is a mark in its own column rather than "You, to Claude Code".
5. **The project at a glance.** Built: each card's name, small pictures, counts by kind, the agent working there and what is new; Record, which nobody drew for, is its name alone; the arrows stay. Differences: the service places the cards in a tight grid, so a connection's caption stands off its short line ("reads" over the cards, "local" partly behind Menu bar icon's card); the counts also name rules and open points; the live line says "is working here" where the target says "is building here".

### Verification

On the branch's last code (`core/` is unchanged since the last merge, 288a42ed):

- `core/`: `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo test --workspace --no-fail-fast`: exit 0.
- `host/`: `host/scripts/build-core.sh` exit 0; `cargo clippy -- -D warnings` exit 0 and `cargo test` exit 0 (56 tests) with the speech helper copied from the main checkout's `host/binaries/` (the host's build needs it as a resource; `host/speech` is unchanged); `cargo fmt --check` exit 0.
- `ui`: `npm run check` (100 tests) and `npm run build` exit 0; `node --check` on every `scripts/*.cjs` exit 0; `ruby scripts/workflows-test.rb` exit 0; `node --test scripts/guide-check.cjs` exit 0.
- `scripts/ci-pages.sh` lanes, each with a fresh short `RUNNER_TEMP` and `CI=true`: `integration true`, `integration false`, `layout`, `workspace-pages`, `behavior`: exit 0.
- The site: `node scripts/render-site.cjs` exit 0, `node scripts/verify-pages.cjs --fresh --stamp` PASS; `python3 scripts/build-site.py`, `node scripts/verify-pages.cjs` and `node scripts/story-check.cjs` pass in both engines.

## Keys that say their outcome

The owner photographed three things in the joined build: the keys “Place as title”, “Tell an agent”, “Take back” under an opened entry on a canvas; a floating “Take back ⌥⌘Z” at a selected entry on the project board; and that key with “What changed” opened over two long lines, one struck, both cut at the panel's edge so they looked the same. His words: “what is that take back and what is what changed? This is super weird and calls for an action a user cannot know the outcome hence my confusion and the other buttons are also doing similar”. Nothing in the window asks to confirm, so the key itself and what stands around it now say the outcome before the press.

### The keys, before and after

| Where | Before | After | What the key does |
|---|---|---|---|
| A selected entry on the project board (the floating key), a row in a part, a part's pinned row, a row of the List, a Vision line, when an agent's new write **added** the entry | Take back ⌥⌘Z | Remove this rule ⌥⌘Z (note, point, part, step, picture, assumption, vision line…: the entry's noun) | Takes back the agent's write: the service removes the entry, and anything else that one write added. |
| The same places, when the write **changed** the entry | Take back ⌥⌘Z | Undo Claude Code’s change ⌥⌘Z (the writer's name) | Takes back the write: the entry returns to what it held before. |
| The same places | What changed | Show what changed / Hide what changed | Opens the comparison under the keys. An added entry has nothing to compare and has no such key. |
| An entry opened from a badge on a canvas | Place as title | Show as title | Stands the sentence large on the canvas. |
| The same | Tell an agent | Add to my message | Selects the entry, so it becomes the chip in the task field. Nothing is written or sent. |
| The same, a rule or an assumption | Take back | Remove this rule / Remove this assumption | Removes the entry (the person's removal, whoever wrote it). |
| The same, a point; a point in a part's List | Set aside | Close this point unanswered | Sets the point aside with the reason “by the person”. |
| A sentence standing as a title | Back to badge | Show as badge | Takes the title away; the entry counts in its board's badge again. |
| A proof's board | Run | Run in a terminal | Opens a terminal pane beside the plan and runs the proof's command in it. |
| A group's label | Play / Playing | Play the flow / Playing the flow (flows for two or more) | Lights each step of the group's flow in turn. |
| A selected row of the Rules view | Take back (⌥⌘Z on an agent's rule) | Remove this rule, or Undo Codex’s change ⌥⌘Z | The person's rule is removed. An agent's rule is taken back through its newest write, read when the row is selected: a write that added it removes it, a write that changed it brings the earlier sentence back. |
| The same | Tell an agent | Add to my message | Puts the rule in the task field as a chip. Nothing is sent. |
| A line of the Record, alone or in an opened run | Take back ⌥⌘Z | Remove this rule / Undo Claude Code’s change / Put back this rule / Put back the change ⌥⌘Z | Takes back the line's write: from the line's blocks, an added entry goes, a removed entry returns, a change is undone, a take-back of a change is put back. |
| The strip under a terminal | Open beside ⇧⌘U | Open the plan beside ⇧⌘U | Opens the Project tab in a pane at the terminal's right on that part. Its tooltip names the part. |
| A chip in the task field (its tooltip and spoken name) | Remove board selection from task / Remove X | Take X out of my message | Takes the chip out of the message. |
| A canvas entry's kind and a badge's spoken name | Decision, “2 decisions on Flow” | Rule, “2 rules on Flow” | The word the Rules view and the keys use. |
| New: the way back | — | “Rule removed  Put back the rule ⌘Z”, “Note removed  Put back the note ⌘Z”, “Change undone  Put back the change ⌘Z”, “Point closed unanswered  Reopen the point ⌘Z”; after a Record line: “Remove the rule again”, “Undo the change again” | Takes back the take-back (or reopens the point) while it stands. |

Kept as they were, because each already names its thing and its result: Send to terminal, Show on board, Change, Open package, Reopen point, Test assumption, Earlier entries. The counted badges stay a glyph and a number: they are marks that open their entries, with a spoken name that says what they count.

### How each rule is met

1. **A key names its thing and its result.** The service now says on each unseen write whether it added the entry (`SeenWrite.added`, from the record's blocks: a block in a plan or pin file with nothing before it), so the label is known when the key appears. The noun comes from the entry (`nounOf` in `ui/src/workspace/change-words.ts`), the writer from the entry's mark. The chord stays beside the key it triggers. Commits 882c8c61, 8345098d.
2. **What will go or come back shows before the press, in place.** While a removing key has the pointer or the keyboard, every place of what that write would remove (the card, the opened face, the row, the rule, the opened canvas entry, the point) fades and its words are struck; the key itself stays as it is. While an undo key has them, the earlier sentence stands where the sentence is: the sentence keeps room for both from the moment the key appears, so showing the earlier one moves nothing. A part's card, which shows no sentence, gets a dashed outline. In the Record the line's own words are struck. The fade has a transition only without reduced motion. The preview follows from state, which key has the pointer or the keyboard and what that key would change, and every change of the page marks those places again: an earlier sentence drawn a render after its key, a key that appears under a resting pointer, and a key drawn anew all keep the preview. It ends when the pointer and the keyboard leave the key, or when the key is gone and no key holds the keyboard or stands under the pointer (`foretell` in `ui/src/workspace/outcome.tsx`; `rules-check` “late earlier sentence”).
3. **The way back is stated.** It exists: the service takes back a take-back (`core/tests/project_plan.rs`, “an unseen write says whether it added the entry and a take back is taken back”: a change undone and put back, an added part removed and put back), and against a real service `same-page-check` removes Claude Code's rule from the Rules view and puts it back as it was, and `challenge-check` reopens a point closed without an answer. After a removal, an undo or a closed point, the window's lower left shows for five seconds what happened in the quiet tone and the key that puts it back, with ⌘Z while it stands (and not inside a field or a terminal). The Rules view, the Record, the List and Vision have the same foot. After the five seconds the Record still offers the way back on the take-back's own line (“Put back this rule”).
4. **What changed is a real comparison.** One statement says whose change and to what (“Claude Code changed this part’s sentence”, “Codex moved this note”, “Codex changed this note’s detail”, “Claude Code changed this rule’s place”). A changed sentence stands once, whole and wrapped in a panel of at most 440 px on its own line under the keys: unchanged words plain, removed words struck in the quiet tone, added words in the bright tone. A write that left the sentence as it was is the statement alone. The statement is read from the record's previous block against what the entry holds now: its sentence, name, place, group, ties, ground, command and pictures for a plan entry; its sentence and detail for a pin; its place, part, title and group for a board place.
5. **Every key and panel this round touched** is in the table above.
6. **No standing text.** The way back stands for five seconds after a press and goes; previews show only while a key has the pointer or the keyboard. Keys stay borderless and tinted.

### Proven by

- `scripts/keys-check.cjs` (new, workspace lane, both engines), on the project board: “Remove this note ⌥⌘Z” with no comparison key; the note fades and its words are struck on hover and on focus, not after; the press takes back `record-added`; “Note removed / Put back the note ⌘Z” stands and ⌘Z takes back the take-back. “Undo Codex’s change ⌥⌘Z”: the earlier sentence stands in place on hover and on focus and the opened note keeps its size; the press and “Change undone / Put back the change”. The part card's undo marks the card. A preview ends when its key goes. Show what changed at 1440 and at 560 px: the long sentence with only “seat” and “row” marked, both sentences whole, not cut by the panel or the board, wrapped in at most 440 px; a short sentence with “piano” and “oboe”; a changed detail and a moved note as one statement each. On a canvas: Show as title, Add to my message, Remove this rule with its preview and way back. `--pictures <dir>` keeps the photographs.
- `part-canvas-check`: the four keys of an opened entry, Add to my message writes nothing, Remove this rule's preview on hover and on focus, its removal and Put back the rule; Close this point unanswered with its preview, ⌘Z reopening the point; Show as title and Show as badge; Run in a terminal with its tooltip; Play the flow and Playing the flow.
- `rules-check`: Remove this rule and Add to my message; Claude Code's changed rule offers Undo Claude Code’s change with the earlier sentence in place on hover and on focus and the row unmoved, the undo of that write and its way back; the person's rule removed with its preview and put back with ⌘Z; an agent's new rule removed through its write; a Record line in a run says Undo Claude Code’s change, strikes its words on hover and offers its way back.
- `outline-check`: a point in the List says Remove this point, fades on hover and on focus, and offers Put back the point. `part-view-check` (real service): an agent's new rule in a part says Remove this rule, has no comparison and fades on hover. `beside-check`: Open the plan beside with its chord and the part in its tooltip. `challenge-check` (real service): Close this point unanswered with its preview, Reopen the point in the service. `project-surface-check` (real service, via `flat-check`): the Record line says Remove this rule and offers Put back the rule. `same-page-check` (real service): Add to my message, Run in a terminal, Remove this rule and Put back the rule against the service. `guide-check`: the guide names the keys as the window does.

### Photographs

`output/same-page/keys/`, Chromium and WebKit at device scale 2: `1-entry-keys-before-*`, `2-floating-key-before-*`, `3-what-changed-before-*` (the owner's three situations on the code before this change); `1-entry-keys-after-*`, `2-floating-key-after-*`, `3-what-changed-after-1440-*` and `-560-*`; the previews `4-preview-remove-hover-*`, `4-preview-canvas-remove-hover-*`, `5-preview-undo-hover-*`; the way back `6-way-back-after-remove-*`, `6-way-back-after-canvas-remove-*`; What changed without a sentence `3-what-changed-detail-{1440,560}-*` and `3-what-changed-moved-{1440,560}-*`.

### Limits

- An undo's preview shows the earlier sentence. An earlier place, group, tie or picture is not drawn where it was; the comparison names it.
- The way back takes back the take-back, so it holds while nothing changed the entry since. Read from `core/src/plan/writes.rs` and not exercised: once a change was undone and put back, the agent's own write can no longer be taken back through its own line, because the service pairs a take-back with the write before it; the newest line still can.
- The Rules view's key on an agent's rule appears once the newest write of that rule is read, a moment after the row is selected.
- The board's own Undo and Redo after a board edit, and Go back after the person's own edit and on a Vision line, keep their names: they were not part of this round.
- Native checks were not run.

## Depth by rank

Branch `build/sp-style-b` (from `build/same-page` at 7c9487f3), package B of the style wave (`tapped-work/briefs/sp-style.md`, sections B and D; package A draws the boards' insides and the arrivals). The owner on a key: “top highlight bottom shadow via a small inset, tiniest outward gradient over the whole button, a soft shadow under the button, layered shadows ... and a radial shadow around the button in the button colors, but this one is minuscule as well”; and on the study he admired: “only thing i dont like is their extreme inset”.

### The tokens

One block in `ui/src/tokens.css`, beside the materials. Every stroke is a shadow, so it stays crisp and never moves a layout; nothing is an inset well.

| Token | Value | Role |
|---|---|---|
| `--ring-key` / `--ring-key-hover` | `0 0 0 .5px` white 10 % / 16 % | the hairline round an ordinary key |
| `--ring-main` | `0 0 0 .5px` black 50 % | the main key's edge against its light face |
| `--ring-surface` | `0 0 0 .5px` white 10 % | the hairline round a panel, the opened entry, a floating ground |
| `--ring-plane` | `0 0 0 1px` white 8 % | the ring of a card inside a board's plane (one pixel, because the plane scales it) |
| `--top-light-key` / `-main` / `-surface` | `inset 0 .5px 0` white 8 % / `inset 0 1px 0` white 95 % / `inset 0 .5px 0` white 5 % | the top highlight |
| `--bottom-shade-main` | `inset 0 -1px 0` ink 12 % | the main key's faint lower shade |
| `--contact-key` / `-main` | `0 1px 1px` black 55 % / 60 % | the tight contact shadow |
| `--soft-main` | `0 4px 10px -3px` black 60 % | the soft shadow under the main key |
| `--soft-surface` | `0 12px 28px -10px` black 65 % | the one soft shadow of a panel |
| `--shadow-plane` | `0 2px 4px -1px` black 55 % | the one tight shadow of a card in the plane |
| `--halo-main` | `0 0 10px -1px` rgb(223 228 236) 14 % | the minuscule halo in the main key's own colour |
| `--sheen-main` (`-hover`, `-down`) | `#f2f4f6 → #e9ebef 45 % → #dcdfe4` | the vertical gradient of a few percent over the main key's face |
| `--press-shade` / `-main` | `inset 0 1px 2px` black 30 % / ink 22 % | pressed: the shade along the top |
| `--press-scale` | `.97` | pressed: the key shrinks |
| `--depth-main`, `--depth-main-down` | ring, top light, bottom shade, contact, soft, halo; pressed ring and press shade | the one main key of a surface |
| `--depth-key`, `-hover`, `-down` | ring, top light, contact; pressed ring and press shade | an ordinary key |
| `--depth-surface` | ring, top light, soft | panels, floating grounds, the opened entry |
| `--depth-plane` | ring, one tight shadow | a card inside a board's plane; only the ring at the far level |

`--floating-edge` and `--floating-shadow` now resolve to the surface's ring, top light and one soft shadow, so the tool tray, the drawing bar, the connection keys and every other floating ground are one surface rank instead of two layered blurs.

### What changed, by rank

| Rank | Where | Before | After |
|---|---|---|---|
| Main key | `.key` everywhere (the task field's send key, a sheet's or an editor's one action) | flat metal, `filter: brightness` under the pointer and pressed, a pixel's travel | the whole recipe; under the pointer a brighter sheen, pressed the recipe turned over and scaled to 0.97 (a 100 ms transform); no filter |
| Ordinary key | the keys at a selected entry on the board; the row keys of the List, a part, the Rules and the Record; the List's Show on board; Earlier entries; a Record line's floating key; the way back; the opened entry's keys and Show as badge; a group's Play the flow; the strip's Open the plan beside | a 5 % tint, no edge (the Record line's key wore two layered blurs) | the same tint with ring, top highlight and contact shadow; under the pointer a brighter tint and ring; pressed turned over and 0.97 |
| Row, quiet key, chip | view switches and filters, `esc Board`, rows of Rules, Record, List and docks, the badges, the chips in the task field | flat, a wash under the pointer (the task field's chip had none) | unchanged, and the chip has its wash |
| Surface | the floating keys' ground, the zoom bar and the way back on the board (a border and two layered blurs), the opened entry on a canvas (a border), the opened face of an entry on the board | border plus layered shadows | ring, top light and one soft shadow; no border |
| Card in a plane | every card on the project board, a part's card included (a 1 px border, no shadow) | border | `--depth-plane`; a selected card a violet ring outside and inside; at the far level the ring alone |
| Field | the task field under the plan | the house's light field | unchanged: a typing field keeps its light tint and hairline (house rule), it is no surface |

### Motion that answers the person, and edges

- **Folds.** When a run in the Record or a part or the open points in the List opens, its lines arrive one after another, `--t-line` (50 ms) apart, 220 ms each, by opacity and a 4 px move. The fold does not grow by its grid row: that animates layout, and the house moves transform and opacity only (`scripts/motion-check.cjs` refuses a keyframe on `grid-template-rows`); its height comes at once. Each motion runs once for the press, with `animation-fill-mode: backwards`, so nothing stays in effect afterwards.
- **An opened entry's parts arrive in order.** The opened entry on a canvas and the opened face of an entry on the board bring their head, sentence, detail, ground and keys `--t-part` (80 ms) apart, 220 ms each.
- **Tree lines.** The lines of an opened run hang under its head, and a text file docked under a board on a part's canvas hangs under the board, on a 1 px line in `--line2` that turns into each row with a rounded elbow of `--r-tree` (6 px).
- **Soft edges.** The existing `data-more` mask (`ui/src/scroll.ts`) now also ends the task field's scrolling area, the menus of the task field (agent, places, weight), the surface menus and a refusal's details in a soft edge; an entry's detail had it already.
- Under reduced motion or still effects none of this moves (the house's global rule); the fold is open at once.

### Leftovers

- **Keys that say their outcome, the older ones.** The board's own Undo and Redo after a board edit name the thing and the result (`boardStepWords` in `change-words.ts`): “Move Core back” and “Move Core again”, “Remove the note” and “Add the note again”, “Put back the connection” and “Remove the connection again”, “Undo your change to the drawing”, several things counted (“Move 3 notes back”). While the pointer or the keyboard is on the key, a moved or changed card shows where it returns (the dashed outline) and an added entry shows as about to go. The person's own way back on a plan entry says “Undo your change to the rule”, “Remove the new step” or “Put back the note”, with the earlier sentence stacked unseen under the sentence while it stands and shown in place on hover; on a Vision line “Undo your change to For whom” (or “Remove your Left out line”), the earlier words in place on hover. ⌘Z on the board still takes the person's way back first (`plan` on the offer, no longer its label).
- **The strip's count.** A picture shown in a group writes the part it is shown on (its list of pictures) and places the picture's own board; the part counted as a second thing. A Picture write that placed a picture board no longer counts the entry it is shown on (`latest` in `core/src/plan/record.rs`). Against a real service Claude Code's strip now says “put 9 things” (four pictures, four steps, a tie) where it said ten, and its three small pictures are the newest step's flow and two mocks.
- **A writer the plan does not know** (an entry from before writers were recorded, or an outside writer that gave no name) has no mark and no name: the mark column stays empty in the Rules, the Record and on the board, the Rules' Writer column of an assumption is empty, and the opened entry names no writer. No dot, no “Unknown agent”. The person's own Record lines carry no mark either, as their rows do everywhere else.
- **Diagram words between 86 % and 100 %** are drawn and measured in the plane's units by the drawing module (`ROLES` in `ui/src/draw/diagram.tsx`, package A's), so holding them at 12 px on the screen in that band is a change there (14 px words in the drawing, or a near level that begins at 100 %); not touched here.
- The legibility repair holds: text roles, sizes, levels, picture sizes and badges are untouched; the only change to its checks is the badge's spoken name, which says “rules” since the keys round (`part-canvas-check` had expected “decisions” and failed on the joined code before this round).

### Proven by

- `scripts/depth-check.cjs` (new, workspace lane, both engines), read from computed styles through `scripts/depth.cjs`, which reads a `box-shadow` as its layers and names the rank they make: on the project board a part's card is `plane` (a ring and one tight shadow) and nothing inside the plane wears a filter or more than one shadow, and at the far level none; the task field is the light `field`; its send key is `main` at rest and under the pointer (with a halo of at most 20 % and its sheen), `pressed` and scaled 0.97 while pressed, never a filter; the view switch is flat with a wash; the floating keys' ground is a `surface` and its key an ordinary `key`, pressed `pressed` at 0.97; the task field's chip is flat; a nudged card's Undo says “Move Rehearsal timer back”, its preview marks the card as returning, the press asks the board's history to undo, and Redo says “Move Rehearsal timer again”; a long detail says it has more below and ends in a mask; a Vision line edited by the person offers “Undo your change to For whom” whose earlier words stand in place on hover; the Rules show no mark and no “Unknown agent” for a rule and an assumption that name no writer, a rule's row is flat and its key ordinary; an opened run's lines arrive one after another with increasing delays, hang on a tree line whose elbow is rounded 6 px, and are still 900 ms later; under reduced motion the run opens with nothing running; a part opened in the List brings its entries in turn and then rests; on a part's canvas the text file under the flow hangs on a rounded tree line, the opened entry is a `surface` whose parts arrive 0, 80, 160 and 240 ms apart and rest, names no writer when it has none, and its keys are ordinary; a badge is flat.
- `beside-check`: the strip's “Open the plan beside” is an ordinary key, pressed `pressed` at 0.97.
- `rules-check`: Earlier entries is an ordinary key (it asserted a flat key before).
- `same-page-check` (real service): Claude Code's strip says exactly “put 9 things, set 1 rule and made 1 assumption in Menu bar icon”, and its small pictures are a flow and two mocks.
- `core/tests/plan_runs.rs`, “a picture shown on a part counts once in the strip”: one picture shown in a group is one thing whose key is the picture's; with a second picture and a step, three, and the part never one of them. It fails on the code before the change (two things, the part's key first).
- `ui/src/workspace/change-words.test.ts`: the words of the board's Undo and Redo for a move, a move of several, an addition, a removal, a change and a mixed edit, and of the person's way back for a change, an addition and a removal.
- `part-canvas-check`: a badge's spoken name says “rules” (it expected “decisions” and failed on the joined code before this round).
- `workflows-test.rb`: the depth check runs in the workspace lane in both engines.
- Checks of earlier rounds rewritten to this design: `status-window-check` (a writer nobody knows has no mark and no name, where it asserted the dot), `tools-check` (the redo of a deleted shape says “Remove the shape again”), `project-surface-check` and `join-surface-check` (the purpose's way back says “Undo your change to Purpose”; the line read after it is the one shown, since the earlier words wait unseen under it), `rules-check` (the pointer comes onto the rule's undo key from elsewhere: the key comes in beside “Add to my message”, where the pointer may already rest, and a pointer that never enters shows no preview; the first full run failed there once in Chromium).

### Photographs

`output/same-page/style/b/before/` (the code at 7c9487f3, served from a saved build) and `output/same-page/style/b/after/`, his plan (`tapped-review`, copied to a throwaway folder and served by this branch's service), Chromium and WebKit at 1440 by 900, device scale 2 (`scripts/depth-shots.cjs`): `top` the project board, `top-selected` a part's card selected with its floating keys and its chip, `top-list` the List with a part opened, `top-rules` and `top-rules-selected`, `top-record` with a run opened, the canvases `core`, `board`, `challenges`, `workspace-window`, `site` and each with an entry opened from a badge (`-entry`), and `task-field` with words in it. Every rank of key and surface at rest, under the pointer and pressed, at device scale 4, in `keys/` (`1-main-send`, `2-ordinary-floating`, `2-ordinary-rule-key`, `2-ordinary-entry-key`, `3-quiet-chip`, `3-quiet-view-switch`, `3-quiet-rule-row`, `3-quiet-badge`, `4-panel-card`, `4-panel-opened-entry`; a surface is not pressed, since a press on a card drags it) and side by side in `keys-chromium.png` and `keys-webkit.png`. The strip under a terminal and the paired task field, from `beside-check`'s photographs, in `before/beside/` and `after/beside/`.

Looked at against the study's button and agent-handoff photographs: the main key now reads as the study's white primary key (a crisp edge, a faint sheen, a tight shadow), the ordinary keys as its secondary keys (a half-pixel ring over a tint), and the panels as its cards (a hairline and one soft shadow), without its deep insets.

### Verification

On the branch's last code (after the checks above were rewritten): `cd ui && npm run check` (107 tests) and `npm run build` exit 0; `node --check` on every `scripts/*.cjs` exit 0; `ruby scripts/workflows-test.rb` exit 0; in `core/` `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings` and `cargo test --workspace --no-fail-fast` exit 0 (2 min; the service last changed in 9010c34a); `scripts/ci-pages.sh` `workspace-pages` (8 min), `layout` (9 min), `integration false` (8 min), `integration true` (10 min) and `behavior` (1 min), one after another, each with a fresh short `RUNNER_TEMP` and `CI=true`: exit 0. Before that, a first full pass failed where checks of earlier rounds still described the old design (`workflows-test.rb`: the lane's inventory lacked the new check; `value-check`: the new radius and delays were literals; `motion-check`: the fold animated `grid-template-rows` and the main key's `box-shadow`; `status-window-check`, `tools-check`, `project-surface-check`: the unknown writer's dot and the old names) and once in `rules-check` in Chromium on the pointer race named above; each was repaired as recorded here, and the full pass above ran on the repaired code. `connection-check` rewrites the committed pictures under `output/rebuild/`; they were left as committed.

### Limits

- **A fold does not grow by its grid row.** The study's fold animates `grid-template-rows`; the house moves transform and opacity only, and `scripts/motion-check.cjs` refuses a keyframe on any other property. The fold's lines arrive in turn, and its height comes at once. Growing by rows needs the owner's word to let a fold animate its row (one named exception in `motion-check.cjs` for a keyframe on `grid-template-rows`, under the same reduced-motion rule); nothing else stands in its way.
- **The strip's count after a change and a picture.** When a session changed a part's own sentence and then showed a picture on it in a group, before the person saw either, the strip counts the picture and not the earlier change: the picture's write is the part's newest, and the record keeps one newest write per entry.
- **Keys outside the Project views.** The global quiet `.btn` (Settings, sheets, the welcome) keeps its inner hairline; only the Project views, the strip and the task field were in this round. The main key `.key` has the whole recipe everywhere.
- **The task field stays a light field.** The house's typing field (a white tint and a hairline inside its edge) is not a surface, so it wears no outer shadow.
- **Small pictures drawn inside the plane** keep the `url(#prism-glow)` filter inside their own svg (`ui/src/drawings/hand.ts`); the check holds boxes in the plane to no filter, since WebKit composites a filtered box, not a filter inside an svg's drawing. Those pictures are package A's.
- **Diagram words between 86 % and 100 %** stay as the drawing module sets them (above).
- In one photographing run WebKit at device scale 4 returned two key crops blank (a card under the pointer, the opened entry); the same states in the next run, and in the page checks, are whole. The committed photographs are from a run without blanks.

## Drawings and live arrivals

Branch `build/sp-style-a` (from `build/same-page` at 7c9487f3), the style wave's package A: sections A and C of the
work order `tapped-work/briefs/sp-style.md`. The owner on the drawings: “The Graphics are in ugly boxes not easy to read
or understand and are outright kinda ugly”; and on motion: “The whiteboard reacting and showing live updates when an
agent does something is a requirement though, via fancy animations.” His plan (`tapped-review`) was photographed before
anything changed and after, by `scripts/same-page-look.cjs` against a fixture core built from this branch:
`output/same-page/style/a/before/` and `…/after/` (Core, Board, Challenges, Workspace window, Site and Project
surface, each as it opens, at 100 %, 50 % and 20 %, an entry opened from a badge, and the project board with its List,
Rules and Record, Chromium and WebKit at device scale 2).

### The drawings: one look

| What | Before | After |
|---|---|---|
| A drawn board (flow, states, architecture) | the drawing stood on the ground; nodes in bordered boxes | one surface `--draw-board` (one step above the ground) with one hairline ring and one soft shadow, radius 12, 16 px from its edge to a node (`ui/src/draw/draw.css`) |
| A node | an SVG rect with a 1 px stroke | an HTML surface one step above its board, `--draw-node`, a hairline ring drawn as a shadow, no border, radius 8; the subject tinted steel, a neighbour quieter in its words |
| A line | 1.4 px, open chevron heads, curves and 7 px corners | 1.5 px, right angles with elbows of 10 (8 to 12; the two elbows of a jog under 16 meet at half the jog), a filled head 8 long and 7 wide, a 6.5 px ring port where it leaves a node; idle `--draw-line`, the active line `--draw-active` (the accent, `--lit-ice`) |
| Edge words | beside or across lines | beside their line in their own room, `--fg2` (7.5 : 1 on the board) |
| A flow | a grid of buttons two to a row with an arrow turning down | one row of equal cards left to right (`ui/src/draw/flow.ts`): words from a 12 px inset, the name on two lines at most and cut after a whole word (in a flow of more than ten steps, which stand in columns, at the letter where it no longer fits), a second line only when the step's sentence fits whole; the arrow from a step's right port into the next step's left side; up to ten in a row, more in equal rows joined by one line under the row; a branch leaves one port to a second row, a join enters one port; returns and skips run in lanes under the row |
| Playing a flow | the lit step | the step in play tinted with a sweep crossing it, a comet along the arrow to the next, done steps ticked; while it plays the path taken is solid in the accent and the rest quiet and dashed; at its end it rests with the path solid and every step ticked, until the next press |
| States | arcs everywhere | a small cycle round its ring keeps its arcs; every other states diagram the orthogonal line (both drawn on the samples: `output/same-page/style/a/states-arcs-elbows.png`) |
| A chosen state | — | a press on a node of a selected board tints it in the accent and lights its lines; the others step back to `--fg2` |
| Ties between boards and connections between cards | cubic curves; their words cut a gap in the wire | the same orthogonal line with rounded elbows and ring ports (`connection-route.ts`): straight across between facing cards, a small jog straightened or grown to 16, round a card in the way, never entering or leaving where a key stands at the card's edge; their words beside the wire, never on it |
| The small picture per kind | a glyph in a framed box | marks joined by short lines, one lit, no frame, legible at 28 px high |
| A part's List flow | the same grid that turned down | one row of equal cards, each as wide as the longest name needs on one line (rows keep their height) from 184 to 320 px, a longer name ending in “…” with the full name as its title; the row scrolls sideways, the drawings' line between the cards |

The draw module's own fault checks (`ui/src/draw/draw.test.ts`) pass on every sample and on the 234 random graphs with
the flow's new layout; `scripts/part-canvas-check.cjs` runs the same checks on the drawings as the page draws them, in
both engines.

### Live arrivals

What an agent writes shows as it happens (`ui/src/workspace/arrivals.ts`, `arrivals.css`). The director compares what
the plane showed after the last render with what it shows now, while an agent's write is arriving: a page that carries
an entry an agent wrote or changed, a board item an agent placed, a new point, or an entry that went where an agent's
live mark stands (the command signals where it acts before it writes) opens a window of 1.5 s. The person's own
removals and edits move nothing.

| Arrival | What moves |
|---|---|
| A new board | settles in (opacity, 10 px and 2 % of scale, 320 ms); its neighbours slide from where they stood |
| A drawing | its new nodes appear in order, then each new line draws from its start to its end: the path is laid over in short straight pieces that grow in turn from their first point, and the line shows whole when they are done |
| A tie or connection | draws from the giving end to the receiving one, the same way; its words and head come at its end |
| A rule, point or assumption | its badge appears, or its count ticks: the new number arrives from below with one short emphasis |
| A title | its words write themselves in |
| A changed sentence (a board's name, a title, an opened entry) | shows its old words struck for a second, then the new ones arrive, and rests |
| A removed board or card | fades where it stood and goes |
| A part's card on the project board | its new picture appears and one sweep crosses the card |
| The agent's mark | stands at the place it acts, lit and still, with the activity in words where there is room (“Writing in Core”) |

A place an agent acts at is live for as long as the service reports its mark (three seconds after each command): one
band of light crosses it as the agent begins there, and it breathes, slowly and faintly, until the mark ends (“A place
that breathes while work goes on” below; this round first held it to a still tint). Nothing loops without a cause:
an agent acting at a place is one, and with nobody acting and nothing pressed the views are still. Many writes at once
are one burst: on screen only, 70 ms
apart, the whole burst within 1.2 s; what lands off screen does not move and is marked “new”. Only transform and opacity
move. With reduced motion or still effects an arrival is its end state with one still outline for 0.7 s, and a live place
a quiet tint. The working marks on the cards are still; the agent's mark at a live place breathes with the place. The camera never
moves for an agent's write: the opening framing follows the boards only while they first take their sizes
(`board-view.ts`).

### Proven by

- `scripts/drawings-check.cjs` (new, workspace lane, both engines), on the canvas fixture with one more part, Lines: a
  surface of one ring and at most one blurred shadow, no filter and no thing with two blurred shadows inside the plane;
  every line 1.5 px, heads 8 by 7 and filled, ports 6.5 px, elbows 8 to 12; nodes without a border, ringed, radius 8,
  one step above their board; edge words 4.5 : 1 or more; as many lines as the data states; ties with ring ports, no
  curve, words off the wire; a played flow; the Core's cycle in arcs and its architecture at right angles; flows of
  four and eight steps in one row of equal cards with arrows side to side, eleven in rows of six and five joined under
  the first, a branch from one port to a second row and a join into one port.
- `scripts/arrivals-check.cjs` (new, behaviour lane, both engines), against a real service with a fixture Claude Code
  session writing through `tasktap project`: each arrival above passes through its arriving state and rests; a burst of
  ten components in one write arrives staggered at most 70 ms apart and is done within 1.2 s; a live place carries its
  tint, one band and words, rests while the agent still acts, and loses them when the mark ends; with reduced motion nothing moves and the still emphasis stands;
  the camera does not move; with nobody acting and nothing pressed no element of the canvas, the project board, the
  List, the Rules or the Record has a running animation.
- Rewritten to the new design: `connection-arrangements.cjs` (ties are orthogonal with round elbows, their length is
  the way along the axes plus the stubs and the way round a card between, their words never on the wire, a neighbour
  moves a shared end along its side), `part-canvas-check` (the diagrams' fault reading of HTML nodes, the played step,
  the badge's number in its own span, and its name's word “rule” from the keys round), `part-delivery-shots` (a part's
  flow is one row at every width, a long name stays on one line ending in “…” in a card at its most width, equal to
  the others).

### Photographs

`output/same-page/style/a/`, Chromium and WebKit at device scale 2: `before/` and `after/` (his plan: Core, Board,
Challenges, Workspace window, Site and Project surface as each opens, at 100 %, 50 % and 20 %, an entry from a badge,
and the project board at 100 %, 50 %, 30 % and 20 % with its List, Rules and Record; `list-flow-*` the fixture's
flow in a part's List at 360, 720 and 1180 px); `fixture/` (the timer with a flow,
states, an architecture and ties; a flow while it plays and at its end; the Core; the Lines part with flows of four,
eight and eleven steps and a branch; `play-*` the flow in play as a series of frames); `arrivals/` (each arrival as a
series of frames, 70 ms apart: `1-board`, `2-drawing`, `3-tie`, `4-badge`, `5-title`, `6-changed`, `7-removed`,
`8-live`, `9-burst`, `10-card`); `states-arcs-elbows.png` (the states samples drawn both ways). The keys of every rank
are package B's.

### Verification

On this package's last code (`core/` is unchanged by it), each command once after the other:

- `ui`: `npm run check` and `npm run build` exit 0 (0 min 8 s); `node --check` on every `scripts/*.cjs` exit 0
  (0 min 4 s); `ruby scripts/workflows-test.rb` exit 0 (0 min 3 s).
- `core/`: `cargo fmt --check` exit 0 (0 min 1 s), `cargo clippy --workspace --all-targets -- -D warnings` exit 0
  (0 min 21 s), `cargo test --workspace --no-fail-fast` exit 0 (2 min 6 s).
- `scripts/ci-pages.sh`, each with a fresh short `RUNNER_TEMP` and `CI=true`: `workspace-pages` exit 0 (8 min 8 s),
  `layout` exit 0 (8 min 48 s), `integration false` exit 0 (8 min 18 s), `integration true` exit 0 (9 min 52 s),
  `behavior` exit 0 (1 min 32 s).
- Faults these runs found, repaired before the runs above: the named-values rule (numbers in the arrivals and the
  play, now `--draw-` values), the motion rule (the live sweep repeated; a live place now rests tinted after one
  band), the row rule (a List step's name wrapped; it now stays on one line), a tie that ran the length of a sliver
  between two cards apart on both axes through a proof's key, a List arrow narrower than its cell, a straight tie
  waited for as a box (`entries-check`), and two scripts that still read a canvas flow as buttons or its diagram's
  name from an SVG title (`same-page-check`, `landing-pictures`). None failed once and passed alone.

### Limits

- A part's List keeps a step's name on one line, because the row rule (`scripts/row-check.cjs`, rule 1) names
  `.flow-node`: a card grows to 320 px. The owner decided both open items on 2026-12-02: a long name is cut after a
  whole word and shows whole when pointed at, and a live place breathes while the agent works there (“A place that
  breathes while work goes on, and a name shown whole” below).
- Native checks were not run.

## Flat floating keys, smooth folds

Branch `build/sp-style-c` (from `build/same-page` at 1cbb3cf3): three follow-ups the owner decided on 2026-12-02.

- **The keys floating over a selected card are flat words again.** Shown the tiles in their bar, he chose “flat words as before”. The floating ground keeps its surface rank (`--depth-surface`: a ring, a top light, one soft shadow); the keys inside it are words with their chord: no fill, ring or shadow at rest, a faint wash (`--hover`) under the pointer and under the keyboard (`:focus-visible`), a deeper tone pressed (`--sel`), and nothing scales (`board.css`, `.selection-keys .btn`). `depth-check` holds every key of that ground to this, at rest, under the pointer, under the keyboard (read in Chromium: WebKit keeps a button's focus as the pointer's and does not tab to buttons) and pressed. The other bars of the kind, unchanged: the zoom control's Fit is a flat word already; a tool's hint has no key, only its key cap on a plain fill; the way back at the lower left holds a tile (a tint with the ordinary key's ring, top light and contact shadow), and the board's own Undo and Redo key is a key that is its own floating ground (the surface rank). Photographs, enlarged four times, Chromium and WebKit, at rest, under the pointer and pressed: `output/same-page/style/c/before/keys/2-ordinary-floating-*` and `…/after/keys/2-ordinary-floating-*` (the file name keeps the place's earlier rank), every other rank beside them and on `keys-<engine>.png`.
- **A fold opens and closes by its own grid row.** He allowed the one exception asked for: “Yes, exception only for folding open”. `scripts/motion-check.cjs` names it: a transition of `grid-template-rows` on a rule whose every selector ends on `.fold-row` passes; the same property on any other rule, on what a fold holds, beside another selector, or in a keyframe fails with a message that names the exception (its own self-test holds both). The class is `fold-row`, not `fold`: the sidebar's chevron already carries `fold`, and the round before gave it the fold's grid and its lines' arrival by mistake; the alignment check found it. `ui/src/workspace/fold.tsx` keeps a fold in the page while it closes and opens it a frame after it stands closed; the row runs `0fr → 1fr` in `--t-menu-in` and back in `--t-menu-out`, clipped (`overflow: clip`, never a scroller) only while it moves, and the lines arrive one after another as before. It folds an opened run in the Record, a part and the open points in the List, and an entry's detail with its keys in the List (an entry without a detail keeps its keys beside its sentence). Under reduced motion, still effects, or when the window travels to an entry (the List's arrival), the height comes at once in the same drawing, so a scroll to the entry finds it whole. Nothing measures and no size observer is used (`ro-guard` silent). `depth-check` samples each fold's height every frame in both engines: opening it passes through values between nothing and its height and ends at rest on it, with nothing running afterwards; closing it passes through values on the way down and leaves the page; under reduced motion it opens and closes at once. Not folded: the opened face of an entry on the board and the text file docked under a board on a part's canvas, which open as an overlay over the board, not in its flow; and a plan element's row, shared with the part view, whose keys appear with its selection.
- **A point says what would go wrong if it were ignored.** His rule from an earlier project, as one sentence beside how to raise a point, in the block the app writes into a project's agent file and every start brief (`PICTURE_INSTRUCTION` in `core/src/plan_runs.rs`), in the help of `tasktap project challenge` (`HELP` in `core/src/roles/project.rs`) and in the manual (`docs/project-command.md`), pinned by `core/tests/project_plan.rs`, `core/tests/plan_runs.rs` and `core/tests/project_contract.rs`. His condition: “but only if the challenge is in the state for it, otherwise not always having something hovering there”. The window gains nothing for it: no element, badge or field; the consequence lives in the point's own sentence or detail and shows only where the point shows.
- **⌘Z while a board edit is on its way.** On the joined branch `connection-check` failed once in Chromium under load: after the story's last drag, ⌘Z did not bring the Tea list back. The board's history remembers an edit only once the service has answered it, and ⌘Z went straight to the history, so an undo pressed while the drop was still being written took back the edit before it (the pen's connection) and the move stayed. Now every board edit on its way is held by the history (`writing` in `connection-edit.ts`, used by the board's `write`), and an undo or redo waits for them before it chooses its step. `depth-check` holds a move back at the service for 1.5 s, presses ⌘Z meanwhile and asserts that the move is what the board's history takes back; on the old code it took back the move before (`board-3` for `board-4`) in both engines. Neither a standing offer nor an arrival routes ⌘Z elsewhere: the board's Undo and Redo offers do not capture the key (only a way back after a removal does, by design), and the arrivals touch the camera's framing and the cards' transforms, never their places. After the change `connection-check` ran ten times in a row in each engine, the first four of each with all twelve cores kept busy: twenty passes.

Verified on the follow-ups joined with `build/same-page` at e16e0407: `cd ui && npm run check && npm run build` exit 0; `node --check` on every `scripts/*.cjs` exit 0; `ruby scripts/workflows-test.rb` exit 0; in `core/` `cargo fmt --check`, `cargo clippy --workspace --all-targets -- -D warnings` and `cargo test --workspace --no-fail-fast` exit 0 (2 min); `scripts/ci-pages.sh` `workspace-pages` (9 min), `layout` (9 min), `integration false` (8 min), `integration true` (10 min) and `behavior` (2 min), one after another with fresh short `RUNNER_TEMP` and `CI=true`, exit 0. An earlier pass on the code before the joined branch failed in `layout` on the sidebar's chevron (the `fold` class, above) and passed after the rename.

## A way back that took room, and output a Mac threw away

Branch `build/sp-flake` (from `build/same-page` at d9485489). Two checks failed on GitHub's Mac runner, on a commit
that had passed them in two runs before and passed them here; `outline-check` then failed a second time on another
run, four lines later. Both were faults of the app, not of the checks.

**The List slid by 36 px under a press.** `outline-check` in WebKit at 1180 px: “Selecting a part row moves nothing”
read the Stage clock row at 589 and, after the press on its Drawn cell, at 625. The cause was the way back of the point
the check removes earlier (“Point removed”, “Put back the point”). It stood in the List's foot, a sticky row in the
page's flow: a 12 px margin and a 24 px key. It stands `--t-offer` (5 s) and then leaves the page, and the List lost
those 36 px at its end; scrolled to its end, the browser pulls the scroll back by what the page lost, so every row
slides down by 36 px. Here the removal comes 3.5 to 3.8 s before the row is measured; on the loaded runner the 5 s ran
out between the measure and the press. On the second run it ran out a moment later, after the press was read and before
the row's key was: “The key stays inside its row” compares the key with the row as measured before the press, and
the key had gone down with its row. Read every frame on the old code, with no press at all, in both engines at
360, 720 and 1180 px: the row stands still until the frame the way back goes, and then stands 36 px lower (589 to 625,
at 360 px 559 to 595); the page's height drops by 36 and its scroll by 36 in the same frame. Read every frame from
entering the List to the press: the only movement is the List's own scroll to its selected entry as it opens, done
before the row is measured. No fold opens late (the check runs with still effects, so a fold comes and goes in the
same drawing, and an entered List draws its open rows open at once), no row arrives late, and neither the press nor
the focus scrolls. A part view had the same fault with a larger step: its foot is a grid row with
the grid's 24 px gap before it, and its way back going slid every row by 48 px.

Now the way back takes no room in a view's layout, as on the board (“takes no room in its layout”, `board.css`): the
List's, the Rules', the Record's and the Vision's foot is a sticky ground without height where the view ends, the key
hangs under it, and the ground keeps to `2 × --sp3 + --ctl-h` above the pane's foot, so the key stands where it stood:
12 px under the last row at the view's end, 12 px above the pane's foot while the view runs on below
(`ui/src/workspace/project.css`, `.view-foot`). A part view's foot keeps its grid row without height and hangs the key
under it (`.part-foot`). `outline-check` gains readings that do not wait on the timing of the earlier removal: a point
of the timer set aside in its part view gives a fresh way back, the List takes it over with the Stage clock's row
selected and its key standing, and with the List scrolled to its end the row's box and the key's box are read every
frame until the way back has gone. The row must keep its box (“The way back going moves no row of the List”), and the
key must stay inside the row as it stood when the reading began (“The key stays inside its row while the way back
goes”). A second point set aside in the timer's long part view is read the same way at its last section's heading
(“… of the part view”). On the old styles every one fails in both engines: the row from 559 to 595 at 360 px, the key
at 600.5 under a row that ended at 593, the part view's heading 48 px lower. The existing assertions stand as they
were.

**A finished command showed none of its output.** `core/tests/terminals.rs`, `the_exit_code_is_recorded_and_marked`:
the stream closed with exit code 7 and no bytes, where two lines (148 bytes) were printed. The core starts a terminal's
child through its owner and kept its own end of the terminal (the pseudo-terminal's slave) until the owner said the
child runs; it then closed that end, and only then let its reader begin. Where the child had printed and exited in that
moment (the fixture prints two lines and exits at once; on a loaded machine the waiting thread is not scheduled), the
core's end was the terminal's last, and on a Mac closing a terminal's last end waits about 0.6 s for its unread output
and then throws it away. The reader, still waiting to hear that the child started, read nothing in time; its first read
was the end of the output. Proven by a trace across the core and the owner, with timestamps, in 600 runs under load:
in every run that lost the output the waiting thread's close of its end took 603 ms, the child's exit came right after
it, and the reader's first read returned the end with no bytes. A small C program shows the same: a child that prints
and exits while its parent reads 50 ms later keeps all of it while the parent holds a slave end, and loses all of it
after 0.6 s where the child's own close is the last. A person would have seen a quick command end with its output
missing.

Now the waiting thread tells the reader that the child runs before anything else, waits until the reader reads, and
only then lets go of the core's end (`core/src/terminal/process.rs`): where that end is the last, the reader reads
while it closes. A first form held the core's end until the child exited, which keeps every byte however late the
reader runs, but a terminal held by the core takes writes, so a program that lets go of its terminal and runs on no
longer had its input refused; `input_the_terminal_cannot_write_is_never_reported_written` (`core/tests/launch.rs`)
failed on it every time, and the second commit narrows it. What stays is the Mac's own half second: a terminal whose
last end closes keeps its unread output that long, so a reader the machine does not run for half a second after a
child prints and exits loses it, as it did before for a child whose own exit closes the terminal. A seam in builds
with the test fixtures holds the waiting thread at the moment of the fault while a test keeps a file locked
(`TASKTAP_FIXTURE_START_GATE`). The new test `what_a_program_printed_before_the_core_read_it_stays` holds it there
until the program has printed and closed its ends as it exits (a file lock the program holds until it ends): on the
old order it fails 20 times in 20 with the runner's message (`output length`, 0 against 148), and passes 20 in 20
now.

Found on the way: `nothing_reruns_after_a_crash` waited for its fixture's file and killed the core; under load the
core could die between the file being made and its line being written, and the test then read an empty file. It now
waits for the line. With dozens of test programs starting at once under load, opening a pseudo-terminal was now and
then refused (`failed to openpty`, “Unknown error: -6”), before the change as after it; it is not this fault and was
not looked into further.

### Loops

- `outline-check` 20 times in a row in each engine, the two engines side by side, the first eight of each with all
  twelve cores kept busy: 40 passes. Before the second reading was added, 10 more in each engine had passed.
- `the_exit_code_is_recorded_and_marked` under load (24 at once, fourteen more processes keeping every core busy):
  before the change 6 of 600 runs lost the output (1 and 31 of 600 more with the trace slowing the core), every one with
  the runner's message; after it 360 of 360 passed
  (and 600 of 600 on the first form). `what_a_program_printed_before_the_core_read_it_stays` 360 of 360 under load.
  The whole terminal tests with 64 threads at once under load: 6 of 6. `core/tests/launch.rs` under load: 48 of 48.

### Verification

On the last code commit, one after the other: `cd ui && npm run check` exit 0 and `npm run build` exit 0; `node --check`
on every `scripts/*.cjs` exit 0; `ruby scripts/workflows-test.rb` exit 0; in `core/` `cargo fmt --check`,
`cargo clippy --workspace --all-targets -- -D warnings` and `cargo test --workspace --no-fail-fast` exit 0 (3 min).
`scripts/ci-pages.sh`, each with a fresh short `RUNNER_TEMP` and `CI=true`: `workspace-pages` exit 0 (9 min, rules,
workspace and craft-large passed) and `integration true` exit 0 (10 min, flat, board, craft-default and countdown passed).
`node scripts/render-site.cjs` refreshed the demo (its photographs differ only in encoding) and
`node scripts/verify-pages.cjs --fresh --stamp` passes after the last commit.

## A place that breathes while work goes on, and a name shown whole

The owner decided the two items the drawings round left open (2026-12-02, translated): “As long as work is going on, I
find such a subtle pulsing of components good”, chosen over one band and a still tint; and of a long step name in a
part's List, unsure that two lines would look good: “can't one reveal the whole text on hover?” On where a cut name
ends: “Do it from the letter where it no longer fits; [after a whole word] looks uneven for columns. Unless they do not
stand table-like under each other, then it can [be at the word].”

### A place that breathes

| Place | What breathes |
|---|---|
| A board on a part's canvas | its drawn surface, under the band of its name |
| A part's card on the project board | the card |
| A row of a List where the agent's mark shows | the row |
| A part's row in the List's table, when an agent acts in the part | each of its cells, on the one clock |
| A part's group in the Rules, when an agent acts in the part | the group's heading |
| The agent's own mark at any of these | its glyph; its words stand still and bright |

While the service reports an agent acting at the place, its tint (the accent at 10 %) and its inset ring (the accent at
45 %) rise from 35 % of their strength to full and back, once every 2.8 s, the working sign's own time (`--t-working`),
as a cosine sampled in eighths (`arrivals.css`, `live-breathe`). Text is never under more than that tint. Every breath
runs on one clock: each breathing animation starts at the document timeline's origin (`live-breath.ts`), so any number
of places and marks rise and fall as one. One band of light crosses a card or a board once as the agent begins there.
When the mark ends (three seconds after the agent's last command) the tint fades in 0.6 s from where its breath stood to
nothing, and the view is still. Only what is on screen breathes (a place outside the viewport rests at its still tint);
at the far zoom level a place stands still at its tint; with reduced motion or still effects a live place is its still
tint, with no band and no fade.

How a caller marks a place as live, the sign's public form unchanged: the service's live mark. Every `tasktap project`
command sends `project.signal` for the place it acts at; any caller can send `project.signal { places, word, agent,
folder }` itself, with an entry's or a board's key or a part's name as the place, and the mark stands while that
connection is open and three seconds after. The window reads the marks (`project.live`) into `LivePlaces`
(`live-work.tsx`), which marks the place, its board (`board:<key>`) and every board that holds it. A view renders
`data-live` on the element that breathes: a board keeps `data-live` on its `.board-thing` as before and carries it on its
`.board-card` too. A new kind of place renders `data-live` on its own element and adds that element to the breathing
places in `arrivals.css`.

The motion rule (`scripts/motion-check.cjs`) names two exceptions to “nothing loops without a cause”: an endless
animation may stand only on a rule whose every selector ends on the working sign (`[data-sign=working]`) or on the
element carrying `[data-live]`, or that element's own `::before` or `::after`. Anything else, a descendant of a live
place included, fails with: “the two exceptions: the working sign, [data-sign=working], and a place where an agent acts,
the element carrying [data-live] or its own ::before or ::after”. The rule's self-test passes the working sign, a card's
and a row's breath and the agent's mark, and fails six others (a plain class, a descendant of a live place, a
pseudo-element of a descendant, a look-alike attribute, a rule that also reaches another element, the fade's own
attribute). The rule is written the same way in `docs/ui-handbook.md` §6.5 and above: an agent acting at a place is a
cause; with nobody acting and nothing pressed the views are still.

### A name cut by how it stands, and shown whole

| Where | How a long name is cut |
|---|---|
| A step of a flow in a part's List (equal cards in one row) | after its last whole word that fits the card at its most width, then “…” (`name-cut.ts`) |
| A board's name over its picture on a canvas | in its two lines, after its last whole word that fits, then “…”, following the zoom and its badges |
| A part's card on the project board | never cut: its name wraps |
| The parts in the List's table, the part names over the open points, the Rules' rows, the Record's lines | at the letter, by the browser, so the column's edge stays even (unchanged) |

A first word wider than all of its room is cut at the letter by the browser. Wherever a name is cut in the List views (a
step in a part's List, a part's name in the List's table or over its open points) the whole name shows while the pointer
rests on it or the keyboard is on it, at once and without a delay: in place, its text starting where the cut one starts,
bright, on the surface rank of the round (the raised ground, `--depth-surface`), on a layer of its own over the window,
so nothing in the view moves or changes its box, and inside the pane. A step shows its whole name in its own column,
wrapped and growing downwards over what stands below the flow: the flow runs to the right, and the arrow and the next
step's start stay in view, so where the flow goes stays readable. A name in a column runs on to the right over its row as
far as the pane allows, wrapping inside it beyond that. The native title tooltips of these names are gone, since they
would show the same words a second time after a delay; a cut step carries its whole name as its label for a screen
reader, so its words stand in the page once.

### Proven by

- `scripts/motion-check.cjs`: the two named exceptions and the six failures above.
- `scripts/arrivals-check.cjs` (board lane, both engines, against a real service): two boards an agent acts at breathe
  with the agent's mark, every breathing animation on one start time, their tints equal at every reading and changing
  across three readings a quarter of a breath apart; nothing but the live places moves while the agent acts; each
  board's band runs once; within the fade after the mark ends nothing moves; the part an agent acts in breathes on the
  project board, cell by cell in the List and on its heading in the Rules, not at the far zoom level, and under reduced
  motion stands at its still tint.
- `scripts/name-reveal-check.cjs` (new, workspace lane, both engines): a step's long name cut after a whole word on one
  line, fitting its card; pointer and keyboard show it whole at once, its text where the cut one starts, bright, on a
  surface, inside the pane, not over the arrow to the next step; boxes of the whole view measured every frame do not
  change while it shows or goes; with reduced motion at once; three cut part names in the List's table end at the
  column's edge within a pixel, their letters within a letter of it, and reveal whole on pointer and keyboard.
- `scripts/part-delivery-shots.cjs`: the long step cut after a whole word in a card at its most width, equal to the
  others, its ring with room; `scripts/row-check.cjs` keeps its rule that no row wraps.

### Photographs

Outside the repository, in `tapped-work/shots/live/`, Chromium and WebKit at device scale 2: on a
copy of his plan against a real service, `board-two-*` (two parts' cards breathing in phase, 28 frames 100 ms apart),
`canvas-begin-*`, `canvas-two-*` and `canvas-end-*` (two boards of the Core's canvas as the agent begins, breathing in
phase, and the breath ending), `list-560-*` and `list-reveal-pointer-*`, `list-reveal-keyboard-*` (a part's name shown
whole); in `fixture/`, the arrivals check's frames (`8-live`, `8-live-phase`, `8-live-end`, `12-card`) and the reveal
check's pictures of a step and of the List's column on pointer and keyboard, with reduced motion too.

### Verification

On this package's last code (`core/` unchanged, so not the cargo trio), each command once after the other:
`cd ui && npm run check && npm run build` exit 0 (0 min 8 s, 109 tests); `node --check` on every `scripts/*.cjs` exit 0
(0 min 4 s); `ruby scripts/workflows-test.rb` exit 0 (0 min 4 s); `scripts/ci-pages.sh` with a fresh short
`RUNNER_TEMP` and `CI=true`: `workspace-pages` exit 0 (10 min 22 s), `layout` exit 0 (8 min 55 s), `integration true`
exit 0 (12 min 41 s), `behavior` exit 0 (0 min 26 s), and `integration false` exit 1 (11 min 21 s): its flat and board
lanes passed, its countdown lane failed in Chromium waiting for a closed terminal's ending row
(`countdown-check.cjs:171`). That check fails on this round's base as well: on `build/same-page` at 614f0375, without
this package, it failed 4 of 8 runs in Chromium (lines 171 and 203), and on this package 3 of 8, the same wait; in
WebKit it passed 3 of 3. The group run again: exit 1 (11 min 0 s), flat and board passed, countdown failed at the same
wait. That fault is in closing a terminal while its program runs, not in this package; it is left to the terminals'
owner, with the runs above as its evidence.

Faults the runs found and that are repaired: a step's whole name kept in a hidden second copy for a screen reader made a
check that finds a step by its words find two (`tools-check`, now the name's label); a quarter of a breath read from the
custom property came back in seconds from the built styles (“2.8s”), so the three readings ran back to back, and before
that two readings a quarter apart could stand equal at two points of the breath (`arrivals-check`, now three readings
with the breath's length from the animation; the check then passed 8 runs of 8 in both engines).

### Limits

- The ink of names cut at the letter ends within one letter of the column's edge (0 to 5 px apart from row to row),
  not within a pixel: the browser sets its “…” right after the last letter that fits. The column's edge itself is even
  to the pixel. An ink edge even to the pixel would need the window's own cut with the “…” set at the edge, in place of
  the browser's cut the owner asked to keep.
- The drawn flow on a canvas that wraps beyond ten steps into rows stands its names under each other, yet cuts them
  after a whole word (`ui/src/draw/flow.ts`, the drawings package's folder in this round); by the owner's rule it would
  cut them at the letter there.
- Native checks were not run.
