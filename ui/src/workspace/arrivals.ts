// “Same page”, a whiteboard that reacts. What an agent writes shows as it happens, each kind with its own arrival: a
// board settles into its group while its neighbours make room, a drawing builds itself (its nodes in order, then each
// line from its start to its end), a tie draws from the giving end to the receiving one, a badge appears or its count
// ticks, a title writes itself in, a picture appears on a part's card, a removed entry
// leaves. Nothing moves for the person's own writes, nothing moves off screen (there the entry is marked “new”), and
// nothing loops without a cause: every write is one arrival, a burst reads as a sequence, 70 ms apart and done within
// 1.2 s; a place where an agent acts shows the agent's work sign and the light across its surface for as long as it
// acts (live-work.tsx, craft.css).
// Only transform and opacity move; with reduced motion an arrival is its end state with one brief still emphasis.
//
// The director compares what the plane showed after the last render with what it shows now, while an agent's write is
// arriving (the window `ARRIVING` after the page that carried it).
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { PlanPage } from '../../../core/proto/protocol.ts';
import { duration, motionAllowed, token } from '../motion/timing.ts';
import './arrivals.css';

/** The most arrivals one burst moves. */
const MOST = 24;
// The times and the curve, read from draw.css when an arrival starts.
const t = (name: string) => duration('--draw-' + name);
const ease = () => token('--draw-ease');

let lastWrite = -Infinity;
/** The keys an agent's write removed, which leave visibly. */
const removed = new Set<string>();
/** Whether an agent's write is arriving: a text that changes now shows its change. */
export const arriving = (since = -Infinity) => lastWrite >= since && performance.now() < lastWrite + t('arriving');

type Seen = { el: Element; kind: Kind; x: number; y: number; text: string; order: number };
type Kind = 'board' | 'title' | 'node' | 'line' | 'tie' | 'badge' | 'dock' | 'thumb' | 'count';

/** Whether the step from one page to the next carries an agent's write anywhere in the plan, on any canvas: an entry
 *  an agent wrote or changed, a board item an agent placed (a tie, a pin, a picture), a new point, or an entry that
 *  went where an agent is acting. */
export function agentWrote(before: PlanPage, page: PlanPage, acting: (key: string) => boolean = () => false): boolean {
  const was = new Map(before.items.map((i) => [i.element.key, JSON.stringify(i.element)]));
  if (page.items.some((i) => i.element.author?.kind === 'agent' && was.get(i.element.key) !== JSON.stringify(i.element))) return true;
  const items = new Map((before.board ?? []).map((i) => [i.key, JSON.stringify(i.pin)]));
  if ((page.board ?? []).some((i) => i.pin?.agent && !i.pin.placed_by_person && items.get(i.key) !== JSON.stringify(i.pin))) return true;
  // An entry that went counts where an agent is acting (its live mark stands there); the person's own removal is
  // their own action.
  const now = new Set(page.items.map((i) => i.element.key)), board = new Set((page.board ?? []).map((i) => i.key));
  const gone = [...before.items.map((i) => i.element.key).filter((k) => !now.has(k)), ...(before.board ?? []).map((i) => i.key).filter((k) => !board.has(k))]
    .filter(acting);
  for (const k of gone) removed.add(k);
  if (gone.length) return true;
  const points = new Set((before.challenges ?? []).map((p) => p.id));
  return (page.challenges ?? []).some((p) => !points.has(p.id));
}

/** Everything on the plane that can arrive, by a key that stays the same from one render to the next. */
function look(plane: HTMLElement): Map<string, Seen> {
  const seen = new Map<string, Seen>();
  let order = 0;
  const put = (key: string, el: Element, kind: Kind, text = '') => {
    const s = (el as HTMLElement).style;
    seen.set(key, { el, kind, x: parseFloat(s?.left) || 0, y: parseFloat(s?.top) || 0, text, order: order++ });
  };
  for (const el of plane.querySelectorAll<HTMLElement>(':scope > [data-board-key]:not(.arrival-leaving)')) {
    const key = el.dataset.boardKey!;
    put('b:' + key, el, el.classList.contains('canvas-title') ? 'title' : 'board');
    for (const n of el.querySelectorAll<HTMLElement>('.canvas-diagram [data-node]')) put('n:' + key + '/' + n.dataset.node, n, 'node');
    // “Two drawings”: a lane's name and hairline, an option's words and ground arrive as its node does.
    for (const n of el.querySelectorAll<HTMLElement>('.canvas-diagram [data-arrives-with]')) put('n:' + key + '/' + n.dataset.arrivesWith, n, 'node');
    for (const l of el.querySelectorAll<SVGPathElement>('.canvas-diagram path[data-line]')) put('l:' + key + '/' + l.dataset.from + '>' + l.dataset.to, l, 'line');
    for (const b of el.querySelectorAll<HTMLElement>('.canvas-badge')) put('g:' + key + '/' + b.dataset.kind, b, 'badge', b.textContent ?? '');
    for (const t of el.querySelectorAll<HTMLElement>('.glance-thumb')) put('m:' + key + '/' + (t.title || t.dataset.kind), t, 'thumb');
    for (const c of el.querySelectorAll<HTMLElement>('.glance-counts [data-kind], .glance-new')) put('c:' + key + '/' + (c.dataset.kind ?? 'new'), c, 'count', c.textContent ?? '');
  }
  for (const el of plane.querySelectorAll<HTMLElement>('[data-dock-key]')) if (!el.closest('.arrival-leaving')) put('d:' + el.dataset.dockKey, el, 'dock');
  for (const el of plane.querySelectorAll<SVGPathElement>('.board-wires [data-edge] > .wire')) put('t:' + (el.parentElement as HTMLElement).dataset.edge, el, 'tie');
  for (const el of plane.querySelectorAll<HTMLElement>('.canvas-caption .canvas-badge')) put('g:caption/' + el.dataset.kind, el, 'badge', el.textContent ?? '');
  return seen;
}

/** Whether an element shows in the visible part of the board. */
function inView(el: Element, port: DOMRect) {
  const r = el.getBoundingClientRect();
  return r.width + r.height > 0 && r.right > port.left && r.left < port.right && r.bottom > port.top && r.top < port.bottom;
}

/** A line draws itself from its start to its end: its path, sampled, is laid over it in short straight pieces, each
 *  growing from its start in turn (a scale about its first point), and the line shows whole when they are done. */
function draw(path: SVGGeometryElement, delay: number, duration: number): Animation[] {
  const svg = path.ownerSVGElement;
  if (!svg) return [];
  if (!path.getTotalLength()) return [];
  // Its straight runs whole, its elbows and arcs in a few short pieces each, so a line is a dozen pieces or so.
  const pts: { x: number; y: number }[] = [];
  let at = { x: 0, y: 0 };
  for (const [, op, args] of (path.getAttribute('d') ?? '').matchAll(/([MLQC])([^MLQC]*)/g)) {
    const n = (args ?? '').trim().split(/[ ,]+/).map(Number);
    const end = { x: n[n.length - 2]!, y: n[n.length - 1]! };
    if (op === 'M' || op === 'L') pts.push(end);
    else {
      const c = op === 'Q' ? [{ x: n[0]!, y: n[1]! }] : [{ x: n[0]!, y: n[1]! }, { x: n[2]!, y: n[3]! }];
      const steps = Math.max(2, Math.min(8, Math.ceil(Math.hypot(end.x - at.x, end.y - at.y) / 12)));
      for (let k = 1; k <= steps; k++) {
        const u = k / steps, v = 1 - u;
        pts.push(c.length === 1
          ? { x: v * v * at.x + 2 * v * u * c[0]!.x + u * u * end.x, y: v * v * at.y + 2 * v * u * c[0]!.y + u * u * end.y }
          : { x: v * v * v * at.x + 3 * v * v * u * c[0]!.x + 3 * v * u * u * c[1]!.x + u * u * u * end.x, y: v * v * v * at.y + 3 * v * v * u * c[0]!.y + 3 * v * u * u * c[1]!.y + u * u * u * end.y });
      }
    }
    at = end;
  }
  if (pts.length < 2) return [];
  const ns = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(ns, 'g');
  layer.setAttribute('class', 'arrival-draw');
  layer.setAttribute('aria-hidden', 'true');
  const style = getComputedStyle(path);
  const inDiagram = !!path.closest('.canvas-diagram');
  const matrix = path.getAttribute('transform');
  if (matrix) layer.setAttribute('transform', matrix);
  path.parentElement?.appendChild(layer);
  const runs: Animation[] = [];
  let walked = 0;
  const length = pts.slice(1).reduce((s, b, i) => s + Math.hypot(b.x - pts[i]!.x, b.y - pts[i]!.y), 0) || 1;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, len = Math.hypot(b.x - a.x, b.y - a.y);
    const piece = document.createElementNS(ns, 'line');
    // Grow along the segment, keeping its width in the same units as the finished line.
    const direction = Math.atan2(b.y - a.y, b.x - a.x);
    const placement = `translate(${a.x}px, ${a.y}px) rotate(${direction}rad)`;
    piece.setAttribute('x2', String(len));
    piece.setAttribute('stroke', style.stroke);
    piece.setAttribute('stroke-width', style.strokeWidth);
    if (!inDiagram) piece.setAttribute('vector-effect', 'non-scaling-stroke');
    piece.style.transform = placement;
    layer.appendChild(piece);
    runs.push(piece.animate([{ transform: placement + ' scaleX(0)' }, { transform: placement + ' scaleX(1)' }],
      { delay: delay + (walked / length) * duration, duration: Math.max(1, (len / length) * duration), fill: 'backwards', easing: token('--ease-linear') }));
    walked += len;
  }
  // The line itself, its head and its words wait under the pieces and show whole at the end; its port shows from the
  // start, where the line leaves.
  for (const el of path.parentElement?.children ?? []) {
    if (el === layer || el.tagName === 'circle' || el.querySelector('circle')) continue;
    el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay + duration, fill: 'none' });
  }
  void Promise.all(runs.map((r) => r.finished)).catch(() => {}).finally(() => layer.remove());
  return runs;
}

const activeArrivals = new WeakMap<HTMLElement, number>();
function trackPlane(plane: HTMLElement | null, done: Promise<unknown>) {
  if (!plane) return;
  const n = (activeArrivals.get(plane) ?? 0) + 1;
  activeArrivals.set(plane, n);
  plane.dataset.arrivalsState = 'arriving';
  void done.finally(() => {
    const left = Math.max(0, (activeArrivals.get(plane) ?? 1) - 1);
    activeArrivals.set(plane, left);
    if (left === 0) plane.dataset.arrivalsState = 'settled';
  });
}

function trackElement(el: Element, plane: HTMLElement | null, anims: Animation[]) {
  if (!anims.length) return;
  el.setAttribute('data-arrival-state', 'arriving');
  const done = Promise.all(anims.map((a) => a.finished)).catch(() => {}).finally(() => {
    if (el.getAttribute('data-arrival-state') === 'arriving') el.setAttribute('data-arrival-state', 'settled');
  });
  trackPlane(plane, done);
}

/** The arrivals of one render, run as a burst: on screen only, in order, --draw-stagger apart, done within --draw-burst. */
function play(list: { el: Element; run: (delay: number) => Animation[]; length: number }[], plane: HTMLElement | null) {
  if (!list.length) return;
  // A burst of more than this reads as one change: the first ones arrive in order, the rest stand at once, marked new.
  list = list.slice(0, MOST);
  const longest = Math.max(...list.map((a) => a.length));
  const step = list.length > 1 ? Math.min(t('stagger'), Math.max(0, t('burst') - longest) / (list.length - 1)) : 0;
  list.forEach((a, i) => trackElement(a.el, plane, a.run(i * step)));
}

/** Marks an element as arrived for a moment without moving it: the end state with one still emphasis. */
function still(el: Element, plane: HTMLElement | null): Animation[] {
  el.setAttribute('data-arrived', '');
  el.setAttribute('data-arrival-state', 'arriving');
  const done = new Promise<void>((resolve) => {
    window.setTimeout(() => {
      el.removeAttribute('data-arrived');
      if (el.getAttribute('data-arrival-state') === 'arriving') el.setAttribute('data-arrival-state', 'settled');
      resolve();
    }, t('still'));
  });
  trackPlane(plane, done);
  return [];
}

/** The arrivals of agents' writes on the board whose plane is `plane`. `scope` resets the comparison when the person
 *  goes into a part or out of it, so a new canvas never arrives as a whole. */
export function useArrivals(page: PlanPage, plane: { current: HTMLElement | null }, port: { current: HTMLElement | null }, scope: string | undefined,
  live: Map<string, unknown>) {
  const before = useRef<Map<string, Seen> | undefined>(undefined);
  const shown = useRef(page);
  const where = useRef(scope);
  // Read while the board renders, before what it shows renders, so that a sentence that changes knows it arrives.
  if (shown.current !== page) {
    if (agentWrote(shown.current, page, (k) => live.has('board:' + k) || live.has(k))) lastWrite = performance.now();
    shown.current = page;
  }
  // A removed entry leaves visibly: its last face stays where it stood and fades.
  useLayoutEffect(() => {
    const el = plane.current;
    if (!el) return;
    const watch = new MutationObserver((records) => {
      if (!arriving()) return;
      const view = port.current?.getBoundingClientRect();
      for (const r of records) for (const gone of r.removedNodes) {
        if (!(gone instanceof HTMLElement) || !gone.dataset.boardKey || !removed.has(gone.dataset.boardKey) || gone.classList.contains('arrival-leaving')) continue;
        removed.delete(gone.dataset.boardKey);
        if (!view || !motionAllowed()) continue;
        gone.classList.add('arrival-leaving');
        gone.setAttribute('aria-hidden', 'true');
        gone.inert = true;
        el.appendChild(gone);
        if (!inView(gone, view)) { gone.remove(); continue; }
        gone.setAttribute('data-arrival-state', 'leaving');
        const leave = gone.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(0.97)' }], { duration: t('leave'), easing: token('--ease-fold'), fill: 'forwards' });
        trackPlane(el, leave.finished.catch(() => {}).finally(() => gone.remove()));
      }
    });
    watch.observe(el, { childList: true });
    return () => watch.disconnect();
  }, [plane.current]);
  useLayoutEffect(() => {
    const el = plane.current, view = port.current?.getBoundingClientRect();
    if (!el || !view) return;
    const now = look(el);
    const was = where.current === scope ? before.current : undefined;
    before.current = now;
    where.current = scope;
    if (!was || !arriving()) return;
    const moving = motionAllowed();
    const list: { el: Element; run: (delay: number) => Animation[]; length: number; rank: number; order: number }[] = [];
    const add = (s: Seen, rank: number, length: number, run: (delay: number) => Animation[]) => {
      if (!inView(s.el, view)) return;
      list.push({ el: s.el, rank, order: s.order, length, run: moving ? run : () => still(s.el, el) });
    };
    const wordStep = t('word-step'), wordCap = t('word-cap');
    for (const [key, s] of now) {
      const old = was.get(key);
      if (!old) {
        if (s.kind === 'board') {
          add(s, 0, t('settle'), (delay) => [s.el.animate([{ opacity: 0, transform: 'translateY(10px) scale(0.98)' }, { opacity: 1, transform: 'none' }], { delay, duration: t('settle'), easing: ease(), fill: 'backwards' })]);
        } else if (s.kind === 'title') {
          const words = [...s.el.querySelectorAll('.canvas-title-sentence > span')];
          add(s, 0, t('settle') + words.length * wordStep, (delay) => words.map((w, i) => w.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { delay: delay + Math.min(i * wordStep, wordCap), duration: t('word-in'), easing: ease(), fill: 'backwards' })));
        } else if (s.kind === 'node' || s.kind === 'dock' || s.kind === 'thumb') {
          add(s, s.kind === 'node' ? 1 : 3, t('appear'), (delay) => [s.el.animate([{ opacity: 0, transform: s.kind === 'dock' ? 'translateY(-4px)' : 'scale(0.92)' }, { opacity: 1, transform: 'none' }], { delay, duration: t('appear'), easing: ease(), fill: 'backwards' })]);
        } else if (s.kind === 'line' || s.kind === 'tie') {
          add(s, 2, t('stroke-in'), (delay) => draw(s.el as SVGGeometryElement, delay, t('stroke-in')));
        } else if (s.kind === 'badge') {
          add(s, 3, t('tick'), (delay) => [s.el.animate([{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'scale(1.12)', offset: 0.6 }, { opacity: 1, transform: 'none' }], { delay, duration: t('tick'), easing: ease(), fill: 'backwards' })]);
        }
        continue;
      }
      if ((s.kind === 'badge' || s.kind === 'count') && old.text !== s.text) {
        // A count ticks: the new number arrives from below, the badge takes one short emphasis.
        const number = s.el.querySelector('.canvas-badge-count') ?? s.el;
        add(s, 3, t('tick'), (delay) => {
          const anims = [number.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { delay, duration: t('tick'), easing: ease(), fill: 'backwards' })];
          if (s.kind === 'badge') anims.push(s.el.animate([{ transform: 'none' }, { transform: 'scale(1.12)' }, { transform: 'none' }], { delay, duration: t('tick'), easing: ease() }));
          return anims;
        });
      }
      // A neighbour makes room: it slides from where it stood to its new place.
      if ((s.kind === 'board' || s.kind === 'title') && (old.x !== s.x || old.y !== s.y) && old.el === s.el) {
        const dx = old.x - s.x, dy = old.y - s.y;
        if (moving && inView(s.el, view)) trackElement(s.el, el, [s.el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: t('settle'), easing: ease() })]);
      }
    }
    list.sort((a, b) => a.rank - b.rank || a.order - b.order);
    play(list, el);
  });
}
