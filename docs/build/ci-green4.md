# The last red job in run 46536615782

"Board and real-core page checks" failed in two lanes that ran side by side on a hosted Mac. A Codex worker found the causes and wrote the repairs, then stopped at the plan's usage limit. Claude finished and verified the work.

## The key over a selected card moved while pressed

`surface-shots.cjs` clicks **Next picture** on a selected card and expects another picture. The key's place was computed without the board's scroll offset, so on a scrolled board the key moved between pointer-down and pointer-up; WebKit sent the release to the board and the picture stayed. The key is now placed in the board's content coordinates and placed again when the board scrolls (`ui/src/workspace/board-keys.tsx`). The check holds the key for 180 ms and waits for the picture that actually loads, there and back.

## A drawn answer was refused when a reading finished at the same moment

`challenge-check.cjs` timed out waiting for the drawing agent's picture. The window had shown "The plan changed. Read the plan and try again": the second agent's finished reading advanced the plan's revision while the drawing was being saved, although the part and the open point were unchanged. Saving a drawn answer to an open point now reads the plan again on such a conflict and saves once more when the part and the point are the same; any other change still refuses (`ui/src/workspace/draw.tsx`).

## Two lanes started the same build

Both lanes built the fixture core, and one waited on Cargo's lock. The job now builds the fixture core once before its lanes start and hands them the binary (`scripts/fixture-core.cjs`, `scripts/ci-pages.sh`); the workflow tests check the order and that a failed build stops the job.

## Proof

- UI type check and unit tests passed; production build passed; every script parses.
- `ruby scripts/workflows-test.rb`: 12 tests, 409 assertions, no failures.
- The whole job body (`scripts/ci-pages.sh integration true`) passed twice on this Mac in 5 minutes each, the second time with four `yes` processes loading the machine: flat, board operations, default pictures and countdown in both engines.
- The site's demo and photographs were made again from the repaired window; `node scripts/verify-pages.cjs --fresh --stamp` passed.

Not done here: the five loaded repetitions per failure before and after that the brief asked for. The worker's notes record the held-click reproduction in WebKit; the conflict was read from the hosted log and the window's code.
