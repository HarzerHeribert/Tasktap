## Built

The Project tab counts code with **No part yet**. A person can place it directly, accept a helper’s suggested part or choose a mapping agent. Each part shows its code, the last Align52 session that changed it when known, and the current source. A named declaration opens at its current line.

Mapped files keep their part through a run. New files inherit their folder’s part or, for a worker, its package’s part. An answering stop hook keeps a turn with unplaced edits open and lists the pieces to place. An outside edit marks its part. **Reconcile** reads the changed code and proposes revised plan text. **Take** accepts the text and records the code’s fingerprint. The user guide covers these actions.

## Learned

- Git’s nested ignore rules affect both discovery and writes. In a repository fixture, editing an ignored build file left the stop free, and trying to map it returned an explanation.
- With a plan that specified a 12-hour clock and source that specified 24 hours, the local Ollama model `qwen3:4b` proposed “The core displays time on a 24-hour clock.” Taking the proposal updated the plan and cleared the mark. A model can also return the existing sentence, which Align52 now detects.
- Named edit tools, patches and literal shell destinations provide file attribution. A shell program can write files its hook never names. Align52 can detect a change to mapped code in that case, but cannot identify the session responsible. The installed Claude Code and Codex clients passed the repository’s native hook check with temporary homes and a loopback model.

## Turned

- Ownership and SHA-256 fingerprints live in `.align52/project/code.json`, created on the first mapping. Session attribution stays in the machine’s SQLite store. Worker-only files use the main folder’s contents as their comparison point until Keep.
- A named declaration owns its bytes, an exact file owns the remainder, and the nearest mapped folder owns other descendants. An ambiguous declaration requires a qualified name or a file mapping. Initial discovery uses source extensions, known build filenames and shebangs. Git’s ignore rules apply. Other file types can be mapped explicitly.
- Added `registry.map`, `registry.show`, `registry.watch`, `registry.suggest` and `registry.reconcile`, plus a completed-write hook event. The CLI gained `project map`, `project unmapped` and `project propose change`. Registry reads are paged, and windows share helper answers for identical inputs.

## Waits

The joined send-off and Keep flow needs package 6. To verify it, send a package that names one part, create a source file outside any mapped folder in its worker, and finish the turn. It should finish without asking for a part. Choose Keep, open the part and check that the file names the worker session as its last change.

The guide passed at six sizes. Its checker still reports the existing site pictures’ older source stamp. Package 9 owns their refresh.

## Stand-ins

`core/src/registry.rs` exposes `Registry::sent_off(session_id, package_key)` for package 6’s launcher. The test in `core/src/registry/runs.rs` supplies the package and copies worker bytes into a temporary main folder. Package 6’s launcher should call this method as soon as it has the session ID and package key. Keep supplies the actual file in the main folder.

## Done when

1. **A change across three parts inherits its owners — holds.** In `core/`, `cargo test --test registry a_single_tool` checked one tool call across Core, Workspace window and Speech. Two folder mappings and one file mapping identified all three owners and the writing session.
2. **An outside edit marks its part and Reconcile proposes the plan change — holds.** `node scripts/project-registry-check.cjs` exercised mapping, the outside-edit mark, the proposal and Take in the browser. It also passed with a real local model. To repeat it, set `ALIGN52_TEST_OLLAMA` to the local Ollama server’s `/v1` address and `ALIGN52_TEST_MODEL=qwen3:4b`.
3. **A turn with changed, unplaced code is held and lists it — holds.** In `core/`, `cargo test --test registry a_stop_lists` held two successive stops and released the turn after the CLI mapped the file. `cargo test --test own_model a_held_stop` checked that the hook printed the helper’s likely part beside the filename.
4. **Opening Align52’s own project counts unmapped code and blocks nothing — holds.** `node scripts/project-registry-check.cjs` opened a local clone, compared the displayed count with the core’s count, and navigated to Core → Packages with all 446 files still unplaced.

On macOS, Rust formatting and Clippy passed. The full core workspace passed 504 tests with 22 ignored by default. The window passed its type check, all 85 tests and its production build. The Project surface, Composer, model picker and earlier-core browser checks passed.

All changes are committed locally on `build/p7`. The working tree is clean. Both `core/target` and `host/target` are absent.
