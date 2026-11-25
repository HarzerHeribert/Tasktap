// Route in board coordinates. The unobstructed case is a single cubic. A blocked
// cubic uses a visibility graph of just the obstacles encountered on the way.
import type { Box, XY } from './board-view.ts';
export type Side = 'top' | 'right' | 'bottom' | 'left';
export const normals: Record<Side, XY> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
export const sides = Object.keys(normals) as Side[];
export type Link = { key: string; from: string; to: string; startSide?: Side; endSide?: Side };
export type Route = {
  above?: boolean;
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
// Subdivide the control hull until it clears the rectangle. This also catches a
// small obstacle on a very long curve between two successive display samples.
function cubicCrosses(a: XY, b: XY, c: XY, d: XY, box: Box): boolean {
  const left = Math.min(a.x, b.x, c.x, d.x),
    right = Math.max(a.x, b.x, c.x, d.x);
  const top = Math.min(a.y, b.y, c.y, d.y),
    bottom = Math.max(a.y, b.y, c.y, d.y);
  if (
    right <= box.x + 0.001 ||
    left >= box.x + box.w - 0.001 ||
    bottom <= box.y + 0.001 ||
    top >= box.y + box.h - 0.001
  )
    return false;
  if (inside(a, box) || inside(d, box)) return true;
  if (Math.max(right - left, bottom - top) < 0.25) return crosses(a, d, box);
  const ab = mix(a, b, 0.5),
    bc = mix(b, c, 0.5),
    cd = mix(c, d, 0.5);
  const leftControl = mix(ab, bc, 0.5),
    rightControl = mix(bc, cd, 0.5),
    mid = mix(leftControl, rightControl, 0.5);
  return cubicCrosses(a, ab, leftControl, mid, box) || cubicCrosses(mid, rightControl, cd, d, box);
}
function pathAround(a: XY, b: XY, obstacles: Box[]): XY[] | undefined {
  const known = new Set<Box>();
  let path = [a, b];
  for (;;) {
    const old = known.size;
    for (let i = 1; i < path.length; i++)
      for (const box of obstacles) if (crosses(path[i - 1]!, path[i]!, box)) known.add(box);
    if (known.size === old) return path;
    const walls = [...known],
      nodes = [a, b];
    for (const { x, y, w, h } of walls)
      for (const p of [
        { x, y },
        { x: x + w, y },
        { x, y: y + h },
        { x: x + w, y: y + h },
      ])
        if (!walls.some((wall) => inside(p, wall))) nodes.push(p);
    const costs = nodes.map(() => Infinity),
      parent = nodes.map(() => -1),
      used = new Set<number>();
    costs[0] = 0;
    for (;;) {
      let near = -1,
        min = Infinity;
      for (let i = 0; i < nodes.length; i++)
        if (!used.has(i) && costs[i]! < min) {
          near = i;
          min = costs[i]!;
        }
      if (near === -1) return;
      if (near === 1) break;
      used.add(near);
      for (let i = 1; i < nodes.length; i++) {
        const cost = min + distance(nodes[near]!, nodes[i]!);
        if (cost >= costs[i]! || walls.some((w) => crosses(nodes[near]!, nodes[i]!, w))) continue;
        costs[i] = cost;
        parent[i] = near;
      }
    }
    path = [];
    for (let i = 1; i !== -1; i = parent[i]!) path.unshift(nodes[i]!);
  }
}
function wire(p: XY, q: XY, s: Side, t: Side, boxes: Box[]): Route {
  const reach = (side: Side) =>
    Math.max(
      2,
      Math.min(
        distance(p, q) * 0.55,
        Math.max(30, Math.abs(horizontal(side) ? q.x - p.x : q.y - p.y) * 0.48),
      ),
    );
  const c = out(p, s, reach(s)),
    d = out(q, t, reach(t));
  const points = Array.from({ length: 33 }, (_, i) => {
    const u = i / 32;
    return mix(mix(mix(p, c, u), mix(c, d, u), u), mix(mix(c, d, u), mix(d, q, u), u), u);
  });
  const direct = {
    from: p,
    to: q,
    startSide: s,
    endSide: t,
    d: 'M' + at(p) + ' C' + at(c) + ' ' + at(d) + ' ' + at(q),
    points,
  };
  const walls = boxes.filter((b) => !inside(p, b) && !inside(q, b));
  if (!walls.some((box) => cubicCrosses(p, c, d, q, box))) return direct;
  // Corners are rounded inside the clearance envelope. Narrow gaps get a
  // smaller envelope before trying a route out around both things.
  for (const gap of [16, 6, 1]) {
    const start = out(p, s, gap + 1),
      end = out(q, t, gap + 1);
    if (walls.some((b) => crosses(p, start, b) || crosses(q, end, b))) continue;
    const path = pathAround(
      start,
      end,
      walls.map((b) => expand(b, gap)),
    );
    if (!path) continue;
    const stops = [p, ...path, q],
      samples = [p];
    let shape = 'M' + at(p);
    for (let i = 1; i < stops.length - 1; i++) {
      const v = stops[i]!,
        prev = stops[i - 1]!,
        next = stops[i + 1]!;
      const r = Math.min(gap, distance(prev, v) / 2, distance(v, next) / 2);
      const a = mix(v, prev, r / (distance(prev, v) || 1)),
        b = mix(v, next, r / (distance(v, next) || 1));
      shape += ' L' + at(a) + ' Q' + at(v) + ' ' + at(b);
      samples.push(a, mix(mix(a, v, 0.5), mix(v, b, 0.5), 0.5), b);
    }
    return { ...direct, d: shape + ' L' + at(q), points: [...samples, q] };
  }
  return direct;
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
function end(id: string, key: string, box: Box, other: Box, boxes: Box[], fixed?: Side): End {
  const a = center(box),
    b = center(other),
    dx = b.x - a.x,
    dy = b.y - a.y;
  const across = Math.abs(dx) - (box.w + other.w) / 2,
    down = Math.abs(dy) - (box.h + other.h) / 2;
  const h: Side = dx < 0 ? 'left' : 'right',
    v: Side = dy < 0 ? 'top' : 'bottom';
  const preferred = across >= down ? [h, v] : [v, h];
  const ranked = fixed ? [fixed] : [...preferred, ...sides.filter((s) => !preferred.includes(s))];
  let side = ranked[0]!,
    low = 0,
    high = 1;
  for (const candidate of ranked) {
    const spans = freeSpans(box, candidate, boxes).sort(([a, b], [c, d]) => d! - c! - (b! - a!));
    if (spans[0]) {
      side = candidate;
      [low, high] = spans[0] as [number, number];
      break;
    }
  }
  const along = horizontal(side) ? dy : dx;
  // Approach the next side as the clearances converge, keeping a corner inset.
  const transition = Math.max(0, 1 - Math.abs(across - down) / 65);
  const fraction = fixed ? 0.5 : 0.5 + 0.5 * Math.sign(along) * transition * transition;
  return {
    id,
    key,
    side,
    order: horizontal(side) ? b.y : b.x,
    low,
    high,
    fraction: low + (high - low) * fraction,
  };
}
const contains = (a: Box, b: Box) =>
  b.w > 0 && b.h > 0 && b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;
const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

function containedRoute(outer: Box, inner: Box, reverse: boolean, boxes: Box[], words: Box[], lane: number) {
  const walls = [...boxes.filter((b) => b !== outer), ...words];
  const candidates = sides.map((side) => {
    const q = port(inner, side, lane);
    const axis = horizontal(side) ? 'y' : 'x',
      lo = port(outer, side, 0)[axis],
      hi = port(outer, side, 1)[axis];
    const span = Math.max(1, hi - lo),
      p = port(outer, side, Math.max(0, Math.min(1, (q[axis] - lo) / span)));
    const r = reverse ? wire(q, p, side, opposite[side], walls) : wire(p, q, opposite[side], side, walls);
    const length = r.points.slice(1).reduce((total, v, i) => total + distance(v, r.points[i]!), 0);
    const blocked = walls.some((b) => r.points.some((v, i) => i > 0 && crosses(r.points[i - 1]!, v, b)));
    return { r, cost: length + (blocked ? 1e9 : 0) };
  });
  return { ...candidates.sort((a, b) => a.cost - b.cost)[0]!.r, above: true };
}
export function routeBounds(route: Route): Box {
  const xs = route.points.map((p) => p.x),
    ys = route.points.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export const overlapsBox = (a: Box, b: Box) =>
  a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
// Compare a candidate against the shorter links already placed. Testing the
// two polylines includes crossings on detours around intervening cards.
function intersects(first: Route, second: Route) {
  function turn(a: XY, b: XY, c: XY) {
    return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  }
  return first.points.some(
    (b, i) =>
      i > 0 &&
      second.points.some((d, j) => {
        if (!j) return false;
        const a = first.points[i - 1]!,
          c = second.points[j - 1]!;
        return turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
      }),
  );
}
export function routes(
  things: Map<string, Box>,
  links: Link[],
  words: (key: string, box: Box) => Box[] = () => [],
) {
  const boxes = [...things.values()],
    groups = new Map<string, End[]>(),
    edges = new Map<string, [End, End]>();
  const placed: { route: Route; bounds: Box; link: Link }[] = [];
  const detours = new Map<string, Box[]>();
  const span = (l: Link) => {
    const a = things.get(l.from),
      b = things.get(l.to);
    return a && b ? distance(center(a), center(b)) : Infinity;
  };
  for (const l of [...links].sort((a, b) => span(a) - span(b))) {
    const a = things.get(l.from),
      b = things.get(l.to);
    if (!a || !b) continue;
    let pair: [End, End] = [
      end(l.key, l.from, a, b, boxes, l.startSide),
      end(l.key, l.to, b, a, boxes, l.endSide),
    ];
    if (!l.startSide && !l.endSide && !contains(a, b) && !contains(b, a)) {
      const overlaps = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      let best = Infinity,
        chosen: Route | undefined;
      let barriers: Box[] = [];
      // Links between the same two cards share a pair of sides. They get
      // separate, consistently ordered ports below, including reversed links.
      const neighbours = placed.filter(
        ({ link }) =>
          !(link.from === l.from && link.to === l.to) && !(link.from === l.to && link.to === l.from),
      );
      // Try the facing sides first. Straight-line distance bounds the cost
      // before constructing a curve or searching around obstacles.
      for (const s of [pair[0].side, ...sides.filter((side) => side !== pair[0].side)])
        for (const t of [pair[1].side, ...sides.filter((side) => side !== pair[1].side)]) {
          const from = end(l.key, l.from, a, b, boxes, s),
            to = end(l.key, l.to, b, a, boxes, t);
          const p = port(a, s, from.fraction),
            q = port(b, t, to.fraction);
          if (distance(p, q) >= best || (overlaps && boxes.some((box) => inside(p, box) || inside(q, box))))
            continue;
          const crowded = (e: End) => (groups.get(e.key + ' ' + e.side)?.length ?? 0) ** 2 * 9;
          const direct = wire(p, q, s, t, boxes);
          const extent = routeBounds(direct);
          const nearby = neighbours.filter(
            (o) => overlapsBox(extent, o.bounds) && intersects(direct, o.route),
          );
          const walls = nearby
            .filter((o) => ![l.from, l.to].some((k) => k === o.link.from || k === o.link.to))
            .map((o) => expand(o.bounds, 3));
          for (const extra of walls.length ? [[], walls] : [[]]) {
            const r = extra.length ? wire(p, q, s, t, [...boxes, ...extra]) : direct;
            let cost =
              crowded(from) +
              crowded(to) +
              r.points.slice(1).reduce((sum, v, i) => sum + distance(v, r.points[i]!), 0);
            if (
              cost >= best ||
              boxes.some((box) => r.points.some((v, i) => i > 0 && crosses(r.points[i - 1]!, v, box)))
            )
              continue;
            const region = routeBounds(r);
            cost +=
              (extra.length
                ? neighbours.filter((o) => overlapsBox(region, o.bounds) && intersects(r, o.route))
                : nearby
              ).length *
              2 *
              (a.w + b.w);
            if (cost < best) {
              best = cost;
              pair = [from, to];
              chosen = r;
              barriers = extra;
            }
          }
        }
      if (chosen) {
        placed.push({ route: chosen, bounds: routeBounds(chosen), link: l });
        if (barriers.length) detours.set(l.key, barriers);
      }
    }
    edges.set(l.key, pair);
    for (const e of pair) {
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
  const result = new Map<string, Route>();
  for (const [id, [a, b]] of edges) {
    const source = things.get(a.key)!,
      target = things.get(b.key)!;
    const forward = contains(source, target);
    if (forward || contains(target, source)) {
      const outer = forward ? source : target,
        inner = forward ? target : source;
      result.set(
        id,
        containedRoute(
          outer,
          inner,
          !forward,
          boxes,
          words(forward ? a.key : b.key, outer),
          forward ? b.fraction : a.fraction,
        ),
      );
    } else
      result.set(
        id,
        wire(
          port(source, a.side, a.fraction),
          port(target, b.side, b.fraction),
          a.side,
          b.side,
          detours.has(id) ? [...boxes, ...detours.get(id)!] : boxes,
        ),
      );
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
