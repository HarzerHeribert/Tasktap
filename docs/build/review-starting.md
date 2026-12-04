# Review of 3 December 2026 — starting

**Done.** An agent started or adopted without a task text now stays in `starting` only until its process runs in the terminal, and then waits at its prompt in the existing quiet `idle` state (still maker mark, no motion, quiet tone) until its first turn begins.

## Proven cause (Codex end to end)

1. **Shim adoption (`core/src/roles/shim.rs`, `core/src/shim.rs`, `core/src/state.rs`):** When a person types `codex` in a Align52 shell or starts Codex via “New session” without a custom `agent_commands` entry or local model (`ui/src/workspace/deck.tsx:startAgent`), the shim calls `session.adopt` before running the agent probe and spawning the child process. `Machine::adopt` (`core/src/state.rs`) inserts the session with `state: SessionState::Starting`, `thought_id: None`, `turn: 0`. Once `sys::Tree::attached(&mut run)` spawned `codex`, the shim sent nothing else to the core until exit.
2. **Direct launch without a task text (`core/src/state.rs`, `core/src/launch.rs`, `core/src/effects.rs`):** When “New session” starts an agent with a configured `agent_commands` entry, a local model, or no shell observer, `startAgent` calls `thought.capture` with `text: ""`. `Machine::launch` created the session with `state: SessionState::Starting` and an empty `Thought` in `Phase::Working`. When `launch::start` spawned the process and reported `Event::Launched`, `Machine::launched` recorded only `terminal_id` and left `state: SessionState::Starting` and the empty thought in `Phase::Working`.
3. **Codex hook timing (`core/src/agents/codex.rs`, `docs/core-design.md`):** Although `Codex` attaches `SessionStart` (mapped to `Event::Ready`) and trusts all seven hooks through `codex app-server` (`hooks/list`), Codex itself does **not** fire `SessionStart` on startup—it fires `SessionStart` together with `UserPromptSubmit` (`Event::TurnStarted`) only when the first prompt is submitted (verified against `docs/core-design.md` and an isolated unsigned-in probe of `codex-cli 0.173.0`).
4. **What the window drew (`ui/src/workspace/model.ts`, `ui/src/ui.tsx`, `ui/src/parts.css`):** `cue(id)` maps both `s.state === 'working'` and `s.state === 'starting'` to `{ s: 'working', words: s.state === 'starting' ? 'Starting' : 'Working' }`. `Seat` passes `working={s === 'working'}` to `Glyph`, which renders `<Turning>` (`svg.amark.craft-sign[data-working]`). Until a first prompt arrived (`UserPromptSubmit` → `Working`, then `Stop` → `Idle`), Codex stayed in `Starting` and its mark spun continuously.

## Registered agents: startup reporting

| Agent (`id`) | Shim / `shell_observer` | Reports a start of its own before first prompt? | First event heard | State before first event (before this fix) |
| --- | --- | --- | --- | --- |
| Claude Code (`claude`) | Yes | Yes (in a trusted folder; untrusted waits on `prompts()` until trusted) | `SessionStart` → `Event::Ready` | `Starting` |
| Codex (`codex`) | Yes | **No** (silent at startup; fires `SessionStart` only with the first prompt) | `SessionStart` → `Event::Ready`, immediately followed by `UserPromptSubmit` → `Event::TurnStarted` on first prompt | `Starting` (stuck until first prompt) |
| Cursor (`cursor-agent`) | Yes | Partial (`sessionStart` on a new chat; **no** on a resumed chat; unverified live signed in) | `sessionStart` → `Event::Ready` (new) / `beforeSubmitPrompt` → `Event::TurnStarted` (resumed) | `Starting` |
| Antigravity (`agy`) | Yes | Yes (title script emits `authenticating`/`initializing` ignored, then `idle` without conversation) | `agent_state: "idle"` (no `conversation_id`) → `Event::Ready` | `Starting` |
| Pi (`pi`) | Yes | Yes when signed in (`signed: true`; unsigned stays silent so `prompts()` catches login) | `session_start` (`signed: true`) → `Event::Ready` | `Starting` |
| OpenCode (`opencode`) | Yes | Yes (`plugin/tui.js` sends `{ type: "ready" }` immediately in `setup`) | `{ type: "ready" }` → `Event::Ready` | `Starting` |
| Qwen Code (`qwen`) | No | Yes (`SessionStart`; launched with `--prompt-interactive`) | `SessionStart` → `Event::Ready` | `Starting` |
| Goose (`goose`) | No | Yes (one-task `goose run --text=`) | `SessionStart` → `Event::Ready` | `Starting` |
| Crush (`crush`) | No | Yes (one-task `crush run`) | `SessionStart` → `Event::Ready` | `Starting` |
| Droid (`droid`) | No | Yes (one-task `droid exec`) | `SessionStart` → `Event::Ready` | `Starting` |
| Copilot (`copilot`) | Yes | Yes (once folder is trusted; new and resumed) | `sessionStart` → `Event::Ready` | `Starting` |
| Aider (`aider`) | No | **No** (`caps().events == false`, one-task `--message=`) | None (process `Exited` only) | `Starting` until exit |
| User-added (`own-*`, `plain::Plain`) | No | **No** (`caps().events == false`, one-task `{prompt}`) | None (process `Exited` only) | `Starting` until exit |

## Repair

1. **Shim adoption (`core/src/agents/rules.rs`, `core/src/roles/shim.rs`):**
   - Added `Rules::has_prompt(&self, args)` to tell bare/flag-only invocations (including `codex resume [<id>]`, `claude -c`, `claude --resume <id>`, etc.) apart from invocations that already carry a task prompt (positional prompt, `-- <prompt>`, or `-i`/`--prompt-interactive`/`--interactive`/`--prompt`).
   - Immediately after `sys::Tree::attached(&mut run)` spawns the child process, if `!rules.has_prompt(&combined_words)`, the shim sends `Event::Ready` on its adopting connection so the session moves from `Starting` to `Idle` as soon as the process runs. Starts with a prompt stay `Starting` until the agent reports its turn.
2. **Direct launch without a task text (`core/src/state.rs`):**
   - Added `empty_task(t)` (`t.text.trim().is_empty() && t.strokes.is_empty() && t.brief.is_none()`).
   - `Machine::launch` skips writing a `"started"` run-record entry for empty-task session launches.
   - `Machine::launched` transitions `Starting → Idle` and clears `s.thought_id = None` once the terminal process has started for an empty-task launch, marking the empty launcher thought `Done` + `read: true` (keeping `t.session_id` so `awaitAgentTab` still places and focuses the tab while preventing empty launcher thoughts from showing as active work, failing on early exit, or being bound instead of the person’s first typed prompt).
   - Sessions launched **with** a task text are unchanged (`Starting` until the agent reports).
   - Allowed `Event::Ready` and `Event::Shown` while `SessionState::Idle` when `turn == 0 && thought_id.is_none()` (and closed any turn-0 `Shown` questions in `start_turn` when `turn == 0`), so an agent that reports its own `SessionStart` after the process starts still saves its `resume` handle and closes any terminal trust/sign-in prompt.
   - Early exit before any report continues to end the session and clear `Terminal.agent` (`Machine::end` for adopted sessions, `shell_after` for direct launches), returning the tab to the plain-shell sign `>_`.
3. **Session details (`ui/src/workspace/session.tsx`):**
   - Filtered empty launch-only thoughts (`!t.text.trim() && !t.strokes.length`) out of the rendered turns list while still reading worktree/change metadata from `sessionThoughts`, so an empty-task managed launch shows `0 turns` and no blank turn row.

## Every place that shows a session's state

| Place | File | Waiting at prompt right after start (`SessionState::Idle`) | After first turn begins (`SessionState::Working`) |
| --- | --- | --- | --- |
| Terminal tab | `ui/src/workspace/deck.tsx` (`Tab`, `Seat`) | Still agent mark (`data-s="ended"`, no `data-working`), tab title `Codex`, tooltip `Codex\nWaiting for a prompt` | Turning agent mark (`data-s="working"`, `svg.amark[data-working]`), first words of prompt (`hello`), tooltip `hello\nWorking` |
| Sidebar row | `ui/src/workspace/sidebar.tsx` (`Session`, `Told`, `Seat`) | Still agent mark, quiet tone (`data-s="ended"`), `Codex` over plain `Waiting for a prompt` (no shimmer, no clock), sorted below working rows | Turning agent mark (`data-s="working"`), bright `hello` over shimmering `Working` with elapsed clock |
| Session details sheet | `ui/src/workspace/session.tsx` (`SessionSheet`) | Still quiet ring (`<Mark s="ended" />`) + `Waiting for a prompt`, `0 turns`, no blank turn row | Moving work mark + `Working`, `1 turn`, active turn row with activity line |
| Bottom status rail | `ui/src/workspace/main.tsx` (`Rail`) | Still ring + `Nothing running` (idle session not counted as working) | Nine-dot work mark + `1 working` |
| Statistics → Now | `core/src/usage/stats.rs`, `ui/src/workspace/statistics-read.ts`, `ui/src/workspace/statistics.tsx` | `NowState::Prompt`: still `<Glyph>`, plain `Codex is at its prompt` (no shimmer) | `NowState::Working`: `<WorkSign>`, shimmering `Codex is working` (or active part verb) |
| Window / menu-bar motion | `ui/src/motion/state.ts` (`motionState`) | `idle` | `working` |
| Composer agent ring | `ui/src/rings.tsx`, `ui/src/way.ts` (`ring`) | Quiet (not counted as working) | Turning ring with working count |

## Photographs

Captured at device scale 2 in both Chromium and WebKit against the built UI and real fixture service (`core/target/debug/align52`) with a stand-in `codex` binary (passing `codex app-server` `hooks/list` and staying silent until the first prompt) on a disposable copy of the review plan, in `../shots/review-1203/built/starting/`:

- `after-start-chromium.png`, `after-start-webkit.png`, `pane-after-start-chromium.png`, `pane-after-start-webkit.png`: Codex adopted and waiting at its prompt — still Codex mark on tab and sidebar, quiet `Waiting for a prompt`, `Nothing running` in rail.
- `details-after-start-chromium.png`, `details-after-start-webkit.png`: Session details right after start — still quiet mark, `Waiting for a prompt`, `0 turns`.
- `first-turn-chromium.png`, `first-turn-webkit.png`, `pane-first-turn-chromium.png`, `pane-first-turn-webkit.png`: After `"hello"` arrives — turning Codex mark on tab and sidebar, `hello` + shimmering `Working`, `1 working` in rail.

Both engines match in sizing, alignment, spacing, and colours.

## Verification

| Command | Result | Exit |
| --- | --- | ---: |
| `cargo fmt --manifest-path core/Cargo.toml --all --check` | clean | 0 |
| `cargo clippy --manifest-path core/Cargo.toml --offline --features fixtures --lib --test state --test launch --test roles --test typed_agy --test terminals -j 4 -- -D warnings` | clean | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml --features fixtures --lib -j 4` | 130 passed, 0 failed | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml --features fixtures --test roles --test typed_agy --test terminals -j 4` | 62 passed, 0 failed, 1 ignored (`event_start_to_exit`) | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml --features fixtures --test state -j 4` | 56 passed, 0 failed (including exhaustive state sweep and new `empty_task_launch_becomes_idle_when_launched_and_works_on_first_turn`) | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml --features fixtures --test launch -j 4` | 21 passed (including new `silent_at_start_agent_leaves_starting_when_running_and_works_on_first_prompt`), 1 pre-existing failure (see below) | 101 |
| `cargo build --manifest-path core/Cargo.toml --offline --features fixtures --bin align52 -j 4` | built | 0 |
| `cd ui && npm run check && npm test && npm run build` | clean; 141 UI tests passed; built `ui/dist` | 0 |
| `node --check scripts/popup-check.cjs` | clean | 0 |
| `ruby scripts/workflows-test.rb` | 13 runs, 409 assertions, 0 failures | 0 |
| `node scripts/popup-check.cjs` (Chromium) | passed | 0 |
| `node scripts/popup-check.cjs --webkit` (WebKit) | passed | 0 |

Deleted `core/target` and `host/target` in the worktree. `df -h /System/Volumes/Data` reported **926 GiB total, 833 GiB used, 58 GiB available, 94% capacity**.

## Files touched

- `core/src/agents/rules.rs`
- `core/src/roles/shim.rs`
- `core/src/state.rs`
- `core/tests/state.rs`
- `core/tests/launch.rs`
- `ui/src/workspace/session.tsx`
- `scripts/popup-check.cjs` (only check script touched: 5-line assertion hunk in `tabMarkChecks`)
- `docs/build/review-starting.md` (new)

## Broken outside this package & what could not be verified without the owner's real Codex

- **Pre-existing failure in `core/tests/launch.rs` (`a_follow_up_to_an_agent_adopted_in_a_shell_is_typed_while_its_shim_holds_it`):** `PICTURE_INSTRUCTION` in `core/src/plan_runs.rs` (grown to 1,192 bytes on a single line in commit `2a764f72`) exceeds macOS's 1,024-byte canonical-mode PTY buffer (`MAX_CANON`), causing BEL overflow and dropping the trailing `"and the tests"` when `launch::deliver` pastes the adopted brief into canonical-mode `fixture-agent`. Left untouched as outside this package.
- **Not verified without the owner's signed-in Codex:** A live signed-in Codex session against the owner's account was not run (only an isolated unsigned-in probe of `codex-cli 0.173.0` confirming `hooks/list` and silence at startup, plus the full stand-in `codex` shim + `app-server` probe + `SessionStart`/`UserPromptSubmit` hook flow). Live signed-in Codex resume-handle persistence across `SessionStart` → `UserPromptSubmit` → `Stop` should be observed on the next installed build.

Model attribution: Google Antigravity (Gemini).
