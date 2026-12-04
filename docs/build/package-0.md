## Built

Align52 now has its own plan in `.align52/project/`. The seven parts sit alongside the purpose, decisions, open questions, a flow with a captioned picture, the Look token source and a four-field package.

The core and window share 21 typed calls. Each has a request and reply in `core/proto/samples/`. The `plan.read` reply gives a surface worker all seven parts and a proposal to take. The call semantics are in `docs/core-design.md` under “Project plan calls”. The CLI grammar, output, exit codes, refusal text and on-disk format are in `docs/project-command.md`. The user guide covers the help available in this build.

### Homes and seams

Paths in braces expand to separate files. New module and component names below reserve their paths for the named package. Each worker owns its corresponding `docs/build/package-N.md`.

| Package | Home | Where to add at the seams |
| --- | --- | --- |
| **1. The plan in the core** | `core/src/roles/project.rs`, new `core/src/plan.rs`, `core/src/plan/{files,watch,agreement}.rs`, `core/tests/project_plan.rs`. Owns the plan file format and AGENTS.md block. | In `core/src/calls.rs`, replace the seven `Plan*` handlers, `PicturePlace` and `SettingsProject`. In `isolate.rs`, add the worker-to-project lookup beside `Git::root`. Publish accepted changes at the plan writer and watcher. Package 3 consumes that same change batch. |
| **2. The Project surface** | New `ui/src/workspace/{project,part,project-settings}.tsx` and `project.css` in that folder. Owns Project tabs in `layout.ts`, `model.ts`, `deck.tsx`, `sheets.tsx`, and tab pop-out/fold-back in `host/src/workspace.rs`. New check `scripts/project-surface-check.cjs`. | In `sidebar.tsx`, add projects and sessions inside `Sidebar` and its rows. Reuse the create row from `ui/src/place.ts` in the folder sheet. In `projects.tsx`, mount project switches at the start of `ProjectsPane`. In `ui/src/client.ts`, extend the existing window call for a single tab. In `part.tsx`, leave named picture tiles, a package list and a place for registry rows. |
| **3. Runs that know the plan** | New `core/src/{plan_runs,behaviour}.rs`, `core/tests/plan_runs.rs`, `ui/src/workspace/behaviour.tsx`. Owns the brief, hook answers and change delivery. | In `launch.rs`, add the brief at `prepare`. In `shim.rs`, attach it on adoption. In `roles.rs`, add answers inside `hook`. In `agents.rs` and its adapters, extend the hook methods beside `attach` and `event`. In `settings.tsx`, add Behaviour after Agents in `SECTIONS` and in `PANES`. Replace `SessionPlanChanges` and `SettingsBehaviour`. |
| **4. Models, and the cuts** | New `core/src/{helper,local_model}.rs`, `core/tests/plan_models.rs`, `ui/src/workspace/models.tsx`. Owns the cut list, the retained `route/names.rs` matcher, `chatgpt.rs`, `own.rs`, and the model controls in `consent.tsx`. | In the adapters add local-provider arguments and environment at launch. In `settings.tsx` replace the Placing entry in `SECTIONS` and `PANES` with Models. Remove discovery inside `projects.tsx` while keeping the Projects pane mount. Remove found destinations in `ui/src/place.ts::rows`. Change destination and picker inside `ui/src/capture.tsx`, `startAgent` in `deck.tsx`, and the model beside the session mark in `sidebar.tsx`. Replace the five `Helper*` calls and `SettingsModels`. |
| **5. Pictures and drawing** | New `ui/src/workspace/{picture,draw,look}.tsx`, `picture.css` in that folder and `scripts/project-picture-check.cjs`. Owns rendering, scratch and Look. | In `preview.tsx`, select the renderer for a placed picture. In `part.tsx` replace the picture tile, and in `project.tsx` the Look strip. Add Draw in the controls of `Capture` in `ui/src/capture.tsx`. Use package 1's placement and seal. |
| **6. Packages, send-off and results** | New `core/src/packages.rs`, `core/src/roles/message.rs`, `core/tests/packages.rs`, `ui/src/workspace/{packages,package-result}.tsx`. Owns worker copies in `isolate.rs` and package messages. | Replace the Packages list in `part.tsx`. Dispatch a spoken Build from `ui/src/capture.tsx` at `send`. At turn end in `plan_runs.rs`, add the result check. In `effects.rs`, add the package case at `settle_call` for Keep/Discard. In `main.rs` register the message role beside `project`. In `ui/src/notch/home.tsx` add package actions inside `Result`. Replace `PackageBuild` and `PackageResult`. |
| **7. The code registry** | New `core/src/registry.rs`, `core/tests/registry.rs`, `ui/src/workspace/registry.tsx`. Owns `.align52/project/code.json` and machine-local change attribution. | At tool reporting in `plan_runs.rs`, record changed paths. At turn end, add the unmapped-code answer before the result check. Extend adapter tool-event decoding where the path is missing. In `part.tsx`, mount registry rows under their part. Replace `RegistryRead`. |
| **8. Home** | New `core/src/home.rs`, `core/tests/home_numbers.rs`. Owns `ui/src/workspace/home.tsx`, the needs list in `ui/src/notch/home.tsx`, and `scripts/home-shots.cjs`. | In `ui/src/capture.tsx`, set the Home chip in `where` and `chipSays`. In the notch's `Home`, consume the same needs and numbers as the window. Keep package actions in `Result`. Replace `HomeNumbers`. |

Unqualified Rust filenames above are under `core/src/`, and unqualified window filenames are under `ui/src/workspace/`. The shared registration points are as follows.

- **Core.** Add module declarations to `core/src/lib.rs` or the child module list in `roles.rs`. Replace only the named arm in `calls.rs::handler`. Add service state to `serve.rs::Core` and its initializer. Add machine-local queries beside the related `Tx` methods in `store.rs`. Append any required schema to `MIGRATIONS` in branch join order. Add a new state event at its arm in `state.rs::apply` and a store projection beside its collection in `records.rs`.
- **Wire.** The contract lives in `core/proto/src/project.rs`. Add an extension beside its owning type and its call in the rebuild block of `call.rs`. Update the matching example in `core/proto/tests/project/wire.rs`, generate `protocol.ts` and move implemented calls out of the contract-only row in `docs/core-design.md`. In `core/tests/project_contract.rs`, retire the owning package's stand-in assertions as its behaviour tests land.
- **Window and guide.** Add a new key beside its command in `core/proto/src/keys.rs`. Package 3 adds the Behaviour section key, package 4 owns the Models key and Settings numbering, and package 2 owns the Project-tab key. Update `site/docs/index.html` inside the relevant section. Use Workspace for the command, tabs, pictures and registry, Settings for preferences, Agents for briefs and models, Results for package actions, and Capture and Questions for Home.
- **Joining.** Wave one joins in order 1, 3, 4, 2. Wave two starts from that joined revision and joins in order 7, 6, 5, 8. On an independent branch, keep a missing peer's example or empty view in the consuming package's home. The named producer owns the implementation file.

## Learned

The window already sends calls typed from the Rust table. Optional helper results exposed a gap in TypeScript generation. The generator now includes named types inside optional and list results. The existing preview subscription already identifies which terminal showed a file.

## Turned

- Plan elements keep a stable text key when their heading changes. Pictures have project-relative paths and captions. Pending proposals have UUIDs. Only the person's Take or Agree writes a seal.
- Plan reads use a revision and paged replies. A visible tab can wait for the next revision without polling. Take and Agree name the revision the person saw.
- Each helper job has a separate answer type. Settings reads and writes share one call per section. Sign-in and local-model keys stay with the existing credential calls.
- Picture placement reuses the terminal’s preview subscription. Package results use the existing thought ID for Keep and Discard. A live preview can be placed through a file containing its local address.
- The CLI accepts a unique heading or a key. A relative picture path starts in the caller's folder, so a worker can show the file it just produced.

## Waits

Package 0 is complete on `build/p0`. The directing session owns the integration into `main` before the four workers branch. The site checker reported that the existing app pictures have a different source stamp. Package 9 owns the picture refresh.

## Stand-ins

| File | Replacement |
| --- | --- |
| `core/src/roles/project.rs` | Help and argument parsing work. Package 1 connects each parsed operation to the plan. |
| `core/src/calls.rs` | The 21 registered handlers check access and decode arguments. A valid call returns `failed` with `not built yet`. Packages 1, 3, 4, 6, 7 and 8 replace their arms as listed above. |

## Done when

- **Four workers can start from main without asking each other anything — holds for the handoff.** Each package has a home, a named seam and a producer for its stand-ins. `align52 project --help` printed all five forms. The window test read the Rust sample and sent Take with its proposal ID and revision. The service test exercised every new call against a real core in a temporary folder.
- **The build is green — holds on macOS.** In `core/`, `cargo fmt --all --check`, `cargo clippy --workspace --all-targets --locked -- -D warnings` and `cargo test --workspace --no-fail-fast --locked` passed. Rust reported 653 passing tests and 18 marked ignored. In `ui/`, `npm run check` passed 126 tests and `npm run build` produced both pages. `python3 scripts/build-site.py` and `node scripts/verify-pages.cjs` passed for the guide.

The handoff is committed locally on `build/p0`. The working tree is clean and both `core/target` and `host/target` are absent.
