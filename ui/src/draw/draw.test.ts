import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutModel, LIMITS } from './layout.ts';
import { faults } from './faults.ts';
import { parse } from './parse.ts';
import { SAMPLES, PAIRS, PINNED } from './samples.ts';
import { overlaps, boxOf } from './geom.ts';
import type { Font, Kind, Laid, Measure, Model, Previous } from './model.ts';

// A measure without a page: widths per character in em, about those of Inter, a little wider at weight 600.
const NARROW = new Set("iljtfr.,:;!|'I()");
const WIDE = new Set('mwMW');
const em = (c: string): number => {
  if (c === ' ') return 0.28;
  if (NARROW.has(c)) return 0.3;
  if (WIDE.has(c)) return 0.88;
  if (c >= 'A' && c <= 'Z') return 0.68;
  if (c >= '0' && c <= '9') return 0.62;
  if (c === '-' || c === '>') return 0.5;
  return 0.57;
};
const measure: Measure = Object.assign(
  (text: string, f: Font): number => [...text].reduce((s, c) => s + em(c), 0) * f.size * (f.weight >= 600 ? 1.05 : 1),
  { metrics: (f: Font) => ({ asc: 0.97 * f.size, desc: 0.24 * f.size }) },
);

const laidOf = (model: Model, opts?: { previous?: Previous | null }): { laid: Laid; previous: Previous } => {
  const r = layoutModel(model, measure, opts);
  if ('refused' in r) throw new Error('refused: ' + r.refused);
  return r;
};
const SIX = ['textOverflow', 'wordOnNode', 'wordOnWord', 'lineThroughNode', 'lineThroughWord', 'outside'] as const;
const six = (c: Record<string, number>): number => SIX.reduce((s, k) => s + (c[k] ?? 0), 0);
const line = (c: Record<string, number>): string => Object.entries(c).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(' ') || 'none';

test('every sample lays out without a fault', () => {
  let slowest = { name: '', ms: 0 };
  for (const [name, text] of Object.entries(SAMPLES)) {
    const model = parse(text);
    const t0 = performance.now();
    const { laid } = laidOf(model);
    const ms = performance.now() - t0;
    if (ms > slowest.ms) slowest = { name, ms };
    const f = faults(laid, model, measure);
    console.log(`sample ${name}: ${ms.toFixed(1)} ms, ${laid.meta.family} ${laid.meta.dir ?? ''}, ${Math.round(laid.width)}x${Math.round(laid.height)}, faults ${line(f.counts)}`);
    assert.equal(six(f.counts), 0, `${name}: ${JSON.stringify(f.found)}`);
    assert.equal(f.counts.groupClash, 0, `${name} group clash: ${JSON.stringify(f.found.groupClash)}`);
  }
  console.log(`slowest sample: ${slowest.name} ${slowest.ms.toFixed(1)} ms`);
});

// Random graphs for the limits: names and words from a small vocabulary, seeded.
function rng(seed: number): () => number { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const WORDS = ['Core', 'Board', 'Record', 'Speech', 'Plan', 'Build', 'Site', 'Menu', 'Window', 'Agent', 'Terminal', 'Package', 'Review', 'Check', 'Release', 'Device', 'Settings', 'Proxy', 'Model', 'Cache'];
const VERBS = ['reads', 'writes', 'starts', 'asks', 'keeps', 'sends', 'shows', 'checks', 'waits for', 'opens'];
function randomGraph(kind: Kind, n: number, e: number, seed: number): string {
  const r = rng(seed);
  const pick = <T>(xs: T[]): T => xs[Math.floor(r() * xs.length)]!;
  const names: string[] = [];
  while (names.length < n) {
    const k = 1 + Math.floor(r() * 3);
    const nm = Array.from({ length: k }, () => pick(WORDS)).join(' ') + ' ' + names.length;
    names.push(nm);
  }
  const lines = [`${kind} "Random ${n} by ${e}."`];
  const seen = new Set<string>();
  for (let i = 1; i < n; i++) { const j = Math.floor(r() * i); lines.push(`  "${names[j]}" -> "${names[i]}" : ${pick(VERBS)}`); seen.add(j + '>' + i); }
  let guard = 0;
  while (lines.length - 1 < e && guard++ < 1000) {
    const a = Math.floor(r() * n), b = Math.floor(r() * n);
    if (a === b || seen.has(a + '>' + b)) continue;
    seen.add(a + '>' + b);
    lines.push(`  "${names[a]}" -> "${names[b]}" : ${pick(VERBS)}`);
  }
  return lines.join('\n');
}

test('random graphs up to the limits lay out without a fault', () => {
  let laidCount = 0, refused = 0, slowest = 0, slowestName = '';
  const bad: string[] = [];
  for (const kind of ['states', 'architecture', 'flow'] as const) for (const n of [4, 6, 8, 10, 12, 14, 16, 20, 24, 30]) for (const f of [1, 1.4, 1.8]) {
    const e = Math.max(n - 1, Math.round(n * f));
    for (const seed of [1, 2, 3]) {
      const model = parse(randomGraph(kind, n, e, seed * 7919 + n * 31 + Math.round(f * 10)));
      const name = `${kind} ${n} nodes ${e} lines (${seed})`;
      const t0 = performance.now();
      const r = layoutModel(model, measure);
      const ms = performance.now() - t0;
      if ('refused' in r) {
        refused++;
        assert.ok(model.nodes.length > LIMITS.maxNodes || model.edges.length > LIMITS.maxEdges, `${name} refused within the limits`);
        continue;
      }
      laidCount++;
      if (ms > slowest) { slowest = ms; slowestName = name; }
      const c = faults(r.laid, model, measure).counts;
      if (six(c) > 0) bad.push(`${name}: ${line(c)}`);
    }
  }
  console.log(`random graphs: ${laidCount} laid out, ${refused} refused, slowest ${slowestName} ${slowest.toFixed(0)} ms, with faults: ${bad.length}`);
  for (const b of bad) console.log('  fault ' + b);
  assert.equal(laidCount, 270 - refused);
  assert.ok(laidCount > 0);
  assert.deepEqual(bad, []);
});

test('a diagram over the limits is refused with a sentence', () => {
  const nodes = (n: number): string => Array.from({ length: n }, (_, i) => `  Node ${i}`).join('\n');
  const many = layoutModel(parse('architecture "Too many."\n' + nodes(25)), measure);
  assert.deepEqual(many, { refused: 'This diagram holds 25 things and 0 lines; the app draws up to 24 things and 40 lines, so it reads best split into parts.' });
  const lines = Array.from({ length: 41 }, (_, i) => `  Node ${i % 10} -> Node ${(i + 1 + (i >= 10 ? 1 : 0) + Math.floor(i / 20)) % 10} : link ${i}`).join('\n');
  const model = parse('architecture "Too many lines."\n' + lines);
  assert.equal(model.edges.length, 41);
  assert.ok(model.nodes.length <= 24);
  const refused = layoutModel(model, measure);
  assert.deepEqual(refused, { refused: `This diagram holds ${model.nodes.length} things and 41 lines; the app draws up to 24 things and 40 lines, so it reads best split into parts.` });
  const fits = layoutModel(parse('architecture "Fits."\n' + nodes(24)), measure);
  assert.ok('laid' in fits);
});

test('a pinned node stays at its pin and nothing overlaps it', () => {
  for (const [name, { text, pins }] of Object.entries(PINNED)) {
    const first = laidOf(parse(text)).laid;
    const at = new Map(first.nodes.map((n) => [n.name, n]));
    const want = Object.entries(pins).map(([nm, [dx, dy]]) => ({ nm, x: Math.round(at.get(nm)!.x + dx), y: Math.round(at.get(nm)!.y + dy) }));
    const model = parse(text + '\n' + want.map((p) => `  pin "${p.nm}" at ${p.x} ${p.y}`).join('\n'));
    const { laid } = laidOf(model);
    const got = new Map(laid.nodes.map((n) => [n.name, n]));
    let worst = 0;
    for (const p of want) {
      const n = got.get(p.nm)!;
      assert.ok(n.pinned, `${name}: ${p.nm} is marked pinned`);
      worst = Math.max(worst, Math.hypot(n.x - laid.offset.x - p.x, n.y - laid.offset.y - p.y));
    }
    assert.ok(worst < 1e-6, `${name}: pin deviation ${worst}`);
    for (const a of laid.nodes) for (const b of laid.nodes) {
      if (a !== b && (a.pinned || b.pinned)) assert.ok(!overlaps(boxOf(a), boxOf(b)), `${name}: ${a.name} overlaps ${b.name}`);
    }
    console.log(`pins ${name}: deviation ${worst}, faults ${line(faults(laid, model, measure).counts)}`);
  }
});

const names = (laid: Laid): Map<string, { x: number; y: number }> => new Map(laid.nodes.map((n) => [n.name, { x: n.x, y: n.y }]));
function moves(a: Map<string, { x: number; y: number }>, b: Map<string, { x: number; y: number }>): { nodes: number; rawMean: number; rawMax: number; alignedMean: number; alignedMax: number } {
  const common = [...a.keys()].filter((k) => b.has(k));
  const d = common.map((k) => ({ dx: b.get(k)!.x - a.get(k)!.x, dy: b.get(k)!.y - a.get(k)!.y }));
  const mx = d.reduce((s, v) => s + v.dx, 0) / d.length, my = d.reduce((s, v) => s + v.dy, 0) / d.length;
  const raw = d.map((v) => Math.hypot(v.dx, v.dy)), aligned = d.map((v) => Math.hypot(v.dx - mx, v.dy - my));
  const mean = (xs: number[]): number => xs.reduce((s, v) => s + v, 0) / xs.length;
  return { nodes: common.length, rawMean: mean(raw), rawMax: Math.max(...raw), alignedMean: mean(aligned), alignedMax: Math.max(...aligned) };
}

// The PoC's stability mode measures how far the existing nodes move, by their mean and largest
// move, as they are and after taking out the move all of them share. Its worst measured values
// with the previous layout were a largest raw move of 105 px and a largest aligned move of 83 px.
const BOUND = { rawMax: 110, alignedMax: 90 };

test('adding one node or one edge moves the existing nodes little', () => {
  for (const [name, [before, after]] of Object.entries(PAIRS)) {
    const a = laidOf(parse(before));
    const afterModel = parse(after);
    const fresh = laidOf(afterModel);
    const hinted = laidOf(afterModel, { previous: JSON.parse(JSON.stringify(a.previous)) as Previous });
    const mf = moves(names(a.laid), names(fresh.laid)), mh = moves(names(a.laid), names(hinted.laid));
    const r1 = (x: number): number => Math.round(x * 10) / 10;
    console.log(`stability ${name}: fresh rawMax ${r1(mf.rawMax)} alignedMax ${r1(mf.alignedMax)} alignedMean ${r1(mf.alignedMean)}; hinted rawMax ${r1(mh.rawMax)} alignedMax ${r1(mh.alignedMax)} alignedMean ${r1(mh.alignedMean)} (${a.laid.meta.family} ${a.laid.meta.dir ?? ''} to ${hinted.laid.meta.family} ${hinted.laid.meta.dir ?? ''})`);
    assert.ok(mh.rawMax <= BOUND.rawMax, `${name}: largest move ${mh.rawMax}`);
    assert.ok(mh.alignedMax <= BOUND.alignedMax, `${name}: largest move after the shared move ${mh.alignedMax}`);
    assert.ok(mh.alignedMean <= mf.alignedMean + 0.5, `${name}: hinted ${mh.alignedMean} is no steadier than fresh ${mf.alignedMean}`);
    assert.equal(six(faults(hinted.laid, afterModel, measure).counts), 0);
  }
});

test('the same input gives the same coordinates, and the previous layout survives JSON', () => {
  for (const [name, text] of Object.entries(SAMPLES)) {
    const a = laidOf(parse(text)), b = laidOf(parse(text));
    assert.deepEqual(a.laid, b.laid, name);
    assert.deepEqual(a.previous, b.previous, name);
    assert.deepEqual(JSON.parse(JSON.stringify(a.previous)), a.previous, name);
  }
});
