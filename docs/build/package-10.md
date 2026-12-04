# Package 10. The signed-in checks

## Built

Claude Code on Haiku and Codex on Luna each took a two-box sketch through the question about the green box, agreement, a worker build, comparison and Keep. The returned SVG was absent from the main project before Keep and byte-identical to the worker’s file afterward. [Claude recording, 38 seconds](../../output/rebuild/signed-in/claude-whole-loop.webm) and [Codex recording, 72 seconds](../../output/rebuild/signed-in/codex-whole-loop.webm)

Fixed four things found in the checks. Look now says when the theme file is missing, shows where to name it and keeps each word of a look’s name together. Cursor accepts a model per task weight and respects its configured settings and data directories. Antigravity receives a working plan edit after its current step. Codex can show an already-posted project picture beside its terminal when its shell omits Align52 credentials. [Look with a missing theme](../../output/rebuild/signed-in/look/look-missing.png)

## Learned

Codex’s shell posted the drawing successfully before the fix. The proposal existed on disk, but the terminal had no picture to agree on. The authenticated completion hook now passes the public proposal ID to Align52, which resolves it inside that terminal’s project. The shell keeps its existing environment policy. The portable proposal retains the shell’s external author mark.

Antigravity originally read the old file before it received the edit. After the fix, its transcript records the first tool reading the gate, the decision changing to south, the next tool reading south and the answer `VIOLET COVE`. [Antigravity event order](../../output/rebuild/signed-in/agy-checks.json)

## Turned

Used the owner’s existing agent sign-ins, fresh Git clones and disposable Align52 databases. Cursor Free declined the explicitly selected Luna and Grok settings. Its included **Auto** selector completed the check. Cursor read its existing preferences and hooks through a temporary configuration directory where the CLI could replace its preference file. Its sign-in stayed in the Mac keychain.

The native recording uses timestamped snapshots of Align52’s own Mac window. Terminal text is covered in the recordings. The usual-model Antigravity trial used `gemini-4-carbon-high`. Its first tool could not run under the additional test sandbox, so the successful behaviour evidence comes from Flash after the repair.

## Waits

- **ChatGPT helper.** The installed Align52 grant had expired. Refreshing it could rotate the owner’s grant. The named test opens a browser sign-in and signs out afterward. The five signed-in ChatGPT jobs remain unverified.
- **Additional usage providers.** OpenCode Console returned HTTP 401 while loading provider configuration. Big Pickle and DeepSeek Flash Free retried without a completed step. Pi’s command reported that its configured agent was unavailable. Qwen Code was unavailable.
- **Owner configuration.** The before-and-after manifests differ. The check cannot certify an unchanged setup.

## Stand-ins

`scripts/rebuild-loop.cjs --signed-in` uses Chromium for the two short recordings. The native run uses the Mac window, its real core, the normal Codex picker and a real worker. The native test driver supplies the pointer strokes. The capture timing probe uses the repository’s fixture agent. All four usage comparisons use the installed clients’ own reports.

## Done when

| Check | Result and evidence |
| --- | --- |
| 1. ChatGPT helper and five jobs | **Partly holds.** With Helper Off, the operation behind **Check with fresh eyes** (`package.review`) used signed-in `claude-haiku-5-5` and returned two readers and five marks. The ChatGPT jobs remain under Waits. [Reader results](../../output/rebuild/signed-in/fresh-eyes.json) |
| 2. Claude Code and Codex | **Holds** on `claude-haiku-5-5` and `gpt-5.6-luna` at low effort. Both knew the purpose and accepted decision. Both refused a direct edit, named the project command and left the file absent. After the between-tool edit, both read the newly named file without commenting on the change and answered only `VIOLET COVE`. Editing while idle started no turn. With Ollama configured, both ordinary picker rows had no local-model label. The recordings above show both draw-backs and Keep. [Reply order](../../output/rebuild/signed-in/changed-plan-replies.json), [Claude observations](../../output/rebuild/signed-in/claude-checks.json) and [Codex observations](../../output/rebuild/signed-in/codex-checks.json) |
| 3. Cursor and Antigravity | **Holds.** Cursor Free Auto knew the brief, refused the direct plan write and stopped normally. Antigravity `gemini-3.8-flash-low` followed the changed decision on its next action. Neither idle edit started a turn. [Cursor observations](../../output/rebuild/signed-in/cursor-agent-checks.json) and [Antigravity observations](../../output/rebuild/signed-in/agy-checks.json) |
| 4. Home usage | **Holds for all four clients that finished.** Haiku reported 50,467 tokens for the last request. Luna reported 152,017 session tokens and 29% weekly Pro usage, resetting November 29 at 22:47:23 UTC. Cursor Auto reported 29,011 input plus 337 output, matching 29,348 in Home. Flash reported 24,197 session tokens. Home displayed the provider’s five-hour and weekly usage as 1.22% and 0.31%, resetting November 25 at 15:42:02 UTC and December 1 at 21:28:54 UTC. OpenCode, Pi and Qwen remain under Waits. [Claude](../../output/rebuild/signed-in/claude-usage.png), [Codex](../../output/rebuild/signed-in/codex-usage.png), [Cursor](../../output/rebuild/signed-in/cursor-agent-usage.png) and [Antigravity](../../output/rebuild/signed-in/agy-usage.png) |
| 5. Native Mac window | **Holds for the requested checks.** The Mac was locked initially and later unlocked. [Visible capture timing](../../output/rebuild/signed-in/native-capture-timing.txt) passed with 121 keys, none lost or refused. macOS displayed its microphone prompt for Align52. The system dialog remained open after the test app quit, with both choices unanswered. Low-effort Luna completed the native loop through Keep. [Native recording, 2 min 12 s](../../output/rebuild/signed-in/codex-native.mov), [kept result](../../output/rebuild/signed-in/native-kept.png) and [microphone prompt](../../output/rebuild/signed-in/native-microphone.png) |
| Settings, hooks and configuration checksums | **Does not hold.** Of 39 inventoried files, 33 retained their SHA-256. The six changes were `~/.claude.json`, `~/.claude/plugins/known_marketplaces.json`, `~/.cursor/cli-config.json`, `~/.gemini/antigravity-cli/settings.json`, `~/.gemini/antigravity/mcp_config.json` and `~/.gemini/config/mcp_config.json`. Claude’s state includes a test-clone path. Cursor also created a trust marker for a disposable clone. Antigravity reported 1.5.16 initially and 1.5.17 later. Antigravity’s settings checksum changed again during the later fixture-only checks. The manifests cannot identify every writer. I made no direct edits or restorations in the owner’s agent setup. [Before](../../output/rebuild/signed-in/settings-before.sha256), [after the signed-in agents](../../output/rebuild/signed-in/settings-after-agents.sha256) and [after smoke](../../output/rebuild/signed-in/settings-after.sha256) |

To repeat the hosted drawing checks, build the core with `cargo build --manifest-path core/Cargo.toml` and the window with `npm --prefix ui run build`. Run `ALIGN52_CORE_EXE="$PWD/core/target/debug/align52" node scripts/rebuild-loop.cjs claude --signed-in`, then repeat with `codex`.

Verification passed for 518 core tests, 58 Mac host tests, Rust formatting and Clippy, the UI type check, 86 UI tests, the production UI build, the Project surface check, the picture checks in Chromium and WebKit, the Settings wording check and the site build. The full `host/scripts/smoke.sh` run passed. Its passive run skipped the microphone prompt. The separate Launch Services check captured the system dialog above. [Smoke result](../../output/rebuild/signed-in/native-smoke.txt)

The changes are committed on `build/p10`. The working tree is clean, and this copy’s `core/target` and `host/target` were removed.
