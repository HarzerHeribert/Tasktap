## Built

The board has eleven drawing tools on its left edge. Pick a tool and press where its result belongs. A part’s page shows its pictures, plan and pins in reading order. Its six plan tools work directly on that part. The user guide and project command reference describe both routes. [Board](../../output/rebuild/states/board/many-1280.png) and [part](../../output/rebuild/states/part/one-768.png).

## Learned

I reviewed 105 pictures across seven screens at 360, 768 and 1280 px, plus both recordings. At 360 px, a long package name originally pushed its state and picture off the right edge. The name now shortens on one line, its full text is available on hover, and the picture sits below the outcome. On the empty part, the purpose stands alone. On the failing part, the picture error stays beside its caption and the flow remains readable. [Narrow package](../../output/rebuild/states/package/longest-360.png), [empty part](../../output/rebuild/states/part/empty-360.png) and [failed picture](../../output/rebuild/states/part/failing-768.png).

At all three widths the empty board shows the purpose question. On populated boards the tray clears the fitted cards. Empty Look and Project details show their headings and a way back. The editor keeps Save beside Cancel. Challenge adds one sentence to the chosen part.

The first film showed every example opening at the foot of the tray. Each example now aligns with its own key. In the agent film the flow label appears above Tea picker, the decision above Steep timer, and the picture label above the tea tin. The Composer keeps keyboard focus. [Tool examples](../../output/rebuild/motion/tray-example.webm) and [agent commands](../../output/rebuild/motion/tray-agent.webm).

## Turned

- The tray occupies a margin outside the moving board. Fitting or zooming the cards keeps the tool targets the same size.
- A press on open board space makes Look or Decision project-wide. Flow, States, Package and Challenge ask which part to use. Choosing **New part** saves the part and resumes the chosen tool.
- A connection takes two endpoints. Notes, pictures and pen strokes begun on a part stay attached to it. Picture accepts images, self-contained HTML and video recordings.
- The tool light fades after 1.6 seconds. The agent’s name and action stay at the board location until another command arrives or the person uses the board. Commands issued outside a Tasktap session are labelled **External agent**.

## Waits

Package 25 is complete. Package 26 supplies challenge records and the challenger run.

## Stand-ins

`ui/src/workspace/part.tsx` shows “No agent has challenged this part.” when Challenge is chosen. Package 26 replaces that section with the chosen part’s challenges and responses. The recording uses the real `tasktap project` executable with a temporary home and project.

## Done when

- **Eleven tools at the board edge — holds.** `node scripts/tools-check.cjs` verified all eleven shared drawings in tray order.
- **Pick, press and use a shortcut — holds.** The same check passed in Chromium and with `--webkit`. It exercised V, N, P, I, C and 1–6, saved board and part edits, and created a part followed by its first flow step.
- **Resting shows an example and plays the drawing once — holds.** Both engines measured each example beside its key, checked its one-line description and counted one drawing play. Reduce Motion kept the example still.
- **An agent lights its tool and labels its place — holds.** Both engines counted exactly six lights for six CLI writes covering a flow proposal, decision, connection, note, picture and waiting question. The question received its answer through the same command.
- **The Add menu is gone — holds.** The tools check and project surface checks exercised the replacement routes.
- **Only populated part sections appear under their drawings — holds.** The tests compared the section drawings on two parts with different contents. The picture-only part showed just Pictures.
- **Challenge opens the stand-in — holds.** Both engines reached the exact sentence from the board’s part chooser and from the part’s own tray. [Challenge at 360 px](../../output/rebuild/states/challenge/empty-360.png).

`scripts/ui-check.sh` passed its row, named-value and motion checks and verified 675 pictures across 45 screens with zero named exceptions. The surface checks passed 476 browser and 55 native checks for nested boxes. After Fit, a board with 200 items and 150 connections had zero idle changes in Chromium and WebKit.

The Rust suites passed 527 core tests and 58 host tests, with 25 conditional core tests skipped. Core formatting, all-target Clippy, the UI type check, 88 UI tests and the production build passed. Package 25 was committed locally on `build/p25`. The working tree is clean and both Cargo target directories were removed.
