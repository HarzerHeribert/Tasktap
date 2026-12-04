# Review of 3 December 2026 — agents

## Items

| Item | Result |
| --- | --- |
| 1. Remove task weights everywhere | Done. Removed `Weight`, `AgentWeight`, `PrefKey::AgentWeights`, `PrefValue::AgentWeights`, `PrefPatch::AgentWeights`, `AgentHealth.passes`, `Passes`, `Capture.weight`, `Thought.weight`, `Session.weight`, `Session.effort`, `Launch.effort`, `Run.effort`, `Agent::weights()`, `Weights`, `agents::weighed`, `agents::named`, `agents::check_weights`, the `⌘L` / `"weights"` shortcut, `ui/src/weights.tsx`, `core/tests/weights.rs`, `scripts/weights-shots.cjs`, and every UI/CSS/test reference to weights and ladders. On boot, `Tx::recover` drops any stored `agent_weights` row from `prefs` without a schema migration, and serde ignores/drops any legacy `weight`/`effort` fields on stored `Thought`/`Session` JSON. |
| 2. Start command in plain sight | Done. Each installed (or configured) supported agent row in Settings › Agents holds, in order: the maker's mark, the agent's name, an inline monospace start command `<input class="ag-cmd">` (transparent at rest, carried by the row's hairlines, light `--field-edge` / `--field-focus` focus ring, resting placeholder showing the agent's default program in `--fg3`), the version in `--fg3`, and the fold arrow. The usage summary left the resting row and lives under the unfolded `Usage` row. Enter or leaving the field commits `agent_commands` (never while typing prefixes); Escape restores the earlier valid command and clears any refusal while keeping Settings open; a refused command keeps the earlier valid command and shows the core's refusal sentence directly inside the row. Uninstalled agents (folded under `Not on this Mac` / `Not on this PC`) have no field and stay as before. |
| 3. Unfolded details | Done. Unfolding an agent shows only `Usage`, `Account`, and `Questions` (each as a standard Settings `Row`: name left, value right, hairlines between, no box in a box). Any row without a value is omitted; agents with no detail values omit the fold arrow. |
| 4. Keyboard and naming | Done. `Tab` moves through the inline start command fields from agent to agent; the fold arrow is a real `<button type="button">` named `"<Agent> details"` (for example `"Codex details"`). |

## Every place a weight had an effect, and what became of it

- **Protocol (`core/proto/`)**: `Weight` (`light` | `standard` | `heavy`), `AgentWeight`, `PrefKey::AgentWeights`, `PrefValue::AgentWeights`, `PrefPatch::AgentWeights`, `Capture.weight`, `Thought.weight`, `Session.weight`, `Session.effort`, `AgentHealth.passes`, `Passes`, and the `⌘L` (`"weights"`) app key were removed and `core/proto/protocol.ts` was regenerated.
- **Agent launch & validation (`core/src/agents.rs`, `core/src/agents/*.rs`, `core/src/launch.rs`, `core/src/records.rs`)**: Removed `Weights`, `Agent::weights()`, `Run.effort`, `agents::weighed`, `agents::named`, `agents::check_weights`, `AgentHealth.passes` population in `agents/checks.rs`, `PrefValue::AgentWeights` validation in `records.rs`, `Launch.effort` forwarding in `launch.rs`, and the per-agent effort flags (`--effort` in `claude.rs`, `-c model_reasoning_effort=...` in `codex.rs`, `--reasoning-effort` in `copilot.rs`, `--thinking` in `pi.rs`, plus `fn weights()` in `antigravity.rs` and `cursor.rs`).
- **State machine & storage (`core/src/state.rs`, `core/src/store.rs`, `core/src/effects.rs`, `core/src/packages.rs`, `core/src/plan/challenge.rs`)**: Removed `agent_weights` lookup and `weighed()` resolution when starting a new run, removed `weight`/`effort` fields from `Launch`, `Thought`, `Session`, and `Capture` initializers, and added `DELETE FROM prefs WHERE id = 'agent_weights'` in `Tx::recover` so stored weight mappings are ignored and dropped cleanly on open.
- **Settings › Agents (`ui/src/workspace/agents.tsx`, `ui/src/workspace/window.css`)**: Deleted `Ladder`, `ALIAS`, and `.ladder` styles (the Model/Effort table with Light, Standard, and Heavy rows).
- **Composer & agent picker (`ui/src/weights.tsx`, `ui/src/capture.tsx`, `ui/src/rings.tsx`, `ui/src/workspace/model.ts`, `ui/src/workspace/project.tsx`, `ui/src/workspace/sheets.tsx`, `ui/src/parts.css`, `ui/src/way.css`, `ui/src/scroll.ts`, `ui/src/keys.test.ts`)**: Deleted `ui/src/weights.tsx`; removed `cap.weight`, `cap.weights`, `WEIGHT_KEY` (`⌘L`), `WeightControl`, `WeightList`, `weights` prop, `.wmark`, `.cap-weight`, and `.weight-list`.
- **Session details & icons (`ui/src/workspace/session.tsx`, `ui/src/ui.tsx`)**: Removed weight and effort formatting from the `Model` row in `SessionSheet` (it now shows `s.model` only, using the chip mark `<Glyph agent="own" />`) and removed the unused `weight` icon from `ui/src/ui.tsx`.
- **Tests & scripts**: Deleted `core/tests/weights.rs` and `scripts/weights-shots.cjs`; updated Rust tests and page check scripts to remove weight fixtures and assert that no weight controls or ladders exist.

## Model and effort choosers that are not weights (kept)

- **Settings › Models (`ui/src/workspace/models.tsx`, `ui/src/workspace/consent.tsx`, `own_model`, `model_choices`)**: Choosing the helper provider (`ChatGPT`, `Local model`, `Off`), selecting the local helper model (`Helper model`), selecting the local agent model (`Agent model`), and enabling/disabling which agents may run on the local server stay intact.
- **Local-model runs (`ui/src/model-options.ts`, `ui/src/rings.tsx`, `ui/src/workspace/role-agents.ts`, `core/src/calls.rs`, `core/src/state.rs`, `core/src/launch.rs`, `core/src/agents/*.rs`, `ui/src/workspace/session.tsx`)**: Selecting `"<Agent> on <local model>"` in the Composer or in role selectors (`agent_roles`), passing `model` and `local_server` through `Capture` → `Thought` → `Session` → `Launch` → `Run.model`, preserving `Session.model` across follow-up resumes, and showing `Model` in `SessionSheet` when `s.model` is set all stay intact.
- **Internal helper reasoning settings (`core/src/chatgpt.rs`, `core/src/own.rs`)**: Fixed low/none reasoning effort used internally by Tasktap's helper requests (`EFFORT = "low"` for ChatGPT helper calls and `reasoning_effort: "none"` for local OpenAI-compatible helper calls) is unrelated to task weights and stays intact.
- **Drawing line weights (`ui/src/workspace/shapes.tsx`, `scratch-canvas.tsx`, `board.tsx`, `pad-store.ts`, `core/proto/src/project.rs`)**: Stroke thickness (`1 | 2 | 3`) on the drawing canvas is unrelated to task weights and stays intact.

## Agent row at rest and unfolded

- **At rest (installed or custom-command supported agent)**: Maker's mark, agent name, inline monospace start command `<input class="ag-cmd">` (shows the configured command in `--fg`, or the agent's default program as resting placeholder in `--fg3`; transparent at rest, subtle `--hover` wash on pointer hover, `--field-edge` + 1 px inset `--field-focus` ring on focus, `--fail` ring + full wrapped refusal sentence below the field when refused), version in `--fg3`, any status action (`Signed out` + `Sign in` when signed out), and the fold arrow `<button>` named `"<Agent> details"` (only when the agent has at least one unfolded detail row).
- **At rest (uninstalled agent under `Not on this Mac` / `Not on this PC`, or user-added own agent)**: No inline start command field; keeps its existing row layout (`Change` button for own agents, quiet row for uninstalled agents).
- **Unfolded**: Only `Usage` (when usage rows exist or usage failed to load, with `Read usage again`), `Account` (when `identity` is present), and `Questions` (`In its terminal` when `questions === 'terminal'` or `permissions === 'terminal'`), formatted as plain Settings rows with hairlines and no nested boxes.

## Photographs and sketch comparison

The proposal page (`review-fixes-1203/index.html`) covers items 01–20 and has no stage for Settings › Agents; the built views were checked against the owner's screenshot (`shots/review-1203/100.png`) and the brief's specification.

Captured at device scale 2 (`1440×900`) in both Chromium and WebKit against the built UI and the fixture `tasktap` binary on a temporary copy of the owner's plan, saved in `../shots/review-1203/built/agents/`:

- `rest-chromium.png`, `rest-webkit.png`, `rest-window-chromium.png`, `rest-window-webkit.png`: Settings › Agents at rest with two configured start commands (`Claude Code`, `Codex`) and one default (`Cursor`), no usage summary on the resting rows, crisp alignment across both engines.
- `unfolded-chromium.png`, `unfolded-webkit.png`: Codex unfolded showing only `Usage`, `Account`, and `Questions` as clean Settings rows with hairlines and no `Start command` or weight table.
- `refused-chromium.png`, `refused-webkit.png`: Refused command (`claude --resume abc` + Enter) on Claude Code, showing the `--fail` inset focus frame and the full refusal sentence directly below the field inside the row.

## Files touched outside `ui/src/workspace/agents.tsx` and the weights' own files

- **Protocol & regenerated TS**: `core/proto/src/args.rs`, `core/proto/src/keys.rs`, `core/proto/src/records.rs`, `core/proto/protocol.ts`, `core/proto/tests/common/mod.rs`, `core/proto/tests/wire.rs`.
- **Service & launch paths** (minimal hunks; `core/src/roles/shim.rs` and `core/src/agents/rules.rs` were not touched):
  - `core/src/agents.rs`, `core/src/agents/checks.rs`
  - `core/src/agents/antigravity.rs` (small hunk: removed `use super::Weights;` and `fn weights()`)
  - `core/src/agents/claude.rs`, `core/src/agents/codex.rs`, `core/src/agents/copilot.rs`, `core/src/agents/cursor.rs`, `core/src/agents/pi.rs` (small hunks: removed `Weights` import, `fn weights()`, and `run.effort` args)
  - `core/src/launch.rs`, `core/src/state.rs`, `core/src/records.rs`, `core/src/store.rs`, `core/src/effects.rs`, `core/src/packages.rs`, `core/src/plan/challenge.rs`.
- **Rust tests**: `core/tests/agents.rs`, `core/tests/commands.rs`, `core/tests/common/mod.rs`, `core/tests/copilot.rs`, `core/tests/cursor.rs`, `core/tests/dialect.rs`, `core/tests/earlier.rs`, `core/tests/isolate.rs`, `core/tests/opencode.rs`, `core/tests/pi.rs`, `core/tests/plain.rs`, `core/tests/questions.rs`, `core/tests/records.rs`, `core/tests/state.rs`, `core/tests/store.rs`.
- **UI**: `ui/src/capture.tsx`, `ui/src/rings.tsx`, `ui/src/ui.tsx`, `ui/src/keys.test.ts`, `ui/src/parts.css`, `ui/src/way.css`, `ui/src/scroll.ts`, `ui/src/workspace/model.ts`, `ui/src/workspace/project.tsx`, `ui/src/workspace/session.tsx`, `ui/src/workspace/sheets.tsx`, `ui/src/workspace/usage.tsx`, `ui/src/workspace/window.css`.
- **Check scripts touched** (for joining):
  `scripts/calm-rows-shots.cjs`, `scripts/challenge-signed-native.cjs`, `scripts/composer-check.cjs`, `scripts/craft-scenes.cjs`, `scripts/earlier-check.cjs`, `scripts/flat-check.cjs`, `scripts/instrument-fixtures.cjs`, `scripts/look-settings-states.cjs`, `scripts/motion-pages.cjs`, `scripts/native-connections.cjs`, `scripts/native-first-run.cjs`, `scripts/rebuild-loop.cjs`, `scripts/settings-rows-check.cjs`, `scripts/y-join-scenes.cjs`, `scripts/z-shell-check.cjs` (and deleted `scripts/weights-shots.cjs`).

## Verification

| Command | Exit |
| --- | ---: |
| `cd ui && npm run check && npm run build` (`tsc -p .`, 141 unit tests, Vite build) | 0 |
| `cargo fmt --manifest-path core/Cargo.toml --all --check` | 0 |
| `cargo clippy --offline --manifest-path core/Cargo.toml --workspace --all-targets -j 4 -- -D warnings` | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml -p tasktap-proto -j 4` (33 tests) | 0 |
| `cargo test --offline --manifest-path core/Cargo.toml -p tasktap-core --lib --test agents --test commands --test copilot --test cursor --test pi --test plain --test state --test store --test records --test questions -j 4` (including new `stored_weights_are_ignored_and_dropped_on_open`) | 0 |
| `cargo build --manifest-path core/Cargo.toml --offline --features fixtures --bin tasktap -j 4` | 0 |
| `node --check` on all 15 touched `scripts/*.cjs` files | 0 |
| `ruby scripts/workflows-test.rb` (13 runs, 409 assertions) | 0 |
| `node scripts/value-check.cjs` (1636 CSS declarations and inline styles) | 0 |
| `node scripts/motion-check.cjs` (21 keyframes) | 0 |
| `node scripts/settings-rows-check.cjs /private/tmp/claude-501/rv-ag-rows --chromium` and `--webkit` | 0 each |
| `node scripts/composer-check.cjs` (Chromium and WebKit) | 0 |
| `node scripts/earlier-check.cjs` and `--webkit` | 0 each |
| `node scripts/z-shell-check.cjs --chromium` and `--webkit` | 0 each |
| `node scripts/flat-check.cjs --sheets` and `--webkit` | 0 each |
| `node scripts/type-check.cjs --chromium` and `--webkit` | 0 each |
| `git diff --check` | 0 |

## Broken and not ours / not verified

- Pre-existing compile issue fixed locally to keep `--all-targets` green: `core/tests/agents.rs` was missing `shell_observer: Some(true)` in an `AgentHealth` literal on the base branch.
- Known issues under repair elsewhere (not re-run): `scripts/speech-check.cjs` (recording-row overflow) and `scripts/board-check.cjs` (null `ariaPressed`).
- Native Tauri scripts (`scripts/challenge-signed-native.cjs`, `scripts/native-connections.cjs`, `scripts/native-first-run.cjs`, `scripts/rebuild-loop.cjs`, `scripts/y-join-scenes.cjs`, `scripts/calm-rows-shots.cjs`) were updated and syntax-checked with `node --check`, not executed against a native host app bundle.

Both `core/target` and `host/target` were deleted in this worktree. `df -h /System/Volumes/Data` reported **926 GiB total, 822 GiB used, 69 GiB available (93% capacity)**.

Model attribution: Google Gemini (Antigravity).
