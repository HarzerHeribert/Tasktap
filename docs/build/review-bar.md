# Item 17 — plan limits

**Done.** Claude Code’s split Weekly bar has one 2 px gap between Fable and Other. Single-usage bars have continuous fill. Wherever a window has an elapsed share, a 1 px tick in the second text tone at 80% opacity extends 3 px above and below the 6 px track. The existing time-gone fact explains it. Fable and Usage credits have no tick when the elapsed share is unknown.

The package brief replaces the sketch’s dark time cut with this tick. In the close photograph its centre is 2.47 px past the end of Fable. The gap remains visible inside the bar and the tick remains visible above and below it in both engines. The workspace grid gives the track 176 px against 196 px in the sketch. Names, percentages and facts hold their alignment at that width, and all text fits.

The approved stage was photographed before editing. The 2× Chromium and WebKit photographs use a temporary copy of the owner’s plan and staged service readings. They cover plain, split, close, credits with a percentage, credits shown as “On”, and a five-hour window with its tick beyond the fill. [Weekly bars beside screenshot 88](../../../shots/review-1203/built/bar/compare-owner-weekly.png)  |  [Close spacing](../../../shots/review-1203/built/bar/compare-close.png)  |  [Photograph folder](../../../shots/review-1203/built/bar/)

Only the limits card, its styles, the requested Statistics assertions and this hand-back changed. No unrelated runtime failure appeared. Vite reported its existing chunk-size warning and Cargo reported the existing conch-parser future-compatibility warning.

| Verification | Exit |
|---|---:|
| `npm run check` in `ui`, including 139 tests | 0 |
| `npm test` in `ui`, 139 tests | 0 |
| `npm run build` in `ui` | 0 |
| `node --check scripts/statistics-check.cjs` | 0 |
| `ruby scripts/workflows-test.rb`, 409 assertions | 0 |
| `cargo build --manifest-path core/Cargo.toml --locked --offline --features fixtures --bin align52 -j 3` | 0 |
| `node scripts/statistics-check.cjs` in Chromium | 0 |
| `node scripts/statistics-check.cjs --webkit` | 0 |
| Reference capture, plan-copy photographs, comparison assembly and copied-file comparison | 0 |

After target cleanup, `df -h /System/Volumes/Data` showed 926 GiB total, 816 GiB used, 72 GiB available and 92% capacity.

The fix and this hand-back share one commit on `build/rv-bar`. Its full hash resolves with `git log -1 --diff-filter=A --format=%H -- docs/build/review-bar.md`.
