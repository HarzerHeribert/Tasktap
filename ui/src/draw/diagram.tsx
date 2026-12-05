// “Same page”, 3.3: a flow, states or an architecture board as the app draws it, from the structure the service gives
// (`CanvasBoard.drawing`). Text is measured once the page's fonts have loaded, in the face and the type roles it is
// drawn in; colours are the app's own (board.css). Each diagram carries a title and one sentence per line for a screen
// reader. A node the person drags stays where it was put (a pin), the others keep where they stood, and the layout the
// board showed last is kept with it, so that one more thing moves the rest as little as possible. Both are kept on
// this device.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { CanvasBoard, Taken } from '../../../core/proto/protocol.ts';
import { groundPitch, snapPoint, type Box } from '../workspace/part-canvas.ts';
import { landAt, LandingPlace } from '../workspace/board-hands.tsx';
import { Drawing } from '../drawings/index.tsx';
import { BrandMark, Glyph } from '../ui.tsx';
import { flatten, fmt, mapSegs, toD, trimEnd } from './geom.ts';
import { NUM_GAP } from './flow.ts';
import { duration, motionAllowed, token } from '../motion/timing.ts';
import './draw.css';
import { layoutModel } from './layout.ts';
import type { Kind, LaidEdge, LayoutResult, Measure, Model, Previous, Seg } from './model.ts';
import { canvasMeasure, FONTS, setFonts, type Fonts } from './text.ts';

type XY = { x: number; y: number };

/** The kind of drawing a board of a part's canvas holds. */
const kindOf = (board: CanvasBoard): Kind =>
  board.kind === 'states' || board.kind === 'flow' || board.kind === 'lanes' || board.kind === 'choice' ? board.kind : 'architecture';

/** “Two drawings”: what an option taken stands on, in the words under it: the person's words or the proof of the rule
 *  it became, or that the assumption it became binds no one. */
export function groundWords(taken: Taken): string {
  if (taken.kind === 'assumption') return 'An assumption: it binds no one';
  const g = taken.ground;
  if (g?.kind === 'said') return 'You said “' + g.words + '”';
  if (g?.kind === 'because') return 'Proven by ' + g.evidence;
  return taken.binds ? 'Your own rule' : 'No ground: it binds no one';
}

/** The diagram's input from a board of a part's canvas. */
export function modelOf(board: CanvasBoard, pins: Record<string, XY> = {}): Model {
  const d = board.drawing ?? { nodes: [], edges: [] };
  const kind = kindOf(board);
  const groups = [...new Set(d.nodes.flatMap((n) => (n.group ? [n.group] : [])))];
  const keys = new Set(d.nodes.map((n) => n.key));
  return {
    kind,
    title: board.name,
    nodes: d.nodes.map((n, idx) => ({
      id: n.key, idx, name: n.name,
      ...((kind === 'flow' || kind === 'lanes') && n.says ? { note: n.says } : {}),
      ...(n.role === 'subject' ? { subject: true } : {}),
      ...(n.group ? { group: 'g' + groups.indexOf(n.group) } : {}),
      ...(pins[n.key] ? { pin: pins[n.key] } : {}),
      ...(n.lane != null ? { lane: n.lane } : {}), ...(n.column != null ? { column: n.column } : {}),
      ...(kind === 'choice' && n.role === 'entry' ? { question: true } : {}),
      ...(kind === 'choice' && n.role === 'option' && n.says ? { caption: n.says } : {}),
      ...(n.taken ? { taken: n.taken.kind, ground: groundWords(n.taken) } : {}),
    })),
    edges: d.edges.filter((e) => keys.has(e.from) && keys.has(e.to))
      .map((e, idx) => ({ id: 'e' + idx, idx, from: e.from, to: e.to, words: e.says, dashed: e.kind === 'refers-to' })),
    groups: groups.map((name, idx) => ({ id: 'g' + idx, idx, name })),
    ...(d.lanes?.length ? { lanes: d.lanes.map((l) => ({ name: l.name, actor: l.actor, ...(l.agent ? { agent: l.agent } : {}) })) } : {}),
  };
}

/** One sentence per line of the diagram, then one per thing no line reaches. */
export function sentences(model: Model): string[] {
  const name = new Map(model.nodes.map((n) => [n.id, n.name]));
  if (model.kind === 'choice') {
    return model.nodes.filter((n) => !n.question).map((n) => (n.taken ? 'Taken: ' + n.name + (n.ground ? '; ' + n.ground : '') : 'Weighed: ' + n.name + (n.caption ? '; ' + n.caption : '')) + '.');
  }
  const who = new Map(model.nodes.map((n) => [n.id, n.lane != null ? (model.lanes?.[n.lane]?.name ?? '') + ': ' : '']));
  const lines = model.edges.map((e) => {
    const a = name.get(e.from)!, b = name.get(e.to)!;
    if (model.kind === 'lanes') return who.get(e.from) + a + ', then ' + who.get(e.to) + b + (e.words ? ' (' + e.words + ')' : '') + '.';
    if (model.kind === 'states') return a + ' becomes ' + b + (e.words ? ' when ' + e.words : '') + '.';
    if (model.kind === 'flow') return a + ', then ' + b + (e.words ? ' (' + e.words + ')' : '') + '.';
    return a + ' ' + (e.words || 'connects to') + ' ' + b + '.';
  });
  const alone = model.nodes.filter((n) => !model.edges.some((e) => e.from === n.id || e.to === n.id)).map((n) => n.name + '.');
  return [...lines, ...alone];
}

// The type roles of the four kinds of text, as the page computes them at its text size.
const ROLES: Record<keyof Fonts, string> = { node: 'small', subject: 'title', step: 'label', word: 'small', group: 'small' };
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
const storeKey = (project: string, board: string) => 'align52.diagram.' + project + '.' + board;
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
  if (board.refused) return { model: modelOf(board), result: { refused: board.refused } as LayoutResult, pin: () => {}, measure: undefined };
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

/** What a played flow shows: the steps lit so far in order, and the one in play. */
export type Played = { visited: string[]; at?: string };

/** The line's states: the path a played flow took, or the lines of the chosen node, are active; the rest of a played
 *  flow is quiet. The line into the step in play stays plain while the comet carries the light along it. */
function lineState(e: { from: string; to: string }, played: Played | undefined, chosen: string | undefined): 'active' | 'quiet' | undefined {
  if (played) {
    const path = played.at ? [...played.visited, played.at] : played.visited;
    for (let i = 1; i < path.length; i++) if (path[i - 1] === e.from && path[i] === e.to) return path[i] === played.at ? undefined : 'active';
    return 'quiet';
  }
  if (chosen) return e.from === chosen || e.to === chosen ? 'active' : undefined;
  return undefined;
}

/** Keep a lifted node's attached ends, arrowheads and words with the hand. The other end stays
 *  anchored. The layout engine chooses the permanent route when the node lands. */
function liftedEdge(edge: LaidEdge, drag: { node: string; dx: number; dy: number }): LaidEdge {
  const from = edge.from === drag.node, to = edge.to === drag.node;
  if (!from && !to) return edge;
  const start = edge.segs[0]!, end = edge.segs[edge.segs.length - 1]!;
  const shift = (x: number, y: number) => {
    const a = Math.hypot(x - start.x, y - start.y), b = Math.hypot(x - end.x, y - end.y);
    const weight = from && to ? 1 : (from ? b : a) / (a + b || 1);
    return { x: x + weight * drag.dx, y: y + weight * drag.dy };
  };
  return {
    ...edge,
    segs: mapSegs(edge.segs, shift),
    head: to ? edge.head.map(p => ({ x: p.x + drag.dx, y: p.y + drag.dy })) : edge.head,
    label: edge.label && { ...edge.label, ...shift(edge.label.x, edge.label.y) },
  };
}

/** A path's points, every few pixels, for the comet that runs along an arrow. */
function pathPoints(segs: Seg[]): { x: number; y: number }[] {
  // A straight run flattens to its two ends: it is cut into even steps, so that the comet shows all along it.
  const pts = flatten(segs, 8), out = pts.slice(0, 1);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6));
    for (let j = 1; j <= n; j++) out.push({ x: a.x + ((b.x - a.x) * j) / n, y: a.y + ((b.y - a.y) * j) / n });
  }
  return out;
}

/** A board's drawing: states, an architecture or a flow. `movable`: the person can drag its nodes and choose one (the
 *  board is selected); `played`: a flow being played or played to its end. */
export function Diagram({ project, board, movable = false, played, chosen: pointed }: {
  project: string; board: CanvasBoard; movable?: boolean; played?: Played; chosen?: string;
}) {
  const ready = useFontsReady();
  const id = useId();
  const { model, result, pin, measure } = useDiagram(project, board, ready);
  const [drag, setDrag] = useState<{ node: string; dx: number; dy: number; target: Box; radius: string; released?: boolean }>();
  const gesture = useRef<AbortController | null>(null);
  useEffect(() => () => gesture.current?.abort(), []);
  const [picked, pick] = useState<string>();
  const comet = useRef<SVGRectElement>(null);
  const before = useRef<string | undefined>(undefined);
  const laid = result && 'laid' in result ? result.laid : undefined;
  // The comet: when the step in play moves on, a short light runs along the arrow between the two, once, its head in
  // front and turned the way the arrow runs at each point.
  useLayoutEffect(() => {
    const was = before.current;
    before.current = played?.at;
    const el = comet.current;
    if (!el || !laid || !played?.at || !was || was === played.at || !motionAllowed() || !onScreen(el)) return;
    const e = laid.edges.find((x) => x.from === was && x.to === played.at);
    if (!e) return;
    const pts = pathPoints(e.segs);
    const turn = (i: number) => {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, Math.max(1, i))]!;
      return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    };
    const run = el.animate(pts.map((p, i) => ({ transform: 'translate(' + fmt(p.x) + 'px,' + fmt(p.y) + 'px) rotate(' + fmt(turn(i)) + 'deg)', opacity: i === 0 || i === pts.length - 1 ? 0 : 1 })),
      { duration: duration('--draw-comet'), easing: token('--ease-linear') });
    return () => run.cancel();
  }, [played?.at, laid]);
  if (result && 'refused' in result) return <p class="canvas-diagram-refused">{result.refused}</p>;
  if (!result || !measure) return <div class="canvas-diagram-wait" aria-busy="true" />;
  const L = result.laid;
  const words = sentences(model);
  // A pointer to the board itself chooses none of its nodes (a choice's question is keyed as its board).
  const chosen = played ? undefined : picked ?? (pointed === board.key ? undefined : pointed);
  const fixed = L.kind === 'lanes' || L.kind === 'choice';
  const press = (node: string) => (e: MouseEvent) => {
    if (!movable || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    // WebKit can deliver just mousedown on the first press after the parent board's native drop.
    if (e.type === 'mousedown' && gesture.current && !gesture.current.signal.aborted) return;
    const owns = (p: PointerEvent) => e instanceof PointerEvent ? p.pointerId === e.pointerId : p.pointerType === 'mouse';
    const el = e.currentTarget as HTMLElement;
    const figure = el.closest('.canvas-diagram')!.getBoundingClientRect();
    const boardPort = el.closest('.project-board')!;
    const scale = figure.width / Math.ceil(L.width);
    const plane = el.closest('.board-plane')!.getBoundingClientRect();
    const pitch = groundPitch(boardPort, scale);
    const n = L.nodes.find(n => n.id === node)!;
    const radius = getComputedStyle(el).borderRadius;
    const start = { x: e.clientX, y: e.clientY };
    const x = n.x - n.w / 2, y = n.y - n.h / 2;
    const ground = { x: (figure.x - plane.x) / scale + x, y: (figure.y - plane.y) / scale + y };
    gesture.current?.abort();
    const controller = gesture.current = new AbortController();
    const { signal } = controller;
    let moved = false;
    let snapped: XY | undefined, target: Box, pins: Record<string, XY>;
    const move = (m: PointerEvent) => {
      if (!owns(m) || fixed) return;
      const dx = (m.clientX - start.x) / scale, dy = (m.clientY - start.y) / scale;
      if (!moved && Math.hypot(dx, dy) * scale < 3) return;
      moved = true;
      const at = snapPoint({x: ground.x + dx, y: ground.y + dy}, pitch);
      if (snapped?.x !== at.x || snapped.y !== at.y) {
        snapped = at;
        pins = Object.fromEntries(L.nodes.map(i => [i.id, { x: i.x - L.offset.x + (i === n ? at.x - ground.x : 0),
          y: i.y - L.offset.y + (i === n ? at.y - ground.y : 0) }]));
        // Routing changes the extent of some diagrams. Preview the same origin that the saved drawing will use.
        const next = laidOut(modelOf(board, pins), pageMeasure(), result.previous);
        const placed = 'laid' in next && next.laid.nodes.find(i => i.id === node);
        target = { x: placed ? placed.x - n.w/2 : x + at.x - ground.x, y: placed ? placed.y - n.h/2 : y + at.y - ground.y, w: n.w, h: n.h };
      }
      setDrag({node, dx, dy, target, radius});
    };
    const cancel = () => { controller.abort(); setDrag(undefined); };
    const up = (u: PointerEvent) => {
      if (!owns(u)) return;
      move(u);
      controller.abort();
      if (!moved) return pick(was => was === node ? undefined : node);
      landAt(el, target);
      pin(pins);
      setDrag({node, dx: 0, dy: 0, target, radius, released: true});
      window.setTimeout(() => setDrag(was => was?.released && was.target === target ? undefined : was), 160);
    };
    window.addEventListener('pointermove', move, {signal});
    window.addEventListener('pointerup', up, {signal});
    window.addEventListener('pointercancel', cancel, {signal});
    window.addEventListener('blur', cancel, {signal});
    window.addEventListener('keydown', k => {
      if (k.key === 'Escape') { k.preventDefault(); cancel(); }
    }, {capture: true, signal});
  };
  const role = new Map((board.drawing?.nodes ?? []).map((n) => [n.key, n.role]));
  const W = Math.ceil(L.width), H = Math.ceil(L.height);
  // “Two drawings”: the line into the option taken is the active one, drawn over the trunk it shares with the others;
  // a drawing wider than its widest width is shown smaller as a whole.
  const taken = new Set(L.nodes.filter((n) => n.taken).map((n) => n.id));
  const fit = L.fit && L.fit < 1 ? L.fit : 1;
  const done = new Set(played?.visited ?? []);
  const stateOf = (n: string) => (played?.at === n ? 'current' : done.has(n) ? 'done' : chosen === n ? 'chosen' : undefined);
  // One port where lines leave a node, drawn once however many lines leave there. “Craft”: states, a flow and an
  // architecture are joined by plain arrows, without ports.
  const edges = drag && !drag.released ? L.edges.map(e => liftedEdge(e, drag)) : L.edges;
  const ports = new Map<string, { x: number; y: number; state?: string }>();
  const plain = L.kind === 'states' || L.kind === 'flow' || L.kind === 'architecture';
  if (!plain) for (const e of edges) {
    const s = e.segs[0]!, k = fmt(s.x) + ',' + fmt(s.y), state = lineState(e, played, chosen) ?? (taken.has(e.to) ? 'active' : undefined);
    const was = ports.get(k);
    if (!was || state === 'active') ports.set(k, { x: s.x, y: s.y, state: state ?? was?.state });
  }
  const drawn = (
    <>
      {L.lanes && (
        <svg class="diagram-lanes" viewBox={'0 0 ' + W + ' ' + H} width={W} height={H} aria-hidden="true">
          {[...L.lanes.map((l) => l.top), (L.lanes.at(-1)?.top ?? 0) + (L.lanes.at(-1)?.h ?? 0)].map((y, i) => (
            <line key={i} data-lane-line={i} data-arrives-with={'lane-line:' + i} x1="0" x2={W} y1={fmt(y)} y2={fmt(y)} />
          ))}
        </svg>
      )}
      {L.lanes?.map((l, i) => (
        <div key={'lane' + i} class="diagram-lane" data-lane={i} data-actor={l.actor} data-arrives-with={'lane:' + l.name}
          style={{ left: fmt(l.label.x) + 'px', top: fmt(l.label.y) + 'px', height: fmt(l.label.h) + 'px' }}>
          {l.actor === 'agent' && l.agent && <span class="diagram-lane-mark"><Glyph agent={l.agent} size={14} /></span>}
          {l.actor === 'app' && <span class="diagram-lane-mark" data-app=""><BrandMark size={14} /></span>}
          <span class="diagram-lane-name">{l.name}</span>
        </div>
      ))}
      {L.groups.map((g) => (
        <div key={g.id} class="diagram-group" data-group={g.id} data-members={model.nodes.filter((n) => n.group === g.id).map((n) => n.id).join(' ')}
          style={{ left: fmt(g.x) + 'px', top: fmt(g.y) + 'px', width: fmt(g.w) + 'px', height: fmt(g.h) + 'px' }}>
          <span class="diagram-group-name" data-group-name={g.id} style={{ left: fmt(g.nameX - g.x) + 'px' }}>{g.name}</span>
        </div>
      ))}
      <svg class="diagram-wires" viewBox={'0 0 ' + W + ' ' + H} width={W} height={H} aria-hidden="true">
        {(taken.size ? [...edges].sort((a, b) => Number(taken.has(a.to)) - Number(taken.has(b.to))) : edges).map((e) => (
          <g key={e.id} class="diagram-line" data-state={lineState(e, played, chosen) ?? (taken.has(e.to) ? 'active' : undefined)}>
            <path data-line={e.id} data-from={e.from} data-to={e.to} d={toD(trimEnd(e.segs, 3))} stroke-dasharray={e.dashed ? '4 4' : undefined} />
            <path class="diagram-head" data-line-head={e.id} d={'M' + e.head.map((p) => fmt(p.x) + ' ' + fmt(p.y)).join('L') + 'Z'} />
          </g>
        ))}
      </svg>
      {drag && <LandingPlace item={drag.node} box={drag.target} radius={drag.radius} released={drag.released} />}
      {L.nodes.map((n) => {
        const moving = drag?.node === n.id;
        const state = stateOf(n.id);
        return (
          <div key={n.id} data-node={n.id} data-role={role.get(n.id)} data-pinned={n.pinned || undefined} data-start={n.start || undefined} data-state={state}
            data-num={n.num} data-follows={(state === 'current' && done.size > 0) || undefined}
            data-taken={n.taken} data-question={n.question || undefined}
            class={'diagram-node' + (movable && !fixed ? ' movable' : '')}
            data-hand={moving ? drag.released ? 'landing' : 'lifted' : undefined}
            style={{ left: fmt(n.x - n.w / 2 + (moving ? drag.dx : 0)) + 'px', top: fmt(n.y - n.h / 2 + (moving ? drag.dy : 0)) + 'px',
              width: fmt(n.w) + 'px', height: fmt(n.h) + 'px' }}
            onPointerDown={press(n.id)} onMouseDown={press(n.id)}>
            {n.num ? <>
              <span class="diagram-num" style={{ width: fmt((n.lead ?? 0) - NUM_GAP) + 'px' }}>{n.num}</span>
              <span class="diagram-lines">
                {n.lines.map((l, i) => <span key={i} class="diagram-text">{l}</span>)}
                {n.note && <span class="diagram-note">{n.note}</span>}
              </span>
            </> : <>
              {n.lines.map((l, i) => <span key={i} class="diagram-text">{l}</span>)}
              {n.note && <span class="diagram-note">{n.note}</span>}
            </>}
            {state === 'current' && <span key={'sweep' + n.id} class="diagram-sweep" aria-hidden="true" />}
            {state === 'done' && <svg class="diagram-tick" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 5.2l2.3 2.3L8.5 2.6" /></svg>}
            {n.taken && <span class="diagram-taken-glyph" aria-hidden="true">{n.taken === 'rule' ? <Drawing name="decision" />
              : <svg viewBox="0 0 24 24"><path d="M5 12.5l4 4 10-10" stroke-dasharray="2.5 3" /></svg>}</span>}
          </div>
        );
      })}
      <svg class="diagram-ports" viewBox={'0 0 ' + W + ' ' + H} width={W} height={H} aria-hidden="true">
        {[...ports.values()].map((p) => <circle key={fmt(p.x) + ',' + fmt(p.y)} data-port="" data-state={p.state} cx={fmt(p.x)} cy={fmt(p.y)} r="3.25" />)}
        <defs><linearGradient id={id + 'c'} class="diagram-comet-light" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity="0" /><stop offset="1" stop-color="currentColor" /></linearGradient></defs>
        <rect ref={comet} class="diagram-comet" x="-12" y="-1" width="12" height="2" rx="1" fill={'url(#' + id + 'c)'} />
      </svg>
      {edges.flatMap((e) => (e.label ? [
        <div key={'w' + e.id} data-word={e.id} class="diagram-word"
          style={{ left: fmt(e.label.x) + 'px', top: fmt(e.label.y) + 'px', width: fmt(e.label.w) + 'px' }}>
          {e.label.lines.map((l, i) => <span key={i}>{l}</span>)}
        </div>,
      ] : []))}
      {L.nodes.flatMap((n) =>
        ([['caption', n.caption], ['ground', n.ground]] as const).flatMap(([tag, l]) => (l ? [
          <div key={tag + n.id} class={'diagram-' + tag} data-of={n.id} data-arrives-with={n.id + '#' + tag}
            style={{ left: fmt(l.x) + 'px', top: fmt(l.y) + 'px', width: fmt(l.w) + 'px' }}>
            {l.lines.map((line, i) => <span key={i}>{line}</span>)}
          </div>,
        ] : [])))}
    </>
  );
  return (
    <figure class="canvas-diagram" data-kind={L.kind} data-chosen={chosen ? '' : undefined} data-played={played ? '' : undefined} data-fit={fit < 1 ? fit.toFixed(3) : undefined}
      role="img" aria-labelledby={id + 't'} aria-describedby={id + 'd'} style={{ width: fmt(W * fit) + 'px', height: fmt(H * fit) + 'px' }}>
      <span id={id + 't'} hidden>{board.name}</span>
      <span id={id + 'd'} hidden>{words.join('\n')}</span>
      {fit < 1 ? <div class="diagram-fit" style={{ width: W + 'px', height: H + 'px', transform: 'scale(' + fit + ')' }}>{drawn}</div> : drawn}
    </figure>
  );
}

/** Whether an element shows in the visible part of its board. */
function onScreen(el: Element) {
  const r = el.closest('.canvas-diagram')?.getBoundingClientRect();
  const port = el.closest('.project-board')?.getBoundingClientRect();
  if (!r || !port) return false;
  return r.right > port.left && r.left < port.right && r.bottom > port.top && r.top < port.bottom;
}
