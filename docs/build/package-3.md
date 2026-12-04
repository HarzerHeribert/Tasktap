## Built

Project runs start with the purpose, relevant parts, accepted decisions, the three task sizes, the project command and the person’s Behaviour settings. A worker reads the plan from the main folder even when its copy contains an older version.

Settings › Behaviour has four rows. The person can change the three choices and add, edit, switch off or remove a start sentence. The enabled sentences initially add 54 words per run. The count updates as the list changes, and the choices survive a core restart.

Each live session has its own queue of accepted changes. An answering hook can pass on a change, refuse a direct write into the plan, or hold a result when a file the agent showed has changed. A reporting-only terminal receives a paste while it works. Align52 holds pending text while the terminal waits for the person. The user guide covers the brief, changes, refusals and Behaviour.

## Learned

| Agent | What the check established |
| --- | --- |
| Claude Code 2.1.331 and Codex 0.172.0 | Both installed clients sent the project purpose and accepted decision on their first model request and delivered a mid-turn edit on their next request. Both enforced Align52’s refusal. Codex can report a patch through a Bash hook as well as through its named patch tool. A loopback fixture supplied the model responses. |
| OpenCode 2.3.0 | Its standalone server permission hook rejected an edit with the supplied reason after the session’s own rule allowed it. The TUI plugin continues to report activity. [OpenCode server hooks](https://opencode.ai/docs/build/plugins/server) |
| Pi 1.5.2 | Its extension runner accepted a blocking tool-call result with a reason. Align52’s extension uses that result for writes and a steering message for changed instructions. The runner check needed no provider account. |
| Cursor | The installed CLI reported “Not logged in” in a temporary home. Its plugin fixture returned the denial. Cursor stays outside the picker pending the signed-in check. |
| Copilot, Qwen Code, Crush, Droid and Goose | Their adapters use tool hooks for plan changes. Copilot receives context after a tool call. Goose can return a block reason, so a pending edit reaches Goose before it retries its tool choice. These paths have adapter or protocol coverage. |
| Antigravity, Aider and custom commands | Antigravity’s reporting fixture received a real terminal paste mid-turn and stayed quiet when idle. Its installed CLI stopped at sign-in. Aider and custom commands run in Align52’s one-task form, which accepts no mid-turn line. Their next run receives a fresh brief. |

## Turned

- A task naming a part gets its description. A task with no named part gets the part names. The brief omits proposals.
- Pending edits to one element keep the newest sentence. Terminal delivery groups edits for two seconds. An answering hook can take them sooner. A failed terminal write restores undelivered text.
- Added the session-only `session.plan_hook` request and its optional context and refusal fields. Added the fixture-only `fixture.plan_changes` input for testing the publisher. The existing Behaviour and plan-change calls keep their shapes.
- Direct-write checks use destinations exposed by edit tools, structured patches and literal shell writes such as redirection, `tee` and `mv`. Arbitrary programs run by a shell can have other filesystem effects. A changed shown file holds the first stop and remains flagged on the result if the agent finishes without showing it again.

## Waits

- **Signed-in model behaviour and the joined plan writer.** In disposable agent homes, sign in to Claude Code and Codex. Open Align52’s project in the joined build and ask each agent for the purpose and one accepted decision. Give each a task with two tool calls. Change a relevant sentence on the Project page between calls. Check that the next action follows the edit and the transcript contains no unsolicited opinion. Repeat the edit with both terminals idle, then send a follow-up.
- **Cursor and Antigravity.** Sign Cursor in to a disposable home and start its adapter with its per-run plugin. Check session start, prompt, attempted plan write and stop. For Antigravity, sign in to a disposable home, edit the plan during a multi-step turn and check that the live agent acts on the pasted sentence. These checks need credentials unavailable to this copy.

## Stand-ins

| File | What replaces the stand-in |
| --- | --- |
| `core/src/plan_runs.rs` | The small brief reader uses the three accepted Markdown files. Package 1’s reader can supply the same text. Its writer and watcher must call `plan_runs::publish` after an accepted edit or Take. The fixture calls that same function now. |
| `core/src/calls.rs`, `core/src/plan_runs.rs` | An agent’s file preview records the bytes it showed. Package 1’s picture placement can register the same baseline. Package 6 adds the comparison between the built result and its agreed picture. Package 7 adds the separate hold for code without a part. |
| `ui/src/workspace/settings.tsx` | The existing Placing row follows Behaviour. Package 4 removes Placing and adds Models at that seam. |

## Done when

1. **Claude Code and Codex know the purpose and decisions — holds for the context received by both clients.** The native check finds the purpose and accepted decision in each client’s first model request. `cargo test --test plan_runs` checks the launch arguments. `cargo test --test isolate a_worker_gets_the_accepted_plan` distinguishes the main plan from a stale worker copy. A live model’s answer remains under Waits.
2. **Each refuses a direct write — holds in both installed clients.** The native test observed the exact refusal in the next model request and confirmed the target file was absent.
3. **Switched-off and added sentences affect the next run — holds.** The launch fixture finds the custom sentence and checks that the disabled sentence is absent. The Settings browser check exercises editing, counting, removal and reopening.
4. **An edit arrives before the next tool choice, without commentary — delivery holds in both installed clients.** The native test publishes during their first model request and finds the edit in their second. The fixture scripts the replies. Unsolicited commentary from signed-in models remains unverified.
5. **A change alone starts no waiting turn — holds.** The session fixture checks the turn number and next prompt. The Antigravity terminal fixture waits past the delivery timer, checks the input received, then types the person’s next message and observes the queued change.
6. **The person’s settings stay untouched and outside sessions run no Align52 hook — holds.** Existing settings in temporary homes survived launch. Both native clients ran the same write outside Align52 and created the file without a Align52 refusal.

Run the native check from `core/` with `ALIGN52_TEST_CLAUDE="$(command -v claude)" ALIGN52_TEST_CODEX="$(command -v codex)" cargo test --test plan_runs native_clients -- --ignored`. It uses temporary homes and a loopback model.

The Rust workspace passed formatting, Clippy with warnings denied and the full test suite on macOS (661 passed, 19 skipped by default). Cargo reports a future-compiler warning in the shell parser dependency, `conch-parser 0.1.1`. The window passed its type check, all 126 tests and its production build. Browser checks covered the Settings rows, their wording and alignment, compatibility with an earlier core and the rebuilt guide. The guide checker noted the existing site-picture stamp that package 9 owns.

All changes are committed on `build/p3`. The working tree is clean. Both build target directories are absent.
