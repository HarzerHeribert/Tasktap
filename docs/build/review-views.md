# Views review, 3 December 2026

Items 06, 07 and 08 are complete on `build/rv-views`. The [photograph index](../../../shots/review-1203/built/views/index.html) pairs all 28 real-window photographs with their approved stages. Each pair opens at original resolution. The [commit in the photograph index](../../../shots/review-1203/built/views/index.html#commit) identifies the build. Git also identifies it with `git log -1 --diff-filter=A --format=%H -- docs/build/review-views.md`.

| Item | Result and comparison with the proposal |
| --- | --- |
| 06 List | Open points and Parts have counted heads and aligned facts. The List keeps long sentences whole. Board opens on one ground, its writer marks line up, and the selection carried from the board stays ice. The real plan has more open points and a Mockups group of its own. Opening either Build mockup leads to the picture on its canvas. At widths of 520 px and below the facts column contracts so both columns remain readable. The Parts heading retains the sort menu, and the selection retains its Show on board key. |
| 07 Document | The 150 px contents rail follows the last chapter heading above the top third of the pane. A press scrolls in 200 ms, immediately with reduced motion. The rail stays visible at 720 px and disappears below it. The numbers follow the real plan’s order. The full-size pictures make Build and Challenges taller than the drawn examples, so the two-chapter photograph shows Record and Project command. The chapter statement, subheadings and pictures share a text edge. |
| 08 Writers and outcomes | Shared marks carry product colour in the List, Document, Record, board cards, part canvases, terminal tabs and sidebar. The working mark lights its strokes in turn and is still with reduced motion. A Record tile uses its writer’s colour at 14% with a 0.5 px ring at 30%. The person uses ice at 13% and 28%. An action or outcome colours only its verb or state word. Real grouped runs display their three newest entries and proofs retain their command. Qwen’s dark blue has a fine lighter edge to keep the small glyph legible on its tile. |

The approved right-hand stages were captured from the local page at 2× before editing. The app photographs use the built workspace and a local service on a temporary copy of the owner's plan in Chromium and WebKit. Opening items acknowledges them on that copy, so unread counts can differ between engine visits. The product-mark samples use attributed writes made with the project CLI on a second disposable copy. The terminal and sidebar photographs use fixture sessions.

## Writer colours

The inventory comes from the core agent adapters and the UI’s additional marks. The AffectUI study supplied examples of agent identity. The values come from the approved proposal and the product artwork attributed in `ui/src/marks.ts`.

| Writer | Paint | Source |
| --- | --- | --- |
| Claude Code | `#d97757` | Approved Claude spark |
| Gemini | 45° from `#4796e3` through `#9168c0` to `#d96570`. Flat tint `#9168c0` | Approved Gemini sparkle |
| Antigravity (`agy`) | `#749bff` | Blue stop in [Google’s favicon](https://antigravity.google/favicon.svg) |
| Qwen Code | `#082dff` | [Qwen Code artwork](https://github.com/QwenLM/qwen-code/blob/main/packages/desktop/bootstrap/qwen-code-logo.svg) |
| Aider | `#01ffac` | Green from Aider’s website favicon, shipped as `ui/public/aider.png` |
| Crush | `#6b50ff` | Violet from the shipped copy of [Charm’s multicolour artwork](https://stuff.charm.sh/crush/charm-crush.png) |
| Codex and ChatGPT | Text `#f2f2f3` | Shared monochrome OpenAI knot in the app |
| Cursor (`cursor`, `cursor-agent`) | Text | Monochrome [Cursor cube](https://cursor.com/brand) |
| OpenCode | Text | Monochrome [OpenCode frame](https://github.com/anomalyco/opencode/blob/dev/packages/ui/src/assets/favicon/favicon.svg) |
| GitHub Copilot | Text | [GitHub Octicon](https://github.com/primer/octicons/blob/main/icons/copilot-24.svg) |
| Goose | Text | [Goose glyph](https://github.com/aaif-goose/goose/blob/main/ui/desktop/src/images/glyph.svg) |
| Droid | Text | [Factory favicon](https://github.com/Factory-AI/factory/blob/main/docs/favicon.svg) |
| Pi | Text | [Pi favicon](https://pi.dev/favicon.svg) |
| Ollama | Text | [Ollama llama](https://github.com/ollama/ollama/blob/main/docs/logo.svg) |
| Local model, Helper, custom and unidentified writers | Text | Align52’s chip, custom letters or outside-writer mark. No product colour established. Rows with an unidentified writer leave the mark column empty. |
| You | Ice `#a9c0df` | Approved person mark |

## Record words

| Colour | Actions and outcomes |
| --- | --- |
| Patina `#9bcba7` | add, added, wrote, put back, passed, pasted, duplicated, dropped, kept, completed, answered, finished reading, redo, redid, returned, returns |
| Fail `#f0716e` | remove, removed, took back, failed, failed to finish, cut, cleared agreement, undo, undid, leaves |
| Amber `#e4b363` | stopped, waiting, open, asked, raised, reopened |
| Ice `#a9c0df` | move, moved, selected, changed, changed the detail of, edited, placed, showed, decided, agreed to, marked agreed, mapped, set aside, took |
| Inherited text | ran, running, tried, started, ended and unrecognised verbs |

Multiword actions determine the tint. A particle in “took back” shares the verb’s colour. The noun, command, exit code and date retain their normal text colours.

## Hunks outside the package files

- `ui/src/ui.tsx` paints the shared product glyph used by WriterMark, rings, working strokes, terminal tabs and sidebar seats. It resolves the Cursor adapter alias and gives each Gemini gradient its own SVG identifier.
- `ui/src/workspace/part-sections.tsx` accepts the writer mark in the existing section toggle when all its entries share a writer.
- `ui/package.json` exposes the existing 139 tests through the requested `npm test`. The existing `check` command still runs those same tests after TypeScript.
- The existing `outline-check`, `rows-check`, `name-reveal-check`, `depth-check`, `document-check`, `proof-check`, and `arrivals-check` scripts follow the changed rows, headings, read position, writer tiles or folding behaviour. `rows-native-check` uses the same sort menu and reads the change date in the new facts cell.

## Verification

| Command | Exit |
| --- | --- |
| In `ui/`, `npm run check`, `npm test`, `npm run build` | 0 each. TypeScript passed and all 139 tests passed. Vite reported its large-chunk advisory. |
| `node --check` on all eight changed check scripts | 0 each |
| `ruby scripts/workflows-test.rb` | 0, 13 runs and 409 assertions |
| `node scripts/outline-check.cjs`, `document-check.cjs`, `proof-check.cjs`, `arrivals-check.cjs`, `depth-check.cjs`, `name-reveal-check.cjs` under `scripts/` | 0 for each Chromium invocation and each separate `--webkit` invocation |
| `node scripts/rows-check.cjs` | 0, both engines in its normal invocation |
| `node scripts/one-entry-check.cjs --webkit` | 0, including carrying a selection from canvas through List, Document and Record |
| `cargo build --offline --manifest-path core/Cargo.toml --bin align52 -j 2` and the locked build with `--features fixtures` | 0 each. The fixture-enabled binary served the page checks on isolated temporary data. |
| Photograph capture and side-by-side index | 0. A real List interaction also opened both mockup rows and followed the selected mockup to its canvas in each engine. |
| `git diff --check` | 0 |

The native smoke driver received a syntax check. The package verification used the browser engines. No unrelated functional breakage surfaced. The shared workspace chunk-size advisory remains.

After cleanup, both worktree target directories were absent. `df -h /System/Volumes/Data` reported 926 GiB total, 816 GiB used, 74 GiB available and 92% capacity.
