## Built

Draw opens beside its terminal. On a narrow window it joins the terminal’s tab row. The pad saves unfinished ink, component names and the caption in the project. The agent’s reply returns to the same pad, where you can switch between the two drawings, settle numbered points and agree on the picture.

Pictures and results have workspace tabs. Parts, packages, their editors and the registry open within Project. Home opens a returned package directly in its Result tab. The guide shows the drawing and the reply, and the site’s workspace and notch pictures have been regenerated. [User guide](/Users/eneas/projects/tapped-work/p11/site/docs/index.html#first-package)

Each name below has a `NAME-before.png` and a `NAME-after.png` at 1200 × 760. The galleries place each pair beside its board. Board 03 also guided how the terminal sits beside Draw on board 10. [Chromium gallery](/Users/eneas/projects/tapped-work/p11/output/rebuild/surface/index.html) and [WebKit gallery](/Users/eneas/projects/tapped-work/p11/output/rebuild/surface/webkit/index.html)

Across the picture formats, the tab now carries the filename once. A dashed edge and agent mark identify a proposal. The caption follows the artwork, with Leave before the agreement key.

| Screen | Board | What changed |
| --- | --- | --- |
| `draw` | 03, 10 | The terminal stays visible. The part chip and palette sit above the ink, the colour names below it, then the caption and the draw-back key. |
| `picture-points` | 10 | The reply occupies the pad. Numbered pins lead to the questions, with answer choices together underneath each one. |
| `picture-agreed` | 10 | The same pane keeps the drawing and the settled answers. Agreed replaces the action, and New sketch starts another pad. |
| `project` | 07 | The purpose leads into the parts grid and compact Look strip. Open questions and decisions share the next row. |
| `part-flow` | 08 | Flow leads with the ordered steps and their pinned questions. The part’s picture follows the steps. |
| `part-states` | 08 | State names and descriptions sit together directly under the part heading and view keys. |
| `part-looks` | 08 | The Look view puts the part’s pictures and look rules beneath its purpose. |
| `part-decisions` | 08 | Decisions follow the part heading directly. The part’s illustration no longer pushes the decisions below the fold. |
| `part-packages` | 11 | The selected package, its brief and its agreed picture line up beside the package list. |
| `look` | 09 | Colour, type, radius and measure specimens share one column. Mood pictures, rules and posted previews fill the other. |
| `package` | 11 | The brief gives the outcome, exclusions, cleared decisions and pieces to reuse their own rows. The build agent has an app menu. |
| `package-editor` | 11 | Change opens the editor at the top of the pane. The name and brief fields lead down to Save and Cancel. |
| `result` | 12 | Home opens the report alongside the picture saved at Build. Changes switches the same tab to the file diff. |
| `registry` | 14 | Code stays on its part. Paths, owners and last changes share a table, and a selected path reveals its source below. |
| `reconcile` | 14 | The outside change and its Reconcile chip share a row. The app menu opens at that row. |
| `picture-svg` | 05 | The authored diagram leads. The agent mark and dashed edge identify the proposal, with its caption and actions underneath. |
| `picture-html` | 05 | The sealed component keeps its own colours. Its tab supplies the filename and the caption follows the preview. |
| `picture-png` | 05 | The still keeps its proportions inside the proposal, with the terminal available beside it. |
| `picture-jpeg` | 05 | The wide still takes the available width. Its caption leads into a quiet Leave and the agreement key. |
| `picture-webp` | 05 | A tall still fits the pane without cropping. The agent mark sits outside the artwork. |
| `picture-gif` | 05 | The animation plays inside the same proposal frame as the stills. Its filename appears once in the tab. |
| `picture-video` | 05 | The decoded recording fills the preview above Tasktap’s playback, position, mute and full-screen controls. |
| `picture-audio` | 05 | Slats shows the playing waveform. Playback, position and mute sit below it. |
| `picture-local` | 05 | The running project stays live in its pane with the caption and review action below it. |
| `picture-shader` | 05 | The live render leads into playback, frame rate and a parameter row with Tasktap’s slider. |
| `picture-text` | 05 | Terminal output retains its ANSI colours in a code block, followed by its caption. |
| `picture-pdf` | 05 | The document page occupies the preview. Authorship and agreement stay outside the document. |
| `picture-thumbnail` | 05 | The Mac Quick Look thumbnail sits on its own backing inside the proposal, with the caption below. |
| `picture-before-and-after` | 05 | Both named previews fit side by side above their shared caption and actions. |
| `picture-states` | 05 | The empty, loading, failed and full examples fit in one compact grid. |
| `picture-examples` | 05 | The named case groups its input with its resulting output before the review controls. |
| `picture-sizes-and-themes` | 05 | The narrow dark and wide light specimens keep their supplied appearance side by side. |
| `picture-frames` | 05 | Menu bar, notch, banner and window specimens fit together above the caption. |
| `home` | 06 | Needs you leads. Projects, Numbers and For later follow, with a compact Composer and room for the saved thoughts. |
| `notch-needs` | 06 | Each row starts with its status or agent mark, names the project and need, and ends with its action. |
| `settings-behaviour` | 15 | Segmented choices lead into the starting brief. Each sentence has its switch and a quiet remove key. |
| `settings-models` | 16 | The helper jobs and local agents keep their switches. Model selection uses the same menu chip as the workspace. |
| `settings-projects` | 07 | A project chip chooses the folder above its Git and AGENTS.md switches. The working surface inherits that folder. |

## Learned

- A sketch can stay open while the person moves it or changes the Composer’s agent. The receiving session has to be resolved when the person asks for the draw-back.
- A closing window can lose the acknowledgement for a write that reached disk. Comparing the saved content and its version lets the returning pad recover the last edit without overwriting a newer drawing.
- Playing and pausing the sample recording before taking its picture exposed a difference between a loaded video element and a decoded frame. The browser check now waits for playback to advance.

## Turned

- Each project has one editable pad. Draw reuses the workspace’s existing 800 px breakpoint. An embedded pad follows its neighbouring terminal, and a detached pad carries its source and agent choice with it.
- The project stores the draft in `.tasktap/project/scratch/pad.json`. The pending request and its association with a terminal stay on the device. A revised post of the same SVG from the answering terminal can update the drawing in place. An unnamed part lets the agent choose an existing part or propose a new one for acceptance.
- Parts and packages navigate within Project. A result opened from Home gets a tab with Result and Changes. Settings keeps its sheet.
- The gallery uses board 06 for notch needs and board 07 for project settings. Those surfaces share the needs list and project model shown on those boards.

## Waits

Native window stacking, activation on pop-out and physical keyboard focus on return still need observation in an unlocked Tasktap window. This run kept native app windows closed. The host tests and a two-page browser handoff covered the underlying routing and focus behaviour.

The RTF sample has faint lettering baked into the thumbnail produced by macOS Quick Look. Both engines display those same pixels. The drawing tests used fixture replies. Package 9’s separate Claude Code and Codex recordings were not repeated because its local Ollama endpoint was unavailable.

## Stand-ins

- `scripts/surface-shots.cjs` uses a disposable fixture worker to produce repeatable package and Home states. A selected real agent supplies the report in the app.
- `scripts/project-picture-check.cjs` and `scripts/surface-fixtures.cjs` supply representative media, terminal records, a scripted draw-back and a helper reply. The real core accepts the CLI posts and saves the actual pictures, decisions and agreement.
- `scripts/motion-pages.cjs` supplies host window events and file transport to the headless pages. The native host supplies them in the app. All production surfaces use the joined implementations.

## Done when

The plan’s numbered work packages end at 9. The two package 11 outcomes in the assignment supply the acceptance lines.

1. **Draw and the other work surfaces live in the multiplexer. Holds in both browsers.** `node scripts/project-picture-check.cjs` and its `--webkit` run exercised Draw from the notch and Composer, adjacent-terminal and fallback routing, recovery, narrow tabs, pop-out and return, numbered answers and agreement on the part. The layout tests cover moving the pad. The surface check opened a returned result from Home and switched to its diff in the tab.
2. **The rebuild screens use Tasktap’s own controls, hierarchy and motion. Holds in the browser comparison.** `scripts/surface-shots.cjs` and `scripts/project-picture-check.cjs --pictures` captured both builds using disposable core data. `node scripts/surface-compare.cjs` verified 38 before-and-after pairs in each engine, 152 full-size captures in total. The Project, packages, registry, models, Home, Composer, settings-row, frame, wording, alignment and typography checks exercised the controls and layout.

The core passed 518 tests, the host passed 58, and the UI passed its type check, 88 tests and production build. Both Rust workspaces passed formatting and Clippy. The site and guide passed their browser checks at six window sizes, and their source stamp matched this build. All four commits are local on `build/p11`. The working tree is clean and both Rust target directories were removed.
