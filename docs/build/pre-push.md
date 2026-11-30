# Tasktap 2.2.0 pre-push verification

Run on 30 November 2026 on an Apple silicon Mac with macOS 27.0.1, Node 22.22.3 and stable Rust 1.100.1. The shell steps used a temporary home, toolchain, browser cache and runner directory. Hosted checkout, setup and cache actions are recorded with their local equivalents. The Core matrix was exercised on macOS. Its native Ubuntu and Windows runs remain for GitHub.

The interface job took about 23 minutes on this Mac, including 3,870 state pictures. Its timeout is now 60 minutes to allow for slower hosted runners.

The published 2.1.0 app, installed into the runner directory, read a local feed and returned `available` for 2.2.0. A separate updater fixture made a 2.1.0 build with a throwaway public key, found the new version, waited for the install request, verified the signed fixture package, installed the copy stamped 2.2.0 and restarted it. Both that copy and the separately built 2.2.0 release bundle passed deep signature verification.

The release workflow reads the message of an annotated tag for the updater feed and draft release. Use [the prepared release notes](../releases/2.2.0.md) as the message for v2.2.0. No tag or remote release was created during this run.

## verify-and-publish.yml

### Core on macOS

- actions/checkout@v6 — Passed using the existing branch checkout.
- Install Rust — Passed with stable Rust 1.100.1 in a temporary toolchain.
- Format — Passed
- Lint — Passed
- Put Microsoft's console beside the core — Skipped on macOS. Requires Windows, ConPTY or Windows PowerShell.
- Test — Passed with local fixture sockets enabled. 653 passed and 26 were marked ignored.
- Test (Windows, without Git Bash's HOME and tools) — Skipped on macOS. Requires Windows, ConPTY or Windows PowerShell.
- The Windows install line (stand-ins only) — Skipped on macOS. Requires Windows, ConPTY or Windows PowerShell.

### Interface (types, tests, build, pages)

- actions/checkout@v6 — Passed using the existing branch checkout.
- actions/setup-node@v4 — Passed using Node 22.22.3 with a private npm cache.
- Release and deployment rules — Passed
- No whitespace errors in this change — Passed
- The Mac's install line refuses what it must — Passed, including the real Developer ID requirement, refusal cases and rollback with stand-ins.
- Install — Passed
- Types and tests — Passed TypeScript and all 88 UI tests.
- Build the pages — Passed
- actions/cache@v4 — Passed using a temporary copy of the pinned browser cache.
- Install the headless browsers — Passed
- The page scripts parse — Passed
- Narrow tabs and agent marks in Chromium and WebKit — Repaired the mark for missing and external writers and checked each flow node, its open detail and the board pin in both engines.
- Every list keeps its columns — Passed
- The workspace renders in every state without a page error — Passed
- Settings' rows by the pointer and the keyboard, in Chromium and WebKit — Passed
- A core of 2.0.0 is offered only what it answers, and shows no error — Passed
- What goes with a part of a page goes at once, in Chromium and WebKit — Passed
- Workspace actions wait for the first core snapshot — Passed
- Model choices and per-run agent selection — Passed
- A workspace in a window of its own, its row and its page — Passed
- The board, project starts, pictures and all Workspace pages stay flat in both engines — Passed
- Board tools, part sections and outside commands — Passed
- Plan changes reach their agents and stops leave a visible result — Passed
- A second agent challenges a part and tries an assumption — Passed
- Craft rules and five states at three widths — Passed
- Map code and reconcile an outside edit on its part — Passed
- Build a package and inspect its returned picture — Passed
- Vision and package order in Build — Passed
- The shell restores projects and shows workers as they start — Passed
- Part rows sort, the Composer names its agent and a failed package save keeps the draft — Passed
- Closing idle and running terminals, undoing a close and keeping scrollback — Passed
- actions/upload-artifact@v4 — Skipped. GitHub uploads these screenshots only on failure.

### Host on macOS (lint, release build)

- actions/checkout@v6 — Passed using the existing branch checkout.
- actions/setup-node@v4 — Passed using Node 22.22.3 with a private npm cache.
- Install Rust — Passed
- Format — Passed
- Build the app (pages, core, host) — Passed. Built the default 2.2.0 app with its core and speech helper.
- Lint — Passed
- Native host, status menu and voice meter — Passed all 56 host tests.
- The app carries its core and its identity, and seals with every program in it signed — Passed identity, executable, entitlement and ad-hoc signature checks.

### Smoke on macOS (the real app on the fixture agent)

- actions/checkout@v6 — Passed using the existing branch checkout.
- actions/setup-node@v4 — Passed using Node 22.22.3 with a private npm cache.
- Install Rust — Passed
- Install the pages' tools — Passed
- actions/cache@v4 — Passed using a temporary copy of the pinned browser cache.
- Install the headless browsers — Passed
- Smoke (the real app on the fixture agent, passive, in a temporary data folder) — Repaired the duplicate terminal font and theme setup on first mount. The first local run needed an unlocked display. An overlapping native run missed the emoji picker. The unchanged picker check passed alone and the final full smoke passed. Its covered window could not be timed, so the timing check also ran separately in the foreground. All four cold starts passed the 33.3 ms limit at 29, 33, 28 and 32 ms. No keys were lost or refused.
- actions/upload-artifact@v4 — Skipped. The final smoke passed.

### Public site

- actions/checkout@v6 — Passed using the existing branch checkout.
- actions/setup-node@v4 — Passed using Node 22.22.3 with a private npm cache.
- The site's scripts parse — Passed
- Build the site — Passed
- npm ci --ignore-scripts --no-audit --no-fund — Passed
- npx --no-install playwright install --with-deps chromium webkit — Passed the workflow command on macOS with Chromium and WebKit. Ubuntu system packages are runner-specific.
- Verify the landing page and guide in Chromium and WebKit — Passed
- Turn the photographed window in Chromium and WebKit — Passed
- actions/upload-artifact@v4 — Skipped. The site checks passed.
- actions/upload-pages-artifact@v4 — Skipped. Uploading the local build/pages directory requires a main-branch GitHub Pages run.

### UI, behavior and documentation

- Interface, Public site and Core passed — Passed

### macOS build and notch geometry

- Host and Smoke passed — Passed with the final host and smoke results. It also correctly rejected the earlier failed smoke run.

### Publish GitHub Pages

- actions/checkout@v6 — Passed using the existing branch checkout.
- actions/setup-node@v4 — Passed using Node 22.22.3 with a private npm cache.
- The newest release has what the site offers, the Mac line names Tasktap's team, and the pictures are fresh — Passed. The team ID, source stamp and three public release assets yielded publish=true.
- Deploy checked Pages artifact — Skipped. Deployment needs GitHub Pages and a main-branch run.

### The Mac line installs the newest release

- actions/checkout@v6 — Passed using the existing branch checkout.
- The Mac line, into a folder of this run's — Passed. Installed the public 2.1.0 release into a temporary folder and verified its signature without starting the app.

## release.yml

### What this run makes

- The secrets a signed run needs are there — Skipped. Repository signing secrets are available only to the signed release run.
- actions/checkout@v6 — Passed using the existing branch checkout.
- The Mac line names Tasktap's team — Passed
- The site's pictures show this app — Repaired. Regenerated the demo, guide pictures and landing-page planes from the changed UI and verified both hashes.
- plan — Repaired the default version. Both a simulated tag push and a manual dry run selected 2.2.0.
- The updater's public key is in tauri.conf.json — Passed
- dry — Passed with the disposable Tauri key pair. Used macOS base64 without line breaks.

### Mac (Apple silicon)

- actions/checkout@v6 — Passed using the existing branch checkout.
- actions/setup-node@v4 — Passed using Node 22.22.3 with a private npm cache.
- Install Rust — Passed
- This runner is Apple silicon — Passed
- Build the app — Passed with TASKTAP_VERSION=2.2.0, updates enabled and the dry-run public key.
- Import the Developer ID certificate — Skipped. Requires the release certificate or App Store Connect credentials.
- Put the App Store Connect key where notarytool reads it — Skipped. Requires the release certificate or App Store Connect credentials.
- Seal, notarise, make the disk image and the updater's pack — Passed. Sealed the app ad hoc, mounted the DMG, verified the app inside it and signed the updater archive with the temporary key.
- What Apple's tools say of the app — Passed the required deep, strict signature and entitlement checks. Gatekeeper and stapler also reported the expected absence of notarisation.
- The Mac line installs the disk image just notarised — Skipped. Requires the release certificate or App Store Connect credentials.
- What is in the bundle, and its size — Passed. Collected the bundle contents and sizes of the DMG, archive and signature.
- Forget the keychain and the key — Passed. The unsigned run had no signing keychain or App Store Connect key to remove.
- actions/upload-artifact@v4 — Skipped. Artifact upload runs on GitHub.

### Windows (x64, not code-signed)

- actions/checkout@v6 — Skipped. The release installer and its inspection require a Windows runner.
- actions/setup-node@v4 — Skipped. The release installer and its inspection require a Windows runner.
- Install Rust — Skipped. The release installer and its inspection require a Windows runner.
- Build the folder, its zip and the installer — Skipped. The release installer and its inspection require a Windows runner.
- The installer holds the app, the core, Microsoft's console and the licences — Skipped. The release installer and its inspection require a Windows runner.
- Sign the installer for the updater, and gather what is published — Skipped. The release installer and its inspection require a Windows runner.
- actions/upload-artifact@v4 — Skipped. The release installer and its inspection require a Windows runner.

### The feed, and the release

- actions/checkout@v6 — Skipped. The feed and release job requires both platform artifacts on GitHub.
- actions/download-artifact@v4 — Skipped. The feed and release job requires both platform artifacts on GitHub.
- The updater's feed, every signature checked against the key the app is built with — Skipped. The feed and release job requires both platform artifacts on GitHub.
- Copies by fixed names, and SHA256SUMS over every file — Skipped. The feed and release job requires both platform artifacts on GitHub.
- A draft release of the tag, which the owner publishes — Skipped. The feed and release job requires both platform artifacts on GitHub.
- A dry run publishes nothing — Skipped. The feed and release job requires both platform artifacts on GitHub.
- actions/upload-artifact@v4 — Skipped. The feed and release job requires both platform artifacts on GitHub.
