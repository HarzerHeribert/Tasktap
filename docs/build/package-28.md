## Built

Record shows who changed the project plan, which tool they used and when. Open **Record** beside the project name. **Decisions** shows accepted decisions and the wording they replaced. Pressing a line opens its proposal, plan item, board pin, picture, package or run. If the target has gone, the saved entry still opens. [Desktop Record](../../output/rebuild/states/record/many-1280.png) and [360 px Record](../../output/rebuild/states/record/many-360.png).

Agents can propose a decision with `align52 project note --at "Tea picker" "Keep the last selection"`. After Take, `align52 project record decisions` prints it. `align52 project record` prints the full history as newline-delimited JSON, newest first. [Command guide](../project-command.md#project-record) and [user guide](../../site/docs/index.html).

## Learned

Starting a task creates a project file. Git initially counted that file as the person’s work left behind when a second agent started in a worktree. The worktree check now excludes the record directory and continues to detect other uncommitted work.

At 360 px, “Claude Code” needed the full 112 px actor column. The narrower layout drops the secondary columns and keeps the actor and action on one line. The row’s accessible name and hover text include the tool, time and full wording. [Longest text at 360 px](../../output/rebuild/states/record/longest-360.png).

## Turned

- Each action owns one JSON line in its own file under `.align52/project/record/`. Branches can add history independently. An accepted plan edit and its line use the same file transaction.
- A running task has one line. Its outcome replaces the start, and a core restart closes an interrupted run. A retry keeps its own line if the project folder was unavailable when the earlier run ended. Generated work on a first draft keeps its lines with the draft until the person takes it.
- Record groups timestamps by the reader’s local day and loads up to 100 entries at a time. An agent’s proposal appears in All immediately. Taking it adds the decision. A refused edit adds nothing.
- The first observation of an existing branch establishes a baseline. Later edits made directly in a file are credited to “Outside Align52”. Two cores observing the same save share one entry.

## Waits

Direct file history starts at the first observation. If an editor overwrites the same text several times between observations, the record contains the change Align52 could see. The intermediate text and the editor’s identity are unavailable. Record reuses the existing drawings, signs and motion. New tool operations from packages 26, 27 and 29 can use the same history writer at the next join.

## Stand-ins

The five screenshot states in `scripts/craft-scenes.cjs` use a fixed clock and a sample project. The browser navigation check supplies older entries and a removed part. The project-surface and CLI checks use a disposable core and real project files. The shipped view reads the core directly.

## Done when

- **Every plan change and run writes one line — holds.** The Rust workspace tests cover plan writes, proposals, Take, replacement wording, stale edits, external saves, package run start and return, and restart recovery. `scripts/project-start-check.cjs` verifies that a generated first-draft run moves into the project on Take and an ordinary run writes its line at launch.
- **Record groups lines by day, newest first, filters Decisions and opens the thing — holds.** `node scripts/record-check.cjs` passed in Chromium and WebKit for paging, day groups, keyboard navigation, removed items and package links. `scripts/project-surface-check.cjs` opened a decision written in the window through the real core. [All fifteen Record pictures](../../output/rebuild/states/record).
- **Agents add a decision and read the record with align52 project — holds.** The Rust test `an_agent_can_propose_a_decision_and_read_its_projects_record` ran the CLI with a session token, checked the agent’s attribution and read the decision after Take. The external CLI test also verified the previous wording after a second decision.

The Rust workspace passed 531 tests, with 25 conditional tests skipped. Rust formatting and all-target Clippy passed. The window passed its type check, 88 tests and production build. `scripts/ui-check.sh` verified 705 pictures across 47 screens and 2,244 row measurements with zero exceptions. The flat-layout suite passed 468 checks. The work is committed locally on `build/p28`. The checkout is clean and both Cargo target directories are absent.
