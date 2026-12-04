// “Same page”: the board's items by canvas. The project board holds the items without a scope; a part's canvas
// holds those whose scope is that part's key. Every reader of the board reads it through this selector, which
// plan-reader.ts exports; the reader's own assembly of pages keeps every canvas.
import type { BoardItem, PlanPage } from '../../../core/proto/protocol.ts';

/** The items of one canvas: the project board by default, or the inside of the part whose key is `scope`. */
export const boardOf = (page: Pick<PlanPage, 'board'> | undefined | null, scope?: string): BoardItem[] =>
  (page?.board ?? []).filter((i) => (i.scope ?? undefined) === scope);

export const entryKinds = ['note', 'picture', 'other'] as const;
export const docks = (item: BoardItem) => !!item.part && !item.by_person && !item.title
  && entryKinds.some(kind => kind === item.pin?.body.kind);
export const pictureFile = (file: string) => /\.(png|jpe?g|webp|gif|svg|avif|html?|mp4|m4v|webm|mov)$/i.test(file);

/** The file a picture or text pin was made from, including older picture pins carrying text files. */
export function pinnedFile(item?: BoardItem) {
  const body = item?.pin?.body;
  return body?.kind === 'picture' || body?.kind === 'note' ? body.file : undefined;
}

/** An attached project pin keeps its saved identity and belongs to the inside of its part. */
export const attachedKind = (item: BoardItem) => {
  const body = item.pin?.body;
  if (body?.kind === 'picture') return pictureFile(body.file) ? 'picture' : 'file';
  if (body?.kind === 'note') return body.file ? 'file' : 'note';
  return 'pin';
};
export const attachedTo = (page: PlanPage, part: string) => boardOf(page).filter(item => item.part === part && docks(item));

/** The part whose List shows this pin, including a file placed directly on its canvas. */
export function pinListPart(item: BoardItem) {
  const body = item.pin?.body;
  if (!item.scope) return body && body.kind !== 'line' ? item.part : undefined;
  if (!item.title && (body?.kind === 'note' || body?.kind === 'other' ||
      body?.kind === 'picture' && (item.group === 'Pictures' || item.group === 'Files'))) return item.scope;
}

export function listPins(page: PlanPage, part: string) {
  const pins = (page.board ?? []).filter(i => pinListPart(i) === part);
  return [...pins.filter(i => !i.scope), ...pins.filter(i => i.scope)];
}
