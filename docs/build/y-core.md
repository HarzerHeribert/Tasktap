## Built

The repaired service used **103 file descriptors** on the owner’s project, down from **256**. Map code and repeated plan reads succeeded. Ten terminals and another window connection brought the count to **154**.

The plan watches its documents, pins, referenced assets and checkout HEAD. Map code prioritizes mapped code and source folders. It excludes generated output, Git data, agent folders, Git-ignored directories and nested working copies.

If a watcher cannot start, Tasktap releases its registrations, logs the fallback once and reads on demand. A failed board save gives a recovery step. **Details** holds the OS diagnosis, including when the window receives an older core’s error format.

## Learned

| Read-only measurement on `/Users/eneas/projects/tapped` | Original core | Repaired core |
| --- | ---: | ---: |
| Open descriptors | 256 | 103 |
| All entries reported by `lsof` | 260 | 107 |
| Directory entries | 218 | 69 |
| Kernel queues | 9 | 5 |
| Map code and the following plan read | Both failed | Both passed |

The installed process had 261 entries, 217 directories and nine queues. For the table, macOS denied both throwaway services writes to the project. The repaired service read the same revision 200 times and counted 619 unmapped sources.

| Synthetic project, service process only | macOS descriptors | Linux descriptors | Windows handles |
| --- | ---: | ---: | ---: |
| Additional subscribed window | 1 | 1 | 1 |
| First terminal | 5 | 5 | 8 |
| Ten terminals together | 50 | 50 | 71 |
| One fixture agent session, including its terminal | 5 | 5 | 7 |
| Peak sampled every 10 ms | 114 | 80 | 247 |

At peak, macOS had **3,982 descriptors free** and Linux had **4,016** under the service limit of 4,096. Windows counts kernel handles with `GetProcessHandleCount`.

## Turned

- macOS uses exact vnode registrations on a kqueue. The previous backend could recursively register new children of a nonrecursive directory watch. Watching exact names avoids FSEvents and keeps CoreFoundation out of CLI and fixture processes. `otool -L` confirmed the core links only libiconv and libSystem.
- Per project, the plan allows 96 live paths and Map code allows 64. Map code’s search for 24 nearby source folders stops at six levels or 512 entries. Reopening Map code reads eligible source beyond that limit, as described in the guide. The standalone CLI wait checks its requested answer or picture every half second.
- Across projects, registrations share up to 1,024 slots, with four slots per watcher reserved for backend overhead. On Unix the allowance is also capped at half the effective soft limit. Only the service raises its soft limit toward the hard limit, up to 4,096. Linux uses one inotify instance per active watcher and one watch per selected directory. Windows uses nonrecursive directory-change notifications. Both fall back to on-demand reads if the OS refuses registration.

## Waits

The native smoke script could not time capture frames or request the page microphone while the display was asleep or locked. The headless capture and speech checks ran.

## Stand-ins

None in the shipped repair. The load test uses the repository’s fixture agent and terminal with a temporary home.

## Done when

- **Large-project workload holds.** `cargo test --test file_handles -- --nocapture` completed 200 board moves, ten terminals and one agent in a project with 20,000 files in 3,000 generated folders. Outside saves woke the plan reader and marked mapped source as changed. A write inside a Git-ignored folder caused zero registry wakeups and zero additional resting handles. The asserted bounds are below 160 Unix descriptors and 400 Windows handles.
- **Exhaustion and recovery hold.** With both Unix limits fixed at 48, the suite saved a move after watch setup failed. It then exhausted the remaining descriptors with sockets, checked the failure sentence and OS details, released the sockets and read the saved move through a new connection.
- **Real-project comparison holds.** `TASKTAP_MEASURE_PROJECT=/Users/eneas/projects/tapped cargo test --test file_handles measure_read_only_project -- --ignored --nocapture` ran against the repaired core and, with `TASKTAP_MEASURE_EXE`, the executable from starting revision `14666fea`.
- **Build and platform checks hold.** Both `core` and `host` passed `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings` and `cargo test --workspace --no-fail-fast` on macOS. The core suite passed on Linux ARM64 in a disposable offline container and on Windows 11 ARM64 in a temporary checkout on `tasktap-win`. Windows also passed formatting and strict Clippy. Its build folders were removed. An intermediate Windows run timed out in the terminal echo test. The final full run passed it.
- **Window and guide checks hold.** The UI passed `npm run check` and `npm run build`. `node scripts/window-join-check.cjs` and `node scripts/board-hands-check.cjs` passed both with and without `--webkit`, including a refused drag with the old OS error and expandable Details. The words, guide, project-surface and project-registry scripts passed.
- **Native smoke holds.** The first run timed out during capture timing and missed the slow-start paint deadline. The isolated startup check and full `host/scripts/smoke.sh` rerun passed. The page reported its first paint in 1,991 ms with the core delayed ten seconds.
- **Local delivery holds.** `build/y-core` is committed and clean. Both `core/target` and `host/target` have been deleted.
