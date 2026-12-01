// “Same page”, 3.3: a states or an architecture board as the app draws it, from the structure the service gives
// (`CanvasBoard.drawing`). Text is measured once the page's fonts have loaded, in the face and the type roles it is
// drawn in; colours are the app's own (board.css). Each diagram carries a title and one sentence per line for a screen
// reader. A node the person drags stays where it was put (a pin), the others keep where they stood, and the layout the
// board showed last is kept with it, so that one more thing moves the rest as little as possible. Both are kept on
// this device.
import { useEffect, useId, useState } from 'preact/hooks';
import type { CanvasBoard } from '../../../core/proto/protocol.ts';
import { fmt, toD } from './geom.ts';
import { layoutModel } from './layout.ts';
import type { LayoutResult, Measure, Model, Previous } from './model.ts';
import { canvasMeasure, FONTS, setFonts, type Fonts } from './text.ts';

type XY = { x: number; y: number };

/** The diagram's input from a board of a part's canvas. */
export function modelOf(board: CanvasBoard, pins: Record<string, XY> = {}): Model {
  const d = board.drawing ?? { nodes: [], edges: [] };
  const groups = [...new Set(d.nodes.flatMap((n) => (n.group ? [n.group] : [])))];
  const keys = new Set(d.nodes.map((n) => n.key));
  return {
    kind: board.kind === 'states' ? 'states' : board.kind === 'flow' ? 'flow' : 'architecture',
    title: board.name,
    nodes: d.nodes.map((n, idx) => ({
      id: n.key, idx, name: n.name,
      ...(n.role === 'subject' ? { subject: true } : {}),
      ...(n.group ? { group: 'g' + groups.indexOf(n.group) } : {}),
      ...(pins[n.key] ? { pin: pins[n.key] } : {}),
    })),
    edges: d.edges.filter((e) => keys.has(e.from) && keys.has(e.to))
      .map((e, idx) => ({ id: 'e' + idx, idx, from: e.from, to: e.to, words: e.says, dashed: e.kind === 'refers-to' })),
    groups: groups.map((name, idx) => ({ id: 'g' + idx, idx, name })),
  };
}

/** One sentence per line of the diagram, then one per thing no line reaches. */
export function sentences(model: Model): string[] {
  const name = new Map(model.nodes.map((n) => [n.id, n.name]));
  const lines = model.edges.map((e) => {
    const a = name.get(e.from)!, b = name.get(e.to)!;
    if (model.kind === 'states') return a + ' becomes ' + b + (e.words ? ' when ' + e.words : '') + '.';
    if (model.kind === 'flow') return a + ', then ' + b + (e.words ? ' (' + e.words + ')' : '') + '.';
    return a + ' ' + (e.words || 'connects to') + ' ' + b + '.';
  });
  const alone = model.nodes.filter((n) => !model.edges.some((e) => e.from === n.id || e.to === n.id)).map((n) => n.name + '.');
  return [...lines, ...alone];
}

// The type roles of the four kinds of text, as the page computes them at its text size.
const ROLES: Record<keyof Fonts, string> = { node: 'small', subject: 'title', word: 'small', group: 'small' };
let measure: { key: string; measure: Measure } | undefined;
function pageMeasure(): { key: string; measure: Measure } {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;white-space:nowrap';
  probe.textContent = 'Hg';
  document.body.appendChild(probe);
  const fonts = {} as Fonts;
  let family = '';
  for (const [k, role] of Object.entries(ROLES) as [keyof Fonts, string][]) {
    probe.style.font = 'var(--f-' + role + ')';
    const s = getComputedStyle(probe), size = parseFloat(s.fontSize) || FONTS[k].size;
    fonts[k] = { size, weight: Number(s.fontWeight) || FONTS[k].weight, lh: parseFloat(s.lineHeight) || FONTS[k].lh };
    family = s.fontFamily;
  }
  probe.remove();
  const key = family + JSON.stringify(fonts);
  if (measure?.key !== key) {
    setFonts(fonts);
    measure = { key, measure: canvasMeasure(family) };
  }
  return measure;
}

/** Whether the page's fonts have loaded: text is measured only then. */
function useFontsReady() {
  const [ready, setReady] = useState(() => document.fonts?.status === 'loaded');
  useEffect(() => {
    if (ready || !document.fonts) return;
    let live = true;
    void document.fonts.ready.then(() => live && setReady(true));
    return () => { live = false; };
  }, []);
  return ready || !document.fonts;
}

// Layouts that took longer than 50 ms, by their input.
const slow = new Map<string, LayoutResult>();
function laidOut(model: Model, m: { key: string; measure: Measure }, previous: Previous | null) {
  const key = m.key + JSON.stringify(model) + JSON.stringify(previous);
  const hit = slow.get(key);
  if (hit) return hit;
  const started = performance.now();
  const result = layoutModel(model, m.measure, { previous });
  if (performance.now() - started > 50) {
    slow.set(key, result);
    if (slow.size > 64) slow.delete(slow.keys().next().value!);
  }
  return result;
}

/** What a board keeps on this device: the input it was last drawn from, that layout, and the pins the person set. */
type Kept = { input: string; previous: Previous | null; pins: Record<string, XY>; result?: LayoutResult };
const kept = new Map<string, Kept>();
const storeKey = (project: string, board: string) => 'tasktap.diagram.' + project + '.' + board;
function keptFor(project: string, board: string): Kept {
  const key = storeKey(project, board);
  let k = kept.get(key);
  if (!k) {
    k = { input: '', previous: null, pins: {} };
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Kept> | null;
      if (saved) k = { input: saved.input ?? '', previous: saved.previous ?? null, pins: saved.pins ?? {} };
    } catch { /* a page without storage keeps the board's layout for this visit only */ }
    kept.set(key, k);
  }
  return k;
}
function keep(project: string, board: string, k: Kept) {
  kept.set(storeKey(project, board), k);
  try {
    localStorage.setItem(storeKey(project, board), JSON.stringify({ input: k.input, previous: k.previous, pins: k.pins }));
  } catch { /* the same */ }
}

/** The laid-out diagram of a board, or its refusal. The previous layout hints the next one only when what the board
 *  shows has changed, so the same input always gives the same picture. */
function useDiagram(project: string, board: CanvasBoard, ready: boolean) {
  const [, again] = useState(0);
  if (!ready) return { model: modelOf(board), result: undefined, pin: () => {}, measure: undefined };
  const k = keptFor(project, board.key);
  const model = modelOf(board, k.pins);
  const m = pageMeasure();
  const input = m.key + JSON.stringify(model);
  let result = k.input === input ? k.result : undefined;
  if (!result) {
    result = laidOut(model, m, k.input === input ? null : k.previous);
    keep(project, board.key, { ...k, input, result, previous: 'laid' in result ? result.previous : k.previous });
  }
  const pin = (pins: Record<string, XY>) => {
    const now = keptFor(project, board.key);
    keep(project, board.key, { ...now, pins: { ...now.pins, ...pins } });
    again((n) => n + 1);
  };
  return { model, result, pin, measure: m.measure };
}

/** A states or architecture board's drawing. `movable`: the person can drag its nodes (the board is selected). */
export function Diagram({ project, board, movable = false }: { project: string; board: CanvasBoard; movable?: boolean }) {
  const ready = useFontsReady();
  const id = useId();
  const { model, result, pin, measure } = useDiagram(project, board, ready);
  const [drag, setDrag] = useState<{ node: string; dx: number; dy: number }>();
  if (!result || !measure) return <div class="canvas-diagram-wait" aria-busy="true" />;
  if ('refused' in result) return <p class="canvas-diagram-refused">{result.refused}</p>;
  const L = result.laid;
  const words = sentences(model);
  const press = (node: string) => (e: PointerEvent) => {
    if (!movable || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const svg = (e.currentTarget as Element).closest('svg')!;
    const scale = svg.getBoundingClientRect().width / Math.max(1, L.width);
    const start = { x: e.clientX, y: e.clientY };
    let moved = false;
    const move = (m: PointerEvent) => {
      const dx = (m.clientX - start.x) / scale, dy = (m.clientY - start.y) / scale;
      if (!moved && Math.hypot(dx, dy) * scale < 3) return;
      moved = true;
      setDrag({ node, dx, dy });
    };
    const up = (u: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(undefined);
      if (!moved) return;
      // The dragged node goes where it was put, and the others keep the places they stood in, so that only it moves.
      const dx = (u.clientX - start.x) / scale, dy = (u.clientY - start.y) / scale;
      pin(Object.fromEntries(L.nodes.map((n) => [n.id, {
        x: Math.round(n.x - L.offset.x + (n.id === node ? dx : 0)), y: Math.round(n.y - L.offset.y + (n.id === node ? dy : 0)) }])));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const role = new Map((board.drawing?.nodes ?? []).map((n) => [n.key, n.role]));
  const line = (f: Fonts[keyof Fonts], top: number, i: number) => {
    const m = measure.metrics(f);
    return top + (f.lh - (m.asc + m.desc)) / 2 + m.asc + i * f.lh;
  };
  return (
    <svg class="canvas-diagram" data-kind={L.kind} viewBox={'0 0 ' + Math.ceil(L.width) + ' ' + Math.ceil(L.height)}
      width={Math.ceil(L.width)} height={Math.ceil(L.height)} role="img" aria-labelledby={id + 't'} aria-describedby={id + 'd'}>
      <title id={id + 't'}>{board.name}</title>
      <desc id={id + 'd'}>{words.join('\n')}</desc>
      {L.groups.map((g) => (
        <g key={g.id} data-group={g.id} data-members={model.nodes.filter((n) => n.group === g.id).map((n) => n.id).join(' ')}>
          <rect class="diagram-group" x={fmt(g.x)} y={fmt(g.y)} width={fmt(g.w)} height={fmt(g.h)} rx="10" />
          <text class="diagram-group-name" data-group-name={g.id} x={fmt(g.nameX)} y={fmt(line(FONTS.group, g.y + 4, 0))}>{g.name}</text>
        </g>
      ))}
      <g class="diagram-lines">
        {L.edges.map((e) => (
          <g key={e.id}>
            <path data-line={e.id} data-from={e.from} data-to={e.to} d={toD(e.segs)} stroke-dasharray={e.dashed ? '4 4' : undefined} />
            <path data-line-head={e.id} d={'M' + e.head.map((p) => fmt(p.x) + ' ' + fmt(p.y)).join('L')} />
          </g>
        ))}
      </g>
      {L.nodes.map((n) => {
        const f = n.subject ? FONTS.subject : FONTS.node;
        const moving = drag?.node === n.id;
        return (
          <g key={n.id} data-node={n.id} data-role={role.get(n.id)} data-pinned={n.pinned || undefined} data-rx={fmt(n.rx)}
            class={'diagram-node' + (movable ? ' movable' : '')} transform={moving ? 'translate(' + fmt(drag.dx) + ' ' + fmt(drag.dy) + ')' : undefined}
            onPointerDown={press(n.id)} onMouseDown={(e) => movable && e.stopPropagation()}>
            <rect x={fmt(n.x - n.w / 2)} y={fmt(n.y - n.h / 2)} width={fmt(n.w)} height={fmt(n.h)} rx={fmt(n.rx)} />
            {n.lines.map((l, i) => (
              <text key={i} class={n.subject ? 'diagram-subject-text' : 'diagram-node-text'} x={fmt(n.x)} y={fmt(line(f, n.y - (n.lines.length * f.lh) / 2, i))} text-anchor="middle">{l}</text>
            ))}
          </g>
        );
      })}
      {L.edges.flatMap((e) => (e.label ? [
        <g key={'w' + e.id} data-word={e.id} class="diagram-word">
          {e.label.lines.map((l, i) => (
            <text key={i} x={fmt(e.label!.x + e.label!.w / 2)} y={fmt(line(FONTS.word, e.label!.y, i))} text-anchor="middle">{l}</text>
          ))}
        </g>,
      ] : []))}
    </svg>
  );
}
