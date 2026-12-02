// “Two drawings”: how a choice was made. The question stands at the top; one line leaves it and runs down a trunk at
// its left, turning on a rounded elbow into each option in the order they were weighed. Under an option stand its words
// (what it would mean). The option taken is ringed, its line in the accent, and under it its ground: the person's words
// or the proof of the rule it became, or that the assumption it became binds no one. The options not taken step back to
// the secondary tone.
import { CARD, ELBOW } from './flow.ts';
import { rounded } from './geom.ts';
import { heads, quality } from './layout.ts';
import { FONTS, wrap } from './text.ts';
import type { LaidEdge, LaidLabel, LaidNode, Layout, LayoutResult, Measure, Model, Pt, WorkEdge, WorkNode } from './model.ts';

/** The most options a choice shows. */
export const CHOICE_MAX = { options: 10 };
/** The question's and an option's least height, the room an option's words wrap in, and the glyph of what the option
 *  taken became at its right. */
const NODE_H = 36;
const TEXT_MAX = 320;
const QUESTION_PAD = 14;
export const GLYPH = 16;
const GLYPH_GAP = 10;
/** The trunk's distance from the question's left side, and an option's. */
const TRUNK = 20;
const OPTION = 40;
/** From the question to the first option, from an option to its words, between two options. */
const FIRST = 12;
const UNDER = 6;
const BETWEEN = 14;
const MARGIN = 6;

/** The words that refuse a choice over the limit, or nothing. */
export function choiceRefusal(model: Model): string | undefined {
  const options = model.nodes.filter((n) => !n.question).length;
  if (options <= CHOICE_MAX.options) return;
  return `This choice weighs ${options} options; the app draws up to ${CHOICE_MAX.options}, so it reads best split into parts.`;
}

/** Lays out how a choice was made from its question and its options in order. */
export function layoutChoice(model: Model, measure: Measure): LayoutResult {
  const refused = choiceRefusal(model);
  if (refused) return { refused };
  const question = model.nodes.find((n) => n.question) ?? model.nodes[0]!;
  const options = model.nodes.filter((n) => n !== question);
  const q = wrap(question.name, FONTS.subject, TEXT_MAX, measure);
  const qw = Math.ceil(q.width) + 2 * QUESTION_PAD + 2, qh = Math.max(NODE_H, q.lines.length * FONTS.subject.lh + 20);
  const named = options.map((o) => wrap(o.name, FONTS.step, TEXT_MAX, measure));
  const text = Math.ceil(Math.max(0, ...named.map((t) => t.width)));
  const ow = CARD.padX + text + GLYPH_GAP + GLYPH + CARD.padX;
  const words = (s: string | undefined, width: number): LaidLabel | undefined => {
    if (!s) return;
    const t = wrap(s, FONTS.word, width, measure);
    return { x: 0, y: 0, w: Math.ceil(t.width) + 1, h: t.lines.length * FONTS.word.lh, lines: t.lines };
  };
  const room = Math.max(ow - CARD.padX, 280);

  const nodes: (WorkNode & { caption?: LaidLabel; ground?: LaidLabel })[] = [];
  const qn: WorkNode = { id: question.id, idx: question.idx, name: question.name, lines: q.lines, w: qw, h: qh, rx: 8, subject: true, band: 0, x: qw / 2, y: qh / 2 };
  nodes.push(qn);
  let y = qh + FIRST;
  options.forEach((o, i) => {
    const t = named[i]!;
    const h = Math.max(NODE_H, t.lines.length * FONTS.step.lh + 20);
    const n: WorkNode & { caption?: LaidLabel; ground?: LaidLabel } = { id: o.id, idx: o.idx, name: o.name, lines: t.lines, w: ow, h, rx: 8, subject: false, band: 0, x: OPTION + ow / 2, y: y + h / 2, start: true };
    y += h;
    const caption = words(o.caption, room), ground = words(o.ground, room);
    if (caption) { caption.x = OPTION + CARD.padX; caption.y = y + UNDER; y += UNDER + caption.h; n.caption = caption; }
    if (ground) { ground.x = OPTION + CARD.padX; ground.y = y + (caption ? 2 : UNDER); y += (caption ? 2 : UNDER) + ground.h; n.ground = ground; }
    y += BETWEEN;
    nodes.push(n);
  });
  const at = new Map(nodes.map((n) => [n.id, n]));
  // One line from the question's foot to each option, down the trunk and into the option's left side.
  const start: Pt = { x: TRUNK, y: qh };
  const edges: WorkEdge[] = model.edges.filter((e) => e.from === question.id && at.has(e.to)).map((e) => {
    const v = at.get(e.to)!;
    const pts = [start, { x: TRUNK, y: v.y }, { x: v.x - v.w / 2, y: v.y }];
    return { id: e.id, from: e.from, to: e.to, segs: rounded(pts, ELBOW), label: null, needsLabel: false,
      e: { id: e.id, idx: e.idx, from: e.from, to: e.to, label: null, dashed: false }, head: [] };
  });

  const W = Math.max(qw, ...nodes.map((n) => n.x + n.w / 2), ...nodes.flatMap((n) => [n.caption, n.ground].filter(Boolean).map((l) => l!.x + l!.w)));
  const H = y - BETWEEN;
  const L: Layout = { kind: 'choice', nodes, edges, groups: [], center: null, meta: { family: 'choice' }, offset: { x: MARGIN, y: MARGIN }, width: W + 2 * MARGIN, height: H + 2 * MARGIN };
  heads(L);
  const mv = (p: Pt): Pt => ({ x: p.x + MARGIN, y: p.y + MARGIN });
  const shift = (l?: LaidLabel) => (l ? { ...l, x: l.x + MARGIN, y: l.y + MARGIN } : undefined);
  for (const n of nodes) { n.x += MARGIN; n.y += MARGIN; }
  for (const e of edges) {
    e.segs = e.segs.map((s) => ('x1' in s ? { ...s, x1: s.x1 + MARGIN, y1: s.y1 + MARGIN, x: s.x + MARGIN, y: s.y + MARGIN } : { ...s, x: s.x + MARGIN, y: s.y + MARGIN }) as typeof s);
    e.head = e.head.map(mv);
  }
  const meta = new Map(model.nodes.map((n) => [n.id, n]));
  const laidNodes = nodes.map((n): LaidNode => {
    const m = meta.get(n.id)!;
    const caption = shift(n.caption), ground = shift(n.ground);
    return { id: n.id, idx: n.idx, name: n.name, x: n.x, y: n.y, w: n.w, h: n.h, rx: n.rx, lines: n.lines, subject: n.subject, group: undefined, pinned: false,
      ...(n.start ? { start: true } : {}), ...(caption ? { caption } : {}), ...(ground ? { ground } : {}), ...(m.taken ? { taken: m.taken } : {}), ...(n === qn ? { question: true } : {}) };
  });
  const laidEdges = edges.map((e): LaidEdge => ({ id: e.id, from: e.from, to: e.to, segs: e.segs, head: e.head, label: null, loop: false, dashed: false }));
  return {
    laid: { kind: 'choice', nodes: laidNodes, edges: laidEdges, groups: [], width: L.width, height: L.height, offset: L.offset, meta: { ...L.meta, tried: [] } },
    quality: quality(L),
    previous: { family: 'choice', dir: null, rowGap: null, nodes: laidNodes.map((n) => ({ name: n.name, x: n.x, y: n.y })), layerOf: null },
  };
}
