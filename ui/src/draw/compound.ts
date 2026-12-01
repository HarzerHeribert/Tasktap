// Groups as boxes: each group's own nodes are laid out inside its box, the boxes (and nodes in
// no group) are laid out as nodes of their own, and the lines between groups are routed around
// every node afterwards.
import { layered } from './layered.ts';
import { rerouteAll } from './route.ts';
import { flatten, mapSegs } from './geom.ts';
import type { Dir, Layout, PEdge, PGroup, PNode, Prepared, Rect, Style, Uniform, WorkEdge, WorkGroup, WorkNode } from './model.ts';

const PAD = 14, NAME = 22;

function bounds(L: Layout): Rect {
  const xs: number[] = [], ys: number[] = [];
  for (const n of L.nodes) { xs.push(n.x - n.w / 2, n.x + n.w / 2); ys.push(n.y - n.h / 2, n.y + n.h / 2); }
  for (const e of L.edges) {
    if (e.label) { xs.push(e.label.x, e.label.x + e.label.w); ys.push(e.label.y, e.label.y + e.label.h); }
    for (const p of flatten(e.segs)) { xs.push(p.x); ys.push(p.y); }
  }
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

type Part = { g: PGroup; Li: Layout; b: Rect; w: number; h: number; idx: number };

export function compound(G: Prepared, o: { dir: Dir; inner: Dir; style: Style; uniform?: Uniform }): Layout | null {
  if (!G.groups.length) return null;
  const gOf = new Map<string, string | null>(G.nodes.map((n) => [n.id, n.group || null]));
  const inner = new Map<string, PEdge[]>(G.groups.map((g) => [g.id, []]));
  const cross: PEdge[] = [];
  for (const e of G.edges) {
    const ga = gOf.get(e.from), gb = gOf.get(e.to);
    if (ga && ga === gb) inner.get(ga)!.push(e); else cross.push(e);
  }
  const parts = new Map<string, Part>();
  for (const g of G.groups) {
    const members = G.nodes.filter((n) => n.group === g.id);
    if (!members.length) continue;
    const Li = layered({ kind: G.kind, nodes: members, edges: inner.get(g.id)!, groups: [] }, { dir: o.inner, style: o.style, uniform: o.uniform });
    const b = bounds(Li);
    const w = Math.max(b.w + 2 * PAD, g.labelW + 2 * PAD), h = b.h + 2 * PAD + NAME;
    parts.set(g.id, { g, Li, b, w, h, idx: Math.min(...members.map((n) => n.idx)) });
  }
  // The top level: one node per group, one per loose node; one edge per pair that talks, sized
  // so the gap between them has room for the widest word that crosses it.
  const boxNodes: PNode[] = [...parts.values()].map((p) => ({ id: p.g.id, idx: p.idx, name: p.g.name, lines: [], w: p.w, h: p.h, rx: 10, subject: false, band: 0 }));
  const top: PNode[] = [...boxNodes, ...G.nodes.filter((n) => !n.group)].sort((a, b) => a.idx - b.idx);
  const pairs = new Map<string, { from: string; to: string; w: number; h: number }>();
  for (const e of cross) {
    const a = gOf.get(e.from) || e.from, b = gOf.get(e.to) || e.to;
    if (a === b) continue;
    const k = a + '>' + b;
    if (!pairs.has(k)) pairs.set(k, { from: a, to: b, w: 0, h: 0 });
    const p = pairs.get(k)!;
    if (e.label) { p.w = Math.max(p.w, e.label.w); p.h += e.label.h + 10; }
  }
  const topEdges: PEdge[] = [...pairs.values()].map((p, i) => ({ id: 't' + i, idx: i, from: p.from, to: p.to, label: p.w ? { w: p.w + 24, h: p.h, lines: [] } : null, dashed: false }));
  const T = layered({ kind: G.kind, nodes: top, edges: topEdges, groups: [] }, { dir: o.dir, style: 'orthogonal' });
  const at = new Map<string, WorkNode>(T.nodes.map((n) => [n.id, n]));
  const nodes: WorkNode[] = [], edges: WorkEdge[] = [], groups: WorkGroup[] = [];
  for (const p of parts.values()) {
    const box = at.get(p.g.id)!;
    const x0 = box.x - p.w / 2, y0 = box.y - p.h / 2;
    const dx = x0 + (p.w - p.b.w) / 2 - p.b.x, dy = y0 + PAD + NAME - p.b.y;
    for (const n of p.Li.nodes) nodes.push({ ...n, x: n.x + dx, y: n.y + dy });
    for (const e of p.Li.edges) edges.push({ ...e, segs: mapSegs(e.segs, (x, y) => ({ x: x + dx, y: y + dy })), label: e.label ? { ...e.label, x: e.label.x + dx, y: e.label.y + dy } : null });
    groups.push({ id: p.g.id, name: p.g.name, x: x0, y: y0, w: p.w, h: p.h, labelW: p.g.labelW });
  }
  for (const n of G.nodes.filter((m) => !m.group)) { const t = at.get(n.id)!; nodes.push({ ...n, x: t.x, y: t.y }); }
  const L: Layout = { kind: G.kind, nodes, edges, groups, center: null, meta: { compound: true }, offset: { x: 0, y: 0 }, width: 0, height: 0 };
  for (const e of cross) L.edges.push({ id: e.id, from: e.from, to: e.to, segs: [], label: null, needsLabel: !!e.label, e, head: [] });
  rerouteAll(L, 'orthogonal', new Set(cross.map((e) => e.id)));
  return L;
}
