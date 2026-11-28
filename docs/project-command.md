# tasktap project

`tasktap project --help` prints these arguments on stdout and exits 0 in any folder.

```text
tasktap project read [--at <part or pin>]
tasktap project challenge <gap|contradiction|assumption|unclear> --at <element> --says <sentence>
tasktap project challenge finish
tasktap project challenge finding <holds|fails> --says <observation>
tasktap project purpose --says <sentence>
tasktap project vision <for-whom|done-when|left-out> --says <sentence>
tasktap project part <name> [--says <sentence>]
tasktap project step <name> [--at <part>] [--after <step>] [--says <sentence>]
tasktap project state <name> --at <part> --says <sentence>
tasktap project look <name> --at <part> --says <sentence> [--tokens <path>]
tasktap project change <element> --says <sentence>
tasktap project decide --at <element> <sentence>
tasktap project question --at <element> <question> [--answer <choice>]...
tasktap project remove <element>
tasktap project agree <element> [--clear]
tasktap project take-back <record-id>
tasktap project challenge start --at <part>
tasktap project challenge answer <point> --says <sentence>
tasktap project challenge aside <point> --says <reason>
tasktap project challenge try <point>
tasktap project challenge reopen <point>
tasktap project package <name> --at <part> --says <outcome> [--left-out <item>]... [--settled <item>]... [--reuse <item>]... [--depends <package>]...
tasktap project ready <package>
tasktap project board <edit.json>
tasktap project --as <agent> <command>
tasktap project record [decisions]
tasktap project join <from> <to> --as <joins|leads-to|refers-to|kind-of> --says <words>   Draw a dependency. The endpoints and kind already form the sentence. Give --says a verb in one or two words, e.g. reads, starts, or inherits.
tasktap project pin --file <path> --at <part or pin> --says <sentence>
tasktap project pin --text <words> --at <part or pin> --says <sentence>
tasktap project pin <file or words> --at <part or pin> --says <sentence>
tasktap project propose purpose --says <sentence>
tasktap project propose vision <for-whom|done-when|left-out> --says <sentence>
tasktap project propose part <name> [--says <sentence>]
tasktap project propose step <name> [--at <part>] [--after <step>] [--says <sentence>]
tasktap project note --at <element> <sentence>
tasktap project ask --at <element> <question> [--answer <choice>]...
tasktap project show <file> --at <element> --says <sentence>
tasktap project wait <placed-file> --at <element>
tasktap project point <place> --says <sentence>
  Places: an element key or heading, package key, picture file, result, pad, look, registry,
  settings/tasks, settings/agents, settings/behaviour, settings/models, settings/projects,
  settings/voice, settings/appearance, settings/terminal, settings/about
tasktap project unmapped
tasktap project map <path> [--symbol <name>] --at <element>
tasktap project propose change <element> --says <sentence>
```

## Written plan command contract

The direct verbs in the argument table are the November 28 contract. In the contract build, a valid request for an unfinished handler exits 1, leaves stdout empty and prints `tasktap: <call> is not built yet.` The older proposal, picture, question and build paths remain available during the transition. Package A switches `show`, `note` and `package build` to the following results at the join.

| Command | Standard output after a successful write |
| --- | --- |
| `purpose`, `vision`, `part`, `step`, `state`, `look`, `change`, `decide`, `question`, `package`, `ready` | `Wrote <name> (<key>).` A question returns immediately. Choices and package list items keep their argument order. |
| `remove`, `take-back` | `Removed <key>.` or `Took back <record-id> (<key>).` Find the record ID with `tasktap project record`. |
| `agree`, `agree --clear` | `Marked agreed on <key>.` or `Cleared agreement on <key>.` |
| `challenge start\|answer\|aside\|try\|reopen` | `Recorded the challenge action.` The assigned reviewer uses the existing point, finish and finding commands. |
| `board <edit.json>` | `Wrote the board (<record-id>).` The JSON uses the fields of `EditBoard`. |
| `show`, `note` | `Placed <file> on <key>.` or `Wrote <name> (<key>).` |
| `tasktap package build <package-key>` | The worker thought UUID followed by a newline. |
| `tasktap package result <result-id>` | One JSON object. `open` holds unresolved findings. Each remaining turn gives its original zero-based `index`. |
| `tasktap package undo <result-id> <turn-index>` | `Undid turn <index> of <result-id>.` |
| `tasktap package report` | The existing delivery receipt. JSON on stdin accepts `open` alongside `built`, `learned`, `turned`, `plan_changes`, and `matches_picture`. When both occur, `open` supplies the value of the deprecated `waits` list. |

A session supplies its own agent identity. Outside Tasktap, put `--as <agent>` immediately after `project` to name the writer. For example, `tasktap project --as codex join part/timer part/alarm --as leads-to --says rings` names the writer and the connection kind. Package A uses the calling tool’s environment when it identifies one agent.

A wrong UUID exits 64 with `Use the challenge point’s UUID.` or `Use the package result’s UUID.` A bad index gives `Use the turn’s zero-based index.` A missing entry flag gives `The entry needs --at.` or `The entry needs --says.` An unknown or repeated flag gives `<flag> is not known here`. The existing name, heading, sentence and picture refusals below also apply. A changed target of a take-back gives `The entry changed after this write. Read its record.` A missing inverse gives `This record has no write to take back.` Both exit 1. The wire table and remaining refusal words are in [the package handoff](build/z0.md).

### Earlier command behavior


Use `read --at` to see the part’s steps, states, attached decisions, packages, pinned words, drawing files and pictures, followed by its connections. Connections to an attached pin belong to the part’s read as well. For example, `tasktap project join "Tea picker" "Tea list" --as refers-to --says reads` adds “Tea picker refers to Tea list: reads” to both parts. Use a part’s name or key, or the pin key printed by `read --at`. Use a word or two for the label, such as “reads” or “starts”. Selecting the connection shows its author. A written challenge answer on a pin gives the drawing agent that pin’s scoped read. The agent can pin the corrected words or drawing beside it. A successful `pin` prints a pin key. Pass that key to `point` to bring the pin into view beside the terminal.

The project vision has four lines. Purpose stays in `purpose.md`. For whom, Done when and Left out are entries in `vision.md`. Use `tasktap project propose vision for-whom --says "Harbour crews."` to draft a line. The person can reword the draft before taking it. A full `tasktap project read` prints all the saved lines and their agreement count. A “leads to” connection orders the parts’ packages in Build. The board order adds no dispatch requirement.

## The folder and the words

A Tasktap terminal identifies its project through its session token, including from a worker's copy. Use the open project's folder on the branch checked out there. A relative picture source is read from the caller's working directory. A worker's picture must be placed in the main folder before its copy can be cleaned up.

Outside a Tasktap terminal, find the plan from the working directory or its ancestors. In a Tasktap worker copy, resolve the owning project through the worktree association first. An ordinary separate clone owns its own plan. The file operations and refusals are the same for a project without git. An outside agent can read, propose and pin through the command. Only the person's action in the window seals an element.

Quote a name, question or sentence containing spaces as a single argument. An element argument accepts its stable key or a unique heading. A step's preceding step selects its part when `--at` is absent. When both are given the step must belong to that part. Without `--after`, append to the part's flow. With no `--says` a proposed name is its initial text. Proposed names and text can be changed before Take. Picture sentences are required even on a repeat placement. Surrounding whitespace does not count as a change.

| Command | What stdout contains on success |
| --- | --- |
| `read` | UTF-8 Markdown from the main plan. Print purpose, parts, the parts' views, look, open questions, decisions, packages and pending proposals in that order. Keep headings, keys, pictures' paths and sentences, and the order of entries in each file. Separate files with a blank line. Omit absent files. |
| `propose part`, `propose step` | `Proposed <name> (<proposal-id>).` The author and suggested edit are now in the project folder. |
| `ask --at` | Pin the question at the element. Wait for the person's answer. Print the chosen answer's text, or their own text for a question with no choices. The prompt and progress stay off stdout. |
| `show` | `Placed <file> on <key>.` The file is the path recorded in the plan. A session's picture also appears beside its terminal. The agent's contribution waits for Take. |

Each success ends with a newline. `--answer` can occur more than once and keeps its order. A supplied name is compared with headings after trimming outer whitespace. Keys match exactly. A missing or blank place or sentence takes precedence over opening the picture. An unchanged file with the same place and sentence can be shown again.

## Exit codes and refusals

A refusal leaves stdout empty. Stderr contains one line beginning with `tasktap: `, followed by the wording below. Angle brackets stand for the value named, except in a flag synopsis such as `--at <element>`, which prints literally. The operating system supplies `<reason>` for I/O failures.

| Exit | When | Wording after the prefix |
| --- | --- | --- |
| 0 | Help or success | No refusal. |
| 1 | Show has neither a place nor a sentence | `The picture needs a place and a sentence. Use --at <element> and --says <sentence>.` |
| 1 | Show has no place | `The picture needs a place. Use --at <element>.` |
| 1 | Show has no sentence | `The picture needs a sentence. Use --says <sentence>.` |
| 1 | The picture's bytes changed and its sentence stayed the same | `The picture changed. Change its sentence with --says <sentence>.` |
| 1 | Picture cannot be read | `Cannot read picture <file>: <reason>` |
| 1 | No matching element | `The plan has no element named <name>. Run tasktap project read to find its key.` |
| 1 | Several headings match | `Several elements are named <name>. Use one of these keys: <keys>.` (Keys in file order, separated by comma and space.) |
| 1 | A step's anchors disagree | `The step <step> does not belong to <part>.` |
| 1 | The anchor is of the wrong kind | `<name> is not a part.` or `<name> is not a step.` |
| 1 | A name, question, choice or proposed sentence is blank | `The <field> is empty.` (Field is `name`, `question`, `answer` or `sentence`.) |
| 1 | The plan cannot be read or written | `Cannot read the plan: <reason>` or `Cannot write the plan: <reason>` |
| 1 | Plan changed during the edit | `The plan changed. Read the plan and try again.` |
| 1 | The core connection ended | `the connection to the core ended: <reason>` |
| 3 | A pinned question was withdrawn or its session ended before an answer | `The project question ended without an answer.` |
| 64 | Unknown command or wrong number of words | `See tasktap project --help for the project command arguments.` |
| 64 | An argument is not text | `an argument is not text` |
| 64 | Flag at the end without a value | `<flag> needs a value` |
| 64 | Unused flag or repeated single-value flag | `<flag> is not known here` |
| 64 | A proposed step has neither anchor | `A proposed step needs --at <part> or --after <step>.` |
| 64 | Ask has no anchor flag | `A project question needs --at <element>.` |
| 69 | Core unavailable or timed out | `Cannot reach Tasktap at <folder>: <reason>. Retry from the task’s current Tasktap terminal.`, `this program cannot find itself: <reason>` or `the core did not answer within 5 s`. A socket permission refusal names the folder and asks for approval to retry. |
| 77 | Invalid session credentials | `TASKTAP_TOKEN is invalid. Run the command in the Tasktap terminal for this task.` or `The core refused this session. Open the task’s current Tasktap terminal and run the command again.` |
| 78 | Outside a project, including Scratch | `This command needs a project folder. Run it from a folder with a Tasktap plan or from its Tasktap terminal.` |
| 78 | Incomplete session environment | `<variable> is missing. Run the command in the Tasktap terminal for this task.` The variable is `TASKTAP_SOCKET` or `TASKTAP_TOKEN`. |

The direct-write answering hook in package 3 gives the agent this wording: `Change the project plan through tasktap project. Run tasktap project --help for its commands.` Only the project's plan folder is covered. An external editor can break an agreement. A question waiting for the person's answer has no five-second deadline.

## The plan on disk

The checked-in example is [Tasktap's project](../.tasktap/project/). Files use UTF-8 Markdown with a final newline. Paths in entries start at the project root and use forward slashes. A placed asset copied into the plan lives under `.tasktap/project/`. References to a project's own sources, such as its token file, stay project-relative.

| File relative to `.tasktap/project/` | Contents |
| --- | --- |
| `purpose.md` | `# Purpose`, a blank line, one sentence. Its key is `purpose`. |
| `parts.md`, `flow/<part>.md`, `decided.md`, `open.md` | One level-one heading. Each level-two heading begins an element with a `Key: <key>` line, optional metadata, a blank line and its text. Each part's flow is in file order. |
| `states/<part>.md`, `look/<part>.md`, `look/theme.md` | The same element format. A look may give `Tokens: <path>`. The global theme lives in `look/theme.md`. |
| `packages/<name>.md` | The package's name as its heading, then Key, At and State. Its four level-two sections are Outcome, Left out, Already settled and Reuse. One paragraph per item. A repeated `Depends: <package-key>` names each dependency. |
| `scratch/`, `look/mood/`, `look/previews/` | Assets referenced by an element's `Picture: <path> \| <sentence>` line. Split at the first spaced bar. An asset first appears on the page when an entry names it. |
| `proposals/<uuid-v7>.json` | One pending edit as the wire type `PlanProposal`. Take applies the edit and removes the proposal. Leave removes the proposal. |
| `agreements.json` | Map from element key to its last agreed SHA-256 fingerprint. A missing key means unagreed. Package 1 owns the fingerprint procedure. |
| `board/places.jsonl` | One sorted line per board item. Attached pins use coordinates relative to their part. |
| `board/pins/<id>.json` | One note, image reference, drawing with pad strokes and pad shapes, shape, or labelled connection. A shape has its kind (line, arrow, box, ellipse, diamond or text), its size, its colour, its weight and its words. Agent pins include their author. |
| `board/files/` | Content-addressed media shared by pins. Undo reuses the original file. |
| `code.json` | Package 7's portable code-to-element mappings and agreed fingerprints. Session provenance stays in the local store. |

An `At: <key>` pins a question or decision to an element. Each `Answer: <choice>` gives a choice. A step or state gets its parent from its part's filename. A scoped look or decision uses At. A key's first segment names its kind, as in `part/core`, `flow/project-surface/agree` and `open/usage`. Mint a lowercase dash-separated key when creating an element and retain it when renaming the heading. Pick a numeric suffix for a collision. Metadata ends at the blank line. Missing optional folders and files represent empty lists. Project `AGENTS.md` and the per-project git option belong to package 1.


## Storage and agreement

A placed picture is copied in chunks into `.tasktap/project/scratch/<sha256>/<filename>`. Large videos and renders follow the same per-project git setting as text and small pictures. A new version keeps the filename and gets its own content directory. Within one element the filename identifies the picture being revised. An agent’s version waits in its proposal until Take. A matching repeat reuses its bytes.

The revision is a content identifier for the checked-out files, proposals, seals and referenced picture bytes. A cursor belongs to that revision. Each agreement hashes the element’s Markdown block (without trailing line breaks), then the path and SHA-256 digest of each picture in order. Each field starts with its eight-byte big-endian length. A missing referenced file breaks agreement. The next Take or Agree records the fingerprint the person reviewed.

A live question has an `open/<uuid>` key. Its choices are `Answer:` lines. The existing question actions deliver the chosen text and save it in the pin’s body. An outside command can wait without a running agent session. Editing the pin’s body also supplies its answer. Removing a waiting pin withdraws the question.

The two project switches are local settings. Switching off the plan in git writes a marked ignore rule inside `.tasktap/.gitignore`. Git continues tracking files already in its index until the person removes them from the index. Switching off `AGENTS.md` removes Tasktap’s marked block. A file containing only that block goes away. Tasktap preserves the surrounding text and the project’s root ignore file.

## Code ownership

`tasktap project unmapped` prints one project-relative path per line. `tasktap project map` takes that path, a folder ending in a slash, or a file with `--symbol <name>`. The element after `--at` can be a key or a unique heading. For example, `tasktap project map core/src/isolate.rs --symbol Git::fill --at Core` assigns the method. A worker places its source against the main plan. An outside command uses the same project lock.

The nearest mapped folder supplies the default owner. A file can have its own owner, and an explicitly named declaration owns its portion of the file. A named declaration is located when read. Use an enclosing name to distinguish methods. A missing or ambiguous declaration cannot be newly mapped.

`code.json` holds a list named `bindings`. Each binding has a wire-format `code` piece, its element key `at`, and `samples` keyed by project-relative path. Each sample records the digest at mapping and the digest at agreement, if one exists. A missing piece has the value `missing`. A folder records its files individually so the changed file is visible. The local database associates observed output digests with sessions and working copies.

`tasktap project propose change <element> --says <sentence>` submits new text for an existing element. Its name, key, links and position stay with it. The person can review and take the proposal on Project.

## Work on a package

`tasktap project note --at <element> <sentence>` proposes a decision pinned to the element. Take or Leave it on the Project page.

A session can run `tasktap package build <package-key>`. The worker comes from Settings › Agents › Builds packages. A ready package uses the current brief once its dependencies are kept. The worker receives a saved picture only when its agreement still holds. Sending off work in Behaviour determines whether the core declines, asks the person or starts the worker. A final message can use the headings Built, Learned, Changed from the plan and Waits. A worker can also run `tasktap package report --help` for a JSON example and pipe its build report to `tasktap package report`. The JSON fields are `built`, `learned`, `turned`, `waits`, `plan_changes` and `matches_picture`. Each turn has text and an optional undo edit. Package results also accept those four headings in the final answer.

Use `tasktap message handoff <package-key> <text>`, `heads-up` or `claim` to post on a package. Use `tasktap message read <package-key>` to read its messages. Bring disagreements to the person under Waits.

## Posting pictures

Show a sketch as SVG, a self-contained component as HTML and CSS, a still as PNG, JPEG or WebP, and a recording as MP4 or GIF. A file ending in `.url` contains the running project's HTTP or HTTPS loopback address. A `.frag` or `.glsl` file is a complete WebGL 2 fragment shader. Declare `uniform float u_time` for elapsed seconds or `uniform vec2 u_resolution` for the canvas dimensions. Other active scalar float uniforms have sliders from zero to one. Audio accepts WAV, MP3, M4A, Ogg and FLAC where the system has a decoder. Text and ANSI terminal output, PDFs and the Mac's Quick Look thumbnails can also be shown.

A draw-back is an SVG in the colours of the original scratch. To place numbered points, put a JSON array in an SVG metadata element with ID `tasktap-points`. Coordinates are percentages of the image. The number is the point's position in the array, starting at one. Use Misread, Made up or Left out. Give choices or an empty array for a written answer. Ask about any unnamed component first.

```xml
<metadata id="tasktap-points">[{"kind":"Misread","x":55,"y":30,"question":"What does the blue bar do?","answers":["Compose a task","Search"]}]</metadata>
```

A file ending in `.picture.json` can compare several panels in a single sealed asset. Use one of the kinds Before and after, States, Examples and Sizes and themes. A panel has a name and inline HTML, or a written input and output. An optional frame is window, menu, notch or banner. Native components arrive as captures. The plan seal covers the entire file, including its panels.

```json
{"kind":"Examples","panels":[{"name":"Rate service down","input":"Exchange €10","output":"Show the last available rate."}]}
```

Show a preview on `look/theme`, or place mood references on `look/mood` when that element exists. Look reads rules from the global look elements' text. A theme's Tokens line names its project-relative CSS source.

## Stage facts

`tasktap project read` prints Vision lines taken, parts tested, parts built, packages building and returns waiting. Each part lists Sketched, Agreed, Tested, Building and Built independently. `read --at <part>` includes those five facts with the part’s pins. In a Tasktap session the read includes live package runs. Outside Tasktap it reads the checked-out plan and the comparison saved when a result was kept.

The project header and sidebar read the same stage facts that `tasktap project read` prints. Vision opens the purpose, Plan opens the board, and Build opens the packages. Following a pointer to a part gives its tab the part’s name. Escape returns from a package to its part and from a part to the board.

### The board and List

The five part facts printed by `tasktap project read` supply the same stage mark on the board, in List and on the part. List sorts by part name, highest reached stage, open questions, package state or last locally observed plan edit. Moving a plan entry dates both the previous and new owning part. A missing observation leaves Changed blank. Home uses the project stage from `plan.stages` and shows usage only for agents that report it.

The package page and the Markdown file use the headings Outcome, Left out, Already settled and Reuse. Saving a line updates the same package through `plan.change`. The returned result displays `turned` as Changed from the plan. Review opens the existing registry reconciliation command.

## Board tools

On an open board, a new agent pin lights Note or Picture, and `tasktap project join` lights Connection at the first endpoint. A proposed step lights Flow on its part, a proposed decision lights Decision, and a shown picture lights Picture at its owner. A waiting project question lights Note at the part it asks about. The label names the agent that issued the command. Several commands seen together light one tool at a time. Using or fitting the board clears the remaining lights. Reading the plan or reopening a saved board leaves the tray at rest.

The person's shortcuts are V, N, P, I and C for Select, Note, Pen, Picture and Connection. Keys 1 through 6 choose Flow, States, Look, Decision, Package and Challenge. A plan tool pressed in a part writes to that part. Challenge opens the part’s reading. Press Challenge part to start the agent assigned in Settings › Agents. A point names its exact element key. The command takes the author and part from the running session. Only the assigned challenge or trial session can report.

Finish records the reviewed entries, including a reading with no points. A later reading contains added, changed and removed entries. If the previous challenger has since drawn the part, the next independent challenger reads the whole part. An unchanged part with a current independent reading starts no run. Answer, Set aside and Try it keep the person's answer, reason or trial finding in `.tasktap/project/challenges.json`. An assumption trial uses a disposable working copy. Tasktap removes the copy when the run ends.

## Project record

`tasktap project record` prints one JSON object per line, newest first. Each line contains the timestamp in Unix milliseconds, actor, tool, action, item name, stable place and decision flag. Use `tasktap project record decisions` for accepted decisions and their previous wording. To add one, use `tasktap project note --at "Tea picker" "Keep the last selection"`. The proposal appears in All. Take adds the decision to Decisions. A change to an existing decision keeps its key and records its previous text.

The portable lines live in `.tasktap/project/record/`. A run has one line. Its return replaces its start. When the plan folder is absent, run receipts and observed removals stay with the first draft on the device. Writing or taking the first plan entry through Tasktap moves that history into the project. An outside command in a folder whose plan was removed gets exit 78. A worker reads the owning project's record, including from its own copy. The window groups timestamps by the reader's local day.

`tasktap project read` describes a shape in words and never as a list of points. A box, ellipse, diamond or text shape reads as its noun with its words, followed by the arrows and lines that start on it, for example `a diamond "Signed in?" with an arrow to the box "Home"`. An arrow or line shape reads as the things its two ends touch, for example `an arrow from the diamond "Signed in?" to the box "Home"`. An end touches a thing when it lies within 24 board units of that thing. A connection between two shapes reads the same way as an arrow drawn between them. A drawing pin lists the shapes of its pad in the same words.

A board reference is a command such as `tasktap project read --at pin/<id>`. Read it in the project that owns the board. The reply gives the pin’s words or picture path, its saved file and its speaker when known. A full read includes loose pins as well as pins attached to parts. A dropped terminal selection carries the session’s agent name. A person who pins an agent’s words keeps that credit. The tool tray lights when the agent itself adds a pin.

The Record credits challenge points and trial findings to the reviewing agent. It links answers and set-aside reasons to their point. A grouped board paste, drop, cut, duplicate or undo has one entry. A person placing a quotation keeps the speaker’s name on the note and in its record.


Use `pin --file` when the argument names a file. A missing file stops the command. Use `pin --text` to pin the literal words, even when a file has that name. The shorthand treats an existing file as a picture and other input as text.

Pointers, challenge returns and package reports print “delivered” after the session core accepts them. A sandboxed Codex run may print “queued” when its Tasktap hook will submit the return. Run these commands inside the Tasktap task. A standalone Codex shell has no recipient.
