## Built

On the recorded Tea card board, “Use fresh water.” now goes **335 board pixels** from the note’s right side to Steep timer’s left. The same connection previously travelled **1,130 pixels**. The picker’s “starts” line makes one downward sweep into the timer. The dashed line from Tea card to Tea list disappears behind the timer and resumes above it. I could follow the sweep immediately. The hidden section of the dashed line takes a second look. [Recorded board before](../../output/rebuild/surface/route-agent-before.png) and [after](../../output/rebuild/surface/route-agent-after.png).

With the inheritance connection selected, “shows” previously went left out of Tea picker, down beside the note and diagonally across the bottom half of the board. It now leaves the right of the picker and crosses the water-note connection in open space. The selected inheritance head and its editing keys stay together at the bottom. [Keys before](../../output/rebuild/surface/route-keys-before.png) and [after](../../output/rebuild/surface/route-keys-after.png).

On the nine-connection board I saw two parallel runs along the note and a rectangular turn outside the timer in the before picture. In the after picture each card sends three strokes across the gap in destination order. “Updates”, “sets” and “uses” are readable on the three strokes from the note. The long diagonals open and close in continuous bends. The centre is busy, but I can trace each stroke through its crossings. [Nine before](../../output/rebuild/surface/route-nine-before.png) and [after](../../output/rebuild/surface/route-nine-after.png).

The **26.8-second** film shows the handle join, kind and words edit, reversal, pen join and card move. Signed-in Claude Code on `claude-haiku-5-5` received **“Show on the board how the parts depend on each other”** in the disposable **Tea card** folder and added five connections. In the contact sheet the note’s stroke stays in the same gap through the handoff and the agent’s additions. In the last frame the two dashed “reads” strokes between picker and list have separate ends, “starts” bends below them, and the inheritance triangle points into Tea card from the left. [Mac recording](../../output/rebuild/connections.mov), [phone MP4](../../output/rebuild/connections.mp4), [contact sheet](../../output/rebuild/connection-check/contact-sheet.jpg), [final native frame](../../output/rebuild/surface/native-connections.png) and [agent commands](../../output/rebuild/connection-check/agent-take-11.json).

## Learned

**Largest length ratio across all 17 arrangements fell from 1.56521 to 1.05516.** On the three requested dense boards the largest fell from **1.40708 to 1.05513**. The first maximum came from a wide intervening purpose card. The final maximum came from the unobstructed diagonal pair. The native water-note connection on the recorded layout fell from **1.40523 to 1.00094**. Ratios alone can disguise a bad route because a port on the far side also lengthens the measuring chord.

The gallery shows straight horizontal and vertical connections and one curve for the close, far and diagonal pairs. The overlapping pair connects in the exposed space below the picker. The contained note uses the small gap to its enclosing border. With one obstacle the curve passes below it in a shallow arc. With two staggered obstacles it goes below the first and above the second. With a broad barrier it disappears behind the purpose card and emerges directly above its target. [All arrangements](../../output/rebuild/surface/connections-arrangements-after.png).

Each row gives the departure side, arrival side and full SVG path length divided by the straight distance between its ports, in the Mac WKWebView. The caption backing and dash pattern leave gaps in the paint. The measurement follows the complete path through those gaps. The three engines used the same final sides. The JSON files give every engine’s values, bend radii, underpasses and path commands. [Native before](../../output/rebuild/connection-check/routes-native-before.json) and [after](../../output/rebuild/connection-check/routes-native-after.json), [Chromium before](../../output/rebuild/connection-check/routes-chromium-before.json) and [after](../../output/rebuild/connection-check/routes-chromium-after.json), [WebKit before](../../output/rebuild/connection-check/routes-webkit-before.json) and [after](../../output/rebuild/connection-check/routes-webkit-after.json).

| Arrangement | Connection | Before | After |
| --- | --- | --- | --- |
| Horizontal | Tea picker → Tea list | right → left 1.00000 | right → left 1.00000 |
| Vertical | Tea picker → Tea list | bottom → top 1.00000 | bottom → top 1.00000 |
| Diagonal | Tea picker → Tea list | right → left 1.05516 | right → left 1.05516 |
| Close | Tea picker → Tea list | right → left 1.00875 | right → left 1.00489 |
| Far | Tea picker → Tea list | right → left 1.01349 | right → left 1.01349 |
| Overlapping | Tea picker → Tea list | bottom → left 1.18112 | bottom → left 1.04751 |
| Contained | Purpose → Water note | top → top 1.00000 | top → top 1.00000 |
| Three on a side | Tea picker → Tea list | right → left 1.03203 | right → left 1.03203 |
|  | Tea picker → Steep timer | right → left 1.00000 | right → left 1.00000 |
|  | Tea picker → Green tea card | right → left 1.03454 | right → left 1.03454 |
| Parallel | Tea picker → Tea list | right → left 1.00011 | right → left 1.00011 |
|  | Tea list → Tea picker | left → right 1.00011 | left → right 1.00011 |
| One obstacle | Tea picker → Tea list | right → left 1.07197 | right → left 1.05138 |
| Staggered obstacles | Tea picker → Tea list | right → left 1.04964 | right → left 1.03016 |
| Above left | Tea picker → Tea list | left → right 1.05363 | left → right 1.05363 |
| Tea card dependencies | Tea list → Tea picker (The picker chooses from the kept teas.) | left → right 1.00217 | left → right 1.00259 |
|  | Tea picker → Tea card (The chosen tea is shown on its card.) | left → left 1.21657 | right → left 1.05512 |
|  | Tea picker → Steep timer (The chosen tea is timed.) | right → left 1.03582 | right → left 1.03775 |
|  | Tea list → Steep timer (Steep times come from the list.) | bottom → top 1.00734 | bottom → top 1.00734 |
|  | Green tea card → Tea card (A green tea card is a tea card.) | right → left 1.00000 | right → left 1.00000 |
|  | Tea list → Tea picker (reads) | left → right 1.00289 | left → right 1.00386 |
|  | Water note → Steep timer | right → left 1.00094 | right → left 1.00094 |
| Recorded Tea card | Tea list → Tea picker (reads) | left → right 1.00155 | left → right 1.00217 |
|  | Water note → Steep timer | left → right 1.40523 | right → left 1.00094 |
|  | Tea picker → Tea list (reads) | right → left 1.00155 | right → left 1.00289 |
|  | Steep timer → Tea list (reads) | top → bottom 1.00734 | top → bottom 1.04084 |
|  | Tea picker → Steep timer (starts) | right → right 1.34103 | right → left 1.03582 |
|  | Tea card → Tea list (reads) | left → left 1.02730 | top → bottom 1.00099 |
|  | Green tea card → Tea card (inherits) | right → left 1.00000 | right → left 1.00018 |
| Tea card with keys | Tea list → Tea picker (reads) | left → right 1.00217 | left → right 1.00259 |
|  | Tea picker → Tea card (shows) | left → left 1.21657 | right → left 1.05512 |
|  | Tea picker → Steep timer (starts) | right → left 1.03582 | right → left 1.03775 |
|  | Tea list → Steep timer (reads time) | bottom → top 1.00734 | bottom → top 1.00734 |
|  | Green tea card → Tea card (inherits) | right → left 1.00000 | right → left 1.00000 |
|  | Tea list → Tea picker (reads) | left → right 1.00289 | left → right 1.00386 |
|  | Water note → Steep timer | right → left 1.00094 | right → left 1.00094 |
| Nine verbs | Tea picker → Tea list (reads) | right → left 1.00062 | right → left 1.00155 |
|  | Tea picker → Steep timer (starts) | left → left 1.34473 | right → left 1.03796 |
|  | Tea picker → Tea card (opens) | left → left 1.21228 | right → left 1.05513 |
|  | Water note → Tea list (updates) | right → left 1.02524 | right → left 1.02766 |
|  | Water note → Steep timer (sets) | right → left 1.00034 | right → left 1.00034 |
|  | Water note → Tea card (uses) | right → right 1.40708 | right → left 1.04049 |
|  | Green tea card → Tea list (shows) | right → right 1.26675 | right → left 1.05512 |
|  | Green tea card → Steep timer (times) | right → left 1.04285 | right → left 1.04285 |
|  | Green tea card → Tea card (names) | right → left 1.00073 | right → left 1.00041 |
| Wide barrier | Tea picker → Tea list | right → right 1.56521 | bottom → top 1.00000 |

## Turned

Each pair chooses facing ports using only the two endpoint cards. It tries a single cubic first. When a card blocks it, the router tries smooth paths around the card, using an upper bound on their arc lengths and a **16-board-pixel minimum bend radius**. If the short curves cannot clear the card, the original curve stays on the layer beneath it. The smallest measured final radius was **19.84 pixels** on the close pair. The check measures derivatives from the rounded SVG commands and tests the tangent at each join.

The fan of ends is applied after routing. Adding the five recorded connections moved the water line’s timer end **9.33 pixels** down the same side. Its note end stayed fixed. The hand-drawn “reads” line moved **9.33 pixels** along Tea list and **14 pixels** along Tea picker. Only the adjacent control points moved with them. Retyping a connection preserved every path. Removing the five restored the original path strings exactly. A separate check adds a neighbour to the one-obstacle case and requires its interior bends to stay fixed. [Filmed hand strokes and finished board](../../output/rebuild/connection-check/routes-take-11.json).

Measuring the older layout in WebKit mattered. Chromium reproduced the outer loop on the keys and nine-connection boards. WebKit and the Mac window also reproduced the recorded water-note loop. The recorded-board picture pair uses WebKit, and the keys and nine pairs use Chromium. Each pair keeps its card positions, viewport and camera.

## Waits

macOS reported a locked, sleeping display. The video captures the real Review window’s WKWebView at 1280 × 800. Window Server capture with AppKit chrome, physical pointer input and VoiceOver speech were unverified.

## Stand-ins

The browser arrangements and native geometry checks use disposable projects and saved edits. The recorded agent arrangement replays the five joins from package 20’s take 8 alongside the two hand-made connections. The new film uses a driver for the person’s gestures and a live signed-in agent for the five joins.

The first recording preflight caught a 1920 × 1200 window and stopped before the handoff. Take 10 recorded five joins. After the caption-placement performance change, take 11 supplied the delivered film. The driver answered Claude’s trust question only after matching the exact disposable folder. No operating-system prompt was answered. All 39 watched paths were hashed before and after each attempt. Claude changed its own `~/.claude.json` on both signed-in runs. The preflight kept all 39 checksums. The installed Align52 and its core were left alone. [Take 10 before](../../output/rebuild/connection-check/take-10-before.sha256) and [after](../../output/rebuild/connection-check/take-10-after.sha256), [final before](../../output/rebuild/connection-check/take-11-before.sha256) and [after](../../output/rebuild/connection-check/take-11-after.sha256).

## Done when

- **525 core, 58 host and 88 UI tests passed.** The core suite skipped 25 conditional tests. TypeScript, the production UI build, Rust formatting, all-target Clippy and formatting of the changed TypeScript and JavaScript passed.
- **46 strokes in 17 arrangements** passed the length, facing-side, tangent, word-clearance and radius checks in Chromium, WebKit and the real Mac Review window. Adding, retyping and removing neighbours passed the path comparisons. The real take’s seven strokes also passed. Both browser connection suites counted nine resting controls before and after adding lines.
- The browser board checks passed at both widths. The Mac board check retained all six positions in a detached Project window. **476 browser flat checks and 55 native flat checks** found zero nested boxes. [Flat measurements](../../output/rebuild/connection-check/package-21-flat.json).
- The MOV and MP4 both contain H.264 video at 1280 × 800. Only the connections film was recorded. Package 21 was committed locally on `build/p21` and both Cargo target directories were removed.

For the frame comparison I rebuilt package 19’s UI at `073b939` and ran both UIs sequentially on this Mac with the same plan service and measurement driver. Each build and browser got three runs of the same 200 things, 150 connections and 30 captions, with 170 pan-and-zoom intervals per run. The table gives the median of the three medians, the median of the three 95th percentiles, and the slowest individual frame, in milliseconds. All runs had zero idle board mutations. [All paired runs, controls without connections and full-suite timings](../../output/rebuild/connection-check/package-21-frames.json).

| Browser and package | Median | 95th percentile | Slowest |
| --- | ---: | ---: | ---: |
| Chromium 19 | 8.3 | 8.5 | 10.4 |
| Chromium 21 | 8.3 | 8.5 | 10.3 |
| WebKit 19 | 17 | 19 | 24 |
| WebKit 21 | 17 | 19 | 22 |

Both engines matched the package 19 rebuild at the median and 95th percentile. The original package 19 report recorded 17 ms at WebKit’s 95th percentile and 21 ms for its slowest frame. The paired runs measured 19 ms at the 95th percentile for both builds. Package 21’s slowest WebKit frame was 22 ms, against 24 ms for the package 19 rebuild. [Original package 19 timings](package-19.md).
