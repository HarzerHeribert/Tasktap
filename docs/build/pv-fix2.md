## Built

Take back floats over the end of a Record row on hover or keyboard focus. The delivery ring keeps its own column on the first text line, and its hover hint still names the recipient. Sheet 5 shows “drew the rehearsal sequence” on one line before and during hover. [WebKit at 720 px](../../output/part-view/pv-join-sheet-5.jpg)

## Turned

I used the row’s existing column gap between the key and the ring. On a row without a ring, the key aligns with the right edge. At 360 px, it temporarily covers part of the first line while the wrapped text stays in place. [Chromium at 360 px](../../output/part-view/pv-join-sheet-1.jpg)

## Waits

None.

## Seam

The window change is confined to `project-record.css`. The existing row, key and ring markup provide the anchors.

## Done when

- **Stable layout holds.** `row-check.cjs`, `part-view-check.cjs` and `part-delivery-shots.cjs` measured identical row, writer, sentence, time and place bounds before and during hover in Chromium and WebKit at 360, 720 and 1180 px.
- **Wrapping and key placement hold.** The rehearsal sentence wraps to two lines at 360 px without an ellipsis and fits on one line at 720 and 1180 px. The checks verified keyboard access, the borderless raised key, first-line alignment and the ring’s hover hint.
- **Photographs hold.** I inspected all six refreshed sheets. Each shows Record at rest and on hover, and each is under 300 kB.
- **Regression checks passed.** UI type checking, all 88 UI tests, the production build, `scripts/ui-check.sh`, all 472 flatness checks and the core suite passed. The site build, freshness check and browser checks passed with the refreshed embedded window. The site’s still pictures contain no Record rows.
