// A layered layout for small graphs: nodes in columns (LR) or rows (TB), every edge word in a
// column of its own between two node columns, so a word never lands on a node or on another
// word, and lines run only through the gaps, so no line crosses a node.
import { rounded, reverseSegs, mapSegs } from './geom.ts';
import type { Dir, Label, Layout, PEdge, PNode, Prepared, Pt, Seg, Style, Uniform, WorkEdge, WorkGroup, WorkNode } from './model.ts';

const LANE = 6; // room between an edge word and its line
const GPAD = 12; // group box padding
const GLABEL = 18; // room for the group's name at the top of its box
const BAND_GAP = 16; // between two group boxes

export type LayeredOptions = {
  dir?: Dir;
  style?: Style;
  uniform?: Uniform;
  flip?: string[];
  bands?: boolean;
  wrap?: number;
  /** Place along the rank of each node in an earlier layout, by node id. */
  seed?: Map<string, number> | null;
  /** Layer of each node in an earlier layout, by node id. */
  prevLayers?: Map<string, number> | null;
};

// One thing placed in a rank: a node, an edge word, or a bend point of a long edge.
type Item = {
  type: 'node' | 'label' | 'dummy';
  n: PNode | null;
  e: PEdge | null;
  i: number;
  up: Item[];
  down: Item[];
  rank: number;
  rl: number;
  nrl: number;
  ol: number;
  band: number;
  key: number;
  before: number;
  after: number;
  loop: PEdge | undefined;
  pos: number;
  bary: number;
  side: number;
  c: number;
  r: number;
  S: number;
  shared: boolean;
};
type Chain = { e: PEdge; its: Item[]; rev: boolean; ci: number; span: number; follower?: boolean; solid: Item[] };
type Link = { other: Item; my: number; their: number; w: number };
type GapSeg = { c: Chain; k: number; a: Item; b: Item; oa: number; ob: number };
type RowShift = { dr: number; dO: number; top: number; bottom: number };

const avg = (xs: number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;

function pava(vals: number[], ws: number[]): number[] {
  const blocks: { v: number; w: number; n: number }[] = [];
  for (let i = 0; i < vals.length; i++) {
    blocks.push({ v: vals[i]!, w: ws[i]!, n: 1 });
    while (blocks.length > 1 && blocks[blocks.length - 2]!.v > blocks[blocks.length - 1]!.v) {
      const b = blocks.pop()!, a = blocks.pop()!;
      blocks.push({ v: (a.v * a.w + b.v * b.w) / (a.w + b.w), w: a.w + b.w, n: a.n + b.n });
    }
  }
  return blocks.flatMap((b) => Array<number>(b.n).fill(b.v));
}

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

export function layered(G: Prepared, o: LayeredOptions): Layout {
  const LR = o.dir !== 'TB';
  const ortho = o.style === 'orthogonal';
  const nodes = G.nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges = G.edges.filter((e) => e.from !== e.to);
  const loops = G.edges.filter((e) => e.from === e.to);
  const flip = new Set(o.flip || []);
  const ends = (e: PEdge): [string, string] => (flip.has(e.id) ? [e.to, e.from] : [e.from, e.to]);
  const banded = !!o.bands;

  // 1. Cycles: a depth-first walk in the order the agent wrote; an edge back onto the walk turns around.
  const outs = new Map<string, PEdge[]>(nodes.map((n) => [n.id, []]));
  const indeg = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  for (const e of edges) { const [a, b] = ends(e); outs.get(a)!.push(e); indeg.set(b, indeg.get(b)! + 1); }
  const seen = new Map<string, number>();
  const back = new Set<string>();
  // With an earlier picture, an edge that ran upward in it is drawn as a line back, so old layers hold.
  const prevL = o.prevLayers;
  const was = (id: string): number | null => (prevL && prevL.has(id) ? prevL.get(id)! : null);
  for (const e of edges) {
    const [a, b] = ends(e);
    const wa = was(a), wb = was(b);
    if (wa != null && wb != null && wa > wb) back.add(e.id);
  }
  const visit = (v: string): void => {
    seen.set(v, 1);
    for (const e of outs.get(v)!) {
      if (back.has(e.id)) continue;
      const w = ends(e)[1];
      const s = seen.get(w);
      if (s === 1) back.add(e.id); else if (!s) visit(w);
    }
    seen.set(v, 2);
  };
  for (const n of [nodes[0], ...nodes.filter((n) => !indeg.get(n.id)), ...nodes]) if (n && !seen.get(n.id)) visit(n.id);
  const dag = (e: PEdge): [string, string] => { const [a, b] = ends(e); return back.has(e.id) ? [b, a] : [a, b]; };

  // 2. Layers: longest path from the sources; a source then moves up to just before its first successor.
  const preds = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  const succs = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const e of edges) { const [a, b] = dag(e); succs.get(a)!.push(b); preds.get(b)!.push(a); }
  const L = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const left = new Map<string, number>(nodes.map((n) => [n.id, preds.get(n.id)!.length]));
  const ready = nodes.filter((n) => !left.get(n.id));
  const topo: string[] = [];
  while (ready.length) {
    ready.sort((a, b) => a.idx - b.idx);
    const v = ready.shift()!;
    topo.push(v.id);
    for (const w of succs.get(v.id)!) { left.set(w, left.get(w)! - 1); if (!left.get(w)) ready.push(byId.get(w)!); }
  }
  for (const v of topo) for (const w of succs.get(v)!) L.set(w, Math.max(L.get(w)!, L.get(v)! + 1));
  for (const v of [...topo].reverse()) if (!preds.get(v)!.length && succs.get(v)!.length && was(v) == null) L.set(v, Math.min(...succs.get(v)!.map((w) => L.get(w)!)) - 1);
  if (prevL) {
    for (const v of topo) { const wv = was(v); if (wv != null) L.set(v, Math.max(L.get(v)!, wv)); }
    for (const v of topo) for (const w of succs.get(v)!) L.set(w, Math.max(L.get(w)!, L.get(v)! + 1));
  }

  // 3. Ranks: node layers at even ranks, the gap after each at the odd rank between.
  const maxL = Math.max(0, ...L.values());
  const R = 2 * maxL + 1;
  const ranks: Item[][] = Array.from({ length: R }, () => []);
  const items: Item[] = [];
  const add = (p: Pick<Item, 'type' | 'n' | 'e' | 'rank' | 'rl' | 'ol' | 'band' | 'key' | 'before' | 'after'> & Partial<Item>): Item => {
    const it: Item = { nrl: 0, loop: undefined, pos: 0, bary: 0, side: 0, c: 0, r: 0, S: 0, shared: false, ...p, i: items.length, up: [], down: [] };
    items.push(it);
    ranks[it.rank]!.push(it);
    return it;
  };
  // Columns read as columns: nodes in one layer share a width (the subject keeps its own).
  const width = new Map<string, number>(nodes.map((n) => [n.id, n.w]));
  if (o.uniform === 'all' || o.uniform === 'rank') {
    const groupsW = new Map<number, PNode[]>();
    for (const n of nodes) if (!n.subject) { const k = o.uniform === 'all' ? 0 : L.get(n.id)!; if (!groupsW.has(k)) groupsW.set(k, []); groupsW.get(k)!.push(n); }
    for (const list of groupsW.values()) {
      const ws = list.map((n) => n.w).sort((a, b) => a - b);
      const cap = ws[Math.floor((ws.length - 1) / 2)]! * 1.5;
      const top = Math.max(...ws.filter((w) => w <= cap));
      for (const n of list) width.set(n.id, Math.max(n.w, top));
    }
  }
  const W = (n: PNode): number => width.get(n.id)!;
  const seed = o.seed;
  const seedKey = (id: string): number | null => (seed && seed.has(id) ? seed.get(id)! : null);
  const nodeItem = new Map<string, Item>();
  for (const n of nodes) {
    const its = loops.filter((e) => e.from === n.id);
    let before = 0, rl = LR ? W(n) : n.h;
    const first = its[0];
    if (first) {
      const lab = first.label;
      before = 26 + (lab ? (LR ? lab.h : lab.w) + 4 : 0);
      if (lab && LR) rl = Math.max(rl, lab.w + 8);
    }
    let key = seedKey(n.id);
    if (seed && key == null) {
      const near = [...preds.get(n.id)!, ...succs.get(n.id)!].map(seedKey).filter((k): k is number => k != null);
      key = near.length ? avg(near) + 0.5 : 1e6 + n.idx;
    }
    nodeItem.set(n.id, add({ type: 'node', n, e: null, rank: 2 * L.get(n.id)!, rl, nrl: LR ? W(n) : n.h, ol: LR ? n.h : W(n), band: banded ? n.band : 0, key: seed ? key! : n.idx, before, after: 0, loop: first }));
  }
  const chains: Chain[] = [];
  const bundles = new Map<string, Item>();
  for (const e of edges) {
    const [a, b] = dag(e);
    const la = L.get(a)!, lb = L.get(b)!;
    let lr = la + lb;
    if (lr % 2 === 0) lr -= 1;
    const its: Item[] = [nodeItem.get(a)!];
    // Lines into one node (or out of one) with the same words share one word, as a person draws them.
    const rev = a !== e.from;
    const words = e.label ? e.label.lines.join(' ') : null;
    const fan = words && lb - la === 1 ? [`in|${b}|${words}|${la}|${rev}`, `out|${a}|${words}|${lb}|${rev}`] : [];
    const shared = fan.map((k) => bundles.get(k)).find(Boolean);
    if (shared) {
      its.push(shared, nodeItem.get(b)!);
      chains.push({ e, its, rev, ci: chains.length, span: 1, follower: true, solid: [] });
      continue;
    }
    const band = banded ? byId.get(e.from)!.band : 0;
    const key = (nodeItem.get(a)!.key + nodeItem.get(b)!.key) / 2 + (e.idx + 1) / 1000;
    for (let r = 2 * la + 1; r < 2 * lb; r++) {
      const lab = !!e.label && r === lr;
      const it = add({ type: lab ? 'label' : 'dummy', n: null, e, rank: r, rl: lab ? (LR ? e.label!.w : e.label!.h) : 0, ol: lab ? (LR ? e.label!.h : e.label!.w) + LANE : 0, band, key, before: 0, after: 0 });
      its.push(it);
      if (lab) for (const k of fan) bundles.set(k, it);
    }
    its.push(nodeItem.get(b)!);
    chains.push({ e, its, rev, ci: chains.length, span: lb - la, solid: [] });
  }
  for (const c of chains) for (let k = 0; k + 1 < c.its.length; k++) { c.its[k]!.down.push(c.its[k + 1]!); c.its[k + 1]!.up.push(c.its[k]!); }

  // 4. Order inside each rank: barycentre sweeps and swaps; the fewest crossings wins, ties keep the agent's order.
  for (const r of ranks) r.sort((p, q) => p.band - q.band || p.key - q.key);
  const index = (r: number): void => ranks[r]!.forEach((it, i) => (it.pos = i));
  ranks.forEach((_, r) => index(r));
  const cross = (r: number): number => {
    const s: [number, number][] = [];
    for (const it of ranks[r]!) for (const nb of it.down) s.push([it.pos, nb.pos]);
    let c = 0;
    for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) if ((s[i]![0] - s[j]![0]) * (s[i]![1] - s[j]![1]) < 0) c++;
    return c;
  };
  const total = (): number => { let t = 0; for (let r = 0; r + 1 < R; r++) t += cross(r); return t; };
  const snapshot = (): Item[][] => ranks.map((r) => r.slice());
  let best = total(), bestOrder = snapshot();
  for (let iter = 0; iter < 12 && best > 0; iter++) {
    const down = iter % 2 === 0;
    for (let s = 1; s < R; s++) {
      const r = down ? s : R - 1 - s;
      for (const it of ranks[r]!) { const nb = down ? it.up : it.down; it.bary = nb.length ? avg(nb.map((x) => x.pos)) : it.pos; }
      ranks[r]!.sort((p, q) => p.band - q.band || p.bary - q.bary || p.pos - q.pos);
      index(r);
    }
    // Swaps of neighbours that lower the crossings around them.
    for (let guard = 0, better = true; better && guard < 8; guard++) {
      better = false;
      for (let r = 0; r < R; r++) for (let i = 0; i + 1 < ranks[r]!.length; i++) {
        const a = ranks[r]![i]!, b = ranks[r]![i + 1]!;
        if (a.band !== b.band) continue;
        const local = (): number => (r > 0 ? cross(r - 1) : 0) + (r + 1 < R ? cross(r) : 0);
        const before = local();
        ranks[r]![i] = b; ranks[r]![i + 1] = a; index(r);
        if (local() < before) better = true; else { ranks[r]![i] = a; ranks[r]![i + 1] = b; index(r); }
      }
    }
    const t = total();
    if (t < best) { best = t; bestOrder = snapshot(); }
  }
  bestOrder.forEach((r, k) => { ranks[k] = r; index(k); });

  // 5. Which side of its line a word sits: the default side, except the last of two or more words
  //    between the same two nodes, which turns to the far side so the lines run between the words.
  const defSide = LR ? 1 : -1;
  for (const r of ranks) {
    const groups = new Map<string, Item[]>();
    for (const it of r) if (it.type === 'label') {
      const k = [it.e!.from, it.e!.to].sort().join('|');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k)!.push(it);
    }
    for (const g of groups.values()) g.forEach((it, i) => (it.side = g.length > 1 && i === g.length - 1 ? -defSide : defSide));
  }
  const labelLine = (it: Item): number => (it.side > 0 ? it.ol / 2 - 2 : -(it.ol / 2 - 2));

  const Rw = ranks.map((r) => Math.max(0, ...r.map((it) => it.rl)));
  const virtual = (k: number): boolean => Rw[k] === 0;
  for (const c of chains) c.solid = c.its.filter((it) => !virtual(it.rank));

  // Ports: several lines leaving one side of a node spread along it (curved style only).
  const port = new Map<string, number>(); // chain index + ':' + 'a'|'b' -> offset
  const lineOff = (c: Chain, k: number): number => {
    const it = c.solid[k]!;
    if (it.type === 'node') return port.get(c.ci + (k === 0 ? ':a' : ':b')) || 0;
    if (it.type === 'label') return labelLine(it);
    return 0;
  };
  const assignPorts = (): void => {
    for (const it of items) if (it.type === 'node') {
      const outL = chains.filter((c) => c.solid[0] === it);
      const inL = chains.filter((c) => c.solid[c.solid.length - 1] === it);
      const sides: [Chain[], string, (c: Chain) => Item][] = [[outL, ':a', (c) => c.solid[1]!], [inL, ':b', (c) => c.solid[c.solid.length - 2]!]];
      for (const [list, end, nb] of sides) {
        const trunk = ortho ? list.filter((c) => !c.rev && c.span === 1) : [];
        const units: Chain[][] = trunk.length ? [trunk] : [];
        // Lines that share a word share their port too.
        const byShared = new Map<Item, Chain[]>();
        for (const c of list) {
          if (trunk.includes(c)) continue;
          const n = nb(c);
          if (n.shared) { if (!byShared.has(n)) { const u: Chain[] = []; byShared.set(n, u); units.push(u); } byShared.get(n)!.push(c); }
          else units.push([c]);
        }
        if (units.length < 2) { for (const c of list) port.set(c.ci + end, 0); continue; }
        units.sort((p, q) => avg(p.map((c) => nb(c).c)) - avg(q.map((c) => nb(c).c)) || p[0]!.ci - q[0]!.ci);
        const step = Math.min(ortho ? 14 : 10, (it.ol - 14) / (units.length - 1));
        units.forEach((u, j) => { for (const c of u) port.set(c.ci + end, (j - (units.length - 1) / 2) * step); });
      }
    }
  };

  // 6. Positions along the rank: each item pulled toward the lines of its neighbours, kept in order
  //    and apart (isotonic regression), sweeping down and up.
  const sepGap = (a: Item, b: Item): number => {
    let g: number;
    if (a.type === 'node' && b.type === 'node') g = LR ? 20 : 24;
    else if (a.type === 'label' && b.type === 'label') g = 6;
    else if (a.type === 'label' || b.type === 'label') g = 10;
    else g = 10;
    if (a.band !== b.band) g += BAND_GAP;
    return g;
  };
  const links = new Map<Item, Link[]>(items.map((it) => [it, []]));
  const buildLinks = (): void => {
    for (const l of links.values()) l.length = 0;
    for (const c of chains) for (let k = 0; k + 1 < c.solid.length; k++) {
      const a = c.solid[k]!, b = c.solid[k + 1]!;
      const w = a.type === 'dummy' && b.type === 'dummy' ? 8 : a.type === 'node' && b.type === 'node' ? 1 : 3;
      const oa = lineOff(c, k), ob = lineOff(c, k + 1);
      links.get(a)!.push({ other: b, my: oa, their: ob, w });
      links.get(b)!.push({ other: a, my: ob, their: oa, w });
    }
  };
  const solidRanks = ranks.map((r, k) => (virtual(k) ? [] : r));
  for (const r of solidRanks) {
    let c = 0;
    r.forEach((it, i) => { if (i) c += sepGap(r[i - 1]!, it); c += it.before + it.ol / 2; it.c = c; c += it.ol / 2 + it.after; });
    const mid = c / 2;
    r.forEach((it) => (it.c -= mid));
  }
  const placeAll = (iters: number): void => {
    for (let iter = 0; iter < iters; iter++) {
      const down = iter % 2 === 0;
      for (let s = 0; s < R; s++) {
        const r = solidRanks[down ? s : R - 1 - s]!;
        if (!r.length) continue;
        const vals: number[] = [], ws: number[] = [];
        let S = 0;
        r.forEach((it, i) => {
          if (i) S += r[i - 1]!.ol / 2 + r[i - 1]!.after + sepGap(r[i - 1]!, it) + it.before + it.ol / 2;
          const ls = links.get(it)!;
          let d = it.c, w = 0.01;
          if (ls.length) {
            const tw = ls.reduce((t, l) => t + l.w, 0);
            d = ls.reduce((t, l) => t + l.w * (l.other.c + l.their - l.my), 0) / tw;
            w = tw;
          }
          vals.push(d - S); ws.push(w);
          it.S = S;
        });
        const q = pava(vals, ws);
        r.forEach((it, i) => (it.c = q[i]! + it.S));
      }
    }
  };
  const markShared = (): void => { for (const it of items) it.shared = chains.filter((c) => c.its.includes(it)).length > 1; };
  markShared();
  buildLinks();
  placeAll(10);
  assignPorts();
  buildLinks();
  placeAll(14);
  const straighten = (): void => {
    for (const c of chains) {
      const s = c.solid;
      const lineAt = (k: number): number => s[k]!.c + lineOff(c, k);
      let i = 1;
      while (i < s.length - 1) {
        let j = i;
        while (j < s.length - 1 && s[j]!.type !== 'node') j++;
        if (j > i) {
          const run = s.slice(i, j);
          let cur = 0;
          for (let k = i - 1; k < j; k++) if (Math.abs(lineAt(k + 1) - lineAt(k)) > 0.5) cur++;
          let best: { v: number; bends: number } | null = null, bestScore = Infinity;
          for (const v of [lineAt(i - 1), lineAt(j), ...run.map((_, m) => lineAt(i + m))]) {
            let ok = true, cost = 0;
            for (let m = 0; m < run.length; m++) {
              const it = run[m]!;
              if (it.shared) ok = false;
              const cNew = v - lineOff(c, i + m);
              const r = solidRanks[it.rank]!, p = r[it.pos - 1], q = r[it.pos + 1];
              if (p && cNew - it.before - it.ol / 2 < p.c + p.ol / 2 + p.after + sepGap(p, it) - 0.01) ok = false;
              if (q && cNew + it.ol / 2 + it.after > q.c - q.ol / 2 - q.before - sepGap(it, q) + 0.01) ok = false;
              cost += Math.abs(cNew - it.c);
            }
            if (!ok) continue;
            const bends = (Math.abs(v - lineAt(i - 1)) > 0.5 ? 1 : 0) + (Math.abs(v - lineAt(j)) > 0.5 ? 1 : 0);
            const score = bends * 1000 + cost;
            if (score < bestScore) { bestScore = score; best = { v, bends }; }
          }
          if (best && best.bends < cur) { const bv = best.v; run.forEach((it, m) => (it.c = bv - lineOff(c, i + m))); }
        }
        i = j + 1;
      }
    }
  };
  markShared();
  straighten();
  straighten();

  // Groups as bands: every group's items are kept clear of the next group's box.
  const solid = items.filter((it) => !virtual(it.rank));
  if (banded) {
    const bands = [...new Set(solid.map((it) => it.band))].sort((a, b) => a - b);
    let floor = -Infinity;
    for (const b of bands) {
      const its = solid.filter((it) => it.band === b);
      const top = Math.min(...its.map((it) => it.c - it.ol / 2 - it.before)) - GPAD - (LR ? GLABEL : 0);
      const bottom = Math.max(...its.map((it) => it.c + it.ol / 2 + it.after)) + GPAD;
      const shift = floor === -Infinity ? 0 : Math.max(0, floor + BAND_GAP - top);
      for (const it of its) it.c += shift;
      floor = bottom + shift;
    }
  }

  // 7. Positions across the ranks: column widths from what is in them, gaps from what crosses them.
  const cols = ranks.map((_, k) => k).filter((k) => !virtual(k));
  const gapSegs = new Map<number, GapSeg[]>(); // first column -> segments
  for (const c of chains) for (let k = 0; k + 1 < c.solid.length; k++) {
    const a = c.solid[k]!, b = c.solid[k + 1]!;
    const seg: GapSeg = { c, k, a, b, oa: a.c + lineOff(c, k), ob: b.c + lineOff(c, k + 1) };
    if (!gapSegs.has(a.rank)) gapSegs.set(a.rank, []);
    gapSegs.get(a.rank)!.push(seg);
  }
  const chan = new Map<string, number>(); // chain index + ':' + k -> rank-axis position of the channel (relative to gap start)
  const gapAfter = new Map<number, number>();
  for (let j = 0; j + 1 < cols.length; j++) {
    const k = cols[j]!, k2 = cols[j + 1]!;
    const segs = gapSegs.get(k) || [];
    const labelSide = ranks[k]!.some((it) => it.type === 'label') || ranks[k2]!.some((it) => it.type === 'label');
    const base = labelSide ? 14 : 32;
    if (!ortho) {
      const maxD = Math.max(0, ...segs.map((s) => Math.abs(s.ob - s.oa)));
      gapAfter.set(k, base + Math.min(44, 0.35 * maxD));
      continue;
    }
    // Orthogonal: lines that share an end share a channel (a trunk); channels ordered for fewest crossings.
    const bent = segs.filter((s) => Math.abs(s.ob - s.oa) >= 0.5);
    const parent = bent.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
    for (let i = 0; i < bent.length; i++) for (let m = i + 1; m < bent.length; m++) {
      const p = bent[i]!, q = bent[m]!;
      if ((p.a === q.a && Math.abs(p.oa - q.oa) < 0.5) || (p.b === q.b && Math.abs(p.ob - q.ob) < 0.5)) parent[find(i)] = find(m);
    }
    const groups = [...new Set(bent.map((_, i) => find(i)))].map((g) => bent.filter((_, i) => find(i) === g));
    const n = groups.length;
    // “Same page”, the drawings: a channel stands 16 from either side of its gap, so that both its elbows are round at
    // 8 at least.
    const gw = !n ? base : n === 1 ? Math.max(base, 24) : 32 + (n - 1) * 8;
    gapAfter.set(k, gw);
    if (!n) continue;
    const chanAt = (i: number): number => (n === 1 ? gw / 2 : 16 + (i * (gw - 32)) / (n - 1));
    const crossings = (order: GapSeg[][]): number => {
      const xs = new Map(order.map((g, i) => [g, chanAt(i)]));
      const lines: { g: GapSeg[]; h1: number[]; v: number[]; h2: number[] }[] = [];
      for (const g of order) for (const s of g) {
        const x = xs.get(g)!;
        lines.push({ g, h1: [0, x, s.oa], v: [x, s.oa, s.ob], h2: [x, gw, s.ob] });
      }
      let t = 0;
      const hv = (h: number[], v: number[]): boolean => h[2]! > Math.min(v[1]!, v[2]!) + 0.5 && h[2]! < Math.max(v[1]!, v[2]!) - 0.5 && v[0]! > Math.min(h[0]!, h[1]!) + 0.5 && v[0]! < Math.max(h[0]!, h[1]!) - 0.5;
      for (let i = 0; i < lines.length; i++) for (let m = 0; m < lines.length; m++) {
        if (i === m || lines[i]!.g === lines[m]!.g) continue;
        if (hv(lines[i]!.h1, lines[m]!.v) || hv(lines[i]!.h2, lines[m]!.v)) t++;
      }
      return t;
    };
    let order = groups;
    if (n > 1 && n <= 6) {
      let bestT = Infinity;
      for (const p of permutations(groups)) { const t = crossings(p); if (t < bestT) { bestT = t; order = p; } }
    }
    order.forEach((g, i) => { for (const s of g) chan.set(s.c.ci + ':' + s.k, chanAt(i)); });
  }
  const rpos = new Map<number, number>();
  let at = 0;
  cols.forEach((k, j) => {
    if (j) at += Rw[cols[j - 1]!]! / 2 + gapAfter.get(cols[j - 1]!)! + Rw[k]! / 2;
    else at = Rw[k]! / 2;
    rpos.set(k, at);
  });
  for (const it of solid) it.r = rpos.get(it.rank)!;

  // 8. Wrapping (flows): node layers fill rows no wider than o.wrap; rows stack below each other.
  const colL = (k: number): number => rpos.get(k)! - Rw[k]! / 2;
  const colR = (k: number): number => rpos.get(k)! + Rw[k]! / 2;
  const fullWidth = colR(cols[cols.length - 1]!);
  const rowOf = new Map<number, number>(cols.map((k) => [k, 0]));
  const rowShift: RowShift[] = [{ dr: 0, dO: 0, top: 0, bottom: 0 }];
  let rowsInfo: { rows: { first: number; last: number }[]; crossRow: (c: Chain) => boolean } | null = null;
  if (o.wrap && LR && fullWidth > o.wrap && maxL > 0) {
    const layersN = maxL + 1;
    let per = layersN;
    for (let k = 2; k <= layersN; k++) {
      per = Math.ceil(layersN / k);
      let fits = true;
      for (let s = 0; s < layersN; s += per) {
        const first = 2 * s, last = 2 * Math.min(layersN - 1, s + per - 1);
        if (colR(last) - colL(first) > o.wrap) fits = false;
      }
      if (fits) break;
    }
    const rows: { first: number; last: number }[] = [];
    for (let s = 0; s < layersN; s += per) rows.push({ first: 2 * s, last: 2 * Math.min(layersN - 1, s + per - 1) });
    rows.forEach((row, j) => { for (const k of cols) if (k >= row.first && k <= row.last) rowOf.set(k, j); });
    // Ranks between two rows (the gap column after a row's last layer) belong to no row.
    for (const k of cols) if (!rows.some((row) => k >= row.first && k <= row.last)) rowOf.set(k, -1);
    const crossRow = (c: Chain): boolean => rowOf.get(c.its[0]!.rank) !== rowOf.get(c.its[c.its.length - 1]!.rank);
    rowsInfo = { rows, crossRow };
    let floor = 0;
    rows.forEach((row, j) => {
      const its = solid.filter((it) => rowOf.get(it.rank) === j && !(it.type !== 'node' && crossRow(chains.find((c) => c.its.includes(it))!)));
      const top = Math.min(...its.map((it) => it.c - it.ol / 2 - it.before));
      const bottom = Math.max(...its.map((it) => it.c + it.ol / 2 + it.after));
      const crossings = chains.filter((c) => crossRow(c) && Math.min(rowOf.get(c.its[0]!.rank)!, rowOf.get(c.its[c.its.length - 1]!.rank)!) === j - 1);
      const words = crossings.some((c) => c.e.label) ? Math.max(...crossings.map((c) => (c.e.label ? c.e.label.h : 0))) + 8 : 0;
      const gap = j ? 36 + words + Math.max(0, crossings.length - 1) * 8 : 0;
      const dO = (j ? floor + gap : 0) - (j ? top : 0);
      rowShift[j] = { dr: -colL(row.first), dO: j ? dO : 0, top: top + (j ? dO : 0), bottom: bottom + (j ? dO : 0) };
      floor = bottom + rowShift[j]!.dO;
    });
    for (const it of solid) {
      const j = rowOf.get(it.rank)!;
      if (j >= 0) { it.r += rowShift[j]!.dr; it.c += rowShift[j]!.dO; }
    }
  }

  // 9. Lines. Built along the rank (r) and across it (o), turned into x and y at the end.
  const P = (r: number, oo: number): Pt => (LR ? { x: r, y: oo } : { x: oo, y: r });
  const toXY = (segs: Seg[]): Seg[] => mapSegs(segs, (r, oo) => P(r, oo));
  const nodeSide = (it: Item, off: number, end: 'exit' | 'entry'): number => {
    // Where a line at offset `off` from the centre meets the node's side facing the next rank.
    const n = it.n!, half = it.nrl / 2;
    const rx = Math.min(n.rx || 0, n.w / 2, n.h / 2);
    const across = it.ol / 2;
    let inset = 0;
    const d = Math.abs(off) - (across - rx);
    if (d > 0 && rx > 0) inset = rx - Math.sqrt(Math.max(0, rx * rx - d * d));
    return end === 'exit' ? it.r + half - inset : it.r - half + inset;
  };
  const exitR = (it: Item, off: number): number => (it.type === 'node' ? nodeSide(it, off, 'exit') : it.r + it.rl / 2);
  const entryR = (it: Item, off: number): number => (it.type === 'node' ? nodeSide(it, off, 'entry') : it.r - it.rl / 2);
  const rowOfItem = (it: Item): number => rowOf.get(it.rank)!;
  const noShift: RowShift = { dr: 0, dO: 0, top: 0, bottom: 0 };
  const shiftOf = (it: Item): RowShift => rowShift[rowOfItem(it)] || noShift;
  const outEdges: WorkEdge[] = [];
  for (const c of chains) {
    let segs: Seg[];
    let cross = false;
    if (rowsInfo && rowsInfo.crossRow(c)) {
      cross = true;
      // Down out of the last step of one row, along the gap, down into the first step of the next.
      const a = c.its[0]!, b = c.its[c.its.length - 1]!;
      const ja = rowOfItem(a), jb = rowOfItem(b);
      const aBottom = a.c + a.ol / 2, bTop = b.c - b.ol / 2;
      const info = rowsInfo;
      const nCross = chains.filter((x) => info.crossRow(x) && Math.min(rowOfItem(x.its[0]!), rowOfItem(x.its[x.its.length - 1]!)) === Math.min(ja, jb)).indexOf(c);
      let pts: Pt[];
      if (jb === ja + 1) {
        const gy = (rowShift[ja]!.bottom + rowShift[jb]!.top) / 2 + (nCross > 0 ? nCross * 8 : 0) + (c.e.label ? (c.e.label.h + 8) / 2 : 0);
        pts = [P(a.r, aBottom), P(a.r, gy), P(b.r, gy), P(b.r, bTop)];
      } else {
        const margin = -24 - nCross * 8;
        const gy1 = rowShift[ja]!.bottom + 18, gy2 = rowShift[jb]!.top - 18;
        pts = jb > ja
          ? [P(a.r, aBottom), P(a.r, gy1), P(margin, gy1), P(margin, gy2), P(b.r, gy2), P(b.r, bTop)]
          : [P(a.r, a.c - a.ol / 2), P(a.r, rowShift[ja]!.top - 18), P(margin, rowShift[ja]!.top - 18), P(margin, rowShift[jb]!.bottom + 18), P(b.r, rowShift[jb]!.bottom + 18), P(b.r, b.c + b.ol / 2)];
      }
      segs = rounded(pts, 10);
    } else {
      const s = c.solid;
      const line = (k: number): number => s[k]!.c + lineOff(c, k);
      const raw: Seg[] = [];
      const first = exitR(s[0]!, lineOff(c, 0));
      raw.push({ t: 'M', x: first, y: line(0) });
      for (let k = 0; k + 1 < s.length; k++) {
        const a = s[k]!, b = s[k + 1]!;
        const oa = line(k), ob = line(k + 1);
        const r1 = colR(a.rank) + shiftOf(a).dr, r2 = colL(b.rank) + shiftOf(b).dr;
        if (exitR(a, oa - a.c) < r1 - 0.01) raw.push({ t: 'L', x: r1, y: oa });
        if (Math.abs(ob - oa) < 0.5) raw.push({ t: 'L', x: r2, y: ob });
        else if (ortho) {
          const cx = r1 + (chan.get(c.ci + ':' + k) ?? (r2 - r1) / 2);
          raw.push({ t: 'L', x: cx, y: oa }, { t: 'L', x: cx, y: ob }, { t: 'L', x: r2, y: ob });
        } else {
          const m = (r2 - r1) / 2;
          raw.push({ t: 'C', x1: r1 + m, y1: oa, x2: r2 - m, y2: ob, x: r2, y: ob });
        }
        const e2 = k + 1 === s.length - 1 ? entryR(b, ob - b.c) : entryR(b, 0);
        if (e2 > r2 + 0.01) raw.push({ t: 'L', x: e2, y: ob });
        if (k + 1 < s.length - 1) raw.push({ t: 'L', x: exitR(b, 0), y: ob });
      }
      if (ortho) segs = rounded(raw.map((p) => P(p.x, p.y)), 10);
      else segs = toXY(raw);
    }
    if (c.rev) segs = reverseSegs(segs);
    const lab = c.its.find((it) => it.type === 'label');
    let label: Label | null = null;
    if (lab && !cross && lab.e === c.e) {
      const start = lab.c - lab.ol / 2 + (lab.side > 0 ? 0 : LANE);
      const el = lab.e!.label!;
      label = LR
        ? { x: lab.r - el.w / 2, y: start, w: el.w, h: el.h, lines: el.lines }
        : { x: start, y: lab.r - el.h / 2, w: el.w, h: el.h, lines: el.lines };
    }
    outEdges.push({ id: c.e.id, from: c.e.from, to: c.e.to, segs, label, needsLabel: !!c.e.label && !label && !c.follower, e: c.e, follower: !!c.follower, head: [] });
  }

  // Self loops: a small arc on the node's near side with its word beyond it.
  for (const e of loops) {
    const it = nodeItem.get(e.from)!;
    const lab = e.label;
    let segs: Seg[];
    let label: Label | null = null;
    if (LR) {
      const top = it.c - it.ol / 2, x = it.r;
      segs = [{ t: 'M', x: x - 9, y: top }, { t: 'C', x1: x - 22, y1: top - 28, x2: x + 22, y2: top - 28, x: x + 9, y: top - 3 }];
      if (lab) label = { x: x - lab.w / 2, y: top - 26 - lab.h, w: lab.w, h: lab.h, lines: lab.lines };
    } else {
      const lft = it.c - it.ol / 2, y = it.r;
      segs = [{ t: 'M', x: lft, y: y - 9 }, { t: 'C', x1: lft - 28, y1: y - 22, x2: lft - 28, y2: y + 22, x: lft - 3, y: y + 9 }];
      if (lab) label = { x: lft - 26 - lab.w, y: y - lab.h / 2, w: lab.w, h: lab.h, lines: lab.lines };
    }
    outEdges.push({ id: e.id, from: e.from, to: e.to, segs, label, needsLabel: false, loop: true, e, done: true, head: [] });
  }

  const outNodes: WorkNode[] = nodes.map((n) => { const it = nodeItem.get(n.id)!; const p = P(it.r, it.c); return { ...n, w: W(n), x: p.x, y: p.y }; });
  for (const e of outEdges) if (!e.loop) e.segs = trimTarget(e.segs, 3);

  const groups: WorkGroup[] = [];
  if (banded && G.groups) for (const g of G.groups) {
    const its = solid.filter((it) => it.band === g.band && (it.type !== 'dummy'));
    if (!its.length) continue;
    const boxes = its.map((it) => {
      const p = P(it.r, it.c);
      const w = LR ? (it.type === 'node' ? it.nrl : it.rl) : it.ol, h = LR ? it.ol : (it.type === 'node' ? it.nrl : it.rl);
      return { x: p.x - w / 2, y: p.y - h / 2, w, h };
    });
    const x0 = Math.min(...boxes.map((b) => b.x)) - GPAD, x1 = Math.max(...boxes.map((b) => b.x + b.w)) + GPAD;
    const y0 = Math.min(...boxes.map((b) => b.y)) - GPAD - GLABEL, y1 = Math.max(...boxes.map((b) => b.y + b.h)) + GPAD;
    const w = Math.max(x1 - x0, g.labelW + 2 * GPAD);
    groups.push({ id: g.id, name: g.name, x: x0 - (w - (x1 - x0)) / 2, y: y0, w, h: y1 - y0, labelW: g.labelW });
  }

  return {
    kind: G.kind,
    nodes: outNodes,
    edges: outEdges,
    groups,
    center: null,
    meta: { crossings: best, rows: rowsInfo ? rowsInfo.rows.length : 1, layerCount: maxL + 1, layerOf: Object.fromEntries(nodes.map((n) => [n.name, L.get(n.id)!])) },
    offset: { x: 0, y: 0 },
    width: 0,
    height: 0,
  };
}

/** Moves the end of a line back by d, so the head stops short of the node. */
function trimTarget(segs: Seg[], d: number): Seg[] {
  const last = segs[segs.length - 1]!;
  const prev = segs[segs.length - 2];
  if (!prev) return segs;
  const fx = last.t === 'C' ? last.x2 : last.t === 'Q' ? last.x1 : prev.x;
  const fy = last.t === 'C' ? last.y2 : last.t === 'Q' ? last.y1 : prev.y;
  const l = Math.hypot(last.x - fx, last.y - fy) || 1;
  const ux = (last.x - fx) / l, uy = (last.y - fy) / l;
  const out = segs.slice(0, -1);
  if (last.t === 'L' && l <= d) return segs;
  out.push({ ...last, x: last.x - ux * d, y: last.y - uy * d });
  return out;
}
