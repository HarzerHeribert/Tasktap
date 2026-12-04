# Review of 3 December 2026 — later

**Cross-project finished-task search is now gone.** The search field on For later was the only place in the window to search finished tasks across all projects (and the only place to open a report for an archived task once its terminal tab was closed). Per the brief, the page was removed with no replacement so the owner can decide whether a cross-project search is wanted.

## Where else a finished task can be found

| Place | What it shows | Limit |
| --- | --- | --- |
| Project Record (`Project › Record`) | Every task run in that project records a `Run` entry (`thought/<id>`). Clicking it opens the task’s `ResultPane` (`open({ kind: 'review', thought, report: true })`). | Single project only; no text search (only `All` / `Rules` filter); works only while the thought is still in the live snapshot (`records.thoughts`), falling back to a plain historical record line once aged out into `history`. |
| Project Build / Packages (`Project › Build` or a package entry) | Renders `ResultDetail` directly for package build runs and offers `Review changes` (`ResultPane`). | Single project and package builds only. |
| Open terminal strip (`ResultStrip`) and Session details (`⌘I`, `SessionSheet`) | While the terminal tab is open, the strip under it shows the latest summary and `Review changes` (when workdir changes exist). Session details lists every turn of that session (loading older turns via `past.ts` / `history`) with its prompt, questions, result summary, and `Review changes` for pending workdir changes. | Single open session only; unreachable once the terminal tab is closed. |

## What was removed and changed

| Item | Result |
| --- | --- |
| Page and styles | Done. Deleted `ui/src/workspace/later.tsx` (`ForLater` removed; `EmptyWindow` moved into `ui/src/workspace/main.tsx`). Removed `.saved-tasks`, `.saved-row`, `.saved-title`, `.row.saved`, `.find`, `.st[data-s=later]`, and the hidden `"Save for later"` sizer `.task-actions > .key::before` across `ui/src/workspace/window.css`, `ui/src/parts.css`, `ui/src/workspace/project.css`, `ui/src/scroll.ts`, and `ui/src/tokens.css`. |
| Sidebar, view and top bar | Done. Removed the "For later" row from `ui/src/workspace/sidebar.tsx`. The sidebar now ends with open projects, `New project`, and `Scratch`, with nothing taking the freed place and no notice that the page is gone. Removed view `'later'`, its top-bar title, and its Edit-menu find label from `ui/src/workspace/main.tsx`, `ui/src/workspace/model.ts`, and `ui/src/workspace/chrome.tsx`. |
| Bottom composer and outcomes | Done. Removed "For later" from `ui/src/place.ts`, `ui/src/place.test.ts`, and `ui/src/capture.tsx`, along with the `"Save for later"` submit label, the `'later'` icon and state mark (`ui/src/ui.tsx`), unused `cap.moving` / `placeArgs`, and the `SendTo` sheet (`ui/src/workspace/sheets.tsx`, `ui/src/workspace/model.ts`). Updated background hold-to-talk in `ui/src/workspace/main.tsx` to target the last open folder, else an open folder, else Scratch instead of saving `{ mode: 'note' }`. |
| Fallback project name (`projectName`) | Done. Things without a project can still exist as `LOOSE` terminals (e.g. agent sign-in), terminal open errors in `Deck`, or historical records whose project is absent. `projectName` in `ui/src/page.ts` now falls back to the Scratch project’s stored name (or `'Scratch'`), matching what the sidebar and top bar already use (`ui/src/workspace/deck.tsx` simplified to call `projectName(project)` directly). |
| Unused service and protocol code | Done. Removed `thought.update` (`call::ThoughtUpdate`, `args::Assign`, `calls::update`, `Event::Pick`), regenerated `core/proto/protocol.ts`, and updated `docs/core-design.md`, `core/proto/tests/wire.rs`, `core/tests/state.rs`, `core/tests/questions.rs`, and `core/tests/agents_usage.rs`. Kept `ui/src/workspace/past.ts` and the `history` RPC because `SessionSheet`, `ResultPane`, and `model.ts` still read older session turns from them. Kept `Mode::Note` in the stored `Thought` schema so existing saved notes deserialize without migration and remain hidden. |
| Sketch comparison | Unavailable. The proposal page (`review-fixes-1203/index.html`) covers items 01–20 and has no stage for For later; the owner screenshot (`shots/review-1203/97.png`) showed the removed page. |

## Photographs

Captured at device scale 2 (`1440×900`) in both Chromium and WebKit against the built UI and the built fixture `align52` service on a disposable copy of the owner’s plan, saved in `../shots/review-1203/built/later/`:

- `sidebar-chromium.png`, `sidebar-webkit.png`, `sidebar-crop-chromium.png`, `sidebar-crop-webkit.png`: sidebar ends cleanly with open projects, `New project`, and `Scratch`; no `For later` row, no empty gap, no stray notice.
- `composer-places-chromium.png`, `composer-places-webkit.png`, `composer-places-crop-chromium.png`, `composer-places-crop-webkit.png`: bottom composer with its place list opened via `⌘K`, showing only open folder projects (`align52`, `fieldnotes`, `ledger-api`) and `Open a folder…`, with no `For later` row and identical layout in both engines.

## Hunks outside the core UI files and check scripts touched

- Service, protocol, tests and spec table: `core/proto/src/call.rs`, `core/proto/src/args.rs`, `core/proto/protocol.ts`, `core/proto/tests/wire.rs`, `core/src/calls.rs`, `core/src/state.rs`, `core/tests/state.rs`, `core/tests/questions.rs`, `core/tests/agents_usage.rs`, `docs/core-design.md`.
- Check scripts touched (kept minimal for joining with `rv-joined`):
  `scripts/composer-check.cjs`, `scripts/craft-scenes.cjs`, `scripts/earlier-check.cjs`, `scripts/flat-check.cjs`, `scripts/motion-pages.cjs`, `scripts/page-microphone.cjs`, `scripts/popup-check.cjs`, `scripts/project-surface-check.cjs`, `scripts/rows-native-check.cjs`, `scripts/speech-check.cjs`, `scripts/state-pictures.cjs`, `scripts/surface-shots.cjs`, `scripts/type-check.cjs`, `scripts/voice-check.cjs`, `scripts/window-detail-check.cjs`, `scripts/window-join-check.cjs`, `scripts/z-shell-check.cjs`, `scripts/z-shell-native.cjs`.

## Verification

| Command | Exit |
| --- | ---: |
| `cd ui && npm run check && npm run build` (includes `tsc -p .` and `npm test`, 141 tests) | 0 |
| `node --check` on all 18 touched `scripts/*.cjs` files | 0 |
| `ruby scripts/workflows-test.rb` (13 runs, 409 assertions) | 0 |
| `cargo fmt --manifest-path core/Cargo.toml --all --check` | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml -p align52-proto -j 2` (33 tests) | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml --test state --test questions --test agents_usage -j 2` (56 + 32 + 6 tests) | 0 |
| `cargo clippy --offline --manifest-path core/Cargo.toml -p align52-proto --all-targets -- -D warnings` | 0 |
| `cargo clippy --offline --manifest-path core/Cargo.toml -p align52-core --lib --bins --test state --test questions --test agents_usage -- -D warnings` | 0 |
| `cargo build --offline --manifest-path core/Cargo.toml --features fixtures --bin align52 -j 2` | 0 |
| `node scripts/window-join-check.cjs` and `node scripts/window-join-check.cjs --webkit` | 0 each |
| `node scripts/composer-check.cjs` (both Chromium and WebKit) | 0 |
| `node scripts/z-shell-check.cjs --chromium` and `node scripts/z-shell-check.cjs --webkit` | 0 each |
| `node scripts/earlier-check.cjs` and `node scripts/earlier-check.cjs --webkit` | 0 each |
| `node scripts/flat-check.cjs --sheets` and `node scripts/flat-check.cjs --sheets --webkit` | 0 each |
| `node scripts/window-detail-check.cjs` and `node scripts/window-detail-check.cjs --webkit` | 0 each |
| `node scripts/type-check.cjs` and `node scripts/type-check.cjs --webkit` | 0 each |
| `node scripts/voice-check.cjs` and `node scripts/voice-check.cjs --webkit` | 0 each |
| `ALIGN52_FIXTURE_CORE=... node scripts/project-surface-check.cjs` and `--webkit` | 0 each |
| `node scripts/speech-check.cjs` and `node scripts/speech-check.cjs --webkit` | 1 each (pre-existing: see below) |
| `ALIGN52_FIXTURE_CORE=... node scripts/flat-check.cjs` | 1 (pre-existing in `board-check.cjs`: see below) |
| `git diff --check` | 0 |

## Broken and not ours / not verified

- `scripts/speech-check.cjs` (Chromium and WebKit, exit 1): all voice capture assertions passed; the two failures are the pre-existing composer recording-row overflow (`words: 0`, `inside: false`) already recorded in `docs/build/review-session.md` and under repair in `rv-joined`.
- `scripts/flat-check.cjs` full suite (exit 1): `flat-check.cjs --sheets` passed in both engines; the full run failed inside `scripts/board-check.cjs:122` (`Cannot read properties of null (reading 'ariaPressed')`), also under repair in `rv-joined`.
- Native Tauri scripts (`scripts/rows-native-check.cjs`, `scripts/z-shell-native.cjs`, `scripts/surface-shots.cjs`) were updated and syntax-checked with `node --check`, not executed against a native host app bundle.

Both `core/target` and `host/target` were removed in this worktree. `df -h /System/Volumes/Data` reported **926 GiB total, 824 GiB used, 67 GiB available (93% capacity)**.

Model attribution: Google Gemini (Antigravity).
