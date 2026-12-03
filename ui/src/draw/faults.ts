// The checks of a finished drawing, run on the layout's own numbers instead of the page: text
// boxes of node lines and edge words from the measure, lines sampled every 1.5 px along their
// exact paths, heads and group boxes. Runs anywhere, with no DOM.
import { insideShape } from './geom.ts';
import { CARD } from './flow.ts';
import { FONTS } from './text.ts';
import type { Font, Laid, LaidNode, Measure, Model, Pt, Rect, Seg } from './model.ts';

export type FaultKind = 'textOverflow' | 'wordOnNode' | 'wordOnWord' | 'lineThroughNode' | 'lineThroughWord' | 'outside' | 'groupClash';
export type Faults = {
  counts: Record<FaultKind, number>;
  found: Record<FaultKind, string[]>;
  total: number;
};

const KINDS: FaultKind[] = ['textOverflow', 'wordOnNode', 'wordOnWord', 'lineThroughNode', 'lineThroughWord', 'outside', 'groupClash'];

const overlap = (a: Rect, b: Rect, pad = 0): boolean => a.x - pad < b.x + b.w && b.x - pad < a.x + a.w && a.y - pad < b.y + b.h && b.y - pad < a.y + a.h
  && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 - 2 * pad && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5 - 2 * pad;
const union = (bs: Rect[]): Rect => {
  const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
  return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y };
};
const boxOfNode = (n: LaidNode): Rect => ({ x: n.x - n.w / 2, y: n.y - n.h / 2, w: n.w, h: n.h });

/** Boxes of centred text lines as the drawing places them: baselines from the font metrics. */
function textBoxes(lines: string[], cx: number, top: number, f: Font, measure: Measure): Rect[] {
  const m = measure.metrics(f);
  const base = top + (f.lh - (m.asc + m.desc)) / 2 + m.asc;
  return lines.map((l, i) => {
    const w = measure(l, f);
    return { x: cx - w / 2, y: base + i * f.lh - m.asc, w, h: m.asc + m.desc };
  });
}

/** Boxes of left-aligned text lines from `x`: an option's words and ground, a lane's name. */
function leftBoxes(lines: string[], x: number, top: number, f: Font, measure: Measure): Rect[] {
  const m = measure.metrics(f);
  const base = top + (f.lh - (m.asc + m.desc)) / 2 + m.asc;
  return lines.map((l, i) => ({ x, y: base + i * f.lh - m.asc, w: measure(l, f), h: m.asc + m.desc }));
}

/** Boxes of a node's words as the drawing places them: centred, or a flow step's from the card's left inset with its
 *  second line under the name. */
export function nodeText(n: LaidNode, measure: Measure): Rect[] {
  if (!n.start) {
    const f = n.subject ? FONTS.subject : FONTS.node;
    return textBoxes(n.lines, n.x, n.y - (n.lines.length * f.lh) / 2, f, measure);
  }
  const f = FONTS.step, g = FONTS.word;
  const height = n.lines.length * f.lh + (n.note ? g.lh + 2 : 0);
  const top = n.y - height / 2, left = n.x - n.w / 2 + CARD.padX, x = left + (n.lead ?? 0);
  // A flow step's number stands at the left inset, in the middle of the card's height.
  const num = (): Rect[] => {
    if (!n.num) return [];
    const m = measure.metrics(f), base = n.y - f.lh / 2 + (f.lh - (m.asc + m.desc)) / 2 + m.asc;
    return [{ x: left, y: base - m.asc, w: measure(String(n.num), f), h: m.asc + m.desc }];
  };
  const at = (lines: string[], font: Font, y: number): Rect[] => {
    const m = measure.metrics(font);
    const base = y + (font.lh - (m.asc + m.desc)) / 2 + m.asc;
    return lines.map((l, i) => ({ x, y: base + i * font.lh - m.asc, w: measure(l, font), h: m.asc + m.desc }));
  };
  return [...num(), ...at(n.lines, f, top), ...(n.note ? at([n.note], g, top + n.lines.length * f.lh + 2) : [])];
}

/** Points along a path at every `step` px of its length, then its end; curves by arc length. */
export function samplePath(segs: Seg[], step = 1.5): Pt[] {
  type Piece = { len: number; at: (d: number) => Pt };
  const pieces: Piece[] = [];
  let cur: Pt = { x: 0, y: 0 };
  for (const s of segs) {
    const a = cur;
    if (s.t === 'M') { cur = { x: s.x, y: s.y }; continue; }
    if (s.t === 'L') {
      const len = Math.hypot(s.x - a.x, s.y - a.y);
      const b = { x: s.x, y: s.y };
      pieces.push({ len, at: (d) => (len === 0 ? b : { x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len }) });
      cur = b;
      continue;
    }
    const at: (t: number) => Pt = s.t === 'C'
      ? (t) => { const u = 1 - t; return { x: u * u * u * a.x + 3 * u * u * t * s.x1 + 3 * u * t * t * s.x2 + t * t * t * s.x, y: u * u * u * a.y + 3 * u * u * t * s.y1 + 3 * u * t * t * s.y2 + t * t * t * s.y }; }
      : (t) => { const u = 1 - t; return { x: u * u * a.x + 2 * u * t * s.x1 + t * t * s.x, y: u * u * a.y + 2 * u * t * s.y1 + t * t * s.y }; };
    // An arc-length table fine enough that a cell is a fraction of a pixel.
    const hull = s.t === 'C'
      ? Math.hypot(s.x1 - a.x, s.y1 - a.y) + Math.hypot(s.x2 - s.x1, s.y2 - s.y1) + Math.hypot(s.x - s.x2, s.y - s.y2)
      : Math.hypot(s.x1 - a.x, s.y1 - a.y) + Math.hypot(s.x - s.x1, s.y - s.y1);
    const n = Math.max(8, Math.ceil(hull / 0.1));
    const cum = [0];
    let prev = a;
    for (let i = 1; i <= n; i++) { const p = at(i / n); cum.push(cum[i - 1]! + Math.hypot(p.x - prev.x, p.y - prev.y)); prev = p; }
    const len = cum[n]!;
    pieces.push({
      len,
      at: (d) => {
        // Binary search for the cell holding distance d, then a straight step inside it.
        let lo = 0, hi = n;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid]! <= d) lo = mid; else hi = mid; }
        const span = cum[hi]! - cum[lo]!;
        const f = span > 0 ? (d - cum[lo]!) / span : 0;
        return at((lo + f) / n);
      },
    });
    cur = { x: s.x, y: s.y };
  }
  const total = pieces.reduce((t, p) => t + p.len, 0);
  const first = segs[0];
  const start: Pt = first ? { x: first.x, y: first.y } : { x: 0, y: 0 };
  const pts: Pt[] = [];
  let p = 0, from = 0;
  for (let d = 0; d <= total; d += step) {
    while (p < pieces.length - 1 && d > from + pieces[p]!.len) { from += pieces[p]!.len; p++; }
    const piece = pieces[p];
    pts.push(piece ? piece.at(Math.min(piece.len, d - from)) : start);
  }
  const end = segs[segs.length - 1];
  pts.push(end ? { x: end.x, y: end.y } : start);
  return pts;
}

const bboxOf = (pts: Pt[]): Rect => {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

/** The seven faults of the page check, with a short name for each place they occur. */
export function faults(laid: Laid, model: Model, measure: Measure): Faults {
  const found: Record<FaultKind, string[]> = { textOverflow: [], wordOnNode: [], wordOnWord: [], lineThroughNode: [], lineThroughWord: [], outside: [], groupClash: [] };
  const W = Math.ceil(laid.width), H = Math.ceil(laid.height);

  const nodes = laid.nodes.map((n) => ({ n, box: boxOfNode(n), texts: nodeText(n, measure) }));
  const words = laid.edges.flatMap((e) => {
    if (!e.label) return [];
    const l = e.label;
    return [{ id: e.id, box: union(textBoxes(l.lines, l.x + l.w / 2, l.y, FONTS.word, measure)) }];
  });
  // “Two drawings”: an option's words and ground under it, a lane's name and mark, as words that nothing may cover.
  for (const n of laid.nodes) for (const [tag, l] of [['caption', n.caption], ['ground', n.ground]] as const) {
    if (l) words.push({ id: tag + ':' + n.id, box: union(leftBoxes(l.lines, l.x, l.y, FONTS.word, measure)) });
  }
  for (const [i, lane] of (laid.lanes ?? []).entries()) {
    const l = lane.label;
    words.push({ id: 'lane:' + i, box: union(leftBoxes(l.lines, l.x + lane.mark, l.y, FONTS.step, measure)) });
    if (lane.mark) words.push({ id: 'mark:' + i, box: { x: l.x, y: l.y + l.h / 2 - 7, w: 14, h: 14 } });
  }
  const lines = laid.edges.map((e) => {
    const pts = samplePath(e.segs);
    return { id: e.id, from: e.from, to: e.to, pts, box: bboxOf(pts), head: bboxOf(e.head) };
  });

  // Text inside its node, with 2 px to spare on every side, rounded ends included.
  for (const { n, texts } of nodes) for (const b of texts) {
    const corners = [{ x: b.x, y: b.y + b.h * 0.2 }, { x: b.x + b.w, y: b.y + b.h * 0.2 }, { x: b.x, y: b.y + b.h * 0.8 }, { x: b.x + b.w, y: b.y + b.h * 0.8 }];
    if (b.x < n.x - n.w / 2 + 2 || b.x + b.w > n.x + n.w / 2 - 2 || corners.some((c) => !insideShape(c, n, 2))) found.textOverflow.push(n.id);
  }
  for (const w of words) {
    for (const { n, box } of nodes) if (overlap(w.box, box, 1)) found.wordOnNode.push(w.id + '>' + n.id);
    for (const v of words) if (v.id < w.id && overlap(w.box, v.box, 1)) found.wordOnWord.push(w.id + '>' + v.id);
  }
  for (const l of lines) {
    for (const { n } of nodes) {
      const own = n.id === l.from || n.id === l.to;
      if (l.pts.some((p) => insideShape(p, n, own ? 1.5 : 0))) found.lineThroughNode.push(l.id + '>' + n.id);
    }
    for (const w of words) {
      const b = { x: w.box.x + 1, y: w.box.y + 1, w: w.box.w - 2, h: w.box.h - 2 };
      if (l.pts.some((p) => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h)) found.lineThroughWord.push(l.id + '>' + w.id);
    }
  }

  // Everything inside the drawing's frame.
  const gm = measure.metrics(FONTS.group);
  const groups = laid.groups.map((g) => {
    const w = measure(g.name, FONTS.group);
    const name: Rect = { x: g.nameX, y: g.y + 18 - gm.asc, w, h: gm.asc + gm.desc };
    const members = model.nodes.filter((n) => n.group === g.id).map((n) => n.id);
    return { g, members, box: { x: g.x, y: g.y, w: g.w, h: g.h } as Rect, name };
  });
  const pad = (b: Rect, d: number): Rect => ({ x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d });
  const all: { what: string; box: Rect }[] = [
    ...nodes.map(({ n, box }) => ({ what: n.id, box: pad(box, 0.5) })),
    ...nodes.flatMap(({ n, texts }) => texts.map((box) => ({ what: n.id + ' text', box }))),
    ...words.map((w) => ({ what: w.id + ' word', box: w.box })),
    ...lines.map((l) => ({ what: l.id, box: pad(l.box, 0.7) })),
    ...lines.map((l) => ({ what: 'head ' + l.id, box: pad(l.head, 0.7) })),
    ...groups.flatMap((g) => [{ what: 'group', box: g.box }, { what: 'group', box: g.name }]),
  ];
  for (const { what, box: b } of all) if (b.x < -0.5 || b.y < -0.5 || b.x + b.w > W + 0.5 || b.y + b.h > H + 0.5) found.outside.push(what);

  for (const g of groups) {
    for (const { n, box } of nodes) if (!g.members.includes(n.id) && overlap(g.box, box)) found.groupClash.push(g.g.id + '>' + n.id);
    for (const h of groups) if (h.g.id < g.g.id && overlap(g.box, h.box)) found.groupClash.push(g.g.id + '>' + h.g.id);
    for (const w of words) if (overlap(w.box, g.name, 1)) found.groupClash.push(g.g.id + ' name>' + w.id);
    for (const w of words) {
      const r = g.box, b = w.box;
      const inside = b.x >= r.x && b.x + b.w <= r.x + r.w && b.y >= r.y && b.y + b.h <= r.y + r.h;
      if (overlap(b, r) && !inside) found.groupClash.push(g.g.id + ' border>' + w.id);
    }
  }

  const counts = Object.fromEntries(KINDS.map((k) => [k, found[k].length])) as Record<FaultKind, number>;
  return { counts, found, total: KINDS.reduce((t, k) => t + counts[k], 0) };
}
