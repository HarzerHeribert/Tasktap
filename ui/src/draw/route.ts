// Lines between nodes that stand where a person put them: a direct curve when it clears every
// node, else the shortest orthogonal way around them with few bends (A* over the gaps).
import { boxOf, inflate, inRect, segHitsRect, flatten, insideShape, rounded } from './geom.ts';
import type { Layout, Pt, Rect, Seg, Style, WorkNode } from './model.ts';

const MARGIN = 10;
const TURN = 28;

type Side = 'R' | 'L' | 'B' | 'T';
type Used = { a: Pt; b: Pt };

function sideToward(a: WorkNode, b: WorkNode): Side {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) / (a.w / 2 + b.w / 2 + 1) >= Math.abs(dy) / (a.h / 2 + b.h / 2 + 1)) return dx >= 0 ? 'R' : 'L';
  return dy >= 0 ? 'B' : 'T';
}
const DIRS: Record<Side, [number, number]> = { R: [1, 0], L: [-1, 0], B: [0, 1], T: [0, -1] };
const portAt = (n: WorkNode, side: Side, off: number): Pt => {
  if (side === 'R') return { x: n.x + n.w / 2, y: n.y + off };
  if (side === 'L') return { x: n.x - n.w / 2, y: n.y + off };
  if (side === 'B') return { x: n.x + off, y: n.y + n.h / 2 };
  return { x: n.x + off, y: n.y - n.h / 2 };
};

type Step = { i: number; j: number; d: number; g: number; f: number; prev: Step | null };

function astar(sa: Pt, sb: Pt, obstacles: Rect[], used: Used[] = []): { pts: Pt[]; cost: number } | null {
  // A step along a line already routed costs more, so lines keep apart where there is room.
  const shared = (p: Pt, q: Pt): number => {
    let len = 0;
    for (const u of used) {
      if (p.y === q.y && u.a.y === u.b.y && Math.abs(u.a.y - p.y) < 3) len += Math.max(0, Math.min(Math.max(p.x, q.x), Math.max(u.a.x, u.b.x)) - Math.max(Math.min(p.x, q.x), Math.min(u.a.x, u.b.x)));
      else if (p.x === q.x && u.a.x === u.b.x && Math.abs(u.a.x - p.x) < 3) len += Math.max(0, Math.min(Math.max(p.y, q.y), Math.max(u.a.y, u.b.y)) - Math.max(Math.min(p.y, q.y), Math.min(u.a.y, u.b.y)));
    }
    return len;
  };
  const xsSet = new Set([sa.x, sb.x]), ysSet = new Set([sa.y, sb.y]);
  for (const r of obstacles) { xsSet.add(r.x); xsSet.add(r.x + r.w); ysSet.add(r.y); ysSet.add(r.y + r.h); }
  const mids = (s: Set<number>): number[] => {
    const v = [...s].sort((a, b) => a - b);
    const out = [...v];
    for (let i = 0; i + 1 < v.length; i++) out.push((v[i]! + v[i + 1]!) / 2);
    return [...new Set(out)].sort((a, b) => a - b);
  };
  const xs = mids(xsSet), ys = mids(ysSet);
  const blocked = (p: Pt): boolean => obstacles.some((r) => inRect(p, r));
  const ix0 = xs.indexOf(sa.x), iy0 = ys.indexOf(sa.y), ix1 = xs.indexOf(sb.x), iy1 = ys.indexOf(sb.y);
  const key = (i: number, j: number, d: number): number => (i * ys.length + j) * 5 + d;
  const open: Step[] = [{ i: ix0, j: iy0, d: 4, g: 0, f: 0, prev: null }];
  const bestG = new Map<number, number>([[key(ix0, iy0, 4), 0]]);
  const steps: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (open.length) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift()!;
    if (cur.i === ix1 && cur.j === iy1) {
      const pts: Pt[] = [];
      for (let s: Step | null = cur; s; s = s.prev) pts.unshift({ x: xs[s.i]!, y: ys[s.j]! });
      return { pts, cost: cur.g };
    }
    steps.forEach(([di, dj], d) => {
      const i = cur.i + di, j = cur.j + dj;
      if (i < 0 || j < 0 || i >= xs.length || j >= ys.length) return;
      const p = { x: xs[cur.i]!, y: ys[cur.j]! }, q = { x: xs[i]!, y: ys[j]! };
      if (blocked(q) && !(i === ix1 && j === iy1)) return;
      if (obstacles.some((r) => segHitsRect(p, q, r))) return;
      const g = cur.g + Math.hypot(q.x - p.x, q.y - p.y) + (cur.d !== 4 && cur.d !== d ? TURN : 0) + 2 * shared(p, q);
      const k = key(i, j, d);
      const known = bestG.get(k);
      if (known !== undefined && known <= g) return;
      bestG.set(k, g);
      open.push({ i, j, d, g, f: g + Math.abs(xs[ix1]! - q.x) + Math.abs(ys[iy1]! - q.y), prev: cur });
    });
  }
  return null;
}

/** Routes the lines of every node pair (or only those in `only`) around all nodes. */
export function rerouteAll(L: Pick<Layout, 'nodes' | 'edges' | 'groups'>, style: Style, only: Set<string> | null = null): void {
  const nodes = new Map(L.nodes.map((n) => [n.id, n]));
  const plain = L.edges.filter((e) => !e.loop && (!only || only.has(e.id)));
  const used: Used[] = [];
  const names = (L.groups || []).map((g) => ({ x: (g.nameX ?? g.x + 12) - 4, y: g.y + 4, w: g.labelW + 8, h: 18 }));
  // Sides first, then spread the lines that share a side.
  const ends = plain.map((e) => {
    const a = nodes.get(e.from)!, b = nodes.get(e.to)!;
    return { e, a, b, sa: sideToward(a, b), sb: sideToward(b, a) };
  });
  const offs = new Map<string, number>();
  type Use = { x: (typeof ends)[number]; other: WorkNode; end: string; s: Side; n: WorkNode };
  const bySide = new Map<string, Use[]>();
  for (const x of ends) {
    const uses: [WorkNode, Side, WorkNode, string][] = [[x.a, x.sa, x.b, 'a'], [x.b, x.sb, x.a, 'b']];
    for (const [n, s, other, end] of uses) {
      const k = n.id + s;
      if (!bySide.has(k)) bySide.set(k, []);
      bySide.get(k)!.push({ x, other, end, s, n });
    }
  }
  for (const list of bySide.values()) {
    const first = list[0]!;
    const horiz = first.s === 'T' || first.s === 'B';
    list.sort((p, q) => (horiz ? p.other.x - q.other.x : p.other.y - q.other.y));
    const span = (horiz ? first.n.w : first.n.h) - 16;
    const step = list.length > 1 ? Math.min(10, span / (list.length - 1)) : 0;
    list.forEach((it, j) => offs.set(it.x.e.id + it.end, (j - (list.length - 1) / 2) * step));
  }
  for (const { e, a, b, sa, sb } of ends) {
    const pa = portAt(a, sa, offs.get(e.id + 'a')!), pb = portAt(b, sb, offs.get(e.id + 'b')!);
    let segs: Seg[] | null = null;
    if (style === 'curved') {
      const [dax, day] = DIRS[sa], [dbx, dby] = DIRS[sb];
      const d = Math.max(30, Math.hypot(pb.x - pa.x, pb.y - pa.y) / 2.5);
      const s: Seg[] = [{ t: 'M', ...pa }, { t: 'C', x1: pa.x + dax * d, y1: pa.y + day * d, x2: pb.x + dbx * d, y2: pb.y + dby * d, x: pb.x, y: pb.y }];
      const pts = flatten(s, 24).slice(2, -2);
      const clear = !pts.some((p) => L.nodes.some((n) => insideShape(p, n, -3)));
      if (clear) segs = s;
    }
    if (!segs) {
      const obstacles = [...L.nodes.map((n) => inflate(boxOf(n), MARGIN - 1)), ...names];
      const sides: Side[] = ['R', 'L', 'B', 'T'];
      type Combo = [Side, Side, Pt, Pt];
      const own: Combo = [sa, sb, pa, pb];
      const others = sides.flatMap((x) => sides.map((y): Combo => [x, y, portAt(a, x, 0), portAt(b, y, 0)])).filter(([x, y]) => x !== sa || y !== sb)
        .sort((p, q) => Math.abs(p[2].x - p[3].x) + Math.abs(p[2].y - p[3].y) - Math.abs(q[2].x - q[3].x) - Math.abs(q[2].y - q[3].y));
      const combos: Combo[] = [own, ...others];
      let pts: Pt[] | null = null;
      for (const [x, y, p1, p2] of combos.slice(0, 8)) {
        const [dax, day] = DIRS[x], [dbx, dby] = DIRS[y];
        const s1 = { x: p1.x + dax * MARGIN, y: p1.y + day * MARGIN }, s2 = { x: p2.x + dbx * MARGIN, y: p2.y + dby * MARGIN };
        if (obstacles.some((r) => inRect(s1, r) || inRect(s2, r))) continue;
        const found = astar(s1, s2, obstacles, used);
        if (found) { pts = [p1, ...found.pts, p2]; break; }
      }
      if (!pts) { const [dax, day] = DIRS[sa], [dbx, dby] = DIRS[sb]; pts = [pa, { x: pa.x + dax * MARGIN, y: pa.y + day * MARGIN }, { x: pb.x + dbx * MARGIN, y: pb.y + dby * MARGIN }, pb]; }
      for (let i = 1; i < pts.length; i++) used.push({ a: pts[i - 1]!, b: pts[i]! });
      segs = rounded(pts, style === 'curved' ? 14 : 10);
    }
    e.segs = trimEnd(segs, 3);
    e.label = null;
    e.needsLabel = !!e.e.label;
  }
}

function trimEnd(segs: Seg[], d: number): Seg[] {
  const last = segs[segs.length - 1]!, prev = segs[segs.length - 2]!;
  const fx = last.t === 'C' ? last.x2 : last.t === 'Q' ? last.x1 : prev.x;
  const fy = last.t === 'C' ? last.y2 : last.t === 'Q' ? last.y1 : prev.y;
  const l = Math.hypot(last.x - fx, last.y - fy) || 1;
  if (last.t === 'L' && l <= d) return segs;
  return [...segs.slice(0, -1), { ...last, x: last.x - ((last.x - fx) / l) * d, y: last.y - ((last.y - fy) / l) * d }];
}
