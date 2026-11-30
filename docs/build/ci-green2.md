# The two macOS failures in run 46505347921

The failed-step log contains two independent failures. Smoke continued through worker reattachment and reported one failed check. Interface completed the closing and countdown checks in both engines and the Chromium terminal-controls check. WebKit stopped at 1180 px and default text size.

## Capture setup

The host's `ready` event means its core has started. The workspace accepts commands after its subscription has received the first records and `project.startup` has selected the view. Until then `command()` returns immediately and the window shows its startup state. The old native driver sent two core requests, slept for 1.2 seconds and issued Open Folder once. If startup finished after that command, polling for a folder could never recover it. The same poll also required the fixture agent to be present, so the error message alone cannot distinguish the two conditions in the hosted run.

A disposable copy of the built pages held the startup continuation for six seconds before setting `ui.ready`. It ran in the native debug host with the real fixture core. Immediately before Open Folder the agent was present, the view was empty and `ui.ready` was false. Once ready, the view was still empty with zero folders. Issuing the same command then opened one folder and showed its workspace.

The driver now waits for the page to report that it has loaded and for the workspace to accept commands. It awaits the preference-write and detection replies, checks the selected fixture agent in the page, then opens the folder once. The existing folder and deck deadlines apply to the exact fixture path. Startup, agent availability, folder registration and the visible workspace have separate failure messages. Timing still starts in the capture sheet. The checks for frame intervals, key latency, refused or lost input, caret position and the thought reaching work all retain their original limits.

On macOS 27.0.1, with four `yes` processes running, all ten original `flow-check.cjs --app --debug --short` runs on the delayed host failed with `the folder did not open`. All ten runs with the repaired driver reached the frame measurement's display check. In a separate ten loaded native runs on that host, the driver returned the expected agent, the exact selected folder and its visible deck every time.

The ten repaired native runs did not establish the on-screen frame budget. Two timed out waiting for the app after the display check. A trace of the second reached the three-second quiet sample and then waited for the 11-second active sample. The next eight detected the locked session before sampling. The native debug channel separately returned synthetic reports of 180 through 5,000 frames successfully. The reason for the two missing live reports remains unverified.

With the session locked, ten additional loaded runs connected an 1180 px headless WebKit page to the native fixture's real core and opened project. Each ran the original three-second quiet and 11-second active probes with reduced motion, as on the hosted Mac. All ten thoughts reached working and done. Across 1,147 active-sample keystrokes, the probes recorded zero lost keys, refusals or caret displacements. The 95th-percentile frame interval was 19–20 ms in this headless configuration.

## Keyboard focus on the sidebar

At 1180 px with full motion, the sidebar button owns the keyboard during the closing slide. At the end, the window remembers its focus ring and transfers focus to the title-bar button in its layout effect. At 360 and 720 px the sidebar opens as an overlay without the wide-window slide.

The old check waited two animation frames, then used Playwright's `locator.evaluate`. Playwright 1.60 resolves the locator to an element handle and sends a second request to evaluate the predicate. The 140 ms closing slide can end between those operations. In twelve WebKit traces that spanned the handoff, the saved element was detached and the replacement button already owned focus with `:focus-visible`. Delaying that test round trip by 220 ms reproduced the hosted assertion in ten of ten runs at 1180 px and default text. Without the injected delay, the original full WebKit check passed ten of ten loaded runs.

The check now reads `document.activeElement`, the button identity, visibility and keyboard ring together in the page. It presses Enter again with that same keyboard focus and checks both directions, after two frames and again at rest.

Ten complete loaded WebKit runs passed with the revised check. Ten more runs at the hosted viewport passed with the same 220 ms delay applied to the test protocol.

## Complete local jobs

The workflow's Interface commands ran in order with the load generators stopped, Node 22.22.3, the locked npm dependencies and the repository's Chromium and WebKit builds. The job exited successfully in 22 min 40 s. All 88 UI tests and 3,870 state pictures passed. Its last step completed the closing, countdown and terminal-controls checks, including WebKit at 1180 px and default text size.

The complete Smoke commands ran separately, including the workflow's Rust install (stable 1.100.1), npm installs, browser setup, build and native fixture run. They took 13 min 9 s. Smoke reached the final worker reattachment and recorded one failure. The macOS 27 Siri writing-button check requires an unlocked display. The capture section opened the folder and reported that it could not time a locked screen. The native microphone request was also skipped for the locked screen, and the optional real speech model was absent. Hosted checkout, cache and artifact actions were outside these local runs.

## Hosted time limits

| Job on macOS 26 | Elapsed | Job limit | Time left |
| --- | ---: | ---: | ---: |
| Interface | 56 min 49 s | 60 min | 3 min 11 s |
| Smoke | 45 min 8 s | 60 min | 14 min 52 s |

**Interface** was the only one of these jobs within a fifth of its limit. Its longest steps were the craft and picture checks (19 min 56 s), flatness checks (13 min), list alignment (5 min 40 s) and Settings rows (4 min 5 s). The final closing step took 2 min 18 s before it failed. The Smoke step took 44 min 15 s, including 31 min 38 s to build. Neither job sets individual workflow step timeouts. GitHub measures each whole step. Its timestamps cannot assign an elapsed time to each locator wait or native poll inside a step. Smoke did print a comparable startup measurement of 3,468 ms against its 5,000 ms window limit.

The full Interface log also reports 95th-percentile frame intervals of 83.4 ms and 108 ms on the 200-item board. That check records the intervals as diagnostics. Its assertion is zero mutations while the board is idle, which both engines met.

Host, Public site and all three Core jobs passed. The two required aggregate checks reported their failed dependencies. Publication and the subsequent install check were skipped. Smoke skipped the macOS 27 Siri writing-button check on macOS 26, delegated list alignment to Interface and used the speech fixture without an optional real model. The hosted Mac requested reduced motion. [GitHub Actions run 46505347921](https://github.com/HarzerHeribert/Tasktap/actions/runs/46505347921)
