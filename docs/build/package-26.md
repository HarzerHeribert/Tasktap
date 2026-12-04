## Built

Challenge opens a part for an independent reading. The challenger can mark a gap, contradiction, assumption or unclear point at a plan element, pin or connection. Each point keeps its author, location, words and resolution in `.align52/project/challenges.json`. The board and part show where attention is needed. [Challenge at tablet width](../../output/rebuild/states/challenge/many-768.png).

A written or drawn answer goes back to the drawing agent for agreement. Set aside keeps the person’s reason. Try it gives one assumption to the challenger in a disposable project copy and keeps its verdict and observation. [Fixture recording, 19 seconds](../../output/rebuild/challenge/fixture.mp4).

Settings › Agents holds the drawing, challenge, build and result-check roles. A role can use an eligible local model. The Composer still lets the person choose an agent for one task. [Four roles at phone width](../../output/rebuild/states/settings-agents/one-360.png).

## Learned

In the timer trial, the agent changed the copied bell file and created a second file. After the trial, the original bell still contained `ring` and the second file was gone. Accepting the revised flow step then cleared Tested. The next challenger received the new step, completed its reading and restored Tested.

## Turned

- A completed reading records a fingerprint for each entry. Moving a card costs no reading. Editing text or a referenced drawing can call for another one. An unchanged part starts no agent.
- Align52 remembers the author of an accepted agent read-back. Swapping roles later cannot let that author challenge the part. An older part without a recorded author can earn Tested after the person takes a fresh agent read-back and another agent reviews it.
- A trial includes uncommitted working files. It skips Git metadata and symbolic links so a write in the copy cannot follow a link into the original. A long run shows elapsed time and uses a previous matching run for an estimate when one exists.
- Result checks use Claude Code or Codex, the two existing adapters for a fresh, noninteractive review. Both support a configured local model.
- At phone width, a challenge row keeps its words and action together. Pressing the words reveals the full sentence, kind, location and author. [Narrow challenge](../../output/rebuild/states/challenge/longest-360.png).

## Waits

The signed-in Haiku recording remains outstanding. Claude Code reported signed out in the disposable home. A direct request using `claude --print --model claude-haiku-5-5` also returned “Not logged in”. The attached recording uses fixture agents.

## Stand-ins

`scripts/challenge-check.cjs` supplies two scripted agents for the regression and recording. They use the real core, terminal hooks and project CLI. A signed-in Claude Code challenger replaces the scripted challenger for the outstanding recording. The shipped UI uses the existing drawings and signs.

## Done when

| Condition | Result and evidence |
| --- | --- |
| Start from Challenge, use a different agent, place points, resolve them and update the stage mark. | **Holds.** `node scripts/challenge-check.cjs` and `node scripts/challenge-check.cjs --webkit` exercised all four kinds, written and drawn answers, a required reason, an isolated trial and the Tested mark. Both rejected a challenger that had drawn the part. |
| A second challenge reads only what changed. | **Holds.** The same checks compared the agent’s actual `align52 project read` output with its frozen reading. The second reading contained the revised flow step and omitted the unchanged part. |
| The four roles stand in Settings › Agents and their runs use them. | **Holds.** The Settings row check exercised the role menus and drawer/challenger swap. The project-start, picture and challenge checks exercised the planning roles. The Rust package tests verified the configured worker and both independent result reads. |
| A signed-in run on `claude-haiku-5-5` shows the whole way. | **Does not hold.** The model request stopped at sign-in. The fixture film demonstrates the workflow. |

The core workspace passed 529 tests, with 25 marked ignored. Rust formatting and Clippy passed. The window passed its type check, 88 tests and production build. `scripts/ui-check.sh` passed the row and frame checks and verified 690 state pictures.
