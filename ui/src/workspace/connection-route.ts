import type { Box, XY } from './board-view.ts';
export type Side = 'top' | 'right' | 'bottom' | 'left';
export const normals: Record<Side, XY> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
export const sides = Object.keys(normals) as Side[];
/** `head`: the tie ends in a head, so its line stops a little short of the tip. */
export type Link = { key: string; from: string; to: string; startSide?: Side; endSide?: Side; head?: boolean };
export type Route = {
  above?: boolean;
  corners: XY[];
  arrivalAngle: number;
  d: string;
  points: XY[];
  from: XY;
  to: XY;
  startSide: Side;
  endSide: Side;
};
const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
const center = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const mix = (a: XY, b: XY, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const out = (p: XY, s: Side, n: number) => ({ x: p.x + normals[s].x * n, y: p.y + normals[s].y * n });
const at = (p: XY) => p.x.toFixed(2) + ' ' + p.y.toFixed(2);
const horizontal = (s: Side) => !!normals[s].x;
const expand = (b: Box, n: number) => ({ x: b.x - n, y: b.y - n, w: b.w + 2 * n, h: b.h + 2 * n });
const inside = (p: XY, b: Box) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
function port(b: Box, side: Side, fraction = 0.5): XY {
  const span = horizontal(side) ? b.h : b.w;
  const bevel = Math.min(10, span / 4);
  const offset = bevel + (span - 2 * bevel) * fraction;
  return horizontal(side)
    ? { x: b.x + (side === 'right' ? b.w : 0), y: b.y + offset }
    : { x: b.x + offset, y: b.y + (side === 'bottom' ? b.h : 0) };
}
// Test the open interior. Walking along a boundary of the clearance envelope is allowed.
function crosses(a: XY, b: XY, box: Box) {
  let enter = 0,
    leave = 1;
  for (const axis of ['x', 'y'] as const) {
    const lo = box[axis] + 0.001,
      hi = box[axis] + (axis === 'x' ? box.w : box.h) - 0.001;
    const delta = b[axis] - a[axis];
    if (!delta) {
      if (a[axis] <= lo || a[axis] >= hi) return false;
      continue;
    }
    const u = (lo - a[axis]) / delta,
      v = (hi - a[axis]) / delta;
    enter = Math.max(enter, Math.min(u, v));
    leave = Math.min(leave, Math.max(u, v));
    if (enter >= leave) return false;
  }
  return true;
}
// “Same page”, the drawings: a tie is the drawings' one line, orthogonal with rounded elbows. It leaves its card at a
// right angle through a short stub, runs through free paper with as few elbows as it can, and enters the other card
// at a right angle; a card in the way is gone round.
const STUB = 18;
const ELBOW = 10;
const GAP = 16;
type Stroke = { ends: [End, End]; walls: Box[]; endpoints: Box[]; above: boolean };
const manhattan = (pts: XY[]) => pts.slice(1).reduce((n, p, i) => n + Math.abs(p.x - pts[i]!.x) + Math.abs(p.y - pts[i]!.y), 0);
function simplify(pts: XY[]) {
  const clean: XY[] = [];
  for (const p of pts) {
    const last = clean.at(-1);
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    clean.push(p);
  }
  return clean.filter((b, i) => {
    const a = clean[i - 1], c = clean[i + 1];
    return !a || !c || Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) > 0.01;
  });
}
const bends = (pts: XY[]) => Math.max(0, pts.length - 2);
/** Runs between two elbows too short for both to be round at the elbow's radius (8 at least). */
const cramped = (pts: XY[]) => pts.slice(1).filter((p, i) => {
  const ends = (i === 0 ? 1 : 2) - (i === pts.length - 2 ? 1 : 0);
  return ends > 0 && distance(pts[i]!, p) < 8 * ends;
}).length;
/** The orthogonal way from p, leaving through side s, to q, entering through side t, clear of the walls. */
function orthogonal(p: XY, s: Side, q: XY, t: Side, walls: Box[], endpoints: Box[]): XY[] {
  // Close cards that face each other share the room between them.
  const gap = opposite[s] === t ? normals[s].x * (q.x - p.x) + normals[s].y * (q.y - p.y) : Infinity;
  const stub = gap > 0 ? Math.min(STUB, gap / 2) : STUB;
  const a = out(p, s, stub), b = out(q, t, stub);
  // Only the cards near the way are in it.
  const lo = { x: Math.min(a.x, b.x) - 240, y: Math.min(a.y, b.y) - 240 }, hi = { x: Math.max(a.x, b.x) + 240, y: Math.max(a.y, b.y) + 240 };
  const near = (w: Box) => w.x < hi.x && w.x + w.w > lo.x && w.y < hi.y && w.y + w.h > lo.y;
  const local = walls.filter(near).map((w) => expand(w, 4)), own = endpoints.map((w) => expand(w, 2));
  const blocks = (pts: XY[]) => {
    for (let i = 1; i < pts.length; i++) {
      const u = pts[i - 1]!, v = pts[i]!;
      if (local.some((w) => crosses(u, v, w))) return true;
      // Past the stubs the line keeps off its own two cards.
      if (i > 1 && i < pts.length - 1 && own.some((w) => crosses(u, v, w))) return true;
    }
    return false;
  };
  // The line never turns straight back into the card it leaves or the card it enters.
  const turnsBack = (pts: XY[]) => {
    const first = pts[2], last = pts[pts.length - 3];
    const back = (from: XY, to: XY | undefined, side: Side) =>
      !!to && normals[side].x * (to.x - from.x) + normals[side].y * (to.y - from.y) < -0.01;
    return back(a, first, s) || back(b, last, t);
  };
  const ways = (xs: number[], ys: number[]) => {
    const list: XY[][] = [
      [a, { x: b.x, y: a.y }, b],
      [a, { x: a.x, y: b.y }, b],
    ];
    for (const x of xs) list.push([a, { x, y: a.y }, { x, y: b.y }, b]);
    for (const y of ys) list.push([a, { x: a.x, y }, { x: b.x, y }, b]);
    for (const x of xs) for (const y of ys) {
      list.push([a, { x: a.x, y }, { x, y }, { x, y: b.y }, b]);
      list.push([a, { x, y: a.y }, { x, y }, { x: b.x, y }, b]);
    }
    return list;
  };
  let best: XY[] | undefined, cost = Infinity;
  const consider = (list: XY[][]) => {
    for (const mid of list) {
      const pts = simplify([p, ...mid, q]);
      if (turnsBack([p, ...mid, q]) || blocks(pts)) continue;
      const c = manhattan(pts) + 24 * bends(pts) + 30 * cramped(pts);
      if (c < cost) { cost = c; best = pts; }
    }
  };
  const simple = ways([(a.x + b.x) / 2], [(a.y + b.y) / 2]);
  consider(simple);
  if (!best || cramped(best)) {
    // Round the cards in the way: lines along their sides, a little apart. First the cards the simple ways run into,
    // then, if that is not enough, the nearest few.
    const hit = (w: Box) => simple.some((mid) => { const pts = [p, ...mid, q]; return pts.some((v, i) => i > 0 && crosses(pts[i - 1]!, v, w)); });
    const around = (ws: Box[]) => consider(ways([...new Set(ws.flatMap((w) => [w.x - GAP, w.x + w.w + GAP]))], [...new Set(ws.flatMap((w) => [w.y - GAP, w.y + w.h + GAP]))]));
    const blockers = [...local, ...own].filter(hit);
    around(blockers);
    if (!best) {
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      around([...local, ...own].sort((u, v) => distance(center(u), mid) - distance(center(v), mid)).slice(0, 6));
    }
  }
  return best ?? simplify([p, a, { x: b.x, y: a.y }, b, q]);
}
/** The path's words for SVG: straight runs and a rounded elbow at every corner. */
export function rounded(pts: XY[], trim: number, radius = ELBOW) {
  const last = pts.length - 1;
  const end = pts[last]!, before = pts[last - 1]!;
  const len = distance(before, end);
  const stop = len && trim ? mix(end, before, trim / len) : end;
  let d = 'M' + at(pts[0]!);
  const points: XY[] = [pts[0]!];
  for (let i = 1; i < last; i++) {
    const a = pts[i - 1]!, b = pts[i]!, c = i + 1 === last ? stop : pts[i + 1]!;
    const r = Math.min(radius, distance(a, b) / 2, distance(b, c) / 2);
    const p1 = mix(b, a, r / (distance(a, b) || 1)), p2 = mix(b, c, r / (distance(b, c) || 1));
    d += ' L' + at(p1) + ' Q' + at(b) + ' ' + at(p2);
    points.push(p1);
    for (let k = 1; k <= 6; k++) {
      const u = k / 6;
      points.push(mix(mix(p1, b, u), mix(b, p2, u), u));
    }
  }
  d += ' L' + at(stop);
  points.push(end);
  return { d, points };
}
type End = {
  key: string;
  side: Side;
  order: number;
  fraction: number;
  low: number;
  high: number;
  id: string;
};
// Restrict the usable span when another card covers just part of a side.
// Include the short outward approach so a tangent never skims the neighbour.
function freeSpans(box: Box, side: Side, boxes: Box[]) {
  const a = port(box, side, 0),
    b = port(box, side, 1);
  const axis = horizontal(side) ? 'y' : 'x',
    cross = horizontal(side) ? 'x' : 'y';
  const span = b[axis] - a[axis];
  let free = [[0, 1]];
  if (!span) return free;
  const approach = out(a, side, 3);
  for (const other of boxes) {
    if (other === box) continue;
    const wall = expand(other, 3);
    if (
      Math.max(a[cross], approach[cross]) <= wall[cross] ||
      Math.min(a[cross], approach[cross]) >= wall[cross] + (cross === 'x' ? wall.w : wall.h)
    )
      continue;
    const low = (wall[axis] - a[axis]) / span,
      high = low + (axis === 'x' ? wall.w : wall.h) / span;
    free = free.flatMap(([lo, hi]) =>
      [
        [lo!, Math.min(low, hi!)],
        [Math.max(high, lo!), hi!],
      ].filter(([l, r]) => r! > l!),
    );
  }
  return free;
}
function facing(box: Box, other: Box): Side[] {
  const a = center(box),
    b = center(other),
    dx = b.x - a.x,
    dy = b.y - a.y;
  const h: Side = dx < 0 ? 'left' : 'right',
    v: Side = dy < 0 ? 'top' : 'bottom';
  const xGap = Math.abs(dx) - (box.w + other.w) / 2,
    yGap = Math.abs(dy) - (box.h + other.h) / 2;
  if ((!dx && dy) || (xGap < 0 && yGap >= 0)) return [v];
  if ((!dy && dx) || (yGap < 0 && xGap >= 0)) return [h];
  return xGap >= yGap ? [h, v] : [v, h];
}
/** What stands on a card at one of its sides (a key at its edge): a tie does not enter or leave there. Each is stretched across the side, so that the side's free spans leave it out. */
function nearSide(box: Box, side: Side, inside: Box[]): Box[] {
  const reach = 8;
  return inside.flatMap((r) => {
    if (side === 'right' && box.x + box.w - (r.x + r.w) < reach) return [{ x: r.x, y: r.y - 4, w: box.x + box.w - r.x + 4, h: r.h + 8 }];
    if (side === 'left' && r.x - box.x < reach) return [{ x: box.x - 4, y: r.y - 4, w: r.x + r.w - box.x + 4, h: r.h + 8 }];
    if (side === 'bottom' && box.y + box.h - (r.y + r.h) < reach) return [{ x: r.x - 4, y: r.y, w: r.w + 8, h: box.y + box.h - r.y + 4 }];
    if (side === 'top' && r.y - box.y < reach) return [{ x: r.x - 4, y: box.y - 4, w: r.w + 8, h: r.y + r.h - box.y + 4 }];
    return [];
  });
}
function end(id: string, key: string, box: Box, other: Box, side: Side, inside: Box[] = [], walls: Box[] = []): End {
  const spans = freeSpans(box, side, [other, ...walls, ...nearSide(box, side, inside)]).sort(([a, b], [c, d]) => d! - c! - (b! - a!));
  const [low, high] = spans[0] ?? [0, 1],
    target = center(other);
  return {
    id,
    key,
    side,
    low: low!,
    high: high!,
    fraction: (low! + high!) / 2,
    order: horizontal(side) ? target.y : target.x,
  };
}
function facingEnds(l: Link, a: Box, b: Box, keys: (key: string, box: Box) => Box[]): [End, End] {
  const starts = (l.startSide ? [l.startSide] : facing(a, b)).map((s) => end(l.key, l.from, a, b, s, keys(l.from, a)));
  const ends = (l.endSide ? [l.endSide] : facing(b, a)).map((t) => end(l.key, l.to, b, a, t, keys(l.to, b)));
  if (starts.length === 1 && ends.length === 1) return [starts[0]!, ends[0]!];
  let pair: [End, End] = [starts[0]!, ends[0]!],
    shortest = Infinity;
  for (const start of starts)
    for (const end of ends) {
      const p = port(a, start.side, start.fraction),
        q = port(b, end.side, end.fraction);
      const chord = { x: q.x - p.x, y: q.y - p.y },
        sn = normals[start.side],
        tn = normals[end.side];
      if (sn.x * chord.x + sn.y * chord.y < 0 || tn.x * chord.x + tn.y * chord.y > 0) continue;
      // Two cards apart on both axes: sides that face across a sliver narrower than two stubs leave no room for the
      // line between them, and the line would run the whole way down that sliver through whatever stands in it.
      if (opposite[start.side] === end.side && sn.x * chord.x + sn.y * chord.y < 2 * STUB) continue;
      const length = manhattan([p, out(p, start.side, STUB), out(q, end.side, STUB), q]);
      if (length < shortest) {
        shortest = length;
        pair = [start, end];
      }
    }
  return pair;
}
const contains = (a: Box, b: Box) =>
  b.w > 0 && b.h > 0 && b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

function plan(l: Link, source: Box, target: Box, boxes: Box[], words: (key: string, box: Box) => Box[], keys: (key: string, box: Box) => Box[]): Stroke {
  const walls = boxes.filter((b) => b !== source && b !== target);
  const forward = contains(source, target);
  if (!forward && !contains(target, source)) return { ends: facingEnds(l, source, target, keys), walls, endpoints: [source, target], above: false };
  // Inside a containing card the outer port faces inward on the same border, across from the inner card.
  const outer = forward ? source : target, inner = forward ? target : source;
  walls.push(...words(forward ? l.from : l.to, outer));
  const best = sides.map((side) => {
    const q = port(inner, side), axis = horizontal(side) ? 'y' : 'x';
    const lo = port(outer, side, 0)[axis], hi = port(outer, side, 1)[axis];
    const aligned = Math.max(0, Math.min(1, (q[axis] - lo) / Math.max(1, hi - lo)));
    const ends: [End, End] = [end(l.key, l.from, source, target, side), end(l.key, l.to, target, source, side)];
    ends[forward ? 0 : 1].fraction = aligned;
    ends[forward ? 1 : 0].fraction = 0.5;
    const p = port(outer, side, aligned);
    const clear = walls.every((b) => !crosses(p, q, b));
    return { stroke: { ends, walls, endpoints: [inner], above: clear }, clear, length: distance(p, q) };
  });
  return best.sort((a, b) => Number(b.clear) - Number(a.clear) || a.length - b.length)[0]!.stroke;
}
export function routeBounds(route: Route): Box {
  const xs = route.points.map((p) => p.x),
    ys = route.points.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export function routes(
  things: Map<string, Box>,
  links: Link[],
  words: (key: string, box: Box) => Box[] = () => [],
  /** The keys standing on a card, where no tie may enter or leave. */
  keys: (key: string, box: Box) => Box[] = () => [],
) {
  const boxes = [...things.values()],
    groups = new Map<string, End[]>(),
    edges = new Map<string, Stroke>();
  for (const l of links) {
    const a = things.get(l.from),
      b = things.get(l.to);
    if (!a || !b) continue;
    const stroke = plan(l, a, b, boxes, words, keys);
    for (const [i, e] of stroke.ends.entries()) {
      if (e.side !== 'bottom' || !things.has('dock:' + e.key)) continue;
      const box = i === 0 ? a : b, other = i === 0 ? b : a;
      const preferred = center(other).x < center(box).x ? 'left' : 'right';
      const alternatives: Side[] = [preferred, opposite[preferred], 'top'];
      const side = alternatives.find(s => freeSpans(box, s, [...stroke.walls, other]).length);
      stroke.ends[i] = end(l.key, e.key, box, other, side ?? preferred, keys(e.key, box), stroke.walls);
    }
    edges.set(l.key, stroke);
    for (const e of stroke.ends) {
      const group = e.key + ' ' + e.side,
        list = groups.get(group) ?? [];
      list.push(e);
      groups.set(group, list);
    }
  }
  for (const group of groups.values())
    if (group.length > 1) {
      group.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
      group.forEach((e, i) => {
        e.fraction = e.low + ((e.high - e.low) * (i + 1)) / (group.length + 1);
      });
    }
  // Where each tie leaves and enters.
  const placed = [...edges].map(([id, stroke]) => {
    const [a, b] = stroke.ends;
    const A = things.get(a.key)!, B = things.get(b.key)!;
    let p = port(A, a.side, a.fraction),
      q = port(B, b.side, b.fraction);
    const inward = stroke.endpoints.length === 1;
    // Two cards that face each other with overlapping sides are joined by straight lines, when the ties on those two
    // sides are the same ties: one line through the middle of the overlap, several side by side across it.
    const on = (e: End) => (groups.get(e.key + ' ' + e.side) ?? [e]).map((x) => x.id).sort().join(' ');
    if (!inward && opposite[a.side] === b.side && on(a) === on(b)) {
      const axis = horizontal(a.side) ? 'y' : 'x', size = axis === 'y' ? 'h' : 'w';
      const lo = Math.max(A[axis], B[axis]) + 8, hi = Math.min(A[axis] + A[size], B[axis] + B[size]) - 8;
      const bundle = groups.get(a.key + ' ' + a.side) ?? [a], i = bundle.indexOf(a), n = bundle.length;
      if (lo <= hi) {
        const v = n === 1 ? Math.min(hi, Math.max(lo, (p[axis] + q[axis]) / 2)) : lo + ((hi - lo) * (i + 1)) / (n + 1);
        p = { ...p, [axis]: v };
        q = { ...q, [axis]: v };
      }
    }
    return { id, stroke, a, b, A, B, p, q, inward };
  });
  // A jog too small for two round elbows becomes a straight line: one end moves along its side onto the other's line
  // (first the end on the side with fewer ties), when that keeps it on its side and 8 units from the other ports there.
  const portsOn = (key: string, side: Side, axis: 'x' | 'y', not: End) => placed.flatMap((o) => [
    ...(o.a !== not && o.a.key === key && o.a.side === side ? [o.p[axis]] : []),
    ...(o.b !== not && o.b.key === key && o.b.side === side ? [o.q[axis]] : [])]);
  for (const t of placed) {
    if (t.inward || opposite[t.a.side] !== t.b.side) continue;
    const axis = horizontal(t.a.side) ? 'y' : 'x', size = axis === 'y' ? 'h' : 'w';
    const jog = Math.abs(t.p[axis] - t.q[axis]);
    if (jog < 0.01 || jog >= 4 * ELBOW) continue;
    const count = (e: End) => groups.get(e.key + ' ' + e.side)?.length ?? 1;
    const tries = count(t.b) <= count(t.a) ? ['q', 'p'] : ['p', 'q'];
    // Failing that, a jog under 16 units grows to 16, so that its two elbows can be round at 8.
    const steps = [...tries.map((end) => [end, 0]), ...(jog < 2 * 8 ? tries.map((end) => [end, 16]) : [])] as ['p' | 'q', number][];
    for (const [end, keep] of steps) {
      const [mover, box, from, other] = end === 'q' ? [t.b, t.B, t.q[axis], t.p[axis]] : [t.a, t.A, t.p[axis], t.q[axis]];
      const to = keep ? other + Math.sign(from - other || 1) * keep : other;
      if (to < box[axis] + 8 || to > box[axis] + box[size] - 8) continue;
      if (portsOn(mover.key, mover.side, axis, mover).some((v) => Math.abs(v - to) < 8)) continue;
      if (end === 'q') t.q = { ...t.q, [axis]: to }; else t.p = { ...t.p, [axis]: to };
      break;
    }
  }
  const result = new Map<string, Route>();
  for (const { id, stroke, a, b, p, q, inward } of placed) {
    // Inside a containing card the line runs straight from the border inward.
    const pts = inward ? [p, q] : orthogonal(p, a.side, q, b.side, stroke.walls, stroke.endpoints);
    const { d, points } = rounded(pts, links.find((l) => l.key === id)?.head ? 8 : 0);
    const lastFrom = pts[pts.length - 2]!, tip = pts[pts.length - 1]!;
    result.set(id, {
      d, points, corners: pts, from: p, to: q, startSide: a.side, endSide: b.side, above: stroke.above,
      arrivalAngle: (Math.atan2(tip.y - lastFrom.y, tip.x - lastFrom.x) * 180) / Math.PI,
    });
  }
  return result;
}
export function along(points: XY[], fraction: number) {
  const lengths = points.slice(1).map((p, i) => distance(points[i]!, p));
  let left = lengths.reduce((a, b) => a + b, 0) * fraction;
  for (const [i, length] of lengths.entries()) {
    if (left <= length) return mix(points[i]!, points[i + 1]!, left / (length || 1));
    left -= length;
  }
  return points.at(-1)!;
}
