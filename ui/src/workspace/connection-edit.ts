import type { RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type {
  BoardItem,
  ConnectionKind,
  PinBody,
  PlanPage,
  ScratchStroke,
} from '../../../core/proto/protocol.ts';
import { CallError, uuid7 } from '../client.ts';
import { blankPad, keepStep } from './pad-store.ts';
import { inkColors } from './scratch-canvas.tsx';
import type { XY } from './board-view.ts';
import type { Side } from './connection-route.ts';
import { call } from './model.ts';
import { planFor, boardOf } from './plan-reader.ts';
import { offer, withdrawBoardOffer } from './board-keys.tsx';
import { foretell } from './outcome.tsx';
import { type BoardStepWords, boardThing } from './change-words.ts';
import { spell } from '../keys.ts';

/** A mouse fallback can outlive its pointer. Only an acquired capture starts the gesture. */
export function takeCapture(element: Element, id: number) {
  try {
    element.setPointerCapture(id);
    return element.hasPointerCapture(id);
  } catch (error) {
    if (error instanceof DOMException && (error.name === 'NotFoundError' || error.name === 'InvalidStateError')) return false;
    throw error;
  }
}

export type LineBody = Extract<PinBody, { kind: 'line' }>;
export const kinds: Record<ConnectionKind, string> = {
  joins: 'joins',
  'leads-to': 'leads to',
  'refers-to': 'refers to',
  'kind-of': 'is a kind of',
};
export function drawing(strokes: ScratchStroke[], part: string | null, colors: string[] = [], extent: [number, number][] = []) {
  const points = strokes.flatMap((s) => s.points).concat(extent);
  const x = Math.floor(Math.min(...points.map((p) => p[0]))) - 6,
    y = Math.floor(Math.min(...points.map((p) => p[1]))) - 6;
  const width = Math.ceil(Math.max(
    20,
    Math.max(...points.map((p) => p[0])) - x + 6,
    (Math.max(...points.map((p) => p[1])) - y + 6) * 1.6,
  ));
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
  } satisfies BoardItem;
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
export type BoardHistory = { undo: BoardStep[]; redo: BoardStep[]; writing: Promise<unknown> };
export function useBoardHistory(project: string, scope: string | undefined, select: (keys: string[]) => void, failed: (e: unknown) => void) {
  const histories = planFor(project).boardHistories, surface = scope ?? '';
  const history: BoardHistory = histories.get(surface) ?? { undo: [], redo: [], writing: Promise.resolve() };
  histories.set(surface, history);
  const mounted = useRef(true);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; withdrawBoardOffer(project, surface); };
  }, [project, surface]);
  // Section 1 of the owner's first try: Undo stands at the board's lower left for a moment after each edit, and Redo
  // after each undo, each with its shortcut (board-keys.tsx). ⌘Z and ⇧⌘Z work at any time. “Keys that say their
  // outcome”: each names the thing the edit acted on and what the press does to it (“Move Core back”, “Put back the
  // note”), and while the pointer or the keyboard is on it, what it takes away or brings back shows in place.
  const offerNext = (direction: 'undo' | 'redo') => {
    const step = history[direction].at(-1);
    if (step && mounted.current)
      offer(project, step.words[direction], () => reverse(direction).catch(failed), direction === 'undo' ? spell('⌘Z') : spell('⇧⌘Z'),
        { board: surface, preview: foretell(() => (direction === 'undo' ? step.words.undoes : step.words.redoes)) });
  };
  async function reverse(direction: 'undo' | 'redo') {
    await history.writing;
    const step = history[direction].at(-1);
    if (!step) return;
    const result = await call('plan.board_history', { project_id: project, action_id: step.id, direction });
    history[direction].pop();
    if (result.action_id) keepStep(history[direction === 'undo' ? 'redo' : 'undo'], {...step, id:result.action_id});
    if (mounted.current) select(direction === 'undo' ? step.before : step.after);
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
      keepStep(history.undo, {id, before, after, words});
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
  boardHand: RefObject<unknown>,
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
      boardOf(page, scope).some((i) => i.pin?.body.kind === 'line' && [i.pin.body.from, i.pin.body.to].includes(key))
    )
      return last as ConnectionKind;
    return 'joins';
  };
  // Every release gets a plan inverse. Consecutive strokes still make one editable drawing.
  // Keep the original board coordinates while drawing, so repeatedly fitting the pad never rounds older strokes.
  type InkRun = { key: string; drawing: string; rev: number; strokes: ScratchStroke[] };
  const pen = useRef<{ run?: InkRun }>({});
  function stroke(line: ScratchStroke, part: string | null, colors: string[], settled: (rev?: number) => void) {
    const session = pen.current;
    save(async () => {
      const run = session.run;
      const append = async (rev: number, prev?: BoardItem) => {
        const body = prev?.pin?.body;
        if (prev && (body?.kind !== 'drawing' || body.pad.drawing !== run?.drawing))
          throw Error('The board drawing was replaced.');
        const old = body?.kind === 'drawing' ? body : undefined;
        const unit = (old?.width ?? 640) / 640;
        const onBoard = (x: number, y: number): [number, number] => [prev!.x + x * unit, prev!.y + y * unit];
        const previous = old && run?.rev === rev ? run.strokes : old?.pad.strokes.map(s =>
          ({ ...s, points: s.points.map(([x, y]) => onBoard(x, y)) })) ?? [];
        const palette = [...new Set([...(old?.pad.colors ?? []), ...colors])];
        const custom = colors[line.color - inkColors.length];
        const strokes = [...previous, custom ? { ...line, color: inkColors.length + palette.indexOf(custom) } : line];
        // Include the extents of words and shapes added in the pad as well as the strokes.
        const extent = old && (old.pad.shapes?.length || old.pad.labels?.length)
          ? [onBoard(0, 0), onBoard(640, 400)] : [];
        const fit = drawing(strokes, prev ? prev.part : part, palette, extent);
        const pad = fit.pin.body.pad;
        if (run) pad.drawing = run.drawing;
        if (old) {
          const scale = 640 / fit.pin.body.width;
          const transform = (x: number, y: number) => {
            const [px, py] = onBoard(x, y);
            return { x: Math.round((px - fit.x) * scale), y: Math.round((py - fit.y) * scale) };
          };
          pad.caption = old.pad.caption;
          pad.names = old.pad.names;
          pad.version = old.pad.version + 1;
          pad.labels = old.pad.labels.map(l => ({ ...l, ...transform(l.x, l.y) }));
          pad.shapes = (old.pad.shapes ?? []).map(s => ({
            ...s, ...transform(s.x, s.y), w: Math.round(s.w * unit * scale), h: Math.round(s.h * unit * scale),
          }));
        }
        const item: BoardItem = {
          ...prev, ...fit, key: run?.key ?? fit.key, ...(scope ? { scope } : {}),
          pin: { ...(prev?.pin ?? fit.pin), body: fit.pin.body },
        };
        const result = await reader.editBoard([item], [], rev);
        session.run = {key:item.key, drawing:run?.drawing ?? pad.drawing, strokes, rev:result.rev};
        history.remember(result.action_id, old ? [item.key] : [], [item.key], {
          undo: 'Remove the last stroke', redo: 'Put back the stroke',
          undoes: [[item.key, old ? 'returns' : 'leaves']], redoes: old ? [[item.key, 'returns']] : [],
        });
        return result.rev;
      };
      const find = (p: PlanPage) => boardOf(p, scope).find(i => i.key === run?.key);
      const current = reader.page!;
      try { return await append(current.rev, find(current)); }
      catch (error) {
        if (!(error instanceof CallError) || error.code !== 'conflict') throw error;
        const fresh = await reader.read(true);
        if (!fresh) throw error;
        return append(fresh.rev, find(fresh));
      }
    }, settled);
  }
  function finishDrawing() {
    const session = pen.current;
    pen.current = {};
    save(async () => {
      const key = session.run?.key;
      if (key && boardOf(reader.page, scope).some(i => i.key === key)) select([key]);
    });
  }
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
        const ink = await reader.editBoard([scope ? { ...stroke, scope } : stroke], [], rev);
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
        item = boardOf(now, scope).find((i) => i.key === key),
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
        item = boardOf(now, scope).find((i) => i.key === key);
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
    if (page.rev >= held.landed || (!drag.key && boardOf(page, scope).some((i) => i.key === held.key))) show(undefined);
  }, [drag, page]);
  function begin(e: PointerEvent, value: Omit<LooseEnd, 'rev' | 'pointer'>) {
    if (e.button !== 0 || active.current || boardHand.current) return;
    e.stopPropagation();
    e.preventDefault();
    const board = (e.target as Element).closest<HTMLElement>('.project-board')!;
    board.focus({ preventScroll: true });
    if (e.isTrusted && !takeCapture(board, e.pointerId)) return;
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
    stroke,
    finishDrawing,
    make,
    change,
    erase,
    undo: (redo: boolean) => save(() => history.reverse(redo ? 'redo' : 'undo')),
    kindFor,
  };
}
