// From a diagram model to a finished layout: measure, lay out several ways, keep the best.
import { FONTS, wrap } from './text.ts';
import { layered } from './layered.ts';
import { ring } from './ring.ts';
import { compound } from './compound.ts';
import { flowCards, rows } from './flow.ts';
import { placeLabels } from './labels.ts';
import { rerouteAll } from './route.ts';
import { layoutLanes } from './lanes.ts';
import { layoutChoice } from './choice.ts';
import { flatten, boxOf, inflate, overlaps, segHitsRect, segsCross, insideShape, mapSegs, endDir } from './geom.ts';
import type {
  Candidate, Dir, Family, Laid, LaidEdge, LaidGroup, LaidNode, Layout, LayoutOptions, LayoutResult, Limits, Measure, Meta, Model,
  PEdge, PNode, Prepared, Previous, Pt, Quality, Rect, Style, Tried, Uniform,
} from './model.ts';

export const LIMITS: Limits = { maxWidth: 640, maxHeight: 520, maxNodes: 24, maxEdges: 40 };

// “Same page”, the drawings: one line everywhere, 1.5 px wide, its head a filled triangle 8 px long and 7 px wide.
export const STROKE = 1.5;
export const HEAD = 8;
export const HEAD_HALF = 3.5;
/** The radius of a rounded elbow. */
export const ELBOW = 10;

const NO_GROUP = '\u0000none';

/** Sizes for every node, word and group, measured in the page's own text. */
export function prepare(model: Model, measure: Measure): Prepared {
  const states = model.kind === 'states';
  const bandOf = new Map<string, number>();
  const order: string[] = [];
  for (const n of model.nodes) { const k = n.group ?? NO_GROUP; if (!bandOf.has(k)) { bandOf.set(k, order.length); order.push(k); } }
  const flow = model.kind === 'flow';
  const nodes = model.nodes.map((n): PNode => {
    const f = n.subject ? FONTS.subject : FONTS.node;
    let t = wrap(n.name, f, 180, measure);
    if (t.lines.length > 3) t = wrap(n.name, f, 260, measure);
    const pad = 18;
    const one = t.lines.length === 1;
    const h = (one ? 36 : t.lines.length * f.lh + 20) + (n.subject ? 8 : 0);
    const w = Math.max(states ? 88 : n.subject ? 96 : model.kind === 'flow' ? 96 : 116, Math.ceil(t.width) + 2 * pad + 2);
    // “States against a flow”: a state is a condition of one thing, not a step: a round form, its ends half its height.
    const rx = states ? h / 2 : 8;
    const p: PNode = { id: n.id, idx: n.idx, name: n.name, lines: t.lines, w, h, rx, subject: !!n.subject, band: bandOf.get(n.group ?? NO_GROUP)! };
    if (n.group !== undefined) p.group = n.group;
    if (n.pin) p.pin = n.pin;
    return p;
  });
  // Two lines the same way between the same two nodes become one line with both words stacked.
  const merged = new Map<string, { id: string; from: string; to: string; dashed: boolean; all: string[] }>();
  for (const e of model.edges) {
    const k = e.from + '>' + e.to;
    let m = merged.get(k);
    if (!m) { m = { id: e.id, from: e.from, to: e.to, dashed: e.dashed, all: [] }; merged.set(k, m); }
    if (e.words) m.all.push(e.words);
  }
  const edges = [...merged.values()].map((e, i): PEdge => {
    let label: PEdge['label'] = null;
    if (e.all.length) {
      const ts = e.all.map((w) => wrap(w, FONTS.word, 150, measure));
      const lines = ts.flatMap((t) => t.lines);
      label = { w: Math.ceil(Math.max(...ts.map((t) => t.width))) + 2, h: lines.length * FONTS.word.lh, lines };
    }
    return { id: e.id, idx: i, from: e.from, to: e.to, label, dashed: e.dashed };
  });
  const groups = model.groups.map((g) => ({ id: g.id, name: g.name, band: bandOf.get(g.id)!, labelW: Math.ceil(measure(g.name, FONTS.group)) }));
  if (flow) flowCards(nodes, new Map(model.nodes.flatMap((n) => (n.note ? [[n.id, n.note] as [string, string]] : []))), FONTS.step, FONTS.word, measure);
  return { kind: model.kind, nodes, edges, groups };
}

/** The hub of a star (all its lines one way) gets half its neighbours on the other side. */
function hubFlips(G: Prepared): string[] {
  if (G.kind !== 'architecture') return [];
  const deg = (id: string): PEdge[] => G.edges.filter((e) => e.from === id || e.to === id);
  let hub: PNode | undefined = G.nodes.find((n) => n.subject);
  if (!hub) {
    const most = [...G.nodes].sort((a, b) => deg(b.id).length - deg(a.id).length || a.idx - b.idx)[0];
    if (most && deg(most.id).length >= 5) hub = most;
  }
  if (!hub) return [];
  const h = hub;
  const es = deg(h.id).filter((e) => e.from !== e.to);
  const outs = es.filter((e) => e.from === h.id), ins = es.filter((e) => e.to === h.id);
  if (es.length < 4 || (outs.length && ins.length)) return [];
  const list = outs.length ? outs : ins;
  const other = (e: PEdge): string => (e.from === h.id ? e.to : e.from);
  const loose = list.filter((e) => deg(other(e)).length === 1);
  return loose.slice(0, Math.floor(list.length / 2)).map((e) => e.id);
}

function candidates(G: Prepared, opts: Limits & { statesLines?: 'arcs' | 'elbows' }): Candidate[] {
  const k = G.kind;
  const c: Candidate[] = [];
  const flips = hubFlips(G);
  const bands = G.groups.length > 0;
  if (k === 'states') {
    // “Same page”, the drawings: drawn both ways on the samples, a small cycle reads best as arcs round a ring, and
    // every other states diagram as the drawings' one orthogonal line with rounded elbows (docs/build/same-page.md,
    // “Drawings and live arrivals”). `statesLines: 'arcs'` draws the layers with arcs as before, for that comparison.
    const style = opts.statesLines === 'arcs' ? 'curved' : 'orthogonal';
    c.push({ family: 'layered', dir: 'LR', style }, { family: 'layered', dir: 'TB', style });
    if (opts.statesLines !== 'elbows') for (const rowGap of [84, 108, 136]) c.push({ family: 'ring', rowGap });
  } else if (k === 'architecture') {
    c.push({ family: 'layered', dir: 'LR', style: 'orthogonal', flip: flips, bands, uniform: 'rank' }, { family: 'layered', dir: 'TB', style: 'orthogonal', flip: flips, bands, uniform: 'rank' });
    if (!bands) c.push({ family: 'layered', dir: 'LR', style: 'curved', flip: flips, uniform: 'rank' }, { family: 'layered', dir: 'TB', style: 'curved', flip: flips, uniform: 'rank' });
    if (bands) for (const [dir, inner] of [['LR', 'TB'], ['TB', 'LR'], ['LR', 'LR'], ['TB', 'TB']] as [Dir, Dir][]) c.push({ family: 'compound', dir, inner, style: 'orthogonal', uniform: 'rank' });
  } else {
    // A flow is one row of equal cards, wrapped above ten (flow.ts).
    c.push({ family: 'rows', style: 'orthogonal' });
  }
  return c;
}

function run(G: Prepared, cand: Candidate, seed: Map<string, number> | null, prevLayers: Map<string, number> | null): Layout | null {
  if (cand.family === 'rows') return rows(G);
  if (cand.family === 'ring') return ring(G, { rowGap: cand.rowGap ?? 0 });
  if (cand.family === 'compound') return compound(G, { dir: cand.dir ?? 'LR', inner: cand.inner ?? 'TB', style: cand.style ?? 'orthogonal', uniform: cand.uniform });
  return layered(G, { dir: cand.dir, style: cand.style, uniform: cand.uniform, flip: cand.flip, bands: cand.bands, wrap: cand.wrap, seed, prevLayers });
}

/** Arrow heads: three points per line, the tip at the end of the line. */
export function heads(L: Pick<Layout, 'edges'>): void {
  for (const e of L.edges) {
    const d = endDir(e.segs);
    const tip = e.segs[e.segs.length - 1]!;
    const nx = -d.y, ny = d.x;
    const bx = tip.x - d.x * HEAD, by = tip.y - d.y * HEAD;
    e.head = [{ x: bx + nx * HEAD_HALF, y: by + ny * HEAD_HALF }, { x: tip.x, y: tip.y }, { x: bx - nx * HEAD_HALF, y: by - ny * HEAD_HALF }];
  }
}

/** Arrow heads, then everything moved so the drawing starts at its margin. */
export function finish(L: Layout, margin = 6): Layout {
  heads(L);
  const xs: number[] = [], ys: number[] = [];
  const box = (b: Rect): void => { xs.push(b.x, b.x + b.w); ys.push(b.y, b.y + b.h); };
  for (const n of L.nodes) box(boxOf(n));
  for (const g of L.groups || []) box(g);
  for (const e of L.edges) {
    if (e.label) box(e.label);
    for (const p of [...flatten(e.segs), ...e.head]) { xs.push(p.x); ys.push(p.y); }
  }
  if (!xs.length) {
    L.offset = { x: 0, y: 0 };
    L.width = 2 * margin;
    L.height = 2 * margin;
    return L;
  }
  const dx = margin - Math.min(...xs), dy = margin - Math.min(...ys);
  const mv = (x: number, y: number): Pt => ({ x: x + dx, y: y + dy });
  for (const n of L.nodes) { n.x += dx; n.y += dy; }
  for (const g of L.groups || []) { g.x += dx; g.y += dy; if (g.nameX != null) g.nameX += dx; }
  for (const e of L.edges) {
    e.segs = mapSegs(e.segs, mv);
    e.head = e.head.map((p) => mv(p.x, p.y));
    if (e.label) { e.label.x += dx; e.label.y += dy; }
  }
  if (L.center) L.center = mv(L.center.x, L.center.y);
  L.offset = { x: dx, y: dy };
  L.width = Math.max(...xs) - Math.min(...xs) + 2 * margin;
  L.height = Math.max(...ys) - Math.min(...ys) + 2 * margin;
  return L;
}

/** The faults the check counts, from the layout's own numbers, plus taste. */
export function quality(L: Layout, opts: Pick<Limits, 'maxWidth' | 'maxHeight'> = LIMITS): Quality {
  const polys = L.edges.map((e) => ({ e, pts: flatten(e.segs, 24) }));
  let nodeHits = 0, wordHits = 0, crossings = 0, length = 0;
  for (const { e, pts } of polys) {
    for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
    for (const n of L.nodes) {
      const own = n.id === e.from || n.id === e.to;
      const inner = own ? pts.slice(2, -2) : pts;
      if (inner.some((p) => insideShape(p, n, own ? 2 : 1))) nodeHits++;
      else if (!own) {
        const b = inflate(boxOf(n), -1);
        for (let i = 0; i + 1 < pts.length; i++) {
          const p = pts[i]!, q = pts[i + 1]!;
          if (segHitsRect(p, q, b) && insideShape({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, n, 1)) { nodeHits++; break; }
        }
      }
    }
  }
  const labels = L.edges.filter((e) => e.label);
  for (const e of labels) {
    const el = e.label!;
    for (const n of L.nodes) if (overlaps(inflate(el, 1), boxOf(n))) wordHits++;
    for (const f of labels) if (f !== e && overlaps(el, f.label!) && e.id < f.id) wordHits++;
    const inner = inflate(el, -1);
    for (const { pts } of polys) for (let i = 0; i + 1 < pts.length; i++) if (segHitsRect(pts[i]!, pts[i + 1]!, inner)) { wordHits++; break; }
  }
  for (let a = 0; a < polys.length; a++) for (let b = a + 1; b < polys.length; b++) {
    // Lines that share a node meet on purpose (a trunk, a fan); only strangers cross.
    const ea = polys[a]!.e, eb = polys[b]!.e;
    if (ea.from === eb.from || ea.from === eb.to || ea.to === eb.from || ea.to === eb.to) continue;
    const p = polys[a]!.pts, q = polys[b]!.pts;
    for (let i = 0; i + 1 < p.length; i++) for (let j = 0; j + 1 < q.length; j++) if (segsCross(p[i]!, p[i + 1]!, q[j]!, q[j + 1]!)) crossings++;
  }
  const W = L.width, H = L.height;
  const aspect = W / H;
  // Corners cost a little; a jog (two corners close together, a stair step) costs a lot.
  let bends = 0, jogs = 0;
  for (const e of L.edges) {
    const s = e.segs;
    const q = s.filter((x) => x.t === 'Q').length;
    if (q > 1) bends += q;
    for (let i = 2; i < s.length; i++) {
      const a = s[i - 2]!, b = s[i - 1]!, c = s[i]!;
      if (c.t === 'Q' && b.t === 'L' && a.t === 'Q' && Math.hypot(b.x - a.x, b.y - a.y) + 14 < 26) jogs++;
    }
  }
  const score = 1e4 * (nodeHits + wordHits) + 60 * crossings + (W * H) / 300 + 6 * Math.max(0, W - opts.maxWidth) + 4 * Math.max(0, H - opts.maxHeight)
    + 0.03 * length + 80 * Math.max(0, aspect - (L.kind === 'flow' ? 8 : 4)) + 120 * Math.max(0, 0.7 - aspect) + ((L.meta.rows ?? 0) > 1 && L.uniform === 'rank' ? 400 : 0)
    + 3 * bends + 25 * jogs + (L.kind === 'architecture' && L.style === 'curved' ? 100 : 0);
  return { score, nodeHits, wordHits, crossings, bends, jogs, width: W, height: H };
}

/** A group's name goes to the first top corner no line crosses. */
function nameGroups(L: Layout): void {
  const polys = L.edges.map((e) => flatten(e.segs, 24));
  for (const g of L.groups) {
    const spots = [g.x + 12, g.x + g.w - 12 - g.labelW];
    g.nameX = spots[0]!;
    for (const x of spots) {
      const box = { x: x - 2, y: g.y + 4, w: g.labelW + 4, h: 18 };
      if (!polys.some((pts) => pts.some((p, i) => i && segHitsRect(pts[i - 1]!, p, box)))) { g.nameX = x; break; }
    }
  }
}

function settle(L: Layout): Layout {
  placeLabels(L);
  nameGroups(L);
  return finish(L);
}

/** Pinned nodes stay where the person put them; the rest keeps its shape around them. */
function applyPins(L: Layout, G: Prepared, style: Style): Layout {
  const pins = G.nodes.filter((n) => n.pin);
  if (!pins.length) return L;
  const at = new Map(L.nodes.map((n) => [n.id, n]));
  const before = new Map(L.nodes.map((n) => [n.id, { x: n.x, y: n.y }]));
  // The unpinned part moves as one by the pinned nodes' average move, then steps out of their way.
  let mx = 0, my = 0;
  for (const p of pins) { const n = at.get(p.id)!, pin = p.pin!; mx += pin.x - n.x; my += pin.y - n.y; }
  mx /= pins.length; my /= pins.length;
  for (const n of L.nodes) {
    if (n.pin) { n.x = n.pin.x; n.y = n.pin.y; n.pinned = true; } else { n.x += mx; n.y += my; }
  }
  for (let round = 0; round < 60; round++) {
    let moved = false;
    for (const a of L.nodes) for (const b of L.nodes) {
      if (a === b || a.pinned) continue;
      const ba = inflate(boxOf(a), 12), bb = boxOf(b);
      if (!overlaps(ba, bb)) continue;
      const ox = Math.min(ba.x + ba.w, bb.x + bb.w) - Math.max(ba.x, bb.x);
      const oy = Math.min(ba.y + ba.h, bb.y + bb.h) - Math.max(ba.y, bb.y);
      if (ox < oy) a.x += (a.x >= b.x ? 1 : -1) * (ox + 0.5); else a.y += (a.y >= b.y ? 1 : -1) * (oy + 0.5);
      moved = true;
    }
    if (!moved) break;
  }
  L.groups = [];
  rerouteAll(L, style);
  // Loops travel with their node.
  for (const e of L.edges.filter((x) => x.loop)) {
    const n = at.get(e.from)!, was = before.get(e.from)!;
    const dx = n.x - was.x, dy = n.y - was.y;
    e.segs = mapSegs(e.segs, (x, y) => ({ x: x + dx, y: y + dy }));
    if (e.label) { e.label.x += dx; e.label.y += dy; }
  }
  return L;
}

function toLaid(L: Layout, meta: Meta): Laid {
  const nodes = L.nodes.map((n): LaidNode => ({ id: n.id, idx: n.idx, name: n.name, x: n.x, y: n.y, w: n.w, h: n.h, rx: n.rx, lines: n.lines, subject: n.subject, group: n.group, pinned: !!n.pinned,
    ...(n.start ? { start: true } : {}), ...(n.note ? { note: n.note } : {}), ...(n.num ? { num: n.num, lead: n.lead ?? 0 } : {}) }));
  const edges = L.edges.map((e): LaidEdge => ({
    id: e.id, from: e.from, to: e.to, segs: e.segs, head: e.head,
    label: e.label ? { x: e.label.x, y: e.label.y, w: e.label.w, h: e.label.h, lines: e.label.lines } : null,
    loop: !!e.loop, dashed: e.e.dashed,
  }));
  const groups = L.groups.map((g): LaidGroup => ({ id: g.id, name: g.name, x: g.x, y: g.y, w: g.w, h: g.h, nameX: g.nameX ?? g.x + 12, labelW: g.labelW }));
  return { kind: L.kind, nodes, edges, groups, width: L.width, height: L.height, offset: L.offset, meta };
}

function previousOf(laid: Laid, cand: Candidate): Previous {
  return {
    family: cand.family,
    dir: cand.dir ?? null,
    rowGap: cand.rowGap ?? null,
    nodes: laid.nodes.map((n) => ({ name: n.name, x: n.x, y: n.y })),
    layerOf: laid.meta.layerOf ?? null,
  };
}

/** Lays a diagram out the ways that suit its kind and keeps the best; refuses one that is too large. */
export function layoutModel(model: Model, measure: Measure, opts: LayoutOptions = {}): LayoutResult {
  const o = { ...LIMITS, ...opts };
  const previous = opts.previous ?? null;
  // “Two drawings”: who does what and how a choice was made each have one layout of their own.
  if (model.kind === 'lanes') return layoutLanes(model, measure);
  if (model.kind === 'choice') return layoutChoice(model, measure);
  if (model.nodes.length > o.maxNodes || model.edges.length > o.maxEdges) {
    return { refused: `This diagram holds ${model.nodes.length} things and ${model.edges.length} lines; the app draws up to ${o.maxNodes} things and ${o.maxEdges} lines, so it reads best split into parts.` };
  }
  const G = prepare(model, measure);
  let list = candidates(G, { ...o, ...(opts.statesLines ? { statesLines: opts.statesLines } : {}) });
  let seed: Map<string, number> | null = null;
  let prevLayers: Map<string, number> | null = null;
  if (previous) {
    const prevDir = previous.dir;
    const idOf = new Map(G.nodes.map((n) => [n.name, n.id]));
    seed = new Map(previous.nodes.filter((n) => idOf.has(n.name)).map((n): [string, number] => [idOf.get(n.name)!, prevDir === 'TB' ? n.x : n.y]));
    if (previous.layerOf) prevLayers = new Map(Object.entries(previous.layerOf).filter(([k]) => idOf.has(k)).map(([k, v]): [string, number] => [idOf.get(k)!, v]));
    const same = list.filter((c) => c.family === previous.family && (c.dir ?? null) === (previous.dir ?? null) && (c.rowGap ?? null) === (previous.rowGap ?? null));
    if (same.length) list = [...same, ...list.filter((c) => !same.includes(c))];
  }
  const tried: { cand: Candidate; L: Layout; q: Quality }[] = [];
  for (const cand of list) {
    const layer = cand.family === 'layered';
    const L = run(G, cand, layer ? seed : null, layer && previous && previous.family === 'layered' && previous.dir === cand.dir ? prevLayers : null);
    if (!L) continue;
    L.uniform = cand.uniform;
    L.kind = G.kind;
    L.style = cand.style;
    settle(L);
    const q = quality(L, o);
    tried.push({ cand, L, q });
    if (previous && tried.length === 1 && q.nodeHits + q.wordHits === 0) break;
  }
  tried.sort((a, b) => a.q.score - b.q.score);
  const first = tried[0];
  if (!first) throw new Error('No layout was possible for this diagram.');
  const { cand, L } = first;
  let q = first.q;
  if (G.nodes.some((n) => n.pin)) {
    const style = cand.style || 'curved';
    applyPins(L, G, style);
    for (const e of L.edges) if (e.e.label && !e.loop) { e.label = null; e.needsLabel = true; }
    L.center = null;
    placeLabels(L);
    // Pinned positions are the person's: the frame moves with them, the pins do not move in it.
    finish(L, 6);
    q = quality(L, o);
  }
  const tag = (c: Candidate): { family: Family; dir?: Dir; style?: Style; uniform?: Uniform; inner?: Dir; rowGap?: number } => ({ family: c.family, dir: c.dir, style: c.style, uniform: c.uniform, inner: c.inner, rowGap: c.rowGap });
  const meta: Meta = { ...L.meta, ...tag(cand), tried: tried.map((t): Tried => ({ ...tag(t.cand), ...t.q })) };
  const laid = toLaid(L, meta);
  return { laid, quality: q, previous: previousOf(laid, cand) };
}
