## Built

A thought sent from a project starts a run immediately. A terminal’s own line continues its session. Unassigned words go to For later. Saying or typing the name of an open project switches the window. The Composer can also offer a running session when the code registry connects it to a part or file the person names.

Settings › Models holds the ChatGPT sign-in, local connection, helper provider, five job switches and local agent choices. The Composer and new-terminal menus offer compatible local agents, and the sidebar shows the model beside the session’s agent mark. The model router, placing record and replay, hold with Undo, discovery map and Placing settings are retired. The user guide covers the new behavior.

## Learned

On the installed Ollama model `qwen3:4b`, Codex, Claude Code, OpenCode and GitHub Copilot each returned the requested word `MARIGOLD`. Codex used Responses, Claude Code used Messages, and OpenCode and Copilot used Chat Completions. Codex and Claude Code also completed the task through Tasktap’s terminal and completion hooks.

Pi’s launcher reported that its agent executable was unavailable. Aider, the built-in plain adapter, was absent. Neither has a local picker entry. Cursor and Antigravity remain on their own services as specified in the plan.

The same local model proposed a tide-clock project, matched `clock.rs` to `part/clock`, distinguished LOW TIDE in an SVG from HIGH TIDE in its caption, marked the unfinished harbour selector and summarized the result in one line.

## Turned

- An explicit destination wins for a task. A project name alone switches without creating a task. Ambiguous names leave the destination as it was. Recovery moves unsent tasks from older versions into For later and withdraws their placing questions.
- Added `models.agents` for server compatibility, a `model_choices` preference for the existing Settings contract and optional `local_server` fields on capture, thought and session. The address distinguishes a local run from an ordinary run that names the same model.
- The helper defaults to signed-in ChatGPT, then the configured local model, then Off. An explicit provider stays selected. A disabled job returns before reading project files or credentials. Fresh-eyes review accepts at most five marks and reads bounded excerpts of source files explicitly named in the plan.
- A local agent needs a successful Ollama trial and a server that answers its API form. Tasktap probes the configured endpoint and checks it again at launch. Provider arguments and credentials belong to the child process.

## Waits

- A live ChatGPT grant still needs a person. In `core/`, run `cargo test --test chatgpt signed_in_chatgpt_answers_each_helper_job -- --ignored --nocapture` and approve the printed address in a disposable account’s browser. The test runs all five inputs, switches the helper off and signs out. Its credential store is in memory.
- Ordinary paid-agent completions still need signed-in accounts. In a separate test user account, sign in to Codex and Claude Code. With Ollama still configured in Models, pick each agent’s ordinary entry and send “Reply with exactly MARIGOLD.” Check that each reaches Done and its session has no local-server address.
- Pi and Aider need working installations before their local compatibility can be established. No owner installation or sign-in was changed for these checks.

## Stand-ins

- `ui/src/workspace/settings.tsx` reserves the Behaviour pane for package 3. `ui/src/workspace/projects.tsx` retains the open-folder preferences where package 2 mounts its project controls.
- `ui/src/session-hint.ts` consumes package 7’s `registry.read` contract. The browser fixture supplies a mapped running session until the registry joins.
- `core/src/helper.rs` provides all five calls. Packages 2, 5, 6 and 7 supply their event and display surfaces, and package 9 joins them. Build and Reconcile can use the same picker choices in `ui/src/model-options.ts` as the Composer and terminal menus.

## Done when

| Plan check | Result and evidence |
| --- | --- |
| A thought typed in a project starts there at once. | **Holds.** `cargo test --test plan_models` saw Working, the selected project, no hold and exactly one launch after repeating the capture. |
| Saying a project’s name switches to that project. | **Holds.** `cargo test --test speech speaking_an_open_project_name` passed a recorder transcript through the core without creating a task. `node scripts/composer-check.cjs` verified the matching host focus event and visible project change in Chromium and WebKit. |
| No path asks a model where a thought belongs. | **Holds.** The project matcher reads sidebar names locally. The core no longer advertises the retired calls, and the direct-capture test starts a run without a route record. |
| Settings has Models and no Placing. | **Holds.** `node scripts/models-check.cjs` exercised all five rows, changed a job switch and selected both ordinary and local agents. |
| All five helper jobs answer real inputs on ChatGPT and a local model. | **Holds on Ollama. The full check does not yet hold on a live ChatGPT account.** `installed_ollama_answers_each_helper_job` returned all five answers. `five_helper_jobs_use_the_chatgpt_grant_and_off_makes_no_request` passed the same inputs through the OAuth and Responses fixture. |
| With the helper off, no call leaves the machine. | **Holds.** Both provider fixtures counted exactly five requests for five enabled jobs and zero additional requests for the same five jobs after Off. |
| Codex and Claude Code finish on Ollama from the picker and on their own service the usual way. | **Holds for both local runs. The full check does not yet hold for signed-in ordinary services.** `scripts/models-check.cjs` recorded each picker capture. `picker_local_agent_finishes_in_its_own_temporary_home` replayed it against a real core, substituting the temporary project. Both reached Done with `MARIGOLD`. Ordinary picker captures omitted the provider override. |
| No file of the person’s agent setup changed. | **Holds for the live picker trials.** Each agent used a temporary home. All nine owner configuration and credential paths matched immediately before and after the runs. A later check found a different checksum for `~/.claude.json` sixteen minutes after the trials. The comparison cannot identify the writer. |

On macOS, Rust formatting and Clippy with warnings denied passed. The full core workspace suite passed 478 tests with 21 opt-in or child-process tests skipped. All 56 host Rust tests passed. The UI type check, 84 tests and production build passed. The macOS native smoke test passed for direct capture, For later, Models, project switching and voice. The browser checks passed for alignment, all three text sizes, Settings language and keyboard controls, project switching, window startup and compatibility with the earlier core. The Windows browser checks passed on macOS. The updated native Windows smoke script still needs a Windows host. The guide passed its browser check. Its existing screenshots have an older source stamp and are assigned to package 9.
