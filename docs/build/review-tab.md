# Review of 3 December 2026 — tab

**Done.** A terminal tab now shows the maker's mark of the agent started in it from the moment it starts, before any session hooks report, and returns to the plain-shell sign (`>_`) once the agent's process ends and the terminal is a plain shell again.

## What the tab shows in each case

| Case | Tab mark |
| --- | --- |
| Plain shell (no agent started) | Plain-shell sign `>_` (`Mark` with `s="shell"`), unchanged. |
| Agent started by "New session" (⌘N), composer, or reviewer, before a session reports | Agent's maker mark (`Glyph`, 16 px in `.st.of`), in the maker's own colours, still (no animation), keeping the tab's existing text and tooltip. |
| Agent with a reported or shim-adopted session | Reported session takes over in `Seat` with its existing state (`working`, `asks`, `ready`, `failed`, `ended`), unchanged. |
| Agent process ends and terminal becomes a plain shell again | `Terminal.agent` is cleared (`shell_after` for direct launches, `Machine::end` for shim-adopted sessions); tab returns to the plain-shell sign `>_`. |

## Registered agents and marks

All twelve built-in registered agents in `core/src/agents.rs` have marks in `ui/src/ui.tsx` / `ui/src/marks.ts`:

- **SVG paths (`MARKS`)**: `claude`, `codex`, `cursor` (and `cursor-agent`), `agy` (Antigravity), `pi`, `opencode`, `qwen`, `goose`, `droid`, `copilot`.
- **Bitmap marks (`ui/public/`)**: `crush` (`crush.png`), `aider` (`aider.png`).

**Agents with no graphic mark**: user-added `own_agents` (and test fixture agents `fixture`, `fixture-plain`, `fixture-probed`). For any agent without a graphic mark, `Glyph` falls back to its existing `<text>` monogram: up to two letters from `lettersOf`/`letters` at 16 px (one letter below 16 px) in `var(--agent-<id>, var(--fg))`, which resolves to `var(--fg)`.

## Photographs

Captured on the page fixtures in both Chromium and WebKit at device scale 2 in `../shots/review-1203/built/tab/` (`pane-chromium.png`, `pane-webkit.png`, `tabs-strip-chromium.png`, `tabs-strip-webkit.png`): one pane with three tabs — a plain shell (`>_ zsh`), an agent just started with no session yet (`Antigravity` with its blue arch mark, still), and an agent with a working session (`Claude Code` with its terracotta spark mark). Both engines match in size (16 px), spacing, colour, and vertical alignment.

## Files touched

- **Protocol**: `core/proto/src/records.rs` (`Terminal.agent`), `core/proto/src/args.rs` (`StartTerminal.agent`), `core/proto/protocol.ts` (regenerated), `core/proto/tests/common/mod.rs`, `core/proto/tests/wire.rs`.
- **Service**: `core/src/launch.rs`, `core/src/terminal.rs`, `core/src/state.rs`, `core/src/plan/prove.rs`, `core/src/shim.rs`, `core/examples/measure.rs`, and struct-literal updates in `core/tests/{commands,earlier,file_handles,isolate,launch,project_plan,roles,state,store,stores,terminals}.rs` (plus `Terminal.agent` assertions in `core/tests/launch.rs`).
- **UI**: `ui/src/ui.tsx` (`Seat` `started` prop), `ui/src/workspace/deck.tsx` (`startAgent` and `Tab`), `ui/src/workspace/model.ts` (`newTerminal`).
- **Page check**: `scripts/popup-check.cjs` (`tabMarkChecks` against the real `tasktap` fixture core with a stand-in `fixture` agent that never reports hooks).
- **Untouched as instructed**: `core/src/roles/shim.rs`, `core/src/agents/rules.rs`, `core/src/agents/antigravity.rs`. Nothing needed from them.

## Verification

| Command | Exit |
| --- | ---: |
| `BLESS=1 cargo test --manifest-path core/Cargo.toml --offline -p tasktap-proto -j 4` | 0 (33 tests) |
| `cargo fmt --manifest-path core/Cargo.toml --all --check` | 0 |
| `cargo build --manifest-path core/Cargo.toml --offline --features fixtures --bin tasktap -j 4` | 0 |
| `cargo test --manifest-path core/Cargo.toml --offline --features fixtures --test launch --test terminals --test state -j 4` | 0 (117 tests) |
| `cargo test --manifest-path core/Cargo.toml --offline --features fixtures --test launch -j 4` (after adding `Terminal.agent` assertions) | 0 (21 tests) |
| In `ui`: `npm run check`, `npm test`, `npm run build` | 0 each (141 UI tests) |
| `node --check scripts/popup-check.cjs` | 0 |
| `ruby scripts/workflows-test.rb` | 0 (13 runs, 409 assertions) |
| `node scripts/popup-check.cjs` (Chromium) | 0 |
| `node scripts/popup-check.cjs --webkit` (WebKit) | 0 |

## Broken outside this package / not verified

- `core/tests/agents.rs:1210` fails to compile under `cargo check --workspace --all-targets` due to a pre-existing missing `shell_observer` field in an `AgentHealth` initializer (from an earlier merge; not touched here).
- The sidebar row (`ui/src/workspace/sidebar.tsx`) was left untouched to stay within the `tab` package; before a session reports, the sidebar row still shows `>_` until a session arrives (passing `started={t.agent}` to `Seat` there would align it if wanted).
- Windows hosts and the native Tauri host binary were not run.

Both `core/target` and `host/target` were deleted at hand-back. `df -h /System/Volumes/Data` reported **926 GiB total, 819 GiB used, 72 GiB available, 92% capacity**.

Model attribution: Google Antigravity (Gemini).
