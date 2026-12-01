// “Hands on the board”. Follow ownership, not the spelling of a key. Include
// attached pins and internal connections. Boundary lines return only on undo.
import type { BoardItem, PlanElement, PlanPage } from '../../../core/proto/protocol.ts';
import { CallError, uuid7 } from '../client.ts';
import { filename } from './picture-data.ts';
import { boardFileBytes, uploadBoardFile } from './board-file.ts';
import type { XY } from './board-view.ts';
import { boardOf } from './plan-reader.ts';

export interface BoardGroup {
  project: string;
  items: BoardItem[];
  elements: PlanElement[];
}

export function groupOf(page: PlanPage, keys: string[]): BoardGroup {
  const picked = new Set(keys.filter((k) => k !== 'purpose'));
  const elements: PlanElement[] = [];
  const remaining = new Set(page.items.map((i) => i.element));
  const included = new Set<string>();
  for (;;) {
    const before = remaining.size;
    for (const e of remaining) {
      const b = e.body;
      const owner = 'part' in b ? b.part : 'at' in b ? b.at : null;
      if ((!owner && picked.has(e.key)) || (owner && included.has(owner))) {
        elements.push(e);
        included.add(e.key);
        picked.add(e.key);
        remaining.delete(e);
      }
    }
    if (remaining.size === before) break;
  }
  const board = boardOf(page);
  for (const i of board) if (i.part && picked.has(i.part)) picked.add(i.key);
  const items = board.filter((i) => {
    const b = i.pin?.body;
    return picked.has(i.key) || (b?.kind === 'line' && picked.has(b.from) && picked.has(b.to));
  });
  return { project: page.project_id, items, elements };
}

export function boundaries(page: PlanPage, group: BoardGroup) {
  const keys = new Set(group.items.map((i) => i.key));
  return boardOf(page).filter((i) => {
    const b = i.pin?.body;
    return !keys.has(i.key) && b?.kind === 'line' && (keys.has(b.from) || keys.has(b.to));
  });
}

export function origin(group: BoardGroup): XY {
  const things = group.items.filter((i) => i.pin?.body.kind !== 'line');
  return things.reduce(
    (p, i) => ({ x: Math.min(p.x, i.x), y: Math.min(p.y, i.y) }),
    things[0] ?? { x: 0, y: 0 },
  );
}

export function placeGroup(
  source: BoardGroup,
  page: PlanPage,
  point: XY,
  owner: string | null | undefined,
) {
  const group = structuredClone(source);
  const keys = new Map<string, string>();
  const used = new Set(page.items.map((i) => i.element.key));
  for (const e of group.elements) {
    let key = e.key;
    for (let n = 2; used.has(key); n++) key = e.key + '-' + n;
    used.add(key);
    keys.set(e.key, key);
  }
  for (const i of group.items) if (i.pin) keys.set(i.key, 'pin/' + uuid7());
  const from = origin(group);
  const same = page.project_id === group.project;
  for (const e of group.elements) {
    e.key = keys.get(e.key)!;
    const b = e.body;
    if ('part' in b) b.part = keys.get(b.part)!;
    if ('at' in b && b.at) b.at = keys.get(b.at)!;
    if (b.kind === 'package') {
      b.package.depends_on = b.package.depends_on.flatMap((k) => keys.get(k) ?? (same ? [k] : []));
      if (b.package.state !== 'draft') b.package.state = 'ready';
      delete b.package.kept_with_picture;
    }
  }
  for (const i of group.items) {
    i.key = keys.get(i.key)!;
    i.x += point.x - from.x;
    i.y += point.y - from.y;
    i.part = i.pin ? (i.part && keys.get(i.part)) || (owner === undefined ? i.part : owner) : null;
    if (i.pin?.agent) i.pin.placed_by_person = true;
    const b = i.pin?.body;
    if (b?.kind === 'drawing') {
      b.pad.part = i.part ?? '';
      b.pad.drawing = uuid7();
    }
    if (b?.kind === 'line') {
      const end = (key: string) =>
        keys.get(key) ?? (same && boardOf(page).some((i) => i.key === key) ? key : null);
      const a = end(b.from),
        z = end(b.to);
      if (!a || !z) throw new CallError('invalid', 'Copy both ends of this connection to paste it in this project.');
      b.from = a;
      b.to = z;
      i.part = null;
    }
  }
  return group;
}

const format = 'application/x-tasktap-board';
type Snapshot = { group: BoardGroup; assets: Map<string, ArrayBuffer> };
let database: Promise<IDBDatabase> | undefined;
function db() {
  return (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('tasktap-board-clipboard', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('copies');
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
    request.onsuccess = () => resolve(request.result);
  }));
}

const writing = new Map<string, Promise<Snapshot>>();
function files(group: BoardGroup) {
  const paths = new Set<string>();
  for (const e of group.elements) {
    for (const p of e.pictures) paths.add(p.file);
    if (e.body.kind === 'look' && e.body.tokens) paths.add(e.body.tokens);
  }
  for (const i of group.items) if (i.pin?.body.kind === 'picture') paths.add(i.pin.body.file);
  return paths;
}

export function plainGroup(group: BoardGroup) {
  return [
    ...group.elements.map((e) => [e.name, e.text].filter(Boolean).join('\n')),
    ...group.items.flatMap((i) => {
      const p = i.pin;
      if (!p) return [];
      return p.body.kind === 'note'
        ? p.body.words
        : p.says || (p.body.kind === 'line' ? p.body.from + ' → ' + p.body.to : i.key);
    }),
  ].join('\n\n');
}

// The system clipboard carries readable text and an opaque ticket. Only this
// origin can resolve a ticket to project data. A cut snapshots the bytes before
// it removes anything, including pictures from outside the plan's directory.
export function copyGroup(data: DataTransfer, group: BoardGroup, image: HTMLImageElement | null) {
  const id = uuid7(),
    words = plainGroup(group);
  const span = document.createElement('span');
  span.id = 'tasktap-board-' + id;
  span.textContent = words;
  data.setData('text/plain', words);
  data.setData('text/html', span.outerHTML);
  try { data.setData(format, id); } catch { /* The HTML span also carries the ticket. */ }
  const kind = image?.closest<HTMLElement>('[data-format]')?.dataset.format;
  const mime = kind === 'svg' ? 'image/svg+xml' : 'image/' + kind;
  if (image && kind && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined' &&
      (mime === 'image/png' || ClipboardItem.supports?.(mime))) {
    const picture = fetch(image.src).then((r) => r.blob());
    void navigator.clipboard
      .write([
        new ClipboardItem({
          'text/plain': new Blob([words], { type: 'text/plain' }),
          'text/html': new Blob([span.outerHTML], { type: 'text/html' }),
          [mime]: picture,
        }),
      ])
      .catch(() => {}); // The synchronous copy already supplied the text.
  }
  const saved = (async () => {
    const assets = new Map<string, ArrayBuffer>();
    for (const path of files(group)) {
      assets.set(path, await boardFileBytes(group.project, path));
    }
    const snapshot = { group, assets };
    const store = await db();
    await new Promise<void>((resolve, reject) => {
      const tx = store.transaction('copies', 'readwrite');
      const copies = tx.objectStore('copies');
      copies.put(snapshot, id);
      // UUIDv7 sorts by the time of the gesture. A slower old copy cannot
      // replace a newer clipboard entry, even across detached windows.
      copies.delete(IDBKeyRange.upperBound(id, true));
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new CallError('failed', 'The board copy could not be saved.'));
    });
    return snapshot;
  })();
  writing.set(id, saved);
  return saved.finally(() => writing.delete(id));
}

export function ticket(data: DataTransfer) {
  return (
    data.getData(format) ||
    /\bid=["']tasktap-board-([\da-f-]{36})["']/i.exec(data.getData('text/html'))?.[1]
  );
}

export async function readGroup(
  id: string,
  project: string,
  signal: AbortSignal,
  progress: (have: number, total: number) => void,
) {
  const store = await db();
  const snapshot = await (writing.get(id) ??
    new Promise<Snapshot>((resolve, reject) => {
      const request = store.transaction('copies').objectStore('copies').get(id);
      request.onsuccess = () =>
        request.result ? resolve(request.result) : reject(new CallError('gone', 'Copy the board selection again.'));
      request.onerror = () => reject(request.error);
    }));
  const group = structuredClone(snapshot.group);
  const total = [...snapshot.assets.values()].reduce((sum, file) => sum + file.byteLength, 0);
  let have = 0;
  const saved = new Map<string, string>();
  const importAsset = async (path: string, plan: boolean) => {
    const key = String(plan) + path;
    if (saved.has(key)) return saved.get(key)!;
    const blob = snapshot.assets.get(path)!;
    const file = new File([blob], filename(path));
    const placed = await uploadBoardFile(project, file, signal, (n) => progress(have + n, total), plan);
    have += file.size;
    saved.set(key, placed);
    return placed;
  };
  for (const e of group.elements) {
    for (const p of e.pictures) p.file = await importAsset(p.file, true);
    if (e.body.kind === 'look' && e.body.tokens) e.body.tokens = await importAsset(e.body.tokens, true);
  }
  for (const i of group.items)
    if (i.pin?.body.kind === 'picture') i.pin.body.file = await importAsset(i.pin.body.file, false);
  return group;
}
