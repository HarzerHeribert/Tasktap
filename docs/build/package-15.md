## Built

The 56-second recording shows the whole first run in the packaged Mac app. A person opens an empty folder, types a purpose and takes the three parts Haiku proposes with **Take draft**. They ask for a tea card. Haiku shows a Sencha mock, waits for **Agree**, builds `index.html` and points at Tea chooser. Pressing its sentence opens the part and its agreed picture beside the terminal. [Mac recording](../../output/rebuild/first-run.mov) and [phone copy](../../output/rebuild/first-run.mp4)

An empty Project now asks one question. With a purpose typed, the key sets it and requests parts. With code in the folder and the field blank, the key names the agent that will read the folder. A helper’s purpose and parts arrive as one draft. Touching an entry exposes its own editing and leaving actions. Taking the draft checks its revision and accepts the remaining entries together. Home, the sidebar and the status line each count it once. [Empty Project](../../output/rebuild/surface/start-empty-after.png) and [fresh draft](../../output/rebuild/surface/start-empty-draft-after.png)

A bare part shows its name and sentence. **Add** in its header offers the kinds it can hold. Its first step brings Flow into view. Agreed pictures appear on the cards that own them. An ordinary first Composer task can write code and bring back a purpose and parts in that same run. Opening the folder itself still leaves its contents untouched. [Part cards](../../output/rebuild/surface/project-faces-after.png) and [first Flow](../../output/rebuild/surface/part-first-flow-after.png)

An agent can point at a plan entry, a picture, a package, its result, Draw, Look, the registry or a Settings page. Its mark and sentence appear at its task and above its terminal. The terminal keeps the keyboard. Following a pointer opens the destination beside the terminal, or opens the requested Settings sheet. Draw carries the question and sends the sketch to the asking session. Pointing at a proposed part highlights that entry in the whole draft. A newer pointer replaces the previous one. Following it or ending the task clears it. [Pointer](../../output/rebuild/surface/pointer-after.png), [opened pane](../../output/rebuild/surface/pointer-followed-after.png) and [sketch request](../../output/rebuild/surface/pointer-pad-after.png)

## Learned

The largest reductions came from treating a draft as one decision and letting an empty view wait for its first entry. The table counts visible page controls, including fields, navigation and pressable records. For example, the four controls in the fresh draft are three editable entries and one acceptance key. The inventory lists every measured label in order, including the separate sidebar, terminal, pane, Composer and status controls for each screen. [Full key inventory](../../output/rebuild/first-run-check/keys-at-rest.json)

| Screen at rest | Before | After |
| --- | ---: | ---: |
| Home, no projects / one empty project | 1 / 1 | 0 / 1 |
| Home, fresh draft / full project | 9 / 14 | 3 / 9 |
| Project, blank purpose / purpose typed | 2 / 3 | 2 / 2 |
| Project, two agent-proposed parts / helper purpose and two parts | 10 / 13 | 4 / 4 |
| Code folder, helper off / draft taken | 3 / 13 | 2 / 5 |
| Full Project, seven parts | 35 | 29 |
| Bare part / first Flow | 10 / 9 | 3 / 6 |
| Empty States, Looks, Decisions / Packages tabs | 9 each / 8 | absent |
| Populated part overview / Flow / States / Looks / Decisions / Packages | 13 / 14 / 12 / 11 / 11 / 13 | 13 / 14 / 12 / 11 / 11 / 13 |
| Part with a pending agent change | 17 | 10 |
| Picture, still or document / video / shader / audio | 2 / 6 / 4 / 5 | 2 / 6 / 4 / 5 |
| Blank pad, empty project / fresh draft / populated project | 8 / 8 / 9 | 8 / 8 / 9 |
| Pad with a sketch / returned picture with marks | 15 / 10 | 14 / 10 |
| Look, empty / named look open | 2 / 12 | 2 / 12 |
| Registry, independently opened and empty | no route | 1 back key |
| Registry, mapped on a part / two unmapped files expanded | 12 / 18 | 12 / 10 |
| Ready package / package editor | 13 / 9 | 13 / 9 |
| Returned result on its part / in its own pane | 15 / 6 | 13 / 4 |

An empty project and an unaccepted draft have no part, picture or package to open. A part with no packages now omits the list. The old first-Flow count measured a tab advertising an empty view. The new count includes the real first step. A working task gains two pressable copies of the same pointer and zero Needs you entries from it.

The default empty-project start brief went from **273 to 295 tokens**. These are comparable local Llama-tokenizer counts with the user’s task excluded. The extra 22 tokens cover filling the missing plan, waiting for picture agreement and pointing.

## Turned

The first signed-in Haiku attempt showed a mock and ended its turn waiting for agreement. Even after the person agreed, it never built the card or pointed. I added `align52 project wait <placed-file> --at <element>` and changed the brief to have the agent wait on that exact picture, build after agreement and point before finishing. The second attempt built and pointed. It also exposed a hidden first key and a cramped pane arrangement. The third attempt produced the uncut recording after those fixes.

For package 14’s open question, **Haiku drew its own clean decision tree**. The returned SVG reused none of the nine input paths. “All clear” leads from Review to Ready to build, and “Has marks” leads to Needs another drawing. The geometry check independently verified both labelled connections and three distinct nodes. Haiku also asked about the hand-drawn return arrow. [Returned drawing](../../output/rebuild/surface/draw-tree-signed-in-after.png), [actual Mac window](../../output/rebuild/first-run-check/draw-tree-window.png) and [original strokes](../../output/rebuild/first-run-check/input.svg)

## Waits

The requested signed-in observations are complete. Claude Code used `claude-haiku-5-5`. The initial launcher check stopped at Claude’s folder-trust question before a model turn. The subsequent runs used package 10’s trust handling for the exact disposable folder. No operating-system prompt was answered. The test windows were closed, and the installed Align52 and its running core were left alone.

Two of the 39 watched files changed during the signed-in checks. Their SHA-256 prefixes were `c056be247232 → 90eabd78f5c6` for `~/.claude.json` and `dab6fa5d8836 → 4d193c8baaf0` for `~/.claude/plugins/known_marketplaces.json`. The other 37 matched. Both changes were left in place. [Full checksums before](../../output/rebuild/first-run-check/settings-before.sha256) and [after](../../output/rebuild/first-run-check/settings-after.sha256)

## Stand-ins

The movie and draw-back used the signed-in CLI in a disposable project and data folder. The driver entered the person’s words and strokes and pressed the visible controls. Haiku supplied the proposals, mock, implementation, pointer and returned drawing. The movie preserves elapsed time between native window captures. The phone copy is H.264 at 960 × 618. Final keyboard, draft-pointer and Home refinements were checked in the browsers after filming.

The browser checks use fixture agents and a disposable helper. One ordinary Composer task wrote `reader.js`, finished, and left one draft containing a purpose and two parts. Exactly one task ran. A separate signed-in diagnostic explicitly asked Haiku to point at each destination kind. The person followed all eight, including a picture, package, Settings page and result. The first diagnostic exposed a wrong-pane selection, which was fixed before the successful rerun.

## Done when

- Chromium and WebKit passed the start, surface and picture checks, including single-count drafts, keyboard traversal, deferred folder writes, pointer focus and opening the destination. The registry and package checks passed in both engines.
- All 15 requested surface pictures were inspected in each engine at 1200 × 760. The signed-in tree is also saved at that size. Pictures of the superseded first states were removed. [Chromium pictures](../../output/rebuild/surface/) and [WebKit pictures](../../output/rebuild/surface/webkit/)
- 521 core tests, 58 host tests and 88 UI tests passed. The core suite retained its 25 opt-in cases. TypeScript, the UI production build, Rust formatting and all-target Clippy passed.
- The user guide and the site’s first steps describe the revised screens. The work was committed locally on `build/p15`, and the core and host build targets were removed. [User guide](../../site/docs/index.html) and [site first steps](../../site/index.html#place)
