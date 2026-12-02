// Plain geometry shared by the layouts, the router, the word placer and the scorer.
import type { Pt, Rect, Seg, Shape } from './model.ts';

export const inflate = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d });
export const overlaps = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const inRect = (p: Pt, r: Rect): boolean => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
export const boxOf = (n: { x: number; y: number; w: number; h: number }): Rect => ({ x: n.x - n.w / 2, y: n.y - n.h / 2, w: n.w, h: n.h });

/** True when the segment p-q passes through the open rectangle r (Liang-Barsky). */
export function segHitsRect(p: Pt, q: Pt, r: Rect): boolean {
  let t0 = 0, t1 = 1;
  const dx = q.x - p.x, dy = q.y - p.y;
  const clip = (pp: number, qq: number): boolean => {
    if (pp === 0) return qq > 0;
    const t = qq / pp;
    if (pp < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  if (clip(-dx, p.x - r.x) && clip(dx, r.x + r.w - p.x) && clip(-dy, p.y - r.y) && clip(dy, r.y + r.h - p.y)) return t1 - t0 > 1e-9;
  return false;
}

/** True when two segments cross at a point inside both (touching ends do not count). */
export function segsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) && ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6));
}

/** A path as points: curves cut into `step` pieces. */
export function flatten(segs: Seg[], step = 16): Pt[] {
  const pts: Pt[] = [];
  let cur: Pt | null = null;
  for (const s of segs) {
    if (s.t === 'M' || s.t === 'L') { cur = { x: s.x, y: s.y }; pts.push(cur); continue; }
    const p0 = cur!;
    for (let i = 1; i <= step; i++) {
      const t = i / step, u = 1 - t;
      const pt: Pt = s.t === 'C'
        ? { x: u * u * u * p0.x + 3 * u * u * t * s.x1 + 3 * u * t * t * s.x2 + t * t * t * s.x, y: u * u * u * p0.y + 3 * u * u * t * s.y1 + 3 * u * t * t * s.y2 + t * t * t * s.y }
        : { x: u * u * p0.x + 2 * u * t * s.x1 + t * t * s.x, y: u * u * p0.y + 2 * u * t * s.y1 + t * t * s.y };
      pts.push(pt);
    }
    cur = { x: s.x, y: s.y };
  }
  return pts;
}

export const fmt = (v: number): string => (Math.round(v * 10) / 10).toString();
export function toD(segs: Seg[]): string {
  return segs.map((s) => s.t === 'C' ? `C${fmt(s.x1)} ${fmt(s.y1)} ${fmt(s.x2)} ${fmt(s.y2)} ${fmt(s.x)} ${fmt(s.y)}`
    : s.t === 'Q' ? `Q${fmt(s.x1)} ${fmt(s.y1)} ${fmt(s.x)} ${fmt(s.y)}` : `${s.t}${fmt(s.x)} ${fmt(s.y)}`).join('');
}

/** Rounded corners for an orthogonal polyline. */
export function rounded(pts: Pt[], radius = 6): Seg[] {
  const clean: Pt[] = [];
  for (const p of pts) {
    const last = clean[clean.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    clean.push(p);
  }
  // Drop points in the middle of a straight run.
  const run: Pt[] = [clean[0]!];
  for (let i = 1; i < clean.length - 1; i++) {
    const a = run[run.length - 1]!, b = clean[i]!, c = clean[i + 1]!;
    // Straight on within a hundredth of a radian (the sine of the turn), so a run that drifts by a fraction of a pixel
    // never takes an elbow.
    const turn = Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x));
    if (turn < 0.01 || turn < 0.01 * Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y)) continue;
    run.push(b);
  }
  if (clean.length > 1) run.push(clean[clean.length - 1]!);
  const segs: Seg[] = [{ t: 'M', x: run[0]!.x, y: run[0]!.y }];
  for (let i = 1; i < run.length - 1; i++) {
    const a = run[i - 1]!, b = run[i]!, c = run[i + 1]!;
    const la = Math.hypot(b.x - a.x, b.y - a.y), lc = Math.hypot(c.x - b.x, c.y - b.y);
    // A run shared by two elbows gives each half of it; the first run, from where the line leaves, is the first
    // elbow's alone.
    const r = Math.min(radius, i === 1 ? la : la / 2, lc / 2);
    const p1 = { x: b.x + ((a.x - b.x) / la) * r, y: b.y + ((a.y - b.y) / la) * r };
    const p2 = { x: b.x + ((c.x - b.x) / lc) * r, y: b.y + ((c.y - b.y) / lc) * r };
    segs.push({ t: 'L', x: p1.x, y: p1.y }, { t: 'Q', x1: b.x, y1: b.y, x: p2.x, y: p2.y });
  }
  const end = run[run.length - 1]!;
  segs.push({ t: 'L', x: end.x, y: end.y });
  return segs;
}

export function reverseSegs(segs: Seg[]): Seg[] {
  const out: Seg[] = [];
  const pts: { from: Pt | null; s: Seg }[] = [];
  let cur: Pt | null = null;
  for (const s of segs) { pts.push({ from: cur, s }); cur = { x: s.x, y: s.y }; }
  out.push({ t: 'M', x: cur!.x, y: cur!.y });
  for (let i = pts.length - 1; i > 0; i--) {
    const { from, s } = pts[i]!;
    const f = from!;
    if (s.t === 'C') out.push({ t: 'C', x1: s.x2, y1: s.y2, x2: s.x1, y2: s.y1, x: f.x, y: f.y });
    else if (s.t === 'Q') out.push({ t: 'Q', x1: s.x1, y1: s.y1, x: f.x, y: f.y });
    else out.push({ t: 'L', x: f.x, y: f.y });
  }
  return out;
}

export function mapSegs(segs: Seg[], f: (x: number, y: number) => Pt): Seg[] {
  return segs.map((s): Seg => {
    const p = f(s.x, s.y);
    if (s.t === 'C') { const a = f(s.x1, s.y1), b = f(s.x2, s.y2); return { t: 'C', x1: a.x, y1: a.y, x2: b.x, y2: b.y, x: p.x, y: p.y }; }
    if (s.t === 'Q') { const a = f(s.x1, s.y1); return { t: 'Q', x1: a.x, y1: a.y, x: p.x, y: p.y }; }
    return { t: s.t, x: p.x, y: p.y };
  });
}

/** Direction the path arrives in at its end, as a unit vector. */
export function endDir(segs: Seg[]): Pt {
  const last = segs[segs.length - 1]!;
  const prev = segs[segs.length - 2]!;
  let from: Pt = last.t === 'C' ? { x: last.x2, y: last.y2 } : last.t === 'Q' ? { x: last.x1, y: last.y1 } : prev;
  if (Math.hypot(last.x - from.x, last.y - from.y) < 0.5 && last.t === 'C') from = { x: last.x1, y: last.y1 };
  if (Math.hypot(last.x - from.x, last.y - from.y) < 0.5) from = prev;
  const l = Math.hypot(last.x - from.x, last.y - from.y) || 1;
  return { x: (last.x - from.x) / l, y: (last.y - from.y) / l };
}

/** Shortens the end of a path by d along its last piece (so the head stops short of the node). */
export function trimEnd(segs: Seg[], d: number): Seg[] {
  const dir = endDir(segs);
  const last = segs[segs.length - 1]!;
  const out = segs.slice(0, -1);
  const x = last.x - dir.x * d, y = last.y - dir.y * d;
  if (last.t === 'C') out.push({ ...last, x2: last.x2 - dir.x * d, y2: last.y2 - dir.y * d, x, y });
  else out.push({ ...last, x, y });
  return out;
}

/** Inside a node's rounded shape, shrunk by s. */
export function insideShape(p: Pt, n: Shape, s = 0): boolean {
  const x0 = n.x - n.w / 2 + s, x1 = n.x + n.w / 2 - s, y0 = n.y - n.h / 2 + s, y1 = n.y + n.h / 2 - s;
  if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1) return false;
  const r = Math.max(0, Math.min(n.rx ?? 0, n.w / 2, n.h / 2) - s);
  const cx = Math.min(Math.max(p.x, x0 + r), x1 - r), cy = Math.min(Math.max(p.y, y0 + r), y1 - r);
  if (cx === p.x || cy === p.y) return true;
  return Math.hypot(p.x - cx, p.y - cy) < r;
}

/** The point where a ray from the node's centre toward (tx, ty) leaves its shape. */
export function boundary(n: Shape, tx: number, ty: number, gap = 0): Pt {
  const dx = tx - n.x, dy = ty - n.y;
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l;
  let lo = 0, hi = Math.hypot(n.w, n.h);
  for (let i = 0; i < 30; i++) {
    const m = (lo + hi) / 2;
    if (insideShape({ x: n.x + ux * m, y: n.y + uy * m }, n, 0)) lo = m; else hi = m;
  }
  return { x: n.x + ux * (hi + gap), y: n.y + uy * (hi + gap) };
}
