# Review of 3 December 2026 — session

**Done.** New session replaces the New task modal. Press ⌘N on macOS or Ctrl+N on Windows and Linux, then Enter, to start the last agent in the project in front. The top-bar key opens the same menu.

## Where the old actions live

| Old action | Where it is available |
| --- | --- |
| Write a task | The bottom composer on a project board or in a part. An existing session also has Follow up. |
| Choose For later and save | Open the composer’s destination list with ⌘K, or Ctrl+Shift+K off the Mac, choose For later and submit. The sidebar lists the saved note. |
| Draw | The project toolbar opens the Draw pad. |
| Speak | The composer’s Talk key and the existing hold-to-talk shortcut. |
| Choose an agent | The composer’s agent mark chooses who receives its task. New session chooses which CLI opens. |

**Removed capability.** The modal let someone draft or save a note over any view, including before opening a folder and in a new folder without a plan composer. That project-independent entry point is gone. A tap of the configurable shortcut from another app now opens New session. Holding it still starts speech.

## Behaviour and photographs

| Item | Result |
| --- | --- |
| Top bar and dismissal | Done. The labelled key and platform shortcut open one anchored picker. Escape restores keyboard focus. A press outside dismisses it. |
| Project and agent selection | Done. The front project comes first, followed by last use. The project row shows the folder name. Installed, supported agents have their maker marks. The most recently started available agent has focus. Arrows, Enter, type-to-filter and Backspace work in the active list. |
| Start | Done. Choosing another project brings its workspace forward. Enter opens a new terminal tab in its selected pane. Tasktap uses its shell observer for supported commands and its existing empty-text adapter route for configured commands and agents without a shell observer. The terminal receives keyboard focus. |
| Empty state | Done. A machine without an available agent shows only “No agent command found on this machine”. With an installed agent and no known folder, the menu says “No project available”. |
| Direct sketch comparison | Unavailable. The supplied proposal page ends at item 20 and has no session stage. Stage 12 was photographed before coding. It supplies the nearest top-bar reference. The live composer picker supplies the menu reference named in the brief. |

The five final states are **rest, menu, projects, filter and terminal**. Each has a Chromium and a WebKit photograph at device scale 2 in `../shots/review-1203/built/session/`. The `references/` and `comparisons/` subfolders contain the references and unscaled pairs. The menu matches the composer’s 300 px width, 34 px rows and 8 px outer inset. It adds the project row and hairlines and uses the specified surface fill. A project named after its folder displays the same word twice, with the folder in the quiet tone. All names, the filter and the key fit in the photographed states.

The production UI used a real service and PTY with disposable copies of the owner’s plan. Stand-in executables in temporary homes exercised Tasktap’s Codex adapter and hook probe. The configured-command check also verified its extra argument and terminal focus. The cross-platform key checks ran in Chromium and WebKit on macOS. Installed Windows and Linux hosts and the native detached-window handoff were not exercised.

## Outside the launcher

- The shared Rust key table, generated TypeScript, host key tests and UI key handling carry the label and Ctrl+N. The service’s agent-health reply identifies commands its shell can observe. The wire and preference checks cover the change.
- Workspace chrome, settings, sheets, deck and model handle the key, surviving Follow up sheet, project recency, pane placement and focus. The shared capture module exposes the existing one-use window handoff and loses an unused prop.
- Existing page assertions, fixture setup and picture drivers use the session picker, project composer, Follow up or Draw. The native smoke, Windows VM, popup, speech, writing-field and shell harnesses received corresponding entry-point changes. The touched paths are listed by `git show --stat HEAD`.

## Verification

Each named page check ran separately. Commands in the page-check rows mean `node scripts/<name>.cjs` with the indicated flag.

| Command | Exit |
| --- | ---: |
| In `ui`, `npm run check`, `npm test`, `npm run build` | 0 each, 141 UI tests |
| `node --check` on each changed CJS file, `bash -n host/scripts/smoke.sh`, `git diff --check` | 0 each |
| `ruby scripts/workflows-test.rb` | 0, 13 tests and 409 assertions |
| `cargo fmt --manifest-path core/Cargo.toml --all --check` | 0 |
| Offline Cargo tests for `committed_typescript_is_current`, the complete protocol `wire` test and `the_settings_preferences_are_stored_refused_in_a_sentence_and_restored_by_delete` | 0 each, 24 wire tests |
| `cargo build --offline --manifest-path core/Cargo.toml --features fixtures --bin tasktap -j 2` | 0 |
| `popup-check` and `window-join-check`, each in Chromium and with `--webkit` | 0 each |
| `starting-check`, `windows-check`, `frames-check`, `models-check`, `late-cleanup-check`, `earlier-check`, `type-check`, `voice-check` | 0 each |
| `flat-check --sheets`, `project-start-check`, `project-picture-check --webkit` | 0 each |
| Two-engine real-service photographs, hook and focus verification, comparison generation and delivery comparison | 0 |
| `composer-check` | 1. Task routing and saving passed in both engines. The separate slash-key assertion fails in both. The project’s listener searches a container that excludes the composer. |
| `settings-rows-check` | 1. The session-key assertions pass. Six assertions across three configurations report that refusing an invalid start command leaves the partial value `claude --resum`. |
| `speech-check` | 1. The project composer’s recording row overflows the available width at both measured sizes. The partial transcript has zero width. |

The native app harnesses and PowerShell scripts were not executed. Both build target directories were absent at hand-back. `df -h /System/Volumes/Data` reported **926 GiB total, 813 GiB used, 76 GiB available, 92% capacity**.

The implementation and this record share one local commit on `build/rv-session`. Its full hash is available with `git log -1 --format=%H -- docs/build/review-session.md`. Model attribution is OpenAI Codex (GPT-6).
