# Chrome review, 3 December 2026

| Item | Result | Comparison with the approved stage |
| --- | --- | --- |
| 09. Floating tray | Done. The ground reaches the left edge on both canvases. A pan begun on the canvas continues under the tray. Arrival and Fit reserve 60 px on the left. | The tray is 40 px wide and holds all eleven working tools. The sketch shows five. The real Core card is larger and the board uses its existing dot pattern. |
| 10. Tool hover and focus | Done. The light stays in the 32 px field. The one-line hint sits 10 px from the key and shows the tool name and shortcut. The arrow keys move the hint with focus. | The app uses its existing 18 px drawings. Each active hint appears on its own. Reduced motion shows the finished state immediately. |
| 11. Back from a part | Done. The raised **Project board** key and Escape return from the part canvas. The part mark and name follow the chevron. The tray starts 10 px below the path, including when a long name wraps. | The live path uses the 12 px pane inset from the brief. The isolated sketch gives it more surrounding space. The Canvas/List switch stays available. |
| 12. Project path | Done. Board and List retain their adjacent view tabs. Document, Rules, Record and Statistics open the view menu from the current step. The current row is ice. Arrow keys move focus, Enter switches views and Escape returns focus to the step. | The project mark takes the project record's colour. It appears blue in the photographs. The sketch uses pink. |

## Photographs

From the worktree, the folder is `../shots/review-1203/built/chrome/`. The `approved/` folder holds the proposal stages captured before implementation. Item 10 describes the hover shown on stage 09, so its visual comparison uses that stage with Note hovered.

There are seven full-window photographs per engine, each with a detail crop and an unscaled pair in `comparisons/`. They show the card during a pan, Note under the pointer, Pen under keyboard focus, the Core path and tray, and Statistics at rest, under the pointer and with the menu open. Chromium and WebKit both used device scale 2, the production UI and a local service reading a temporary copy of the owner's plan.

## Outside the named files

- `document.tsx`, `project-rules.tsx`, `project-record.tsx`, `statistics.tsx` and `part.tsx` accept the shared path in their existing headers.
- `board.tsx` positions the controls over the port, lets a canvas drag cross them, and routes the part's tools and new pins to the open part. `part-canvas.ts` removes the old restriction on part tools. `board.css` removes the old split and compensating drawing-bar offset.
- `board-view.ts` accounts for the path in the existing framing calculation and for left clearance on a narrow board. `purpose.css` sizes the narrow purpose to that free width.
- `tokens.css` supplies the tray and hint depth, highlight, fill and easing.
- Existing assertions changed in `part-canvas-check.cjs`, `look-project-check.cjs`, `words-check.cjs`, `window-join-check.cjs` and `package-return-native-check.cjs`. They cover tray presence and available room, the exact hint words and shortcut, scaled path type, and the destination of the package's back key. The hover check returns the pointer to the intended tool after each viewport or text-size change.

## Verification

| Command | Exit | Result |
| --- | ---: | --- |
| `npm run check` in `ui` | 0 | TypeScript and all 139 tests passed. |
| `npm test` in `ui` | 1 | The existing UI manifest has no `test` script. |
| `npm run build` in `ui` | 0 | Production build succeeded with Vite's bundle-size warning. |
| `node --check` on each of the five changed scripts | 0 each | The native package-return harness received a syntax check only. |
| `ruby scripts/workflows-test.rb` | 0 | 13 tests, 409 assertions. |
| `node scripts/value-check.cjs` | 0 | Named values passed. |
| `node scripts/part-canvas-check.cjs`, then with `--webkit` | 0 each | Chromium and WebKit. |
| `node scripts/words-check.cjs` | 0 | Chromium. |
| `node scripts/window-join-check.cjs`, then with `--webkit` | 0 each | Chromium and WebKit. |
| `node scripts/look-project-check.cjs` | 0 | Chromium and WebKit. |
| `cargo build --offline --manifest-path core/Cargo.toml --bin align52 -j 2` | 0 | One service build for photographs. |
| Temporary two-engine photograph and comparison scripts | 0 | Live pan, hint spacing and typography, keyboard navigation, 360 px path wrapping and reduced motion verified. |
| `git diff --check` | 0 | Clean. |

After cleanup, both target directories were absent. `df -h /System/Volumes/Data` reported 926 GiB total, 816 GiB used, 72 GiB available and 92% capacity.

The implementation and this hand-back share one commit on `build/rv-chrome`. Its full hash is available with `git log -1 --format=%H -- docs/build/review-chrome.md`. Model attribution is OpenAI Codex (GPT-6).
