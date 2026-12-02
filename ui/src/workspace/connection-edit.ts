import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type {
  BoardItem,
  ConnectionKind,
  PinBody,
  PlanPage,
  ScratchStroke,
} from '../../../core/proto/protocol.ts';
import { uuid7 } from '../client.ts';
import { blankPad } from './pad-store.ts';
import { inkColors } from './scratch-canvas.tsx';
import type { XY } from './board-view.ts';
import type { Side } from './connection-route.ts';
import { call } from './model.ts';
import { planFor, boardOf } from './plan-reader.ts';
import { offer } from './board-keys.tsx';
import { foretell } from './outcome.tsx';
import { type BoardStepWords, boardThing } from './change-words.ts';
import { spell } from '../keys.ts';

export type LineBody = Extract<PinBody, { kind: 'line' }>;
export const kinds: Record<ConnectionKind, string> = {
  joins: 'joins',
  'leads-to': 'leads to',
  'refers-to': 'refers to',
  'kind-of': 'is a kind of',
};
export function drawing(strokes: ScratchStroke[], part: string | null, colors: string[] = []): BoardItem {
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
    colors,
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

// “Hands on the board”: the core owns the inverse. Each successful reversal
// returns the identity for the opposite direction, including after reopening a tab.
type BoardStep = { id: string; before: string[]; after: string[]; words: BoardStepWords };
/** `writing`: the board edits on their way to the service; an undo or redo waits for them, so that it takes back the
 *  person's latest edit and not the one before it. */
type Histories = { undo: BoardStep[]; redo: BoardStep[]; writing: Promise<unknown> };
const boardHistories = new Map<string, Histories>();
export function useBoardHistory(project: string, select: (keys: string[]) => void, failed: (e: unknown) => void = () => {}) {
  const history = boardHistories.get(project) ?? { undo: [], redo: [], writing: Promise.resolve() } as Histories;
  boardHistories.set(project, history);
  // Section 1 of the owner's first try: Undo stands at the board's lower left for a moment after each edit, and Redo
  // after each undo, each with its shortcut (board-keys.tsx). ⌘Z and ⇧⌘Z work at any time. “Keys that say their
  // outcome”: each names the thing the edit acted on and what the press does to it (“Move Core back”, “Put back the
  // note”), and while the pointer or the keyboard is on it, what it takes away or brings back shows in place.
  const offerNext = (direction: 'undo' | 'redo') => {
    const step = history[direction].at(-1);
    if (step)
      offer(project, step.words[direction], () => reverse(direction).catch(failed), direction === 'undo' ? spell('⌘Z') : spell('⇧⌘Z'),
        { preview: foretell(() => (direction === 'undo' ? step.words.undoes : step.words.redoes)) });
  };
  async function reverse(direction: 'undo' | 'redo') {
    await history.writing;
    const step = history[direction].at(-1);
    if (!step) return;
    const result = await call('plan.board_history', { project_id: project, action_id: step.id, direction });
    history[direction].pop();
    if (result.action_id) history[direction === 'undo' ? 'redo' : 'undo'].push({...step, id:result.action_id});
    select(direction === 'undo' ? step.before : step.after);
    offerNext(direction === 'undo' ? 'redo' : 'undo');
  }
  return {
    /** A board edit on its way: once it has landed, `landed` remembers it; an undo pressed meanwhile waits for both. */
    writing<T>(edit: Promise<T>, landed: (result: T) => void): Promise<T> {
      const done = edit.then((result) => (landed(result), result));
      history.writing = Promise.all([history.writing, done]).catch(() => {});
      return done;
    },
    remember(id: string | null, before: string[], after: string[], words: BoardStepWords) {
      if (!id) return;
      history.undo.push({id, before, after, words});
      history.redo.length = 0;
      offerNext('undo');
    },
    reverse,
  };
}
/** The words of an edit that added one thing to the board. */
const added = (keys: string[], thing: string): BoardStepWords =>
  ({ undo: 'Remove ' + thing, redo: 'Add ' + thing + ' again', undoes: keys.map((k) => [k, 'leaves']), redoes: [] });
export type LooseEnd = {
  source: string;
  side?: Side;
  key?: string;
  end?: 'from' | 'to';
  here: XY;
  target?: string;
  rev: number;
  pointer: number;
  /** Set from release until the page shows the saved wire: the accepted end stays drawn while it saves.
   *  `key` names the connection being written, `landed` the revision its write produced. */
  saving?: { key?: string; landed?: number };
};

export function useConnectionEdit(
  page: PlanPage,
  select: (keys: string[]) => void,
  history: ReturnType<typeof useBoardHistory>,
  say: (s: unknown) => void,
  scope?: string,
) {
  const [drag, show] = useState<LooseEnd>();
  const active = useRef<LooseEnd | undefined>(undefined);
  const queue = useRef(Promise.resolve());
  const reader = planFor(page.project_id);
  // `after` hears the revision a write produced, or nothing when it failed or wrote nothing.
  function save(work: () => Promise<number | void>, after?: (rev?: number) => void) {
    queue.current = queue.current.then(work).then(
      (rev) => after?.(rev ?? undefined),
      (e) => {
        say(e);
        after?.();
      },
    );
  }
  const preference = 'tasktap.connection-kind.' + page.project_id;
  const kindFor = (key: string): ConnectionKind => {
    const last = localStorage.getItem(preference);
    if (
      last &&
      Object.hasOwn(kinds, last) &&
      boardOf(page).some((i) => i.pin?.body.kind === 'line' && [i.pin.body.from, i.pin.body.to].includes(key))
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
    after?: (rev?: number) => void,
  ) {
    const edge: BoardItem = {
      key: 'pin/' + uuid7(),
      x: 0,
      y: 0,
      part: null,
      ...(scope ? { scope } : {}),
      pin: { says: '', agent: null, body: { kind: 'line', from, to, relation } },
    };
    save(async () => {
      // “Connections”. The ink is a real drawing before it becomes a line.
      // If conversion is interrupted, the stroke remains editable on the board.
      if (stroke) {
        const ink = await reader.editBoard([stroke], [], rev);
        history.remember(ink.action_id, [], [stroke.key], added([stroke.key], 'the drawing'));
        rev = ink.rev;
        edge.key = stroke.key;
        saved?.();
      }
      const line = await reader.editBoard([edge], [], rev);
      history.remember(line.action_id, stroke ? [stroke.key] : [], [edge.key], added([edge.key], 'the connection'));
      select([edge.key]);
      return line.rev;
    }, after);
    return edge.key;
  }
  function change(
    key: string,
    fn: (body: LineBody, pin: NonNullable<BoardItem['pin']>) => Partial<NonNullable<BoardItem['pin']>>,
    rev?: number,
    after?: (rev?: number) => void,
  ) {
    save(async () => {
      const now = reader.page,
        item = boardOf(now).find((i) => i.key === key),
        pin = item?.pin;
      if (!now || !item || !pin || pin.body.kind !== 'line') return;
      const next = { ...item, pin: { ...pin, ...fn(pin.body, pin) } };
      const written = await reader.editBoard([next], [], rev ?? now.rev);
      history.remember(written.action_id, [key], [key], { undo: 'Undo your change to the connection', redo: 'Redo your change to the connection',
        undoes: [[key, 'returns']], redoes: [[key, 'returns']] });
      if (next.pin.body.kind === 'line' && next.pin.body.relation !== pin.body.relation)
        localStorage.setItem(preference, next.pin.body.relation);
      return written.rev;
    }, after);
  }
  function erase(key: string) {
    save(async () => {
      const now = reader.page,
        item = boardOf(now).find((i) => i.key === key);
      if (!now || item?.pin?.body.kind !== 'line') return;
      const thing = boardThing(now, [key]);
      history.remember((await reader.editBoard([], [key], now.rev)).action_id, [key], [], { undo: 'Put back ' + thing, redo: 'Remove ' + thing + ' again',
        undoes: [], redoes: [[key, 'leaves']] });
      select([]);
    });
  }
  const update = (value?: LooseEnd) => {
    active.current = value;
    show(value);
  };
  // UI rule 10 and handbook §6: what the person just placed stays where they put it. The accepted
  // wire is drawn from release through the save, and gives way only once the page carries it.
  const held = drag?.saving;
  useLayoutEffect(() => {
    if (!drag || !held || held.landed === undefined) return;
    // A moved end is on the page with the revision its write produced; a new wire as soon as the page has it.
    if (page.rev >= held.landed || (!drag.key && boardOf(page).some((i) => i.key === held.key))) show(undefined);
  }, [drag, page]);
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
    else if (!target) update();
    else {
      // The gesture ends here, so the next press starts a new one, while the wire stays on screen.
      active.current = undefined;
      const saving: NonNullable<LooseEnd['saving']> = { key: d.key },
        kept: LooseEnd = { ...d, here, target, saving };
      show(kept);
      const after = (rev?: number) =>
        rev === undefined ? show((now) => (now === kept ? undefined : now)) : show((now) => (now === kept ? { ...kept, saving: { ...saving, landed: rev } } : now));
      if (d.key && d.end) change(d.key, (b) => ({ body: { ...b, [d.end!]: target } }), d.rev, after);
      else saving.key = make(d.source, target, kindFor(d.source), d.rev, undefined, undefined, after);
    }
    return true;
  }
  return {
    drag,
    active,
    begin,
    track,
    // A wire that is saving is no longer a gesture: Escape or another tool leaves it to land.
    cancel: () => {
      active.current = undefined;
      show((now) => (now?.saving ? now : undefined));
    },
    make,
    change,
    erase,
    undo: (redo: boolean) => save(() => history.reverse(redo ? 'redo' : 'undo')),
    kindFor,
  };
}
