## Built

An agent can post a captioned picture beside its terminal while the person keeps typing. A narrow window puts the picture in a tab. An amber session mark identifies a picture waiting for review.

Draw opens from the Composer, including the notch. The person sketches in component colours and sends the captioned SVG to an agent. They can compare the returned drawing with their scratch, settle numbered points and keep the agreed picture and decisions on its part.

The panel renders sketches, sealed HTML and CSS, stills, recordings, local web projects, WebGL 2 shaders, audio with Slats, terminal output, PDFs and Mac Quick Look thumbnails. Comparison panels show before and after, component states, input/output examples, sizes and colour schemes. Look shows the project's token file, mood images, rules and posted previews. The configured helper can mark a caption for review.

## Learned

- Identical picture bytes can belong to different parts with different captions. The terminal needs the placement's element and proposal ID to review the right one.
- WebKit requested byte ranges to decode media. The native Mac window decoded both the MP4 and WAV fixtures and displayed a Quick Look thumbnail for an RTF file.
- This Mac exposes whole-system power through its battery controller. The shader counter measures rendered frames. A local web project's counter measures the containing window's frames.

## Turned

- Added two device calls. `picture.draw` saves a captioned SVG on an element at the revision the person saw. `picture.review` returns the displayed placement and its terminal’s outstanding picture proposals. Agreement uses the existing seal.
- Each terminal reuses one panel. Earlier proposals remain on their elements and count towards the terminal’s amber mark. An SVG draw-back carries numbered points in `tasktap-points` metadata. Answers are ordinary plan decisions keyed to the part, drawing bytes and point number.
- A `.url` file identifies a running loopback project. A `.picture.json` file keeps named comparison panels and their content in one seal. Examples are in `docs/project-command.md`.
- Tasktap's mood references use three existing project images. Look reads CSS declarations as data.

## Waits

Hosted model behaviour remains unverified. With disposable signed-in Claude Code and Codex accounts, select each agent in turn, draw two components, leave one unnamed and choose **Ask for a draw-back**. Verify the colours, the first question about the unnamed component, the post on the chosen part and agreement. To check the live helper, select ChatGPT in Settings › Models, enable **Sentence against picture**, post a rectangle captioned as a circle and inspect the mark.

The guide checker reports an older source stamp for the site's app pictures. Package 9 owns the screenshot refresh.

## Stand-ins

`scripts/project-picture-check.cjs` supplies a deterministic drawing agent and a loopback model answer. A configured agent and the person's chosen helper replace them in normal use. The browser check uses the fixture file transport in `scripts/motion-pages.cjs`. Its native mode uses the real Mac file server, decoders and Quick Look.

## Done when

1. **An agent posts each kind beside its terminal without taking the keyboard — holds.** `node scripts/project-picture-check.cjs` and its `--webkit` run checked CLI posts, the focused terminal, two posting sessions and narrow tabs. Its `--native` run checked SVG, HTML, MP4, WAV, PDF and Quick Look in Tasktap.
2. **Agent-written HTML cannot reach the network or Tasktap — holds.** The browser checks rendered the component in a frame with an empty sandbox, confirmed that its script and external resource elements were absent and counted zero requests to the fixture endpoint. The native check confirmed the frame had an isolated document.
3. **The person scribbles, an agent draws back, the person settles the points and agrees, and the picture is on its part — holds with the fixture agent.** The browser check drew a stroke, sent the request through the core, reviewed the agent's CLI post, chose one answer, typed another and found the agreed SVG on Core. The native check carried a caption from the notch into Draw.
4. **Changing an agreed picture ends its agreement until the person takes it again — holds.** The browser check edited the stored SVG outside Tasktap, observed **Agreement changed**, agreed again and posted another picture on the same part.
5. **Tasktap's own look shows from `ui/src/tokens.css`, and an agent's preview appears on the strip — holds.** The browser check read the token source, checked its rendered ground colour against `#0a0a0b` and found the HTML preview posted to `look/theme`.

To reproduce the native check from a clean checkout, build the UI, run `host/scripts/build-core.sh`, `FIXTURES=1 host/scripts/build-core.sh` and `host/scripts/build-speech.sh`, then `cargo build --locked --manifest-path host/Cargo.toml` and `node scripts/project-picture-check.cjs --native`.

On macOS, the core passed formatting, Clippy and `cargo test --workspace --no-fail-fast --locked` with 499 tests passed and 22 ignored. The host passed formatting, Clippy and 58 tests. The window passed `npm run check` with 86 tests and `npm run build`. The native preview smoke check passed, including terminal focus and restart. The Project surface, Composer, frame, earlier-core, alignment, typography, wording and guide checks also passed.

Package 5 is committed locally on `build/p5`. The working tree is clean, and `core/target` and `host/target` have been removed.
