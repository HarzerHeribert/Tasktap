import { useRef, useState } from 'preact/hooks';
import type {
  BoardItem,
  ConnectionKind,
  PinBody,
  PlanPage,
  PlanElement,
  ScratchStroke,
} from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { blankPad } from './pad-store.ts';
import { inkColors } from './scratch-canvas.tsx';
import type { XY } from './board-view.ts';
import type { Side } from './connection-route.ts';
import { planFor, write } from './plan-reader.ts';

export type LineBody = Extract<PinBody, { kind: 'line' }>;
export const kinds: Record<ConnectionKind, string> = {
  joins: 'joins',
  'leads-to': 'leads to',
  'refers-to': 'refers to',
  'kind-of': 'is a kind of',
};
export function drawing(strokes: ScratchStroke[], part: string | null): BoardItem {
  const points = strokes.flatMap((s) => s.points);
  const x = Math.min(...points.map((p) => p[0])) - 6,
    y = Math.min(...points.map((p) => p[1])) - 6;
  const width = Math.max(
    20,
    Math.max(...points.map((p) => p[0])) - x + 6,
    (Math.max(...points.map((p) => p[1])) - y + 6) * 1.6,
  );
  const pad = {
    ...blankPad('Hand drawing'),
    part: part ?? '',
    names: [...inkColors],
    strokes: strokes.map((s) => ({
      ...s,
      points: s.points.map(([px, py]): [number, number] => [
        Math.round(((px - x) * 640) / width),
        Math.round(((py - y) * 640) / width),
      ]),
    })),
  };
  return {
    key: 'pin/' + uuid7(),
    x,
    y,
    part,
    pin: { says: pad.caption, agent: null, body: { kind: 'drawing', pad, width: Math.ceil(width) } },
  };
}
// A terminal fold back across the shaft distinguishes an arrowhead from a bend.
export function inkKind({ points }: ScratchStroke): ConnectionKind {
  const start = points[0]!,
    end = points.at(-1)!;
  const dx = end[0] - start[0],
    dy = end[1] - start[1],
    len = Math.hypot(dx, dy);
  if (len < 12) return 'joins';
  const wing = Math.max(4, Math.min(10, len * 0.04));
  for (let i = points.length - 2; i > 0; i--) {
    const [x, y] = points[i]!;
    if (
      ((x - start[0]) * dx + (y - start[1]) * dy) / len < len * 0.8 ||
      Math.hypot(x - end[0], y - end[1]) > Math.max(20, len * 0.27)
    )
      continue;
    // Compare directions a few pixels either side of the tip, independently
    // of how densely the pointer reported the stroke.
    let left = i - 1,
      right = i + 1;
    while (left > 0 && Math.hypot(points[left]![0] - x, points[left]![1] - y) < wing) left--;
    while (right < points.length - 1 && Math.hypot(points[right]![0] - x, points[right]![1] - y) < wing)
      right++;
    const ax = x - points[left]![0],
      ay = y - points[left]![1],
      bx = points[right]![0] - x,
      by = points[right]![1] - y;
    const norm = Math.hypot(ax, ay) * Math.hypot(bx, by);
    if (
      norm >= wing * wing * 0.7 &&
      ax * bx + ay * by < -0.6 * norm &&
      Math.abs(ax * by - ay * bx) > 0.14 * norm
    )
      return 'leads-to';
  }
  return 'joins';
}

// JSON objects can reach the watcher in a different field order than the
// device sent. Compare their values before undoing someone else's work.
function sameRecord(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const fields = Object.entries(a);
  return fields.length === Object.keys(b).length && fields.every(([k,v]) => Object.hasOwn(b,k) && sameRecord(v,Reflect.get(b,k)));
}
type BoardSide = { items: BoardItem[]; elements: PlanElement[]; order?: string[] };
type BoardChange = { before: BoardSide; after: BoardSide; action?: import('../../../core/proto/protocol.ts').BoardAction };
type BoardHistory = { undo: BoardChange[]; redo: BoardChange[] };
// “Hands on the board”. History belongs to this window and project. Compare
// the touched records in either direction before applying one atomic edit.
const boardHistories = new Map<string, BoardHistory>();
export function useBoardHistory(project: string, select: (keys: string[]) => void) {
  const history = boardHistories.get(project) ?? {undo:[], redo:[]};
  boardHistories.set(project, history);
  async function replay(direction: 'undo' | 'redo') {
    const change = history[direction].at(-1);
    const reader = planFor(project), page = reader.page;
    if (!change || !page) return;
    const undo = direction === 'undo';
    const from = undo ? change.after : change.before, to = undo ? change.before : change.after;
    const current = new Map(page.board?.map(item => [item.key,item]));
    const elements = new Map(page.items.map(i => [i.element.key,i.element]));
    const keysOf = (side: BoardSide) => new Set(side.items.map(i => i.key));
    const fromKeys = keysOf(from), toKeys = keysOf(to);
    if (from.items.some(i => !sameRecord(current.get(i.key),i)) ||
        to.items.some(i => !fromKeys.has(i.key) && current.has(i.key)) ||
        from.elements.some(e => !sameRecord(elements.get(e.key),e)) ||
        to.elements.some(e => elements.has(e.key)))
      throw Error('The board selection changed since this edit.');
    const remove = from.items.filter(i => i.pin && !toKeys.has(i.key)).map(i => i.key);
    const deleted = new Set([...remove, ...from.elements.map(e => e.key)]);
    // Removing a pin also removes its lines in the core. A line added by
    // another window after this edit must survive a stale Undo or Redo.
    if (page.board?.some(i => !fromKeys.has(i.key) && i.pin?.body.kind === 'line' &&
        (deleted.has(i.pin.body.from) || deleted.has(i.pin.body.to))))
      throw Error('A new connection uses this board selection.');
    await reader.editBoard(to.items, remove, page.rev, [
      ...from.elements.slice().reverse().map(e => ({kind:'remove' as const, at:e.key})),
      ...to.elements.map(write),
    ], to.order, undo ? 'undo' : change.action);
    history[direction].pop();
    history[undo ? 'redo' : 'undo'].push(change);
    select(to.items.map(i => i.key));
  }
  return {
    remember(before: BoardItem[], after: BoardItem[], lost: PlanElement[] = [], added: PlanElement[] = [],
      order?: string[], action?: BoardChange['action']) {
      if (!lost.length && !added.length && sameRecord(before,after)) return;
      const afterOrder = added.length ? planFor(project).page?.items.map(i=>i.element.key) : undefined;
      history.undo.push({before:{items:before,elements:lost,order},after:{items:after,elements:added,order:afterOrder},action});
      history.redo.length = 0;
    },
    undo: () => replay('undo'),
    redo: () => replay('redo'),
  };
}
export type LooseEnd = {
  source: string;
  side?: Side;
  key?: string;
  end?: 'from' | 'to';
  here: XY;
  target?: string;
  rev: number;
  pointer: number;
};

export function useConnectionEdit(
  page: PlanPage,
  select: (keys: string[]) => void,
  history: ReturnType<typeof useBoardHistory>,
  say: (s: string) => void,
) {
  const [drag, show] = useState<LooseEnd>();
  const active = useRef<LooseEnd | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const reader = planFor(page.project_id);
  function save(work: () => Promise<void>) {
    queue.current = queue.current.then(work).catch((e) => say(String(e)));
  }
  const preference = 'tasktap.connection-kind.' + page.project_id;
  const kindFor = (key: string): ConnectionKind => {
    const last = localStorage.getItem(preference);
    if (
      last &&
      Object.hasOwn(kinds, last) &&
      page.board?.some((i) => i.pin?.body.kind === 'line' && [i.pin.body.from, i.pin.body.to].includes(key))
    )
      return last as ConnectionKind;
    return 'joins';
  };
  function make(
    from: string,
    to: string,
    relation: ConnectionKind,
    rev: number,
    stroke?: BoardItem,
    saved?: () => void,
  ) {
    const edge: BoardItem = {
      key: 'pin/' + uuid7(),
      x: 0,
      y: 0,
      part: null,
      pin: { says: '', agent: null, body: { kind: 'line', from, to, relation } },
    };
    save(async () => {
      await reader.editBoard([edge], [], rev);
      history.remember(stroke ? [stroke] : [], [edge]);
      saved?.();
      select([edge.key]);
    });
  }
  function change(
    key: string,
    fn: (body: LineBody, pin: NonNullable<BoardItem['pin']>) => Partial<NonNullable<BoardItem['pin']>>,
    rev?: number,
  ) {
    save(async () => {
      const now = reader.page,
        item = now?.board?.find((i) => i.key === key),
        pin = item?.pin;
      if (!now || !item || !pin || pin.body.kind !== 'line') return;
      const next = { ...item, pin: { ...pin, ...fn(pin.body, pin) } };
      if (sameRecord(item,next)) return;
      await reader.editBoard([next], [], rev ?? now.rev);
      history.remember([item], [next]);
      if (next.pin.body.kind === 'line' && next.pin.body.relation !== pin.body.relation)
        localStorage.setItem(preference, next.pin.body.relation);
    });
  }
  function erase(key: string) {
    save(async () => {
      const now = reader.page,
        item = now?.board?.find((i) => i.key === key);
      if (!now || item?.pin?.body.kind !== 'line') return;
      await reader.editBoard([], [key], now.rev);
      history.remember([item], []);
      select([]);
    });
  }
  const update = (value?: LooseEnd) => {
    active.current = value;
    show(value);
  };
  function begin(e: PointerEvent, value: Omit<LooseEnd, 'rev' | 'pointer'>) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const board = (e.target as Element).closest<HTMLElement>('.project-board')!;
    board.focus({ preventScroll: true });
    if (e.isTrusted) board.setPointerCapture(e.pointerId);
    update({ ...value, pointer: e.pointerId, rev: page.rev });
  }
  function track(e: PointerEvent, here: XY, hit?: string, release = false) {
    const d = active.current;
    if (!d || d.pointer !== e.pointerId) return false;
    const target = hit === d.source ? undefined : hit;
    if (!release) update({ ...d, here, target });
    else {
      update();
      if (target && d.key && d.end) change(d.key, (b) => ({ body: { ...b, [d.end!]: target } }), d.rev);
      else if (target) make(d.source, target, kindFor(d.source), d.rev);
    }
    return true;
  }
  return {
    drag,
    active,
    begin,
    track,
    cancel: () => update(),
    make,
    change,
    erase,
    undo: () => save(history.undo),
    redo: () => save(history.redo),
    kindFor,
  };
}
