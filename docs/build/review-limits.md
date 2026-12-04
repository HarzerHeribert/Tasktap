# Plan limits

**Antigravity — repaired for Align52 terminals.** The owner’s external headless runs bypass the title command that delivers account quota to Align52, and their saved transcripts contain generation counts without account windows. Align52 supplies `title.command` in the terminal launch settings. Antigravity sends its status JSON to `align52 hook agy` on stdin. Previously the hook forwarded quota only while idle in a conversation, although the working-state payload already carries it. It now forwards reported buckets on arrival and requests a transcript scan only at the end of a turn. The service accepts the reading from the local agent session, stamps and stores it, and publishes it through `usage.read`. Repeated identical status reports reuse a fresh reading for up to five minutes. [Google’s status payload](https://antigravity.google/docs/cli/statusline) and [headless output](https://antigravity.google/docs/cli/headless/).

On this Mac the CLI keeps `brain/<id>/.system_generated/logs/transcript.jsonl`, conversation databases and a conversation index. Sampled transcript field names include the model, step time and input, output and cache token counts. The local layouts examined yielded no standalone account-quota snapshot. The card preserves the provider’s bucket name, shows the share used, converts a supplied reset countdown when necessary, and names the source and reading time. A disabled bucket disappears. An amount without a percentage gets a sentence. An unreported reset leaves the reset line empty.

**GitHub Copilot — investigated, empty card built.** Local `session-state/<id>/events.jsonl` shutdown records expose per-model usage and session totals for premium requests and AI credits. The stop hook identifies the session. The status-line payload and optional final usage export describe session consumption. None of the inspected session files provided the account allowance or reset. Copilot’s SDK can receive optional quota snapshots on a live, ephemeral `assistant.usage` event. Align52’s interactive hook does not receive that event. A compatible connected SDK runtime can also expose its existing quota observations through `session.quota.get`. The authenticated `account.getQuota` RPC returns monthly entitlements such as premium interactions, chat and completions, with remaining percentage and a reset when supplied. [GitHub’s usage documentation](https://docs.github.com/en/copilot/how-tos/copilot-sdk/features/usage-and-billing) and [status-line payload discussion](https://github.com/github/copilot-cli/issues/5029).

**Cursor CLI — investigated, empty card built.** The local chat folders contain a session database and metadata. The stop hook can supply the last generation’s tokens. The installed CLI describes `agent status` as authentication status. I found no account allowance in the supported local session or hook shapes. Cursor exposes plan-cycle usage in its signed-in dashboard. [Cursor’s hook reference](https://cursor.com/docs/hooks) and [Cursor’s answer on individual-plan usage](https://forum.cursor.com/t/usage-api-cli-command/160967/5).

**Grok Build — investigation complete.** xAI’s coding CLI runs as `grok`. Its default settings are in `.grok/config.toml`, and its sessions are in `.grok/sessions/<encoded-cwd>/<id>/`. The owner’s default Grok directory showed only `hooks/orca-status.json`. This shell resolved the cmux wrapper alone, so the active binary and session location on the owner’s setup remain unverified. [Session storage](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/17-sessions.md) and [settings](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/05-configuration.md).

An adapter would need executable detection, interactive launch, `-p --output-format json` for headless work, the session ID for `--resume`, and lifecycle and tool hooks such as `SessionStart`, `Stop` and `PostToolUse`. Session totals are available through `grok usage <id>`. Interactive `/status` describes the session and `/usage` shows account allowance. An offline account balance for the owner’s free quota remains unverified. [Hooks](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/10-hooks.md), [headless mode](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/14-headless-mode.md) and [account and session commands](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-pager/docs/user-guide/04-slash-commands.md).

**Empty cards — built.** Installed Antigravity, Copilot and Cursor have cards even before the week contains recorded tokens. Antigravity says “read when Antigravity runs in a terminal here”. Copilot and Cursor say “no plan limits reported by” followed by the tool’s name. These states display no meter.

## Options for the owner

| Route | What Align52 would have to touch |
| --- | --- |
| Run a tool’s own account view | Start a signed-in interactive process and read its response. Antigravity’s `/usage` refreshes from Google. Grok’s `/usage` opens its billing view. Copilot has an account usage display. Cursor’s CLI status describes sign-in, so this route supplies no Cursor allowance. [Antigravity’s quota panel](https://antigravity.google/docs/cli/commands/usage) |
| Use a provider request | Give a client a signed-in account context and make a network request. GitHub documents `account.getQuota`. A dashboard-based integration would need the provider’s supported authorization and usage interface. I did not verify a public personal-quota API for Cursor. |
| Use Copilot’s live observations | Integrate the live SDK session and consume quota events or query its runtime observation store. This requires a compatible runtime and a different integration from today’s terminal stop hook. |
| Paste a reading | Accept a person-entered bucket, percentage, reading time and optional reset. Align52 would store those values and identify the source as manual. |

Account checks used file names, schema fields, public documentation and temporary-home CLI help. No owner credential or live account request was used.

## Photographs and visual comparison

The approved right-hand stage was photographed at 2× before editing. The same 1440 × 900 workspace on a temporary copy of the review plan was then photographed in Chromium and WebKit at 2× with invented service figures. Both engines show all three empty cards, both Antigravity windows with resets, and a partial reading with a measured zero, an unknown percentage and a disabled bucket. The workspace grid gives each card 380 CSS pixels and each track 176, compared with 400 and 196 in the sketch. The tracks remain 6 pixels high, labels and percentages align, and every new sentence fits or wraps whole. Antigravity uses the existing elapsed-time tick. The empty head stays 55 pixels tall in both engines. [Photographs](../../../shots/review-1203/built/limits/) and [three empty cards beside the proposal](../../../shots/review-1203/built/limits/compare-empty-row.png).

## Files and verification

Outside the named reader file, `core/src/usage.rs` forwards and coalesces status readings, `ui/src/workspace/statistics.tsx` includes the installed agents and names their sources, and `ui/src/workspace/statistics-read.ts` keeps the bucket name on the meter. The existing `scripts/statistics-check.cjs` now exercises the extra installed agents and the status source. The token-transcript reader needed no changes.

| Verification | Exit |
| --- | ---: |
| `cargo fmt --manifest-path core/Cargo.toml --check` | 0 |
| In core, `cargo clippy --offline --locked --lib -j 3 -- -D warnings` | 0 |
| In core, `cargo build --offline --locked --features fixtures --bin align52 -j 3` | 0 |
| In core, `cargo test --offline --locked --lib usage:: -j 3` (26 tests) | 0 |
| In core, `cargo test --offline --locked --test agents_usage --test usage_stats -j 3 -- --test-threads=1` (10 tests) | 0 |
| In ui, `npm run check`, `npm test` (141 tests each), `npm run build` | 0 each |
| `node --check scripts/statistics-check.cjs` and `ruby scripts/workflows-test.rb` (409 assertions) | 0 each |
| `node scripts/statistics-check.cjs` followed separately by `node scripts/statistics-check.cjs --webkit` | 0 each |
| 2× reference capture, plan-copy photo harness, final comparison assembly and copied-file comparison | 0 each |

After worktree target cleanup, `df -h /System/Volumes/Data` reported 926 GiB total, 813 GiB used, 75 GiB available and 92% capacity.

No unrelated runtime failure appeared. Vite reported its chunk-size warning and Cargo reported the conch-parser future-compatibility warning. The implementation and this record share one commit on `build/rv-limits`. Its final hash resolves with `git log -1 --diff-filter=A --format=%H -- docs/build/review-limits.md`.
