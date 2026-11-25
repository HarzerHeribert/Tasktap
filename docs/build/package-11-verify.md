# Package 11 verification

The 38 screens in each gallery were captured from the joined tree on macOS at 1200 × 760. I inspected all 76 after pictures and eight additional pictures taken at the end of the Project scroller. The galleries pair the new frames with the original before PNGs copied from the main checkout and their design boards. [Chromium gallery](../../output/rebuild/surface/index.html) · [WebKit gallery](../../output/rebuild/surface/webkit/index.html)

## Picture review

| Acceptance point | Result | What is visible | Pictures |
| --- | --- | --- | --- |
| Look headings, numbers and radii | Holds | Mood and Rules each head one section. Measures carry names and units. The radius samples increase from 3 to 6, 8, 10 and 20 px. | [Chromium](../../output/rebuild/surface/look-after.png) · [WebKit](../../output/rebuild/surface/webkit/look-after.png) |
| Part flow | Holds | Each of the four steps puts its name and sentence inside one card. A single shared illustration follows the cards. | [Chromium](../../output/rebuild/surface/part-flow-after.png) · [WebKit](../../output/rebuild/surface/webkit/part-flow-after.png) |
| Home numbers | Holds | One compact row shows Agents waiting on you, Matched their picture, Results kept and Results discarded. Each value sits under its label. | [Chromium](../../output/rebuild/surface/home-after.png) · [WebKit](../../output/rebuild/surface/webkit/home-after.png) |
| Draw keys and settled answers | Holds | New sketch sits immediately after Core beside the drawing switch. The settled points show Purpose and Project purpose once apiece, each with Change answer. | Chromium [points](../../output/rebuild/surface/picture-points-after.png) and [agreement](../../output/rebuild/surface/picture-agreed-after.png) · WebKit [points](../../output/rebuild/surface/webkit/picture-points-after.png) and [agreement](../../output/rebuild/surface/webkit/picture-agreed-after.png) |
| Final row above the Composer | Holds | At the end, the overview’s Map code row, the part’s Show code row, Look’s Go back key and the editor’s Save, Cancel and Remove package row are all visible above the Composer. | Chromium [Project](../../output/rebuild/surface/current/project-end.png), [part](../../output/rebuild/surface/current/part-flow-end.png), [Look](../../output/rebuild/surface/current/look-end.png), [editor](../../output/rebuild/surface/current/package-editor-end.png) · WebKit [Project](../../output/rebuild/surface/webkit-current/project-end.png), [part](../../output/rebuild/surface/webkit-current/part-flow-end.png), [Look](../../output/rebuild/surface/webkit-current/look-end.png), [editor](../../output/rebuild/surface/webkit-current/package-editor-end.png) |
| Audio waveform | Holds | The slats sit above Pause audio, the position slider and Unmute. The caption is readable below the controls. | [Chromium](../../output/rebuild/surface/picture-audio-after.png) · [WebKit](../../output/rebuild/surface/webkit/picture-audio-after.png) |
| Names, keys, text bounds and control appearance across all pictures | Holds | The package name appears once in its brief, filenames sit in the media tabs, and actions and shortcuts sit with their controls. Text fits its boxes. Menus, switches, sliders and buttons have the app’s appearance. Navigation labels, such as the project selector, identify the destination in each place they are used. | [Package](../../output/rebuild/surface/package-after.png) · [Settings](../../output/rebuild/surface/settings-behaviour-after.png) · [Chromium gallery](../../output/rebuild/surface/index.html) · [WebKit gallery](../../output/rebuild/surface/webkit/index.html) |

## Verification

| Check | Result |
| --- | --- |
| Core workspace tests, including protocol and integration tests | 519 passed, 0 failed, 25 ignored by the suite |
| Host workspace tests | 58 passed, 0 failed |
| UI type check, unit tests and production build | TypeScript passed, 88 tests passed, Vite built the production pages |
| Rust formatting and Clippy | Both workspaces passed formatting and all-target Clippy with warnings denied |
| Project surface, pictures, packages, registry, models, Home, Composer and preview frames | Passed in Chromium and WebKit using disposable fixtures |
| Settings rows | 265 pointer and keyboard checks passed across Chromium’s Mac and Windows fixtures and WebKit’s Mac fixture |
| Settings wording | Each engine passed 567 rows in 39 states, including 328 hints and two sheets opened from Settings |
| Alignment | Both engines passed the full sweep, including text baselines, status marks, list columns, key placement, Composer and sheet alignment, and notch geometry |
| Typography | Both engines passed all 11 text roles. Each measured 314 keys at small text, 614 at default and 313 at large. |
| Site and guide | Both pages passed in both engines at 1440 × 1000, 1024 × 800, 820 × 900, 390 × 844, 320 × 780 and 640 × 450. The regenerated site passed the source freshness check. |
| Site story | All 34 parts passed across Chromium and WebKit, including keyboard and touch navigation, reduced motion and the still images shown with scripts off |
| Gallery comparison | 38 before/after pairs per engine, 152 full-size PNGs |

## Fixes from this run

- Moved New sketch beside the part name, and let narrow Look strips wrap while keeping each count with its noun.
- Used the selected package name once and made Outcome the control that opens the brief’s editing actions. The registry labels its path column and distinguishes the affected file’s last change from the Reconcile action.
- Gave the posted media descriptive captions. The capture now detects the disposable fixture worker before opening Packages, so its agent menu and Build action appear in the picture.
- WebKit painted the PDF iframe blank. The preview can now draw the first PDF page as an image and switch to the document reader. Engines that cannot decode PDF images use the reader directly. The Quick Look sample now carries legible type and colour. [WebKit PDF](../../output/rebuild/surface/webkit/picture-pdf-after.png) · [Quick Look](../../output/rebuild/surface/picture-thumbnail-after.png)
- Added a WebKit option to the single-engine checks, captured the actual end of each scroller and checked the saved SVG by decoding the image and reading the source dimensions. WebKit can report a different intrinsic width for the rendered SVG.
- Adjusted the status rail mark to centre it on the adjacent text. The alignment check now measures the text baseline with an inline marker, preserving the existing tolerances for fractional positions in WebKit. It also lets the Composer finish fitting its labels after a transition before measuring their bounds.
- Updated the site checks to use the macOS WebKit shortcut for the skip link and a user click for the clipboard action.

The site renderer regenerated the notch, chrome and workspace stills at their published pixel densities. The guide uses fresh crops of the Draw pane and the reply. [Draw](../../site/assets/product/workspace-draw.webp) · [Drawn back](../../site/assets/product/workspace-draw-back.webp)

## Scope of the evidence

All seven picture-review criteria hold in the captured states. Both PDF pictures show the first page. WebKit also passed the reader-toggle check. Rendering inside its full system PDF reader remains unverified. Native window stacking, activation and physical keyboard focus on pop-out and return still require an interactive session.

The browser runs used fixture agents and disposable homes. The host suite used the core built from this tree and the existing speech sidecar from the main checkout, whose C++ source and build recipe matched this tree. The core’s ignored cases include live agents and services, the system credential store and manual or child-process tests. WebKit used live graphics during the site check. Chromium also exercised the fallback stills.
