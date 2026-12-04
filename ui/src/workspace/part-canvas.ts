// “Same page”, 3.3: the inside of a part is a canvas of the same board, with one scope. The service names what stands
// there (`PlanPage.canvases`: groups and boards, each drawn board with its nodes and edges) and keeps the places the
// person gave; the window lays the rest out by itself. Nothing here draws: this file says which things stand on a
// canvas, where each stands, which entries count on which board, and where an opened entry or a title finds free room.
import type { BoardItem, CanvasBoard, ChallengePoint, PartCanvas, PlanAuthor, PlanElement, PlanPage, RuleGround } from '../../../core/proto/protocol.ts';
import { attachedKind, attachedTo, boardOf, docks } from './board-scope.ts';

/** Whether `e` belongs to `part`, by its part or the thing it is at, as the part view reads it (part-face.tsx). It
 *  stands here so that this file, which the task field's selection reads, imports nothing of the window's faces. */
function onPart(e: PlanElement, part: string, items: PlanPage['items']) {
  const parent = (x: PlanElement) => ('part' in x.body ? x.body.part : 'at' in x.body ? x.body.at : null);
  const seen = new Set<string>();
  let at = parent(e);
  while (at && !seen.has(at)) {
    if (at === part) return true;
    seen.add(at);
    const next = items.find((i) => i.element.key === at);
    at = next ? parent(next.element) : null;
  }
  return false;
}

export type XY = { x: number; y: number };
/** An item's layout stays in world pixels. Its paint origin also lets WKWebView project it independently. */
export function worldPosition({ x, y }: XY) {
  const left = x + 'px', top = y + 'px';
  return { left, top, '--world-x': left, '--world-y': top };
}
export type Box = { x: number; y: number; w: number; h: number };

export const canvasOf = (page: Pick<PlanPage, 'canvases'> | undefined | null, part?: string): PartCanvas | undefined =>
  part ? page?.canvases?.find((c) => c.part === part) : undefined;

/** A part opens as its canvas when something stands on it; a part nobody has drawn for opens as its List. */
export const drawnFor = (page: PlanPage | undefined | null, part?: string) =>
  !!part && (!!canvasOf(page, part)?.boards.length || boardOf(page, part).length > 0 || !!page && attachedTo(page, part).length > 0);

// Canvas or List, per part, for as long as the window runs. A part that has a canvas opens as it.
const modes = new Map<string, 'canvas' | 'list'>();
export const partMode = (project: string, page: PlanPage | undefined | null, part: string) =>
  modes.get(project + '\n' + part) ?? (drawnFor(page, part) ? 'canvas' : 'list');
export const choosePartMode = (project: string, part: string, mode: 'canvas' | 'list') => modes.set(project + '\n' + part, mode);

/** The boards of a part's canvas as board items: the place the person gave a board, else one the window lays out. */
export function canvasBoards(page: PlanPage, scope: string) {
  const stored = new Map(boardOf(page, scope).map((i) => [i.key, i]));
  const boards = new Map((canvasOf(page, scope)?.boards ?? []).map((b) => [b.key, b]));
  for (const pin of [...attachedTo(page, scope), ...[...stored.values()].filter(i => !i.part && !i.title && i.pin?.body.kind === 'other')]) {
    const kind = attachedKind(pin);
    const group = { note: 'Notes', picture: 'Pictures', file: 'Files', pin: 'Pins' }[kind];
    boards.set(pin.key, { key: pin.key, kind: kind === 'picture' ? 'mock' : 'text', group, name: pin.pin!.says || (pin.pin!.body.kind === 'note' && pin.pin!.body.words.split('\n')[0]) || group });
    stored.set(pin.key, pin);
  }
  const items = [...boards.values()].map((b): BoardItem => {
    const s = stored.get(b.key);
    return { ...(s ?? { key: b.key, x: 0, y: 0, part: null, scope, pin: null }), group: b.group };
  });
  return { boards, items };
}

/** Entries standing freely as a large sentence on this canvas. */
export const titlesOf = (page: PlanPage, scope?: string) => boardOf(page, scope).filter((i) => i.title);

export type EntryKind = 'decision' | 'point' | 'assumption';
/** A decision, a point or an assumption as the canvas shows it: counted on a badge, opened beside its board. */
export type CanvasEntry = {
  key: string;
  kind: EntryKind;
  sentence: string;
  /** The board it counts on; empty for the part itself (the caption). */
  holder: string;
  author?: PlanAuthor | null;
  detail?: string;
  ground?: RuleGround;
  point?: ChallengePoint;
  element?: PlanElement;
};

/** The board that draws `at` on this canvas: the board itself, the board whose drawing holds it as a node, the board a
 *  pin docks under; empty for the part itself; undefined when nothing on the canvas shows it. */
export function holderOf(page: PlanPage, scope: string, at: string): string | undefined {
  if (at === scope) return '';
  const canvas = canvasOf(page, scope);
  if (!canvas) return;
  if (canvas.boards.some((b) => b.key === at)) return at;
  // A neighbouring part an architecture draws keeps its entries on its own canvas.
  const drawn = canvas.boards.find((b) => b.drawing?.nodes.some((n) => n.key === at && n.role !== 'neighbour'));
  if (drawn) return drawn.key;
  const item = boardOf(page, scope).find((i) => i.key === at);
  if (item?.part && canvas.boards.some((b) => b.key === item.part)) return item.part;
  const element = page.items.find((i) => i.element.key === at)?.element;
  const picture = element?.pictures.map((p) => 'picture/' + p.file).find((k) => canvas.boards.some((b) => b.key === k));
  return picture;
}

/** “Two drawings”: the choice on this canvas whose option taken became the entry `key`. */
export const choiceOf = (page: PlanPage, scope: string, key: string): string | undefined =>
  canvasOf(page, scope)?.boards.find((b) => b.kind === 'choice' && b.drawing?.nodes.some((n) => n.key === key && n.taken))?.key;

/** Every decision, open point and assumption of the part, each with the board it counts on. An entry that stands as
 *  a title has no badge; an entry of the part that no board draws counts on the caption. */
export function entriesOf(page: PlanPage, scope: string): CanvasEntry[] {
  const titled = new Set(titlesOf(page, scope).map((i) => i.key));
  const out: CanvasEntry[] = [];
  const belongs = (e: PlanElement, at: string) => {
    // “Two drawings”: a rule or an assumption an option taken became hangs on its choice, wherever it stands.
    const chose = choiceOf(page, scope, e.key);
    if (chose) return chose;
    const holder = holderOf(page, scope, at);
    if (holder !== undefined) return holder;
    return onPart(e, scope, page.items) ? '' : undefined;
  };
  for (const { element: e } of page.items) {
    if (titled.has(e.key)) continue;
    if (e.body.kind === 'decision' && (e.body.at || choiceOf(page, scope, e.key))) {
      const holder = belongs(e, e.body.at ?? '');
      if (holder !== undefined) out.push({ key: e.key, kind: 'decision', sentence: e.text || e.name, holder, author: e.author, ground: e.body.ground, element: e });
    } else if (e.body.kind === 'assumption') {
      const holder = belongs(e, e.body.at);
      if (holder !== undefined) out.push({ key: e.key, kind: 'assumption', sentence: e.text || e.name, holder, author: e.author, element: e });
    }
  }
  for (const p of page.challenges ?? []) {
    const key = 'challenge/' + p.id;
    if (p.part !== scope || p.resolution.state !== 'open' || titled.has(key)) continue;
    out.push({ key, kind: 'point', sentence: p.words, holder: holderOf(page, scope, p.at) ?? '', author: { kind: 'agent', agent: p.agent }, detail: p.detail, point: p });
  }
  return out;
}

/** The entry a title item stands for, whether or not it also has a badge. */
export function titleEntry(page: PlanPage, scope: string | undefined, item: BoardItem): CanvasEntry | undefined {
  const key = item.key;
  if (item.pin?.body.kind === 'note') return { key, kind: 'decision', sentence: item.pin.says || item.pin.body.words.split('\n')[0]!, holder: item.part ?? '', author: item.pin.author };
  const holder = (at: string) => (scope ? holderOf(page, scope, at) ?? '' : at);
  if (key.startsWith('challenge/')) {
    const p = page.challenges?.find((c) => 'challenge/' + c.id === key);
    return p && { key, kind: 'point', sentence: p.words, holder: holder(p.at), author: { kind: 'agent', agent: p.agent }, detail: p.detail, point: p };
  }
  const e = page.items.find((i) => i.element.key === key)?.element;
  if (e?.body.kind === 'decision') return { key, kind: 'decision', sentence: e.text || e.name, holder: holder(e.body.at ?? ''), author: e.author, ground: e.body.ground, element: e };
  if (e?.body.kind === 'assumption') return { key, kind: 'assumption', sentence: e.text || e.name, holder: holder(e.body.at), author: e.author, element: e };
}

/** The steps of a flow board, in its order, as plan elements. */
export function stepsOf(page: PlanPage, board: CanvasBoard) {
  const keys = board.drawing?.nodes.map((n) => n.key) ?? [];
  const byKey = new Map(page.items.map((i) => [i.element.key, i.element]));
  return keys.flatMap((k) => byKey.get(k) ?? []);
}

// Room the window keeps between things on a canvas, in the plane's pixels.
// “Craft”: groups 56 apart side by side; one under another, a heading stands about 60 under the group above it and 12
// over its own boards (board.css, .canvas-group-label).
export const GAP = { board: 40, groupX: 56, groupY: 40, label: 34, caption: 40, title: 40, bare: 24 };

/** A group's heading: its name, its count, the kind of what it holds, its flows (which it can play) and the boards of its
 *  first row, whose names it stands over. `bare`: its first row is pictures, which carry no name over them at 100 %:
 *  how far under the heading's place their surfaces begin. */
export type GroupLabel = { name: string; count: number; x: number; y: number; flows: string[]; kind?: CanvasBoard['kind']; first: string[]; bare?: number };
/** `banded`: pictures that keep the band of a name over them, because a board with a name stands in their row. */
export type Laid = { at: Map<string, XY>; labels: GroupLabel[]; banded: Set<string> };

/** Groups and their boards as the window lays them out. Each group is a row of its boards under its label, wrapping at
 *  `width`; groups go where the rows above leave the most room (the lowest place, then the leftmost). `laid` are the
 *  boards that keep a slot in their row: those nobody moved, and those the person moved during this visit, so that
 *  nothing else moves until the part opens again. A group whose every board the person moved has its label over the
 *  first of them, never alone over an empty row. */
export function layoutGroups(
  groups: string[],
  boards: { key: string; group: string; kind: CanvasBoard['kind']; nameInside?: boolean; moved?: XY }[],
  size: (key: string) => XY,
  { top, width, laid }: { top: number; width: number; laid: (key: string) => boolean },
): Laid {
  const at = new Map<string, XY>(), labels: GroupLabel[] = [], banded = new Set<string>();
  const names = [...groups, ...boards.map((b) => b.group).filter((g) => !groups.includes(g))].filter((g, i, all) => all.indexOf(g) === i);
  // A picture shows its sentence in its own head: at 100 % no name stands over it, and a row of pictures alone begins
  // with their surfaces, `GAP.bare` lower than a row whose names stand over its boards, so that every heading stands as
  // far under the group above it.
  const mock = new Set(boards.filter((b) => b.kind === 'mock' || b.nameInside).map((b) => b.key));
  const bare = (l: { key: string }[]) => l.length > 0 && l.every((b) => mock.has(b.key));
  // A board the person placed before this visit stands where it was put: the groups go around it, never under it.
  const placed: Box[] = boards.filter((b) => b.moved && !laid(b.key)).map((b) => ({ x: b.moved!.x, y: b.moved!.y - GAP.label, w: size(b.key).x, h: size(b.key).y + GAP.label }));
  for (const name of names) {
    const members = boards.filter((b) => b.group === name);
    const inRow = members.filter((b) => laid(b.key));
    const flows = members.filter((b) => b.kind === 'flow').map((b) => b.key);
    // The lines of the group's row, each no wider than the canvas unless one board is.
    const lines: { key: string; w: number; h: number }[][] = [[]];
    let lineW = 0;
    for (const m of inRow) {
      const s = size(m.key);
      if (lineW > 0 && lineW + GAP.board + s.x > width) { lines.push([]); lineW = 0; }
      lineW += (lineW ? GAP.board : 0) + s.x;
      lines.at(-1)!.push({ key: m.key, w: s.x, h: s.y });
    }
    const lineWidth = (l: { w: number }[]) => l.reduce((s, b) => s + b.w, 0) + GAP.board * Math.max(0, l.length - 1);
    const lineHeight = (l: { h: number }[]) => Math.max(0, ...l.map((b) => b.h));
    const w = Math.max(160, ...lines.map(lineWidth));
    const lead = bare(lines[0]!) ? GAP.bare : 0;
    for (const l of lines) if (!bare(l)) for (const b of l) if (mock.has(b.key)) banded.add(b.key);
    const h = GAP.label + lead + lines.reduce((s, l) => s + lineHeight(l), 0) + GAP.board * Math.max(0, lines.length - 1);
    // The highest place where the group lies over nothing placed, then the leftmost: at the left edge or beside what is
    // placed, at the top or under what is placed.
    let best: XY | undefined;
    const xs = [0, ...placed.map((p) => p.x + p.w + GAP.groupX)], ys = [top, ...placed.map((p) => p.y + p.h + GAP.groupY)];
    for (const x of xs) {
      if (x < 0 || (x > 0 && x + w > width)) continue;
      for (const y of ys) {
        if (y < top || (best && (y > best.y || (y === best.y && x >= best.x)))) continue;
        const box = { x, y, w, h };
        if (!placed.some((p) => overlaps(box, p, Math.min(GAP.groupX, GAP.groupY) - 1))) best = { x, y };
      }
    }
    const g = best ?? { x: 0, y: top };
    const kind = members[0]?.kind;
    if (!members.length) {
      labels.push({ name, count: 0, x: g.x, y: g.y, flows, first: [] });
      placed.push({ x: g.x, y: g.y, w, h: GAP.label });
      continue;
    }
    // A row whose every board the person moved keeps its room until the part opens again; its label goes with the
    // first of the moved boards.
    const first = members.find((m) => m.moved);
    if (!inRow.some((m) => !m.moved) && first?.moved) labels.push({ name, count: members.length, x: first.moved.x, y: first.moved.y - GAP.label, flows, kind, first: [first.key],
      ...(mock.has(first.key) ? { bare: GAP.label } : {}) });
    else labels.push({ name, count: members.length, x: g.x, y: g.y, flows, kind, first: (lines[0] ?? []).map((b) => b.key), ...(lead ? { bare: GAP.label + lead } : {}) });
    if (!inRow.length) continue;
    let y = g.y + GAP.label + lead;
    for (const l of lines) {
      let x = g.x;
      for (const b of l) { at.set(b.key, { x, y }); x += b.w + GAP.board; }
      y += lineHeight(l) + GAP.board;
    }
    placed.push({ x: g.x, y: g.y, w, h });
  }
  return { at, labels, banded };
}

export const overlaps = (a: Box, b: Box, pad = 0) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const touches = (b: Box, points: XY[], pad: number) =>
  points.some((p) => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad);

/** The dot pitch in the coordinate system of the thing being dragged. */
export function groundPitch(port: Element, scale: number) {
  return Math.round(parseFloat(getComputedStyle(port).getPropertyValue('--grid-size')) / scale * 1e6) / 1e6;
}
export function snapPoint(p: XY, pitch: number): XY {
  return { x: Math.round(p.x / pitch) * pitch, y: Math.round(p.y / pitch) * pitch };
}

/** Keep a clear place exactly. On collision choose the closest lattice point, measured from the original place.
 *  At the minimum, each coordinate is either nearest to the request or just outside an obstacle's padded edge. */
export function freeSpot(want: Box, taken: Box[], lines: XY[] = [], pad = 16, step = 16, origin: XY = want): XY {
  const free = (b: Box) => !taken.some((t) => overlaps(b, t, pad)) && !touches(b, lines, pad / 2);
  if (free(want)) return { x: want.x, y: want.y };

  const axis = (key: 'x' | 'y', extent: 'w' | 'h') => {
    const base = origin[key];
    const indices = new Set([Math.round((want[key] - base) / step)]);
    const edges = (lo: number, hi: number) => {
      indices.add(Math.floor((lo - base) / step));
      indices.add(Math.ceil((hi - base) / step));
    };
    for (const t of taken) edges(t[key] - want[extent] - pad, t[key] + t[extent] + pad);
    for (const p of lines) edges(p[key] - want[extent] - pad / 2, p[key] + pad / 2);
    return [...indices].map(n => base + n * step)
      .sort((a, b) => Math.abs(a - want[key]) - Math.abs(b - want[key]) || a - b);
  };
  const xs = axis('x', 'w'), ys = axis('y', 'h');
  let best = { x: want.x, y: want.y }, distance = Infinity;
  for (const y of ys) {
    const dy = (y - want.y) ** 2;
    if (dy >= distance) break;
    for (const x of xs) {
      const d = dy + (x - want.x) ** 2;
      if (d >= distance) break;
      if (free({ ...want, x, y })) {
        best = { x, y };
        distance = d;
        break;
      }
    }
  }
  return best;
}

/** Where an opened entry lies: in the free room at its board's right, else at its left, under it or over it, and
 *  never over another board, a label, a title or a tie. */
export function besideSpot(board: Box, size: XY, taken: Box[], lines: XY[]): XY {
  const gap = 20;
  const tries: XY[] = [
    { x: board.x + board.w + gap, y: board.y },
    { x: board.x - gap - size.x, y: board.y },
    { x: board.x, y: board.y + board.h + gap },
    { x: board.x, y: board.y - gap - size.y },
  ];
  for (const t of tries) {
    const b = { ...t, w: size.x, h: size.y };
    if (!taken.some((o) => overlaps(b, o, 12)) && !touches(b, lines, 6)) return t;
  }
  return freeSpot({ ...tries[0]!, w: size.x, h: size.y }, taken, lines, 12);
}

/** Where a title the window places stands: in free room at its thing's right within the canvas's width, else the free
 *  room nearest under it. */
export function titleSpot(thing: Box, size: XY, taken: Box[], lines: XY[], width = Infinity): XY {
  const gap = GAP.title;
  const right = { x: thing.x + thing.w + gap, y: thing.y, w: size.x, h: size.y };
  if (right.x + right.w <= width && !taken.some((o) => overlaps(right, o, 16)) && !touches(right, lines, 8)) return right;
  return freeSpot({ x: thing.x, y: thing.y + thing.h + gap, w: size.x, h: size.y }, taken, lines, 16);
}

/** The canvas an entry lives on: the part whose canvas shows it, or the project board (''). */
export function scopeOfKey(page: PlanPage | undefined | null, key: string): string {
  if (!page) return '';
  const item = page.board?.find((i) => i.key === key);
  if (item) return item.scope ?? (docks(item) && page.items.some(i => i.element.key === item.part) ? item.part! : '');
  for (const c of page.canvases ?? []) {
    if (c.boards.some((b) => b.key === key || b.drawing?.nodes.some((n) => n.key === key && (n.role === 'entry' || n.taken)))) return c.part;
  }
  const point = key.startsWith('challenge/') ? page.challenges?.find((p) => 'challenge/' + p.id === key) : undefined;
  if (point && canvasOf(page, point.part)) return point.part;
  const element = page.items.find((i) => i.element.key === key)?.element;
  if (element && (element.body.kind === 'decision' || element.body.kind === 'assumption')) {
    const at = element.body.at;
    if (at) {
      if (page.items.some(i => i.element.key === at && i.element.body.kind === 'part')) return at;
      const owner = scopeOfKey(page, at);
      if (owner) return owner;
      for (const c of page.canvases ?? []) if (onPart(element, c.part, page.items)) return c.part;
    }
  }
  return '';
}

/** A board's name and its part's name, for the task field's chip and reference line. */
export function canvasName(page: PlanPage, key: string): { name: string; part: string } | undefined {
  for (const c of page.canvases ?? []) {
    const b = c.boards.find((x) => x.key === key);
    if (b) return { name: b.name, part: page.items.find((i) => i.element.key === c.part)?.element.name ?? c.part };
  }
}

/** What the camera frames on a part's canvas to show `key`: the board or title itself, the board an entry counts on or
 *  whose drawing holds it, or the caption (the part's own key) for the part and what no board draws. */
export function pointHolder(page: PlanPage, scope: string, key: string): string {
  const item = boardOf(page, scope).find((i) => i.key === key);
  if (attachedTo(page, scope).some(pin => pin.key === key)) return key;
  if (item && (item.title || !item.part)) return key;
  if (item?.part) return item.part;
  if (canvasOf(page, scope)?.boards.some((b) => b.key === key)) return key;
  const entry = entriesOf(page, scope).find((e) => e.key === key);
  if (entry) return entry.holder || scope;
  return holderOf(page, scope, key) || scope;
}
