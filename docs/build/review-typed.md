# Typed agent sessions and Antigravity quota

## Proven cause

A Tasktap shell terminal on macOS starts a login shell whose stock `/etc/zprofile` (`/usr/libexec/path_helper -s`) and user profile/rc files (`.zprofile`, `.zshrc`, `.bash_profile`, `.bashrc`, `config.fish`) place `/usr/local/bin`, `/opt/homebrew/bin`, and wrapper folders ahead of `<data>/shims` on `PATH`, so both hand-typed `agy` and “New session” (which opens a shell and types `agy` whenever no custom `agent_commands` entry is configured) bypassed the shim and ran `/opt/homebrew/bin/agy` directly without `session.adopt` or `--settings`.

### Candidates checked

- **Real `agy` 1.5.23 (`--settings` and title command):** Probed `/opt/homebrew/bin/agy` (version `1.5.23`) in an isolated temporary `HOME` and `XDG_*` directory. It still accepts `--settings {"title":{"type":"command","command":…},"queuedMessages":"send-immediately"}` and `--mode auto`, and immediately invokes the title command with JSON state payloads on stdin (`agent_state: "authenticating"`, etc.). `agy --help` also showed two newer non-session subcommands, `conversations` and `usage`.
- **“New session” path (`ui/src/workspace/deck.tsx:startAgent`):** Confirmed that when no `agent_commands` preference exists for `agy`, `managed` is false and “New session” calls `newTerminal(project, { type: "agy" })`, sending it through the exact same shell-and-shim path — which explains why both hand-typed `agy` and “New session” showed the plain-shell tab icon (no session adopted) and zero `tasktap hook agy` calls. When `agent_commands` is set for a folder project, `managed` is true and “New session” uses `thought.capture` -> `launch::prepare` -> `agents::command` -> `agents::start`, which runs the configured start command.
- **Stock macOS `/etc/zprofile` (`path_helper`) and user profiles:** Reproduced in a login `zsh` with an empty temporary `HOME` and with `.zprofile`/`.zshrc` (and in `bash` with `.bash_profile`/`.bashrc`) prepending a stand-in `agy` folder and a cmux-like wrapper folder; in every case `<data>/shims` was pushed behind those folders on `PATH`.
- **Shim rules (`core/src/agents/rules.rs`):** Bare `agy` is interactive (`interactive(&[]) == true`) and does not step aside.
- **Shim title attachment (`core/src/roles/shim.rs`):** When reached, the shim adopts the session and passes `Antigravity::attach` (`--settings {"title":{"type":"command","command":"'<exe>' hook agy"},…}`).
- **Configured start command in the shim previously:** On adoption, the shim ignored the agent’s configured start command in Settings (`agent_commands`) and always executed the binary found on `PATH` with only Tasktap’s hook attachment, the hard-coded default approval flag, and the typed arguments.

## Repair

1. **Shell startup `PATH` protection (`core/src/terminal/shell_init.rs`, `core/src/terminal.rs`, `core/src/terminal_owner.rs`):**
   - For Unix shell terminals (`TerminalKind::Shell`), Tasktap writes small startup wrappers under `<data>/shell/` (never in `$HOME`) and sets `TASKTAP_SHIMS=<data>/shims`:
     - **`zsh`:** Uses `ZDOTDIR=<data>/shell/zsh` (`.zshenv`, `.zprofile`, `.zshrc`, `.zlogin`), preserving any original `ZDOTDIR` and `$HISTFILE`, sourcing the person’s own files as usual, and restoring `TASKTAP_SHIMS` to index 1 of `path`/`PATH` after startup and on `precmd_functions` (wrapped in `emulate -L zsh`).
     - **`bash`:** Launches interactive `bash --rcfile <data>/shell/bash/init.bash -i` (since login bash ignores `--rcfile`), sourcing `/etc/profile` and the first of `~/.bash_profile`, `~/.bash_login`, `~/.profile` when `TASKTAP_BASH_LOGIN=1` on macOS (or `/etc/bash.bashrc` and `~/.bashrc` otherwise), then restoring `TASKTAP_SHIMS` first on `PATH`, clearing the command hash, and hooking `PROMPT_COMMAND` (both string and array forms, preserving `$?`).
     - **`fish`:** Launches `fish -C 'source "$TASKTAP_FISH_INIT"; set -e TASKTAP_FISH_INIT'` (keeping login mode on macOS), which runs after `conf.d`, `config.fish`, and `fish_user_paths`, restoring `TASKTAP_SHIMS` first on session `PATH` (never touching universal variables) and registering a `fish_prompt` handler.
     - **POSIX `sh`, `dash`, `ksh`, `mksh`:** Sets `ENV=<data>/shell/sh/init.sh` (chaining any previous `ENV`) to restore `TASKTAP_SHIMS` first on `PATH` after `/etc/profile` and `~/.profile`.
   - Leaves `$HOME` untouched and leaves commands outside Tasktap terminals unchanged.

2. **Configured start command and argument merge (`core/src/agents.rs`, `core/src/agents/rules.rs`, `core/src/calls.rs`, `core/src/roles/shim.rs`):**
   - The core persists judged `agent_commands` to `<data>/agent-commands.json` on startup and whenever the `agent_commands` preference changes.
   - When adopting any shimmed agent, the shim resolves the configured start command (preventing shim re-entry when it names the bare agent program), merges configured arguments with typed arguments via `agents::rules::merge_configured` / `merge_args` so typed arguments are kept and win over configured ones for the same option (covering `--flag val`, `--flag=val`, short/long aliases such as `-m`/`--model`, repeatable `-c key=value` by key, and ignoring positional arguments after `--`), attaches Tasktap’s hooks/settings, and adds `rules.approval` only when neither configured nor typed arguments state a policy.
   - Added `conversations` and `usage` to `antigravity::RULES.passthrough` so non-session Antigravity 1.5.23 subcommands step aside cleanly.

3. **Quota reader (`core/src/usage/limits.rs`):**
   - Compared against Google’s documented statusline schema (`https://antigravity.google/docs/cli/statusline`): `quota.<bucket>.{remaining_fraction, remaining_amount, reset_time, reset_in_seconds, disabled}` already matched `agy_quota`; updated `reset_in_seconds` parsing to also accept fractional numbers (`as_f64()`).

4. **Quiet per-agent hook diagnostic (`core/src/usage.rs`, `core/src/roles.rs`):**
   - Every `tasktap hook <agent>` invocation quietly updates `<data>/hook-diagnostic.json` (in the service’s data folder, overwritten atomically on each update; read-only errors are ignored).
   - Records per agent: `last_hook_at` / `last_hook_ms`, `last_status_at` / `last_status_ms`, `last_limits_at` / `last_limits_ms`, and for any status payload from which no limit window could be read, `last_unreadable_status_at` / `last_unreadable_status_ms` plus `last_unreadable_status_shape` containing field names and JSON value types only (`null`, `bool`, `number`, `string`, `array`, nested objects) — never any scalar value.

## What stays impossible

- Typing an explicit path to the agent binary (such as `/opt/homebrew/bin/agy`, `./agy`, or `command -p agy`) bypasses `PATH` lookup and therefore bypasses the shim.
- A shell alias or function named after the agent (for example `alias agy=/opt/homebrew/bin/agy` or `agy() { /opt/homebrew/bin/agy "$@"; }`) takes precedence over `PATH` unless it invokes the bare command through `PATH`.
- Overwriting `PATH` and invoking the agent on the same command line before the next prompt (for example `PATH=/opt/homebrew/bin:$PATH agy`) runs before `precmd` / `PROMPT_COMMAND` / `fish_prompt` fires.
- Shells other than `zsh`, `bash`, `fish`, and POSIX `sh`/`dash`/`ksh`/`mksh` whose startup scripts overwrite `PATH` after Tasktap sets it.
- Non-interactive invocations or terminals not started by Tasktap (no TTY or no `TASKTAP_TOKEN`), where the shim intentionally steps aside.

## Verification

No files in `ui/` or `scripts/` were changed, so `npm run check` and page checks were not needed.

| Command | Result | Exit |
| --- | --- | ---: |
| `cargo fmt --manifest-path core/Cargo.toml --check` | clean | 0 |
| `cd core && cargo clippy --offline --locked --lib --test typed_agy -j 3 -- -D warnings` | clean | 0 |
| `cd core && cargo test --offline --locked --lib -j 3` | 129 passed, 0 failed | 0 |
| `cd core && cargo test --offline --locked --test typed_agy -j 3 -- --test-threads=1` | 4 passed, 0 failed | 0 |
| `cd core && cargo test --offline --locked --test roles --test commands --test agents_usage --test usage_stats -j 3 -- --test-threads=1` | 41 passed, 0 failed, 1 ignored (`event_start_to_exit`) | 0 |
| `cd core && cargo test --offline --locked --test terminals -j 3 -- shell --test-threads=1` | 5 passed, 0 failed | 0 |
| `cd core && cargo test --offline --locked --test launch -j 3 -- --test-threads=1` | 21 passed, 0 failed | 0 |

Deleted `core/target` and `host/target` in the worktree. `df -h /System/Volumes/Data` reported `926Gi` total, `818Gi` used, `73Gi` available (`92%` capacity).

## Files touched

- `core/src/terminal/shell_init.rs` (new)
- `core/src/terminal.rs`
- `core/src/terminal_owner.rs`
- `core/src/agents.rs`
- `core/src/agents/antigravity.rs`
- `core/src/agents/rules.rs`
- `core/src/calls.rs`
- `core/src/roles.rs`
- `core/src/roles/shim.rs`
- `core/src/usage.rs`
- `core/src/usage/limits.rs`
- `core/tests/typed_agy.rs` (new)
- `docs/build/review-typed.md` (new)

## What could not be verified without the owner’s real Antigravity

- Live quota bucket names, reset fields, and whether signed-in `agy 1.5.23` on Google AI Ultra populates `quota` on every state change (only the signed-out `authenticating` payload of real `agy 1.5.23` and Google’s documented statusline JSON with invented figures could be verified). Once a real signed-in session runs on the next build, `<data>/hook-diagnostic.json` will record the hook/status timestamps and, if no limit window was read, the exact field names and value types of the payload.
- Live `fish` PTY execution could not be run on this machine because `fish` is not installed here (`fish` init-script generation and launch wiring are covered by unit test and code inspection).
