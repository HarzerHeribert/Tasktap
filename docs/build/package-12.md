## Built

A Project card shows its agreed picture above the part’s name. A part with two faces shows Looks on the card and both faces when opened. Choosing a view opens its drawings with its plan entries. The part’s name returns to the overview. [Project cards](../../output/rebuild/surface/project-faces-after.png) and [both faces on a part](../../output/rebuild/surface/part-face-after.png)

Draw on an empty face opens the project pad on that part. Ask for a drawing sends the part’s purpose, steps, states, decisions and registered code references to the receiving agent. The agent reads those sources and posts an SVG back into Draw. Opening cards and reading faces use the local plan and files. [Empty part](../../output/rebuild/surface/part-empty-face-after.png)

The pad keeps ink, typed SVG text and the person’s colour names. Double-click places text at the pointer. Add text or T on the paper opens a label editor. Labels can be dragged and removed. The request asks the agent to identify the drawing kind, preserve branch conditions and arrow directions, and explain a change of kind in a numbered point. The reply names its kind and proposes a view. The person can change it before agreement. [Tree scratch](../../output/rebuild/surface/draw-tree-after.png), [tree reply](../../output/rebuild/surface/draw-tree-back-after.png) and [flow scratch](../../output/rebuild/surface/draw-flow-after.png)

## Learned

Two drawings can arrive from different sessions with the same export filename. A core regression test takes both under that name and reopens the plan to check both views and their seal.

The browser checks place labels by typing after a double-click and drag them using rendered document coordinates. This mattered in WebKit, where the automation tool reported a different bounding box for the SVG text. Reviewing the captures also caught a pin overlapping a branch label and a flow squeezed between old preview tabs.

The full browser sweep exposed a layout shift on startup that also reproduced on the parent commit. The empty Composer briefly reserved space for its submit key while connecting to the core. Hiding that key whenever the Composer is empty and idle fixed the startup checks in both engines.

## Turned

- The person’s chosen view is written into the picture entry in the part’s Markdown in the same transaction that accepts the proposal and seals the element. Earlier picture entries and scratch files still load.
- The most recent agreed picture for each face represents the part. Pictures explicitly placed on the part take precedence over illustrations on its agreed steps, states and looks. For older entries without a view, an illustration on a state belongs in States, an illustration on a look belongs in Looks, and a direct SVG on a part defaults to Flow. Draw-backs can carry an explicit view.
- A structure defaults to Flow. A metaphor can propose the view it explains. The view chip makes that choice visible and editable.
- The registry asks the helper for likely parts when the person opens Map code. Reading the overview does not request those suggestions.

## Waits

The live tree check attempted to send the browser’s actual scratch request and exported SVG to the local Ollama endpoint for `qwen3-coder:30b`. The connection to port 11434 was refused. The earlier loopback server on port 21439 was also offline. The real model’s interpretation remains unverified. With the model serving locally, `node scripts/project-picture-check.cjs --ollama-tree --pictures /tmp/tasktap-tree` repeats the check and saves the returned SVG.

## Stand-ins

The browser checks use disposable project folders and agent homes. A scripted agent posts a screen from the part request and a tree with two branch points from the labelled scratch. The production core handles the requests, CLI posts, decisions, agreement, plan files and reopening. One WebKit fixture uses the credential-free CLI receipt and completion hook. The browser supplies the window and file bridge. Verification used headless browsers throughout.

## Done when

1. **A part shows its picture.** Chromium and WebKit exercised empty cards, Draw with the part already selected, Ask for a drawing, the returned screen in Draw, agreement in Looks, the card’s preference for Looks and the two faces on the opened part. The fixture checked that the agent received the part’s purpose, steps, states, decisions and registered source path.
2. **A drawing keeps its kind and its words.** Both engines exercised the two labelled branches, moving and removing a label, disk recovery, SVG export, a flow, numbered answers and changing the proposed Flow view to States before agreement. The saved part reopened with the tree in States. The local-model exception is recorded under Waits.

All six requested PNGs were inspected at 1200 × 760. The guide includes the tree scratch and reply and describes the part faces, labels and agreement controls. [User guide](../../site/docs/index.html#first-package)

Verification passed 520 core tests, 58 host tests and 88 UI tests. The core suite marked 25 tests ignored. The protocol generation check, TypeScript, UI build, Rust formatting and all-target Clippy passed. Chromium and WebKit passed the package checks and the broader browser suite. The rebuilt site and guide passed the freshness and page checks in both engines.
