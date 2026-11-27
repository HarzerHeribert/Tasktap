## Built

Home shows each project on one pressable row with its stage, what needs you and how many agents are working. Answer, Look, Result and Earlier open the corresponding work. Usage keeps each agent’s figures in aligned columns. [Home with several projects](../../output/rebuild/states/home/many-768.png) and [a question arriving](../../output/rebuild/motion/home-project-arrival.webm).

The board, List and part page share the five-stroke stage mark. List sorts by Part, Stage, Open, Package and Changed. The Composer leads with the agent’s product mark and name. Its menu holds the shortcut and the weight for this task. [List](../../output/rebuild/states/list/longest-1280.png) and [agent menu](../../output/rebuild/states/agent-menu/many-360.png).

Press a package line to edit it beside the agreed picture. Return saves, Shift-Return adds a line and Escape cancels. A failed save keeps the draft and puts the reason next to Save. The brief says Left out, Already settled and Reuse. A finished run says Returned, its report says Changed from the plan, and the registry key says Review. [Package editor](../../output/rebuild/states/package-edit/many-768.png), [returned work](../../output/rebuild/states/package-return/many-768.png) and [user guide](../../site/docs/index.html).

## Learned

I reviewed 210 pictures across 14 views at 360, 768 and 1280 px. At 360 px, long Home names shorten while their action keys stay visible. The List keeps the name, five strokes and open count. In the 200-part scene the rows hold their height. On the board and the part page, a Building part can still have an unlit Tested stroke.

The first pictures showed Already settled wrapping, Build competing with Save, and a narrow split squeezing the result into two thin columns. In the final pictures the label fits, Save has the emphasis, and the picture follows the returned text when space is short. New task and the notch keep the agent before the field. The failing views keep the available rows or draft visible. [Narrow brief](../../output/rebuild/states/package-edit/longest-360.png), [split Result](../../output/rebuild/states/result/longest-360.png) and [failed stage read](../../output/rebuild/states/list/failing-360.png).

## Turned

Changed records the latest edit to a part or one of its entries observed on this device. A moved entry dates both parts. Existing plans start with a blank date until an edit is observed. Open counts unanswered questions attached to the part or its entries. Package shows the state, with the full package names available on the cell.

List starts in natural name order. Changed starts newest first. A second press reverses the order. Narrow panes keep all five choices in the sort menu. Home reads stages for up to four folders at once so opening a large set of projects leaves room for interactive requests.

## Waits

Package 24 has no outstanding implementation work. The branch `build/p24` is ready for the join with packages 23 and 25. Usage figures, provider sign-in states and returned builds in the pictures used test records. The native edit and its saved Markdown used a real core and a temporary project.

## Stand-ins

- `ui/src/workspace/home.tsx` and `ui/src/workspace/part.tsx` use the existing empty Home and part heading until package 23 supplies the frames.
- `ui/src/workspace/board.tsx` and `ui/src/workspace/part.tsx` retain the existing Add control and part sections until package 25 supplies the tray and tool-headed sections.
- The Tested stroke reads the fact supplied by `core/src/plan/stages.rs`. Package 26 supplies the challenge work that can light it.

## Done when

| Requirement | Result and evidence |
| --- | --- |
| All eight changes hold in the running window | **Holds.** `node scripts/rows-native-check.cjs` exercised Home, the agent menu, seven parts and a package save in the Mac window. `node scripts/rows-check.cjs`, `home-shots.cjs`, `packages-check.cjs`, `weights-shots.cjs` and `project-registry-check.cjs` covered the remaining actions, labels and failure paths. |
| Home has no Numbers or Matched their picture | **Holds.** The Home check verified both removals and two named usage rows, including a reported zero. |
| No package field is a bordered text box | **Holds.** Chromium and WebKit checked all four borders of every field. The native check read the edited outcome back from the package file. |
| The Composer leads with the agent’s mark and name | **Holds.** Both engines measured the agent before the field at all three widths, checked the current project was omitted and verified end truncation of the selection. The weight check sent Heavy once and verified the next task used Standard. |
| Every board part and List row has the drawing-set mark, and every column sorts | **Holds.** The native board and List each showed seven marks. Both browser engines checked paged stage facts, both directions on all five columns and sorting by a hidden column at 360 px. |

`scripts/ui-check.sh` passed 2,595 row measurements with zero exceptions and verified 705 pictures across 47 screens. The flat-surface check passed 476 cases in Chromium and WebKit. The Rust suites passed 527 core tests and 58 host tests, with 25 core tests marked ignored. The window passed its type check, 88 tests and the production build.
