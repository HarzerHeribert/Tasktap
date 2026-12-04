# align52 project

An agent shows and changes a project's plan through `align52 project`. Every write holds at once: the entry is in the plan when the command returns, carries the writer's mark, shows as new on the project board until the person has seen it, and can be taken back in one step. The person watches the board and may change, move, remove or take back any entry at any time. Nothing the command does waits for the person. An agent that wants the person's word asks in its own terminal; the session's own `align52 ask` stays for that.

`align52 project --help` prints these arguments on stdout and exits 0 in any folder.

```text
align52 project where
align52 project read [--at <part or pin>]
align52 project challenge <gap|contradiction|assumption|unclear> --at <element> --says <sentence> [--detail <text> | --detail-file <path>]   A point says what would go wrong if it were ignored.
align52 project challenge finish
align52 project challenge finding <holds|fails> --says <observation>
align52 project purpose --says <sentence>
align52 project vision <for-whom|done-when|left-out> --says <sentence>
align52 project part <name> [--says <sentence>]
align52 project step <name> [--at <part>] [--after <step>] [--says <sentence>] [--in <flow>] [--by <who takes it>] [--with <step>]   With --by on every step of a flow the app draws who does what in lanes: choose it when more than one actor is involved and the order matters. Who takes it: You, an agent by its product name, Align52 or an outside service; --with names a step of another lane it happens together with.
align52 project state <name> --at <part> --says <sentence> [--in <group>]
align52 project component <name> --at <part> [--says <sentence>] [--in <group>]
align52 project proof <name> --at <part> --run <command> --says <sentence> [--in <group>]   Writing a proof runs nothing.
align52 project prove <proof>   Runs the proof's command, as its entry holds it, in a terminal beside the plan, from an Align52 terminal only; its outcome shows on its board and in read --at <proof>.
align52 project group <name> --at <part>
align52 project look <name> --at <part> --says <sentence> [--tokens <path>]
align52 project change <element> --says <sentence> [--said "<the person's words>" | --because <proof, record or path:line>]
align52 project change <point> --detail <text> | --detail-file <path>
align52 project change <entry> --as <title|badge>
align52 project decide [--at <element>] <sentence> --said "<the person's words>" | --because <proof, record or path:line>
align52 project assume --at <element> <sentence>
align52 project question --at <element> <question>
align52 project choice <question> --at <part>   How a choice was made: choose it when something was decided once for a reason.
align52 project option <words> --of <choice> [--says <what it would mean>] [--took [--said "<the person's words>" | --because <proof, record or path:line>] | --became <rule or assumption>]   The option taken becomes a rule with its ground, or without one an assumption, or is the rule or assumption the plan already holds; a choice is drawn with two options or more and the one taken.
align52 project remove <element>
align52 project agree <element> [--clear]
align52 project take-back <record-id>
align52 project challenge start --at <part>
align52 project challenge answer <point> --says <sentence>
align52 project challenge aside <point> --says <reason>
align52 project challenge try <point>
align52 project challenge reopen <point>
align52 project package <name> --at <part> --says <outcome> [--left-out <item>]... [--settled <item>]... [--reuse <item>]... [--depends <package>]...
align52 project ready <package>
align52 project board <edit.json>
align52 project --as <agent> <command>
align52 project record [decisions]
align52 project join <from> <to> --as <joins|leads-to|refers-to|kind-of> --says <words>   Draw a dependency between two cards, two boards of one part, or two states, steps or components of one part. The endpoints and kind already form the sentence. Give --says a verb in one or two words, e.g. reads, starts, or inherits.
align52 project pin --file <path> --at <part, board or pin> --says <sentence> [--in <group>]   A picture, a mock, a recording or a text file.
align52 project pin --text <words> --at <part or pin> --says <sentence>
align52 project pin <file or words> --at <part or pin> --says <sentence>
align52 project note [--at <element>] <sentence> --said "<the person's words>" | --because <proof, record or path:line>
align52 project show <file> --at <element> --says <sentence> [--in <group>]
align52 project point <place> --says <sentence>
  Places: an element key or heading, package key, picture file, result, pad, look, registry,
  settings/tasks, settings/agents, settings/behaviour, settings/models, settings/projects,
  settings/voice, settings/appearance, settings/terminal, settings/about
align52 project unmapped
align52 project map <path> [--symbol <name>] --at <element>
```

The help ends with three lines: the picture is created in the project or worker folder and `show` copies it into the plan; a step needs a part or a preceding step, and an element can be named by its heading or its key; a rule needs the person's words or a proof, and an agent's own choice is an assumption.

## Current view and activity

`align52 project where` returns the stage, the open part and the stable keys of selected entries in the most recently used project view. With an empty selection it prints `nothing selected`. The command also works from an outside agent’s checkout while that project is open.

A targeted command shows the agent’s mark while it runs and for three seconds afterwards. A refused write shows the command’s reason at its destination. A terminal-backed mark opens that terminal. An outside agent’s mark gives its name and activity.

## Writes and what they print

Each success prints one line on stdout and ends with a newline. Quote a name, question or sentence containing spaces as a single argument. An element argument accepts its stable key or a unique heading.

| Command after `align52 project` | Standard output |
| --- | --- |
| `purpose --says S` | `Wrote Purpose (purpose).` |
| `vision <for-whom\|done-when\|left-out> --says S` | `Wrote <line> (vision/<line>).` |
| `part NAME [--says S]` | `Wrote <name> (<key>).` Without `--says` the name is the first text. |
| `step NAME [--at PART] [--after STEP] [--says S] [--in FLOW] [--by WHO] [--with STEP]` | `Wrote <name> (<key>).` A step needs a part or a preceding step. The preceding step selects the part when `--at` is absent; when both are given, the step must belong to that part. Without `--after` the step goes to the end of the part's flow. `--in` names the flow the step belongs to: `align52 project step Ring --at Clock --in Errors --says "The alarm rings."`. A step after a step of a named flow continues that flow unless `--in` names another. `--by` names who takes the step; a flow whose steps name who takes them is drawn as who does what, and while it cannot be drawn a second line says why: `Not drawn yet: <sentence>`. |
| `state NAME --at PART --says S [--in GROUP]` | `Wrote <name> (<key>).` `--in` names the box the state stands in on the part's states board. |
| `component NAME --at PART [--says S] [--in GROUP]` | `Wrote <name> (<key>).` A part of the part's architecture: `align52 project component Dial --at Clock --says "Shows the hours." --in Face`. Without `--says` the name is the sentence. |
| `proof NAME --at PART --run COMMAND --says S [--in GROUP]` | `Wrote <name> (<key>).` A proof: its sentence and the one-line command that runs it: `align52 project proof Ticks --at Clock --run "cargo test ticks" --says "The clock ticks once a second."`. `--in` names the group its board stands in. The proof's file keeps who wrote its command (`Run by:`); writing or changing a proof never runs it. |
| `prove PROOF` | `<name> runs in a terminal of its own beside the plan. Its outcome shows on its board and in align52 project read --at <key> once it ends.` From an Align52 terminal only: the service runs the command the proof's entry holds at that moment through the person's login shell in the project's folder, in a terminal of its own that goes on as the person's shell, and records the outcome by the asking session. While the proof runs, a second `prove` says `<name> runs already.` and starts nothing. Outside an Align52 terminal it refuses with `A proof runs from an Align52 terminal, where Align52 starts it beside the plan and records its outcome.` (exit 64). `read --at <proof>` then says `Run by: <writer>` and `Last run: passed at 2026-12-02 13:02 UTC, asked by the person.` (or `failed with exit status N`, `failed to start`, `ended by a signal`, `interrupted`, `running since`), or `Not run since its command changed. Its last run, of <command>: …`; a whole `read` ends with one such line per proof that has run. |
| `group NAME --at PART` | `Wrote <name> (<key>).` A group on the part's canvas made before anything stands in it: `align52 project group Errors --at Clock`. |
| `look NAME --at PART --says S [--tokens PATH]` | `Wrote <name> (<key>).` `--tokens` names the project-relative CSS file the look reads its theme from. |
| `change KEY --says S [--said WORDS \| --because GROUND]` | `Wrote <name> (<key>).` The element keeps its name, key, links and place. A rule's ground changes only with `--said` or `--because`. |
| `change ENTRY --as title` or `--as badge` | `Placed <key> as a title.` or `Placed <key> as a badge.` A decision, an assumption, a point or a note stands freely on its part's canvas as a large sentence, or goes back to its badge: `align52 project change decided/keep-it-lean --as title`. A decision of the whole project stands as a title on the project board beside its thing. |
| `change POINT --detail TEXT` or `--detail-file PATH` | `Recorded the challenge action.` The point's detail is replaced; an empty text takes it away. Only the agent that raised the point, the agent that drew its part and the person may change it. |
| `decide [--at KEY] S --said WORDS` or `--because GROUND` | `Wrote <name> (<key>).` A rule. It stands at the element, in the Rules view and under the Record's Rules filter; without `--at` it binds the whole project. `note` is the same verb. From an agent a rule needs a ground: the person's own words, `align52 project decide --at Timer "The timer stays as lean as possible." --said "keep the timer as lean as possible"`, or evidence, `align52 project decide --at Timer "The notarised bundle stays under the store's limit." --because proofs/timer/bundle`. See Rules and assumptions. |
| `assume --at KEY S` | `Wrote <name> (<key>).` An agent's own choice to keep going: `align52 project assume --at Timer "The timer counts in whole seconds."`. It binds no one. |
| `question --at KEY QUESTION` | `Wrote <name> (<key>).` The command returns at once. |
| `choice QUESTION --at PART` | `Wrote <question> (<key>).` A choice of the part, kept in `choices/<part>.md`, drawn on the part's canvas in the group Choices. While it cannot be drawn yet, a second line says why: `Not drawn yet: <sentence>`. |
| `option WORDS --of CHOICE [--says S] [--took [--said Q \| --because G] \| --became ENTRY]` | `Wrote <question> (<key>).`, after `Wrote <words> (<key>).` for the rule or assumption the option taken became, and `Not drawn yet: <sentence>` while the choice cannot be drawn. |
| `package NAME --at PART --says OUTCOME [--left-out ITEM]... [--settled ITEM]... [--reuse ITEM]... [--depends PACKAGE]...` | `Wrote <name> (<key>).` The lists keep their argument order. |
| `ready PACKAGE` | `Wrote <name> (<key>).` Only the package's state changes. |
| `remove KEY` | `Removed <key>.` Every entry that `read` lists with a key goes: an element, a pin, a note, a picture, a drawing, a connection. A pin or note leaves its file under `board/pins/` and its place. A pin that a connection or an attached entry still belongs to is refused until that one is removed. |
| `take-back RECORD` | `Took back <record-id> (<key>).` |
| `agree KEY [--clear]` | `Marked agreed on <key>.` or `Cleared agreement on <key>.` |
| `board EDIT.json` | `Wrote the board (<record-id>).` The JSON uses the fields of `EditBoard`; the whole edit is one write. |
| `show FILE --at KEY --says S [--in GROUP]` | `Placed <file> on <key>.` With `--in` the picture's board stands in that group on its part's canvas: `align52 project show dial.svg --at Dial --says "The round dial." --in Faces`. |
| `pin`, `join` | The new pin's or connection's key. A tie between two states, two steps or two components prints the key of the entry it starts at. |
| `point PLACE --says S` | `delivered`, or `queued` from a sandboxed Codex run. |

Names are compared with headings after trimming outer whitespace. Keys match exactly. Surrounding whitespace in a sentence does not count as a change.

## A part's canvas

A part opens as a canvas of boards in named groups. A board holds one thing: a mock (a picture shown at the part or at one of its entries, key `picture/<file>`, or a picture pin on the canvas), a flow (`flow/<part>` for the part's unnamed flow and `flow/<part>/<flow>` for each flow named with `step --in`), the states (`states/<part>`), the architecture (`architecture/<part>`, the part itself as its subject), a proof (its own key), or a text (a note pin on the canvas). `<part>` is the part's key without `part/`. The window lays the canvas out; an agent never gives coordinates. The service keeps the place the person gave a board while the board has something to show.

`--in <group>` on `show`, `proof` and `pin` names the group a board stands in; a board without one stands in its kind's group: Flow, States, Architecture, Proofs, Mocks or Texts. `--in` on `step` names the flow, and on `state` and `component` the box the entry stands in on its board. `pin --at <board>` docks a text file or a picture under a board inside a part, `align52 project pin --file wiring.md --at architecture/clock --says "The wiring."`; a docked pin stands in its board's group, so `--in` is refused there. `pin --at <part> --in <group>` puts the pin on the part's canvas; without `--in` it docks under the part's card on the project board as before.

`join` ties two cards of the project board, or two boards of one part (`align52 project join flow/clock states/clock --as joins --says moves`). A tie across canvases is refused. Between two states or two steps of one part `join` writes a transition or a branch, `--as leads-to` only (`align52 project join Still Ticking --as leads-to --says wound`); between two components it writes what one talks to, with any kind. Such a tie is kept with the entry it starts at, as a `Leads to:`, `Joins:`, `Refers to:` or `Kind of:` line, and a second tie between the same two replaces the first. A tie to an entry that was removed is left out of the drawing. `align52 project read --at <board>` prints a board the app draws in words, its nodes and its edges; `read --at <part>` names every board of the part with its group.

## Two drawings: who does what, and how a choice was made

A flow whose every step names who takes it (`step --by`) is drawn as who does what: one lane per actor, in the order each first takes a step, the steps left to right in the order of the lines. Who takes a step is `You` (the person), an agent by its product name (`Claude Code`, `Codex`), `Align52` (the app) or an outside service by its own name. A step takes the next position; `--with <step>` puts it beside a step of the position before it, in another lane, when both happen together. `join <step> <next step> --as leads-to --says <words>` gives a handover its few words. Every step names who takes it once one does: `This flow shows who does what: name who takes “<step>” with --by.` and `This flow has steps that name no one who takes them (“<step>”): put who does what in a flow of its own with --in.` A handover's words go to a step of the next position: `The words “<words>” go from “<step>” to “<step>”, which does not come next: words stand on a handover to a step of the next position.` Two steps of one lane cannot happen together: `“<step>” and “<step>” are both taken by <who>: one lane holds one step at a time.`

`align52 project choice "When does the Core exit?" --at Core` writes the question of a choice; `align52 project option <words> --of <choice> --says <what it would mean>` adds an option weighed, in the order written, or changes the words of one of the same name. `--took` marks the option taken: with `--said` or `--because` it becomes a rule with that ground, without one an assumption, which binds no one; either stands at the choice, and the drawing carries its ground. A choice drawn after the fact names the rule or assumption the plan already holds instead: `--became <rule or assumption>` ties the option to it where it stands, with its own ground (`align52 project option "60 seconds after nothing is left running" --of "When does the Core exit?" --became decided/the-core-exits-60-seconds-after-nothing-is-left-running`). A choice takes one option: `“<question>” took “<option>”: a choice takes one option. Take back its rule or assumption first.` A ground without `--took` is refused: `Only the option taken has a ground: add --took.` A choice is drawn once it weighs two options and has taken one; until then its board and the command say what is missing.

## Rules and assumptions

A rule binds when it has a ground or the person wrote it. An agent's `decide` needs a ground. `--said "<the person's words>"` is checked against what the person typed in this project: tasks typed or spoken into the window and prompts typed into its terminals; inside Align52's `<persons_words>` wrapper only that text counts, and a `<pasted_content>` block never does. The check is the rule proven in `poc/said`: words compare after Unicode NFKD without accents and in lower case; a word may differ by one typo up to six letters, two up to ten and three above, a negation word (not, no, never, don't, without and the like) only by a swapped pair; `…`, three or more dots, or dots in brackets split the quote into segments that must follow in order inside one message; every quoted word must be found and no typed word may be skipped inside a segment; and a quote has at least five words, three of which carry content. On a match the rule keeps the person's original words as whole sentences and the task they typed them in (`Said:`, `Said in:`, `Said on:`). Outside a Align52 terminal the running Align52 does the check. `--because` takes a proof's key, a record line's id or a `path:line` of the project, and is refused when it names nothing.

A rule states what the project is after, not an arbitrary number, unless the number is the measured edge of something and its proof is the ground. An agent's own choice is an assumption (`assume`); it binds no one and never stops work. Rules written by agents before this, and any rule without a ground, stay readable and bind no one until someone grounds them or takes them back. `align52 project read` prints the binding rules with their grounds, then the rules without a ground, then the assumptions, each under its own heading; the start brief lists them the same way. A worker's turn that changed the plan is kept as an assumption.

## What agents are told

The block Align52 writes into the project's `AGENTS.md` and every start brief say: ask in your terminal, in plain words, and only what only the person can answer; never name a thing by a code you invented; when you put something into the plan, say in one sentence where; what the person will see gets a mockup, a backend gets states, components or a proof, not a rendered picture; a diagram holds at most about eight things; when more than one actor is involved and the order matters, draw who does what (`step --by`); when something was decided once for a reason, draw how the choice was made (`choice` and `option`); keep every entry to one sentence; a rule needs a ground and states what the project is after, not an arbitrary number; your own choice is an assumption, it binds no one, and when the person's request replaces one, say so in one sentence; when the person asks for what contradicts a rule, name the rule and its ground in your terminal and ask which holds.

## Who wrote it

A Align52 terminal names its agent through its session token, also from a worker's copy. The entry then carries that agent's mark on the board and a `By: <agent>` line in the plan's files, and its record line names the session and its terminal (`session`, `terminal`).

Outside a Align52 terminal, the command credits the agent it can recognise from the calling tool's environment: exactly one of `CODEX_THREAD_ID`, `CLAUDECODE`, `CURSOR_AGENT`, `GEMINI_CLI` and `OPENCODE`. Where none or several are set, put `--as <agent>` right after `project`: `align52 project --as codex part Timer --says "The timer rings once."` The prefix position keeps `join --as <kind>` unambiguous, as in `align52 project --as codex join part/timer part/alarm --as leads-to --says rings`. A write without a name is refused with `Name the outside agent with align52 project --as <agent> <command>.`

`By: person` and `By: helper` are reserved for the person's edits in the window and the helper's first draft. Older entries without a `By:` line stay unknown, and older `external` credit stays as it was written. A part drawn by a named outside agent can become Tested like any other part.

## New until seen, and take-back

Every write is a line in `.align52/project/record/` that keeps the previous block of each entry it touched. The board shows the written entry with the writer's mark and a "new" sign. The sign stays on each device until the person opens the entry's part or selects its card there. Reading the plan or repainting the board leaves the sign alone.

`align52 project record` prints the record ID of each write. `align52 project take-back <record-id>` restores the previous block of every entry the write touched, or removes what the write added, in one step. The take-back is a write of its own, with its own record line. The person takes back the same write at the changed entry or on its Record line. A write can be taken back after later writes changed its entries when each of those later writes has itself been taken back: the take-back compares each entry as it stands now with the entry as the write left it. A take-back is refused with `The entry changed after this write. Read its record.` when an entry differs from what the write left, or has an entry in a file that the write did not touch, and with `This record has no write to take back.` when the line holds no previous block, as with a run's line or an older line.

## Agreed

The plan keeps a mark for "agreed" on each element. Set the mark with `align52 project agree <element>` when the person said in the terminal that they agree, and clear it with `--clear`. The person sets or clears the same mark on a part's stage mark by choice. The mark records a fingerprint of the element's text and pictures; a later change can show the element as changed since agreement. Nothing waits for the mark: Tested, Built, Build, ready packages and dependencies read other facts.

## Questions

`align52 project question --at <element> <question>` writes an open question at its element and returns at once. The row shows the question and its asker. A question is plan content: it stands quietly at its element, counts as nothing the person owes and is never amber. A decision written with `decide`, or by the person with the Decision tool, settles the question.

When an agent needs the person's answer before it can go on, it asks in its own terminal, the way its tool asks. The status icon and the sidebar show that a terminal waits.

## Pictures

`align52 project show <file> --at <element> --says <sentence>` copies the picture into the plan and places the picture on its element in the view the drawing names. The picture holds at once. A session's picture also opens beside its terminal, without taking the keyboard. The person can move the picture to another view. A repeat placement still needs its sentence, and a changed picture needs a new sentence.

Show a sketch as SVG, a self-contained component as HTML and CSS, a still as PNG, JPEG or WebP, and a recording as MP4 or GIF. A file ending in `.url` contains the running project's HTTP or HTTPS loopback address. A `.frag` or `.glsl` file is a complete WebGL 2 fragment shader. Declare `uniform float u_time` for elapsed seconds or `uniform vec2 u_resolution` for the canvas dimensions. Other active scalar float uniforms have sliders from zero to one. Audio accepts WAV, MP3, M4A, Ogg and FLAC where the system has a decoder. Text and ANSI terminal output, PDFs and the Mac's Quick Look thumbnails can also be shown.

A draw-back is an SVG in the colours of the original scratch. To place numbered points, put a JSON array in an SVG metadata element with ID `align52-points`. Coordinates are percentages of the image. The number is the point's position in the array, starting at one. Use Misread, Made up or Left out. Give choices or an empty array for a written answer. The points are the agent's annotations on its drawing: the person may answer one, which writes a decision, and nothing waits for an answer. Name an unnamed colour as the first point; if the agent cannot go on without the person's answer, the agent asks in its terminal.

```xml
<metadata id="align52-points">[{"kind":"Misread","x":55,"y":30,"question":"What does the blue bar do?","answers":["Compose a task","Search"]}]</metadata>
```

A file ending in `.picture.json` can compare several panels in a single sealed asset. Use one of the kinds Before and after, States, Examples and Sizes and themes. A panel has a name and inline HTML, or a written input and output. An optional frame is window, menu or banner. Native components arrive as captures. The fingerprint covers the entire file, including its panels.

```json
{"kind":"Examples","panels":[{"name":"Rate service down","input":"Exchange €10","output":"Show the last available rate."}]}
```

Show a preview on `look/theme`, or place mood references on `look/mood` when that element exists. Look reads rules from the global look elements' text. A theme's Tokens line names its project-relative CSS source.

## Challenges

A challenge is one agent testing another agent's plan. The agent that drew a part starts one when it considers the part drawn: `align52 project challenge start --at <part>`. Any session of the project can start one too, and the person can use the Challenge tool. Nothing starts a challenge by itself. The core sends the agent set in Settings › Agents › Challenges the plan; that agent must not be the part's drawer. The challenger's run opens as a terminal pane beside the person's pane.

The challenger reads a frozen copy of the part and reports each point with `align52 project challenge <gap|contradiction|assumption|unclear> --at <element> --says <sentence> [--detail <text> | --detail-file <path>]`, then `align52 project challenge finish`. A point names its exact element key. Only the assigned challenge or trial session can report. A later challenge reads the entries added, changed and removed since the last finished reading. If the previous challenger has since drawn the part, the next independent challenger reads the whole part. An unchanged part with a current independent reading starts no run.

The agent that drew the part answers each point through the command, using the point's UUID from `align52 project read --at <part>`:

| Command after `align52 project challenge` | What it records |
| --- | --- |
| `answer POINT --says S` | The answer. The drawing agent corrects the plan with the ordinary write verbs. |
| `aside POINT --says REASON` | The point is set aside with its reason. |
| `try POINT` | A trial: an agent proves one assumption in a disposable copy of the project and reports `challenge finding <holds\|fails> --says <observation>`. No code of the trial is kept. |
| `reopen POINT` | The point is open again and its resolution is cleared. |

### Points without a challenge run

A finding that needs work is an open point with its evidence. A point says what would go wrong if it were ignored. Any agent raises one at any time with the same command: in a Align52 terminal, or outside it with `align52 project --as <agent> challenge <kind> --at <element> --says <sentence> --detail-file <path>`. The sentence says the finding in one line; the detail holds the evidence (a file's lines, an observation, a command's output, up to 64 KB). `read --at <part>` prints the detail under the point's sentence, and the window shows it while the point is selected. A point raised outside a run prints `Raised the point <uuid>.`, belongs to the part of its element (a part, or a step, state, look, package, decision or question of that part) and is credited to the agent that raised it. Raising counts as no reading: it never makes a part Tested, and an open point keeps the part from becoming Tested. Answering, setting aside, trying and reopening keep their rules: the agent that drew the part, or the person, settles a point. Open points are the project's backlog.

Each prints `Recorded the challenge action.` The challenger's reports keep their delivery receipt. A session that answers another drawer's point is denied. The person can answer, set aside, try or reopen any point on the board; the point shows who settled it. A part is Tested when an independent reading of its current material finished and every point is settled, whoever settled it.

## Packages

`align52 project package` writes a package at its part with its outcome and the lists Left out, Already settled and Reuse. `--depends` names a package that must be kept before this one builds. `align52 project ready <package>` marks the package ready; the person can do the same on the package.

`align52 package build <package-key>` prints the worker's thought UUID. The worker is the agent set in Settings › Agents › Builds packages. The worker runs in its own copy of the project on its own branch, in a terminal pane that opens beside the person's pane from its first second. A ready package builds once its dependencies are kept; an unfinished dependency is refused with `<package> waits for <dependency>.` A package build needs a Git repository with at least one commit. The worker gets the part's newest picture, saved at dispatch.

A worker can run `align52 package report --help` for a JSON example and pipe its report to `align52 package report`. The JSON fields are `built`, `learned`, `turned`, `open`, `plan_changes` and `matches_picture`. Each turn has text and an optional undo edit. `open` names what the worker left unresolved; it is shown on the result and waits for nobody. A final message can also use the headings Built, Learned, Changed from the plan and Open.

When the worker's turn ends with the session idle and the merge is clean, the core keeps the result: the code and the reported plan edits go into the project together, and packages that depend on this one may build. On a conflict the copy stays, a red mark names the conflicting files at the session, and the session's agent is told to resolve the conflict. The person takes a kept result back with Discard.

`align52 package result <result-id>` prints one JSON object. `open` holds the unresolved points, and each remaining turn gives its original zero-based `index`. `align52 package undo <result-id> <turn-index>` prints `Undid turn <index> of <result-id>.` Indices stay stable when earlier turns are removed.

Use `align52 message handoff <package-key> <text>`, `heads-up` or `claim` to post on a package, and `align52 message read <package-key>` to read its messages. A disagreement goes to the agents on the package and shows on the package.

## Reading the plan

`align52 project read` prints UTF-8 Markdown from the main plan: purpose, vision, parts, the parts' views, look, open questions, decisions and packages, in that order. Each entry keeps its heading, key, writer, pictures' paths and sentences, and the order of entries in each file. Absent files are omitted. `read --at <part or pin>` prints the part's steps, states, attached decisions, packages, pinned words, drawing files, pictures, challenge points with their UUIDs and their resolutions, followed by its connections. Connections to an attached pin belong to the part's read as well. For example, `align52 project join "Tea picker" "Tea list" --as refers-to --says reads` adds “Tea picker refers to Tea list: reads” to both parts.

The read counts Vision lines written, parts tested, parts built, packages building and returns. Each part lists its five facts independently:

| Fact | Holds when |
| --- | --- |
| Sketched | The part has a sentence. |
| Drawn | The part has a flow step, a state, a picture, or an attached picture or drawing pin. |
| Tested | An independent reading of the current part finished and every point is settled. |
| Building | A package of the part is building. |
| Built | A package of the part was kept and matched the picture its worker was given. |

The "agreed" mark is printed beside the facts and is no fact of its own. In a Align52 session the read includes live package runs. Outside Align52 it reads the checked-out plan and the comparison saved when a result was kept.

`align52 project read` describes a shape in words and never as a list of points. A box, ellipse, diamond or text shape reads as its noun with its words, followed by the arrows and lines that start on it, for example `a diamond "Signed in?" with an arrow to the box "Home"`. An arrow or line shape reads as the things its two ends touch, for example `an arrow from the diamond "Signed in?" to the box "Home"`. An end touches a thing when it lies within 24 board units of that thing. A connection between two shapes reads the same way as an arrow drawn between them. A drawing pin lists the shapes of its pad in the same words.

A board reference is a command such as `align52 project read --at pin/<id>`. Read it in the project that owns the board. The reply gives the pin's words or picture path, its saved file and its speaker when known. A full read includes loose pins as well as pins attached to parts. A dropped terminal selection carries the session's agent name. A person who pins an agent's words keeps that credit.

## The board and its tools

On an open board, a written entry lights its tool once at its card and the writer's name stands at the place: a step lights Flow, a state States, a look Look, a decision Decision, a package Package and a picture Picture. A new pin lights Note or Picture, and `align52 project join` lights Connection at the first endpoint. Several writes seen together light one tool at a time. Using or fitting the board clears the remaining lights. Reading the plan or reopening a saved board leaves the tray at rest.

The person's shortcuts are V, N, P, I and C for Select, Note, Pen, Picture and Connection, and 1 to 6 for Flow, States, Look, Decision, Package and Challenge. Inside a part the same rail holds all eleven tools, and a tool writes to that part. Use `pin --file` when the argument names a file; a missing file stops the command. A picture, a self-contained mock or a recording is kept as a picture. A text file (Markdown, plain text, source, up to 64 KB of UTF-8) is pinned as a note whose detail is the file's name and its text; `read` prints the name above the text. Any other file is refused with the sentence that names what is accepted. Use `pin --text` to pin the literal words, even when a file has that name. The shorthand treats an existing file as a picture and other input as text. A successful `pin` prints a pin key; pass that key to `point` to bring the pin into view beside the terminal. Use a word or two as a connection's label, such as “reads” or “starts”. Selecting the connection shows its author.

`align52 project point <place> --says <sentence>` leads the person to a place: an element, a picture, a package, the pad, Look, the registry or a page of Settings. The pointer stands as one line at the agent's task and above its terminal, opens nothing by itself and takes no keyboard.

## Record

`align52 project record` prints one JSON object per line, newest first: the record ID, the timestamp in Unix milliseconds, who, tool, action, item name, stable place, the decision flag, for a write the blocks it replaced, and for a write from an Align52 terminal the session and the terminal. A proof's run is one line: tool `Proof`, place the proof's key, action `started` while it runs and `ran` once it ended, with `proof` holding its outcome (`running`, `passed`, `failed`, `signalled`, `interrupted`), the command that ran, its terminal, when it started and ended, and a failed run's exit status. `align52 project record decisions` prints the written decisions and the wording each one replaced. To add a rule, use `align52 project decide --at "Tea picker" "Keep the last selection" --said "<the person's words>"` (or `--because <proof, record or path:line>`); the rule holds at once and appears in the Rules view and under the Record's Rules filter. A change to an existing decision keeps its key and records its previous text.

The portable lines live in `.align52/project/record/`. A run has one line; its return replaces its start. When the plan folder is absent, run receipts and observed removals stay on the device until the first entry is written through Align52, which moves that history into the project. An outside command in a folder whose plan was removed gets exit 78. A worker reads the owning project's record from its own copy. The Record credits challenge points and trial findings to the reviewing agent and links answers and set-aside reasons to their point and to who gave them. A grouped board paste, drop, cut, duplicate or undo has one line. A person placing a quotation keeps the speaker's name on the note and in its record.

## The folder

A Align52 terminal identifies its project through its session token, including from a worker's copy. The command always reads and writes the open project's main folder on the branch checked out there. A relative picture source is read from the caller's working directory. A worker's picture is copied into the main folder before the worker's copy is cleaned up.

Outside a Align52 terminal, the command finds the plan from the working directory or its ancestors. In a Align52 worker copy, it resolves the owning project through the worktree association first. An ordinary separate clone owns its own plan. The writes and refusals are the same for a project without Git. An outside write takes the same project lock as a write from the window.

## Exit codes and refusals

A refusal leaves stdout empty. Stderr contains one line beginning with `align52: `, followed by the wording below. Angle brackets stand for the value named, except in a flag synopsis such as `--at <element>`, which prints literally. The operating system supplies `<reason>` for I/O failures.

| Exit | When | Wording after the prefix |
| --- | --- | --- |
| 0 | Help or success | No refusal. |
| 1 | Show has neither a place nor a sentence | `The picture needs a place and a sentence. Use --at <element> and --says <sentence>.` |
| 1 | Show has no place | `The picture needs a place. Use --at <element>.` |
| 1 | Show has no sentence | `The picture needs a sentence. Use --says <sentence>.` |
| 1 | The picture's bytes changed and its sentence stayed the same | `The picture changed. Change its sentence with --says <sentence>.` |
| 1 | Picture cannot be read | `Cannot read picture <file>: <reason>` |
| 1 | No matching element | `The plan has no element named <name>. Run align52 project read to find its key.` |
| 1 | Several headings match | `Several elements are named <name>. Use one of these keys: <keys>.` (Keys in file order, separated by comma and space.) |
| 1 | A step's anchors disagree | `The step <step> does not belong to <part>.` |
| 1 | The anchor is of the wrong kind | `<name> is not a part.` or `<name> is not a step.` |
| 1 | A name, question, choice or sentence is blank | `The <field> is empty.` (Field is `name`, `question`, `answer` or `sentence`.) |
| 1 | A take-back's entry changed after the write | `The entry changed after this write. Read its record.` |
| 1 | A take-back's line holds no previous block | `This record has no write to take back.` |
| 1 | A pinned file is neither a picture, a mock, a recording nor UTF-8 text | `Choose an image, a self-contained mock, a recording or a text file such as Markdown.` |
| 1 | A pin or note that a connection or an attached entry still belongs to | `<key> still belongs to <pin>. Remove it first.` |
| 1 | An unfinished dependency | `<package> waits for <dependency>.` |
| 1 | An agent's rule without a ground | `A rule needs a ground: the person's words (--said) or a proof (--because). Without one, write an assumption (assume).` When the sentence holds a number, followed by `State what the project is after rather than a number, unless the number is a measured edge.` |
| 1 | Quoted words the person never typed | `These words were not found in what the person typed. Quote them as the person typed them, five words or more, or write an assumption (assume).` |
| 1 | Quoted words outside a terminal without a running Align52 | `The person's words are checked by the running Align52, which this command cannot reach. Run it with Align52 open, or write an assumption (assume).` |
| 1 | A `--because` that names nothing | `The ground <ground> does not resolve. Name a proof's key, a record id or a path:line of the project.` |
| 1 | A tie between two canvases | `A tie stays on one canvas: <from> is on <canvas> and <to> is on <canvas>.` A canvas is `the project board` or `the canvas of <Part>`. |
| 1 | A tie between entries of different kinds, or from an entry to itself | `A tie between entries joins two states, two steps or two components of one part.` |
| 1 | A tie between states or steps that does not lead | `A transition between states and a branch between steps lead to: use --as leads-to.` |
| 1 | A tie between entries of two parts | `<from> and <to> belong to different parts: a tie stays inside one part.` |
| 1 | A flow named like a step of its part | `The flow name <flow> is taken by the step <step>. Choose another flow name.` |
| 1 | `--in` on a pin docked under a board | `A pin docked under a board stands in that board's group: leave out --in.` |
| 1 | `--in` where there is no part's canvas | `A group stands on a part's canvas.` |
| 1 | `--as title` on anything else | `Only a decision, an assumption, a point or a note stands as a title.` |
| 1 | The plan cannot be read or written | `Cannot read the plan: <reason>` or `Cannot write the plan: <reason>` |
| 1 | Plan changed during the edit | `The plan changed. Read the plan and try again.` |
| 1 | The core connection ended | `the connection to the core ended: <reason>` |
| 64 | Unknown command or wrong number of words | `See align52 project --help for the project command arguments.` |
| 64 | An argument is not text | `an argument is not text` |
| 64 | Flag at the end without a value | `<flag> needs a value` |
| 64 | Unused flag or repeated single-value flag | `<flag> is not known here` |
| 64 | A write lacks its place or its sentence | `The entry needs --at.` or `The entry needs --says.` |
| 64 | A step has neither anchor | `A step needs --at <part> or --after <step>.` |
| 64 | A challenge point or result is not a UUID | `Use the challenge point’s UUID.` or `Use the package result’s UUID.` |
| 64 | Both grounds at once | `Give one ground: --said <the person's words> or --because <proof, record or path:line>.` |
| 64 | `change --as` with another word | `Use --as title or --as badge.` |
| 64 | A point's detail is given twice, or `change` with a detail names an element | `Give the detail as --detail <text> or --detail-file <path>, not both.` or `Only a point has a detail. Use the point’s UUID from align52 project read.` |
| 64 | A turn index is not a number | `Use the turn’s zero-based index.` |
| 64 | An outside write names no agent | `Name the outside agent with align52 project --as <agent> <command>.` |
| 69 | Core unavailable or timed out | `Cannot reach Align52 at <folder>: <reason>. Retry from the task’s current Align52 terminal.`, `this program cannot find itself: <reason>` or `the core did not answer within 5 s`. A socket permission refusal names the folder and asks for approval to retry. |
| 77 | Invalid session credentials | `ALIGN52_TOKEN is invalid. Run the command in the Align52 terminal for this task.` or `The core refused this session. Open the task’s current Align52 terminal and run the command again.` |
| 78 | Outside a project, including Scratch | `This command needs a project folder. Run it from a folder with an Align52 plan or from its Align52 terminal.` |
| 78 | Incomplete session environment | `<variable> is missing. Run the command in the Align52 terminal for this task.` The variable is `ALIGN52_SOCKET` or `ALIGN52_TOKEN`. |

A changed entry reaches its writer and the sessions working in its part. Each dashed agent mark stays beside the entry until delivery. The writer of the change receives no echo. Other sessions get the changed part names at their next prompt. A challenge reader keeps its snapshot. A full `align52 project read` from an agent session also collects its queued entries. Goose uses this command during its one-task run because its observer hooks cannot supply context.

A turn can finish with unplaced files or a result that differs from a shown picture. The project page lists the files under **No part yet**. The picture carries **The result differs** until replaced or matching again. The agent receives the details at its next prompt.

The direct-write hook gives an agent that writes into `.align52/project/` around the command this wording: `Change the project plan through align52 project. Run align52 project --help for its commands.` Only the project's plan folder is covered. A write the hook did not catch, such as the person's own editor, shows on the board as a change like any other.

## The plan on disk

The checked-in example is [Align52's project](../.align52/project/). Files use UTF-8 Markdown with a final newline. Paths in entries start at the project root and use forward slashes. A placed asset copied into the plan lives under `.align52/project/`. References to a project's own sources, such as its token file, stay project-relative.

| File relative to `.align52/project/` | Contents |
| --- | --- |
| `purpose.md` | `# Purpose`, optional metadata, a blank line, one sentence. Its key is `purpose`. |
| `vision.md`, `parts.md`, `flow/<part>.md`, `decided.md`, `open.md` | One level-one heading. Each level-two heading begins an element with a `Key: <key>` line, optional metadata such as `By: <writer>`, a blank line and its text. Each part's flow is in file order. |
| `states/<part>.md`, `look/<part>.md`, `look/theme.md` | The same element format. A look may give `Tokens: <path>`. The global theme lives in `look/theme.md`. |
| `components/<part>.md`, `proofs/<part>.md`, `groups/<part>.md` | The same element format. A component's key is `components/<part>/<name>`, a proof's `proofs/<part>/<name>` with `Run: <command>` and `Run by: <writer>` (the service sets it on every write: the writer when the command changed, the earlier one when it did not), a group's `groups/<part>/<name>` with its name as its text. |
| `assumed.md` | Assumptions, `## <sentence>`, `Key: assumed/<slug>`, `At: <key>`, the sentence. A worker's turn is kept here as `assumed/turn-<result>-<index>`. |
| `packages/<name>.md` | The package's name as its heading, then Key, At, State and an optional `By:`. Its four level-two sections are Outcome, Left out, Already settled and Reuse, one paragraph per item. A repeated `Depends: <package-key>` names each dependency. `Follows: <key>` keeps where the person put the package among its part's packages: after another of them, or after the part for the top. |
| `scratch/`, `look/mood/`, `look/previews/` | Assets referenced by an element's `Picture: <path> \| <sentence>` line. Split at the first spaced bar. An asset first appears on the page when an entry names it. |
| `agreements.json` | Map from element key to the fingerprint recorded when the "agreed" mark was set. A missing key means no mark. |
| `challenges.json` | Readings with their frozen snapshots, points with their UUIDs, the drawer of each part and who settled each point. |
| `record/` | One line per action. A write's `blocks` hold, per entry, the file, the previous block (empty when the write added the entry), the preceding sibling and the digest of the written block. |
| `board/places.jsonl` | One sorted line per board item. Attached pins on the project board use coordinates relative to their part. An item inside a part's canvas has `scope` (the part's key) and keeps its own coordinates; `part` then names the board it docks under. `group` names its group there, and `title: true` makes an entry stand as a large sentence. |
| `board/pins/<id>.json` | One note, image reference, drawing with pad strokes and pad shapes, shape, or labelled connection, with its author. A shape has its kind (line, arrow, box, ellipse, diamond or text), its size, its colour, its weight and its words. `follows` keeps where the person put a note among its part's pins: after another of them, or after the part for the top. |
| `board/files/` | Content-addressed media shared by pins. Undo reuses the original file. |
| `code.json` | Portable code-to-element mappings and their digests. Session provenance stays in the local store. |

In `flow/`, `states/` and `components/` an `In: <name>` names a step's flow or a state's or component's group, and `Leads to: <key> | <words>`, `Joins: …`, `Refers to: …` and `Kind of: …` keep the entry's ties. A rule in `decided.md` keeps its ground as `Said: <the person's words>` with `Said in: <task>` and `Said on: <unix ms>`, or as `Because: <proof, record or path:line>`. An `At: <key>` pins a question or decision to an element. A step or state gets its parent from its part's filename. A scoped look or decision uses At. A key's first segment names its kind, as in `part/core`, `flow/project-surface/arrive` and `open/usage`. A new key is lowercase and dash-separated and is kept when the heading is renamed; a collision gets a numeric suffix. Metadata ends at the blank line. Missing optional folders and files represent empty lists.

A plan written by an older Align52 may still hold a `proposals/` folder. When the project opens, the core turns each proposal into plan content in id order, credits it to its recorded author, marks it new and writes a record line for it, then removes the folder in the same transaction. An older empty-body `open/<uuid>` question becomes an ordinary open question at its element.

## Storage and fingerprints

A placed picture is copied in chunks into `.align52/project/scratch/<sha256>/<filename>`. Large videos and renders follow the same per-project Git setting as text and small pictures. A new version keeps the filename and gets its own content directory. Within one element the filename identifies the picture being revised. A matching repeat reuses its bytes.

The revision is a content identifier for the checked-out files, the fingerprints and the referenced picture bytes. A cursor belongs to that revision. A fingerprint hashes the element's Markdown block (without trailing line breaks), then the path and SHA-256 digest of each picture in order. Each field starts with its eight-byte big-endian length. A missing referenced file changes the fingerprint.

The two project switches are local settings. Switching off the plan in Git writes a marked ignore rule inside `.align52/.gitignore`. Git continues tracking files already in its index until the person removes them from the index. Switching off `AGENTS.md` removes Align52's marked block. A file containing only that block goes away. Align52 preserves the surrounding text and the project's root ignore file.

## Code ownership

`align52 project unmapped` prints one project-relative path per line. `align52 project map` takes that path, a folder ending in a slash, or a file with `--symbol <name>`. The element after `--at` can be a key or a unique heading. For example, `align52 project map core/src/isolate.rs --symbol Git::fill --at Core` assigns the method. A worker places its source against the main plan. An outside command uses the same project lock.

The nearest mapped folder supplies the default owner. A file can have its own owner, and an explicitly named declaration owns its portion of the file. A named declaration is located when read. Use an enclosing name to distinguish methods. A missing or ambiguous declaration cannot be newly mapped.

`code.json` holds a list named `bindings`. Each binding has a wire-format `code` piece, its element key `at`, and `samples` keyed by project-relative path. Each sample records the digest at mapping and the digest at the owning element's last write. A missing piece has the value `missing`. A folder records its files individually so the changed file is visible. The local database associates observed output digests with sessions and working copies. When code changed outside Align52, the reviewing agent rewrites the element with `align52 project change <element> --says <sentence>`, and the change holds at once.

To update a package brief and its lists, pass the existing `package/<key>` to `align52 project package`. Its state and pictures are retained.

## Receipts

Pointers, a challenge run's returns and package reports print “delivered” after the session core accepts them. A sandboxed Codex run may print “queued” when its Align52 hook will submit the return. Run these commands inside the Align52 task. A standalone Codex shell has no recipient for these. A point raised with `challenge <kind>` needs no recipient outside a Align52 terminal: it goes into the plan under the name given with `--as`.
