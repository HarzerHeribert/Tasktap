## Built

The tea-card terminal opens with the person’s sentence. In one uncut take, the person opens an empty folder, answers the purpose question, takes Haiku’s three-part draft with one key, and asks for a tea card. Haiku shows a Sencha mock, waits for **Agree**, builds `index.html` and points to **Tea picker**. Following its sentence opens the part and agreed picture beside the terminal. Both recordings are H.264 at 1280 × 800 and run for 53 seconds. [Phone copy](../../output/rebuild/first-run.mp4) · [MOV](../../output/rebuild/first-run.mov)

Home shows **Open your first project** in its original column and margins. With one empty project, the same column shows its name and folder. Both states have one Home title. [Empty Home](../../output/rebuild/surface/home-first-after.png) · [One project](../../output/rebuild/surface/home-one-empty-project-after.png)

## Learned

The pause during the first draft was Claude Code’s folder-trust question. A first-time user now sees **Claude Code is asking whether to trust this folder** on Project. **Open terminal** takes them directly to Claude’s own choices.

| Agent | Where the start brief goes |
| --- | --- |
| Claude Code, Pi, Qwen Code | `--append-system-prompt` |
| Codex, GitHub Copilot, Crush, Droid | Additional context returned by the run’s hook |
| Cursor | A rule in the run’s Tasktap plugin |
| OpenCode | The standalone server plugin’s system context |
| Goose | `goose run --system` |
| Aider | A read-only instructions file passed with `--read` |
| Antigravity’s interactive CLI and user-defined commands with only a prompt slot | In the message, after the task |

New drafting, drawing and package terminals use the short task name as their message wherever a separate channel is available. The full request travels with the brief. Cursor and Aider keep their per-run files under Tasktap’s data folder. [Cursor plugin rules](https://prod.cursor.com/docs/reference/plugins) · [Goose CLI](https://goose-docs.ai/docs/guides/goose-cli-commands/) · [Aider conventions](https://aider.chat/docs/usage/conventions.html)

## Turned

On the first Codex run, Luna proposed a purpose and part the project already had. It showed a mock, waited for agreement and built the card. The driver then timed out waiting for a pointer while Luna tried to capture a screenshot. I clarified when to reuse existing parts and changed the Codex check to finish at the requested build. On the repeat, `gpt-5.6-luna` at low effort showed its mock on the existing Tea card part. The driver verified that `index.html` was absent immediately before Agree and present afterwards at 1,090 bytes.

## Waits

Both signed-in checks finished. The driver answered Claude’s trust question only for the exact disposable folder. No operating-system prompt was answered. The Review windows closed and their disposable folders were removed. The owner’s installed Tasktap and core were left alone.

Of the 39 files watched in package 15, 38 retained their checksums. Only `~/.claude.json` changed, from `8654eeef860c` to `be2a5700cd30` by SHA-256 prefix. That change was left in place. [Before](../../output/rebuild/first-run-check/package-16-before.sha256) · [After](../../output/rebuild/first-run-check/package-16-after.sha256)

## Stand-ins

The packaged app ran signed-in `claude-haiku-5-5` and `gpt-5.6-luna`. The driver supplied the person’s input. Haiku supplied the draft, mock, implementation and pointer. The Codex check started with a purpose and one part entered through the plan service. The other adapters were checked at launch. The browser pictures use a fixture agent. [Terminal opening](../../output/rebuild/surface/terminal-opens-with-task-after.png)

## Done when

- 522 core tests, 58 host tests and 88 UI tests passed. The separate native hook check also passed with Claude Code and Codex against a loopback model, including a plan change during a run.
- TypeScript, the UI production build, Rust formatting and all-target Clippy passed. The Chromium and WebKit start and surface checks passed. The folder stayed empty through opening and fixture launch, up to the agent’s first write.
- All three requested pictures were inspected in both engines. The terminal’s first line reads **Write a tide reader**. [Chromium pictures](../../output/rebuild/surface/) · [WebKit pictures](../../output/rebuild/surface/webkit/)
- Package 16 was committed locally on `build/p16`. The core and host target directories were removed.
