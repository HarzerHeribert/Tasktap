// A ring for small state machines (3 to 6 states that one cycle can visit): the cycle runs along
// a top row to the right and back along a bottom row, which gives the hand-drawn triangle for
// three states and a loop of two rows for more. Words are placed afterwards along their curves.
import { boundary, flatten, insideShape } from './geom.ts';
import type { Label, Layout, PEdge, Prepared, Seg, WorkEdge, WorkNode } from './model.ts';

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}
const pairKey = (a: string, b: string): string => (a < b ? a + '|' + b : b + '|' + a);

export function ring(G: Prepared, o: { rowGap: number }): Layout | null {
  const nodes = G.nodes;
  if (nodes.length < 3 || nodes.length > 8) return null;
  const edges = G.edges.filter((e) => e.from !== e.to);
  const loops = G.edges.filter((e) => e.from === e.to);
  const ids = nodes.map((x) => x.id);
  const order = new Map(ids.map((id, i) => [id, i]));
  const ord = (id: string): number => order.get(id)!;
  const nb = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  for (const e of edges) { nb.get(e.from)!.add(e.to); nb.get(e.to)!.add(e.from); }
  // Every simple cycle of 3 to 6 states; the longest one that leaves only states hanging off it wins.
  const cycles: string[][] = [];
  for (const s of ids) {
    const walk = (path: string[], seen: Set<string>): void => {
      for (const w of [...nb.get(path[path.length - 1]!)!].sort((a, b) => ord(a) - ord(b))) {
        if (w === s && path.length >= 3) { cycles.push([...path]); continue; }
        if (seen.has(w) || ord(w) < ord(s) || path.length >= 6) continue;
        seen.add(w); path.push(w); walk(path, seen); path.pop(); seen.delete(w);
      }
    };
    walk([s], new Set([s]));
  }
  const along = (c: string[]): number => { let k = 0; for (let i = 0; i < c.length; i++) if (edges.some((e) => e.from === c[i] && e.to === c[(i + 1) % c.length])) k++; return k; };
  let cyc: string[] | null = null, hang: [string, string][] | null = null, best: [number, number, number] | null = null;
  for (const c of cycles) {
    const rest = ids.filter((id) => !c.includes(id));
    const attach = rest.map((id) => [...nb.get(id)!].filter((w) => c.includes(w)).sort((a, b) => ord(a) - ord(b))[0]);
    if (attach.some((a) => !a) || new Set(attach).size < attach.length) continue;
    const key: [number, number, number] = [c.length, along(c), c[0] === ids[0] ? 1 : 0];
    if (!best || key[0] > best[0] || (key[0] === best[0] && (key[1] > best[1] || (key[1] === best[1] && key[2] > best[2])))) { best = key; cyc = c; hang = rest.map((id, i) => [id, attach[i]!]); }
  }
  if (!cyc || !hang) return null;
  const cycle = cyc;
  const n = cycle.length;
  const byId = new Map<string, WorkNode>(nodes.map((x) => [x.id, { ...x, x: 0, y: 0 }]));
  const node = (id: string): WorkNode => byId.get(id)!;
  const t = Math.ceil(n / 2);
  const top = cycle.slice(0, t).map(node);
  const bottom = cycle.slice(t).reverse().map(node);
  const between = (a: WorkNode, b: WorkNode): PEdge[] => edges.filter((e) => pairKey(e.from, e.to) === pairKey(a.id, b.id));
  const need = (a: WorkNode, b: WorkNode): number => {
    const ws = between(a, b).map((e) => (e.label ? e.label.w : 0));
    return Math.max(56, ...ws.map((w) => w + 32));
  };
  // Horizontal places: top row by its own words, bottom row under the top's gaps or columns.
  const gaps = top.slice(1).map((b, i) => need(top[i]!, b));
  const place = (): void => {
    let x = 0;
    top.forEach((a, i) => { if (i) x += top[i - 1]!.w / 2 + gaps[i - 1]! + a.w / 2; a.x = x; });
    if (bottom.length === top.length) bottom.forEach((b, i) => (b.x = top[i]!.x));
    else bottom.forEach((b, i) => (b.x = (top[i]!.x + top[i + 1]!.x) / 2));
  };
  place();
  for (let round = 0; round < 3; round++) {
    let grew = false;
    for (let i = 0; i + 1 < bottom.length; i++) {
      const a = bottom[i]!, b = bottom[i + 1]!;
      const want = a.w / 2 + need(a, b) + b.w / 2;
      const have = b.x - a.x;
      if (have < want - 0.5) { const gi = Math.min(i, gaps.length - 1); gaps[gi] = gaps[gi]! + (want - have); grew = true; }
    }
    if (!grew) break;
    place();
  }
  const hTop = Math.max(...top.map((a) => a.h)), hBottom = Math.max(...bottom.map((a) => a.h));
  top.forEach((a) => (a.y = 0));
  bottom.forEach((b) => (b.y = hTop / 2 + o.rowGap + hBottom / 2));
  const ringNodes = [...top, ...bottom];
  const cx = ringNodes.reduce((s, a) => s + a.x, 0) / n, cy = ringNodes.reduce((s, a) => s + a.y, 0) / n;
  const rowOf = new Map<string, number>([...top.map((a): [string, number] => [a.id, 0]), ...bottom.map((b): [string, number] => [b.id, 1])]);
  // A state hanging off the ring sits beside its ring state: outside the row's end, else above or below.
  const taken = new Set<string>();
  const pend: WorkNode[] = [];
  for (const [id, at] of hang) {
    const p = node(id), a = node(at);
    const row = rowOf.get(at) === 0 ? top : bottom;
    const gap = need(a, p);
    const stack = 56 + Math.max(0, ...between(a, p).map((e) => (e.label ? e.label.h : 0)));
    const spots: [string, number, number][] = [];
    if (row[0] === a) spots.push(['left', a.x - a.w / 2 - gap - p.w / 2, a.y]);
    if (row[row.length - 1] === a) spots.push(['right', a.x + a.w / 2 + gap + p.w / 2, a.y]);
    spots.push(['out', a.x, rowOf.get(at) === 0 ? a.y - a.h / 2 - stack - p.h / 2 : a.y + a.h / 2 + stack + p.h / 2]);
    const spot = spots.find((s) => !taken.has(at + s[0])) || spots[spots.length - 1]!;
    taken.add(at + spot[0]);
    p.x = spot[1]; p.y = spot[2];
    rowOf.set(id, rowOf.get(at)!);
    pend.push(p);
  }
  const all = [...ringNodes, ...pend];
  const onRing = new Set(cycle);

  const out: WorkEdge[] = [];
  const pairs = new Map<string, PEdge[]>();
  for (const e of edges) { const k = pairKey(e.from, e.to); if (!pairs.has(k)) pairs.set(k, []); pairs.get(k)!.push(e); }
  for (const list of pairs.values()) {
    list.forEach((e, j) => {
      const a = node(e.from), b = node(e.to);
      const sameRow = Math.abs(a.y - b.y) < 1;
      const ia = cycle.indexOf(a.id), ib = cycle.indexOf(b.id);
      const hanging = hang.some(([p, at]) => (p === a.id && at === b.id) || (p === b.id && at === a.id));
      const neighbours = hanging || (onRing.has(a.id) && onRing.has(b.id) && (Math.abs(ia - ib) === 1 || Math.abs(ia - ib) === n - 1));
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      let nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }
      const k = list.length;
      const base = k === 1 ? (sameRow || !neighbours ? 0 : 0.12) : [0.16, -0.16, 0.3, -0.3][j] ?? 0;
      const tries = [base, ...(neighbours ? [] : [0.2, -0.2, 0.35, -0.35])];
      let segs: Seg[] = [];
      let inward = base < 0;
      for (const bow of tries) {
        const c = { x: mx + nx * bow * len, y: my + ny * bow * len };
        const p = bow === 0 ? boundary(a, b.x, b.y) : boundary(a, c.x, c.y);
        const q = bow === 0 ? boundary(b, a.x, a.y, 3) : boundary(b, c.x, c.y, 3);
        const s: Seg[] = bow === 0 ? [{ t: 'M', ...p }, { t: 'L', ...q }] : [{ t: 'M', ...p }, { t: 'Q', x1: c.x, y1: c.y, ...q }];
        const pts = flatten(s);
        const hits = all.some((m) => m.id !== a.id && m.id !== b.id && pts.some((pt) => insideShape(pt, m, -4)));
        segs = s;
        inward = bow < 0;
        if (!hits) break;
      }
      out.push({ id: e.id, from: e.from, to: e.to, segs, label: null, needsLabel: !!e.label, inward, e, head: [] });
    });
  }
  for (const e of loops) {
    const a = node(e.from);
    const up = rowOf.get(a.id) === 0 ? -1 : 1;
    const edgeY = a.y + (up * a.h) / 2;
    const segs: Seg[] = [{ t: 'M', x: a.x - 9, y: edgeY }, { t: 'C', x1: a.x - 22, y1: edgeY + up * 28, x2: a.x + 22, y2: edgeY + up * 28, x: a.x + 9, y: edgeY + up * 3 }];
    const lab = e.label;
    const label: Label | null = lab ? { x: a.x - lab.w / 2, y: up < 0 ? edgeY - 26 - lab.h : edgeY + 26, w: lab.w, h: lab.h, lines: lab.lines } : null;
    out.push({ id: e.id, from: e.from, to: e.to, segs, label, needsLabel: false, loop: true, e, done: true, head: [] });
  }
  return { kind: G.kind, nodes: all.map((a) => ({ ...a })), edges: out, groups: [], center: { x: cx, y: cy }, meta: { rowGap: o.rowGap }, offset: { x: 0, y: 0 }, width: 0, height: 0 };
}
