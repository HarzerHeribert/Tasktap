# Tasktap

Tasktap gives you and your coding agents a shared picture of what to build. Your agents keep working in their terminals, and the project board shows what they plan and do: the purpose, audience, finish and scope in Vision; the parts, their drawings and a second agent's challenge in Plan; the packages that workers build in terminal panes you can see in Build. What an agent writes through `tasktap project` holds at once with the agent's mark and a new mark until you have seen it. You change anything on the board, and Take back undoes any change in one step. A clean build is kept with its plan changes, and Discard takes the build back. Nothing on the board waits for you: an agent that wants your word asks in its terminal.

Open a part's Screen drawings to see its pictures. The agent that drew a part answers each point of a challenge, and Test assumption sends an assumption to a disposable copy. A package brief records Outcome, Left out, Already settled and Reuse.

Tasktap opens on the project you used last, with its board and terminals. For later and a find field over finished tasks stand in the sidebar beside Scratch. Settings › Agents assigns the drawing, challenge, build and result-checking roles and shows each agent's usage. Settings › Models configures the helper and compatible local agents.

- [User guide](site/docs/index.html)
- [Rebuild plan](docs/rebuild-plan.md)
- [Host and distribution](host/README.md)

## The three parts

| Folder | Responsibility |
| --- | --- |
| [`core/`](core/README.md) | The Rust service `tasktap` manages the project’s plain plan files, device records in SQLite, terminal processes, agent hooks, questions, packages and results. The core serves one data folder on a private local socket (a named pipe on Windows) and keeps running when the windows close. |
| `ui/` | The workspace window and notch share a Preact client written in TypeScript and built with Vite. The core owns project records. The window remembers local choices and recovers unsaved sketches from browser storage. The protocol types come from `core/proto/protocol.ts`, which the core generates. |
| [`host/`](host/README.md) | The Tauri v2 host provides the workspace window, activity count, voice capture, menus and global shortcuts on Mac and Windows. The host bundles the core and the built pages, starts the core on demand and connects both pages to the core. |

The core is tested on Linux, macOS and Windows. The host runs on the Mac and on Windows 11, where a tab at the top of the screen and an icon by the clock take the notch's place.

## Build, test and run

The Mac build needs stable Rust, Node 22 and macOS 13 or later. Windows build instructions are in the host guide.

    # The core: format, lint, tests against the real service
    (cd core && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test --workspace)

    # The interface: types and tests
    (cd ui && npm ci && npm run check)

    # The app: builds the pages, the core and the host
    host/scripts/build.sh
    open "host/target/bundles.noindex/release/bundle/macos/Tasktap.app"      # or: host/scripts/build.sh --open

    # The host: format, lint and the notch geometry tests (after building the embedded pages and core)
    (cd host && cargo fmt --check && cargo clippy -- -D warnings && cargo test)

    # The headless browser the page checks use (once)
    npm ci && npx playwright install chromium

    # The pages on fixture records, with no app: every list keeps its columns
    node scripts/align-check.cjs

    # The real app on a fixture agent, in a temporary data folder: PASS or FAIL per promise
    host/scripts/smoke.sh

`smoke.sh` runs the app in passive mode during its checks. The smoke suite needs a desktop session and expects zsh. CI runs verification on pull requests, pushes to `main` and `rebuild*` branches, and manual dispatch.

More, each described at the top of its file: `host/scripts/measure.sh` (idle cost, launch, typing delay), `core/scripts/measure.sh`, `core/scripts/live-agents.sh` (the real agents, on your own accounts; never part of CI), and under `scripts/` the page renderers `motion-pages.cjs`, `instrument-shots.cjs`, `light-sheet.cjs` and `motion-fidelity.cjs`.

## Where things are decided

- [docs/rebuild-plan.md](docs/rebuild-plan.md): the second rebuild plan: the shared surface for a person and their agents, what was decided and cut, and the build order. The first plan (why the rebuild, its phases and their state) is in that file's git history.
- [docs/core-design.md](docs/core-design.md): the specification of the core and its protocol.
- [docs/rebuild-inventory.md](docs/rebuild-inventory.md): the historical inventory of Tasktap 1.2.
- [UI rules](docs/ui-rules.md) and the [Prism drawings and motion](docs/design/prism-hand.html) describe the current interface. The [Instrument designs](design/ui-directions/NOTES.md) and [motion lab](design/motion-lab/NOTES.md) document earlier design work.
- [trials/tauri-notch/RESULT.md](trials/tauri-notch/RESULT.md): the trial that decided on one host.

## The public site

`site/` is the product page and a short guide at <https://harzerheribert.github.io/Tasktap/>, in the app's own look, published from `main` only. The checked-in assets under `site/app/` include the notch page that plays at its top, the motion engine, the token file and the pictures, all made by `node scripts/render-site.cjs` on a Mac after `(cd ui && npm run build)`. `python3 scripts/build-site.py` assembles the site into `build/pages/` and refuses anything incomplete or private, and `node scripts/verify-pages.cjs` exercises the result. The installed app does not need Python.

## License

Tasktap is source-available under Apache License 2.0 with the Commons Clause. Use, modification, and free redistribution are permitted under those terms. Selling Tasktap or a service whose value comes substantially from Tasktap requires separate permission. Third-party tools retain their own terms. [Full license](LICENSE)

The terminal's typefaces ship with the app under their own licences, in `ui/public/licenses/`.
