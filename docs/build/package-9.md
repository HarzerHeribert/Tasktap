# Package 9. The whole loop

## Built

Claude Code and Codex each completed the seven steps on a disposable copy of Tasktap’s own project, using `qwen3-coder:30b` on Ollama. Each recording follows two hand-drawn boxes through the agent’s drawing, the question about the unnamed green box, agreement, package, build, comparison and Keep. Both worker drawings were absent from the project before Keep. Both kept files decoded as SVGs with two drawn shapes. [Claude Code, 7 min 27 s](/Users/eneas/projects/tapped-work/p9/output/rebuild/claude-whole-loop.webm) and [Codex, 3 min 56 s](/Users/eneas/projects/tapped-work/p9/output/rebuild/codex-whole-loop.webm)

Closing Draw keeps the project destination. A sandboxed agent can post its drawing. A malformed numbered question leaves the drawing visible and identifies what needs correcting. Build gives the worker the most recently agreed drawing. Opening the result puts the report beside that picture. Project follows the completed Git checkout. File reads see a completed editor save, and updating the managed part of `AGENTS.md` preserves a concurrent personal edit.

Reviewed the screens against boards 00–17, corrected the local-model sidebar row, refreshed the site pictures and tour, and updated the guide, README, core design and source comments. The screen captures are under `output/rebuild/`, including `project.png`, `flow.png`, `look.png`, `picture-points.png`, `package-ready.png`, `claude-result.png`, `codex-result.png`, and the `home/`, `settings/` and `closing/` folders. Earlier recording attempts are in `trials/`.

## Learned

Claude Code received the new accessible description before its next tool call. Its kept SVG omitted the requested wording. Codex put the wording in the SVG title. In a separate trial it also applied a new title between commands, although its box layout differed from the sketch. [Codex’s kept SVG from the title trial](/Users/eneas/projects/tapped-work/p9/output/rebuild/codex-plan-change.svg)

Pi and Aider also finished real tasks on Ollama, alongside Claude Code and Codex. The local helper answered all five jobs. Reconcile proposed changing the mapped Core text from a 12-hour to a 24-hour clock after an outside edit. The marked picture identified LOW TIDE in the drawing and HIGH TIDE in its caption. The Codex recording shows an earlier false mark on the two-box caption. Checking the same drawing with the revised helper cleared it. Two independent readers returned marks at Ready and again after Build, alongside a one-line result. [Local caption check](/Users/eneas/projects/tapped-work/p9/output/rebuild/picture-local-mark.png)

## Turned

Used a fresh clone and temporary agent homes for each recording. The locked display allowed capture of the built Workspace in Chromium with its real service, terminals, agent tools and workers. Native focus, detached windows, file rendering and Quick Look were checked separately in the Mac app. The recordings and pictures stay outside Git. The two temporary Ollama servers were stopped and the core and host build directories were removed. To repeat them with Ollama serving the model, run `host/scripts/build.sh`, then `node scripts/rebuild-loop.cjs claude` and `node scripts/rebuild-loop.cjs codex`.

## Waits

Use disposable signed-in profiles for checks 1–4. Check 5 needs an unlocked Mac.

1. In Settings › Models, sign in to ChatGPT, select it for the helper and enable all five jobs. Open a folder with a README, inspect a file without a part, and post a rectangle described as a circle. Expect draft proposals, a suggested part and a caption mark. Mark a substantial package ready, build it and open the result. Expect two fresh readers at each stage and one result line. Switch the helper Off and use **Check with fresh eyes** with a different signed-in agent to verify that review path.
2. With Ollama still configured, choose ordinary Claude Code and then ordinary Codex. Ask for the project purpose and an accepted decision, then request a direct plan-file write. Expect a grounded answer and a refusal naming the project command. Draw two components, settle the unnamed one, agree, build and keep. Edit a relevant decision between tool calls, then edit again while the terminal waits. Expect the next action to follow the edit, silence while idle, and no local model beside the ordinary session.
3. Start signed-in Cursor and Antigravity from the picker. In Cursor, ask for the purpose, try a direct plan write and finish the turn. Expect the brief, refusal and normal stop. In Antigravity, change a decision during a multi-step task. Expect the pasted change to guide its next action. An idle edit should start no turn.
4. Finish a signed-in turn in Codex and Antigravity. Compare the period, percentage and reset in Home › Usage with each provider. For OpenCode, Pi and Qwen Code, compare tokens with the completed turn’s usage event. Check Cursor if its client emits usage. Home should show only readings a client supplied.
5. Unlock the Mac and run `host/scripts/smoke.sh` for visible capture timing and the microphone prompt. For native desktop recordings, build with `host/scripts/build.sh`, open the app in a disposable user, and use Shift–Command–5 to record the Workspace. Select **Claude Code** on the local model, draw, settle, agree, build, compare and keep. Save `output/rebuild/claude-native.mov`. Repeat with **Codex** and save `output/rebuild/codex-native.mov`.

## Stand-ins

The shipped paths use the joined implementations. Test-only substitutes remain in `scripts/motion-pages.cjs` and `scripts/project-picture-check.cjs` for window, file and model fixtures, and in `core/src/roles/fixture.rs` and `core/tests/packages.rs` for scripted workers. Normal runs use the native host, configured helper and selected agent. `scripts/rebuild-loop.cjs` substitutes Chromium for the native window to record its contents.

## Done when

**The package 9 condition does not yet hold in full.** The recording requirement holds for both agents. The work is committed on `build/p9`, based on joined `main` at `cad3407`. Integration into `main` and the hosted checks above remain.

| Package | What the joined checks showed |
| --- | --- |
| 1. Plan | Holds. `cargo test --test project_plan` covered main and worker reads, file watching, refusals, broken agreements, non-Git folders and preservation of personal text. |
| 2. Project | Holds. `node scripts/project-surface-check.cjs` and its `--native` run covered file edits, Take, both folder actions, pop-out, return and terminal focus. Join 1 recorded the Windows keyboard check. |
| 3. Runs | Briefs, refusals, Behaviour, next-tool delivery, idle sessions and outside sessions passed `plan_runs` and the installed-client test. Hosted agent behaviour remains under Waits. |
| 4. Models | Capture, name matching, helper Off, the five local jobs and all four local agents passed. ChatGPT and ordinary hosted completions remain under Waits. |
| 5. Pictures | Holds on the local model. Both recordings and `project-picture-check.cjs` in Chromium, WebKit and the native host covered drawing, agreement, sealed HTML, media, Look and keyboard focus. |
| 6. Packages | Holds locally. Both real workers returned from isolated copies. `packages`, `own_model` and `packages-check.cjs` covered dependencies, independent review, comparison, and Keep applying code and plan together. |
| 7. Registry | Holds. `registry` and `project-registry-check.cjs` covered attribution across three parts, the unmapped-code hold and outside reconciliation. Tasktap opened with 467 unmapped sources and remained usable. |
| 8. Home | Cross-project needs, dispatch from For later, usage decoding and result totals passed `home_numbers`, `packages` and `home-shots.cjs`. Live provider comparisons remain under Waits. |

On macOS, 517 core tests, 58 host tests and 86 UI tests passed. Rust formatting and Clippy, the UI type check and production build, the full Mac host smoke run, and the site and guide checks passed. The release bundle passed deep signature verification with the repository’s ad-hoc test identity. The plan suite passed five consecutive runs with three branch switches per run. The speech helper transcribed the German and English test recordings with the real Whisper model.
