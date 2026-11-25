## Built

The 31-second **Tea card** recording shows all five steps. A handle makes a curve. The person changes it to **refers to**, writes “reads” and turns it around. A pen stroke connects a note to a part. Moving a part carries its connections around the other cards. Signed-in Haiku then reads the parts and draws five dependencies on the open board. Both recordings are H.264 at 1280 × 800. [Phone copy](../../output/rebuild/connections.mp4), [Mac recording](../../output/rebuild/connections.mov) and [contact sheet](../../output/rebuild/connection-check/contact-sheet.jpg).

The four kinds use a plain line, a filled arrow, a dashed line with an open arrow, and a hollow inheritance triangle. Selecting a connection reveals its kind, words, turn and delete keys. Either end can be dragged to another thing. Command-Z restores a kind, direction or caption, and brings back the hand drawing after pen conversion. [Four kinds](../../output/rebuild/surface/connections-kinds-after.png), [selected connection](../../output/rebuild/surface/connection-selected-after.png) and [user guide](../../site/docs/index.html#workspace).

## Learned

Tea card had **nine resting controls** before and after adding the connections, counting the seven things, Add and Fit. Each connection is also keyboard-selectable and exposes a sentence such as “Tea picker refers to Tea list, reads.” A scoped CLI read prints the connections after the pins. The complete read for Tea picker with four connections took **55 tokens** with package 17’s local Llama tokenizer. [Measured read](../../output/rebuild/connection-check/scoped-read.txt).

| 200 things, 170 pan and zoom frame intervals | Median | 95th percentile | Slowest |
| --- | ---: | ---: | ---: |
| Chromium, no connections | 8.3 ms | 8.9 ms | 9.2 ms |
| Chromium, 150 connections | 8.3 ms | 9.3 ms | 17.6 ms |
| WebKit, no connections | 17 ms | 17 ms | 18 ms |
| WebKit, 150 connections | 17 ms | 17 ms | 21 ms |

The connected board included 30 captions and ten agent marks. Both engines matched package 17’s median and recorded zero board attribute changes over 300 ms at rest. The slowest frames exceeded package 17’s 9.3 ms in Chromium and 18 ms in WebKit. [Chromium measurements](../../output/rebuild/connection-check/chromium.json) and [WebKit measurements](../../output/rebuild/connection-check/webkit.json).

## Turned

Connections sharing a side are spaced in destination order. Overlapping cards use their exposed edges. When one thing encloses another, the connection uses the space between their borders and avoids the rendered words. New connections default to **joins**. Drawing from an already-connected thing reuses the last kind the person chose on that board. [Twelve arrangements](../../output/rebuild/surface/connections-arrangements-after.png).

On the first signed-in attempt, Haiku proposed an SVG and waited for agreement. It made zero connections. I changed one start-brief sentence to name `tasktap project join` directly, shortening it from 56 to 45 tokens. On the second attempt, the same prompt produced three **leads to**, one **refers to** and one **is a kind of**. Haiku then read back Tea picker and Tea card. [First attempt](../../output/rebuild/connection-check/agent-take-1.json) and [second attempt](../../output/rebuild/connection-check/agent-take-2.json).

## Waits

Claude Code’s folder-trust question was answered for each disposable Tea card folder. No operating-system prompt was answered. In both runs, 38 of 39 watched files kept their checksums. Claude changed `~/.claude.json` during each run and its changes were left in place. The Review windows and their cores closed. The owner’s installed Tasktap and running core were left alone. [Checksums for both attempts](../../output/rebuild/connection-check/).

## Stand-ins

The movie uses a real Mac window and signed-in `claude-haiku-5-5`, with driver-supplied pointer and keyboard input. The repeatable browser checks use the fixture agent and the real plan service. The movie predates the final adjustments to routing inside a containing card and to zoom. All twelve arrangements were checked again in the final Mac build. Physical pointing devices and a VoiceOver listening session remain unverified. [Native window](../../output/rebuild/surface/native-connections.png).

## Done when

- **525 core, 58 host and 88 UI tests passed.** The core suite skipped 25 conditional tests. TypeScript, the production UI build, formatting and all-target Clippy passed.
- Board, surface and connection checks passed in Chromium and WebKit. In both engines and the native window, all twelve arrangements cleared card words, avoided unrelated cards wherever a route existed, and ended on side spans away from corners. I inspected all fifteen requested pictures, the four heads at 50%, 100% and 200%, and the contact sheet. [Chromium heads](../../output/rebuild/connection-check/chromium-heads.png) and [WebKit heads](../../output/rebuild/connection-check/webkit-heads.png).
- The plan service kept the kind across a core restart. Older connections read as **joins**. Handles, pen conversion, attached-pin movement, retargeting, undo and agent marks passed the browser checks. Agent joins are saved as board pins and add nothing to **Needs you**. [Agent connections](../../output/rebuild/surface/connections-agent-after.png) and [CLI guide](../project-command.md).
- Package 19 was committed locally on `build/p19`. The `core/target` and `host/target` directories were removed.
