// “Two drawings”: who does what, in order. One horizontal lane per actor (the person, each agent by its product name
// and mark, the app, an outside service), in the order each first takes a step, with a hairline between lanes and
// nothing else round them. Steps stand left to right, one column per position; steps that happen together share a
// column. A line runs from each step to each step of the next column: straight inside a lane, and where the work
// passes to another lane it turns once in the gap between the columns, with rounded elbows. A handover's few words
// stand beside its line in a free place. The drawing never wraps: when it is wider than its widest width it narrows
// its gaps first, then its steps, then it is shown smaller as a whole.
import { CARD, ELBOW, twoLines } from './flow.ts';
import { boxOf, flatten, inflate, overlaps, rounded, segHitsRect } from './geom.ts';
import { heads, prepare, quality } from './layout.ts';
import { FONTS } from './text.ts';
import type { LaidEdge, LaidLane, LaidNode, Layout, LayoutResult, Measure, Model, PEdge, Pt, Rect, WorkEdge, WorkNode } from './model.ts';

/** The most a drawing of who does what holds, and its widest width before it is shown smaller: the room of a part's
 *  canvas at 100 % in a window 1440 px wide beside the tool tray. */
export const LANES_MAX = { lanes: 8, steps: 24, width: 1080 };
/** Between two columns. A line that passes the work on turns `TURN` after the step it leaves, so the narrowest gap
 *  keeps an elbow there and an elbow and a straight run as long as the head before the step it enters. */
const GAP = 40;
const TURN = ELBOW + 2;
const GAP_MIN = TURN + 2 * ELBOW;
/** Above and below a step inside its lane. */
const LANE_PAD = 12;
/** From the longest lane name to the first column. */
const LABEL_GAP = 20;
/** A lane's mark and the room after it. */
export const LANE_MARK = 14;
const MARK_GAP = 7;
/** The widest a step's words stand on one line, and the narrowest they may become when the drawing narrows its steps;
 *  a name takes two lines at most, a step's sentence its second line only when it fits whole. */
const WIDEST = 180;
const NARROWEST = 64;
const MARGIN = 6;

type Placed = { gaps: number[]; trunk: number[]; text: number };

/** The words that refuse a drawing over the limits, or nothing. */
export function lanesRefusal(model: Model): string | undefined {
  const lanes = model.lanes?.length ?? 0, steps = model.nodes.length;
  if (lanes <= LANES_MAX.lanes && steps <= LANES_MAX.steps) return;
  return `This drawing holds ${steps} steps in ${lanes} lanes; the app draws up to ${LANES_MAX.steps} steps in ${LANES_MAX.lanes} lanes, so it reads best split into parts.`;
}

/** Lays out who does what from its lanes and its steps' lanes and columns. */
export function layoutLanes(model: Model, measure: Measure): LayoutResult {
  const refused = lanesRefusal(model);
  if (refused) return { refused };
  const G = prepare(model, measure);
  const meta = new Map(model.nodes.map((n) => [n.id, n]));
  const lanes = model.lanes ?? [];
  const laneOf = (id: string) => meta.get(id)?.lane ?? 0, colOf = (id: string) => meta.get(id)?.column ?? 0;
  const cols = Math.max(0, ...G.nodes.map((n) => colOf(n.id))) + 1;
  const notes = new Map(model.nodes.flatMap((n) => (n.note ? [[n.id, n.note] as [string, string]] : [])));

  // Each lane's name, after its mark where it has one.
  const nameF = FONTS.step;
  const marked = (i: number) => lanes[i]!.actor === 'agent' || lanes[i]!.actor === 'app';
  const labelW = lanes.map((l, i) => (marked(i) ? LANE_MARK + MARK_GAP : 0) + Math.ceil(measure(l.name, nameF)));
  const left = Math.max(0, ...labelW) + LABEL_GAP;

  // Equal cards as a flow's (flow.ts), without the room a played step's tick needs.
  const cards = (most: number): { CW: number; CH: number } => {
    const lines = G.nodes.map((n) => twoLines(n.name, FONTS.step, most, measure));
    // A step's sentence widens the cards up to the widest its words may stand, so that it shows whole.
    const sentences = G.nodes.map((n) => measure(notes.get(n.id)?.trim() ?? '', FONTS.word)).filter((w) => w <= most);
    const text = Math.ceil(Math.max(NARROWEST, ...sentences, ...lines.flatMap((ls) => ls.map((l) => measure(l, FONTS.step)))));
    const shown = G.nodes.map((n) => { const s = notes.get(n.id)?.trim(); return s && measure(s, FONTS.word) <= text ? s : undefined; });
    const tallest = Math.max(1, ...lines.map((l) => l.length));
    const CH = Math.max(40, 2 * CARD.padY + tallest * FONTS.step.lh + (shown.some(Boolean) ? FONTS.word.lh + 2 : 0));
    G.nodes.forEach((n, i) => {
      n.lines = lines[i]!;
      n.w = 2 * CARD.padX + text;
      n.h = CH;
      n.rx = CARD.radius;
      n.start = true;
      const note = shown[i];
      if (note) n.note = note; else delete n.note;
    });
    return { CW: 2 * CARD.padX + text, CH };
  };
  // A gap holds the words of a straight handover over its line.
  const straight = (e: PEdge) => laneOf(e.from) === laneOf(e.to);
  const wordsGap = (c: number) => Math.max(0, ...G.edges.filter((e) => e.label && straight(e) && colOf(e.from) === c).map((e) => e.label!.w + 20));
  const widthOf = (CW: number, gaps: number[]) => left + cols * CW + gaps.reduce((s, g) => s + g, 0);

  let text = WIDEST;
  let { CW, CH } = cards(text);
  let gaps = Array.from({ length: Math.max(0, cols - 1) }, (_, c) => Math.max(GAP, wordsGap(c)));
  // Too wide: the gaps narrow first, then the steps, then the drawing is shown smaller.
  if (widthOf(CW, gaps) > LANES_MAX.width && cols > 1) {
    const room = (LANES_MAX.width - left - cols * CW) / (cols - 1);
    gaps = gaps.map((g, c) => Math.max(GAP_MIN, wordsGap(c), Math.min(g, room)));
  }
  while (widthOf(CW, gaps) > LANES_MAX.width && text > NARROWEST) {
    text = Math.max(NARROWEST, text - 12);
    ({ CW, CH } = cards(text));
  }

  const LH = CH + 2 * LANE_PAD;
  const place = (p: Placed) => {
    const colX: number[] = [];
    for (let c = 0, x = left; c < cols; c++) { colX.push(x); x += CW + (p.gaps[c] ?? 0); }
    const nodes: WorkNode[] = G.nodes.map((n): WorkNode => ({ ...n, w: CW, h: CH, x: colX[colOf(n.id)]! + CW / 2, y: laneOf(n.id) * LH + LH / 2 }));
    const at = new Map(nodes.map((n) => [n.id, n]));
    const edges = G.edges.map((e): WorkEdge & { pts: Pt[] } => {
      const u = at.get(e.from)!, v = at.get(e.to)!;
      const a = { x: u.x + u.w / 2, y: u.y }, b = { x: v.x - v.w / 2, y: v.y };
      const c = colOf(e.from);
      const pts = u.y === v.y ? [a, b] : [a, { x: a.x + p.trunk[c]!, y: a.y }, { x: a.x + p.trunk[c]!, y: b.y }, b];
      return { id: e.id, from: e.from, to: e.to, segs: rounded(pts, ELBOW), label: null, needsLabel: !!e.label, e, head: [], pts };
    });
    return { nodes, edges, colX };
  };
  const width = () => widthOf(CW, gaps);
  const lanesBox = (i: number): Rect => ({ x: 0, y: i * LH + LH / 2 - nameF.lh / 2, w: labelW[i]!, h: nameF.lh });

  // Words: a straight handover's over its line in the gap; a turning one's beside its turn, in the first free place
  // along it, on its right and then on its left. Where none is free the gap widens to hold them.
  let laid = place({ gaps, trunk: gaps.map(() => TURN), text });
  for (let round = 0; round < 4; round++) {
    const placed: Rect[] = [];
    const H = lanes.length * LH;
    const polys = laid.edges.map((e) => flatten(e.segs, 24));
    const clear = (b: Rect) => b.y >= 0 && b.y + b.h <= H && b.x >= left - 4 && b.x + b.w <= width() &&
      !laid.nodes.some((n) => overlaps(inflate(b, 4), boxOf(n))) && !placed.some((p) => overlaps(inflate(b, 3), p)) &&
      !polys.some((pts) => pts.some((p, i) => i > 0 && segHitsRect(pts[i - 1]!, p, inflate(b, 2)))) &&
      !lanes.some((_, i) => overlaps(inflate(b, 4), lanesBox(i)));
    const wider = new Set<number>();
    for (const e of laid.edges) {
      const words = e.e.label;
      if (!words) continue;
      const pts = e.pts;
      let found: Rect | null = null;
      if (pts.length === 2) {
        const box = { x: (pts[0]!.x + pts[1]!.x) / 2 - words.w / 2, y: pts[0]!.y - 6 - words.h, w: words.w, h: words.h };
        if (clear(box)) found = box;
      } else {
        const x = pts[1]!.x, y0 = pts[1]!.y, y1 = pts[2]!.y, lo = Math.min(y0, y1), hi = Math.max(y0, y1);
        search: for (let k = 0; k < 40; k++) {
          const s = 0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.05;
          if (s < 0 || s > 1) continue;
          const y = lo + ELBOW + (hi - lo - 2 * ELBOW) * s - words.h / 2;
          for (const side of [1, -1]) {
            const box = { x: side > 0 ? x + 7 : x - 7 - words.w, y, w: words.w, h: words.h };
            if (clear(box)) { found = box; break search; }
          }
        }
      }
      if (found) { e.label = { ...found, lines: words.lines }; e.needsLabel = false; placed.push(found); }
      else wider.add(colOf(e.from));
    }
    if (!wider.size) break;
    // The words that found no place stand in their gap, right of a turn that moves near the gap's left.
    const most = (c: number) => Math.max(0, ...laid.edges.filter((e) => e.e.label && colOf(e.from) === c).map((e) => e.e.label!.w));
    gaps = gaps.map((g, c) => (wider.has(c) ? Math.max(g, TURN + 7 + most(c) + 2 * ELBOW) : g));
    laid = place({ gaps, trunk: gaps.map(() => TURN), text });
  }

  // The lanes, then everything moved to start at the margin.
  const H = lanes.length * LH, W = width();
  const L: Layout = { kind: 'lanes', nodes: laid.nodes, edges: laid.edges, groups: [], center: null, meta: { family: 'lanes', rows: 1 }, offset: { x: MARGIN, y: MARGIN }, width: W + 2 * MARGIN, height: H + 2 * MARGIN };
  heads(L);
  const mv = (p: Pt): Pt => ({ x: p.x + MARGIN, y: p.y + MARGIN });
  for (const n of L.nodes) { n.x += MARGIN; n.y += MARGIN; }
  for (const e of L.edges) {
    e.segs = e.segs.map((s) => ('x1' in s ? { ...s, x1: s.x1 + MARGIN, y1: s.y1 + MARGIN, x: s.x + MARGIN, y: s.y + MARGIN } : { ...s, x: s.x + MARGIN, y: s.y + MARGIN }) as typeof s);
    e.head = e.head.map(mv);
    if (e.label) { e.label.x += MARGIN; e.label.y += MARGIN; }
    delete (e as Partial<{ pts: Pt[] }>).pts;
  }
  const q = quality(L);
  const nodes = L.nodes.map((n): LaidNode => ({ id: n.id, idx: n.idx, name: n.name, x: n.x, y: n.y, w: n.w, h: n.h, rx: n.rx, lines: n.lines, subject: false, group: undefined,
    pinned: false, start: true, ...(n.note ? { note: n.note } : {}), lane: laneOf(n.id), column: colOf(n.id) }));
  const edges = L.edges.map((e): LaidEdge => ({ id: e.id, from: e.from, to: e.to, segs: e.segs, head: e.head,
    label: e.label ? { x: e.label.x, y: e.label.y, w: e.label.w, h: e.label.h, lines: e.label.lines } : null, loop: false, dashed: e.e.dashed }));
  const laidLanes = lanes.map((l, i): LaidLane => {
    const box = lanesBox(i);
    return { name: l.name, actor: l.actor, ...(l.agent ? { agent: l.agent } : {}), top: i * LH + MARGIN, h: LH, mark: marked(i) ? LANE_MARK + MARK_GAP : 0,
      label: { x: box.x + MARGIN, y: box.y + MARGIN, w: box.w, h: box.h, lines: [l.name] } };
  });
  const fit = L.width > LANES_MAX.width + 2 * MARGIN ? (LANES_MAX.width + 2 * MARGIN) / L.width : undefined;
  return {
    laid: { kind: 'lanes', nodes, edges, groups: [], width: L.width, height: L.height, offset: L.offset, meta: { ...L.meta, tried: [] }, lanes: laidLanes, ...(fit ? { fit } : {}) },
    quality: q,
    previous: { family: 'lanes', dir: null, rowGap: null, nodes: nodes.map((n) => ({ name: n.name, x: n.x, y: n.y })), layerOf: null },
  };
}