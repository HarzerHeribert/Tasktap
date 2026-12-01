// Words for lines that have no column of their own (ring, wrapped flows, hand-placed nodes):
// tried along the line from its middle outward, on the outer side first, at the first place that
// touches no node, no other word and no line.
import { flatten, inflate, overlaps, segHitsRect, boxOf } from './geom.ts';
import type { Label, Layout, Pt, Rect, WorkEdge } from './model.ts';

type Poly = { id: string; pts: Pt[] };

export function collisions(box: Rect, L: Pick<Layout, 'nodes' | 'edges' | 'groups'>, self: WorkEdge, polys: Poly[]): number {
  let c = 0;
  for (const n of L.nodes) if (overlaps(inflate(box, 4), boxOf(n))) c++;
  for (const e of L.edges) if (e.label && e !== self && overlaps(inflate(box, 3), e.label)) c++;
  for (const g of L.groups || []) {
    const lb = { x: g.nameX != null ? g.nameX - 4 : g.x, y: g.y, w: g.labelW + 24, h: 22 };
    if (overlaps(box, lb)) c++;
    // A word sits inside a group's box or outside it, never on its border.
    const b = inflate(box, 2);
    const inside = b.x >= g.x && b.x + b.w <= g.x + g.w && b.y >= g.y && b.y + b.h <= g.y + g.h;
    if (overlaps(b, g) && !inside) c++;
  }
  const inner = inflate(box, 1.5);
  for (const p of polys) {
    for (let i = 0; i + 1 < p.pts.length; i++) if (segHitsRect(p.pts[i]!, p.pts[i + 1]!, inner)) { c++; break; }
  }
  return c;
}

const boxDist = (b: Rect, p: Pt): number => Math.hypot(Math.max(b.x - p.x, 0, p.x - b.x - b.w), Math.max(b.y - p.y, 0, p.y - b.y - b.h));
function dense(pts: Pt[]): Pt[] {
  const out: Pt[] = [pts[0]!];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}
/** True when some other line passes nearer to the word than its own line does. */
export function ambiguous(box: Rect, ownId: string, samples: Poly[]): boolean {
  let own = Infinity, other = Infinity;
  for (const s of samples) for (const p of s.pts) { const d = boxDist(box, p); if (s.id === ownId) own = Math.min(own, d); else other = Math.min(other, d); }
  return other < own - 0.5;
}

/** Places the word of every line that still needs one; returns how many found no clear place. */
export function placeLabels(L: Pick<Layout, 'nodes' | 'edges' | 'groups' | 'center'>): number {
  const polys: Poly[] = L.edges.map((e) => ({ id: e.id, pts: flatten(e.segs, 24) }));
  const samples: Poly[] = polys.map((p) => ({ id: p.id, pts: dense(p.pts) }));
  const cx = L.center ? L.center.x : L.nodes.reduce((s, n) => s + n.x, 0) / L.nodes.length;
  const cy = L.center ? L.center.y : L.nodes.reduce((s, n) => s + n.y, 0) / L.nodes.length;
  let unplaced = 0;
  for (const e of L.edges.filter((x) => x.needsLabel)) {
    const { w, h, lines } = e.e.label!;
    const pts = polys.find((p) => p.id === e.id)!.pts;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
    const total = cum[cum.length - 1]!;
    const at = (t: number): { x: number; y: number; tx: number; ty: number } => {
      const d = t * total;
      let i = 1;
      while (i < cum.length - 1 && cum[i]! < d) i++;
      const a = pts[i - 1]!, b = pts[i]!;
      const f = (d - cum[i - 1]!) / ((cum[i]! - cum[i - 1]!) || 1);
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx: (b.x - a.x) / l, ty: (b.y - a.y) / l };
    };
    const ts = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.12, 0.88];
    let best: Rect | null = null, bestCost = Infinity, idx = 0;
    search: for (const dist of [5, 10, 18]) for (const t of ts) for (const side of e.inward ? [-1, 1] : [1, -1]) {
      const p = at(t);
      let nx = -p.ty, ny = p.tx;
      if (nx * (p.x - cx) + ny * (p.y - cy) < 0) { nx = -nx; ny = -ny; }
      if (Math.abs(nx * (p.x - cx) + ny * (p.y - cy)) < 1 && ny > 0) { nx = -nx; ny = -ny; }
      nx *= side; ny *= side;
      const ext = (Math.abs(nx) * w) / 2 + (Math.abs(ny) * h) / 2;
      const c = { x: p.x + nx * (dist + ext), y: p.y + ny * (dist + ext) };
      const box = { x: c.x - w / 2, y: c.y - h / 2, w, h };
      const cost = collisions(box, L, e, polys) * 1000 + (ambiguous(box, e.id, samples) ? 400 : 0) + idx++;
      if (cost < bestCost) { bestCost = cost; best = box; }
      if (cost < 400) break search;
    }
    if (bestCost >= 1000) unplaced++;
    const placed: Label = { ...best!, lines };
    e.label = placed;
    e.needsLabel = false;
  }
  return unplaced;
}
