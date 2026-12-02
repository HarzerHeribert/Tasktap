# Document: service groundwork

What the service provides for the future Document view (the plan read as text from the first part to the last, every paragraph an existing entry) before any view exists. Branch `build/sp-doc`, on `build/same-page`. Nothing a person sees changed.

## The reading order

The document reads what belongs to the whole project first (the purpose and the vision lines, then the rules, assumptions, pins and open points that belong to no part), then each part in the order the plan lists them in `parts.md`: that is the order `tasktap project read` prints, where an agent's new part lands and where the person's "add after" puts one; the List's sort by name and the cards' places on the board are views of the plan, not an order of it. Inside a part the sections come in one order: its own sentence, what is to be built (its packages), what it looks like (its canvas, then its screen drawings), its pins, its rules, its assumptions, and what is still open (its open points as they were raised, then its questions). What it looks like follows the part's canvas: its groups in the canvas's order, in each group its boards in the canvas's order (flows, states, architecture, proofs, pictures, texts), on each board its entries in plan order, and the pins docked under that board after them; a board the person or an agent moves into another group reads in that group. An entry kept in a shared plan file reads in that file's order, which already holds every "add after" of the person and every append of an agent. Packages (one file each) and pins (one board line each) have no shared file: they read in the order they were added, as the project record keeps it (then by key, for one the record does not know), and one the person put after another, or at the top, stands there, because that place is kept with the entry itself (`Follows:` in the package's file, `follows` in the pin's file). A place on a canvas reorders nothing: the window lays out every board nobody moved and goes around the ones that were, so the service cannot read an order from places, and a drag arranges a picture in two dimensions rather than a sequence. Nobody keeps this order; a removed anchor lets its follower fall back to where it was added.

## The call's shape

The document rides on the page that ends a read, as `canvases` and `puts` do: a view asks with `plan.read` like every reader, and the same change notices that wake a reader carry the new order. When it does not fit beside the rest, it comes with the other summaries on one more page.

```ts
type PlanPage = { /* as before */ document?: Array<DocumentPart>, next: string | null };
type DocumentPart = { part?: string, entries: Array<DocumentEntry> };   // no part: the whole project, first
type DocumentEntry = { key: string, section: DocumentSection, group?: string, board?: string };
type DocumentSection = "about" | "built" | "looks" | "pinned" | "rules" | "assumed" | "open" | "other";
type ElementBody = /* as before, and on a package: */ { kind: "package", part: string, package: PackageFields, follows?: string };
type BoardPin = { /* as before */ follows?: string };
```

- `key` is an element's key, a pin's key, `picture/<file>` for a picture shown on a part's canvas, or `challenge/<point>` for an open point (the key the List already uses). The view finds each in `page.items`, `page.board`, `page.canvases` and `page.challenges`.
- `group` and `board` are set on `looks` entries that stand on the canvas; consecutive entries with one `board` are one drawing (`PartCanvas.boards` gives its kind, name and nodes). A proof, a picture and a pin standing as a board are their own board.
- Every part appears, even with nothing but its sentence; the whole project appears when it holds anything. Lines between cards, groups made with `group`, titles' places and boards' places are no paragraphs. A block of a newer plan format reads under `other` with the whole project.
- `follows` is written by the window when the person adds a package or a note at a place in the part view: the key of the entry it follows, or the part's key for the top. The service refuses any other: `A package follows its part or another package of its part.` and `A pin follows its part or another pin of its part.`, checked only when the place changes, so a rewrite of an entry whose anchor was removed still passes. An agent's change of a package keeps its place.
- `ElementBody::Package.package` is boxed in Rust (`Box<PackageFields>`): the wire and the TypeScript are unchanged; with the new field an unboxed package would make every plan edit carry its size.

## The window

`ui/src/workspace/part-order.ts` kept the order of a part's packages and pins in one window's local storage (`rememberPosition`), so another window or device read them in another order. It now sorts by the page's `document` (`readingOrder(page, entries)`), and the List, the part view and the docks under the board's cards call it the same way; an entry the page does not list yet keeps the order it was given in, after the listed ones. `rememberPosition` and the local storage are gone: the part view's "Add a package after …" and "Add a note after …" write `follows` with the entry instead. The order of everything else in the window is unchanged, and so is every picture: a page without `document` reads in the order it is given, as with empty storage before.

## A proof's last outcome: not built

What resists. "Run in a terminal" (`runProof` in `ui/src/workspace/board.tsx`) opens a new terminal pane through `newTerminal(project, { type: command })` (`ui/src/workspace/model.ts`): the service starts the person's login shell (`terminal.open` with an empty `argv`, `TerminalKind::Shell` in `core/src/terminal.rs`) and the window types the proof's command into it once it is live. From then on the service sees an interactive shell and the bytes typed into it. It never learns that a command started, when it ended or with which status: the only exit it receives (`Report::Exited`) is the shell's own, when the person ends the shell, after any number of other commands. The shims only adopt agents typed by hand (`session.adopt`), not a test command. The terminal's row does not name the proof either: the window passes only the proof's name as the title. So the service can truthfully know the time the terminal was opened, which project it belongs to and that a window asked for it, and nothing about the proof's end. Reading the shell's output for a status, or wrapping the typed command in an echo of `$?`, would be a workaround; none was built.

The clean change it would need: the service runs the proof as its own process. A call such as `plan.prove { project_id, proof }` (open to a device and to a session) resolves the command from the proof's own `Run:` line, starts a terminal whose direct child is `$SHELL -l -c <run>` in the project folder (the existing `TerminalKind::Task`, whose exit the service already receives as `Report::Exited(code)`), and names the proof on the terminal's row. When that child exits, the service writes the outcome where every device reads it, a project record line by the person or the session that asked (passed on 0, failed with the status, ended without a status on a signal, with the time and the terminal), and exposes the last one on the proof. The pane then continues as an interactive login shell, as an agent's terminal already does after its agent ends (`shell_after`), so the person sees the same run and the same prompt as today. "Run in a terminal" would call `plan.prove` instead of typing into a shell. That changes how the window's key starts its terminal, which tonight's permission did not cover.

What the window shows now claims nothing more: the proof's board shows its sentence, its command and "Run in a terminal", and no pass, fail or time.

## Tests

- `core/src/plan/document.rs`: entries read as they were added and stand where the person put them (one after another, two after the same, one at the top); an entry whose anchor is gone, and one the record does not know, read last.
- `core/tests/project_plan.rs`, `the_plan_reads_as_one_document_in_the_same_order_in_every_window`: a plan of two parts written through the command (steps, a state, components, a proof, an empty group, rules for the part and for the project, an assumption at a component, three packages, an agent's pin, an outside agent's point, a question, a state of the second part), then the person's package at the top, the person's note at the top, the states moved into a group of their own with a place and the proof dragged to the canvas's upper left. Two windows read the same document: the parts in plan order (not by name), the packages as added (not by file name) with the person's first, the canvas by groups regardless of places, the pins with the person's first, then rules, assumption, point and question. Both refusals, and an agent's change of the person's package keeping its place, are checked.
- `ui/src/workspace/part-order.test.ts`: the window sorts by the listed order across parts and sections, and keeps the given order for what the page does not list.

## Verification

Run in the worktree after the window's commit; each page group with its own fresh `RUNNER_TEMP` and `CI=true`.

| Command | Exit | Minutes |
| --- | --- | --- |
| `cargo fmt --check` (core) | 0 | under 1 |
| `cargo clippy --workspace --all-targets -- -D warnings` (core) | 0 | under 1 |
| `cargo test --workspace --no-fail-fast` (core) | 0 | 3 |
| `npm run check` (ui) | 0 | under 1 |
| `npm run build` (ui) | 0 | under 1 |
| `node --check` on every `scripts/*.cjs` | 0 | under 1 |
| `ruby scripts/workflows-test.rb` | 0 | under 1 |
| `scripts/ci-pages.sh workspace-pages` | 0 | 9 |
| `scripts/ci-pages.sh integration true` | 0 | 11 |
| `scripts/ci-pages.sh behavior` | 0 | 2 |
| `scripts/ci-pages.sh layout` | 0 | 9 |
| `scripts/ci-pages.sh integration false` | 0 | 9 |
| `node scripts/render-site.cjs` | 0 | under 1 |
| `node scripts/verify-pages.cjs --fresh --stamp` | 0, PASS | under 1 |

The page groups ran because the window's code changed where it takes an order from; every fixture page carries no `document` and reads in the order it is given, as before. `render-site` rebuilt the demo window and rewrote the stamp and the three photographs of the drawing pad (`site/assets/product/workspace-draw*.webp`); the landing page's planes were unchanged.
