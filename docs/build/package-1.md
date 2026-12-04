# Package 1 — The plan in the core

## Built

Align52 reads, writes and watches the plain files in `.align52/project/`. A window can wait for a change, page through a revision, edit an element, take or leave a proposal, and record agreement. A stale edit leaves the newer file intact.

`align52 project` can read the plan, propose a part or step, pin a question and wait for its answer, or show a picture. A worker uses its main project’s plan. A separate clone owns its own plan. The project switches control git tracking for new plan files and Align52’s block in `AGENTS.md`. The user guide and command reference cover these behaviours.

## Learned

Large videos and renders travel with the plan by default. Switching off the plan in git ignores new media and text alike. Git keeps tracking files already in its index.

The tools’ published instructions establish the following defaults. These findings did not require a signed-in session.

- Codex, Copilot CLI, Cursor CLI, OpenCode and Pi discover project `AGENTS.md` files. Codex gives a same-directory `AGENTS.override.md` precedence. [Codex](https://developers.openai.com/codex/guides/agents-md), [Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-custom-instructions), [Cursor CLI](https://cursor.com/docs/cli/using), [OpenCode](https://opencode.ai/docs/instructions), [Pi](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/configuration.md)
- Antigravity CLI, Qwen Code, Crush and Factory Droid also discover the file. Goose reads it through its Developer extension. [Antigravity](https://antigravity.google/docs/rules-workflows/), [Qwen Code](https://qwenlm.github.io/qwen-code-docs/en/users/features/memory/), [Crush](https://github.com/charmbracelet/crush/blob/main/AGENTS.md), [Droid](https://docs.factory.com/harness/agents-md), [Goose](https://goose-docs.ai/docs/guides/context-engineering/using-goosehints/)
- Current Claude Code falls back to `AGENTS.md` when project Claude instructions do not take precedence. Aider needs `--read AGENTS.md` or its `read` setting. [Claude Code](https://code.claude.com/docs/en/memory#agentsmd), [Aider](https://aider.chat/docs/usage/conventions.html)

## Turned

- Added one call, `plan.folder {}`, so an authenticated terminal can find its main folder and print the original Markdown.
- A revision identifies file content. An element’s agreement covers its Markdown and referenced picture bytes. Within an element, the filename identifies the picture and its SHA-256 digest identifies the version. A proposal keeps the agreed bytes available until Take.
- A pin stores its answer in its body. Removing a waiting pin withdraws the question. Both project switches live in the local store. Align52 writes its git rule in `.align52/.gitignore`. A new empty folder gets plan files on first use so Undo still works on an untouched folder.

## Waits

Package 1 is complete at the window connection. After joining package 2, open the Project tab, focus a terminal, add a keyed part to `parts.md` in an editor, and confirm that the part appears while the terminal keeps focus.

## Stand-ins

- `core/tests/project_plan.rs` uses a window client on the real core socket. Package 2 supplies the visible Project tab.
- `core/src/calls.rs` retains the package 0 placeholder for `session.plan_changes`. Package 3 can subscribe to accepted changes through `Core.plans.accepted` in `core/src/plan/watch.rs`.

## Done when

All six checks hold. Run `cd core && cargo test --test project_plan --locked` to repeat them.

1. **Read from main and worker — holds.** Both printed identical copies of Align52’s plan, including a part added only in the main folder. An independent clone printed its own revision.
2. **A part added in a file reaches the window — holds.** Saving `parts.md` by rename woke an already waiting window client and delivered the new part’s key and text.
3. **Show names what a picture lacks — holds.** The CLI named the missing place, sentence, or both. Changing the bytes while keeping the sentence produced the separate revision refusal.
4. **An editor change ends agreement — holds.** Editing an agreed part changed its state to `Changed`. Replacing an agreed picture’s bytes did the same.
5. **A folder without git behaves the same — holds.** A new folder accepted a purpose from the window, retained its settings across a core restart, and printed the purpose through the CLI.
6. **Existing AGENTS.md lines survive — holds.** Rewriting the block preserved the owner’s text on both sides, including CRLFs, a blank line and a missing final newline. Disabling the block preserved the surrounding text.

On macOS, 664 Rust tests passed and 18 were ignored. Rust formatting, Clippy with warnings denied, the window’s 126 checks, and its production build passed. The published guide passed the browser checks at six viewport sizes.
