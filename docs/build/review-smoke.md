# Review of 4 December 2026 — smoke

Brought `host/scripts/smoke.sh` (and `host/scripts/smoke.ps1` by reading) in line with Align52 on `build/same-page` (`242d79f1`), and repaired a real shell-observer mismatch for the fixture agent in `core/src/agents/checks.rs` and `ui/src/workspace/deck.tsx`.

## Product files changed

- `core/src/agents/checks.rs`: `found()` checked `rules::named(agent.program().as_ref())` to set `AgentHealth.shell_observer`, which returned `false` for `fixture` because its `program()` is `fixture-agent` while its shim in `rules::RULES` (`rules::shimmed()`) is named `fixture` (`agent.id()`). Updated to check `rules::named(agent.program().as_ref()).is_some() || rules::named(agent.id().as_ref()).is_some()`. All real built-in shimmed agents have `id() == program()`, so their behavior is unchanged; `fixture` now accurately reports `shell_observer: Some(true)` and exercises the shell-observer adoption path.
- `ui/src/workspace/deck.tsx`: `startAgent()` typed `health?.program || agent` into a shell-observed terminal, which for `fixture` would invoke `fixture-agent` instead of its `fixture` shim. Updated to `type: !managed ? agent : health?.program || agent` (unchanged for all real shimmed agents where `agent === health.program`, and preserves `health.program` for non-shimmed/own agents in `LOOSE`).

## Formerly failing promises (all 49 from GitHub run `144834562391`)

Categories: **(a)** removed on purpose, **(b)** step updated to the product (or follower of an earlier failed step), **(c)** real product fault repaired.

| # | Formerly failing promise | Kind | Cause and action |
| ---: | --- | :---: | --- |
| 1 | `the agent control` | b | `new_task()` called raw `plan.read` on the page's connection, replacing `PlanReader`'s active watch with `Code::Gone` so the newly written `purpose` never reached `ProjectPage` and `.project-composer` never mounted; line 360 also called removed `save_for_later`. Updated `new_task()` to open the Project tab, wait for `__ws.planFor(p).page`, and write `purpose` via `ownWrite('plan.write', ...)` without raw `plan.read`; removed `save_for_later`; added assertion that no `.cap-weight` control exists. |
| 2 | `the agent control opens its list` | b | Follower of #1 (`.project-composer` unmounted). Passes once `new_task()` mounts the project composer. |
| 3 | `Tab through the Composer's foot` | b | Follower of #1 plus product update: `.project-composer` omits `#dest-chip` on its own project and hides `.mic` once text is typed (showing `.key` instead). Updated to verify `tabkey` reaches `capture-input mic` when empty and `capture-input key` with text. |
| 4 | `the composer can save a note for later` | a | For later and saving notes for later were removed in `5b86f6ec` (`later`). Removed step. |
| 5 | `an unassigned thought is saved` | a | Removed in `5b86f6ec` (`later`). Removed step. |
| 6 | `For later lists the saved thought` | a | Removed in `5b86f6ec` (`later`). Removed step. |
| 7 | `the project composer opened` (second saved note) | a | Used only to save a second note (`Interval bell`) for later (`5b86f6ec`). Removed step. |
| 8 | `save for later` | a | Removed in `5b86f6ec` (`later`). Removed step. |
| 9 | `the second saved thought is dropped` | a | Removed in `5b86f6ec` (`later`). Removed step. |
| 10 | `the saved thought opens its actions` | a | Removed in `5b86f6ec` (`later`). Removed step. |
| 11 | `the send sheet` | a | Send sheet (`SendTo`) removed in `5b86f6ec` (`later`). Removed step. |
| 12 | `the saved thought starts` | a/b | Send-sheet path removed (`5b86f6ec`); starting `'Hello from the smoke'` moved to `Capture in a project` via `.project-composer`, and replaced the section with `New session menu, agent mark, waiting session and first prompt`. |
| 13 | `the Composer omits its current project` | b | Follower of #1 (`new_task()`). Passes directly once `new_task()` is fixed. |
| 14 | `the project Composer takes the keyboard` | b | Follower of #1 (`new_task()`). Passes directly. |
| 15 | `direct capture` | b | Follower of #1 (`new_task()`). Updated to capture `'Hello from the smoke'` directly into the project (working without a hold, status icon at rest) so subsequent sections drive that run without relying on removed For later. |
| 16 | `the agent's terminal opens` | b | Follower of #12/#15 (`'Hello from the smoke'` had not started). Passes unchanged. |
| 17 | `a prompt is open` (trust) | b | Follower of #16. Passes unchanged. |
| 18 | `the trust prompt shows in its pane` | b | Follower of #16. Passes unchanged. |
| 19 | `the answer keys on a terminal question` | b | Follower of #16 plus `__ws.show('later')` became a no-op when view `'later'` was removed (`5b86f6ec`). Updated to switch away to `'statistics'` before each `hotkey y/n/j`. |
| 20 | `a prompt is open` (question) | b | Follower of #16. Passes unchanged. |
| 21 | `the question shows in its pane` | b | Follower of #16. Passes unchanged. |
| 22 | `waiting terminal sign` | b | Follower of #16. Passes unchanged. |
| 23 | `affirm answers the question` | b | Follower of #16. Passes unchanged. |
| 24 | `a second question shows in the pane` | b | Follower of #16. Passes unchanged. |
| 25 | `the reply field listens` | b | Follower of #16. Passes unchanged. |
| 26 | `speech into a reply field` | b | Follower of #16. Passes unchanged. |
| 27 | `the strip's keys answer` | b | Follower of #16. Passes unchanged. |
| 28 | `a fixture terminal waits` | b | Follower of #16. Passes unchanged. |
| 29 | `waiting terminal status` | b | Follower of #16. Passes unchanged. |
| 30 | `answer from another app` | b | Follower of #16. Passes unchanged. |
| 31 | `the result reaches the window` | b | Follower of #16. Passes unchanged. |
| 32 | `the result opens in the workspace` | b | Follower of #16. Passes unchanged. |
| 33 | `an agent session` | c | `core/src/agents/checks.rs` marked `fixture` with `shell_observer: Some(false)` (checked `program()` `"fixture-agent"` instead of also `id()` `"fixture"`), so `startAgent` took the managed `thought.capture` path instead of adopting via the `fixture` shim; `ui/src/workspace/deck.tsx` also passed `health.program` instead of `agent` for shell-observed starts. Repaired both files; step kept unchanged and passes. |
| 34 | `finished-task search` | a | Cross-project finished-task search (`#find-thought` on For later) was removed in `5b86f6ec` (`later`) with no replacement. Removed step. |
| 35 | `the project task field` | b | Called removed `save_for_later` and checked `#dest-chip` / `"Save for later false"`. Updated to check `.project-composer #capture-input` height growth and `"Start false"` on `.cap-row .key`. |
| 36 | `choosing a destination` | b | Clicked omitted `#dest-chip` instead of opening `.places-list` with `⌘K`. Updated to press `⌘K` on `#capture-input`, assert `.places-list` stays inside the window with no `[data-to=later]`, and assert Escape returns focus to `#capture-input`. |
| 37 | `Open a folder… from the chip's list` | b | Clicked omitted `#dest-chip`. Updated to open `.places-list` with `⌘K`, run the same WebKit mousedown/mouseup/click check on `Open a folder…`, and assert `__speech.cap.dest === project` with focus back in `#capture-input`. |
| 38 | `finished task report` | a | Tested opening a report from removed For later `#find-thought` search (`5b86f6ec`). Removed step (`ResultPane` remains covered in `The status menu and the workspace`). |
| 39 | `Return as a preference` | b | Stale draft left from earlier failure, set removed `__speech.cap.dest = 'later'`, and read `.project-composer #capture-input` after `⌘Return` started a session tab. Updated to clear the field first, verify `.key-ret` shows `⌘`, verify `Enter` leaves draft unsent, verify `⌘Return` sends (`__speech.cap.draft` cleared and thought count +1), and clean up the started test thought/session. |
| 40 | `the terminal's scrollback` | b | Prior `new_task` left the Project tab selected (`__ws.current().id === undefined`), so `t.write` threw and `.term:not([hidden]) .term-more` read another pane. Updated to focus a running terminal in `$project` first and query its own `.term-more`. |
| 41 | `the listening line names Edit first` | b | Used old modal Composer selector `.sheet .hear` (modal removed in `07c5cbd6`). Updated to `.project-composer .hear` (and `.project-composer .way`). |
| 42 | `holding ⌥Space in a field that holds text records for the field` | b | Used old modal selector `.sheet .hear`. Updated to `.project-composer .hear`. |
| 43 | `a failed dictation` | b | Used old modal selector `.sheet .way.failed`. Updated to `.project-composer .way.failed`. |
| 44 | `dismissing a failed dictation` | b | Used old modal selector `.sheet .way.failed .act`. Updated to `.project-composer .way.failed .act`. |
| 45 | `an agent picked for one thought` | b | Set removed `__speech.cap.dest = 'later'` and read `.project-composer .cap-agent` while the started session tab was active. Removed `dest = 'later'`, verified the captured thought uses `$other` and `cap.agent` resets to `undefined`, reopened `new_task` to confirm `.cap-agent` shows `fixture`, and stopped/cleaned up the test thought. |
| 46 | `a refused agent` | b | Follower of #44 (undismissed failed dictation kept `[role=alert]` showing the 500 speech error) plus removed `dest = 'later'`. Passes cleanly once #44 is fixed and `dest = 'later'` removed. |
| 47 | `a session's details` | b | Follower of #12/#15 (without `'Hello from the smoke'`, the only session had 0 turns / `"Waiting for a prompt"`). Passes unchanged once `'Hello from the smoke'` runs (`1 of 1 turns`). |
| 48 | `the session sheet closes` | b | Follower of #44 (undismissed failed dictation kept `talk.id` set, so `ui/src/speech/record.ts` intercepted `Escape` in capture phase). Passes unchanged once #44 is fixed. |
| 49 | `the terminal page has left the workspace` | b | Called `__ws.show('later')`, which is now a no-op (`5b86f6ec`). Updated to `__ws.show('statistics')` (and replaced all remaining `__ws.show('later')` calls with `__ws.show('statistics')`). |

## New promises added (replacement features)

In `New session menu, agent mark, waiting session and first prompt`:
- `⌘N` opens `#session-menu:popover-open` above the workspace with no `.sheet`, listing the project and installed agents (`new-session-menu.png`).
- Opening the project list inside `#session-menu`, selecting the project, and choosing `Fixture agent` starts a terminal for `fixture`.
- Both the terminal tab and sidebar row carry the agent's mark (`svg.amark`) from the start.
- Without a task text, the adopted session moves from `Starting` to `Idle` (`turn === 0`), shows `"Waiting for a prompt"` with a still mark (no `data-working`), and leaves the status icon at rest (`waiting-session.png`).
- Typing a first prompt (`First prompt`) into that waiting session creates its first thought, starts turn 1 (`working`), and updates the tab title.

## Windows smoke (`host/scripts/smoke.ps1`, updated by reading — not run)

- Updated header comment to match current checks.
- Updated first-start welcome checks from removed `Home` / `Finish setup` / `For later` / `Save for later` to the empty window with one folder key (`Open a folder…`).
- Added the `New session` (`Ctrl+N`) menu, agent mark on tab and sidebar, waiting session (`Waiting for a prompt`), and first-prompt turn check.
- Updated end-to-end thought capture from removed `__ws.show('home')` / `.home #capture-input` / `.needs` to `.project-composer #capture-input` on the Project tab.
- Updated isolated workdir checks from removed `pending` + Home `.waiting` / `Keep` to automatic keep at idle (`workdir.changes === 'kept'`), `ResultStrip` + `ResultPane` (`.result-pane .files` / `.result-pane .code`), and `Discard` confirmation sheet (`Discard reverses the kept changes`).

## Verification

| Command | Result |
| --- | --- |
| `cd ui && npm run check && npm run build` | Passed (`tsc -p .`, all UI tests, Vite build) |
| `ruby scripts/workflows-test.rb` | Passed (13 runs, 409 assertions, 0 failures) |
| `git diff --check` | Passed |
| `cargo fmt --manifest-path core/Cargo.toml --all --check` | Passed |
| `cargo clippy --manifest-path core/Cargo.toml --offline --workspace --all-targets -- -D warnings` | Passed |
| `cargo clippy --manifest-path core/Cargo.toml --offline --features fixtures --all-targets -- -D warnings` | Passed |
| `cargo test --manifest-path core/Cargo.toml --offline --features fixtures --lib --test agents --test commands --test launch --test roles --test state` | Passed (0 failed) |
| `node scripts/popup-check.cjs` (Chromium and `--webkit`) | Passed in both engines |
| Full smoke Run 1 (`SHELL=/bin/zsh SHOTS=... host/scripts/smoke.sh --ci-native`) | 163 PASS, 1 FAIL (`the native writing button check` — see below) |
| Full smoke Run 2 (`SHELL=/bin/zsh SHOTS=... host/scripts/smoke.sh --ci-native`) | 163 PASS, 1 FAIL (`the native writing button check` — see below) |

### Note on `the native writing button check` and screenshots on a locked macOS 27 display

- This local Mac runs macOS `27.0.1` with its display asleep/locked during the run, so `scripts/native-orb-check.cjs` failed at line 39 (`AssertionError: Native check requires an awake, unlocked display`). On GitHub's `macos-26-arm64` runner (`sw_vers < 27`), `smoke.sh` prints `SKIP  The Siri writing button check needs macOS 27 or later.`. All 163 passive assertions in `smoke.sh --ci-native` passed twice in a row with 0 FAIL.
- Inspected Run 1 screenshots (`waiting-session.png`, `new-session-menu.png`, `session-details.png`, `trust.png`, `answer.png`, `relaunched.png`). `waiting-session.png`, `trust.png`, `answer.png`, and `relaunched.png` render cleanly (still `Fi` agent mark on tab and sidebar, `Waiting for a prompt`, `Nothing running`, trust/question strips, restored splits and previews). Because the display was asleep with reduced motion off, WebKit paused WAAPI entrance animations (`opacity: [0, 1]`) in `picker.ts` and `sheets.tsx` at `t = 0` when taking `new-session-menu.png` and `session-details.png`, showing the underlying board/workspace cleanly while DOM assertions verified the menu and session sheet contents.
