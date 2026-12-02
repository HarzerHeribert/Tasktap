// “Same page”, the drawings: everything the app draws follows one look, measured on the page. A drawn board is one
// surface with one hairline ring and at most one soft shadow, and nothing inside a board's plane carries a filter. A
// node is a quiet fill one step above its board with a hairline ring drawn as a shadow, no border, radius 8. Every line
// is 1.5 px, its elbows rounded at 8 to 12 px, its head a filled triangle 8 px long and 7 px wide, a 6.5 px ring port
// where it leaves a node, the active line in the accent. Words stand beside their line in a tone of 4.5 to 1 or more. A
// flow of four and of eight steps stands in one row of equal cards, each arrow from a step's right side into the next
// step's left side; eleven steps wrap into two equal rows joined by one line under the first; a branch leaves one port
// to a second row and a join enters one port. A played flow keeps its path solid in the accent and its steps ticked. A
// small cyclic states diagram draws arcs round its ring; the other drawings only right angles. A drawing has a line
// only where its data states one. Ties between boards are the same line with ring ports and words beside them.
// node scripts/drawings-check.cjs [--webkit] [--pictures <dir>]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { fixture, now } = require('./craft-scenes.cjs');
const { canvasPlan, TIMER } = require('./part-canvas-fixture.cjs');

const name = engine.name();
const flag = process.argv.indexOf('--pictures');
const out = flag > 0 ? path.resolve(process.argv[flag + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (s) => console.log(name + ': ' + s);
const LINES = 'part/lines';
const claude = { kind: 'agent', agent: 'claude' };
const entry = (key, nm, text, body) => ({ agreement: 'unagreed', element: { key, name: nm, text, body, pictures: [], author: claude } });
const node = (key, nm, says = '') => ({ key, name: nm, says, role: 'entry' });
const edge = (from, to, kind = 'next', says = '') => ({ from, to, kind, says });
const WORDS = ['Cue', 'Count', 'Warn', 'Ring', 'Hold', 'Reset', 'Load', 'Check', 'Call', 'Save', 'Close'];
/** A flow of n steps in order, each followed by the next. */
const chain = (key, n) => {
  const nodes = Array.from({ length: n }, (_, i) => node(key + '/' + i, WORDS[i % WORDS.length] + ' ' + (i + 1)));
  return { nodes, edges: nodes.slice(1).map((m, i) => edge(nodes[i].key, m.key)) };
};

/** Names longer than two lines of a card hold. */
const LONG = ['Ask the stage manager whether every cue of the second act is ready to run tonight', 'Reconfigure the rehearsal timer settings for the whole touring company before the dress rehearsal',
  'Synchronisation of everything the company keeps in its shared calendars and desk notes today'];
const chainLong = (key, n) => {
  const nodes = Array.from({ length: n }, (_, i) => node(key + '/' + i, LONG[i % LONG.length] + ' ' + (i + 1)));
  return { nodes, edges: nodes.slice(1).map((m, i) => edge(nodes[i].key, m.key)) };
};

/** The rehearsal timer's plan with one more part that holds a flow of four, eight and eleven steps and one with a branch
 *  and a join. */
function linesPlan(plan) {
  plan.items.push(entry(LINES, 'Lines', 'Every way a flow can stand.', { kind: 'part' }));
  plan.board.push({ key: LINES, x: 1280, y: 620, part: null, pin: null });
  const b = (k) => 'flow/lines/' + k;
  const branch = {
    nodes: [node(b('branch/a'), 'Take the cue'), node(b('branch/b'), 'Check the desk'), node(b('branch/c'), 'Run the cue'), node(b('branch/d'), 'Ask the stage manager'), node(b('branch/e'), 'Mark it done')],
    edges: [edge(b('branch/a'), b('branch/b')), edge(b('branch/b'), b('branch/c'), 'leads-to', 'ready'), edge(b('branch/b'), b('branch/d'), 'leads-to', 'not ready'),
      edge(b('branch/c'), b('branch/e')), edge(b('branch/d'), b('branch/e'), 'leads-to', 'answered')],
  };
  plan.canvases.push({ part: LINES, groups: ['Four', 'Eight', 'Eleven', 'Branch', 'Long', 'Long rows'], boards: [
    { key: b('four'), kind: 'flow', name: 'Four steps', group: 'Four', drawing: chain(b('four'), 4) },
    { key: b('eight'), kind: 'flow', name: 'Eight steps', group: 'Eight', drawing: chain(b('eight'), 8) },
    { key: b('eleven'), kind: 'flow', name: 'Eleven steps', group: 'Eleven', drawing: chain(b('eleven'), 11) },
    { key: b('branch'), kind: 'flow', name: 'A branch and a join', group: 'Branch', drawing: branch },
    { key: b('long'), kind: 'flow', name: 'Long names in one row', group: 'Long', drawing: chainLong(b('long'), 4) },
    { key: b('longrows'), kind: 'flow', name: 'Long names in rows', group: 'Long rows', drawing: chainLong(b('longrows'), 12) },
  ] });
}

async function start(browser, url) {
  const scene = fixture('normal', 'board');
  canvasPlan(scene.plan, scene.records, scene.project.folder);
  linesPlan(scene.plan);
  const page = await open(browser, {
    label: 'workspace', records: scene.records, url, query: '?project=' + scene.id + '&tab=project', projectFixture: scene.fixtureCall, dpr: out ? 2 : 1,
    fixed: new Date(now), viewport: { width: 1440, height: 900 }, init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(scene.id) + ')',
  });
  page.setDefaultTimeout(15000);
  return { page, scene };
}
const thing = (page, key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
const settle = (page) => page.evaluate(() => new Promise((done) => {
  let last = '', still = 0, n = 0;
  const tick = () => {
    const plane = document.querySelector('.board-plane');
    const now = plane ? getComputedStyle(plane).transform + '|' + [...plane.querySelectorAll(':scope > [data-board-key]')].map((e) => e.style.left + e.style.top).join() : '';
    const ready = [...document.querySelectorAll('.board-plane img')].every((i) => i.complete) && !document.querySelector('.canvas-diagram-wait');
    still = now === last && ready ? still + 1 : 0;
    last = now;
    if (still >= 6 || ++n > 400) done();
    else requestAnimationFrame(tick);
  };
  tick();
}));
const openPart = async (page, project, part) => {
  await page.evaluate(([p, k]) => __board.showOnBoard(p, k), [project, part]);
  await page.waitForTimeout(700);
  await settle(page);
  await thing(page, part).locator('.board-card').dblclick();
  await page.locator('.board-worktable[data-scope="' + part + '"]').waitFor();
  await settle(page);
};
const shot = async (page, label) => {
  if (!out) return;
  await page.mouse.move(2, 2);
  await page.screenshot({ path: path.join(out, label + '-' + name + '.png') });
};

/** Every drawing on the canvas, measured in its own units. */
const measure = (page) => page.evaluate(() => {
  const lum = (c) => {
    const v = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const shadows = (s) => (s === 'none' ? [] : s.split(/,(?![^(]*\))/).map((p) => p.trim()));
  // A shadow with a blur: its third length is more than nothing.
  const blurred = (s) => { const n = s.replace(/rgba?\([^)]*\)|#[0-9a-f]+/gi, '').trim().split(/\s+/).filter((x) => x.endsWith('px')).map(parseFloat); return n.length >= 3 && n[2] > 0; };
  return [...document.querySelectorAll('.board-plane > [data-board-key] .canvas-diagram')].map((fig) => {
    const board = fig.closest('[data-board-key]').dataset.boardKey, frame = fig.closest('.canvas-board-frame');
    const fs = getComputedStyle(frame), k = fig.getBoundingClientRect().width / fig.offsetWidth, origin = fig.getBoundingClientRect();
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: (r.left - origin.left) / k, y: (r.top - origin.top) / k, w: r.width / k, h: r.height / k }; };
    const lines = [...fig.querySelectorAll('path[data-line]')].map((p) => {
      const d = p.getAttribute('d'), ops = [...d.matchAll(/([MLQC])([^MLQC]*)/g)].map(([, op, a]) => [op, a.trim().split(/[ ,]+/).map(Number)]);
      // An elbow is a curve that rounds the corner between two straight runs; a curve straight from a node is an arc.
      // Two elbows that meet with no run between them make a jog shorter than 16: those are half the jog.
      const radii = [], jogs = [];
      const run = (j) => ops[j]?.[0] === 'L' && ops[j - 1] ? Math.hypot(ops[j][1][0] - ops[j - 1][1].at(-2), ops[j][1][1] - ops[j - 1][1].at(-1)) : Infinity;
      ops.forEach(([op, n], i) => {
        if (op !== 'Q' || ops[i - 1]?.[0] !== 'L') return;
        const r = Math.hypot(n[2] - n[0], n[3] - n[1]);
        if ((ops[i - 2]?.[0] === 'Q' && run(i - 1) < 0.5) || (ops[i + 2]?.[0] === 'Q' && run(i + 1) < 0.5)) jogs.push(r); else radii.push(r);
      });
      const head = p.nextElementSibling, hp = head.getAttribute('d').match(/-?[\d.]+/g).map(Number);
      const pts = [[hp[0], hp[1]], [hp[2], hp[3]], [hp[4], hp[5]]];
      const len = p.getTotalLength(), start = p.getPointAtLength(0);
      return { from: p.dataset.from, to: p.dataset.to, width: getComputedStyle(p).strokeWidth, stroke: getComputedStyle(p).stroke, dashed: getComputedStyle(p).strokeDasharray,
        d, state: p.parentElement.dataset.state ?? '', ops: ops.map(([op]) => op).join(''), radii, jogs, start: { x: start.x, y: start.y }, tip: { x: pts[1][0], y: pts[1][1] },
        headLong: Math.hypot((pts[0][0] + pts[2][0]) / 2 - pts[1][0], (pts[0][1] + pts[2][1]) / 2 - pts[1][1]), headWide: Math.hypot(pts[0][0] - pts[2][0], pts[0][1] - pts[2][1]),
        headFill: getComputedStyle(head).fill, len, oblique: ops.some(([op, n], i) => op === 'L' && i > 0 && Math.abs(n[0] - (ops[i - 1][1].at(-2))) > 0.05 && Math.abs(n[1] - (ops[i - 1][1].at(-1))) > 0.05) };
    });
    const ports = [...fig.querySelectorAll('circle[data-port]')].map((c) => ({ r: +c.getAttribute('r'), width: getComputedStyle(c).strokeWidth, x: +c.getAttribute('cx'), y: +c.getAttribute('cy') }));
    const nodes = [...fig.querySelectorAll('[data-node]')].map((n) => {
      const s = getComputedStyle(n);
      // Where each line of a step's name ends against the card's right edge, and the line itself.
      const texts = [...n.querySelectorAll('.diagram-text')].map((t) => ({ text: t.textContent, over: t.getBoundingClientRect().right - n.getBoundingClientRect().right, scroll: t.scrollWidth - t.clientWidth }));
      return { key: n.dataset.node, ...box(n), texts, state: n.dataset.state ?? '', border: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].join(' '),
        shadow: s.boxShadow, radius: s.borderTopLeftRadius, fill: s.backgroundColor, tick: !!n.querySelector('.diagram-tick') };
    });
    const words = [...fig.querySelectorAll('.diagram-word span')].map((w) => ({ text: w.textContent, contrast: ratio(getComputedStyle(w).color, fs.backgroundColor) }));
    const inside = [frame, ...frame.querySelectorAll('*')];
    return { board, kind: fig.dataset.kind, lines, ports, nodes, words,
      surface: { fill: fs.backgroundColor, shadows: shadows(fs.boxShadow), radius: fs.borderTopLeftRadius },
      filters: inside.filter((e) => { const s = getComputedStyle(e); return s.filter !== 'none' || (s.backdropFilter ?? 'none') !== 'none'; }).length,
      blurs: inside.filter((e) => shadows(getComputedStyle(e).boxShadow).filter(blurred).length > 1).map((e) => e.className),
      surfaceBlurs: shadows(fs.boxShadow).filter(blurred).length };
  });
});
const lum = (c) => {
  const v = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};

/** The one look, on every drawing of the canvas. */
function lookOf(drawn, data) {
  for (const d of drawn) {
    assert.equal(d.filters, 0, d.board + ': a filter inside the board\'s plane');
    assert.deepEqual(d.blurs, [], d.board + ': more than one blurred shadow on one thing inside the plane');
    assert.ok(d.surface.shadows.some((s) => /0px 0px 0px 1px/.test(s)) && d.surfaceBlurs <= 1, d.board + ': the surface is not one ring and at most one shadow: ' + d.surface.shadows);
    assert.equal(d.surface.radius, '12px', d.board + ': the surface\'s radius');
    const kinds = data.get(d.board);
    assert.equal(d.lines.length, new Set(kinds.edges.map((e) => e.from + '>' + e.to)).size, d.board + ': a line no one stated, or a stated one missing');
    for (const l of d.lines) {
      assert.equal(l.width, '1.5px', d.board + ': a line is ' + l.width);
      assert.ok(Math.abs(l.headLong - 8) < 0.2 && Math.abs(l.headWide - 7) < 0.2 && l.headFill !== 'none', d.board + ': the head is ' + l.headLong.toFixed(1) + ' by ' + l.headWide.toFixed(1));
      for (const r of l.radii) assert.ok(r >= 7.99 && r <= 12.01, d.board + ': an elbow of ' + r + ' in ' + l.d);
      for (const r of l.jogs) assert.ok(r < 8.01, d.board + ': a jog\'s elbow of ' + r);
    }
    for (const p of d.ports) assert.ok(p.r === 3.25 && p.width === '1.5px', d.board + ': a port of ' + 2 * p.r + ' px');
    assert.ok(d.ports.length >= Math.min(1, d.lines.length), d.board + ': no port where a line leaves');
    for (const n of d.nodes) {
      assert.equal(n.border, '0px 0px 0px 0px', d.board + ': ' + n.key + ' has a border');
      assert.match(n.shadow, /0px 0px 0px 1px/, d.board + ': ' + n.key + ' has no hairline ring');
      assert.equal(n.radius, '8px', d.board + ': ' + n.key + ' radius');
      assert.ok(lum(n.fill) > lum(d.surface.fill), d.board + ': ' + n.key + ' is not one step above its board');
    }
    for (const w of d.words) assert.ok(w.contrast >= 4.5, d.board + ': the words "' + w.text + '" are ' + w.contrast.toFixed(2) + ' to 1');
  }
}

async function main() {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    const { page, scene } = await start(browser, server.url);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
    await page.locator('.project-board').waitFor();
    await settle(page);
    const data = new Map(scene.plan.canvases.flatMap((c) => c.boards).filter((b) => b.drawing).map((b) => [b.key, b.drawing]));

    // The timer: a flow, states and an architecture, ties between boards.
    await openPart(page, scene.id, TIMER);
    let drawn = await measure(page);
    lookOf(drawn, data);
    const states = drawn.find((d) => d.board === 'states/timer');
    assert.ok(states, 'the timer\'s states are not drawn');
    const ties = await page.evaluate(() => [...document.querySelectorAll('.board-wires [data-edge]')].map((g) => {
      const wire = g.querySelector('.wire'), d = wire.getAttribute('d');
      const word = g.querySelector('[data-caption] g')?.getBoundingClientRect();
      const len = wire.getTotalLength(), m = wire.getScreenCTM();
      let on = false;
      for (let t = 0; word && t <= len; t += 1) { const p = new DOMPoint(wire.getPointAtLength(t).x, wire.getPointAtLength(t).y).matrixTransform(m); if (p.x > word.left + 1 && p.x < word.right - 1 && p.y > word.top + 1 && p.y < word.bottom - 1) on = true; }
      return { key: g.dataset.edge, ops: [...d.matchAll(/[A-Z]/g)].join(''), width: getComputedStyle(wire).strokeWidth, port: g.querySelector('.connection-port')?.getAttribute('r'), on, cut: !!wire.getAttribute('mask') };
    }));
    assert.ok(ties.length >= 2, 'the timer has no ties');
    for (const t of ties) {
      assert.ok(!t.ops.includes('C') && t.width === '1.5px' && t.port === '3.25', 'the tie ' + t.key + ' is not the drawings\' line: ' + JSON.stringify(t));
      assert.ok(!t.on && !t.cut, 'the tie ' + t.key + '\'s words stand on its wire');
    }
    step('the timer\'s ' + drawn.length + ' drawings and ' + ties.length + ' ties: one surface with one ring and one shadow, no filter, nodes ringed without a border, 1.5 px lines, 8 by 7 heads, 6.5 px ports, words beside their lines at 4.5 to 1 or more, a line only where one is stated');
    await shot(page, '1-timer');

    // A played flow: the path solid in the accent, the rest quiet and dashed while it plays, the steps ticked at its end.
    await page.locator('.canvas-group-label[data-group="Flow"] .canvas-key').click();
    await page.locator('.board-plane [data-node][data-state=current]').first().waitFor();
    await page.waitForTimeout(1300);
    drawn = await measure(page);
    const playing = drawn.find((d) => d.kind === 'flow');
    assert.ok(playing.lines.some((l) => l.state === 'active') && playing.lines.some((l) => l.state === 'quiet' && l.dashed !== 'none'), 'while it plays the path is not solid and the rest not quiet and dashed');
    assert.ok(playing.nodes.some((n) => n.state === 'done' && n.tick) && playing.nodes.some((n) => n.state === 'current'), 'the played steps are not ticked or the step in play not marked');
    await shot(page, '2-playing');
    await page.locator('.board-plane [data-node][data-state=current]').waitFor({ state: 'detached', timeout: 8000 });
    drawn = await measure(page);
    const played = drawn.find((d) => d.kind === 'flow');
    assert.ok(played.nodes.every((n) => n.state === 'done' && n.tick), 'at its end not every step keeps its tick');
    assert.ok(played.lines.every((l) => l.state === 'active' && l.dashed === 'none'), 'at its end the path taken is not solid');
    const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--draw-active').trim());
    assert.ok(accent && played.lines.every((l) => l.stroke !== 'none'), 'the active line has no accent');
    step('a played flow: its path solid and its steps ticked at the end, the rest quiet and dashed while it plays');
    if (out) {
      // The flow in play once more, as a series of frames: the sweep through each step, the comet along each arrow, the
      // still end with the path taken and the ticks.
      await page.locator('.canvas-group-label[data-group="Flow"] .canvas-key').click();
      await page.locator('.board-plane [data-node][data-state=current]').first().waitFor();
      const box = await page.locator('.board-plane > [data-board-key^="flow/timer"] .canvas-board-frame').boundingBox();
      const clip = { x: Math.max(0, box.x - 16), y: Math.max(0, box.y - 16), width: box.width + 32, height: box.height + 32 };
      for (let i = 0; i < 48; i++) {
        await page.screenshot({ path: path.join(out, 'play-' + name + '-' + String(i).padStart(2, '0') + '.png'), clip });
        await page.waitForTimeout(40);
      }
    }

    // The states: a small cycle reads as arcs round its ring; elsewhere only right angles.
    const core = 'part/core';
    await page.keyboard.press('Escape');
    await page.locator('.board-worktable:not([data-scope])').waitFor().catch(() => {});
    await settle(page);
    await openPart(page, scene.id, core);
    drawn = await measure(page);
    lookOf(drawn, data);
    const ring = drawn.find((d) => d.board === 'states/core'), arch = drawn.find((d) => d.board === 'architecture/core');
    assert.ok(ring.lines.some((l) => l.ops === 'MQ'), 'the Core\'s small cycle is not drawn with arcs: ' + ring.lines.map((l) => l.ops));
    assert.ok(arch.lines.every((l) => !l.ops.includes('C') && !l.oblique), 'the architecture has a line that is not at right angles');
    for (const l of arch.lines) for (const r of l.radii) assert.ok(r >= 7.99 && r <= 12.01, 'an elbow of ' + r);
    step('the Core\'s small cycle draws arcs round its ring; its architecture only right angles with elbows of 8 to 12');
    await shot(page, '3-core');

    // Flows of four, eight and eleven steps, and a branch with a join.
    await page.keyboard.press('Escape');
    await page.locator('.board-worktable:not([data-scope])').waitFor().catch(() => {});
    await settle(page);
    await openPart(page, scene.id, LINES);
    drawn = await measure(page);
    lookOf(drawn, data);
    const flow = (k) => drawn.find((d) => d.board === 'flow/lines/' + k);
    const rows = (f) => [...new Set(f.nodes.map((n) => Math.round(n.y)))].sort((a, b) => a - b);
    for (const k of ['four', 'eight']) {
      const f = flow(k);
      assert.equal(rows(f).length, 1, k + ' steps stand in more than one row');
      assert.ok(f.nodes.every((n) => Math.abs(n.w - f.nodes[0].w) < 0.5 && Math.abs(n.h - f.nodes[0].h) < 0.5), k + ': the cards are not equal');
      const order = [...f.nodes].sort((a, b) => a.x - b.x);
      for (const l of f.lines) {
        const a = f.nodes.find((n) => n.key === l.from), b = f.nodes.find((n) => n.key === l.to);
        assert.ok(Math.abs(l.start.x - (a.x + a.w)) < 0.6 && Math.abs(l.tip.x - b.x) < 0.6 && l.ops === 'ML', k + ': an arrow does not run from a step\'s right side into the next one\'s left side');
      }
      assert.deepEqual(order.map((n) => n.key), f.nodes.map((n) => n.key), k + ': the steps do not run left to right in order');
    }
    const eleven = flow('eleven'), lines11 = rows(eleven);
    assert.equal(lines11.length, 2, 'eleven steps are not two rows');
    const perRow = lines11.map((y) => eleven.nodes.filter((n) => Math.round(n.y) === y).length);
    assert.deepEqual(perRow, [6, 5], 'eleven steps do not wrap into equal rows: ' + perRow);
    const wrapLine = eleven.lines.find((l) => l.from === 'flow/lines/eleven/5' && l.to === 'flow/lines/eleven/6');
    const firstRow = eleven.nodes.filter((n) => Math.round(n.y) === lines11[0]), bottom = Math.max(...firstRow.map((n) => n.y + n.h));
    assert.ok(wrapLine && wrapLine.radii.length >= 2 && wrapLine.radii.every((r) => r >= 7.99 && r <= 12.01), 'the rows are not joined by one line with rounded elbows');
    const sixth = eleven.nodes.find((n) => n.key === 'flow/lines/eleven/6');
    assert.ok(Math.abs(wrapLine.tip.x - sixth.x) < 0.6, 'the join of the rows does not enter the next row\'s first step from its left side');
    const wrapPath = await page.locator('[data-board-key="flow/lines/eleven"] path[data-line][data-from="flow/lines/eleven/5"]').evaluate((p) => {
      const ys = []; for (let t = 0; t <= p.getTotalLength(); t += 2) ys.push(p.getPointAtLength(t).y); return Math.max(...ys); });
    assert.ok(wrapPath > bottom, 'the join of the rows does not run under the first row');
    const br = flow('branch');
    const fromB = br.lines.filter((l) => l.from === 'flow/lines/branch/b'), intoE = br.lines.filter((l) => l.to === 'flow/lines/branch/e');
    assert.equal(fromB.length, 2, 'the branch has not two lines');
    assert.ok(Math.hypot(fromB[0].start.x - fromB[1].start.x, fromB[0].start.y - fromB[1].start.y) < 0.6, 'the branch does not leave one port');
    const ys = fromB.map((l) => br.nodes.find((n) => n.key === l.to).y);
    assert.notEqual(Math.round(ys[0]), Math.round(ys[1]), 'the branch does not reach a second row');
    assert.ok(Math.hypot(intoE[0].tip.x - intoE[1].tip.x, intoE[0].tip.y - intoE[1].tip.y) < 0.6, 'the join does not enter one port');
    // A name too long for two lines: after a whole word where the steps stand in one row, at the letter where they wrap
    // into rows and stand in columns; never twice, never past its card.
    const cutOf = (f) => f.nodes.flatMap((n) => n.texts.map((t) => t.text)).filter((t) => t.endsWith('…'));
    const inOne = flow('long'), inRows = flow('longrows');
    assert.equal(rows(inOne).length, 1, 'four long names stand in more than one row');
    assert.ok(rows(inRows).length > 1, 'twelve long names do not wrap into rows');
    const wholeWord = (t) => LONG.flatMap((l) => l.split(' ')).concat(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']).includes(t.slice(0, -1).split(' ').at(-1));
    assert.ok(cutOf(inOne).length > 0 && cutOf(inOne).every(wholeWord), 'a name in one row is not cut after a whole word: ' + cutOf(inOne).join(' | '));
    assert.ok(cutOf(inRows).length > 0 && cutOf(inRows).some((t) => !wholeWord(t)), 'a name in columns is not cut at a letter: ' + cutOf(inRows).join(' | '));
    for (const f of [inOne, inRows]) for (const n of f.nodes) for (const t of n.texts) {
      assert.equal(t.text.split('…').length - 1, t.text.endsWith('…') ? 1 : 0, 'a name is cut twice: ' + t.text);
      assert.ok(t.over <= 0.5 && t.scroll <= 0.5, 'a name passes its card: ' + t.text + ' ' + t.over);
    }
    step('names too long for two lines are cut after a whole word in one row and at the letter in rows, once, inside their cards');
    step('four and eight steps stand in one row of equal cards with arrows side to side; eleven wrap into rows of 6 and 5 joined under the first; a branch leaves one port to a second row and the join enters one port');
    await shot(page, '4-lines');
    assert.deepEqual(errors, [], 'the page reported an error');
    step('the drawings check passed.');
  } finally {
    await browser.close();
    await server.close();
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
