# Same page: rules and record

Package 4 (branch `build/sp-4-rules`), specification section 3.4. It starts from `build/sp-1-service`.

## What exists now

- **The Rules view** (`ui/src/workspace/project-rules.tsx`, `project-rules.css`). A fourth choice in the project's view switch, between List and Record, shown when the plan holds a rule or an assumption. It lists the project's rules (decisions), one sentence to a row between hairlines, in groups: "Whole project" first, then each part in the order the plan lists its parts, each group with its count. The writer's mark stands in the first column (the person's own rule carries none), the sentence in the second, the ground in the third. The column heads "Rule" and "Ground" and the group names carry the meaning; no explanatory text stands anywhere.
- **The ground.** "You" for the person's own rule. "You said" and the person's original typed words, typos included, in curly quotes, cut at three lines and opening in place when longer (the quote is a button that exists as one only while it is cut or open). "Proven" and the evidence: a proof element is a link that travels to its board through `showOnBoard(project, key)`; a record id is a link that opens the Record at that line; a `path:line` is shown in the code face; anything else shows as plain words. A rule that has neither a ground nor the person as its author stands in the last group "No ground", drawn quieter, and names the part it would bind in the ground column.
- **The filter** in the view's head: All, Yours (the person's own rules and rules on the person's words), Proven (rules on evidence), Assumptions, each with its count. Assumptions are the agents' `assumption` elements, grouped by the part they are about, each with its writer's mark and its writer's name; they never appear under the other filters.
- **A selected row** shows two keys in place, no approval and no answer field. "Take back": the person's own rule is removed (`plan.write` with a remove edit); an agent's rule is taken back through the newest record line that wrote it (`plan.take_back`), found by reading the record page by page; if the record holds no such line the rule is removed. A refusal shows in place. "Tell an agent": `selectBoard(project, [key])`, after which the entry stands as the chip in the task field and the field takes the caret. Rows are reachable with Tab; the arrow keys move between rows; Return selects; Escape lets go of the row before it leaves the view; ⌥⌘Z takes back a selected agent rule.
- **The Record grouped by run** (`project-record.tsx`, `project-record.css`). Within a day, consecutive lines with the same writer, session and action are one row: "Claude Code changed the detail of 9 points", "You moved 3 things", with the time of the newest line and a chevron. Opened, the run shows its first three lines indented with their own Take back, then "N more" that opens the rest. A single line stays a single row. A run continues over a page boundary when "Earlier entries" reads on. The filter "Decisions" is now named "Rules" and still lists the lines of rules. The count's noun comes from the tool of the lines (`points`, `rules`, `steps`, ...) and is `things` where the tools differ or are not known.
- **Record at a line.** `openRecordAt(project, id)` (exported by `project-record.tsx`) opens the Record, reads on until it holds the line, opens the run that holds it, scrolls to it, marks it and puts the keyboard on it.

## Checks and photographs

- `scripts/rules-check.cjs` (Chromium, and `--webkit`): groups and counts, every kind of ground, the long quote cut at three lines and opened in place, the quieter rules without a ground, one column for sentences and one for grounds, each filter, the keys of a selected row and their calls, keyboard movement, the chip, the Record opened at a line on its second page, the proof leaving for the board, the Record's runs of 3, 9 and 10 (the last across a page), the indented lines with their own key, "6 more", the Rules filter of the Record, and both views at 560 pixels. It fails on a base without the view at its first step. It is registered in the `workspace` lane of `scripts/ci-pages.sh` as `both rules-check` and in `scripts/workflows-test.rb`.
- `scripts/rules-fixtures.cjs`: eight rules (the person's own, "said" with a long quote full of typos, "said" short, proven by a proof, by a record line and by a `path:line`, two without a ground, one for the whole project) and four assumptions; a record of 26 lines with runs of 3, 9 and 10 whose second page holds the grounding line.
- `scripts/rules-shots.cjs [directory]` photographs both engines at 1440 by 900 at device scale 2 and at 560 wide into `output/same-page/rules/`: `rules-all`, `rules-yours`, `rules-proven`, `rules-assumptions`, `rules-selected`, `rules-quote-open`, `record-grouped`, `record-run-opened`, `record-run-all`, `rules-560`, `record-560`, each as `chromium-…` and `webkit-…`.
- `record-check.cjs`, `project-surface-check.cjs`, `join-4-native.cjs` and `package-return-native-check.cjs` now click the Record filter by its new name, Rules.

## What I decided where the specification was silent

- The Rules view has the breadcrumb head of the Record (`Project > Rules`, the filter, "esc Board") and is not drawn under the tab row; the tab row opens it from the Board and the List as it opens the Record.
- The Rules button shows only when the plan holds a rule or an assumption.
- "Yours" holds the person's own rules and the rules that quote the person; "Proven" holds the rules on evidence. A rule written by the person counts as grounded.
- Groups follow the plan's order of parts; the "board's order" has no other stored order today. A rule or assumption about a step, state or component stands under the part that holds it.
- A rule row's sentence is the element's `text` (its `name` when empty).
- An assumption's ground column names its writer ("Writer" is its column head).
- A record line as a ground reads as what it says ("Codex decided “…”"), read from the record when the view opens.
- A run needs two lines; the opened run's first three lines show, the others open with "N more".

## What the join must wire

- `project.tsx` has five small edits outside the tab row, all in `project.tsx` regions owned by other packages: the import and the `reader.review === 'rules'` branch before the Record's branch of the page ternary; `boardKeys` also reads the selection while `reader.review === 'rules'`; the composer's condition also holds while `reader.review === 'rules'` (so that "Tell an agent" has the task field to put its chip into); and `hasRules` computed before `stageHead`.
- The proof link calls `showOnBoard(project, key)` with the proof's own key; package 2's `showOnBoard` must find a proof on its part's canvas (a scoped board) and travel to it.
- `docs/project-command.md` and `docs/core-design.md` still say "Record's Decisions"; the filter is named Rules now.
- `scripts/ci-pages.sh` and `scripts/workflows-test.rb` each gain one line that other packages' lines will sit beside.
