// “Same page”, 3.3: a part opens as a canvas of the same board. Its boards stand in named groups the window lays out;
// a flow plays; states and architecture are drawn by the app without a fault; badges count decisions, points and
// assumptions and open an entry in free room beside its board; an entry stands as a title; a text docked under a board
// opens in place; a dragged board keeps its place and lands in free room while nothing else moves; ties follow it and
// no key or badge lies on a tie; each canvas keeps its camera; Show on board travels to an entry's own canvas at
// reading size; a selection belongs to its canvas; the List shows the groups as rows that travel to their boards.
// node scripts/part-canvas-check.cjs [--webkit]; photographs go to output/same-page/canvas/.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { fixture, now } = require('./craft-scenes.cjs');
const { canvasPlan, TIMER, CORE, CUES, FLOW, P } = require('./part-canvas-fixture.cjs');

const name = engine.name();
// Photographs only when asked: --pictures <dir> (scripts/same-page-shots.cjs), so a lane leaves the tree as it was.
const flag = process.argv.indexOf('--pictures');
const out = flag > 0 ? path.resolve(process.argv[flag + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (s) => console.log(name + ': ' + s);

async function start(browser, url, viewport = { width: 1440, height: 900 }) {
  const scene = fixture('normal', 'board');
  canvasPlan(scene.plan, scene.records, scene.project.folder);
  const calls = { board: [], plan: [], challenge: [], takeBack: [], prove: [] };
  const base = scene.fixtureCall;
  const call = (n, a) => {
    if (n === 'plan.board_write') calls.board.push(a);
    if (n === 'plan.write') calls.plan.push(a);
    if (n === 'challenge.change') calls.challenge.push(a);
    if (n === 'plan.take_back') calls.takeBack.push(a);
    if (n === 'plan.prove') calls.prove.push(a);
    return base(n, a);
  };
  const page = await open(browser, {
    label: 'workspace', records: scene.records, url, query: '?project=' + scene.id + '&tab=project', projectFixture: call, dpr: 2,
    fixed: new Date(now), viewport, init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(scene.id) + ')',
  });
  page.setDefaultTimeout(15000);
  return { page, scene, calls };
}

const thing = (page, key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
const rect = (l) => l.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const overlap = (a, b, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const scale = (page) => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.board-plane')).transform).a);
const camera = (page) => page.evaluate(() => getComputedStyle(document.querySelector('.board-plane')).transform);
/** The plane stands still for six frames, every picture has loaded and every diagram is drawn. */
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
const shot = async (page, label) => {
  await settle(page);
  const file = path.join(out, `${label}-${name}.png`);
  if (!out) return;
  await page.screenshot({ path: file });
  console.log(file);
};
async function waitFor(fn, what, tries = 100) {
  for (let n = 0; n < tries; n++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 40)); }
  throw new Error('waited in vain: ' + what);
}
/** The boards, the group labels and the caption as they stand on screen. */
const layoutNow = (page) => page.evaluate(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
  return {
    boards: [...document.querySelectorAll('.board-plane > .canvas-board')].map((e) => ({ key: e.dataset.boardKey, ...r(e) })),
    labels: [...document.querySelectorAll('.board-plane > .canvas-group-label')].map((e) => ({ key: e.dataset.group, text: e.textContent, ...r(e) })),
    titles: [...document.querySelectorAll('.board-plane > .canvas-title')].map((e) => ({ key: e.dataset.boardKey, ...r(e) })),
    caption: [...document.querySelectorAll('.board-plane > .canvas-caption')].map((e) => ({ key: 'caption', ...r(e) }))[0],
  };
});
/** Every point along the ties and the boxes of their arrow heads and words, on screen. */
const tieGeometry = (page) => page.evaluate(() => {
  const pts = [], words = [];
  for (const p of document.querySelectorAll('.board-plane .board-wires [data-edge] path.wire, .board-plane .board-wires path.board-tie')) {
    const len = p.getTotalLength(), m = p.getScreenCTM();
    for (let s = 0; s <= len; s += 2) { const q = p.getPointAtLength(s); pts.push({ x: m.a * q.x + m.c * q.y + m.e, y: m.b * q.x + m.d * q.y + m.f }); }
  }
  for (const e of document.querySelectorAll('.board-plane .board-wires .connection-head, .board-plane .board-wires [data-caption] text')) {
    const b = e.getBoundingClientRect();
    if (b.width && b.height) words.push({ x: b.left, y: b.top, w: b.width, h: b.height });
  }
  return { pts, words };
});
/** No key and no badge lies over a tie's line, its arrow head or its words. */
async function keysClearOfTies(page, what) {
  const { pts, words } = await tieGeometry(page);
  assert.ok(pts.length > 0, what + ': no tie drawn');
  const keys = await page.$$eval('.board-plane :is(.canvas-badge, .canvas-key, .canvas-entry, .canvas-group-label)', (els) => els.map((e) => {
    const b = e.getBoundingClientRect();
    return { what: e.className + ' ' + e.textContent, x: b.left, y: b.top, w: b.width, h: b.height };
  }).filter((b) => b.w > 0));
  for (const k of keys) {
    const p = pts.find((q) => q.x > k.x + 1 && q.x < k.x + k.w - 1 && q.y > k.y + 1 && q.y < k.y + k.h - 1);
    assert.ok(!p, what + ': ' + k.what + ' lies over a tie at ' + JSON.stringify(p));
    const w = words.find((b) => overlap(b, k, -1));
    assert.ok(!w, what + ': ' + k.what + ' lies over a tie\'s words or arrow');
  }
}
/** The fault checks of the diagram module's proof (poc/draw/src/check.js), on the diagrams as the engine drew them. */
const diagramFaults = (page) => page.evaluate(() => {
  // Boxes in the drawing's own units: what the page shows, divided by the plane's scale.
  let origin = { x: 0, y: 0, k: 1 };
  const local = (r) => ({ x: (r.left - origin.x) / origin.k, y: (r.top - origin.y) / origin.k, width: r.width / origin.k, height: r.height / origin.k });
  const textBox = (el) => { const range = document.createRange(); range.selectNodeContents(el); return local(range.getBoundingClientRect()); };
  const shapeOf = (g) => {
    const b = local(g.getBoundingClientRect());
    return { id: g.dataset.node, x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, rx: parseFloat(getComputedStyle(g).borderTopLeftRadius) };
  };
  const inside = (p, n, s) => {
    const x0 = n.x - n.w / 2 + s, x1 = n.x + n.w / 2 - s, y0 = n.y - n.h / 2 + s, y1 = n.y + n.h / 2 - s;
    if (p.x <= x0 || p.x >= x1 || p.y <= y0 || p.y >= y1) return false;
    const r = Math.max(0, Math.min(n.rx, n.w / 2, n.h / 2) - s);
    const cx = Math.min(Math.max(p.x, x0 + r), x1 - r), cy = Math.min(Math.max(p.y, y0 + r), y1 - r);
    if (cx === p.x || cy === p.y) return true;
    return Math.hypot(p.x - cx, p.y - cy) < r;
  };
  const overlap = (a, b, pad = 0) => a.x - pad < b.x + b.w && b.x - pad < a.x + a.w && a.y - pad < b.y + b.h && b.y - pad < a.y + a.h
    && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.5 - 2 * pad && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.5 - 2 * pad;
  const union = (bs) => {
    const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
    return { x, y, w: Math.max(...bs.map((b) => b.x + b.width)) - x, h: Math.max(...bs.map((b) => b.y + b.height)) - y };
  };
  return [...document.querySelectorAll('.board-plane .canvas-diagram')].map((svg) => {
    const W = svg.offsetWidth, H = svg.offsetHeight, fr = svg.getBoundingClientRect();
    origin = { x: fr.left, y: fr.top, k: fr.width / W };
    const found = { textOverflow: [], wordOnNode: [], wordOnWord: [], lineThroughNode: [], outside: [] };
    const nodes = [...svg.querySelectorAll('[data-node]')].map((g) => ({ ...shapeOf(g), texts: [...g.querySelectorAll('.diagram-text, .diagram-note')].map(textBox) }));
    const words = [...svg.querySelectorAll('[data-word]')].map((g) => ({ id: g.dataset.word, box: union([...g.querySelectorAll('span')].map(textBox)) }));
    const lines = [...svg.querySelectorAll('path[data-line]')].map((p) => {
      const len = p.getTotalLength(), pts = [];
      for (let s = 0; s <= len; s += 1.5) pts.push(p.getPointAtLength(s));
      pts.push(p.getPointAtLength(len));
      return { id: p.dataset.line, from: p.dataset.from, to: p.dataset.to, pts, box: p.getBBox() };
    });
    for (const n of nodes) for (const b of n.texts) {
      const corners = [{ x: b.x, y: b.y + b.height * 0.2 }, { x: b.x + b.width, y: b.y + b.height * 0.2 }, { x: b.x, y: b.y + b.height * 0.8 }, { x: b.x + b.width, y: b.y + b.height * 0.8 }];
      if (b.x < n.x - n.w / 2 + 2 || b.x + b.width > n.x + n.w / 2 - 2 || corners.some((c) => !inside(c, n, 2))) found.textOverflow.push(n.id);
    }
    for (const w of words) {
      for (const n of nodes) if (overlap(w.box, { x: n.x - n.w / 2, y: n.y - n.h / 2, w: n.w, h: n.h }, 1)) found.wordOnNode.push(w.id + '>' + n.id);
      for (const v of words) if (v.id < w.id && overlap(w.box, v.box, 1)) found.wordOnWord.push(w.id + '>' + v.id);
    }
    for (const l of lines) for (const n of nodes) {
      const own = n.id === l.from || n.id === l.to;
      if (l.pts.some((p) => inside(p, n, own ? 1.5 : 0))) found.lineThroughNode.push(l.id + '>' + n.id);
    }
    const all = [
      ...nodes.map((n) => ({ what: n.id, x: n.x - n.w / 2 - 0.5, y: n.y - n.h / 2 - 0.5, w: n.w + 1, h: n.h + 1 })),
      ...nodes.flatMap((n) => n.texts.map((b) => ({ what: n.id + ' text', x: b.x, y: b.y, w: b.width, h: b.height }))),
      ...words.map((w) => ({ what: w.id + ' word', ...w.box })),
      ...lines.map((l) => ({ what: l.id, x: l.box.x - 0.7, y: l.box.y - 0.7, w: l.box.width + 1.4, h: l.box.height + 1.4 })),
    ];
    for (const b of all) if (b.x < -0.5 || b.y < -0.5 || b.x + b.w > W + 0.5 || b.y + b.h > H + 0.5) found.outside.push(b.what);
    const named = (attr) => document.getElementById(svg.getAttribute(attr))?.textContent;
    return { board: svg.closest('[data-board-key]')?.dataset.boardKey, title: named('aria-labelledby'), sentences: named('aria-describedby')?.split('\n'),
      nodes: nodes.length, counts: Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.length])), found };
  });
});
const drag = async (page, from, by) => {
  const a = await rect(from);
  await page.mouse.move(a.x + 40, a.y + 10);
  await page.mouse.down();
  await page.mouse.move(a.x + 40 + by.x / 2, a.y + 10 + by.y / 2, { steps: 6 });
  await page.mouse.move(a.x + 40 + by.x, a.y + 10 + by.y, { steps: 6 });
  // The pointer rests a moment over the drop place before it lets go, as a hand does: WebKit's drag session takes the
  // drop from the last place it was dragged over.
  await page.mouse.move(a.x + 41 + by.x, a.y + 11 + by.y);
  await page.waitForTimeout(120);
  await page.mouse.up();
};
const openPart = async (page, part, boards) => {
  await thing(page, part).locator('.board-card').dblclick();
  await page.waitForFunction((n) => document.querySelectorAll('.board-plane > .canvas-board').length === n, boards);
  await settle(page);
};
const leave = async (page) => {
  await page.locator('.path-heading .path-up').click();
  await page.locator('.board-plane > [data-board-key="part/cues"]').waitFor();
  await settle(page);
};

async function timer(browser, url) {
  const { page, scene, calls } = await start(browser, url);
  const project = scene.id;
  await page.locator('.project-board').waitFor();
  await settle(page);
  assert.equal(await page.locator('.canvas-board').count(), 0, 'boards of a part stand on the project board');

  // The part opens as its canvas: caption, three groups laid out, nothing over anything.
  await openPart(page, TIMER, 7);
  let now = await layoutNow(page);
  assert.deepEqual(now.labels.map((l) => l.text), ['Faces3', 'Flow1Play the flow', 'Inside3']);
  assert.equal(await page.locator('.canvas-caption-sentence').textContent(), 'Keep the remaining scene time visible.');
  const things = [now.caption, ...now.boards, ...now.labels, ...now.titles];
  for (const a of things) for (const b of things) if (a !== b) assert.ok(!overlap(a, b), a.key + ' lies over ' + b.key);
  for (const l of now.labels) {
    const own = now.boards.filter((b) => Math.abs(b.y - (l.y + l.h)) < 16 && b.x >= l.x - 1);
    assert.ok(own.length > 0, 'the label ' + l.text + ' stands over none of its boards');
  }
  assert.equal(await page.locator('.part-view-switch [aria-pressed=true]').textContent(), 'Canvas');
  assert.equal(await page.locator('.tool-tray').count(), 0, 'a part\'s canvas shows the tool tray');
  const port = await rect(page.locator('.project-board'));
  const z0 = await scale(page);
  const composer = await rect(page.locator('.project-composer'));
  assert.equal(z0, 1, 'the part did not open at 100 %');
  for (const b of now.boards) if (b.y < composer.y) assert.ok(b.x >= port.x && b.x + b.w <= port.x + port.w, b.key + ' is cut by the pane');
  const timerTexts = await readsAt100(page, 'the timer');
  assert.ok(timerTexts.some((t) => t.role === 'dock'), 'the timer\'s docked text was not measured');
  step('the part opens as its canvas: caption, groups Faces, Flow and Inside, nothing over anything, at ' + z0.toFixed(2) + '; its smallest text, docked rows included, is ' + Math.min(...timerTexts.map((t) => t.px)) + ' px');

  // The word “new” after the name of what this device has not seen.
  assert.equal(await thing(page, P('202')).locator('.canvas-new').count(), 1, 'the new mock carries no “new”');
  assert.equal(await thing(page, P('201')).locator('.canvas-new').count(), 0, 'a seen mock carries “new”');
  assert.equal(await thing(page, 'states/timer').locator('.canvas-new').count(), 1, 'the states board with a new state carries no “new”');

  // Badges: decisions, points and assumptions, counted on their boards and on the caption.
  const badges = async (sel) => page.locator(sel + ' .canvas-badge').evaluateAll((els) => els.map((e) => e.dataset.kind + e.textContent));
  assert.deepEqual(await badges('.board-plane > [data-board-key="' + FLOW + '"]'), ['decision1', 'point1']);
  assert.deepEqual(await badges('.board-plane > [data-board-key="states/timer"]'), ['assumption1']);
  assert.deepEqual(await badges('.board-plane > [data-board-key="' + P('201') + '"]'), ['point1']);
  assert.deepEqual(await badges('.canvas-caption'), ['decision2', 'point2']);
  step('badges count a decision and a point on the flow, an assumption on the states, a point on a face, and the part\'s own on its caption');

  // The diagrams: drawn without a fault, each with a title and one sentence per line.
  const drawn = await diagramFaults(page);
  assert.equal(drawn.length, 3);
  for (const d of drawn) {
    assert.deepEqual(d.counts, { textOverflow: 0, wordOnNode: 0, wordOnWord: 0, lineThroughNode: 0, outside: 0 }, d.board + ': ' + JSON.stringify(d.found));
    assert.ok(d.title && d.sentences.length >= 2, d.board + ' has no title or sentences');
  }
  assert.deepEqual(drawn.find((d) => d.board === 'states/timer').sentences, ['Running becomes Paused when pause.', 'Running becomes Over time when zero passes.', 'Paused becomes Running when resume.']);
  step('the states and the architecture are drawn without a fault, with a title and one sentence per line');
  await keysClearOfTies(page, 'fitted');
  await shot(page, '1-canvas-fitted');

  // A flow plays: each step lights in turn.
  await page.locator('.canvas-group-label[data-group="Flow"] .canvas-key').click();
  const lit = () => page.locator('[data-board-key="' + FLOW + '"] [data-node][data-state=current]').getAttribute('data-node').catch(() => null);
  await waitFor(async () => (await lit()) === 'flow/timer/start', 'the first step lit');
  assert.equal(await page.locator('.canvas-group-label[data-group="Flow"] .canvas-key').textContent(), 'Playing the flow');
  await waitFor(async () => (await lit()) === 'flow/timer/count', 'the second step lit', 60);
  await shot(page, '3-flow-playing');
  await waitFor(async () => (await page.locator('[data-board-key="' + FLOW + '"] [data-node][data-state=current]').count()) === 0, 'the flow done playing', 150);
  step('Play the flow lights each step of the flow in turn');

  // A badge opens its entry in free room beside the board; Escape closes it; another badge closes the first.
  await thing(page, P('201')).locator('.canvas-badge[data-kind=point]').click();
  const entry = page.locator('.canvas-entry');
  await entry.waitFor();
  assert.equal(await entry.locator('.canvas-entry-sentence').textContent(), 'Nothing says how the face reads from the back row.');
  assert.equal(await entry.locator('.canvas-entry-detail').textContent(), 'The digits are 62 px on the mock; the hall is 24 m deep.');
  assert.deepEqual(await entry.locator('.canvas-key').allTextContents(), ['Show as title', 'Add to my message', 'Close this point unanswered']);
  assert.equal(await entry.locator('textarea, input').count(), 0, 'an opened point has an answer field');
  now = await layoutNow(page);
  const opened = await rect(entry);
  for (const b of [...now.boards, ...now.labels, now.caption]) assert.ok(!overlap(opened, b), 'the opened entry lies over ' + b.key);
  await keysClearOfTies(page, 'a badge open');
  await shot(page, '5-badge-open');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await entry.count()) === 0, 'Escape closing the entry');
  await thing(page, FLOW).locator('.canvas-badge[data-kind=decision]').click();
  await entry.waitFor();
  await thing(page, FLOW).locator('.canvas-badge[data-kind=point]').click();
  await page.waitForFunction(() => document.querySelectorAll('.canvas-entry').length === 1 && document.querySelector('.canvas-entry').dataset.entry.startsWith('challenge/'));
  await thing(page, FLOW).locator('.canvas-badge[data-kind=decision]').click();
  await page.waitForFunction(() => document.querySelector('.canvas-entry')?.dataset.entry === 'decided/timer/warn-tone');
  assert.equal(await entry.locator('.canvas-entry-ground dt').textContent(), 'Said');
  assert.deepEqual(await entry.locator('.canvas-key').allTextContents(), ['Show as title', 'Add to my message', 'Remove this rule']);
  // “Keys that say their outcome”: Add to my message puts the entry in the task field as a chip and sends nothing.
  await entry.getByRole('button', { name: 'Add to my message' }).click();
  assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), ['decided/timer/warn-tone']);
  assert.match(await page.locator('.board-task-chip').textContent(), /^Warning tone/, 'Add to my message put no chip in the task field');
  assert.equal(calls.plan.length + calls.board.length, 0, 'Add to my message wrote to the plan');
  // Remove this rule: the opened rule shows as about to go while the key has the pointer or the keyboard.
  const remove = entry.getByRole('button', { name: 'Remove this rule' });
  const leaving = () => entry.evaluate((e) => ({ outcome: e.dataset.outcome ?? null, struck: getComputedStyle(e.querySelector('.canvas-entry-sentence')).textDecorationLine,
    faded: Number(getComputedStyle(e.querySelector('.canvas-entry-sentence')).opacity) < 0.6 }));
  assert.deepEqual(await leaving(), { outcome: null, struck: 'none', faded: false });
  await remove.hover();
  assert.deepEqual(await leaving(), { outcome: 'leaves', struck: 'line-through', faded: true });
  await page.mouse.move(2, 2);
  assert.equal((await leaving()).outcome, null);
  await remove.focus();
  assert.equal((await leaving()).outcome, 'leaves', 'the keyboard on Remove this rule shows no preview');
  await remove.blur();
  await remove.click();
  await waitFor(() => calls.plan.length > 0, 'the rule removed');
  assert.deepEqual(calls.plan.at(-1).edit, { kind: 'remove', at: 'decided/timer/warn-tone' });
  // The way back: what happened and the key that puts the rule back, with ⌘Z, at the board's lower left.
  const back = page.locator('.board-foot .way-back');
  await back.waitFor();
  assert.equal(await back.locator('.way-back-said').textContent(), 'Rule removed');
  assert.equal(await back.locator('.way-back-key').textContent(), 'Put back the rule' + (await back.locator('.way-back-key kbd').textContent()));
  await back.locator('.way-back-key').click();
  await waitFor(() => calls.takeBack.length > 0, 'the rule put back');
  assert.equal(calls.takeBack.at(-1).record, 'record-plan.write', 'Put back the rule took back another write than the removal');
  step('a badge opens its entry beside the board, clear of boards and ties; Escape and another badge close it; Add to my message puts it in the task field and writes nothing; Remove this rule shows the rule as about to go, removes it and offers Put back the rule');

  // Close this point unanswered: the person's key, with no answer; the point shows as about to go; Reopen the point.
  await thing(page, P('201')).locator('.canvas-badge[data-kind=point]').click();
  const close = entry.getByRole('button', { name: 'Close this point unanswered' });
  await close.hover();
  assert.equal(await entry.getAttribute('data-outcome'), 'leaves');
  await close.click();
  await waitFor(() => calls.challenge.length > 0, 'the point closed');
  assert.equal(calls.challenge.at(-1).action.do, 'aside');
  const point = calls.challenge.at(-1).action.point;
  await back.waitFor();
  assert.equal(await back.locator('.way-back-said').textContent(), 'Point closed unanswered');
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await waitFor(() => calls.challenge.length > 1, 'the point reopened with ⌘Z');
  assert.deepEqual(calls.challenge.at(-1).action, { do: 'revise', point, expected: { state: 'aside', reason: 'by the person' }, resolution: { state: 'open' } });
  step('Close this point unanswered shows the point as about to go, closes it without an answer and ⌘Z reopens it');

  // An assumption shown as a title stands freely, tied by a hairline while selected; Show as badge returns it.
  await thing(page, 'states/timer').locator('.canvas-badge[data-kind=assumption]').click();
  await entry.getByRole('button', { name: 'Show as title' }).click();
  await waitFor(() => calls.board.some((w) => w.put.some((i) => i.key === 'assumed/the-hall-is-quiet')), 'the title written');
  assert.deepEqual(calls.board.at(-1).put, [{ key: 'assumed/the-hall-is-quiet', x: 0, y: 0, part: null, scope: TIMER, title: true, pin: null }]);
  const title = thing(page, 'assumed/the-hall-is-quiet');
  await title.waitFor();
  await settle(page);
  assert.equal(await title.locator('.canvas-title-sentence').textContent(), 'The hall is quiet enough to hear the bell after zero.');
  assert.equal(await thing(page, 'states/timer').locator('.canvas-badge').count(), 0, 'the titled assumption still counts on its board');
  now = await layoutNow(page);
  const placed = now.titles.find((t) => t.key === 'assumed/the-hall-is-quiet');
  for (const b of [...now.boards, ...now.labels, now.caption, ...now.titles.filter((t) => t !== placed)]) assert.ok(!overlap(placed, b), 'the title lies over ' + b.key);
  assert.equal(await page.locator('path.board-tie').count(), 1, 'the selected title has no hairline to its board');
  await title.getByRole('button', { name: 'Show as badge' }).waitFor();
  await shot(page, '6-title-placed');
  await title.getByRole('button', { name: 'Show as badge' }).click();
  await waitFor(() => calls.board.at(-1).remove?.includes('assumed/the-hall-is-quiet'), 'the title taken back to its badge');
  await thing(page, 'states/timer').locator('.canvas-badge[data-kind=assumption]').waitFor();
  step('an entry placed as a title stands free with a hairline while selected, and goes back to its badge');

  // A text docked under its board opens in place.
  await page.locator('[data-dock-key="' + P('204') + '"] .dock-entry').click();
  await page.locator('[data-dock-key="' + P('204') + '"] .entry-detail').waitFor();
  await shot(page, '7-text-open');
  step('a text docked under the flow opens in place');
  await page.locator('.project-board').click({ position: { x: 20, y: 20 } });

  // A dragged board keeps the place it was dropped at, in free room; nothing else moves; the tie follows.
  await settle(page);
  const before = await layoutNow(page);
  const tieBefore = await page.locator('[data-edge="' + P('206') + '"] path.wire').getAttribute('d');
  const architecture = before.boards.find((b) => b.key === 'architecture/timer'), dragged = before.boards.find((b) => b.key === 'proofs/timer/digits');
  const writes = calls.board.length;
  await drag(page, thing(page, 'proofs/timer/digits').locator('.canvas-board-name'), { x: architecture.x - dragged.x + 30, y: architecture.y - dragged.y + 20 });
  await waitFor(() => calls.board.length > writes, 'the drop written');
  const put = calls.board.at(-1).put.find((i) => i.key === 'proofs/timer/digits');
  assert.ok(put && put.by_person === true && put.scope === TIMER && put.pin === null, 'the dragged board is not kept as placed by the person: ' + JSON.stringify(put));
  await settle(page);
  const after = await layoutNow(page);
  const moved = after.boards.find((b) => b.key === 'proofs/timer/digits');
  for (const b of after.boards.filter((x) => x.key !== 'proofs/timer/digits')) {
    const was = before.boards.find((x) => x.key === b.key);
    assert.deepEqual([Math.round(b.x), Math.round(b.y)], [Math.round(was.x), Math.round(was.y)], b.key + ' moved when another board was dragged');
    assert.ok(!overlap(moved, b), 'the dropped board lies over ' + b.key);
  }
  for (const l of after.labels) assert.ok(!overlap(moved, l), 'the dropped board lies over the label ' + l.text);
  assert.notEqual(await page.locator('[data-edge="' + P('206') + '"] path.wire').getAttribute('d'), tieBefore, 'the tie did not follow the dragged board');
  // The only board of a group carries its label along: no label stays behind alone.
  const flowWas = after.boards.find((b) => b.key === FLOW);
  await drag(page, thing(page, FLOW).locator('.canvas-board-name'), { x: 0, y: 420 });
  await waitFor(() => calls.board.at(-1).put.some((i) => i.key === FLOW), 'the flow dropped');
  await settle(page);
  const last = await layoutNow(page);
  const flow = last.boards.find((b) => b.key === FLOW), label = last.labels.find((l) => l.key === 'Flow');
  assert.ok(flow.y > flowWas.y + 100, 'the flow did not move');
  assert.ok(Math.abs(label.y + label.h - flow.y) < 12 && Math.abs(label.x - flow.x) < 2, 'the Flow label stayed behind its moved board');
  await keysClearOfTies(page, 'a board dragged');
  await shot(page, '4-board-dragged');
  // The first board of a row moves away: its slot stays empty while the person is here. The canvas is panned first so
  // that the place it goes to is in view.
  const statesNow = await rect(thing(page, 'states/timer')), portNow = await rect(page.locator('.project-board'));
  await page.mouse.move(portNow.x + portNow.w / 2, portNow.y + portNow.h / 2);
  const panned = Math.max(0, statesNow.y - portNow.y - 120);
  await page.mouse.wheel(0, panned);
  await settle(page);
  const rowWas = await layoutNow(page);
  const archWas = rowWas.boards.find((b) => b.key === 'architecture/timer');
  await drag(page, thing(page, 'states/timer').locator('.canvas-board-name'), { x: 0, y: 300 });
  await waitFor(() => calls.board.at(-1).put.some((i) => i.key === 'states/timer'), 'the states dropped');
  await settle(page);
  const held = (await layoutNow(page)).boards.find((b) => b.key === 'architecture/timer');
  assert.deepEqual([Math.round(held.x), Math.round(held.y)], [Math.round(archWas.x), Math.round(archWas.y)], 'the row closed up while the person is on the canvas');
  await page.mouse.move(portNow.x + portNow.w / 2, portNow.y + portNow.h / 2);
  await page.mouse.wheel(0, -panned);
  await settle(page);
  step('a dragged board keeps its place in free room, the others hold still, the tie follows, a lone board\'s label goes with it');

  // Each canvas keeps its own camera; going in and out starts the selection empty.
  await thing(page, P('202')).locator('.canvas-board-name').click();
  assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), [P('202')]);
  await page.mouse.move(port.x + port.w / 2, port.y + port.h / 2);
  await page.mouse.wheel(-140, 90);
  await settle(page);
  const inner = await camera(page);
  await leave(page);
  assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), [], 'the part\'s selection followed out to the project board');
  await page.mouse.wheel(200, -80);
  await settle(page);
  const outer = await camera(page);
  await thing(page, 'part/cues').locator('.board-card').click();
  await openPart(page, TIMER, 7);
  assert.equal(await camera(page), inner, 'the part\'s canvas lost its camera');
  // Opened again, the rows close up around the boards the person placed, and nothing lies over anything.
  const reopened = await layoutNow(page);
  const closed = reopened.boards.find((b) => b.key === 'architecture/timer'), inside = reopened.labels.find((l) => l.key === 'Inside');
  assert.ok(Math.abs(closed.x - inside.x) < 2 && Math.abs(inside.y + inside.h - closed.y) < 12, 'the row did not close up when the part opened again');
  const standing = [reopened.caption, ...reopened.boards, ...reopened.labels, ...reopened.titles];
  for (const a of standing) for (const b of standing) if (a !== b) assert.ok(!overlap(a, b), 'opened again, ' + a.key + ' lies over ' + b.key);
  assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), [], 'the project board\'s selection followed into the part');
  await page.locator('.project-board').focus();
  await page.keyboard.press('Escape');
  await page.locator('.board-plane > [data-board-key="part/cues"]').waitFor();
  await settle(page);
  assert.equal(await camera(page), outer, 'the project board lost its camera');
  step('each canvas keeps its camera on the way out and in, the selection stays with its canvas, and the rows close up on the next opening');

  // Fit all frames everything in the room the tool tray and the task field leave.
  await page.locator('.project-board').focus();
  await page.keyboard.press('f');
  await settle(page);
  const tray = await rect(page.locator('.tool-tray'));
  const field = await rect(page.locator('.project-composer'));
  for (const c of await page.$$eval('.board-plane > [data-board-key]', (els) => els.map((e) => { const b = e.getBoundingClientRect(); return { key: e.dataset.boardKey, x: b.left, y: b.top, w: b.width, h: b.height }; })))
    assert.ok(c.x >= tray.x + tray.w - 1 && c.y + c.h <= field.y + 1, c.key + ' stands under the tool tray or the task field after F');

  // Show on board travels to an entry's own canvas and frames it at reading size.
  await page.evaluate((p) => __board.showOnBoard(p, 'decided/timer/warn-tone', { reading: true }), project);
  await page.waitForFunction(() => document.querySelector('.canvas-entry')?.dataset.entry === 'decided/timer/warn-tone');
  await settle(page);
  const z = await scale(page);
  assert.ok(Math.abs(z - 1) < 1e-6, 'the entry is not framed at reading size: ' + z);
  const framed = await rect(thing(page, FLOW));
  const room = await rect(page.locator('.project-board'));
  assert.ok(framed.x >= room.x && framed.x + framed.w <= room.x + room.w && framed.y >= room.y, 'the travelled-to board is out of view');
  assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), ['decided/timer/warn-tone']);
  step('Show on board opens the entry\'s canvas and frames its board at 100 %');

  // The List: the same groups as rows with a thumbnail and counts; a row travels to its board.
  await page.locator('.part-view-switch button', { hasText: 'List' }).click();
  await page.locator('.part-group-row').first().waitFor();
  assert.deepEqual(await page.locator('.part-group > header').allTextContents(), ['Faces3', 'Flow1', 'Inside3']);
  assert.deepEqual(await page.locator('.part-group-row .part-group-name').allTextContents(),
    ['Counting down', 'Over time', 'Hall measurements', 'From the cue to the bell', 'States', 'Architecture', 'Digits keep their width']);
  assert.deepEqual(await page.locator('.part-group-row[data-board="' + FLOW + '"] .part-group-count').evaluateAll((els) => els.map((e) => e.dataset.kind + e.textContent)), ['decision1', 'point1', 'text1']);
  await page.locator('.part-group-row .part-group-thumb').first().waitFor();
  await shot(page, '8-list');
  await page.locator('.part-group-row[data-board="proofs/timer/digits"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.board-plane > .canvas-board').length === 7);
  await settle(page);
  assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), ['proofs/timer/digits']);
  const proof = await rect(thing(page, 'proofs/timer/digits'));
  const view = await rect(page.locator('.project-board'));
  assert.ok(proof.x >= view.x && proof.x + proof.w <= view.x + view.w && proof.y >= view.y && proof.y + proof.h <= view.y + view.h, 'the row did not travel to its board');
  step('the List shows the groups as rows with counts, and a row travels to its board on the canvas');
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

async function core(browser, url) {
  const { page, calls } = await start(browser, url);
  await page.locator('.project-board').waitFor();
  await settle(page);
  await openPart(page, CORE, 3);
  const coreTexts = await readsAt100(page, 'the Core');
  assert.ok(coreTexts.some((t) => t.role === 'dock') && coreTexts.some((t) => t.role === 'code') && coreTexts.some((t) => t.role === 'word'), 'the Core\'s docked protocol, proof or diagram words were not measured');
  const drawn = await diagramFaults(page);
  assert.deepEqual(drawn.map((d) => d.board), ['states/core', 'architecture/core'].filter((k) => drawn.some((d) => d.board === k)));
  for (const d of drawn) assert.deepEqual(d.counts, { textOverflow: 0, wordOnNode: 0, wordOnWord: 0, lineThroughNode: 0, outside: 0 }, d.board + ': ' + JSON.stringify(d.found));
  assert.equal(await page.locator('[data-board-key="architecture/core"] [data-node="part/core"]').getAttribute('data-role'), 'subject');
  assert.equal(await page.locator('[data-board-key="proofs/core/reconnect"] code').textContent(), 'cargo test reconnect');
  assert.equal(await page.locator('[data-dock-key="' + P('301') + '"]').count(), 1, 'the protocol is not docked under the architecture');
  const arch = await rect(thing(page, 'architecture/core'));
  const doc = await rect(page.locator('[data-dock-key="' + P('301') + '"]'));
  assert.ok(doc.y >= arch.y + arch.h - doc.h - 2 && doc.x >= arch.x - 1, 'the protocol does not stand under its board');
  await shot(page, '2-backend');
  // A node the person drags stays where it was put, and the diagram stays without a fault.
  await thing(page, 'states/core').locator('.canvas-board-name').click();
  const nodeAt = () => rect(page.locator('[data-board-key="states/core"] [data-node="states/core/waiting"]'));
  const was = await nodeAt();
  const offAt = () => page.locator('[data-board-key="states/core"] [data-node="states/core/off"]').evaluate((r) => { const b = r.getBoundingClientRect(); return { x: b.left, y: b.top }; });
  const offWas = await offAt();
  await page.mouse.move(was.x + was.w / 2, was.y + was.h / 2);
  await page.mouse.down();
  await page.mouse.move(was.x + was.w / 2 + 40, was.y + was.h / 2 + 40, { steps: 8 });
  await page.mouse.up();
  await page.locator('[data-board-key="states/core"] [data-node="states/core/waiting"][data-pinned]').waitFor();
  await settle(page);
  const pinned = await nodeAt(), off = await offAt();
  const moved = { x: (pinned.x - off.x) - (was.x - offWas.x), y: (pinned.y - off.y) - (was.y - offWas.y) };
  assert.ok(Math.abs(moved.x - 40) < 3 && Math.abs(moved.y - 40) < 3, 'the dragged node did not stay where it was put: ' + JSON.stringify(moved));
  for (const d of await diagramFaults(page)) assert.equal(d.counts.textOverflow + d.counts.lineThroughNode + d.counts.wordOnNode, 0, d.board + ' after a pin: ' + JSON.stringify(d.found));
  // Run asks the service to run the proof (proofs.md): its key and the command it showed, and nothing is typed anywhere.
  await page.locator('.board-plane > [data-board-key="proofs/core/reconnect"] .canvas-board-name').click();
  const run = page.locator('[data-board-key="proofs/core/reconnect"] .canvas-key', { hasText: 'Run in a terminal' });
  assert.equal(await run.getAttribute('title'), 'Runs cargo test reconnect in a new terminal beside the plan');
  await run.click();
  await waitFor(async () => calls.prove.length === 1, 'the proof asked of the service', 50);
  assert.deepEqual([calls.prove[0].proof, calls.prove[0].seen], ['proofs/core/reconnect', 'cargo test reconnect']);
  assert.deepEqual(await page.evaluate(() => [...__ws.ui.typing.values()]), [], 'the window typed a command into a terminal');
  // A diagram above the limits is refused in one sentence.
  await leave(page);
  await openPart(page, 'part/clock', 1);
  assert.equal(await page.locator('.canvas-diagram-refused').textContent(), 'This diagram holds 26 things and 25 lines; the app draws up to 24 things and 40 lines, so it reads best split into parts.');
  step('the backend part draws its architecture with the Core as subject and its lifetime without a fault, docks its protocol, keeps a dragged node where it was put, Run in a terminal starts the proof, and a diagram above the limits is refused in one sentence');
  assert.deepEqual(page.errors.filter((e) => !/terminal|attach|session/i.test(e)), []);
  await page.context().close();
}

/** “Readable at every zoom”: what every text a person reads measures on the screen, whether it shows, and its contrast
 *  against what it stands on. A size on the screen is the computed size times every scale on the way to the screen. */
const reading = (page) => page.evaluate(() => {
  const lum = (c) => {
    const v = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const opaque = (c) => c && !/rgba?\([^)]*,\s*0\)$/.test(c) && c !== 'transparent' && !/\/\s*0\)$/.test(c);
  const ground = (el) => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (opaque(b) && !/,\s*0\.\d+\)$/.test(b)) return b; } return getComputedStyle(document.body).backgroundColor; };
  const shown = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.visibility !== 'visible' || s.display === 'none' || Number(s.opacity) === 0) return false; } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const size = (el) => {
    const font = parseFloat(getComputedStyle(el).fontSize);
    if (el instanceof SVGElement) return font * el.getScreenCTM().a;
    let k = 1;
    for (let e = el; e && e !== document.body; e = e.parentElement) { const t = getComputedStyle(e).transform; if (t && t !== 'none') k *= new DOMMatrix(t).a; }
    return font * k;
  };
  const one = (role, el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return { role, text: (el.textContent || '').trim().slice(0, 60), px: Math.round(size(el) * 100) / 100, shown: shown(el), contrast: Math.round(ratio(el instanceof SVGElement ? s.fill : s.color, ground(el)) * 100) / 100,
      box: { x: r.left, y: r.top, w: r.width, h: r.height }, board: el.closest('[data-board-key]')?.dataset.boardKey ?? '' };
  };
  const roles = {
    caption: '.canvas-caption-sentence', name: '.canvas-name-row > strong', label: '.canvas-group-label h2', count: '.canvas-group-label .canvas-group-count',
    badge: '.canvas-badge', node: '.canvas-diagram:not([data-kind=flow]) .diagram-text', word: '.canvas-diagram .diagram-word span', group: '.canvas-diagram .diagram-group-name',
    step: '.canvas-diagram[data-kind=flow] .diagram-text', proof: '.canvas-proof-sentence', code: '.canvas-proof-run code', file: '.canvas-text-file', words: '.canvas-text-words',
    dock: '.canvas-board .board-dock .entry-sentence', tie: '.board-wires [data-caption] text', title: '.canvas-title-sentence', held: '.canvas-title-held',
    block: '.canvas-block-label strong', entry: '.canvas-entry-sentence', detail: '.canvas-entry-detail', head: '.canvas-entry-head',
  };
  const out = [];
  for (const [role, sel] of Object.entries(roles)) for (const el of document.querySelectorAll('.board-plane ' + sel)) out.push(one(role, el));
  return out;
});
/** At 100 % no text a canvas shows is under 12 px, and the docked rows are measured too. */
async function readsAt100(page, where) {
  assert.equal(await scale(page), 1, where + ' is not at 100 %');
  const all = (await reading(page)).filter((t) => t.shown);
  for (const t of all) assert.ok(t.px >= 12 - 0.01, where + ': ' + t.role + ' "' + t.text + '" is ' + t.px + ' px at 100 %');
  return all;
}
/** The boxes that must not lie over each other at a level: what shows of the caption, labels, names, boards, titles,
 *  blocks and tie words. */
const standing = (page) => page.evaluate(() => {
  const shown = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.visibility !== 'visible' || s.display === 'none' || Number(s.opacity) === 0) return false; } return el.getBoundingClientRect().width > 0; };
  const r = (what, e) => { const b = e.getBoundingClientRect(); return { what, x: b.left, y: b.top, w: b.width, h: b.height }; };
  const out = [];
  for (const e of document.querySelectorAll('.board-plane > .canvas-caption')) if (shown(e)) out.push(r('caption', e));
  for (const e of document.querySelectorAll('.board-plane > .canvas-group-label')) if (shown(e)) out.push(r('label ' + e.dataset.group, e));
  for (const e of document.querySelectorAll('.board-plane > .canvas-board')) {
    const row = e.querySelector('.canvas-name-row'), frame = e.querySelector('.canvas-board-frame'), dock = e.querySelector(':scope > .board-dock');
    if (row && shown(row)) out.push(r('name ' + e.dataset.boardKey, row));
    if (frame && shown(frame)) out.push(r('board ' + e.dataset.boardKey, frame));
    if (dock && shown(dock)) out.push(r('dock ' + e.dataset.boardKey, dock));
  }
  for (const e of document.querySelectorAll('.board-plane > .canvas-title')) if (shown(e)) out.push(r('title ' + e.dataset.boardKey, e));
  for (const e of document.querySelectorAll('.board-plane > .canvas-group-block')) if (shown(e)) out.push(r('block ' + (e.dataset.group ?? ''), e));
  for (const e of document.querySelectorAll('.board-plane > .canvas-block-label')) if (shown(e)) out.push(r('blocklabel ' + e.dataset.group, e));
  for (const e of document.querySelectorAll('.board-plane .board-wires [data-caption] text')) if (shown(e)) out.push(r('tie words', e));
  return out;
});
/** Zooms about the board's middle the way a pinch does, and waits for the level to settle. */
async function zoomTo(page, z) {
  const now = await scale(page);
  await page.evaluate((deltaY) => {
    const port = document.querySelector('.project-board'), b = port.getBoundingClientRect();
    port.dispatchEvent(new WheelEvent('wheel', { deltaY, ctrlKey: true, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, cancelable: true, bubbles: true }));
  }, -Math.log(z / now) / 0.009);
  await settle(page);
  await page.waitForTimeout(400);
  await settle(page);
  assert.ok(Math.abs((await scale(page)) - z) < 1e-3, 'the board did not zoom to ' + z);
}
const placesOf = (page) => page.$$eval('.board-plane > [data-board-key], .board-plane > .canvas-group-label', (els) =>
  els.map((e) => [e.dataset.boardKey ?? e.dataset.group, e.style.left, e.style.top, e.offsetWidth, e.offsetHeight].join(' ')));

/** “Readable at every zoom” on the cue sheet: a picture is shown large and whole, every board reads at 100 %, the
 *  part opens at 100 %, three levels of detail keep names, labels and the caption at 12 px or more on the screen with
 *  nothing over anything, text on the ground has the contrast it needs, and a badge reads at a glance. */
async function readable(browser, url) {
  const { page } = await start(browser, url);
  await page.locator('.project-board').waitFor();
  await settle(page);
  await openPart(page, CUES, 5);
  await page.waitForFunction(() => document.querySelectorAll('.canvas-board-frame[data-kind=mock][data-sized]').length === 3);
  await settle(page);
  // The part opens at 100 % on its caption and its first group.
  assert.equal(await scale(page), 1, 'the part opened shrunk');
  const port = await rect(page.locator('.project-board'));
  const caption = await rect(page.locator('.canvas-caption'));
  const first = await rect(page.locator('.canvas-group-label[data-group="Screens"]'));
  assert.ok(caption.x >= port.x && caption.y >= port.y && caption.x < port.x + 64 && caption.y < port.y + 64, 'the caption does not open at the top left: ' + JSON.stringify(caption));
  assert.ok(first.y + first.h < port.y + port.h && first.x >= port.x, 'the first group is out of view');
  assert.equal(await page.locator('.project-board').getAttribute('data-detail'), 'near');

  // A mock is its picture: at its own size and density up to the cap of 960 by 960, whole, with its proportions, one
  // hairline, no padding, nothing cut and no inner scroll; its name over it in the bright tone, two lines at most.
  const mocks = await page.$$eval('.canvas-board-frame[data-kind=mock]', (els) => els.map((f) => {
    const img = f.querySelector('img'), r = f.getBoundingClientRect(), i = img.getBoundingClientRect(), s = getComputedStyle(f);
    const board = f.closest('[data-board-key]'), name = board.querySelector('.canvas-name-row > strong'), n = name.getBoundingClientRect();
    return { key: board.dataset.boardKey, own: f.dataset.own, density: f.querySelector('.face-art').dataset.density ?? '1', w: r.width, h: r.height, img: { x: i.left - r.left, y: i.top - r.top, w: i.width, h: i.height },
      natural: { w: img.naturalWidth, h: img.naturalHeight }, padding: s.padding, scroll: [f.scrollWidth - f.clientWidth, f.scrollHeight - f.clientHeight], edge: s.boxShadow,
      name: { w: n.width, h: n.height, lh: parseFloat(getComputedStyle(name).lineHeight), cut: name.scrollWidth > name.clientWidth + 1, lines: Math.round(n.height / parseFloat(getComputedStyle(name).lineHeight)) } };
  }));
  const expect = { [P('401')]: [900, 550, '2'], [P('402')]: [960, 600, '1'], [P('403')]: [288, 960, '1'] };
  for (const m of mocks) {
    const [w, h, d] = expect[m.key];
    assert.ok(Math.abs(m.w - w) <= 1 && Math.abs(m.h - h) <= 1, m.key + ' shows at ' + m.w + ' by ' + m.h + ', not ' + w + ' by ' + h + ' (own ' + m.own + ')');
    assert.equal(m.density, d, m.key + ' density');
    assert.ok(m.w <= 960 && m.h <= 960, m.key + ' is larger than the cap');
    assert.ok(Math.abs(m.img.x) < 0.5 && Math.abs(m.img.y) < 0.5 && Math.abs(m.img.w - m.w) < 0.5 && Math.abs(m.img.h - m.h) < 0.5, m.key + ': the picture does not fill its board: ' + JSON.stringify(m.img));
    assert.ok(Math.abs(m.natural.w / m.natural.h - m.w / m.h) < 0.01, m.key + ' lost its proportions');
    assert.equal(m.padding, '0px', m.key + ' stands in a padded box');
    assert.deepEqual(m.scroll, [0, 0], m.key + ' scrolls inside itself');
    assert.match(m.edge, /1px/, m.key + ' has no hairline edge');
    assert.ok(m.name.lines <= 2 && m.name.w <= m.w + 0.5 && !m.name.cut, m.key + '\'s name is wider than its picture, longer than two lines or cut: ' + JSON.stringify(m.name));
  }
  assert.equal(mocks.find((m) => m.key === P('402')).name.lines, 2, 'the long sentence does not take two lines');
  step('a mock is its picture: ' + mocks.map((m) => m.w + '×' + m.h).join(', ') + ' (double density at half its pixels, the wide one at the cap, the phone at the height cap), whole, its name over it in two lines at most');

  // At 100 % no board's text is under 12 px, and what a person reads has at least 7 to 1 against what it stands on,
  // secondary text 4.5 to 1.
  const primary = ['caption', 'name', 'label', 'node', 'step', 'proof', 'code', 'words', 'dock', 'title', 'entry', 'detail', 'block'];
  // Below 100 % what holds its size on the screen: names, labels, counts, badges, the caption, the words of ties and
  // the blocks; a board's own text shrinks with it until the middle level takes it away.
  const held = ['caption', 'name', 'label', 'count', 'badge', 'tie', 'block', 'held'];
  const read = async (where, all12 = true) => {
    const all = await reading(page);
    for (const t of all.filter((x) => x.shown)) {
      if (all12 || held.includes(t.role)) assert.ok(t.px >= 12 - 0.01, where + ': ' + t.role + ' "' + t.text + '" on ' + t.board + ' is ' + t.px + ' px on the screen');
      const need = primary.includes(t.role) ? 7 : 4.5;
      assert.ok(t.contrast >= need, where + ': ' + t.role + ' "' + t.text + '" has ' + t.contrast + ' to 1, under ' + need);
    }
    return all;
  };
  const near = await read('at 100 %');
  const smallest = {};
  for (const t of near.filter((x) => x.shown && x.board)) smallest[t.board] = Math.min(smallest[t.board] ?? 99, t.px);
  assert.ok(Object.keys(smallest).length >= 5, 'too few boards measured: ' + JSON.stringify(smallest));
  step('at 100 % the smallest text per board is ' + JSON.stringify(smallest) + ' px; names and sentences have 7 to 1 or more, counts and words 4.5 to 1');

  // A badge is its glyph and its number side by side at 12 px, one per kind; its name says what it counts.
  const badges = await page.$$eval('.board-plane .canvas-badge', (els) => els.map((b) => {
    const g = b.querySelector('svg').getBoundingClientRect(), r = b.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(b); const rects = [...range.getClientRects()].filter((x) => x.width > 0);
    // The number stands in its own span, so that its count can tick when an agent's entry arrives.
    const count = b.querySelector('.canvas-badge-count'), text = count.textContent;
    const t = document.createRange(); t.selectNodeContents(count.firstChild); const tr = [...t.getClientRects()];
    return { label: b.getAttribute('aria-label'), kind: b.dataset.kind, text, h: r.height, px: parseFloat(getComputedStyle(b).fontSize), glyph: { x: g.left, y: g.top + g.height / 2, r: g.right }, lines: tr.length,
      number: tr[0] ? { x: tr[0].left, y: tr[0].top + tr[0].height / 2 } : null, parent: b.parentElement.closest('[data-board-key]')?.dataset.boardKey };
  }));
  assert.ok(badges.some((b) => b.text === '17'), 'the caption does not count 17 rules: ' + JSON.stringify(badges.map((b) => b.text)));
  for (const b of badges) {
    assert.equal(b.lines, 1, 'the badge ' + b.label + ' breaks its number over lines');
    assert.ok(b.px >= 12, 'the badge ' + b.label + ' is ' + b.px + ' px');
    assert.ok(b.number.x >= b.glyph.r - 0.5 && Math.abs(b.number.y - b.glyph.y) < 2.5, 'the badge ' + b.label + ' does not stand its number beside its glyph');
    assert.ok(b.h <= 24, 'the badge ' + b.label + ' is ' + b.h + ' px high');
    assert.match(b.label, new RegExp('^' + b.text + ' (rule|point|assumption)s? on '), 'the badge\'s name does not say what it counts');
  }
  // Squeezed by a long caption, a badge keeps its number on one line beside its glyph (the page sets every span to
  // break anywhere, and the caption's badges were squeezed to one digit's width).
  const squeezed = await page.evaluate(() => {
    const caption = document.querySelector('.canvas-caption'), was = caption.style.maxWidth;
    caption.style.maxWidth = '120px';
    const out = [...caption.querySelectorAll('.canvas-badge')].map((b) => { const r = document.createRange(); r.selectNodeContents(b.querySelector('.canvas-badge-count').firstChild); return r.getClientRects().length; });
    caption.style.maxWidth = was;
    return out;
  });
  assert.deepEqual(squeezed, squeezed.map(() => 1), 'a squeezed caption breaks a badge\'s number over lines');
  const kinds = badges.filter((b) => b.parent === CUES).map((b) => b.kind);
  assert.equal(new Set(kinds).size, kinds.length, 'a kind has two badges on the caption');
  step('the badges read at a glance: ' + badges.map((b) => b.label).join('; '));
  await shot(page, '10-readable-100');

  // Three levels of detail. Nothing moves when the level changes; names, labels and the caption hold 12 px or more on
  // the screen; nothing lies over anything.
  const places = await placesOf(page);
  const levels = [[1, 'near'], [0.6, 'middle'], [0.3, 'far'], [0.12, 'far'], [0.9, 'near']];
  for (const [z, level] of levels) {
    await zoomTo(page, z);
    assert.equal(await page.locator('.project-board').getAttribute('data-detail'), level, 'at ' + z);
    assert.deepEqual(await placesOf(page), places, 'a board or a label moved when the zoom went to ' + z);
    const all = await read('at ' + z, z === 1);
    const shownRoles = (role) => all.filter((t) => t.role === role && t.shown);
    for (const role of ['caption']) assert.ok(shownRoles(role).length > 0, 'at ' + z + ' the ' + role + ' does not show');
    if (level === 'near') for (const role of ['name', 'label', 'node', 'word', 'badge', 'tie']) assert.ok(shownRoles(role).length > 0, 'near, no ' + role + ' shows');
    if (level === 'middle') {
      assert.equal(shownRoles('name').length, 5, 'in the middle a board is its name');
      assert.ok(shownRoles('label').length === 2, 'in the middle the group labels do not show');
      for (const role of ['node', 'word', 'step', 'badge', 'tie', 'dock', 'block']) assert.equal(shownRoles(role).filter((t) => t.board !== CUES).length, 0, 'in the middle ' + role + ' still shows on a board');
      assert.equal(await page.locator('.board-plane .canvas-diagram [data-node]').first().evaluate((r) => getComputedStyle(r).visibility), 'visible', 'the diagram\'s silhouette went');
      assert.ok(await page.locator('.board-plane .board-wires [data-edge] path.wire').first().evaluate((p) => getComputedStyle(p).visibility === 'visible'), 'the tie\'s line went');
      assert.ok(await page.locator('.canvas-board-frame[data-kind=mock] img').first().evaluate((i) => getComputedStyle(i).visibility === 'visible'), 'the picture went');
    }
    if (level === 'far') {
      assert.deepEqual(shownRoles('block').map((t) => t.text), ['Screens', 'Inside'], 'far, each group is one block with its name');
      assert.deepEqual(await page.$$eval('.canvas-block-label', (els) => els.map((e) => e.textContent)), ['Screens3', 'Inside2'], 'far, a block has its count');
      for (const role of ['name', 'label', 'node', 'step', 'tie', 'proof']) assert.equal(shownRoles(role).length, 0, 'far, ' + role + ' still shows');
      assert.equal(shownRoles('badge').filter((t) => t.board !== CUES).length, 0, 'far, a board\'s badge still shows');
    }
    const boxes = await standing(page);
    for (const a of boxes) for (const b of boxes) {
      if (a === b) continue;
      const own = (x, y) => x.what.startsWith('block ') && y.what === 'blocklabel ' + x.what.slice(6);
      if (own(a, b) || own(b, a)) continue;
      assert.ok(!overlap(a, b, -0.5), 'at ' + z + ' ' + a.what + ' lies over ' + b.what + ': ' + JSON.stringify([a, b]));
    }
    step('at ' + z + ' (' + level + ') names, labels and the caption read at ' + Math.min(...['caption', 'name', 'label', 'block'].flatMap(shownRoles).map((t) => t.px)) + ' px or more and nothing lies over anything');
    if (z === 0.6) await shot(page, '11-readable-middle');
    if (level !== 'near') {
      // An entry opened from the caption's badge reads at its size on the screen, clear of everything that shows.
      await page.locator('.canvas-caption .canvas-badge[data-kind=decision]').click();
      const panel = page.locator('.canvas-entry');
      await panel.waitFor();
      await settle(page);
      const sentence = (await reading(page)).find((t) => t.role === 'entry');
      assert.ok(sentence.shown && sentence.px >= 12 - 0.01 && sentence.contrast >= 7, 'at ' + z + ' the opened entry does not read: ' + JSON.stringify(sentence));
      const opened = await rect(panel);
      for (const b of await standing(page)) assert.ok(!overlap(opened, b, -0.5), 'at ' + z + ' the opened entry lies over ' + b.what);
      await page.keyboard.press('Escape');
      await waitFor(async () => (await panel.count()) === 0, 'the entry closed');
    }
    if (z === 0.3) await shot(page, '12-readable-far');
  }

  // A double-click on a mock frames it to fill the room.
  await zoomTo(page, 1);
  await thing(page, P('401')).locator('.canvas-board-name').dblclick();
  await settle(page);
  const filled = await rect(thing(page, P('401'))), room = await rect(page.locator('.project-board'));
  const composer = await rect(page.locator('.project-composer'));
  const free = { w: room.w, h: composer.y - room.y };
  assert.ok(filled.w > free.w - 100 || filled.h > free.h - 100, 'the mock does not fill the room: ' + JSON.stringify([filled, free]));
  assert.ok(filled.x >= room.x - 1 && filled.x + filled.w <= room.x + room.w + 1 && filled.y >= room.y - 1 && filled.y + filled.h <= composer.y + 1, 'the framed mock is cut by the room');
  step('a double-click frames a mock to fill the room at ' + (await scale(page)).toFixed(2));

  // With reduced motion a level changes at once; with full effects it fades.
  const effects = await page.evaluate(() => { const was = document.documentElement.dataset.effects; document.documentElement.dataset.effects = 'full'; return was; });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('.canvas-group-block').first().evaluate((e) => getComputedStyle(e).transitionDuration), '0s', 'a level fades with reduced motion');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.notEqual(await page.locator('.canvas-group-block').first().evaluate((e) => getComputedStyle(e).transitionDuration), '0s', 'a level does not fade');
  await page.evaluate((was) => { if (was === undefined) delete document.documentElement.dataset.effects; else document.documentElement.dataset.effects = was; }, effects);

  // The project board: card names and the words of connections hold 12 px or more on the screen below 100 %, and
  // nothing lies over anything.
  await page.keyboard.press('Escape');
  await leave(page);
  for (const z of [1, 0.6, 0.3]) {
    await zoomTo(page, z);
    const top = await page.evaluate(() => {
      const shown = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.visibility !== 'visible' || s.display === 'none') return false; } return el.getBoundingClientRect().width > 0; };
      const px = (el) => { if (el instanceof SVGElement) return parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM().a; let k = 1; for (let e = el; e && e !== document.body; e = e.parentElement) { const t = getComputedStyle(e).transform; if (t && t !== 'none') k *= new DOMMatrix(t).a; } return parseFloat(getComputedStyle(el).fontSize) * k; };
      // A name is measured by its words: a long word reaches past the name's own box.
      const box = (what, e, words = false) => { let b = e.getBoundingClientRect(); if (words) { const r = document.createRange(); r.selectNodeContents(e); b = r.getBoundingClientRect(); } return { what, x: b.left, y: b.top, w: b.width, h: b.height, px: px(e) }; };
      return {
        names: [...document.querySelectorAll('.board-plane .part-card .glance-name')].filter(shown).map((e) => ({ ...box('name ' + e.textContent, e, true), card: e.closest('[data-board-key]').dataset.boardKey,
          broken: (() => { const r = document.createRange(); r.selectNodeContents(e); const lines = [...r.getClientRects()]; return e.textContent.split(/\s+/).length < lines.length; })() })),
        words: [...document.querySelectorAll('.board-plane .board-wires [data-caption] text')].filter(shown).map((e) => box('words ' + e.textContent, e)),
        cards: [...document.querySelectorAll('.board-plane > [data-board-key^="part/"]')].map((e) => box('card ' + e.dataset.boardKey, e)),
        parts: [...document.querySelectorAll('.board-plane .part-card .glance > :not(.glance-name, .glance-room)')].filter(shown).map((e) => box('inside ' + e.className, e)),
      };
    });
    assert.ok(top.names.length >= 4 && top.words.length >= 1, 'at ' + z + ' the board shows no names or no words');
    for (const t of [...top.names, ...top.words]) assert.ok(t.px >= 12 - 0.01, 'at ' + z + ' the project board\'s ' + t.what + ' is ' + t.px.toFixed(2) + ' px');
    for (const n of top.names) for (const o of [...top.names, ...top.words, ...top.parts]) if (n !== o) assert.ok(!overlap(n, o, -0.5), 'at ' + z + ' ' + n.what + ' lies over ' + o.what);
    for (const w of top.words) for (const c of top.cards) assert.ok(!overlap(w, c, -0.5), 'at ' + z + ' ' + w.what + ' lies over ' + c.what);
    for (const n of top.names) {
      for (const c of top.cards) if (c.what !== 'card ' + n.card) assert.ok(!overlap(n, c, -0.5), 'at ' + z + ' ' + n.what + ' reaches over ' + c.what);
      assert.ok(!n.broken, 'at ' + z + ' ' + n.what + ' breaks inside a word');
    }
    if (z < 0.86) assert.equal(top.parts.length, 0, 'at ' + z + ' a card still shows its pictures and counts');
    step('the project board at ' + z + ': card names at ' + Math.min(...top.names.map((t) => t.px)).toFixed(1) + ' px and the words of connections at ' + Math.min(...top.words.map((t) => t.px)).toFixed(1) + ' px or more, nothing over anything');
    if (z === 0.3) await shot(page, '13-board-far');
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

async function narrow(browser, url) {
  const { page } = await start(browser, url, { width: 560, height: 900 });
  await page.locator('.project-board').waitFor();
  await settle(page);
  await openPart(page, TIMER, 7);
  const z = await scale(page);
  const port = await rect(page.locator('.project-board'));
  assert.equal(z, 1, 'the canvas did not open at 100 % beside a terminal: ' + z);
  const caption = await rect(page.locator('.canvas-caption'));
  assert.ok(caption.x >= port.x && caption.y >= port.y, 'the caption is out of view');
  const first = await rect(thing(page, P('201')));
  assert.ok(first.x >= port.x && first.x + first.w <= port.x + port.w, 'the first board is cut by the pane');
  await shot(page, '9-narrow-560');
  step('at ' + Math.round(port.w) + ' px the canvas opens at ' + z.toFixed(2) + ' on its caption and first group');
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

(async () => {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    for (const run of [readable, timer, core, narrow])
      await run(browser, server.url).catch(async (e) => {
        if (out) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(out, 'fail-' + run.name + '-' + name + '.png') }).catch(() => {});
        throw e;
      });
    console.log(name + ': the part canvas check passed.');
  } finally {
    await browser.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
