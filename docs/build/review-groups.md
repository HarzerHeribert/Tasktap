# Part List groups, 3 December 2026

| Item | Result |
| --- | --- |
| Group headings | Done. The opened part and project List share the dark table head. The 10 px chevron occupies the first 18 px column, followed by the kind's sign, name and count. The right edge is clear. |
| Entries | Done. Pressing a row opens it. The writer's mark leads the row. Questions show the question first and wrap the explanation below. Both Lists now include the notes stored on the part's canvas as well as the ones attached to its project card. |
| Writing | Done. Selecting the second question and pressing `N` used to pass the selection as the insertion position. The shortcut now appends while preserving the subject. Only an explicit insertion at a row places the draft there. The draft has a noun placeholder and a focused underline. Valid text reveals **Keep ↵**. Escape dismisses the draft and keeps the existing rows in place. |
| Empty groups | Done. A group opened for its first entry shows a zero count and its draft. There is no invitation sentence. |

## Photographs and comparison

The [comparison gallery](../../../shots/review-1203/built/groups/index.html) pairs the approved stage 06 with each view. It contains two reference photographs, ten before and eighteen after. Chromium and WebKit each used a separate temporary copy of the owner's plan and a 1440 × 900 viewport at device scale 2. The photographs cover the project List, opened Core, an empty draft, a typed draft, the saved question and the other populated groups on the plan.

The opened Core uses the part window's wider reading area. Its explanations wrap onto a second line, so those rows are taller than the sketch's short decision. Entries with no recorded author use a neutral mark. The editable Flow diagram keeps its existing diagram controls. Steps in the project List use the shared table rows. Packages keep their required fields and expose their existing actions when opened.

## Outside the named List files

- `part-sections.tsx` supplies the common header. `part.tsx` places drafts and renders part rows. `project.tsx` owns the shared row, editor, save and focus behavior.
- `board-scope.ts` shares the part's pin lookup. `writer-mark.tsx` handles missing attribution. `packages.tsx` preserves package details and actions. `challenges.tsx` uses the common header.
- `ui/src/craft/index.tsx` accepts a keyboard cap on the ordinary key. `ui/src/parts.css` exempts the inline draft from the global boxed input style.
- `scripts/outline-check.cjs` asserts the head's first and last children and the draft's final position. `scripts/same-page-look.cjs` gains the opt-in Core capture. Existing selectors and assertions follow the changed form in `part-view-check.cjs`, `part-delivery-shots.cjs`, `look-project-check.cjs`, `project-start-check.cjs`, `tools-check.cjs` and `rebuild-loop.cjs`. The latter received a syntax check only.

## Verification

| Command | Exit | Result |
| --- | ---: | --- |
| In `ui`, `npm run check && npm test && npm run build` | 0 | Type checking, 139 tests and production build |
| `node --check` on all eight changed scripts | 0 each | Syntax |
| `ruby scripts/workflows-test.rb` | 0 | 13 runs, 409 assertions |
| `cargo build --offline --locked --features fixtures --bin align52 --manifest-path core/Cargo.toml -j 3` | 0 | Fixture service |
| `node scripts/outline-check.cjs`, also with `--webkit` | 0 each | Group structure, keyboard navigation and last-row insertion at 360, 720 and 1180 px |
| `node scripts/part-delivery-shots.cjs <temporary-output>` | 0 | Delivery and writer marks in both engines at all three widths |
| `REVIEW_CASE=project node scripts/look-project-check.cjs` | 0 | Project case in both engines |
| `node scripts/tools-check.cjs --webkit` and `node scripts/project-start-check.cjs` | 0 each | Tool and editor flows |
| `node scripts/same-page-look.cjs` with the supplied plan, service and output arguments, and `--group-state before` or `after` | 0 each | Real-plan captures in both engines |
| `node scripts/part-view-check.cjs` | 1 | Board-dot pixel assertion stops the check before it reaches the List. The same failure on the unmodified joined base is recorded in [the Undo hand-back](review-undo.md). A separate diagnostic ran the subsequent part-view assertions in both engines at all three widths and exited 0. |
| `git diff --check` | 0 | Patch clean |

After removal of the worktree's `core/target` and `host/target`, `df -h /System/Volumes/Data` reported 926 GiB total, 813 GiB used, 76 GiB available and 92% capacity.

The [gallery records the full delivery commit](../../../shots/review-1203/built/groups/index.html#commit). In Git, use `git log -1 --diff-filter=A --format=%H -- docs/build/review-groups.md`.
