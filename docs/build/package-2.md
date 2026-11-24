## Built

Every open folder has a Project tab. It shows the purpose, parts, Look, open questions and decisions. Each part opens into Flow, States, Looks, Decisions and Packages. Point pins a question or mark. Change writes an edit, Decide records an answer, Try leaves a draft, and Go back reverses the last eligible change. Agent proposals show their author and a dashed border until Take or Leave.

The Project tab can share a tab row, sit beside a terminal or open in its own window. The sidebar lists projects and their sessions, followed by New project and Scratch. Settings › Projects has the git and `AGENTS.md` switches for each project. The Workspace section of the user guide covers these controls.

## Learned

Tasktap’s own folder supplied seven parts and five open questions. A paged read followed by a revision wait was enough to update a visible page and mark an unread tab. On macOS, showing a normal window can give it the keyboard even without an explicit focus request. The detached Project window uses native window ordering to preserve the terminal’s keyboard.

## Turned

- ⌘U on macOS and Ctrl+Shift+U on Windows switch between Project and the last terminal. Detached tabs have their own window identity and saved frame.
- Go back names the revision returned by the person’s last edit or Take in that window. A later revision retires that undo. A pending editor keeps its text when the file changes.
- Two additive device calls fill gaps in the contract. `plan.amend` changes a pending proposal’s wording while preserving its author, position and key. `plan.draft` records the helper’s first purpose and parts together against the empty plan’s revision. The requests and replies are in `core/proto/samples/`.
- A live question uses `open/<question UUID>` to connect its plan element to the existing answer controls. A decision on a file question keeps the element’s stable key.

## Waits

The production file round trip needs package 1’s service, including handlers for the two added calls. On the joined build, open a disposable copy of Tasktap, edit `.tasktap/project/parts.md` beside a focused terminal, change Purpose on the page and inspect `purpose.md`. From that project’s Tasktap terminal run `tasktap project propose part Delivery --says "Delivery publishes the result."`, reword it, take it, then reopen the folder and check its agreement.

The live first draft needs package 4’s helper. Open a new folder containing a README with the helper enabled and check that its purpose and parts arrive as proposals. On Windows, repeat the native keyboard check by typing in the terminal, popping Project out and closing its window. The native run here used macOS. Package 9 owns the published app picture refresh flagged by the guide check.

## Stand-ins

- `scripts/project-surface-check.cjs` supplies paged reads, a file watcher, proposal review, settings and a helper reply to the browser check. The shipped window calls the core. Packages 1 and 4 replace the corresponding handlers in `core/src/calls.rs` when joined.
- `ui/src/workspace/part.tsx` shows picture filenames and captions for package 5, package fields for package 6, and an empty registry mount for package 7. Package 4 removes the older discovery section beside the new switches in `ui/src/workspace/projects.tsx`.

## Done when

The browser command is `node scripts/project-surface-check.cjs`. Adding `--native` runs the macOS host and fixture core in a temporary home.

| Acceptance condition | Verdict and evidence |
| --- | --- |
| Tasktap opens on its purpose, parts and open questions. | Holds with the file fixture. The browser found the purpose, seven parts, five open questions and zero terminals in the idle project. |
| A part added in the files appears on the page. | Holds with the file fixture. Appending Delivery to `parts.md` made its card appear and shimmer in a background window. |
| A change made on the page is in its file. | Holds with the file fixture. After Save, the browser check read the new sentence from `purpose.md`. |
| An agent’s proposal shows dashed and holds after Take. | Holds with the contract fixture. The check measured the dashed border, found the Codex mark, reworded the proposal, took it and found the agreed step. |
| The Project tab pops out and folds back in. | Holds on macOS. The native check opened a second Project-only window, closed it and found the tab back in the workspace. |
| The cursor stays in the terminal. | Holds in the browser and passive native checks. The browser kept the same textarea through the file edit, pop-out and fold-back. The native check opened another terminal after detaching Project, returned to that exact terminal with the shortcut, then closed the Project window and checked focus again. |
| New project opens or creates a folder and lands on its empty Project page. | Holds across both checks. The native check opened an existing folder and created a child on disk. The browser found Add purpose and zero terminals after each action. |

Core tests passed with 653 passing and 18 ignored. All 57 host tests passed. The window type check, 127 UI tests, production UI build, Settings rows, layout alignment and guide checks passed. The native smoke run restored the project layout and terminal history after relaunch.

Package 2 is committed locally on `build/p2`. The working tree is clean. Both `core/target` and `host/target` were removed.
