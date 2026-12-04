import type { BoardItem, PlanPage } from '../../../core/proto/protocol.ts';
import { redraw } from '../page.ts';
import { boardOf } from './plan-reader.ts';
import { canvasName } from './part-canvas.ts';

const choices = new Map<string, string[]>();
export const selection = (project: string) => choices.get(project) ?? [];
// “Same page”: a board's selection belongs to the canvas it was made on (the project board, or a part's inside): what
// Escape, Delete and ⌥⌘Z act on there, and the task field's chip. Going into a part or out of it starts it empty.
const canvases = new Map<string, string>();
export function enterCanvas(project: string, scope: string) {
  if ((canvases.get(project) ?? '') === scope) return;
  canvases.set(project, scope);
  choices.delete(project);
}
// “Many views”: the one entry the person selected last, in any reading of the plan (a canvas, the List, the Document,
// the Rules, the Record). It outlives a canvas's own selection, so the reading the person switches to opens on it,
// lit and in sight. Selecting nothing, or several things on a board, lets it go.
const carried = new Map<string, string>();
export const carriedEntry = (project: string) => carried.get(project) ?? '';
export function carry(project: string, key: string) {
  if (key) carried.set(project, key);
  else carried.delete(project);
  redraw();
}
export function selectBoard(project: string, keys: string[]) {
  const chosen = [...new Set(keys)];
  choices.set(project, chosen);
  carry(project, chosen.length === 1 ? chosen[0]! : '');
}
export function selectionBrief(page?: PlanPage, selected?: string[]) {
  if (!page) return;
  const keys = selected ?? selection(page.project_id);
  const parts: string[] = [],
    details: string[] = [];
  let pins = 0,
    connections = 0;
  for (const key of keys) {
    const element = page.items.find((i) => i.element.key === key)?.element;
    if (element) {
      parts.push(element.name);
      details.push(
        element.name +
          ' (' +
          key +
          ', .align52/project/' +
          (key === 'purpose' ? 'purpose.md' : 'parts.md') +
          ') — ' +
          element.text,
      );
      for (const picture of element.pictures) details.push(picture.sentence + ' (' + picture.file + ')');
      continue;
    }
    // “Same page”: a board of a part, a point, or a pin on a part's canvas travels as its name with one reference line.
    const partName = (part: string) => page.items.find((i) => i.element.key === part)?.element.name ?? part;
    const about = (name: string, part?: string) => {
      parts.push(name);
      details.push('About "' + name + '"' + (part ? ' in ' + partName(part) : '') + ' (align52 project read --at "' + key + '").');
    };
    const board = canvasName(page, key);
    if (board) { about(board.name, page.canvases?.find((c) => c.boards.some((b) => b.key === key))?.part); continue; }
    const point = key.startsWith('challenge/') ? page.challenges?.find((p) => 'challenge/' + p.id === key) : undefined;
    if (point) { about(point.words, point.part); continue; }
    const scoped = page.board?.find((i) => i.key === key && i.scope);
    if (scoped?.pin) { about(scoped.pin.says || key, scoped.scope); continue; }
    const pin = boardOf(page).find((i) => i.key === key)?.pin;
    if (!pin) continue;
    const body = pin.body;
    if (body.kind === 'line') connections++;
    else pins++;
    const file = '.align52/project/board/pins/' + key.slice(4) + '.json';
    details.push(
      [
        key,
        file,
        pin.says,
        body.kind === 'note'
          ? body.words
          : body.kind === 'picture'
            ? body.file
            : body.kind === 'drawing'
              ? [...body.pad.names, ...body.pad.labels.map((l) => l.text)].join(', ')
              : body.kind === 'shape'
                ? body.shape
                : body.kind === 'line' ? body.from + ' → ' + body.to : '',
      ]
        .filter(Boolean)
        .join(' — '),
    );
  }
  if (details.length)
    return {
      label: [
        ...parts,
        ...(pins ? [pins + (pins === 1 ? ' pin' : ' pins')] : []),
        ...(connections ? [connections + (connections === 1 ? ' connection' : ' connections')] : []),
      ].join(' and '),
      details: details.join('\n'),
      place: keys.length === 1 ? keys[0] : undefined,
    };
}
export function touchesBox(
  a: { x: number; y: number },
  b: { x: number; y: number },
  start: { x: number; y: number },
  end: { x: number; y: number },
) {
  let near = 0,
    far = 1;
  for (const axis of ['x', 'y'] as const) {
    const low = Math.min(start[axis], end[axis]),
      high = Math.max(start[axis], end[axis]);
    const delta = b[axis] - a[axis];
    if (!delta) {
      if (a[axis] < low || a[axis] > high) return false;
      continue;
    }
    const u = (low - a[axis]) / delta,
      v = (high - a[axis]) / delta;
    near = Math.max(near, Math.min(u, v));
    far = Math.min(far, Math.max(u, v));
  }
  return near <= far;
}
export const isLine = (item: BoardItem) => item.pin?.body.kind === 'line';
