// “Same page”, the drawings: a flow as a whiteboard draws it. Steps are equal cards in one row, left to right, the
// arrow from a step's right side into the next step's left side. A step two ways can follow stands in a second row
// under the first, and the branch leaves the step's one right port on a rounded elbow; lines into a step all enter its
// one left port. A line that returns, or skips over steps, runs under the row in a lane of its own and enters from
// below. Up to ten steps stand in one row; more wrap into equal rows, each joined to the next by one line that runs
// under its row and back to the left. Every line is orthogonal with rounded elbows.
import { boxOf, flatten, inflate, overlaps, rounded, segHitsRect } from './geom.ts';
import { wrap } from './text.ts';
import type { Font, Label, Layout, Measure, PEdge, PNode, Prepared, Pt, Rect, WorkEdge, WorkNode } from './model.ts';

/** The most steps one row holds. */
export const ROW_MAX = 10;
/** A step card's insets: words start `padX` in, and the right side keeps room for the tick of a played step. */
export const CARD = { padX: 12, padY: 10, tick: 20, radius: 8, minText: 96, maxText: 228 };
/** “States against a flow”: from a step's number to its name. */
export const NUM_GAP = 7;
/** The elbow's radius. */
export const ELBOW = 10;
const GAP = 32; // between two cards of one row: a short plain arrow, as the approved sketch draws it
const GAP_ROUTED = 64; // when lines also climb or drop between the cards
const ROW_GAP = 36; // between two rows of one band, more when the words of a line between them need it
const LANE_FIRST = 18; // from a card's foot to the first lane under it
const LANE = 12; // between two lanes
const LANE_WORDS = 22; // more between two lanes when a line in them carries words
const BAND_GAP = 28; // between the last lane of a band and the next band
const PORT_DX = 8; // the foot's port that a line leaves from (right) and enters (left), from the card's middle
const SLOT_OUT = 12; // from a card's right side to the line that leaves it downward
const SLOT_IN = 22; // from a card's left side to the line that rises into it
const SLOT_STEP = 24; // from a card's right side to where a branch turns to the next row
const WORDS_AT = 32; // from a card's right side to an arrow's words, when lines climb or drop in the gap

/** Lines of a name no wider than `limit`, at most two; a name that needs more ends in "…". Where steps do not stand
 *  under each other (`byLetter` false) the cut falls after a whole word; where they stand in columns (a flow that wraps
 *  into rows) it falls at the letter where the name no longer fits, the second line filled to the edge. */
export function twoLines(name: string, f: Font, limit: number, measure: Measure, byLetter = false): string[] {
  const t = wrap(name, f, limit, measure);
  if (t.lines.length <= 2) return t.lines;
  const words = name.split(/\s+/).filter(Boolean);
  if (byLetter) {
    // The first line takes whole words up to the edge; the rest is cut once, at the last letter that leaves room for "…".
    let n = 1;
    while (n < words.length && measure(words.slice(0, n + 1).join(' '), f) <= limit) n++;
    const first = words.slice(0, n).join(' '), rest = words.slice(n).join(' ');
    // A single word wider than the line is cut at its letters, and nothing is left for a second line.
    if (!rest || measure(first, f) > limit) return [letters(first + (rest ? ' ' + rest : ''), f, limit, measure)];
    return [first, letters(rest, f, limit, measure)];
  }
  const first = t.lines[0]!;
  let rest = words.slice(first.split(/\s+/).length);
  while (rest.length > 1 && measure(rest.join(' ') + '…', f) > limit) rest = rest.slice(0, -1);
  return [first, rest.join(' ') + '…'];
}

/** The longest start of `text` that, with "…" after it, is no wider than `limit`; `text` itself is cut once, never twice. */
function letters(text: string, f: Font, limit: number, measure: Measure): string {
  let n = text.length;
  while (n > 1 && measure(text.slice(0, n).trimEnd() + '…', f) > limit) n--;
  return text.slice(0, n).trimEnd() + '…';
}

/** Equal cards for every step, as wide as the widest name on one line, up to the most a card holds; only a name wider
 *  than that takes a second line (and one longer than two is cut). The height is the tallest's. A step's second line
 *  (its sentence) shows only when it fits whole on one line. */
export function flowCards(nodes: PNode[], notes: Map<string, string>, step: Font, word: Font, measure: Measure): void {
  const longestWord = Math.max(0, ...nodes.flatMap((n) => n.name.split(/\s+/).map((w) => measure(w, step))));
  const widest = Math.max(0, ...nodes.map((n) => measure(n.name, step)));
  let limit = Math.min(CARD.maxText, Math.max(CARD.minText, Math.ceil(longestWord), Math.ceil(widest)));
  while (limit < CARD.maxText && nodes.some((n) => wrap(n.name, step, limit, measure).lines.length > 2)) limit += 12;
  limit = Math.min(limit, CARD.maxText);
  // Steps of a flow that wraps into rows stand in columns: their names are cut at the letter.
  const lines = nodes.map((n) => twoLines(n.name, step, limit, measure, nodes.length > ROW_MAX));
  const text = Math.ceil(Math.max(CARD.minText, ...lines.flatMap((ls) => ls.map((l) => measure(l, step)))));
  const shown = nodes.map((n) => {
    const s = notes.get(n.id)?.trim();
    return s && measure(s, word) <= text ? s : undefined;
  });
  const most = Math.max(1, ...lines.map((l) => l.length));
  const h = 2 * CARD.padY + most * step.lh + (shown.some(Boolean) ? word.lh + 2 : 0);
  // A flow is a process with a beginning and an end: each step carries its number in the flow's order, in the step's
  // own face, every number given the room of the widest so that the names start in one column.
  const lead = Math.ceil(Math.max(...nodes.map((_, i) => measure(String(i + 1), step)))) + NUM_GAP;
  nodes.forEach((n, i) => {
    n.lines = lines[i]!;
    n.num = i + 1;
    n.lead = lead;
    n.w = CARD.padX + lead + text + CARD.tick;
    n.h = Math.max(40, h);
    n.rx = CARD.radius;
    n.start = true;
    const note = shown[i];
    if (note) n.note = note;
  });
}

type Place = { col: number; row: number; band: number; lc: number };

/** Columns by the longest way from the start along lines that go forward in the plan's order; rows only where two
 *  steps stand in one column. */
function places(G: Prepared): Map<string, Place> {
  const idx = new Map(G.nodes.map((n, i) => [n.id, i]));
  const forward = G.edges.filter((e) => idx.get(e.from)! < idx.get(e.to)!);
  const col = new Map<string, number>();
  G.nodes.forEach((n, i) => {
    const ins = forward.filter((e) => e.to === n.id).map((e) => col.get(e.from)! + 1);
    col.set(n.id, ins.length ? Math.max(...ins) : i === 0 ? 0 : col.get(G.nodes[i - 1]!.id)! + 1);
  });
  const taken = new Map<number, Set<number>>();
  const row = new Map<string, number>();
  for (const n of G.nodes) {
    const c = col.get(n.id)!;
    const from = forward.filter((e) => e.to === n.id).map((e) => row.get(e.from)!).filter((r) => r !== undefined);
    let r = from.length ? Math.min(...from) : 0;
    const used = taken.get(c) ?? new Set<number>();
    while (used.has(r)) r++;
    used.add(r);
    taken.set(c, used);
    row.set(n.id, r);
  }
  const cols = Math.max(0, ...col.values()) + 1;
  const bands = Math.ceil(cols / ROW_MAX);
  const per = Math.ceil(cols / bands);
  const out = new Map<string, Place>();
  for (const n of G.nodes) {
    const c = col.get(n.id)!;
    out.set(n.id, { col: c, row: row.get(n.id)!, band: Math.floor(c / per), lc: c % per });
  }
  return out;
}

type Kind = 'straight' | 'step' | 'lane' | 'wrap';

/** Lanes for lines that run side by side: the shortest nearest, two in one lane only when their runs keep apart. */
function lanes(runs: { id: string; a: number; b: number; words: boolean }[]): Map<string, number> {
  const lane = new Map<string, number>();
  const used: [number, number][][] = [];
  for (const r of [...runs].sort((p, q) => Math.abs(p.b - p.a) - Math.abs(q.b - q.a) || p.id.localeCompare(q.id))) {
    // A line with words keeps its lane to itself: its words stand under its run, in the room before the next lane.
    const lo = r.words ? -Infinity : Math.min(r.a, r.b) - 14, hi = r.words ? Infinity : Math.max(r.a, r.b) + 14;
    let i = 0;
    while (used[i]?.some(([x, y]) => lo < y && x < hi)) i++;
    (used[i] ??= []).push([lo, hi]);
    lane.set(r.id, i);
  }
  return lane;
}

/** The rows layout of a flow. */
export function rows(G: Prepared): Layout {
  const at = places(G);
  const P = (id: string) => at.get(id)!;
  const CW = Math.max(...G.nodes.map((n) => n.w)), CH = Math.max(...G.nodes.map((n) => n.h));
  const per = Math.max(1, ...G.nodes.map((n) => P(n.id).lc + 1));
  const bandCount = Math.max(1, ...G.nodes.map((n) => P(n.id).band + 1));
  const rowsOf = Array.from({ length: bandCount }, (_, b) => Math.max(1, ...G.nodes.filter((n) => P(n.id).band === b).map((n) => P(n.id).row + 1)));
  const multi = rowsOf.some((r) => r > 1);
  const rowGap = Math.max(ROW_GAP, ...G.edges.map((e) => (e.label ? e.label.h + 14 : 0)));

  const kindOf = (e: PEdge): Kind => {
    const a = P(e.from), b = P(e.to);
    if (a.band !== b.band) return 'wrap';
    if (b.col === a.col + 1) return a.row === b.row ? 'straight' : 'step';
    return 'lane';
  };
  // Columns: one width for every card; the gap after a column fits the words of the arrows across it.
  const gaps = Array.from({ length: per }, (): number => (multi ? GAP_ROUTED : GAP));
  for (const e of G.edges) {
    if (!e.label) continue;
    const k = kindOf(e);
    if (k === 'straight') { const c = P(e.from).lc; gaps[c] = Math.max(gaps[c]!, e.label.w + (multi ? WORDS_AT + SLOT_IN + 10 : 20)); }
  }
  const colX: number[] = [];
  for (let c = 0, x = 0; c < per; c++) { colX.push(x); x += CW + gaps[c]!; }

  // Bands from the top: their rows, the lane under them and the lane of the lines to another band.
  const inBand = (b: number) => G.edges.filter((e) => { const k = kindOf(e); return P(e.from).band === b && (k === 'lane' || k === 'wrap'); });
  const leftOf = (id: string) => colX[P(id).lc]!, cx = (id: string) => leftOf(id) + CW / 2;
  const bottomRow = (id: string) => P(id).row === rowsOf[P(id).band]! - 1;
  // Where a line leaves and where it enters, along the lane it runs in.
  const outX = (e: PEdge) => (bottomRow(e.from) ? cx(e.from) + PORT_DX : leftOf(e.from) + CW + SLOT_OUT);
  const inX = (e: PEdge) => (kindOf(e) === 'lane' && bottomRow(e.to) ? cx(e.to) - PORT_DX : leftOf(e.to) - SLOT_IN);
  const bandTop: number[] = [], laneY = new Map<string, number>();
  let y = 0;
  for (let b = 0; b < bandCount; b++) {
    bandTop.push(y);
    const foot = y + rowsOf[b]! * CH + (rowsOf[b]! - 1) * rowGap;
    let next = foot;
    for (const kind of ['lane', 'wrap'] as const) {
      const list = inBand(b).filter((e) => kindOf(e) === kind);
      if (!list.length) continue;
      const lane = lanes(list.map((e) => ({ id: e.id, a: outX(e), b: inX(e), words: !!e.label })));
      const count = Math.max(...lane.values()) + 1;
      const pitch = LANE + (list.some((e) => e.label) ? LANE_WORDS : 0);
      for (const e of list) laneY.set(e.id, next + LANE_FIRST + lane.get(e.id)! * pitch);
      next += LANE_FIRST + (count - 1) * pitch + (list.some((e) => e.label) ? LANE_WORDS : 0);
    }
    y = next + BAND_GAP;
  }
  const nodes: WorkNode[] = G.nodes.map((n) => {
    const p = P(n.id);
    return { ...n, w: CW, h: CH, x: colX[p.lc]! + CW / 2, y: bandTop[p.band]! + p.row * (CH + rowGap) + CH / 2 };
  });
  const node = new Map(nodes.map((n) => [n.id, n]));
  const right = (n: WorkNode): Pt => ({ x: n.x + n.w / 2, y: n.y }), left = (n: WorkNode): Pt => ({ x: n.x - n.w / 2, y: n.y });
  const foot = (n: WorkNode, dx: number): Pt => ({ x: n.x + dx, y: n.y + n.h / 2 });

  const edges: WorkEdge[] = G.edges.map((e) => {
    const u = node.get(e.from)!, v = node.get(e.to)!;
    const k = kindOf(e);
    let pts: Pt[];
    if (k === 'straight') pts = [right(u), left(v)];
    else if (k === 'step') {
      const mid = u.x + u.w / 2 + SLOT_STEP;
      pts = [right(u), { x: mid, y: u.y }, { x: mid, y: v.y }, left(v)];
    } else {
      const ly = laneY.get(e.id)!;
      const start: Pt[] = bottomRow(u.id) ? [foot(u, PORT_DX)] : [right(u), { x: outX(e), y: u.y }];
      const sx = start[start.length - 1]!.x;
      const end: Pt[] = k === 'lane' && bottomRow(v.id)
        ? [{ x: inX(e), y: ly }, foot(v, -PORT_DX)]
        : [{ x: inX(e), y: ly }, { x: inX(e), y: v.y }, left(v)];
      pts = [...start, { x: sx, y: ly }, ...end];
    }
    const segs = rounded(pts, ELBOW);
    const label = k === 'straight' && e.label
      ? { x: multi ? u.x + u.w / 2 + WORDS_AT : (u.x + u.w / 2 + v.x - v.w / 2) / 2 - e.label.w / 2, y: u.y - 6 - e.label.h, w: e.label.w, h: e.label.h, lines: e.label.lines }
      : null;
    return { id: e.id, from: e.from, to: e.to, segs, label, needsLabel: !!e.label && !label, e, head: [], inward: false, pts } as WorkEdge & { pts: Pt[] };
  });
  // Words beside their own line: an arrow's over it in the gap, every other line's along one of its straight runs, at
  // the first place that touches no card, no other words and no line. What finds no such place is left to the
  // general search (labels.ts).
  const placed: Rect[] = [];
  const polys = edges.map((e) => flatten(e.segs, 24));
  const clear = (b: Rect, self: WorkEdge) =>
    !nodes.some((n) => overlaps(inflate(b, 4), boxOf(n))) && !placed.some((p) => overlaps(inflate(b, 3), p)) &&
    !polys.some((pts) => pts.some((p, i) => i > 0 && segHitsRect(pts[i - 1]!, p, inflate(b, 2)))) && (void self, true);
  for (const e of edges) {
    if (!e.label) continue;
    if (clear(e.label, e)) placed.push(e.label);
    else { e.label = null; e.needsLabel = true; }
  }
  for (const e of edges.filter((x) => x.needsLabel)) {
    const w = e.e.label!.w, h = e.e.label!.h, pts = (e as WorkEdge & { pts: Pt[] }).pts;
    let found: Label | null = null;
    search: for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!;
      const flat = Math.abs(a.y - b.y) < 0.5, len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 2 * ELBOW) continue;
      for (let s = 0.5, k = 0; k < 40; k++, s = 0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.05) {
        if (s < 0 || s > 1) continue;
        const p = { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s };
        for (const side of [1, -1]) {
          const box = flat ? { x: p.x - w / 2, y: side > 0 ? p.y + 5 : p.y - 5 - h, w, h } : { x: side > 0 ? p.x + 7 : p.x - 7 - w, y: p.y - h / 2, w, h };
          if (clear(box, e)) { found = { ...box, lines: e.e.label!.lines }; break search; }
        }
      }
    }
    if (found) { e.label = found; e.needsLabel = false; placed.push(found); }
  }
  for (const e of edges) delete (e as Partial<WorkEdge & { pts: Pt[] }>).pts;
  return { kind: 'flow', nodes, edges, groups: [], center: null, meta: { rows: bandCount }, offset: { x: 0, y: 0 }, width: 0, height: 0 };
}
