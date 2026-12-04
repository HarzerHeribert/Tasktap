# Agent marks checked against their makers' own marks (3 December 2026)

Each mark in `ui/src/marks.ts` was compared with the maker's own file (white on `#141417`, 256 px, both scaled uniformly to the same box, overlap = intersection over union of the filled pixels). An identical shape scores about 0.98 to 1.00 in this method (edge rounding), so under 0.97 means a different shape. The contact sheets and the fetched originals are kept outside the repository (`shots/review-1203/marks/`: `sheet.png` as found, `sheet-after.png` after the repair).

## Agents the app knows

Registered agents (`core/src/agents.rs`): claude, codex, cursor, agy, pi, opencode, qwen, goose, crush, droid, copilot, aider. Providers drawn with a mark: chatgpt, ollama, own (the app's own chip, left as is). All of them get a mark; none gets letters. Letters appear only for an agent that is not in `MARKS` (one the person adds, or an unknown writer). `gemini` has a mark and a ring tone but no registered agent (only a test fixture names it).

## Result per agent

| Agent | Mark in the app | Result | Overlap as found | After | Source of the maker's mark | Maker's colour | Brand rule on recolouring or one colour |
|---|---|---|---|---|---|---|---|
| claude (Claude Code) | Claude spark | matched | 0.990 (Claude Code docs logo spark 0.976) | same | https://claude.com/icon.svg ; Claude Code docs logo https://code.claude.com/docs/en/overview | `#D97757` | Anthropic trademark guidelines (https://www.anthropic.com/legal/trademark-guidelines): "No alterations of our trademarks (changes to color, font, proportion, or otherwise) are permitted"; nothing on one colour; use needs approval. Brand page brand.anthropic.com needs a script, not read |
| codex | OpenAI Blossom | replaced; Codex has no glyph of its own (its pages show the Blossom) | 0.599 (0.600 vs developers.openai.com icon) | 0.986 | https://openai.com/favicon.svg ; https://developers.openai.com/favicon.png (Codex docs icon) | Blossom `#000` (light) / `#fff` (dark) in openai.com/favicon.svg; Codex docs icon: white Blossom on `#0080F7` disc | https://openai.com/brand/: "DON'T add any colors to the Blossom", "Use the logo exactly as provided"; nothing on one colour (its own icon is black or white) |
| chatgpt | OpenAI Blossom (the same path as codex) | replaced, now ChatGPT's own icon (a bolder drawing than openai.com's) | 0.638 | 0.990 | https://chatgpt.com/cdn/assets/favicon-c80e01a96037.svg | `#000` (light) / `#fff` (dark) | as OpenAI above; nothing about ChatGPT's own logo |
| ollama | Ollama llama | matched | 0.999 | same | https://github.com/ollama/ollama/blob/main/docs/logo.svg | `#000`, no gradient | none published found (ollama.com/brand is 404) |
| own | the app's chip | left as asked | - | - | not a product mark | - | - |
| agy (Antigravity) | arch | matched | 0.998 | same | https://antigravity.google/favicon.svg | arch `#3186FF`, filled with blurred blobs `#FFE432`, `#FFEE48`, `#FBBC04`, `#FC413D`, `#00B95C`, `#749BFF` (not a linear gradient, no direction), on a white disc (black in dark scheme) | none found for Antigravity |
| opencode | frame with hole | matched | 0.984 (brand file 0.984) | same | https://opencode.ai/favicon.svg ; brand file https://opencode.ai/brand/files/opencode-logo-transparent-dark.svg | favicon: tile `#131010`, frame `#FFFFFF`, inner `#5A5858`; brand page: light ink `#1F1F1F`, inner `#D2D2D2`; dark ink `#EEEEEE`, inner `#4B4B4B` | https://opencode.ai/brand: "Do not recolor the logo in new colors", "Do not use a single bright color", "Do not swap the tones"; the one-colour variant is offered for the wordmark only |
| copilot | Copilot face | matched | 0.993 | same | https://github.com/primer/octicons/blob/main/icons/copilot-24.svg | none in the file (`currentColor`); GitHub's brand page gives no Copilot colour | https://brand.github.com/foundations/logo: no standalone Copilot logo since 2025; for the Invertocat only white, black (rarely grey or green), "Do not modify the permitted GitHub logos, including changing the color" |
| gemini (no registered agent) | sparkle | matched | 0.996 | same | https://www.gstatic.com/lamda/images/gemini_sparkle_aurora_33f86dc0c0257da337c63.svg | radial gradient stops in the file: `#3186ff` .31, `#4491ff` .42, `#4c96ff` .45, `#e7f1ff` .81, `#fff` .89 (the sparkle is also filled by an embedded picture) | Google's brand centre (about.google/brand-resource-center): do not change a logo's colours; full colour preferred, grey or white acceptable (it speaks of the Google logo, nothing found for Gemini's) |
| cursor | cube | matched | 0.992 | same | https://ptht05hbb1ssoooe.public.blob.vercel-storage.com/assets/brand/brand-logo-9.svg (linked from https://cursor.com/brand) | cube `#EDECEC` on dark tile `#14120B`; sheet `#F0EFEA` | https://cursor.com/brand says nothing on recolouring or one colour (offers a 2D and a 2.5D logo) |
| qwen | Qwen Code star | matched | 0.998 | same | https://github.com/QwenLM/qwen-code/blob/main/packages/desktop/bootstrap/qwen-code-logo.svg | `#082DFF`, one colour | nothing found (qwen.ai/brand has no rules in its text) |
| goose | goose glyph | matched | 0.995 | same | https://github.com/aaif-goose/goose/blob/main/ui/desktop/src/images/glyph.svg | `#101010` (icon.svg: black glyph on white tile) | none found. The docs `logo.svg` (green `#3ECC5F`) looks like the Docusaurus template logo, not Goose's mark, and was not used |
| droid (Factory) | Factory rosette | replaced: the repository favicon was an older drawing, the live sites serve a changed one | 0.916 vs live icon (0.995 vs the old repository file) | 0.983 | https://factory.ai/favicon.svg (the same file as https://docs.factory.ai/favicon.svg) | `#FAFAFA` on `#020202` (old repository file: black on white) | none found (factory.ai/brand is 404) |
| pi | pi blocks | matched | 1.000 | same | https://pi.dev/favicon.svg | `#111111` (dark scheme `#f6f6f6`) | none found |
| aider | bitmap | matched, byte for byte | 1.000 (mean difference 0/255) | same | https://github.com/Aider-AI/aider/blob/main/aider/website/assets/icons/favicon-32x32.png (also https://aider.chat/assets/icons/favicon-32x32.png) | green glyph on a near-black tile (`#303030` and greens), pixels sampled | none found |
| crush | bitmap | matched (a downscale of the maker's artwork) | 0.997 (mean difference 4.6/255, from scaling) | same | https://stuff.charm.sh/crush/charm-crush.png (the picture in https://github.com/charmbracelet/crush) | `#6850FF` tile, `#00FFC0` mint, `#F868F8` pink, white "charm_" (sampled) | none found (charm.land/brand is 404) |

## What changed

- `OPENAI` (codex) is now OpenAI's own Blossom from openai.com/favicon.svg; the old path was a different drawing of it (overlap 0.60).
- `chatgpt` has its own path from chatgpt.com's icon instead of sharing OpenAI's.
- `droid` is the glyph of Factory's live favicon.
- Source URLs are written in the comments of `claude`, the OpenAI and ChatGPT paths, `droid`, and the two bitmaps. No bitmap was replaced. `own`, `tokens.css` and `writer-mark.tsx` are untouched.
- Paths were fitted to the 24 unit box the way the file does it (longest side 23, centred, uniform scale, shape unchanged).

## Not established

- Codex's own app icon: only a wordmark is published (openai.com/codex); users in OpenAI's community forum mention a separate app icon, but no glyph file from the maker was found, so Codex keeps the Blossom.
- Whether ChatGPT's bolder drawing and OpenAI's thinner one are both current; both are served today.
- Claude Code has no glyph file of its own beyond the spark in its docs logo; Anthropic's brand site was not readable, only its trademark text.
- Gemini's current icon: news of May 2026 reports a recoloured sparkle with the same shape; the file the app cites was not re-checked against it.
- Brand rules for Ollama, Antigravity, Goose, Factory, pi, Qwen Code, Aider and Crush: no page found. Cursor's downloadable asset pack was not opened.
- Antigravity's colours are a blurred composite, so no gradient direction exists to record.
