# Many views, package S: what the statistics views need from the service

The two statistics windows of the proposal (across projects, and inside one project) draw from one call, `usage.read`. This package gives that call what the mocked windows draw and the service lacked. It builds no view. The code is `core/src/usage/stats.rs` (joins, waits, lines, the live sessions, the project view, the background reading of plan, record and git), `core/src/usage/limits.rs` (Claude Code's own reading of the week), `core/src/usage.rs` (the call), the tables `usage_waits`, `usage_commits` and `usage_heads` at the end of `core/src/store.rs`, and the types in `core/proto/src/usage.rs`. `docs/build/usage-service.md` still describes the tokens and limits underneath.

## Built

1. **The parts each turn wrote to.** Every turn (`UsageTurn`) carries `writes`: each line of the writer's agent in the project's record made while the turn was under way, with its time, the part of the entry written and how it was tied (`joined`). A line that names its session (written from a Tasktap terminal) joins that session's turn under way at its time: the record's session gives Tasktap's session, whose `resume` is the agent's own session id, whose turns the service has read. A line that names neither session nor terminal (an outside agent, `--as`) joins only when exactly one session of that agent in the project was in a turn then; otherwise it joins nothing. Within a session the turn of its own thread comes first; a sub-agent's turn takes a write made while its own thread was in none (a sub-agent left working in the background). A turn's span is its first and last counted record, plus 30 seconds. Claude Code's sub-agents write the parent's prompt id in their own files, so a sub-agent's turn that wrote nothing itself goes with the turn whose prompt it answers; where an agent does not (Codex threads), it goes with the turn of the same session under way when it began, as an estimate. Tokens by part count each 15-minute row of a turn that lies in the period, as the period's shares do, so the parts add up to the project's tokens. The project's `parts` give per part the tokens of the period's turns, a turn's sub-agents included, split by the turn's writes, with the estimated share, the writes and the turns; turns that wrote to no part make the last row. `writes` says how many of the record's agent lines in the period were tied to a turn by session and by time.
2. **When each wait on the person began and ended.** Every commit passes `usage::stats::observe` (from `effects::published`): a question of a session that opens (an agent's question or a permission, `QuestionSource`) begins a wait at that moment, one that is answered, withdrawn or deleted ends it. A question reopened after its end begins a new wait. The waits are kept 31 days (`usage_waits`), and each day session in `usage.read` carries its `waits` on that day, on the agent's own session id.
3. **Lines added and removed per part.** In the background pass, for each open project that is a git checkout, the service asks git for the head (`git rev-parse`, once per pass of five minutes) and, only when it moved, for the numbers of the commits it has not read (`git log --numstat -z HEAD ^<kept head>` within 31 days; all again when the kept head is no longer in the history). Commits are kept by hash (`usage_commits`), so a restart reads none again. Git runs with `GIT_OPTIONAL_LOCKS=0`, without the variables of a git the service was started under, and never per turn. At a read, each file of the period's commits goes to its part through the project's code registry (`.tasktap/project/code.json`: the file's own mapping, the deepest mapped folder, or the one element all its mapped declarations share) and the plan (the element's part). A commit is attributed to a session only when its co-author lines name exactly one agent and exactly one session of that agent in the project was in a turn at its time. Package worktrees not yet kept (building or returned) add their worktree's lines as last measured, with the package's part and its worker's session. A binary file counts no lines.
4. **Claude Code's own reading of the week.** The `get_usage` answer the service already asks for is read further, by field name, unknown fields ignored: `rate_limits.seven_day_breakdown` (share of the weekly window per surface, with the provider's names, and when the window began), `rate_limits.weekly_scoped_shares` (each model's share of the weekly allowance, taken and allowed, named by the limit it points at), and `behaviors.day` and `.week` (requests, sessions, habits with their share and count, advice with the provider's own short titles, and the shares of sub-agent kinds, skills, plugins and tool servers). It is `AgentLimits.provider`, all of it the provider's figures and words. The fix the answer offers as a prompt for an agent is not read.
5. **Now, across projects.** `now` lists every live session of Tasktap's: agent, the agent's own session id once known, project, terminal, state (`starting`, `working`, `waiting` while a question or permission is open, `prompt` at its prompt), what its live marks say it does (verb, place, the place's part and name in the plan), since when (its wait's start; when the service saw it start working or reach its prompt; for a session at its prompt the service did not see change, its last turn's end), its tokens with sub-agents as of its last turn read and when that turn ended, and whether it is a worker in a pane. A live mark that appears or goes is a notice (`glance.usage`), deferred so that it never publishes inside another publication.
6. **Shares per project.** `projects` gives each project's tokens, sub-agents' part and sessions over the period, the largest first, and one row without a project for the sessions whose folder is in none.
7. **One call.** `usage.read` takes `project`, `from` and `to`. Without a project it is the overview; with one, `sessions` are that project's only and `project` holds its view: parts, write coverage, lines, package runs and where each session's tokens went (its own thread and each sub-agent, the largest first). The notice is `glance.usage`, which now also follows waits, live sessions' states, live marks and the background reading of plans, records and git when it changed what a view draws. The protocol is blessed: `protocol.ts`, `call-usage.read.json` and `reply-usage.read.json`.

A page check gives the service its figures with `fixture.usage` (only a core built with its test fixtures answers): sessions with their turns (stored as a reading would; a session's `worker` stands as given, where a real session's is set from the service's own worker terminals), limits, waits, record lines, commits (a file may name its part in place of the registry) and live sessions given as they are. Everything else runs as with real files.

## The call, for the view package

```ts
usage.read(args: {
  day?: "YYYY-MM-DD",          // the day whose sessions and lanes to give; today when absent
  zone: number,                // minutes east of UTC
  refresh: boolean,            // read limits, files, plans and git again now
  project?: ProjectId,         // narrows `sessions` and adds `project`
  from?: "YYYY-MM-DD", to?: "YYYY-MM-DD",  // the period, inclusive, within the last 30 days; the seven days to today when absent
}) → {
  read, reading, sources, limits,      // as before; limits[i].provider is Claude Code's reading of the week;
                                       // sources[i].sub_agents: Known (unknown where the agent reports none) and
                                       // sources[i].short: bool (its own count can run short of what it used)
  days,                                // 30 days by day, agent, model, project
  sessions: UsageSession[],            // the day's; each turn with writes[], each session with waits[] and worker
  period: { from, to },
  now: UsageNow[],
  projects: UsageShare[],
  project: ProjectUsage | null,
}
```

What each window draws, and from where:

| Mock | Field |
|---|---|
| Now: mark, agent, project, words, since, tokens | `now[]`: `agent`, `project`, `state`, `doing[0].word` with `doing[0].name`, `since`, `tokens` |
| Limits | `limits[]` as before; absent windows say `absent` |
| The Claude plan's own reading of the week | `limits[claude].provider`: `week.requests`, `week.sessions`, `week.advice[].title`, `surfaces[]` (100 % from Claude Code) |
| Tokens per day | `days[]` |
| Which project took what, in no project | `projects[]`, `project: null` for in no project |
| Sub-agents' part of the week | `projects[].sub_agents` or `days[].sub_agents` |
| This week in a project: tokens, sessions, workers, sub-agents | `projects[]` row of the project; `project.sessions[]` with `worker` and `more_sessions` |
| Tokens by part, no part written | `project.parts[]`, the row without `part` last |
| Lines per part, package under way, from its package | `project.lines[]` (`from: commits` or `package`), `project.runs[]` |
| Who did what today: lanes, blocks named by part, ticks, waits | `sessions[]` of `day`: `turns[].time/end`, `turns[].writes[].part` and `.time`, `waits[]` |
| The hover: 11:40 to 14:02, tokens, plan writes, built at | a turn's span and tokens, its `writes.length`; `project.runs[].last` |
| Where one session went | `project.sessions[]`: `main`, `sub_agents[]` |

The blessed example, `core/proto/samples/reply-usage.read.json`, abridged to what is new:

```json
{
  "period": { "from": "2026-11-25", "to": "2026-12-01" },
  "now": [{ "session": "…06", "agent": "claude", "agent_session": "0c9e", "project": "…02", "terminal": "…05",
            "state": "working", "since": 1794873600270, "tokens": 954, "tokens_at": 1794873600300, "worker": false,
            "doing": [{ "word": "writing", "at": "part/core", "part": "part/core", "name": "Core", "since": 1794873600280 }] }],
  "projects": [{ "project": "…02", "tokens": { "total": 954, "…": "…" }, "sub_agents": { "total": 0 }, "sessions": 1 }],
  "sessions": [{ "agent": "claude", "session": "0c9e", "worker": false,
                 "waits": [{ "start": 1794873600200, "end": 1794873600250, "source": "permission" }],
                 "turns": [{ "time": 1794873600100, "end": 1794873600300, "sub_agent": false,
                             "writes": [{ "time": 1794873600150, "part": "part/core", "joined": "session" }] }] }],
  "project": {
    "project": "…02",
    "parts": [{ "part": "part/core", "name": "Core", "tokens": 954, "estimated": 0, "writes": 1, "turns": 1 },
              { "part": null, "name": null, "tokens": 0, "estimated": 0, "writes": 0, "turns": 0 }],
    "writes": { "writes": 1, "by_session": 1, "by_time": 0 },
    "lines": [{ "part": "part/core", "from": "commits", "package": null, "agent": "claude", "session": "0c9e",
                "joined": "time", "added": 120, "removed": 14, "files": 3, "commits": 2 }],
    "lines_known": "measured", "lines_note": null, "lines_read": 1794873600320,
    "runs": [{ "package": "package/timer", "part": "part/core", "thought": "…03", "state": "building", "agent": "codex",
               "session": "019a", "terminal": "…04", "started": 1794873600110, "last": 1794873600290,
               "tokens": 4000, "added": 40, "removed": 2, "files": 1 }],
    "sessions": [{ "agent": "claude", "session": "0c9e", "terminal": null, "worker": false,
                   "first": 1794873600100, "last": 1794873600300,
                   "tokens": { "total": 954 }, "main": { "total": 954 }, "sub_agents": [], "more_sub_agents": 0 }],
    "more_sessions": 0,
    "registry": true                  // the project has a code registry that maps something; false: no file of it is mapped to a part
  },
  "limits": [{ "agent": "claude", "provider": {
    "read": 1794873600350, "window_started": 1794873600010,
    "surfaces": [{ "key": "claude_code", "name": "Claude Code", "percent": 100.0, "percent_of_limit": 21.0 }],
    "models": [{ "name": "Fable", "used_percent_of_weekly": 8.0, "allowance_percent_of_weekly": 50.0 }],
    "day": null,
    "week": { "requests": 9528, "sessions": 63,
              "habits": [{ "key": "subagent_heavy", "percent": 100.0, "count": 3 }],
              "advice": [{ "key": "long_context", "percent": 87.0, "title": "Start fresh when you switch tasks", "detail": "run /clear" }],
              "agents": [{ "name": "general-purpose", "percent": 74.0 }], "skills": [], "plugins": [], "mcp_servers": [] } } }]
}
```

`fixture.usage` (device, fixture builds only), as a page check sends it:

```json
{ "sessions": [UsageSession with turns], "limits": [AgentLimits],
  "waits": [{ "agent": "claude", "session": "0c9e", "start": 10, "end": null, "source": "question" }],
  "writes": [{ "project": "…02", "agent": "claude", "session": "0c9e", "time": 12, "place": "part/core" }],
  "commits": [{ "project": "…02", "time": 14, "agent": "claude",
                "files": [{ "path": "core/src/a.rs", "part": "part/core", "added": 3, "removed": 1 }] }],
  "now": [UsageNow] }
```

A fixture's turns are stored one row per turn; a fixture sub-agent turn goes with its session's turn by time, so its tokens count as estimated. Waits, writes and commits accumulate; `now` rows come after the live sessions.

## Measured, estimated, unknown

- Measured: every token counter as before; a write's time and part (the record's line and the plan); a wait's start and end (the service saw the question open and close); lines added and removed (git's own numbers, a worktree's measured diff); the provider's figures, as the provider's.
- Measured by its link, estimated by its split: a part's `tokens` is measured where a turn wrote to that one part and its sub-agents name its prompt; `estimated` holds the share from turns that wrote to several parts (split by writes) and from sub-agents tied by time.
- A tie by time (`joined: "time"`) is certain in the sense stated above (one candidate), not a guess among several; a line with several candidates stays untied.
- Unknown: a write no turn takes (counted in `writes.writes`, not in `by_session` or `by_time`); lines of a file no part holds (`part: null`); a commit's session where it names no agent or several, or where no or several sessions of it were in a turn (`session: null`); lines when the folder is no git checkout or git cannot be asked (`lines_known: "unknown"` with `lines_note`); `since` of a session whose change the service did not see; `tokens` of a live session before its first turn was read.
- No money figure is added. `agent_cost_usd` stays Claude Code's own estimate where it was.

## Turned

- One call, not a sibling: the overview and the project view share the turns read for `days`, so narrowing to a project costs one more filter and join, and a view listens to one notice.
- A part's tokens follow its writes, split evenly per write, because the record says where a turn wrote and nothing says how much of its thinking went where; the split is labelled estimated.
- Record lines of a run's end (`tool: Run`) and of writers without an agent (`you`, `helper`, `outside`, `external`) are no agent's plan writes and are not counted.
- A part no longer in the plan keeps its row after the plan's parts, named where the plan still knows the key.
- `since` for a session at its prompt falls back to its last turn's end, which the agent's own file records; for a working session it is only what the service saw, else absent.
- The package runs are the plan's runs of the period (created before its end, changed after its start); their lines show while not yet kept, since a kept run's lines are in its commits.
- The background reading only notifies when what a view draws changed (parts, entries, record lines, git's lines, or why lines are unknown), so a view is not woken every five minutes for nothing.

## Waits

- The views are not built (package after this one).
- The record's own `when` is the system's clock; in a test with the fixture clock held elsewhere, a write and a turn must be made on the same clock (the test reads the line's time back).
- Codex threads name no parent prompt; their tokens go with their session's turn by time, as estimated. Antigravity and Copilot report no sub-agents.
- A write by an agent whose session works outside the project's folder (a worker in a copy of the project started outside Tasktap) is tied to no turn: its session is not the project's, and the line names no session.
- An entry removed from the plan no longer tells its part; its writes count toward no part (`part: null`) unless the key itself is a part's.
- The figures against the owner's real data were checked outside the repository; they are in the hand-back, not here.

## Seam

- `core/src/store.rs`: one migration appended after `SCHEMA_USAGE` (`SCHEMA_USAGE_STATS`, `CREATE … IF NOT EXISTS`). A package that also appends a migration must keep both entries in one order at the join.
- `core/proto/tests/wire.rs`: `Name::ALL.len()` is 126 and devices' calls 86 with `fixture.usage`; a package that adds a call adds to both.
- `core/proto/tests/project/wire.rs`: only the `usage.read` example changed.
- `core/src/effects.rs` (`published` calls `usage::stats::observe`), `core/src/live.rs` (`marks` for the live sessions, and `usage::touched` where a mark appears or goes), `core/src/registry.rs` (`Owners`: the registry asked which element holds a file), `core/src/calls.rs` (`fixture.usage`), `docs/core-design.md` (the row of `usage.read`): small hunks, outside the usage files.
- `core/tests/packages.rs`: one test appended at the end.

## Done when

1. `core/tests/usage_stats.rs` `a_turn_is_named_by_the_part_it_wrote_and_a_wait_by_when_it_began_and_ended` (a write from a session's terminal joins its turn; the sub-agent's tokens go with it; part tokens and coverage); `usage::stats::tests::a_write_joins_the_turn_of_its_session_and_an_unnamed_one_only_when_one_session_ran`.
2. The same service test: the wait's start and end, `now` waiting since the question, the notice on a wait.
3. `lines_per_part_come_from_git_through_the_registry_and_a_commit_names_its_session` (registry folder mapping, unmapped file, a person's commit without session); `core/tests/packages.rs` `statistics_name_each_run_by_its_part_and_count_the_lines_git_counts` (a run's part, and the commits' lines equal `git log --numstat`); `usage::stats::tests::git_log_reads_as_commits_with_their_files_and_one_agent`.
4. `usage::limits::tests::the_providers_reading_of_the_week_passes_through_by_field_name`, on the real answer's shape with an unknown field and the fix prompt left unread.
5. The first service test: `now` with state, since, the live mark's verb, place, part and name, tokens and the agent's session; the notice on a live mark.
6. The first and third service tests: `projects` with the project's row and the row in no project.
7. `samples_match_byte_for_byte` and `protocol.ts` blessed; `a_page_check_gives_the_service_turns_waits_writes_lines_and_live_sessions` for `fixture.usage`.
