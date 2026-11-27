# Tasktap UI craft

Tasktap is a dark drafting table. Use the shared rows, keys, drawings and signs. Show what exists and at most one next step. Separate groups with space and hairlines. Use amber only where someone needs to act.

1. **Rows.** Keep the name and key on one line at every width. Drop the least important column first. Shorten running text with an ellipsis and expose the full text in one interaction. Prose may wrap.
2. **Space.** Use 4, 8, 12, 16, 24, 32 or 48 px. Leave more space between groups than within them.
3. **Corners.** Subtract the inset from the outer radius to get the inner radius.
4. **Depth.** Give floating surfaces a lighter ground, a fine translucent edge and two shadows.
5. **Layers.** Page 0, row or card 1, sticky bar 2, menu or popover 3, sheet and veil 4, toast 5.
6. **Type and targets.** Aim for three type sizes. Use tabular figures in columns. Give every target at least 24 px.
7. **Waiting.** Keep a loading key’s label. For the first second show no loader. At 2–10 seconds show a local spinner or page skeleton. Beyond 10 seconds show measured progress, an estimate and a way to stop.
8. **States.** Render empty, one, many, longest text and failing at three widths.
9. **Origin.** Grow a menu from its key, a popup from the middle of the window and a board item at its place. Leave by the same route.
10. **Timing.** Press, select and hover immediately. Switch or check in 100 ms. Menus enter in 180 ms and leave in 120 ms. Panes, sheets and popups enter in 240 ms and leave in 180 ms. Move a board card with a 350 ms spring. Bounce is zero except for a hand-dropped card (0.15). Animate only transform and opacity. Let the next input interrupt.
11. **Signs.** Show one sign at the thing it describes. Keep one thing moving at a time. Use an interrupting popup only to prevent data loss.
12. **Drawings.** Use the shared 24-unit hand to name a tool, show a stage or explain an empty pane once. Omit empty sections.

| Sign | While motion is on | Still twin |
| --- | --- | --- |
| Working | The agent’s mark breathes while it works. | Its mark and words stay. |
| Loading | After 1 second a light crosses grey lines until the page arrives. | The lines stay. |
| Arrived | An outside change lights its place once for 1.6 seconds. | Its mark stays. |
| NeedsYou | An amber mark and one key stay until answered. | Same. |
| Failed | A red mark, what failed and the next step stay at the failure. | Same. |
| Refused | The field shakes once for 300 ms. Its reason stays beside it. | Only the reason. |
| Done | The key names the outcome. Its check appears over 300 ms. | The completed check. |

Nothing blinks. Only Working and Loading repeat. Use the named values in `ui/src/tokens.css`. Keep meaning, focus and hit areas intact under Reduce Motion.
