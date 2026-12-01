// “Same page”: the board's items by canvas. The project board holds the items without a scope; a part's canvas
// holds those whose scope is that part's key. Every reader of the board reads it through this selector, which
// plan-reader.ts exports; the reader's own assembly of pages keeps every canvas.
import type { BoardItem, PlanPage } from '../../../core/proto/protocol.ts';

/** The items of one canvas: the project board by default, or the inside of the part whose key is `scope`. */
export const boardOf = (page: Pick<PlanPage, 'board'> | undefined | null, scope?: string): BoardItem[] =>
  (page?.board ?? []).filter((i) => (i.scope ?? undefined) === scope);
