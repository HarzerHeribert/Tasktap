# Many views, package P: a proof runs as its own process and its outcome is known

Branch `build/mv-proof`, from `build/same-page`. The owner on the study `document-service.md`, “A proof's last outcome: not built”: “Yes, build the terminal feedback safely into the app.” Before, “Run in a terminal” opened the person's login shell and the window typed the proof's command into it; the service saw an interactive shell and never learned that the command started, ended or with which status. Now the service runs the proof itself, sees its end, and keeps the outcome in the plan's record.

## Built

### The service runs a proof (`core/src/plan/prove.rs`, `core/src/terminal.rs`)

- A new call, `plan.prove { project_id, proof, terminal, seen }` (open to a device and to a session, as `package.launch` is), answers the terminal the proof runs in. It reads the command from the proof's entry as the plan holds it at that moment, never from the caller. `terminal` is minted by the caller: the same id again is the same press and starts nothing. `seen` is the command the window showed the person; when the entry holds another one now, the call is `conflict` (“The proof's command changed since it was shown. Nothing ran.”) and nothing starts.
- It starts a terminal of the existing kind `task` (whose exit the service already receives with its status), titled with the proof's name, in the project's folder, whose direct child is the person's login shell running the command: `$SHELL -l -c <command>`; on Windows `%ComSpec% /d /s /c <command>`, where a command holding a double quote is refused before anything runs, because the command prompt reads quotes by its own rules, which a command line written for a program cannot carry.
- Its end is the outcome: exit status 0 passed; any other status failed with that status; no status (a signal ended it) signalled; a stop of the terminal while it ran (its pane closed, its project closed, the service ending) interrupted, whatever status the child then ended with; a child that could not start failed without a status.
- After the end the pane goes on as the person's shell, with the existing mechanism that follows an agent's end (`shell_after`, now also given to a proof's terminal): the same pane, the run's output above, a prompt. A stopped run's terminal ends.
- One run of a proof at a time: while a proof's child runs, `plan.prove` answers that terminal and starts nothing, so a second press goes to the running terminal.

### The outcome is recorded (`core/src/plan/record.rs`, `core/src/store.rs`)

- A run is one line of the plan's record, written the way an agent's run is (`record_runs`, `flush_runs`): a line with action `started` when it starts, replaced by the line of its outcome, action `ran`, when it ends. Tool `Proof`, place the proof's key, thing its name, who `you` for the person or the agent's name for a session, and for a session its session and terminal, as every session's line. A new optional field `ProjectRecord.proof` (`ProofRun`) holds the run: `outcome` (`running`, `passed`, `failed`, `signalled`, `interrupted`), `command` (the command that ran, as the entry held it at the press), `terminal` (the proof's own), `started`, `ended`, and a failed run's `exit`.
- A run the service ended with itself (a crash, a kill) reads interrupted after the next start, with the time that start found it: the existing boot step that ends unfinished runs now also sets a proof's outcome and end.
- `plan.read` carries each proof's newest run line as `PlanItem.last_run` (read in the same pass over the record that already finds each entry's newest write). A proof whose command changed since its last run says so: the line keeps the command that ran.
- The command line tool reads it: `tasktap project read --at <proof>` prints `Run by: <writer>` and `Last run: passed at 2026-12-02 13:02 UTC, asked by the person.` (`failed with exit status N`, `failed to start`, `ended by a signal`, `interrupted`, `running since …`), or `Not run since its command changed. Its last run, of <command>: …`; a whole `read` ends with one such line per proof that has run. `tasktap project record` prints the line with its `proof` as JSON.

### Who wrote the command (`core/src/plan/writes.rs`, `core/src/plan/files.rs`)

A proof's file keeps who wrote its command: `Run by: <writer>` (`ElementBody::Proof.run_by`). The service sets it on every write, whatever the writer sends: the writer when the command is new or changed, the earlier writer when it is not (for a proof written before this, the entry's last writer). So the person renaming an agent's proof, or an agent changing only its sentence, never makes the command look like someone else's.

### Safe, in the owner's word: what holds and what proves it

| Rule | Where it is enforced | Proven by |
|---|---|---|
| The command comes only from the plan's entry as it stands at the press | `prove` loads the plan and reads `Run:`; the call has no command field, only `seen` to compare | `a_changed_command_says_so_and_no_write_runs_a_proof`: the command that runs after a change is the new one; `proof-check`: the service received the press with the proof's key and the shown command, and ran the entry's |
| The person sees the exact command before the press | the board shows the command beside the key; while the pointer or the keyboard is on the key the command is marked as what runs, and the key's hint says `Runs <command> in a new terminal beside the plan` (while it runs, `Shows the terminal <command> runs in`); the press sends the command it showed, and a different one now runs nothing | `proof-check` (both engines): the key's hint names the exact command, the command is marked under the pointer; the service test: a press that saw the earlier command is `conflict` and no terminal exists |
| Nothing runs without the person's press or an explicit command | `plan.prove` is the only way a proof's terminal starts; the window calls it from the key only, an agent from `tasktap project prove` only | the service tests: two proofs written by an outside agent, and one by an agent in a Tasktap terminal, start no terminal and write no run line |
| An agent writing or changing a proof's command never causes a run | no write path calls `prove` | `a_changed_command_says_so_and_no_write_runs_a_proof` (the person's change of the command, an agent's change of the sentence: no terminal, no line); `an_agent_runs_a_proof_only_by_its_explicit_command` |
| A proof written by an agent says who wrote its command where the command is shown | `Run by:`, set by the service; the agent's mark stands before the command on the board, `Run by:` in `read --at` | the service tests (`run_by` is the outside agent, then the person after the person's change while the agent changed the sentence); `proof-check`: “Command written by Codex” |
| One run at a time; a second press goes to the running terminal | `terminal::proving` | `one_run_at_a_time_and_closing_its_terminal_interrupts_it`: the second press answers the first terminal, no second terminal exists |
| Closing the pane ends the run and records it as interrupted, not failed | the window's close stops the terminal after its countdown; a stop while the child runs is `interrupted` | the same test: `terminal.stop` gives `interrupted` without a status, one line, and the terminal ends |
| Output is the terminal's own and is not copied into the plan | the record line holds the outcome, times, command and terminal, never output | the line's fields in every service test |

### Agents (decided from how the other verbs treat agents)

An agent may ask, by its explicit command only, and only from a Tasktap terminal: `tasktap project prove <proof>`. This follows from `tasktap package build <package-key>`, which already lets an agent in a Tasktap terminal start a run in a visible terminal through the service (`package.launch`, open to a device and a session); `plan.prove` has the same access. The run is recorded by the agent's name and session. Outside a Tasktap terminal the plan verbs write files and reach no service, so `prove` refuses (`A proof runs from a Tasktap terminal, where Tasktap starts it beside the plan and records its outcome.`, exit 64); an outside agent gets no new way to start a process. The start brief's command sentence says it (“Run a proof with tasktap project prove <proof>: it runs in a terminal beside the plan and its outcome shows on its board.”), and so do the help and `docs/project-command.md`. An agent can run any command in its own terminal anyway; what `prove` adds is that the run and its outcome are seen and recorded.

### The window

- **The proof's board** (`ui/src/workspace/part-canvas.tsx`, `ProofFace`; `board.css`): its sentence; its command between hairlines, with the mark of the agent that wrote it in a column before it, and the key “Run in a terminal” (its words kept: they are true); under them one row with the fact of its last run, in the same mark column the agent that asked for it. The fact is a still word in its tint with its time: “Passed 14:02” (patina), “Failed, exit 1, 14:02” (the failure tint), “Ended by a signal 14:02”, “Interrupted 14:02”, “Failed to start 14:02”, “Running since 14:01”, or “Not run since its command changed”; a run on another day names its day before the time. The fact's row stands before the first run too, empty, so that nothing moves when a run starts or its outcome arrives. No dot, no progress bar.
- **While it runs** the board carries the round's live sign for a place something acts at: the still tint and the one band of light as it begins (`data-live`, as an agent's live mark gives it), gone when the run ends.
- **The arrival**: a new run line (started, then its outcome) arrives in the fact's row as one of the round's arrivals: the word comes in (opacity and 3 px, `--t-row`) and is still; under reduced motion or still effects it is its end state with the round's still outline for a moment.
- **The press** (`board.tsx`, `runProof`): calls `plan.prove` with the proof's key, a fresh terminal id and the shown command; the new terminal opens in a pane beside the plan as before; when the proof runs already, the window shows its terminal instead, and the key's hint says so while it runs. The window types nothing into any terminal any more.
- **The Record** (`project-record.tsx`): a run is a line, “You ran “Plan reads””, whose tool column holds its outcome in its tint (“Passed”, “Failed, exit 1”, “Running” while it runs). Pressed, it opens (the house's fold) to its facts in two columns: Command, Outcome, Started, Ended, Took, Asked by, Terminal (“Show the terminal” while it is there, else “Closed”), and the key “Show on board”. Two runs in a row by one writer stand as one row that says how many, as every run of lines does.

### Repaired on the way

The Record offered “-1 more” under an opened run of two lines (it subtracted three from every run that was not shown whole). A run of three lines or fewer now shows no “more” row. `proof-check` asserts it.

## Turned

- **The person's mark.** The person's own runs carry no mark, as the person's entries, rows and Record lines carry none anywhere in the window; the mark column stays and the hint says who. An agent's run carries the agent's mark.
- **The live sign comes from the run's line, not from a live mark.** The service's live marks are agents' (`LiveMark.agent`); the person has no glyph, and a run is not an agent. The board is live while its newest run line says `running`, which needs no new word in `LiveWord` and holds for every window, since the line is in the record. The record learns the start at once (the started line is written before the call answers).
- **`seen`.** The brief asks that the person sees the exact command before the press; the window can only show what it last read. The press therefore names what it showed, and the service runs nothing if the entry now holds another command. The command still comes only from the entry.
- **`Run by:` in the proof's file.** The entry's `By:` names its last writer, which a sentence change or a rename moves; who wrote the command needs its own line to stay true.
- **Ctrl-C** typed into a running proof's terminal reaches the command as it would in any terminal: it ends “by a signal” or fails with the shell's status (130), depending on the shell; it is not the person closing the pane and is not called interrupted.
- **Folder.** A proof runs in the project's folder, also when an agent working in a worktree asks for it: the outcome on the board belongs to the project.
- **The pane after the run** takes the shell's name as its title, as an agent's pane does when its shell follows.

## Seam

- **For the Document view (`build/mv-doc`)**: a proof's last outcome is `PlanItem.last_run` in `plan.read` (a `ProjectRecord`, absent before the first run), with the run in `last_run.proof` (`ProofRun`). Render it in words like this, with `command` the proof's current `element.body.run` and the time in the person's clock (`hour: numeric, minute: 2-digit`, the day first when it is not today):
  - no `last_run`: nothing (the Document says how it is proven, as now);
  - `proof.outcome == "running"`: “Running since ” + `proof.started`;
  - otherwise, `proof.command != command`: “Not run since its command changed” (no time; the outcome belongs to the command that ran);
  - `passed`: “Passed ” + `proof.ended`;
  - `failed` with `exit`: “Failed, exit ” + `exit` + “, ” + `proof.ended`; without `exit`: “Failed to start ” + `proof.ended`;
  - `signalled`: “Ended by a signal ” + `proof.ended`;
  - `interrupted`: “Interrupted ” + `proof.ended`.
  Who asked: `last_run.who` (`you` for the person, else an agent's id). Who wrote the command: `element.body.run_by`, else `element.author`. The words are also in `ui/src/workspace/proof-run.ts` (`proofFact`, `outcomeWords`), which the Document may import or copy.
- **For the join with `build/mv-draw`** (also changes the plan's verbs and protocol types), my hunks there: `core/proto/src/call.rs` one line (`PlanProve` after `PackageLaunch`); `core/proto/src/lib.rs` two lines (`mod proofs`, `pub use proofs::*`); `core/proto/src/project.rs` three fields (`ProjectRecord.proof`, `PlanItem.last_run`, `ElementBody::Proof.run_by`); the new types in `core/proto/src/proofs.rs`; `core/proto/tests/wire.rs` (the call count 125 → 126 and `plan.prove` in the device-or-session list) and `core/proto/tests/project/wire.rs` (one example and the new fields); `docs/core-design.md` (the call count 124 → 125, the plan writes row, one row for `plan.prove`); `core/src/roles/project.rs` (the `Prove` verb, `run_by: None` in `proof`, the help lines, `read`'s proof lines). If both add calls, the counts add up; `core/proto/protocol.ts` and the samples are regenerated with `BLESS=1 cargo test -p tasktap-proto`.
- `core/src/plan/record.rs` `Written` is now a triple (the proof runs beside the newest writes and births).

## Outside my files

Each the smallest hunk: `core/src/terminal.rs` (a `proof` on a live terminal, its outcome at the child's exit, `start_proof`, `proving`); `core/src/store.rs` (the boot step that interrupts unfinished runs); `core/src/plan.rs` (the module, the field, `last_run` on items); `core/src/plan/writes.rs` (`run_by`); `core/src/plan/files.rs` (`Run by:`, a helper shared with `By:`); `core/src/plan/challenge.rs`, `core/src/plan/stages.rs` (test literals); `core/src/plan_runs.rs` (one sentence of the start brief); `core/src/calls.rs` (the dispatch line); `ui/package.json` (the new unit test in `check`); `ui/src/workspace/board.tsx` (`runProof`, a proof's board live while it runs); `scripts/ci-pages.sh` and `scripts/workflows-test.rb` (the new check in the board lane, both engines); `scripts/part-canvas-check.cjs` (its proof step described the old design, a command typed into a new shell: it now asserts that the press asks the service with the proof's key and the shown command and types nothing).

## Waits

- Windows is not run here: the Windows path (`cmd.exe /d /s /c`, the double-quote refusal) is written and unproven on a Windows machine. The service tests that end with a status use `exit 0` and `exit 3`, which both shells read alike, and the long run uses `ping` on Windows; the signal test is `#[cfg(unix)]` because Windows has no signals.
- The page check runs the window beside a real service with fixture records, so the terminal pane the press opens is not attached to the real terminal there; the service tests prove the terminal (its title, folder, shell after).

## Done when

1. The service runs a proof: `core/tests/proofs.rs` `a_pressed_proof_runs_in_its_own_terminal_and_its_outcome_is_recorded` (passed, failed with 3, the terminal named, in the project's folder, going on as the shell, the same press again starting nothing).
2. The outcome is recorded: the same test and `a_run_the_service_ended_with_itself_is_interrupted`, `a_signal_ends_a_run_without_a_status` (unix), `one_run_at_a_time_and_closing_its_terminal_interrupts_it`, `a_changed_command_says_so_and_no_write_runs_a_proof`; `read --at` and `read` in those tests.
3. Safe: the table above.
4. The window: `scripts/proof-check.cjs` (board lane, both engines), photographs in `/Users/eneas/projects/tapped-work/shots/proofs/`.
5. For the other views: Seam above.
6. Checks: the service tests above, `an_agent_runs_a_proof_only_by_its_explicit_command`, `ui/src/workspace/proof-run.test.ts`, `proof-check`.

## Photographs

On a copy of his real plan (`tapped-review`), served by this branch's service, Chromium and WebKit at device scale 2, with two short proofs of the check's own (`sleep 1.5; exit 0`, `sleep 0.5; exit 1`) written by an outside agent: `/Users/eneas/projects/tapped-work/shots/proofs/` — `0-core-canvas` (the Core's canvas), `0-own-the-service-s-tests-pass` (his own proof, never run here: Claude Code's mark before its command, the fact's row empty), `1-before`, `2-preview` (the pointer on the key, the command marked), `3-running` (live tint and band, “Running since”), `4-passed`, `5-failed`, `6-changed` (the person changed the command: no mark, “Not run since its command changed”), `7-record` (the run opened to its facts).

## Verification

On the branch's code after the window's last change (30f49818), each page group with its own fresh short `RUNNER_TEMP` and `CI=true`, one after another, while three other packages verified their own branches on the same machine (load about 14).

| Command | Exit | Minutes |
| --- | --- | --- |
| `cargo fmt --check` (core) | 0 | under 1 |
| `cargo clippy --workspace --all-targets -- -D warnings` (core) | 0 | 1 |
| `cargo test --workspace --no-fail-fast` (core; 708 tests, 6 of them new in `core/tests/proofs.rs`) | 0 | 3 |
| `npm run check` (ui; 112 tests, 3 new in `proof-run.test.ts`) | 0 | under 1 |
| `npm run build` (ui) | 0 | under 1 |
| `node --check` on every `scripts/*.cjs` | 0 | under 1 |
| `ruby scripts/workflows-test.rb` | 0 | under 1 |
| `scripts/ci-pages.sh workspace-pages` | 0 | 10 |
| `scripts/ci-pages.sh layout` | 0 | 9 |
| `scripts/ci-pages.sh integration false` (its board lane runs `proof-check` in both engines) | 0 | 11 |
| `scripts/ci-pages.sh integration true` | 1, then 0 | 12, 12 |
| `scripts/ci-pages.sh behavior` | 0 | 1 |
| `node scripts/render-site.cjs` | 0 | under 1 |
| `node scripts/verify-pages.cjs --fresh --stamp` | 0, PASS | under 1 |

- `integration true` failed once in `countdown-check` (Chromium): after ⌘⌫ on a terminal running `tail -f` its countdown did not appear within 8 s. Its board lane had passed, and the same check had passed in `integration false` minutes before. Reproduced six times on the same code and load (`countdown-check`, three runs in each engine): six passes; then the whole `integration true` lane ran again and passed. The step closes a shell terminal that runs a typed command, a path this package does not change (`terminal.runs`, the window's close, the countdown); it is recorded here as not reproduced, not as explained.
- The first full pass also failed once, in `part-canvas-check`: its proof step described the old design (the press typed the command into a new shell, and the key's hint said “in a new terminal”). The hint keeps “new” where it is true and the check now asserts the press asks the service; both were repaired before the pass above (30f49818).
- `render-site` rewrites the three photographs of the drawing pad on every run (their pixels differ from run to run while its inputs' hash is the same); its refresh is committed (25eac5bb), and `verify-pages` passes on what is committed.
