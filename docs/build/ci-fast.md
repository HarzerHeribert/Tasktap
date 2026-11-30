# A fast run of the checks

Both required check names still run on every push to `main` or `rebuild*`, on pull requests and on manual runs. The first job writes the expected jobs for the commit. Each required check compares the actual result of every direct dependency with that plan. A selected job must report `success`, an unselected job must report `skipped`, and the planner itself must succeed. Each of the three core platforms and both Mac page groups reports individually. A cancelled worker, a missing result or an accidentally skipped job turns its required check red.

## Runner budget

A full run uses five Mac slots. Public site → Host, Mac core → Workspace, and Layout → Mac installer each use one slot. Board and Smoke each start in their own slot. The workflow tests enumerate every group of six Mac jobs and verify that each group contains a dependency. Each link consults its own path decision. Skipping the site on a core change allows Host to start immediately. The live Mac installer runs after deployment, once the other jobs have ended.

| Job | Machine | Work and reason for placement | Warm minutes, estimated |
| --- | --- | --- | ---: |
| Changed paths and workflow rules | Ubuntu | Git range, tip whitespace and the repository's workflow tests use Git, Ruby, Node and shell. | 0.2–0.5 |
| Public site | macOS 26 | Parse and build the site, check installer asset names, guide and landing page, then turn the photographed window. WebKit measures the command line and the story test compares rendered pixels. Upload the checked Pages artifact on main. | 0.8–1.5 |
| Core on ubuntu-latest / windows-latest / macos-26 | Respective OS | Format, Clippy and the complete workspace tests exercise each OS. Windows builds ConPTY beside the core and runs in PowerShell with Unix tools removed from PATH. | 4–5 / 12–13 / 4–5.5 |
| Interface types, tests and core behavior | Ubuntu 24.04 | TypeScript, unit tests and script syntax use Node. `earlier-check` asserts capability requests and error messages in Chromium. `project-registry-check` asserts RPC, file mapping and reconciliation against a real fixture core. Neither measures text or uses WebKit. Ubuntu 24.04 has browsers for the locked Playwright version. | 2–4 |
| Board and real-core page checks | macOS 26 | Flat surface inventory in both engines, board operations and live deadlines. On a renderer change it also captures the default-text craft pictures. | 8–13 |
| Mac pages (layout) | macOS 26 | Alignment and Settings, alongside small-text craft pictures. These use Mac system fonts, WebKit keyboard focus and rendered pictures. | 8–12 |
| Mac pages (workspace-pages) | macOS 26 | Workspace controls, craft rules, type roles and large-text craft pictures. These check WebKit layout, pointer hits and native text metrics. | 5–8 |
| Host on macOS (lint, release build) | macOS 26 | Format, build the release app, lint, test native menus and voice, check bundle identity, executable and ad-hoc hardened signatures. Tauri, AppKit and codesign need the Mac. | 7–10 |
| Smoke on macOS | macOS 26 | Build production and fixture cores, speech helper and debug host. Drive the real app and its terminals, OS services and WebKit. The independent type, words and Composer suites run on the other Macs. | 9–13 |
| Mac / Windows install line (stand-ins) | macOS 26 / Windows | The Mac test mounts images and checks signatures. The Windows test exercises both PowerShell editions and the installer refusal paths. | 1–1.5 / 0.5–1 |
| UI, behavior and documentation | Ubuntu | Check results for the browser jobs, site, three core platforms and both installer suites. | 0.1–0.3 |
| macOS build and notch geometry | Ubuntu | Check Host, Smoke and the two Mac page jobs that now carry part of smoke. | 0.1–0.3 |
| Publish GitHub Pages | Ubuntu | After both rules and Public site succeed on main, verify release assets, signing team and picture freshness, then publish the tested artifact. | 0.2–0.8 |
| The Mac line installs the newest release | macOS 26 | After a successful publication, run the real installer into the runner's temp folder and verify the downloaded app signature. | 0.5–2 |

The target is 15 minutes wall time with warm caches. The longest paths include the Windows core, Board, Smoke and Mac core → Workspace. Mac core took 5m 25s in the baseline. Adding the estimated 5–8 minutes for Workspace puts this chain at roughly 10½–13½ minutes. Public site → Host runs alongside it. Queueing, cache transfers, Pages and downloading the live release add wall time. The first hosted run with warm caches will establish the elapsed time. A site-content edit on main has a much shorter path through the planner, site, two brief rules and Pages, estimated at about 2–3 minutes to publication. The live-install check follows it.

## What selects a job

| Changed paths | Checks selected in addition to the planner and rules |
| --- | --- |
| Ordinary `site/**`, including `site/index.html` | Public site. Its asset-name check covers the landing page's download links. |
| `site/install.sh` / `site/install.ps1` | Public site and the Mac installer. The Mac check reads both scripts. The PowerShell change also selects the Windows installer. |
| `ui/**` | Linux interface, all Mac browser jobs, Host, Smoke and Public site. The app embeds the pages and the site checks the UI against the frozen demo and guide. |
| `core/**` | All three core platforms, Linux interface, Board, Host and Smoke. Board and registry tests exercise a real core. |
| `core/proto/**` or the sample project in `core/tests/fixtures/project-plan/**` | The core row plus both Mac page groups and Public site. The page fixtures and the site's freshness stamp consume these files. |
| `core/src/agents/**` | The core row plus both Mac page groups. Settings reads agent option copy from Rust. |
| `host/**` | Host and Smoke, including the frame check that reads the host's scrollbar script. |
| Workflow files, scripts directories, lock files, unclassified paths, manual dispatch or an unavailable comparison | The full set. These rules take precedence over directory ownership. |
| Mixed or empty range | The union of the affected jobs, or planner and required checks alone for an identical tree. |

A rebuild push compares the pushed SHA directly with `origin/main`, including the first push of a new branch. A push to main compares the event's `before` with its pushed SHA, even if a rebuild run already checked that SHA. A pull request compares its base SHA with the tested merge commit. The planner refreshes main for every rebuild push and fetches any missing base SHA with depth one. It reads NUL-delimited paths, with rename detection disabled so both sides are classified. The existing whitespace assertion still checks the tip commit.

## Browser coverage

Within each Mac page job independent lanes start together. Board finishes with the real-terminal countdown after its browser and fixture launches have settled. Within a lane commands run in order, and a failure in any lane fails the job. The group logs include elapsed time per lane. On failure Actions retains those logs and page evidence. `scripts/ci.sh --steps [branch]` lists each actual job, including the individual core platforms, skips, step durations and failures.

| Lane | Checks and placement |
| --- | --- |
| Flat | `flat-check` runs the full seven-driver suite in both engines, including the board, pictures, surfaces and sheets. It inspects nested boxes and narrow layout. |
| Board | `tools-check` in both engines, `part-view-check`, `part-delivery-shots`, `challenge-check` and `packages-check` in both engines, then `vision-build-check`. They exercise native-style shortcuts, compare pictures or inspect layout at several widths. |
| Countdown | `countdown-check` runs once per engine against the real core. It exercises Mac keyboard shortcuts and reduced motion in WebKit. |
| Alignment | `align-check`, `status-window-check`, `models-check`, `windows-check`, `motion-pages` and `instrument-shots`. These measure text columns, narrow controls and hit targets or photograph pages. |
| Settings | `settings-rows-check`, `late-cleanup-check`, `starting-check`, `words-check`. They cover Mac and Windows page states, pointer and keyboard focus, WebKit teardown, startup shortcuts and the text reached by each row. |
| Workspace | `z-shell-check`, `rows-check`, `closing-check`, `terminal-controls-check` in both engines and `composer-check`. They inspect real geometry, screenshots, text fit and focus. |
| Craft rules | `ui-check.sh --rules` runs fixture cleanup, value, motion, row, frames, record and both window-join checks. The DOM and geometry checks keep the suite on Mac. |
| Type | `type-check` measures rendered type roles, key sizes and line heights. |
| Craft pictures | `ui-check.sh --pictures SIZE` runs Chromium and WebKit side by side for one text size. Board handles default when the renderer is selected, Layout handles small and Workspace handles large. Both engines visit every screen and state at every width. |

Each engine/size pass generates **43 screens × 5 states × 3 widths = 645 pictures**. Six disjoint passes yield **3,870**. Each pass runs `states-check.cjs` on its own new output directory. It checks every expected filename, PNG signature, dimensions and trailer, and rejects extra PNGs. The workflow tests execute the actual shard scripts with command recorders and check the complete invocation inventory, engine flags, all six pairs and failure propagation. The ordinary `scripts/ui-check.sh` and `host/scripts/smoke.sh` entry points still run their full desk suites.

## Build choice

The release job and smoke job build different products. The former seals a release bundle. Smoke needs a debug host with its command channel and a second core built with the fixture feature. In run 46505347921 the release build step took **12m 14s** and smoke spent **31m 38s** building. Handing off the release bundle would still leave the debug host, fixture core and native checks downstream of the producer. The old release build plus the remaining native smoke checks exceeds 19 minutes before transfer. At the measured local warm release-build time of 6m 19s, a 0.5–1 minute transfer followed by a 9–13 minute smoke job would take roughly 16–20 minutes. The estimate assumes the release core is reusable and leaves the fixture core and debug host to Smoke. [Measured GitHub run](https://github.com/HarzerHeribert/Tasktap/actions/runs/46505347921)

Both jobs build in clean targets. They share registry-crate compilation and whisper.cpp compiler results through sccache. The GitHub cache namespace includes the runner OS, architecture, hosted image version and both Cargo lockfile hashes. Inside that namespace sccache keys compiler invocations on the compiler, arguments and input content. The wrapper sends only registry Rust sources to the cache. Workspace crates, build-script execution, Tauri's procedurally embedded page assets, final linking, bundle assembly and signing run against the checkout. The CMake compiler launchers cache C/C++ compilation. Each job still runs the existing pinned download/checksum recipe, and builds the speech helper from its current source. [sccache action](https://github.com/mozilla-actions/sccache-action) and [Rust compiler-cache behavior](https://github.com/mozilla/sccache/blob/main/docs/Rust.md)

## Local verification

The changed workflow passed actionlint 1.7.12. A separate lint of the unchanged release workflow reported four existing ShellCheck warnings (lines 167, 207, 213 and 369). The Ruby workflow tests passed in a local replica of the sparse checkout used by the planner, with **11 tests and 331 assertions**. They exercise a first rebuild push from a depth-one checkout, a stale main ref, a multi-commit landing on main, mixed and renamed paths, identical trees, missing plans, wrong skips, cancellation and failure within a background lane. A reporter fixture covers the new page job name, a skipped job and a step duration. Against the actual baseline, `scripts/ci.sh --steps rebuild-phase-2` returned exit 1 and identified the failed smoke and closing steps.

On this Apple silicon Mac running macOS 27, the checks used Node 22, Playwright's locked Chromium and WebKit, and a disposable home. Times below are elapsed wall time. Page jobs started with the UI built. The local Ubuntu browser job used the Playwright 1.60.0 Noble image and a Linux fixture built from this checkout. Some local jobs overlapped on this one machine. GitHub gives each job its own runner.

| Local check | Elapsed | Result |
| --- | ---: | --- |
| UI types, unit tests and syntax of every CJS script | 5 s | Passed |
| Chromium behavior and real-core registry lane | 15 s on Mac, 21 s on Ubuntu | Both passed. The separate Linux fixture build took 1m 36s. |
| Site build, asset names, guide, landing page and story in both engines | 15 s | Passed |
| Mac core format, all-target Clippy and workspace tests | 3m 51s | Passed |
| Linux core workspace tests | 1m 53s | Passed on Linux arm64 with a warm target and the checkout’s full Git index. |
| Release build, then host format, Clippy, tests and signature checks | 4m 14s + 1m 02s | Passed. The first release build had previously compiled whisper libraries available. |
| Mac installer stand-ins | 55 s | Passed |
| Release readiness | 3 s | The signing team, picture stamp and three public release assets satisfied the deployment step. |
| Real installer into an empty temp folder | <1 s | Refused because Tasktap was already running, including on a second attempt after smoke exited. |
| Full native smoke, first invocation | 9m 33s | The macOS 27 writing-tools check failed to observe the system emoji picker. The capture-flow check and the remaining native smoke sections passed. |
| Full native smoke, warm targets | 5m 57s | The writing-tools check failed to retain Composer focus for five seconds. The other sections passed. |

The Mac page groups used the production shell commands, including CI’s requirement that WebKit start. Lanes in the same row overlap, except for Board’s countdown. Each picture lane time includes both engines and their PNG validators.

| Mac page job | Whole job body | Elapsed per lane |
| --- | ---: | --- |
| Board | 4m 36s | Flat 3m 13s, board operations 4m 09s, default pictures 1m 42s, then countdown 27s. All passed. |
| Layout | 4m 22s | Alignment 4m 22s, Settings 4m 16s, small pictures 1m 52s. All passed. |
| Workspace | 3m 24s | Workspace controls 2m 26s, rules 2m 16s, type 3m 24s, large pictures 1m 44s. All passed. |

Earlier experiments overlapped several simulated runners, compiler builds and native smoke on this Mac. They exposed a sidebar focus failure, a missed fixture terminal and a loading indicator appearing before the 950 ms check. The motion check now pauses the virtual page clock before advancing those same 950 ms. Board runs the short real-shell countdown after the parallel checks because its idle-close assertion failed twice during simultaneous fixture launches.

The writing-tools check runs on macOS 27 and later. The same section in the baseline on macOS 26 took zero seconds. A separate intermediate retry was interrupted by an edit to the running shell script. The warm time above comes from a subsequent complete invocation of the final script.

Two local releases used the same checkout path, the same pinned whisper.cpp source and an empty Cargo target and sidecar directory for each build. With a local sccache 0.19.0 disk backend, the first build took **9m 50s** and the second **6m 19s**. Across both, sccache reported 431 Rust hits and 39 C/C++ hits, 489 misses and four C/C++ cache errors. It compiled the misses and both bundles completed. Other local checks overlapped. GitHub uses the same pinned sccache version with remote storage. Its hit rate, transfer time and wall time remain unmeasured. The shared cache held 321 MiB at the end of the local test.

The old hosted interface took **56m 49s**, including **19m 56s** for craft rules and capture. Its three WebKit picture passes took 6m 12s, 5m 54s and 4m 59s. That puts one WebKit size on each of the three Mac browser runners in the full plan. The old interface failed in the closing step. Its smoke job took **45m 08s** and failed when the capture-flow fixture could not open a folder. The local browser and native checks retain those assertions. [Baseline jobs and individual step times](https://github.com/HarzerHeribert/Tasktap/actions/runs/46505347921)

The Windows core, ConPTY and PowerShell installer require Windows. GitHub’s macOS 26 browser builds, cache service, runner queue, Pages deployment and post-publication install remain unverified. The local readiness check used the current public release. No workflow was dispatched or deployed during this measurement.
