# Review of 3 December 2026 — path

**Done.** The breadcrumb path at the left of the project head bar is now the single place that says where you are in the plan and the single control that switches views at both the project level and inside a part. Every view shares one `.stage-head` bar at the top of `.project-page` so the path sits at the exact same `x` (`+12 px`), `y` (`+4 px`), text baseline (`+28 px`), and head height (`39 px`) across every view in Chromium and WebKit.

## Steps shown by the path in each place

| Place | Steps shown | View step (`aria-label`) & menu |
| --- | --- | --- |
| Project Board | `<project> › Board ▾` | `View: Board` — opens `Project views` menu (`Board`, `List`, `Document`, `Rules`, `Record`, hairline separator, `Statistics`; same availability conditions and order as before). Omitted if only one view exists. |
| Project List | `<project> › List ▾` | `View: List` — opens `Project views`. |
| Filtered List visit (from `ProjectFacts` or a part card's open-points count) | `← Project board esc › List ▾` | `View: List` — opens `Project views`; first step returns to the board and restores part selection. |
| Document | `<project> › Document ▾` | `View: Document` — opens `Project views`; `X new since you last read` stays at the right of the head. |
| Rules (unfiltered / filtered from a part card's rules count) | `<project> › Rules ▾` (or `← Project board esc › Rules ▾`) | `View: Rules` — opens `Project views`; the Rules filter (`All`, `Yours`, `Proven`, `Assumptions`) stays at the right of the head. |
| Record | `<project> › Record ▾` | `View: Record` — opens `Project views`; the Record filter (`All`, `Rules`) stays at the right of the head. |
| Statistics | `<project> › Statistics ▾` | `View: Statistics` — opens `Project views`. |
| Build stage (Packages) | `<project> › Packages` | No view step — Packages is a single-view stage table, not one of the project's plan views. `<project>` returns to Board. `ProjectFacts` keeps its place beside the path. |
| Vision stage | `<project> › Vision` | No view step — Vision is a single-view stage of the four vision lines, not one of the project's plan views. `<project>` returns to Board. `ProjectFacts` keeps its place beside the path. |
| Part's Canvas (normal / filtered `countVisit`) | `<project> › <part> › Canvas ▾` (or `← Project board esc › <part> › Canvas ▾`) | `View: Canvas` — opens `Part views` menu (`Canvas`, `List`). |
| Part's List | `<project> › <part> › List ▾` | `View: List` — opens `Part views` menu (`Canvas`, `List`). |
| Package inside a part | `<project> › <part> › <package>` | No view step — a package brief has only one view. `<part>` returns to the part, `<project>` returns to Board. |
| Challenge inside a part | `<project> › <part> › Challenge` | No view step — a part's challenge view has only one view. `<part>` returns to the part, `<project>` returns to Board. |
| New unsaved part (`!part.key`) | `<project> › New part` | No view step — an unsaved part has no canvas yet, only its in-place editor. |

Where views exist, the view step is a real `<button>` (`aria-label="View: <name>"`, `aria-current="page"`, `aria-haspopup="menu"`, `aria-expanded`, `aria-controls`), reachable by `Tab`, with an invariant footprint across rest, hover, focus, and open states. The menu uses `usePicker` + `popover="manual"` (top layer, no backdrop, no box-in-a-box, rows separated by `--line` hairlines, Statistics set apart behind a `--line2` `[role=separator]` hairline, current view marked in `--craft-active` ice). Keyboard support: `ArrowDown` / `ArrowUp` / `Home` / `End` move focus, first-letter typing jumps (and cycles among matching initials like `Rules` / `Record`), `Enter` chooses, `Escape` closes and returns focus to the view step, and pointer press outside closes. No new view shortcut keys were invented (none existed before).

## What was removed

- The right-hand view row (`<nav class="plan-view-switch" aria-label="Plan view">`) in `ui/src/workspace/project.tsx` and its unused `StatisticsIcon` import.
- `PartViewSwitch` (`<nav class="plan-view-switch part-view-switch" aria-label="Part view">`) in `ui/src/workspace/part-canvas.tsx` and its import/render in `project.tsx`.
- `.path-heading > .part-view-switch` in `ui/src/workspace/board.css`.
- `.plan-view-apart` and `.plan-view-switch .plan-view-stats` in `ui/src/workspace/statistics.css`.
- `.canvas-controls > .path-heading` and `.canvas-controls .path-heading :is(button, .part-view-switch)` in `ui/src/workspace/project.css`, along with the floating `path={partPath}` prop on `<ProjectBoard>` and per-view `.path-heading` heading overrides in `document.css`, `project-rules.css`, `project-record.css`, and `statistics.css`.
- Filter navs using `.plan-view-switch` (`Rules filter` and `Record filter`) were preserved untouched in purpose and placement.

## Tab strip finding (Point 5)

In `ui/src/workspace/deck.tsx`, `Tab` previously read `planFor(project).review` for the plan tab (`id === L.PROJECT`) and changed the plan tab's label to `"Record"` when viewing Record and to `partName` when viewing a part or a package inside a part. That logic was removed so the plan tab always keeps its own constant label (`label(L.PROJECT)` = `"Project"`), and no view name appears as a tab or in the tab strip.

## Photographs

Captured at 2× in both Chromium and WebKit on a disposable copy of the plan against a freshly built fixture-enabled `align52` core, stored outside the repository under `../shots/review-1203/built/path/`: `01-board` (+ `-full`), `02-project-menu`, `03-list`, `04-document`, `05-rules`, `06-record`, `07-statistics`, `08-packages`, `09-vision`, `10-filtered-list`, `11-part-canvas` (+ `-full`), `12-part-menu`, `13-part-list`, `14-part-challenge`, and `15-part-package` for each engine. Both engines measured identical coordinates across all 15 states (`relX = 12`, `relY = 4`, `relBase = 28`, `headH = 39`) and kept the plan tab labeled `"Project"` throughout.

## Files touched

- **Package UI files**: `ui/src/workspace/project.tsx`, `ui/src/workspace/project.css`, `ui/src/workspace/part-canvas.tsx`.
- **Small hunks outside package files**:
  - `ui/src/workspace/deck.tsx`: keep plan tab label fixed at `"Project"`.
  - `ui/src/workspace/board.css`: remove `.path-heading > .part-view-switch`.
  - `ui/src/workspace/document.tsx`, `ui/src/workspace/document.css`: use `.stage-head.path-heading` and pad `.doc` directly.
  - `ui/src/workspace/project-rules.tsx`, `ui/src/workspace/project-rules.css`: use `.stage-head.path-heading` and wrap `.rule-groups`/`.view-foot` in `.view-body`.
  - `ui/src/workspace/project-record.tsx`, `ui/src/workspace/project-record.css`: use `.stage-head.path-heading` and wrap body in `.view-body`.
  - `ui/src/workspace/statistics.tsx`, `ui/src/workspace/statistics.css`: use `.stage-head.path-heading`, restore `.stat-page` padding, and remove `.plan-view-apart` / `.plan-view-stats`.
- **Check and helper scripts touched**: `scripts/part-list.cjs` (shared `chooseView` helper supporting mouse and keyboard), `scripts/arrivals-check.cjs`, `scripts/depth-check.cjs`, `scripts/depth-shots.cjs`, `scripts/document-check.cjs`, `scripts/frames-check.cjs`, `scripts/look-project-check.cjs`, `scripts/one-entry-check.cjs`, `scripts/outline-check.cjs`, `scripts/package-return-native-check.cjs`, `scripts/part-canvas-check.cjs`, `scripts/part-view-check.cjs`, `scripts/project-surface-check.cjs`, `scripts/proof-check.cjs`, `scripts/record-check.cjs`, `scripts/rows-check.cjs`, `scripts/rules-check.cjs`, `scripts/rules-shots.cjs`, `scripts/same-page-check.cjs`, `scripts/same-page-look.cjs`, `scripts/state-pictures.cjs`, `scripts/statistics-check.cjs`, `scripts/tools-check.cjs`, `scripts/two-drawings-check.cjs`, `scripts/unknown-kinds-check.cjs`.

## Verification

| Command | Exit | Notes |
| --- | ---: | --- |
| `cd ui && npm run check` | 0 | `tsc -p .` + 141/141 tests passed |
| `cd ui && npm test` | 0 | 141/141 tests passed |
| `cd ui && npm run build` | 0 | Vite production bundle built |
| `cargo build --manifest-path core/Cargo.toml --offline --features fixtures --bin align52 -j 4` | 0 | Built once for photographs & page checks |
| `node scripts/value-check.cjs` | 0 | 1632 CSS declarations passed |
| `node scripts/motion-check.cjs` | 0 | 21 keyframes passed |
| `node scripts/type-check.cjs` | 0 | 11 roles, all three text sizes passed |
| `ruby scripts/workflows-test.rb` | 0 | 13 runs, 409 assertions |
| `node --check` on all 25 changed scripts | 0 | All valid JS |
| `node scripts/document-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/rows-check.cjs` | 0 | Passed in Chromium and WebKit |
| `node scripts/record-check.cjs` | 0 | Passed in Chromium and WebKit |
| `node scripts/frames-check.cjs` | 0 | Passed (WebKit, with constant `Project` tab assertion) |
| `node scripts/window-join-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/look-project-check.cjs` | 0 | Passed in Chromium and WebKit |
| `node scripts/part-canvas-check.cjs` & `--webkit` | 0, 0 | Passed in both engines (including footprint & keyboard menu assertions) |
| `node scripts/tools-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/part-view-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/two-drawings-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/one-entry-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/proof-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/arrivals-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/project-surface-check.cjs` & `--webkit` | 0, 0 | Passed in both engines (with constant `Project` tab assertion) |
| `node scripts/unknown-kinds-check.cjs` & `--webkit` | 0, 0 | Passed in both engines |
| `node scripts/rules-check.cjs` | 1 | Pre-existing failure at line 191 (see below) |
| `node scripts/outline-check.cjs` & `--webkit` | 1, 1 | Pre-existing failure at line 451 (see below) |
| `node scripts/statistics-check.cjs` & `--webkit` | 1, 1 | Pre-existing failure at line 294 (see below) |
| `node scripts/same-page-check.cjs` & `--webkit` | 1, 1 | Pre-existing failure at line 497 (see below) |
| `node scripts/depth-check.cjs` | timed out (diag exit 1) | Pre-existing wording mismatch at line 280 (see below) |
| `git diff --check` | 0 | Clean |

## Broken outside this package / not verified

- **Pre-existing check failures on `HEAD` (not touched, owned by another worker)**:
  - `scripts/rules-check.cjs:191` (`⌘Z` in Rules): `ui/src/workspace/board-keys.tsx:161–162` (changed in `build/rv-repair`, `a7111981`) requires `host.current?.closest('.project-board')`, so `OfferKey` `⌘Z` never fires in non-board views like Rules. (Opening Rules through the path view step at line 31 succeeded.)
  - `scripts/outline-check.cjs:451` (`restsWhileWayBackGoes`): `board-keys.tsx:140–142` (`standingOffer`) scopes offers to `o.scope === visible`, so a way-back created inside `part/timer` disappears upon returning to the project List. (All earlier path view switches between Board, List, and Part List succeeded.)
  - `scripts/statistics-check.cjs:294`: fails before reaching the project Statistics view because the limits list returns `['claude', 'codex', 'agy']` rather than including `copilot` and `cursor-agent`.
  - `scripts/same-page-check.cjs:497`: fails on `part/workspace-window`'s board card button name before reaching the view switches at lines 560 and 611.
  - `scripts/depth-check.cjs:280`: waits on `Move Rehearsal timer back`, while the live undo offer now reads `Undo your change to Rehearsal timer`. (Line 250 `flat()` on the path view step passed.)
- **Not run**: `scripts/package-return-native-check.cjs` (native Tauri host harness; syntax-checked only) and the standalone picture-capture scripts (`same-page-look.cjs`, `rules-shots.cjs`, `depth-shots.cjs`, `state-pictures.cjs`; syntax-checked only).

`core/target` and `host/target` were deleted. `df -h /System/Volumes/Data` reported **926 GiB total, 834 GiB used, 57 GiB available, 94% capacity**.

The implementation and this hand-back share one commit on `build/rv-path` (`git log -1 --format=%H -- docs/build/review-path.md`). Model attribution: Google Antigravity (Gemini).
