## Built

A board selection can travel to another project with its parts, plan entries, pictures, pen strokes, notes and internal connections. In the Mac recording, Tea picker moves to Tea shop with its leaf and tin pictures. Later, a terminal selection becomes a note credited to the fixture agent. Dragging the note back gives the Composer a command that reads it. [Mac recording](../../output/rebuild/motion/board-hands-mac.mp4)

Pasted text lands at the pointer. A web address opens from its note. Several files land side by side. A part outlines itself while it can accept a drop. An unsupported file gets a reason next to the pointer. A slow transfer shows measured progress, an estimate and Stop. [User guide](../../site/docs/index.html) and [project command](../project-command.md)

## Learned

WebKit can finish a short move over the original card without sending a drop event, then start the next pen stroke with a mouse press before it sends a pointer press. The regression check now moves a part with its attached note, draws a connection immediately afterwards and undoes the stroke. [Connection check](../../scripts/connection-check.cjs)

I reviewed 105 pictures across the board, Composer, terminal, result, session, Earlier and Home at 360, 768 and 1280 pixels. I corrected a long link that crowded its part and removed a competing failure from the refusal scene. The link now occupies one line. The speaker sits above the quoted words. At the narrow width, a Composer reference wraps inside the writing field while Start stays visible. Terminal text keeps its columns, and the result and history rows retain their existing controls. [Board pictures](../../output/rebuild/states/board) and [Composer pictures](../../output/rebuild/states/capture)

## Turned

- Paste uses the centre of the board until the pointer has visited it. Duplicate offsets a group by 32 board pixels. Option-drag chooses the copy’s position.
- Each project keeps its own undo history while its window is open. Undoing a cut restores the part order and connections to things outside the selection. The project’s single purpose stays with its project.
- Copied packages keep their brief. Draft packages stay draft and other copies start ready. A quoted agent keeps the credit when the person places the note.
- Tasktap keeps the structured copy and original file bytes locally. The system clipboard carries readable text and an already displayed single image when it accepts that format. Terminal and Composer drops insert a read command at the input and leave Return to the person.

## Waits

Direct paste into Mail or Pages was unverified. Chromium’s clipboard returned both text and PNG, and a keyboard paste restored the picture. The Mac recording used the checkout’s WKWebView and test-supplied clipboard and drag events.

## Stand-ins

The test agent in [core/src/roles/fixture.rs](../../core/src/roles/fixture.rs) supplied a repeatable answer in a temporary home and ran the real project command. There are no production stand-ins or new signs or drawings awaiting Prism.

## Done when

- **All seven behaviours hold in Chromium, WebKit and the Mac window.** Run `node scripts/board-hands-check.cjs`, then repeat with `--webkit` and `--native --record`. The checks measured placement within two screen pixels of the pointer, verified a pressable link, placed two files 240 board pixels apart, and copied a mixed selection between projects. The copied 260,000-byte recording matched the original byte for byte. A held upload showed its estimate after ten seconds and Stop left the pin count unchanged. [Acceptance check](../../scripts/board-hands-check.cjs)
- **Points 3, 5 and 6 are recorded.** The film shows duplication, cut and cross-project paste, a terminal quote attached to a part, and references entering the Composer and terminal. [Mac recording](../../output/rebuild/motion/board-hands-mac.mp4)
- **Each board edit is one undo step.** The checks undid a file group, duplication, Option-drag, a cross-project paste, a cut and an attributed note. Undo restored the cut part’s original position in the plan.
- **Agents can read pasted and dropped things.** The fixture agent ran `tasktap project read --at part/tea-picker` through its session. The same quote, pin key and speaker were readable directly by pin key.
- **Text fields, terminal and Composer keep their own clipboard handling.** Pasting into those inputs left the board count unchanged. Dropping a reference preserved the existing Composer draft.
- **Build and craft checks passed.** 529 core tests, 58 host tests and 88 UI tests passed. The core suite ignored 25 conditional tests. Rust formatting, Clippy, the UI type check and build, the board, connection and tool checks, and `scripts/ui-check.sh` passed. The inventory contains 690 state pictures and zero named exceptions.
