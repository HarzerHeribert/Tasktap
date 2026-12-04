# Package 6. Packages, send-off and results

## Built

- A part’s Packages view shows Outcome, Not handling, Cleared first and Pieces to reuse. A person can edit the brief, mark it ready and choose a worker. Build and saying “Build the clock face” use the same launch path.
- Each build gets a Git worktree, its own branch and the picture agreed at launch. Build checks dependencies, changed agreements and outstanding results. Align52 enforces all three Sending off work settings when an agent asks to start another worker.
- A result shows Built, Learned, Turned and Waits beside the saved picture. Open reveals the worker’s copy. Keep accepts the code and returned plan edits together. Discard removes the copy and its build output. A person can undo a returned plan turn before Keep.
- Agents can post Handoff, Heads-up and Claim on a package. Outside a package, `align52 project note` proposes a decision the person can take or leave.
- Two fresh readers check ready packages and returned builds. The person answers marks on the part. The helper’s result line appears in the package and notch. Settings includes the reviewer prompts’ Apache 2.0 notice. The user guide covers the new actions.

## Learned

- A worker can build from committed code while the person has uncommitted plan edits. A content-addressed copy of the agreed picture lets the result show the original after the project changes.
- Git can refuse Keep when the person has edited a destination file. The fixture retained that edit, kept the plan untouched and succeeded on retry. A separate test killed the core after Git advanced and verified that restarting completed the accepted plan.
- The installed Codex CLI also completed a ready copywriting package in its own worktree and temporary home. Through the local Ollama endpoint it returned “Built: INDIGO MARIGOLD”.
- The installed Ollama model, `qwen3:4b`, completed both kinds of fresh-eyes check. It identified an undecided harbour, but also produced vague marks. The findings need the person’s judgment. On the returned clock build, its summary was “Hours appear. (Nothing waits.)”.

## Turned

- A dependency counts as finished after Keep. A worker returning a result leaves its dependents waiting. Package builds require a Git project with an initial commit, even when ordinary tasks run in place.
- Marking a package ready is the review trigger. A small “Do it and note it” proposal costs no review calls. Two independent readers share the same input, with room for two clarity marks and three undecided-case or user-data marks.
- The package’s agreed picture takes precedence, followed by its part’s picture and then an agreed picture on a step, state or look. The brief names the saved copy. Open in the result reveals the worktree. Open in the notch keeps its existing session shortcut.
- Workers may submit structured plan edits or return the four headings as text. A text-only turn becomes a pinned decision with an undo edit. Undo applies to the turn’s plan edit. Discard applies to the whole worktree.
- Added `package.activity`, `package.dispatch`, `package.report`, `package.post`, `package.review` and `package.undo` for run history, agent-authorized dispatch, structured returns, messages, reviewer selection and pending turns. The existing Build, Result and settlement calls retain their shapes.
- A local receipt pairs the proposed plan edits with the Git destination commit during Keep. Recovery checks each file before writing it. An agent that changed plan files directly must submit those changes through its report.

## Waits

- Live ChatGPT sign-in and reviews on a second agent’s paid service remain unverified. In a temporary home, sign in to ChatGPT, select it in Settings › Models, enable fresh eyes and the result line, mark a package ready and return a build. Verify two readers at each stage and one result line. To check the alternative, disconnect the helper, sign in to a different review agent in that home and select **Check with fresh eyes**.
- Package 9 owns the final site screenshot refresh. The guide check reports the earlier screenshot stamp.

## Stand-ins

- `ui/src/workspace/package-result.tsx` displays saved SVG and raster images directly. Other media show their filename and caption until package 5 supplies its picture renderer.
- `core/src/calls.rs` retains the existing `registry.read` and `home.numbers` stand-ins for packages 7 and 8. Package 6 records the package, result, picture-match answer and settlement for those consumers.

## Done when

| Requirement | Verdict and evidence |
| --- | --- |
| A ready package is built by a worker that never touched the person’s working folder. | **Holds.** `cargo test --test packages` started a fixture worker with ordinary isolation switched off. Its code and build output appeared in its own copy. The project kept its original code until Keep. The voice test dispatched the same package and discarded the copy. The opt-in test `codex_builds_a_ready_package_on_ollama_in_a_temporary_home` also passed with the installed CLI. |
| The result is shown beside its agreed picture, and Keep puts the code and the plan change into the project together. | **Holds.** `node scripts/packages-check.cjs` checked the four headings, decoded the saved SVG, measured its position beside the result and exercised its controls. The package Rust tests checked Keep, conflict, retry, interruption, cleanup and Discard against a real Git repository. |
| A package that depends on an unfinished one does not start. | **Holds.** `worker_and_ready_dependency_keep_code_and_plan_together` refused the alarm package while the face was unfinished and allowed its original request after Keep. |
| Marking a plan ready returns a handful of marks, and no tokens of the working agent were spent on them. | **Holds.** `marking_a_package_ready_uses_two_fresh_readers_and_no_worker` observed two distinct helper requests and zero worker launches. `marking_ready_on_installed_ollama_returns_marks` exercised the real local model. The fallback fixture rejected the worker as its own reviewer and recorded two independent processes for the selected alternative. |

Verification on macOS passed Rust formatting, Clippy with warnings denied, the core workspace suite (503 passed, 25 skipped by default), the UI type check, all 85 UI tests and the production build. The package, Project surface, Models, Settings, earlier-core and guide browser checks passed.
