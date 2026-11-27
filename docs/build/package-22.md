## Built

A part can be building while its Tested step is still empty. The core now reports Sketched, Agreed, Tested, Building and Built independently. A project read prints a fact for each of Vision, Plan and Build. Reading this checkout showed **0 of 7 parts tested**. Reading `--at part/core` showed Sketched true and the other four facts false. [Command guide](../project-command.md#stage-facts)

The window and notch share seven signs. An outside edit lights its place once and leaves a dot. Reopening the part keeps the dot still. Saving a local edit clears it. A quick read shows no loader. A speech model download keeps its Stop key. After ten seconds it shows progress and estimates the time left from the bytes received. The drawing set contains the eleven tools, the board and both stage indicators. [Craft rules](../ui-rules.md) and [motion recordings](../../output/rebuild/motion)

## Learned

I reviewed **645 pictures** at 360, 768 and 1280 pixels wide. The narrow pictures exposed wrapped project names, broken agreement labels, a clipped Voice failure and overlapping notch controls. The failing pictures exposed a blank Behaviour pane. The corrected pane names the failed read and offers one retry. [All five states of each screen](../../output/rebuild/states)

| Screens reviewed | What I saw |
| --- | --- |
| Home, Earlier, terminal, preview and result | Long names shorten before the keys. The terminal keeps its columns. Empty results leave space where the changes would be. |
| Board, draft, editor, part, package, Look, picture, scratch pad and registry | The timer drawing stays legible. Flow labels hold one line. A failed picture or registry read names the missing content at its place. |
| Capture, Find, Send, Move, Reply, Session, Settle, Stop, folder and close sheets | Keys stay together at the narrow width. Questions and reasons can use another line. |
| Nine Settings panes and three Welcome steps | The labels and controls stay aligned. Behaviour and Models each offer a retry after a failed read. The folder step has one primary key. |
| Collapsed notch, notch Home, answer and capture | The collapsed mark fits the narrow fixture. The open question keeps its answer keys inside the panel. |

In the ten paired screens, the clearest change was on the part page. “Agreed” used to break across lines on the flow cards. Each label now fits beside its cue. The scratch strokes and timer face keep their positions. [First five pairs](../../output/rebuild/foundation-comparison-1.jpg) and [second five pairs](../../output/rebuild/foundation-comparison-2.jpg)

## Turned

A saved part counts as sketched. Built requires every package of the part to have a kept result that followed its agreed picture. The checkout carries that comparison so another machine can read it. A current build or return supplies the live state. A recorded departure brings its part back to Plan. Older results without comparison evidence leave Built empty.

The pictures use disposable projects and a fixed clock. A screen with fixed controls can look the same in more than one fixture state. When an item is absent, the harness records the view Tasktap actually opens.

## Waits

Package 26 supplies the challenge evidence for Tested. Package 27 supplies the four-line vision editor. The stage line, part marks and tool drawings are ready for packages 23, 24 and 25 to place on their screens.

## Stand-ins

- [Stage facts](../../core/src/plan/stages.rs) leave Tested false until package 26 provides challenge records. Vision reads agreed text at `purpose`, `vision/for-whom`, `vision/done-when` and `vision/left-out`.
- [Drawing set](../../ui/src/drawings/index.tsx) uses the provisional hand from the craft mock-up. The owner’s chosen hand replaces this file.
- [Browser fixtures](../../scripts/craft-scenes.cjs) provide the five record sets for pictures. The stage and arrival integration tests use a disposable real core.

## Done when

- **All seven numbered requirements hold.** `scripts/ui-check.sh` passed the row, named-value, motion and picture checks. The motion check exercised both Reduce Motion and Tasktap’s Still setting. [Known exceptions](../../scripts/ui-check-known.json) is empty.
- **The visual comparison holds.** Ten screens were captured at baseline commit `86a7130` and after the changes with the same data. `scripts/states-check.cjs` verified all 645 pictures. `scripts/motion-record.cjs` produced 22 playable WebM clips.
- **The build checks pass.** 526 core tests, 58 host tests and 88 UI tests passed. The core suite skipped 25 conditional tests. Rust formatting, all-target Clippy, TypeScript, the production UI build and formatting of the new components and check scripts passed. The alignment check and 476 Chromium and WebKit flat-surface checks passed.
- **Delivery is local.** Package 22 is committed on `build/p22`. The working tree is clean and both Cargo target directories were removed.
