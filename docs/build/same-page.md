# Same page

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
