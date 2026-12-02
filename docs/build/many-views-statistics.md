# Many views: the two Statistics windows

Package V of the work order `tapped-work/briefs/views-build.md` (branch `build/mv-statview`, from `build/same-page`): windows 3 and 4 of the proposal the owner approved, drawn from what `usage.read` now gives (`docs/build/many-views-statistics-service.md`, `docs/build/usage-service.md`). No service code changed.

## Statistics across projects

`ui/src/workspace/statistics.tsx` (`Statistics`), `statistics.css`, `statistics-read.ts` (with `statistics-read.test.ts`).

- **Its own place at the top of the sidebar.** The window's places are `ui.view`: `'empty'`, `'later'` (For later, a row at the foot of the sidebar), a project, or the loose sessions. Home once stood first in the sidebar; today the sidebar opens on the section label "Projects". Statistics is a fourth place, `'statistics'`, a row before "Projects" drawn like "For later" (`row stat-place`, lit while shown; For later stays the one `row saved` the checks find), with the window's title "Statistics" and New task in the bar like For later. It replaced nothing: the slot was empty since Home went. It shows only where the service answers `usage.read`.
- **Now.** One row per live session of Tasktap's (`now[]`): the agent's own mark and product name, the project, what it does in words where its live marks say (`writes in Workspace window`, `builds the package Board order`), since when, and its tokens as of its last turn. A session that waits on the person comes first and is said in the amber, its mark amber and still; a working agent's mark pulses (`Glyph working`, the app's own working sign). What the service did not see (`since`, `tokens` before a first turn) is "unknown", never a time or a zero.
- **Limits.** One column per agent that has limits or used tokens this week, in the service's order of its sources, with its plan ("Max plan") and when the figures were read. Every window is a meter filled to its share with the limit as a dashed end, the reset ("resets Mon 7 Dec, 2:40 PM", measured) and, for the five-hour and weekly windows, a mark at the share of the window's time gone ("28.6 % of the week gone", estimated, since the window's length is taken as its kind says). A window the account does not have is a dashed empty track with "none" and "absent" (spend: "switched off"); an unknown window draws no track at all, only its reason and "unknown". An agent with tokens in the week and no limits read says "No limits read", unknown. Before the service's first reading of the agents' files the token bands say the files are being read, never zeros.
- **Tokens per day,** the seven days of the service's period, one stack per day by agent, today in full and the other days a step back, a scale rounded above the largest day; under it each agent's mark, name, total and how it is known ("measured", Antigravity "measured, can be short" with the service's note as its title).
- **Which project took what:** each project's share and tokens, the largest first, "in no project" last and quiet.
- **Sub-agents' part of the week,** per agent: its sub-agents' tokens of its whole, as a bar and a share. Antigravity and Copilot report none: "not reported", unknown.
- **Claude Code's own reading of the week** (`limits[claude].provider`): requests in sessions, each surface's share, each model's share of the weekly allowance, the habits with their shares, the advice by its own title, the sub-agent kinds; each row marked "provider's figure" or "provider's words". The section is absent where the provider gave none.

## Statistics inside one project

`ProjectStatistics` in the same file. "Statistics" stands in the Project view switch after Record, behind a hairline divider, with the same chart icon as the sidebar's place; it opens like the Document, as its own page with the path "tapped › Statistics" and Esc back to the Board.

- **This week in the project:** its tokens and share of all projects, its sessions and how many ran in a worker pane, the sub-agents' share of its tokens (unknown where none of its agents report sub-agents), and its agents' plan writes with how many were tied to their session, by time, or to none. The mock's money figure is left out.
- **Tokens by part** (`project.parts`): the parts that took any, the largest first, at most eight and the rest as one row ("N more parts"), the turns that wrote to no part last ("no part written"). The estimated share of each bar is hatched at its end, and the heading says "estimated, N % of them" where any is, with why in its title.
- **Lines per part** (`project.lines`): added and removed side by side, from commits or from a package's worktree ("package under way", "from its package"), the files no part holds last. Where every changed line lies outside the parts, as on the owner's project today (it has no code registry), the place says so in one statement: "+N −M lines, none in a part: no changed file is mapped to one." Where git's numbers are unknown, the service's reason stands there instead.
- **Who did what today:** one lane per session of the day (`sessions[]`), each with its mark (pulsing while it works, amber while it waits), name and the day's tokens. Its turns run on as one working stretch where they are less than five minutes apart; a stretch is named by the part it wrote to most, carries a tick per plan write (dotted where the write was tied to the turn by time and not by its session; a stretch named only by such writes has a dashed edge and a quieter name) and the "now" stretch of a working session reaches the "now" line with the active accent and a passing sheen. A wait on the person is an amber block "Waits". Hovering or focusing a block shows who, where, from when to when, its tokens and its writes ("Codex in Record, 11:40 AM to now, 121 M tokens, 3 plan writes, 1 tied by time"). The axis ends just past now, so the lanes slide left as the clock runs (read every second while shown).
- **Where each session's tokens went** (`project.sessions`): up to six sessions as rows, each with a split bar of its own thread (patina) against its sub-agents (ice); the chosen one, the largest at first, opens as a flame: the whole session, its main thread and sub-agents with their shares, and a block per sub-agent with the ones the answer left out as one ("N more"); a block too narrow for its words shows none. An agent that reports no sub-agents says "unknown, sub-agents not reported".

## Truth in every figure

Every band says how its figures are known. Measured: token counts, shares, lines, waits, the provider's figures as the provider's. Estimated: the time gone of a window, the parts' split. Unknown: said in words, never drawn as a zero or an empty meter. A tie by time is drawn hollow or dashed and counted apart. No money figure: the view shows none, and the check reads the whole page for `$ € £ USD cost price`.

## Motion

The statistics may be lively (`calm-whiteboard-fun-dashboard`), within the app's rules (`scripts/motion-check.cjs`):

- A bar, a meter, a day's stack and a line count rise by their own scale (`transform`) from the figure they showed to the new one, the first time from nothing, staggered by `--t-step`, over the new named value `--t-rise` (1100 ms, in `tokens.css`). A falling bar starts no further out than its track, so nothing reaches past what holds it. Only what is on screen moves; where motion is reduced or switched off the figure stands at once.
- The flame holds words, so it does not scale: a newly chosen session fades in from just below (`--t-row`).
- A working agent's mark pulses with the app's own working sign; a working stretch's sheen is an endless `transform` on an element marked `data-sign="working"`, the one endless motion the rules allow, held out of sight where motion is reduced.
- The lanes move with the clock by being drawn again each second with the axis ending just past now; nothing transitions a position.

No motion the work order asked for was refused by a rule, so no exception is needed.

## Colour

One accent for what is active: the ice of the live edge (`--lit-ice`), on the working stretch, its ticks and the now line. Agents are told apart by their marks and their place. Where the day's stacks need a tone per agent they use the app's three accent tones, always the same agent on the same tone: Claude Code ice (`--lit-ice`), Codex steel (`--bloom-steel`), Antigravity mauve (`--lit-mauve`); any other agent grey. The waiting amber stays "needs you" alone.

## What of the mock changed, and why

- **No money**, as the work order says; its place in "This week" holds the plan writes and how they were tied, which says how far the part figures can be trusted.
- **"Illustrative" and "needs" tags are gone**: every figure is real now and its tag says how it is known.
- **Antigravity's quota** shows each bucket the service read as its own meter, by the provider's bucket name, instead of "left out here".
- **"Sub-agents' part"** is per agent, not Claude Code alone: Codex reports its threads, and the agents that report none say so.
- **Limits are ordered by the service's sources** (Claude Code, Codex, Antigravity), and a window of unknown share draws no track.
- **The session flame** comes with the list of the project's largest sessions to choose from, the largest open first; the mock showed one fixed session.
- **"This week"** is the service's period, the seven days to today; the chart's heading names the dates.
- **The project view keeps the Document's composition** (path heading with Esc back to the Board) rather than the mock's highlighted switch, as the other readings open.

## Needs that could not be provided

Nothing the windows draw is missing from `usage.read`. Four things the view had to supply itself, each better said by the service:

- **Which agents report sub-agents.** The view keeps its own list (`SUB_AGENTS_READ`: Claude Code, Codex, from `docs/build/usage-service.md`) to say "not reported" for the others. Expected: `UsageSource.sub_agents: Known` (`unknown` for Antigravity and Copilot).
- **That an agent's count can run short.** `UsageSource.tokens` stays `measured` for Antigravity while its `note` says the transcript can miss a generation; the view words it "can be short" by agent (`SHORT`). Expected: a short-form field such as `UsageSource.short: bool`, or `tokens: "estimated"` where the source can miss counts.
- **Why every line lies outside the parts.** The view cannot tell a project without a code registry from one whose registry maps none of the changed files, so its statement says "no changed file is mapped to one". Expected: `ProjectUsage.registry: bool` to say "the project has no code registry" exactly.
- **A worker in a fixture.** `fixture.usage` stores a session's `worker` as given, but `usage.read` sets it again from the service's own worker terminals, so a page check cannot show "N of them workers in a pane" with N above zero. Expected: `FixtureUsage` sessions keep `worker`, or a fixture worker terminal.

## Seam

- `ui/src/workspace/sidebar.tsx`: one row before "Projects" (and two imports).
- `ui/src/workspace/model.ts`, `main.tsx`: `'statistics'` beside `'later'` in the places a window can show (five one-line hunks), the bar's title and the page.
- `ui/src/workspace/project.tsx`: the switch's divider and key, `reader.review === 'statistics'`, and Esc from it.
- `ui/src/tokens.css`: `--t-rise`.
- `ui/package.json`: the reading's unit test in `npm run check`.
- `scripts/motion-pages.cjs`: `usage.read` goes to the real service when a page check has one (one line).
- `scripts/ci-pages.sh` (`workspace` lane) and `scripts/workflows-test.rb` (`both`): `statistics-check` in both engines.

## On his own figures

A service built from this branch (its debug build with the test fixtures, which never runs `claude` for its limits) on a throwaway data folder under `/private/tmp`, reading his home through `sandbox-exec` with every write under it denied, his project folders added as projects; both windows in Chromium and WebKit at device scale 2, 1440 by 900 and 390 wide. What the photographs showed and what changed for it:

- Claude Code and Antigravity had tokens and no limits in that service, and their columns were missing: every agent with tokens now has its column, saying "No limits read", unknown.
- His project has more parts with tokens than fit, most under one percent: the eight largest stand, the rest as one row.
- Over a day's span the hour names crowded "now": an hour is named only where its words have room, and now's time stands to the left of its line.
- A narrow flame block cut its words mid-letter: a block too narrow shows none.
- As expected: lines per part are all outside the parts (no code registry), said in the one statement; every plan write is tied by time, since no session of a throwaway service is a Tasktap session, so the stretches carry hollow ticks and the week says "0 tied to their session"; Now says no session runs.

No figure of his is written here.

## Proven by

- `ui/src/workspace/statistics-read.test.ts`: figures in words, meters with reset and time gone, absent and unknown windows, the provider's rows, the period and its stacks, part and line rows with the outside case, lanes (stretches, labels, waits, ties by time, what runs now reaching now, the axis), the flame.
- `scripts/statistics-check.cjs` (Chromium and WebKit, `workspace` lane): a service built with the test fixtures, given its figures through `fixture.usage` and two project folders with a plan and a hand-written git checkout. Every figure of both windows against the fixture's numbers (now, limits, days, legend, shares, sub-agents, the provider's rows, the week, parts against the service's split and summing to the project, lines, lanes with labels, waits, ticks and the hover card, the flame); the amber wait and still mark; the working marks and sheen; absent and unknown drawn as such; no money; the lanes moving when the clock does; every box's layout place measured on every frame while new figures arrive, with the bars rising and nothing moving off screen; the end state at once under reduced motion; the statement for lines outside the parts; no sideways scroll at 390 px in either window; no page error.

## Photographs

His figures, in `tapped-work/shots/statistics/` beside the worktrees (outside the repository): `<engine>-overview-<width>-<n>.png` and `<engine>-tapped-<width>-<n>.png` for Chromium and WebKit at 1440 and 390. The fixture's photographs come from `node scripts/statistics-check.cjs [--webkit] --pictures <dir>`; none is committed.

## Verification

On the state of this record, each on a fresh short `RUNNER_TEMP` with `CI=true`, one after another:

| Command | Exit | Time |
|---|---|---|
| `cd ui && npm run check && npm run build` (131 unit tests) | 0, 0 | under a minute |
| `for f in scripts/*.cjs; do node --check "$f"; done` | 0 | seconds |
| `ruby scripts/workflows-test.rb` | 0 | seconds |
| `scripts/ci-pages.sh workspace-pages` | 0 | 11 min 23 s |
| `scripts/ci-pages.sh layout` | 0 | 8 min 44 s |
| `scripts/ci-pages.sh integration false` | 0 | 9 min 43 s |
| `scripts/ci-pages.sh integration true` | 0 | 11 min 7 s |
| `scripts/ci-pages.sh behavior` | 0 | 23 s |

No Rust changed, so the core's own checks were not run for this package. A first run of `integration false` failed in `surface-shots.cjs`: the Statistics row carried `row saved` beside For later, which that script and `align-check.cjs` find as the one `.row.saved`; the row became a kind of its own and every group above ran again on that state.
