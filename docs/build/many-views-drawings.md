# Many views: two drawings an agent can ask for

Package W of the many-views build (branch `build/mv-draw`, from `build/same-page` at 614f0375): window 5 of the
proposal the owner approved, “Two drawings an agent can ask for”, end to end: what an agent writes, the service, the
drawing, and the board on a part's canvas.

## Built

1. **Who does what, in order.** A flow whose steps name who takes them is drawn in lanes: one per actor (the person as
   “You”, an agent by its product name and mark, Align52 by its own mark, an outside service by its name), in the order
   each first takes a step, with a hairline above, between and under them and nothing else round them. Steps stand
   left to right, one column per position; steps that happen together share a column. A line runs from each step to
   each step of the next column: straight inside a lane, and where the work passes on it turns once in the gap, with
   rounded elbows. A handover's words stand beside its line in the first free place (the proposal's “4 points” beside
   its turn, in the empty cell of the Claude Code lane). It never wraps: wider than 1080 it narrows its gaps (to 32),
   then its steps (their words down to 64 px, names on two lines), then it is shown smaller as a whole. In the middle
   of the zoom it is its silhouette (hairlines, steps, lines), far its group's block, as the other drawings.
2. **How a choice was made.** A choice of a part: its question, a line from one port at the question's foot down one
   trunk and into each option in the order weighed, under each option its words (what it would mean), the option taken
   ringed in the accent with the glyph of what it became, its ground under it in the accent and its line active (drawn
   over the trunk it shares), the others stepped back to the secondary tone. It hangs on its rule or assumption: the
   option taken is keyed as that entry in the drawing, the entry counts on the choice's board as its badge (and opens
   there with its ground), Show on board from the entry travels to the choice, and the choice stands on the part's
   canvas as a board of its own kind in the group “Choices”.
3. **One module, one look.** Both kinds are layouts of the app's diagram module (`ui/src/draw/lanes.ts`,
   `ui/src/draw/choice.ts`, dispatched from `layoutModel`), drawn by its one component (`Diagram`) on the drawings'
   surface, with their nodes ringed without a border, 1.5 px lines, elbows of 10, filled heads 8 by 7, ring ports, words
   beside lines. The module's fault checks (`faults.ts`) read the new words too (an option's words and ground, a lane's
   name and mark) and pass on the samples and on 133 random drawings up to the limits; above the limits a sentence
   refuses. An agent's write builds the drawing (nodes, then lines drawn from their start; a lane's name, its hairline,
   an option's words and ground arrive with their node); otherwise it is still. A small picture per kind stands on the
   part's card, in the strip and in a part's List.
4. **What agents are told.** The block in a project's agent file and every start brief (`PICTURE_INSTRUCTION`) and the
   command's help say in one sentence each when to draw who does what (more than one actor, order matters) and how a
   choice was made (decided once for a reason). `core/tests/plan_runs.rs`, `core/tests/project_contract.rs` (help equals
   the manual) and `docs/project-command.md` pin them.
5. **Checks.** Service tests (`core/tests/drawings.rs`), the module's unit tests (`ui/src/draw/draw.test.ts`), and a
   page check in both engines in the `workspace` lane (`scripts/two-drawings-check.cjs`).

## What an agent writes

```text
align52 project step "States the aim" --by You --in "How a part gets built" --at Build --says "in the terminal"
align52 project step "Puts the plan" --by "Claude Code" --in "How a part gets built" --at Build --says "on the board"
…
align52 project join "Raises points" "Answers" --as leads-to --says "4 points"
align52 project step "Watches" --by "Claude Code" --with "Shows changes" --in "How a part gets built" --at Build

align52 project choice "When does the Core exit?" --at Core
align52 project option "When the last window closes" --of "When does the Core exit?" --says "An agent's terminal would end with its window."
align52 project option "60 seconds after nothing is left running" --of "When does the Core exit?" --took --because core/src/serve.rs:20
align52 project option "60 seconds after nothing is left running" --of "When does the Core exit?" --became decided/the-core-exits-60-seconds-after-nothing-is-left-running
```

- `step --by <who>`: kept as `Who:` in `flow/<part>.md` (the file's `By:` is the writer). `--with <step>`: kept as
  `With: <key>`; the step shares the column of that step, which stands in the column before it, in another lane.
  Every existing use of `step` and `join` works as before: a flow with no `--by` is the flow it was.
- `join` between two steps of who does what gives the handover from a step to a step of the next position its words.
- `choice <question> --at <part>`: kept in `choices/<part>.md`, key `choices/<part>/<slug>`, which is also its board's.
- `option <words> --of <choice> [--says <what it would mean>]`: an option weighed, in the order written; the same
  words again change it in place. `--took` takes it now: with `--said` or `--because` it becomes a rule with that
  ground, without one an assumption (binds no one); either is written at the choice. `--became <rule or assumption>`
  names the entry the plan already holds; it keeps its place and its own ground. Kept as `Option:`, `Says:` and
  `Became: <key>` lines in order. Taking an option writes the rule first, then the choice, so the tie never dangles.
- While a board cannot be drawn truthfully, the command prints a second line, `Not drawn yet: <sentence>`, and the
  board shows that sentence in place of its drawing.

### The refusals

The command, before anything is written: `Only the option taken has a ground: add --took.`, `Take an option now with
--took and its ground, or name the rule or assumption it already became with --became, not both.`, `A choice needs
--at <part>.`, `An option needs --of <choice>.` (exit 64); `<name> is not a choice.`, `<name> is neither a rule nor an
assumption.`, `“<question>” took “<option>”: a choice takes one option. Take back its rule or assumption first.`,
`“<option>” was taken already.`, and a step that would make who does what untrue where it lands (below).

The service: `This flow shows who does what: name who takes “<step>” with --by.`, `This flow has steps that name no one
who takes them (“<step>”, …): put who does what in a flow of its own with --in.`, `A step happens together with
another only in who does what: name who takes it with --by.`, `<key> is not a step of this flow.`, `“<a>” and “<b>” are
both taken by <who>: one lane holds one step at a time.`, `The words “<words>” go from “<a>” to “<b>”, which does not
come next: words stand on a handover to a step of the next position.`, `“<question>” weighs “<option>” twice.`,
`“<question>” takes one option.`, `The option taken became a rule or an assumption, and <key> is neither.`, and the
one-line rule for who, question and option.

On the board (`CanvasBoard.refused`) and after the write: `“<step>” names no one who takes it: every step of who does
what names who takes it.`, `“<step>” happens together with “<other>”, but other steps stand between them.`, `“<step>”
happens together with “<other>”, which comes after it.`, `“<step>” happens together with a step that is not in this
flow.`, `“<a>” and “<b>” are both taken by <who> at the same time: one lane holds one step at a time.`, the handover
sentence above, `“<question>” weighs no option yet: a choice shows at least two options and the one taken.`, `… weighs
one option: …`, `“<question>” has taken none of its options yet: the option taken is written with --took.`

The module, above its limits: `This drawing holds <n> steps in <m> lanes; the app draws up to 24 steps in 8 lanes, so
it reads best split into parts.` and `This choice weighs <n> options; the app draws up to 10, so it reads best split
into parts.`

## Protocol (the plan's types only)

```ts
type CanvasKind = /* as before */ | "lanes" | "choice";
type CanvasBoard = { /* as before */ refused?: string };
type Drawing = { nodes, edges, lanes?: Array<DrawnLane> };
type DrawnLane = { name: string, actor: ActorKind, agent?: string };      // agent: the id whose mark it carries
type ActorKind = "person" | "agent" | "app" | "service";
type DrawnNode = { /* as before */ lane?: number, column?: number, taken?: Taken };
type NodeRole = "entry" | "subject" | "neighbour" | "option";
type Taken = { kind: TakenKind, ground?: RuleGround, binds: boolean };
type TakenKind = "rule" | "assumption";
type ElementBody = /* as before, and: */
  | { kind: "step", part, flow?, ties?, by?: string, with?: string }
  | { kind: "choice", part: string, options?: Array<ChoiceOption> };
type ChoiceOption = { name: string, says?: string, became?: string };
```

A lanes board keeps its flow's key (`flow/<part>` or `flow/<part>/<flow>`) and kind `lanes`, group “Who does what”;
its edges are `next` from each step to each step of the next column, then the handovers' `leads-to` with their words.
A choice board's key is the choice's; its nodes are the question (`entry`, the choice's key), then the options
(`option`), the one taken keyed as the rule or assumption it became and carrying `taken`; its edges are `next` from the
question to each option. Nothing in `core/src/usage*` or the usage types changed.

## Seam: how a caller draws a new kind

The Document view (and any caller) draws every board that has a `drawing` the same way, whatever its kind:

```tsx
import { Diagram } from '../draw/diagram.tsx';
<div class="canvas-board-frame" data-kind={board.kind}><Diagram project={projectId} board={board} /></div>
```

`Diagram` reads `board.kind` (flow, states, architecture, lanes, choice), shows `board.refused` as its sentence when the
service sets it, and measures, lays out and draws everything else itself; `draw.css` (imported by `diagram.tsx`) gives
the frame its surface for all five kinds. `modelOf`, `groundWords` and `sentences` are exported for a caller that wants
the words. In the service's reading order (`document.rs`), a lanes board lists its steps under Looks as a flow does, a
choice board lists the choice itself (its question node is the only `entry`), and the rule or assumption a choice took
stays under Rules or Assumed.

## Turned: what of the mock changed, and why

- **`choice` for the question's verb, not `question`.** `align52 project question` already writes an open question of
  the plan (`open.md`, the part's “Open questions”, the Document's Open section); a choice that was made is not open.
  The proposal's other words stay: `option`, `--of`, `--says`, `--took`, `--because`.
- **`--became <rule or assumption>`.** The proposal's choice is “the picture behind a rule that already holds”; with
  `--took --because` alone the agent would write that rule a second time. The photographs on his plan tie his own rule
  (`decided/the-core-exits-60-seconds-after-nothing-is-left-running`, `Because: core/src/serve.rs:20`) this way.
- **`--with <step>`** for steps that happen together; the proposal's lines have no such case, the work order asks for it.
- **The options not taken step back to the secondary tone (8 : 1), not to 38 % opacity**, which would read under 4.5 : 1.
- **The ground stands in the drawing's own face in the accent, not in a monospace face**: the module measures every
  word in the face it draws it in, and nothing may be cut.
- **The app's type roles and lines** (steps in the label role 13 px, words 12 px, the question in the title role; lines
  1.5 px with elbows of 10, filled heads, ring ports) make the proposal's example about 1060 px wide instead of 726,
  within its widest width of 1080, so it shows at its own size.
- **The line to the option taken is drawn whole in the accent, from the question's port**, over the trunk the options
  share, where the mock lit only its last piece of trunk: the path taken reads at once, as a played flow's does.
- **The board's name is the question.** The mock's title “When the Core exits” is given by no line an agent writes, so
  the question stands as the board's name and as the drawing's first node.

## Outside my files

- Core: `core/src/plan/document.rs` (a choice stands under Looks with its board, one match arm), `record.rs` (the tool
  word “Choice”), `challenge.rs` and `plan.rs` (a choice belongs to its part), `board.rs` (a choice is a board of its
  part), `files.rs`, `writes.rs`, `watch.rs`, `plan.rs` (the `choices` folder in each list of plan folders),
  `stages.rs`, `watch.rs`, `tests/project_plan.rs`, `proto/tests/project/wire.rs` (`by` and `with` in literal steps).
- Window: `beside.ts`, `change-words.ts`, `project.tsx`, `tool-arrivals.ts` (a choice in each table keyed by kind),
  `part-glance.ts` (lanes count as a flow, a choice as a diagram), `board.tsx` (a guessed size per new kind),
  `arrivals.ts` (one line: `[data-arrives-with]` arrives as a node), `part-canvas.ts` (`choiceOf`: an entry a choice
  took counts on it; `scopeOfKey` finds it), `part-canvas.tsx` (the two kinds in `BoardFace`), `kind-thumb.tsx` (two
  small pictures).
- `scripts/ci-pages.sh` (workspace lane), `scripts/workflows-test.rb` (both engines), `docs/project-command.md`.

## Proven by

- `core/tests/drawings.rs`: the proposal's lines give a lanes board with its four lanes (You person, Claude Code and
  Codex with their ids, Align52 app), each step's lane and column, the five `next` edges and the handover's words, and
  their words in `read`; `--with` shares a column; each refusal word for word; a plain flow stays a flow; a removed step
  makes the board say what is missing; a choice's three sentences of what is missing, the rule written at the choice
  with its ground, the drawing's nodes, roles and `taken`, one option taken only, a ground without `--took` refused,
  the board's sentence once the rule is taken back, an assumption that binds no one, the file's lines; `--became` ties
  the rule the plan holds without a second rule.
- `ui/src/draw/draw.test.ts`: every sample of both kinds without a fault; lanes in order with the steps inside them, a
  turn only where the work passes on; steps together in one column; a drawing too wide narrows and is shown smaller,
  never wraps, a drawing that fits is shown at its own size; a choice's options in order down one trunk from one
  point, the one taken with its ground; 133 random drawings up to the limits without a fault; the limits' sentences;
  the same input, the same coordinates.
- `scripts/two-drawings-check.cjs`, Chromium and WebKit, against a real service with a fixture Claude Code session:
  who does what arrives as written and rests; its lanes, marks, five hairlines, steps in their lanes left to right, the
  lines from right side to left side turning only where the work passes on, “4 points” beside its turn; the drawings'
  look and the module's fault reading on the page (no word on a node or a word, no line through a node or a word,
  nothing outside, no text cut, everything read at 4.5 : 1 or more); a step without `--by` refused; the silhouette in
  the middle and the group's block far; a choice's sentence of what is missing, then its arrival; question, options in
  order, the one taken ringed (1.5 px accent) with its glyph and “Proven by core/src/serve.rs:20” under it, its line
  active and the others idle, the others stepped back with their words; the rule the plan already held counts on the
  choice and not on the part, and opens there with its ground; a second option taken refused; the small pictures with
  one lit mark on the parts' cards; who does what in the part's List; no page error.

## Photographs

His plan (a copy of `align52-review` with the proposal's two examples written by the command, served by a service from
this build), Chromium and WebKit at device scale 2, 1440 by 900: `align52-work/shots/drawings/` — the project board,
Build and Core as each opens, each drawing at 100 %, close, in the middle (60 %) and far (30 %), who does what in
Build's List, and the rule opened from its badge on the choice. The page check's own pictures (fixture data):
`node scripts/two-drawings-check.cjs [--webkit] --pictures <dir>`.

## Verification

On this package's last code (a985e7ed), each command once after the other, `scripts/ci-pages.sh` each with a fresh
short `RUNNER_TEMP` and `CI=true`:

- `ui`: `npm run check` and `npm run build` exit 0 (0 min 8 s); `node --check` on every `scripts/*.cjs` exit 0
  (0 min 5 s); `ruby scripts/workflows-test.rb` exit 0 (0 min 3 s).
- `core/`: `cargo fmt --check` exit 0 (0 min 0 s), `cargo clippy --workspace --all-targets -- -D warnings` exit 0
  (0 min 5 s), `cargo test --workspace --no-fail-fast` exit 0 (3 min 4 s).
- `scripts/ci-pages.sh`: `workspace-pages` exit 0 (10 min 19 s), `layout` exit 0 (9 min 15 s), `integration false`
  exit 0 (10 min 24 s), `integration true` exit 0 (11 min 52 s), `behavior` exit 0 (0 min 33 s).
- `node scripts/value-check.cjs` (named values) found three bare numbers in the new styles on the first run; they are
  tokens now. No check failed once and passed alone.
- `node scripts/render-site.cjs` refreshed the demo (a985e7ed); `node scripts/verify-pages.cjs --fresh --stamp` passes
  after the last commit.

## Limits

- A drawing of who does what wider than 1080 px after narrowing is shown smaller as a whole, as the work order asks;
  at 24 steps that is about a third of its size, which reads only zoomed in.
- Steps that happen together are joined to each step of the next column, so two columns of two steps draw four lines
  through one turn.
- A rule or assumption written at a choice stays when the choice is removed, at a place the plan no longer holds, as
  any entry does whose place is removed.
- Native checks were not run.
