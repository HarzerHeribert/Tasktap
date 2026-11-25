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
type Cubic = [XY, XY, XY, XY];
const delta = (a: XY, b: XY) => ({ x: b.x - a.x, y: b.y - a.y });
const unit = (v: XY) => {
  const length = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / length, y: v.y / length };
};
const offset = (p: XY, dir: XY, n: number) => ({ x: p.x + dir.x * n, y: p.y + dir.y * n });
const radiusFloor = 16;
const ratioLimit = 1.35;

// The control polygons of the subdivided cubic bound its arc length from above.
function lengthBound([a, b, c, d]: Cubic, depth = 3): number {
  if (!depth) return distance(a, b) + distance(b, c) + distance(c, d);
  const ab = mix(a, b, 0.5),
    bc = mix(b, c, 0.5),
    cd = mix(c, d, 0.5);
  const l = mix(ab, bc, 0.5),
    r = mix(bc, cd, 0.5),
    mid = mix(l, r, 0.5);
  return lengthBound([a, ab, l, mid], depth - 1) + lengthBound([mid, r, cd, d], depth - 1);
}
// For a cubic B, radius = |B′|³ / |B′ × B″|. The margin covers rounding
// to SVG coordinates; the check reads the rounded path independently.
function hasWideBends([a, b, c, d]: Cubic) {
  const ab = delta(a, b),
    bc = delta(b, c),
    cd = delta(c, d);
  for (let i = 0; i <= 48; i++) {
    const t = i / 48,
      l = mix(ab, bc, t),
      r = mix(bc, cd, t),
      v = mix(l, r, t);
    const turn = Math.abs(v.x * (r.y - l.y) - v.y * (r.x - l.x));
    if (turn && 1.5 * Math.hypot(v.x, v.y) ** 3 < (radiusFloor + 0.5) * turn) return false;
  }
  return true;
}
function shape(curves: Cubic[], s: Side, t: Side): Route {
  const first = curves[0]![0],
    last = curves.at(-1)!;
  const points = [first];
  let d = 'M' + at(first);
  for (const [a, b, c, end] of curves) {
    d += ' C' + at(b) + ' ' + at(c) + ' ' + at(end);
    // Hit testing and lettering only need the two ends of an axial stroke.
    const steps =
      (a.x === b.x && b.x === c.x && c.x === end.x) || (a.y === b.y && b.y === c.y && c.y === end.y) ? 1 : 32;
    for (let i = 1; i <= steps; i++) {
      const u = i / steps,
        bc = mix(b, c, u);
      points.push(mix(mix(mix(a, b, u), bc, u), mix(bc, mix(c, end, u), u), u));
    }
  }
  const tangent = delta(last[2], last[3]);
  return {
    from: first,
    to: last[3],
    startSide: s,
    endSide: t,
    points,
    d,
    arrivalAngle: (Math.atan2(tangent.y, tangent.x) * 180) / Math.PI,
  };
}
function directCurve(p: XY, q: XY, s: Side, t: Side): Cubic {
  const chord = distance(p, q);
  const reach = (side: Side) =>
    Math.min(chord * 0.55, Math.max(30, Math.abs(horizontal(side) ? q.x - p.x : q.y - p.y) * 0.48));
  const a = out(p, s, reach(s)),
    b = out(q, t, reach(t));
  // Close or very oblique ports have little room for a perpendicular approach.
  // Ease the tangents toward the chord until the whole stroke fits.
  for (const soften of [0, 0.25, 0.5, 0.75]) {
    const c: Cubic = [p, mix(a, mix(p, q, 1 / 3), soften), mix(b, mix(p, q, 2 / 3), soften), q];
    if (hasWideBends(c) && lengthBound(c) <= chord * ratioLimit) return c;
  }
  return [p, mix(p, q, 1 / 3), mix(p, q, 2 / 3), q];
}
function spline(stops: XY[], s: Side, t: Side): Cubic[] {
  const tangents = stops.map((v, i) => {
    if (i === 0) return normals[s];
    if (i === stops.length - 1) return normals[opposite[t]];
    return unit(mix(unit(delta(stops[i - 1]!, v)), unit(delta(v, stops[i + 1]!)), 0.5));
  });
  return stops.slice(1).map((q, i) => {
    const p = stops[i]!,
      reach = distance(p, q) / 3;
    return [p, offset(p, tangents[i]!, reach), offset(q, tangents[i + 1]!, -reach), q];
  });
}
function wire(p: XY, q: XY, s: Side, t: Side, boxes: Box[], endpoints: Box[] = []): Cubic[] {
  const direct = directCurve(p, q, s, t);
  const blocked = boxes.filter((b) => cubicCrosses(...direct, b));
  if (!blocked.length) return [direct];
  let best = distance(p, q) * ratioLimit,
    chosen = [direct];
  const walls = [...boxes, ...endpoints];
  const consider = (path: XY[]) => {
    if (path.length < 3) return;
    const curves = spline(path, s, t);
    const length = curves.reduce((n, c) => n + lengthBound(c), 0);
    if (
      length > best ||
      !curves.every(hasWideBends) ||
      curves.some((c) => walls.some((b) => cubicCrosses(...c, b)))
    )
      return;
    best = length;
    chosen = curves;
  };
  // A visibility path supplies shoulders, never painted straight segments. The
  // two shoulders on the other side are also tried if the nearest corridor is tight.
  const x = Math.min(...blocked.map((b) => b.x)),
    y = Math.min(...blocked.map((b) => b.y));
  const right = Math.max(...blocked.map((b) => b.x + b.w)),
    bottom = Math.max(...blocked.map((b) => b.y + b.h));
  for (const gap of [8, 20, 36]) {
    const envelope = boxes.map((b) => expand(b, gap));
    const path = pathAround(p, q, envelope);
    if (path) consider(path);
    for (const [a, b] of [
      [
        { x: x - gap, y: y - gap },
        { x: right + gap, y: y - gap },
      ],
      [
        { x: x - gap, y: bottom + gap },
        { x: right + gap, y: bottom + gap },
      ],
      [
        { x: x - gap, y: y - gap },
        { x: x - gap, y: bottom + gap },
      ],
      [
        { x: right + gap, y: y - gap },
        { x: right + gap, y: bottom + gap },
      ],
    ] as [XY, XY][]) {
      const order = distance(p, a) + distance(b, q) < distance(p, b) + distance(a, q) ? [a, b] : [b, a];
      consider([p, ...order, q]);
      consider([p, mix(a, b, 0.5), q]);
    }
  }
  return chosen;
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
function end(id: string, key: string, box: Box, other: Box, side: Side): End {
  const spans = freeSpans(box, side, [other]).sort(([a, b], [c, d]) => d! - c! - (b! - a!));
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
function facingEnds(l: Link, a: Box, b: Box): [End, End] {
  const starts = (l.startSide ? [l.startSide] : facing(a, b)).map((s) => end(l.key, l.from, a, b, s));
  const ends = (l.endSide ? [l.endSide] : facing(b, a)).map((t) => end(l.key, l.to, b, a, t));
  if (starts.length === 1 && ends.length === 1) return [starts[0]!, ends[0]!];
  let pair: [End, End] = [starts[0]!, ends[0]!],
    shortest = Infinity;
  for (const start of starts)
    for (const end of ends) {
      const p = port(a, start.side, start.fraction),
        q = port(b, end.side, end.fraction);
      const chord = delta(p, q),
        sn = normals[start.side],
        tn = normals[end.side];
      if (sn.x * chord.x + sn.y * chord.y < 0 || tn.x * chord.x + tn.y * chord.y > 0) continue;
      const length = lengthBound(directCurve(p, q, start.side, end.side));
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

type Stroke = { ends: [End, End]; curves: Cubic[]; start: Side; finish: Side; walls: Box[]; above: boolean };
function plan(
  l: Link,
  source: Box,
  target: Box,
  boxes: Box[],
  words: (key: string, box: Box) => Box[],
): Stroke {
  const walls = boxes.filter((b) => b !== source && b !== target);
  const forward = contains(source, target);
  if (!forward && !contains(target, source)) {
    const ends = facingEnds(l, source, target),
      [a, b] = ends;
    const curves = wire(
      port(source, a.side, a.fraction),
      port(target, b.side, b.fraction),
      a.side,
      b.side,
      walls,
      [source, target],
    );
    return { ends, curves, start: a.side, finish: b.side, walls: [source, target, ...walls], above: false };
  }
  // Inside a containing card the outer port faces inward on the same border.
  const outer = forward ? source : target,
    inner = forward ? target : source;
  walls.push(...words(forward ? l.from : l.to, outer));
  const candidates = sides.map((side) => {
    const q = port(inner, side),
      axis = horizontal(side) ? 'y' : 'x';
    const lo = port(outer, side, 0)[axis],
      hi = port(outer, side, 1)[axis];
    const aligned = Math.max(0, Math.min(1, (q[axis] - lo) / Math.max(1, hi - lo)));
    const p = port(outer, side, aligned);
    const ends: [End, End] = [
      end(l.key, l.from, source, target, side),
      end(l.key, l.to, target, source, side),
    ];
    ends[forward ? 0 : 1].fraction = aligned;
    ends[forward ? 1 : 0].fraction = 0.5;
    const start = forward ? opposite[side] : side,
      finish = forward ? side : opposite[side];
    const curves = wire(forward ? p : q, forward ? q : p, start, finish, walls, [inner]);
    const clear = curves.every((c) => walls.every((b) => !cubicCrosses(...c, b)));
    return {
      stroke: { ends, curves, start, finish, walls: [...walls, inner], above: clear },
      clear,
      length: curves.reduce((n, c) => n + lengthBound(c), 0),
    };
  });
  return candidates.sort((a, b) => Number(b.clear) - Number(a.clear) || a.length - b.length)[0]!.stroke;
}

// Fan the ports after choosing the path. Only an endpoint and its own handle
// translate. Keep the shoulders and the tangents at every interior join fixed.
function spacePorts(stroke: Stroke, p: XY, q: XY) {
  const { curves } = stroke,
    first = curves[0]!,
    last = curves.at(-1)!;
  const from = delta(first[0], p),
    to = delta(last[3], q);
  if (!from.x && !from.y && !to.x && !to.y) return curves;
  const stop = curves.length - 1;
  const clear = stroke.walls.filter((b) => curves.every((c) => !cubicCrosses(...c, b)));
  for (const spread of [1, 0.75, 0.5, 0.25, 0.125]) {
    const moved = curves.map((c, i): Cubic => [
      i === 0 ? offset(c[0], from, spread) : c[0],
      i === 0 ? offset(c[1], from, spread) : c[1],
      i === stop ? offset(c[2], to, spread) : c[2],
      i === stop ? offset(c[3], to, spread) : c[3],
    ]);
    const length = moved.reduce((n, c) => n + lengthBound(c), 0);
    if (
      length <= ratioLimit * distance(moved[0]![0], moved[stop]![3]) &&
      moved.every(hasWideBends) &&
      moved.every((c) => clear.every((b) => !cubicCrosses(...c, b)))
    )
      return moved;
  }
  return curves;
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
) {
  const boxes = [...things.values()],
    groups = new Map<string, End[]>(),
    edges = new Map<string, Stroke>();
  for (const l of links) {
    const a = things.get(l.from),
      b = things.get(l.to);
    if (!a || !b) continue;
    const stroke = plan(l, a, b, boxes, words);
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
  const result = new Map<string, Route>();
  for (const [id, stroke] of edges) {
    const [a, b] = stroke.ends;
    const p = port(things.get(a.key)!, a.side, a.fraction),
      q = port(things.get(b.key)!, b.side, b.fraction);
    result.set(id, { ...shape(spacePorts(stroke, p, q), stroke.start, stroke.finish), above: stroke.above });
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
