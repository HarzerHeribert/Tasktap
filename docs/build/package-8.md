## Built

Home shows questions, pictures and proposals awaiting review, and results that need a decision across open projects. The notch and sidebar use the same needs count. A review opens its exact Project entry. Each project card shows its current state. For later keeps the full list of saved thoughts, and each thought can be sent directly to a project. The Home Composer starts with the last project visited.

Numbers shows distinct waiting agents and the usage each reporting tool supplied. The user guide covers these actions, units and reporting periods.

## Learned

| Agent | What reaches Home |
| --- | --- |
| Codex | Its stop hook names a transcript with session tokens and provider quota windows. The installed client reported tokens and a five-hour window at 12.5% through the loopback model. The transcript fixture also covers a weekly window at 0%. |
| Claude Code | Its stop transcript gives tokens for the last request, including cache reads and writes. The installed client reported these in a temporary home. Claude exposes subscription percentages separately to its configured status line. Tasktap’s stop hook receives no subscription allowance. [Claude Code status line](https://code.claude.com/docs/en/statusline) |
| Antigravity | Its recorded state contains named quota buckets, remaining fractions, reset times, and cumulative input and output tokens. Home converts the remaining fraction into percentage used. |
| OpenCode, Pi, Qwen Code | OpenCode reports step tokens, Pi supplies the last assistant request’s total, and Qwen reports the last input count. These events supply no plan limit. Qwen’s context limit describes how much fits into a conversation. |
| Cursor | Its recorded stop payload gives input and output tokens for the generation. The adapter can decode the reading. Cursor is still outside the normal picker on this branch. |
| Copilot CLI, Droid, Crush, Goose, Aider and custom commands | Their Tasktap adapters and available recordings supply no measured plan usage. Home omits their usage rows. |

## Turned

- A waiting agent is a distinct live session with an open agent question in an open project. Two questions from one session count once in Numbers and twice in Needs you.
- Added two calls beside the existing contract. The paged device call `home.needs` reads one project’s review list. The authenticated `session.usage` call accepts the existing `PlanUsage` shape for the reporting session’s own agent. The project watcher wakes both surfaces when its list changes. A pinned question appears once with its existing answer controls.
- This machine keeps the latest reading for each agent and reporting period. A missing allowance stays unknown, an explicit zero stays visible, and a quota expires at its reported reset. Local model token readings have a separate label. Home uses the reports attached to the run and leaves the person’s configured Claude status line in place.
- The last project is the last open folder visited, including a project in its own window. Closing that folder returns the Home chip to For later. The first live question keeps its keyboard answers. Other needs open on selection.

## Waits

- A paid-account comparison remains unverified. In a disposable signed-in Codex or Antigravity home, start a Tasktap run, finish a turn, and compare the named period, percentage and reset in Home with the provider’s usage view. For OpenCode, Pi and Qwen, finish a turn from the picker in a disposable signed-in home and compare the displayed tokens with the emitted step, assistant request or stop payload. Cursor’s equivalent trial also needs its picker integration.
- Package 9 can verify result totals after joining package 6. Return two packages, record a picture match, keep one result and discard the other, then compare Home’s three counters with those decisions.

The site checker found that its published app pictures predate this build. Package 9 owns the picture refresh after the wave joins.

## Stand-ins

- `core/src/home.rs` returns zero for matched, kept and discarded results. Package 9 replaces those three values with queries against package 6’s result records. Existing thought results already open from Home and the notch.

## Done when

1. **Home shows what needs the person across every project — holds.** `cargo test --test home_numbers --locked` in `core/` covers independent projects, a picture in an existing plan, and a question added and removed on disk while the Project tab stays closed. `node scripts/home-shots.cjs /tmp/tasktap-home` and the same command with `--engine webkit` check the shared count, cross-project rows, exact review links and last-project chip.
2. **A thought in For later is sent to a project from there — holds.** Both browser engines selected a saved thought and sent it to a folder beyond the nine digit shortcuts. The core test verified that the original multiline text reached the selected project, started one run and could not be dispatched twice.
3. **Usage shows for each agent that reports it — holds for the tested reporting paths.** The core tests replay the six picker adapters that supply readings, exercise the Cursor decoder, and check restarts, duplicate reports, session ownership and reset expiry. Both browser engines displayed an explicit zero quota and a token count with an unknown limit. The opt-in `native_clients_enforce_the_project_hook_and_an_outside_session_has_none` test additionally verified installed Claude Code and Codex with temporary homes and a loopback provider.

**Build verification.** Rust formatting and Clippy passed. The full Rust workspace suite passed 502 tests with 22 normally ignored. The native-client test passed separately. The window type check, 85 UI tests and production build passed. Browser checks covered alignment, type, wording, startup, returning Home, earlier-core compatibility, the Composer, Project navigation and closing terminals. The site and user guide passed their page checks. One run timed out when the product-page animation covered its Windows Copy button. The same check passed on retry.

The work is committed locally on `build/p8`. The working tree is clean and both Rust target directories have been removed.
