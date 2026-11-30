## Built

A part now opens on its flow. Each box shows a step name and its writer’s mark. Selecting it reveals the sentence below the picture. The remaining sections fold into counted rows in tray order. Agent marks carry the new or seen state. People’s entries leave the same space for the text.

Steps and sentences can be inserted or changed in place. The selected entry carries its editing actions. Canvas shapes take text directly, and the board lights only the dots near the pointer. The guide, product page and frozen pictures show the changes.

## Turned

- Pictures stay visible when their section’s words are folded. Questions keep their attachment to the original entry and appear together under Questions. A package row opens its full brief through **Open package**.
- Steps and decisions save their positions in the project Markdown. Packages live in separate files and notes have board coordinates, so their reading order is saved on this device. Another device can show those two lists in a different order.
- **Go back** follows the part content. At 360 px this keeps it clear of a wrapped sentence and the editor’s **Keep** button.

## Waits

Surface verification is complete. Delivery rings and stop outcomes await the join with Core.

## Seam

Surface changed no Core or command files. In `part-sections.tsx`, place a step’s delivery ring in `.flow-node > .entry-end`, after the name. In `project.tsx`, use `.plan-line .row-trailing > .entry-end`, after any challenge count.

Pins in `part.tsx`, challenge points and replies in `challenges.tsx`, package rows in `packages.tsx`, Vision values in `vision.tsx` and Record rows in `project-record.tsx` also expose `.entry-end`. A folded section’s writer marks and chevron sit in `.section-end`. `AuthorMark` in `authored.tsx` describes authorship and freshness.

## Done when

1. **Holds.** Four steps from a person and two agents wrap in order. Click, arrow keys and Escape select or close the sentence. Verified in Chromium and WebKit at 360, 720 and 1180 px. [Flow pictures](../../output/part-view/pv-surface-sheet-1.jpg)
2. **Holds.** `node scripts/part-view-check.cjs` inserted steps between and at the end, and decisions between and at the top, with pointer and keyboard independently. It checked the saved order on disk. [Steps](../../output/part-view/pv-surface-sheet-2.jpg), [Decisions](../../output/part-view/pv-surface-sheet-4.jpg)
3. **Holds.** The old author dots are gone. The gutter check measured sentence starts within one pixel. The guide line crosses human and agent rows. [Gutter](../../output/part-view/pv-surface-sheet-3.jpg), [Packages and challenges](../../output/part-view/pv-surface-sheet-7.jpg), [Record and Vision](../../output/part-view/pv-surface-sheet-8.jpg)
4. **Holds.** A source search found no command-style hints. The field, flatness and native window checks passed. Both engines showed the caret inside each shape and the tint around free labels. [Canvas fields](../../output/part-view/pv-surface-sheet-6.jpg)
5. **Holds.** Pixel comparisons found changes confined to dots at three zoom levels. The grid stayed aligned after panning. Touch and reduced motion kept the ground dark. [Board dots](../../output/part-view/pv-surface-sheet-5.jpg)
6. **Holds.** Core’s `cargo test --workspace --no-fail-fast`, the UI’s `npm run check && npm run build`, `sh scripts/ui-check.sh` and `node scripts/flat-check.cjs` passed. Project, picture, board, canvas and native fixture checks passed. Both browsers verified the rebuilt site at six widths.
