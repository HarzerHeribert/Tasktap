# Statistics plan limits, 3 December 2026

**Item 17 is complete.** Weekly, model and usage-credit limits share a 104 px name column, a 6 px track and a 52 px right-aligned percentage column, with 12 px between columns. Absent windows disappear. An unknown window shows the service’s explanation. Usage credits show the reported percentage, including zero, or “On” when spending is enabled without a percentage.

The weekly track has a 3 px cut at elapsed time. When the provider supplies a model’s weekly share, its colour leads the fill, a 2 px gap separates it from Other, and the facts give both figures. A model’s own allowance has its own row and reset.

## Photographs

The approved stage was captured from the local page in Chromium at 2× before editing. The finished photographs show the workspace window at 1440 × 900 and 2× on a temporary copy of the owner’s plan. Six comparisons cover a week with and without a reported model share, credits with a percentage, enabled spending without a percentage, closely spaced gaps and the Max-plan service fixture. Each comparison places the sketch beside Chromium and WebKit. Each engine also has a full-window image for every state. [Photograph folder](../../../shots/review-1203/built/plan/)

In the workspace grid the card is 380 px wide and the track is 176 px. The sketch gives them 400 px and 196 px. Both engines preserve the label and percentage baselines, track endpoints and line breaks in the facts. At 16% model use and 19% elapsed, a sliver of ice still separates the two cuts. They read as distinct in both engines, although the distinction is subtle at window size. The close spacing and enabled-credit values are staged. [Close-gap comparison](../../../shots/review-1203/built/plan/compare-close.png)

## Outside the package files

- `core/src/usage/limits.rs` preserves an explicit spending-enabled flag when the provider supplies no percentage. The existing reader test exercises that case.
- `scripts/statistics-check.cjs` updates the existing limit assertions for omitted windows, the elapsed cut, split figures and unknown-window wording.

## Verification

| Command | Exit |
| --- | ---: |
| `npm run check` in ui, including 139 tests | 0 |
| `npm test` in ui, 139 tests | 0 |
| `npm run build` in ui | 0 |
| `node --check scripts/statistics-check.cjs` | 0 |
| `ruby scripts/workflows-test.rb`, 409 assertions | 0 |
| `cargo fmt --manifest-path core/Cargo.toml --check` | 0 |
| `cargo build --manifest-path core/Cargo.toml --locked --offline --features fixtures --bin tasktap -j 3` | 0 |
| `cargo test --manifest-path core/Cargo.toml --locked --offline --lib usage::limits -j 3`, six tests | 0 |
| `cargo clippy --manifest-path core/Cargo.toml --offline --locked --lib -j 3 -- -D warnings` | 0 |
| `node scripts/statistics-check.cjs` in Chromium | 0 |
| `node scripts/statistics-check.cjs --webkit` | 0 |
| Plan-copy photograph harness, side-by-side assembly and copied-file comparison | 0 |

The first reference capture exited 1 when the sandbox blocked Chromium startup. The permitted launch exited 0. The builds reported the existing Vite chunk-size and conch-parser future-compatibility warnings. No unrelated runtime failure appeared.

After removing the worktree targets, `df -h /System/Volumes/Data` reported 926 GiB total, 813 GiB used, 78 GiB available and 92% capacity.

The implementation and hand-back share one commit on `build/rv-plan`. Its full hash resolves with `git log -1 --diff-filter=A --format=%H -- docs/build/review-plan.md`.
