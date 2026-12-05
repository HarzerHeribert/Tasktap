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
const GONE_SAYS = 'The cue sheet in the dark theme.', GONE_FILE = '.align52/project/scratch/5f0c'.padEnd(89, '7e3a') + '/cue-sheet-dark.png';

const name = engine.name();
// Photographs only when asked: --pictures <dir> (scripts/same-page-shots.cjs), so a lane leaves the tree as it was.
const flag = process.argv.indexOf('--pictures');
const out = flag > 0 ? path.resolve(process.argv[flag + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (s) => console.log(name + ': ' + s);

async function start(browser, url, viewport = { width: 1440, height: 900 }, prepare) {
  const scene = fixture('normal', 'board');
  canvasPlan(scene.plan, scene.records, scene.project.folder);
  // Two legacy slots cleared the old 254 px width, but overlap with a 280 px card.
  const neighbor = scene.plan.board.find(i => i.key === 'part/export');
  Object.assign(scene.plan.board.find(i => i.key === CORE), { x: neighbor.x + 270, y: neighbor.y });
  scene.plan.board.push({ key: P('707'), part: CORE, x: 0, y: 0, pin: { says: 'Read the protocol.', body: { kind: 'note', words: 'Read the protocol.' } } });
  // “Craft”: a picture of the cue sheet whose file is gone; the day the desktop picture was written (its stamp is the
  // time in nanoseconds and the size, as the service writes it); the file the cue rules' grounds name, line by line.
  const folder = scene.project.folder, was = scene.plan.board.find((i) => i.key === P('401'));
  scene.plan.board.push({ ...structuredClone(was), key: P('406'), pin: { ...structuredClone(was.pin), says: GONE_SAYS, body: { kind: 'picture', file: GONE_FILE } } });
  scene.plan.canvases.find((c) => c.part === CUES).boards.push({ key: P('406'), kind: 'mock', name: GONE_SAYS, group: 'Screens' });
  const window_ = scene.records.reads[folder + '/cues-window.png'];
  window_.stamp = (BigInt(Date.UTC(2026, 11, 1, 12)) * 1000000n).toString(16) + '-' + Buffer.from(window_.b64, 'base64').length.toString(16);
  scene.records.reads[folder + '/docs/cues.md'] = { kind: 'markdown', text: Array.from({ length: 16 }, (_, n) => '- cue rule ' + (n + 1) + ': a scene keeps its cues in performance order').join('\n') };
  const placements = prepare?.(scene.plan);
  const calls = { board: [], plan: [], challenge: [], takeBack: [], prove: [] };
  const base = scene.fixtureCall;
  const call = (n, a) => {
    if (n === 'plan.record' && placements) return {lines: placements, next: null};
    if (n === 'plan.board_write') calls.board.push(a);
    if (n === 'plan.write') calls.plan.push(a);
    if (n === 'challenge.change') calls.challenge.push(a);
    if (n === 'plan.take_back') calls.takeBack.push(a);
    if (n === 'plan.prove') calls.prove.push(a);
    return base(n, a);
  };
  const page = await open(browser, {
    label: 'workspace', records: scene.records, url, query: '?project=' + scene.id + '&tab=project', projectFixture: call, dpr: 2,
    fixed: new Date(now), viewport, init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(scene.id) + ')',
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
    // A board stands from the top of its name row: the band above the row is free room the group heading stands in.
    boards: [...document.querySelectorAll('.board-plane > .canvas-board')].map((e) => {
      // A picture shows no name row at 100 %: it stands from its surface.
      const named = e.querySelector('.canvas-name-row'), shown = getComputedStyle(named).display !== 'none';
      const b = r(e), row = (shown ? named : e.querySelector('.canvas-board-frame')).getBoundingClientRect(), top = Math.min(row.top, b.y + b.h);
      return { key: e.dataset.boardKey, x: b.x, y: top, w: b.w, h: b.y + b.h - top };
    }),
    labels: [...document.querySelectorAll('.board-plane > .canvas-group-label')].map((e) => ({ key: e.dataset.group,
      text: e.querySelector('h2').textContent + e.querySelector('.canvas-group-count').textContent + (e.querySelector('.craft-key > span')?.textContent ?? ''), ...r(e) })),
    titles: [...document.querySelectorAll('.board-plane > .canvas-title')].map((e) => ({ key: e.dataset.boardKey, ...r(e) })),
    caption: [...document.querySelectorAll('.board-plane > .canvas-caption')].map((e) => ({ key: 'caption', ...r(e) }))[0],
  };
});
/** The group headings as they stand: their glyph, whether they have a box of their own, the gap to what their first row
 *  shows first (the names, or the surfaces of a row of pictures, which carry no name at 100 %), and whether a press on
 *  their words and on their key reaches them. */
const headingsNow = (page) => page.$$eval('.board-plane > .canvas-group-label', (els) => els.map((e) => {
  const r = e.getBoundingClientRect(), s = getComputedStyle(e), key = e.querySelector('.craft-key'), count = e.querySelector('.canvas-group-count').getBoundingClientRect();
  const boards = [...document.querySelectorAll('.board-plane > .canvas-board')];
  const board = boards.filter((b) => Math.abs(b.getBoundingClientRect().left - r.left) < 1.5 && b.getBoundingClientRect().top > r.top)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
  const row = board ? boards.filter((b) => Math.abs(b.getBoundingClientRect().top - board.getBoundingClientRect().top) < 1.5) : [];
  const names = row.map((b) => b.querySelector('.canvas-name-row')).filter((n) => getComputedStyle(n).display !== 'none').map((n) => n.getBoundingClientRect().top);
  const surfaces = row.map((b) => b.querySelector('.canvas-board-frame').getBoundingClientRect().top);
  // Over the pane (above the task field), a press at the middle of its words and of its key reaches them.
  const field = document.querySelector('.project-composer')?.getBoundingClientRect().top ?? innerHeight;
  const hit = (el) => { const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    if (y < 0 || y > field || x < 0 || x > innerWidth) return 'away'; const at = document.elementFromPoint(x, y); return !!at && el.contains(at); };
  return { group: e.dataset.group, glyph: !!e.querySelector('svg.canvas-group-glyph'), box: s.backgroundColor + ' ' + s.boxShadow + ' ' + s.borderTopWidth, board: board?.dataset.boardKey,
    over: names.length ? 'names' : 'surfaces', gap: (names.length ? Math.min(...names) : Math.min(...surfaces)) - r.bottom, bare: e.hasAttribute('data-bare'),
    words: hit(e.querySelector('h2')), key: key ? { hit: hit(key), beside: key.getBoundingClientRect().left - count.right } : null };
}));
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
  const keys = await page.$$eval('.board-plane :is(.canvas-badge, .canvas-key, .craft-key, .canvas-entry, .canvas-group-label)', (els) => els.map((e) => {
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
const panIntoView = async (page, target) => {
  const port = await rect(page.locator('.project-board'));
  const composer = await page.locator('.project-composer').boundingBox().catch(() => null);
  const topLimit = port.y + 72, bottomLimit = (composer ? Math.min(port.y + port.h, composer.y) : port.y + port.h) - 24;
  const box = await rect(target);
  const inside = box.x >= port.x + 64 && box.x + box.w <= port.x + port.w - 48 && box.y >= topLimit && box.y + box.h <= bottomLimit;
  if (inside) return;
  const dx = Math.round((box.x + box.w / 2) - (port.x + port.w / 2));
  const dy = Math.round((box.y + box.h / 2) - ((topLimit + bottomLimit) / 2));
  await page.locator('.project-board').dispatchEvent('wheel', { deltaX: dx, deltaY: dy, bubbles: true, cancelable: true });
  await settle(page);
};
const openPart = async (page, part, boards) => {
  const card = thing(page, part).locator('.board-card');
  const port = await rect(page.locator('.project-board')), box = await rect(card);
  if (box.x < port.x || box.x + box.w > port.x + port.w || box.y < port.y || box.y + box.h > port.y + port.h) {
    await page.locator('.project-board').focus();
    await page.keyboard.press('f');
    await settle(page);
  }
  await card.dblclick({ position: { x: 8, y: 8 } });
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

  const cardBox = el => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  const first = await thing(page, 'part/export').evaluate(cardBox), second = await thing(page, CORE).evaluate(cardBox);
  assert.ok(!overlap(first, second, 24), 'Parts with colliding saved positions show at least one dot pitch apart');

  // The part opens as its canvas: caption, three groups laid out, nothing over anything.
  await openPart(page, TIMER, 10);
  let now = await layoutNow(page);
  assert.deepEqual(now.labels.map((l) => l.text), ['Faces3', 'Flow1Play the flow', 'Inside3', 'Notes2', 'Pictures1']);
  assert.equal(await page.locator('.canvas-caption-sentence').textContent(), 'Keep the remaining scene time visible.');
  const things = [now.caption, ...now.boards, ...now.labels, ...now.titles];
  for (const a of things) for (const b of things) if (a !== b) assert.ok(!overlap(a, b), a.key + ' lies over ' + b.key);
  for (const l of now.labels) {
    const own = now.boards.filter((b) => Math.abs(b.y - (l.y + l.h)) < 16 && b.x >= l.x - 1);
    assert.ok(own.length > 0, 'the label ' + l.text + ' stands over none of its boards');
  }
  // “Craft”, a group heading: a quiet line directly over its boards at their left edge (its glyph, its name, its count,
  // the key that plays a flow right beside the count), no line and no box of its own, one gap of 12 px over the names of
  // its first row, and nothing over it: a press on its words and on its key reaches them.
  const headings = await headingsNow(page);
  for (const h of headings) {
    assert.ok(h.glyph, h.group + ': the heading has no glyph of what it holds');
    assert.equal(h.box, 'rgba(0, 0, 0, 0) none 0px', h.group + ': the heading has a box of its own');
    assert.ok(h.board, h.group + ': the heading stands at no board\'s left edge');
    assert.ok(Math.abs(h.gap - 12) <= 1, h.group + ': the heading stands ' + h.gap + ' px over the ' + h.over + ' of its first row, not 12');
    assert.ok(h.words, h.group + ': something covers the heading');
    if (h.key) assert.ok(h.key.hit && h.key.beside > 0 && h.key.beside <= 12, h.group + ': the key that plays the flow is covered or does not stand beside the count: ' + JSON.stringify(h.key));
  }
  assert.ok(headings.some((h) => h.key && h.key.hit === true), 'no heading in view carries the key that plays a flow');
  assert.ok(headings.filter((h) => h.words === true).length >= 2, 'fewer than two headings in view were pressed: ' + JSON.stringify(headings));
  assert.equal(await page.locator('.part-view-switch').count(), 0, 'Part view switch is gone');
  const partViewStep = page.locator('.project-path .path-picker > button.path-step');
  assert.equal(await partViewStep.getAttribute('aria-label'), 'View: Canvas');
  const partRest = await partViewStep.boundingBox();
  await partViewStep.hover();
  assert.deepEqual(await partViewStep.boundingBox(), partRest, 'Part view step keeps one footprint on hover');
  await partViewStep.click();
  const partMenu = page.locator('.path-menu:popover-open');
  await partMenu.waitFor();
  assert.deepEqual(await partViewStep.boundingBox(), partRest, 'Part view step keeps one footprint when open');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'List');
  await page.keyboard.press('Escape');
  await partMenu.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'View: Canvas');
  await partViewStep.click();
  await partMenu.waitFor();
  await page.evaluate(() => __ws.open({ kind: 'settings', at: 'about' }));
  await page.locator('.settings').waitFor();
  await partMenu.waitFor({ state: 'detached' });
  await page.evaluate(() => __ws.dismiss());
  await page.locator('.settings').waitFor({ state: 'detached' });
  assert.equal(await page.getByRole('toolbar', { name: 'Part tools' }).count(), 1, 'the part canvas has one tool tray');
  const port = await rect(page.locator('.project-board'));
  const z0 = await scale(page);
  const composer = await rect(page.locator('.project-composer'));
  assert.equal(z0, 1, 'the part did not open at 100 %');
  for (const b of now.boards) if (b.y < composer.y) assert.ok(b.x >= port.x && b.x + b.w <= port.x + port.w, b.key + ' is cut by the pane');
  const timerTexts = await readsAt100(page, 'the timer');
  assert.ok(timerTexts.some((t) => t.role === 'dock'), 'the timer\'s docked text was not measured');
  step('the part opens as its canvas: caption, groups Faces, Flow and Inside, nothing over anything, at ' + z0.toFixed(2) + '; its smallest text, docked rows included, is ' + Math.min(...timerTexts.map((t) => t.px)) + ' px');

  // The word “new” after the name of what this device has not seen.
  // A picture carries “new” on its writer's mark in its head's tile, lit, and no name row stands over it at 100 %.
  const tileMark = (key) => thing(page, key).locator('.canvas-board-frame[data-kind=mock] > .craft-head .craft-tile .author-mark');
  assert.notEqual(await tileMark(P('202')).getAttribute('data-new'), null, 'the new mock\'s mark in its tile is not lit');
  assert.equal(await tileMark(P('201')).getAttribute('data-new'), null, 'a seen mock\'s mark is lit');
  for (const k of [P('201'), P('202')]) assert.equal(await thing(page, k).locator('.canvas-name-row').evaluate((r) => getComputedStyle(r).display), 'none', k + ': a name row stands over a picture at 100 %');
  assert.equal(await thing(page, 'states/timer').locator('.canvas-new').count(), 1, 'the states board with a new state carries no “new”');

  // Badges: decisions, points and assumptions, counted on their boards and on the caption.
  const badges = async (sel) => page.locator(sel + ' .canvas-badge').evaluateAll((els) => els.map((e) => e.dataset.kind + e.querySelector('.canvas-badge-count').textContent));
  assert.deepEqual(await badges('.board-plane > [data-board-key="' + FLOW + '"]'), ['decision1', 'point1']);
  assert.deepEqual(await badges('.board-plane > [data-board-key="states/timer"]'), ['assumption1']);
  assert.deepEqual(await badges('.board-plane > [data-board-key="' + P('201') + '"]'), ['point1']);
  assert.deepEqual(await badges('.canvas-caption'), ['decision2', 'point2']);
  // “Craft”: the part's sentence large and whole, its own entries under it as columns, a quiet word with its glyph over
  // the count, what is new beside the count in the accent.
  const lede = await page.$eval('.canvas-caption', (c) => {
    const s = c.querySelector('.canvas-caption-sentence'), sr = s.getBoundingClientRect();
    const probe = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'color: var(--craft-active)' })), accent = getComputedStyle(probe).color;
    probe.remove();
    return { sentence: { cut: s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1, bottom: sr.bottom, px: parseFloat(getComputedStyle(s).fontSize) },
      columns: [...c.querySelectorAll('.canvas-count')].map((b) => {
        const w = b.querySelector('.canvas-count-word'), v = b.querySelector('.canvas-count-value'), n = v.querySelector('small');
        return { word: w.textContent, glyph: !!w.querySelector('svg'), under: v.getBoundingClientRect().top >= w.getBoundingClientRect().bottom - 0.5, top: b.getBoundingClientRect().top,
          below: b.getBoundingClientRect().top >= sr.bottom, count: v.querySelector('.canvas-badge-count').textContent, fresh: n ? n.textContent : '',
          lit: n ? getComputedStyle(n).color === accent : true };
      }) };
  });
  assert.ok(!lede.sentence.cut && lede.sentence.px >= 20, 'the part\'s sentence is cut or not large: ' + JSON.stringify(lede.sentence));
  assert.deepEqual(lede.columns.map((c) => c.word), ['Rules', 'Open points'], 'the caption\'s columns do not name what they count');
  for (const c of lede.columns) {
    assert.ok(c.glyph && c.under && c.below && c.top === lede.columns[0].top, c.word + ': not a column of word and glyph over its count, under the sentence, in one row');
    assert.ok(c.lit, c.word + ': what is new is not in the accent');
    assert.ok(!c.fresh || (new RegExp('^[1-' + c.count + '] new$').test(c.fresh)), c.word + ': what is new reads "' + c.fresh + '"');
  }
  step('badges count a decision and a point on the flow, an assumption on the states, a point on a face, and the part\'s own under its sentence as columns: ' + lede.columns.map((c) => c.word + ' ' + c.count + (c.fresh ? ' ' + c.fresh : '')).join(', '));

  // The diagrams: drawn without a fault, each with a title and one sentence per line.
  const drawn = await diagramFaults(page);
  assert.equal(drawn.length, 3);
  for (const d of drawn) {
    assert.deepEqual(d.counts, { textOverflow: 0, wordOnNode: 0, wordOnWord: 0, lineThroughNode: 0, outside: 0 }, d.board + ': ' + JSON.stringify(d.found));
    assert.ok(d.title && d.sentences.length >= 2, d.board + ' has no title or sentences');
  }
  assert.deepEqual(drawn.find((d) => d.board === 'states/timer').sentences, ['Running becomes Paused when pause.', 'Running becomes Over time when zero passes.', 'Paused becomes Running when resume.']);
  step('the states and the architecture are drawn without a fault, with a title and one sentence per line');
  // “States against a flow”: states belong to one thing, the part they stand at: their surface begins with it in quiet
  // words, each state is a round form, and every line says what causes the change. A flow has no subject line; its
  // steps are numbered cards in one row, in their order, joined by plain arrows; no drawing of the two has ports.
  const forms = await page.evaluate(() => [...document.querySelectorAll('.board-plane > .canvas-board')].flatMap((b) => {
    const d = b.querySelector('.canvas-diagram');
    if (!d) return [];
    const subject = b.querySelector('.canvas-board-frame > .diagram-subject');
    return [{ board: b.dataset.boardKey, kind: d.dataset.kind, subject: subject ? subject.textContent : null,
      above: subject ? subject.getBoundingClientRect().bottom <= d.getBoundingClientRect().top + 0.5 : null,
      round: [...d.querySelectorAll('[data-node]')].every((n) => parseFloat(getComputedStyle(n).borderTopLeftRadius) >= n.getBoundingClientRect().height / 2 - 0.5),
      causes: [...d.querySelectorAll('[data-line]')].map((l) => (d.querySelector('[data-word="' + l.dataset.line + '"]')?.textContent ?? '').trim()),
      steps: [...d.querySelectorAll('[data-node]')].sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left)
        .map((n) => ({ num: n.querySelector('.diagram-num')?.textContent ?? null, numLeft: n.querySelector('.diagram-num')?.getBoundingClientRect().left, name: n.querySelector('.diagram-text')?.getBoundingClientRect().left })),
      ports: d.querySelectorAll('[data-port]').length }];
  }));
  const timerName = scene.plan.items.find((i) => i.element.key === TIMER).element.name;
  const states = forms.find((f) => f.board === 'states/timer'), drawnFlow = forms.find((f) => f.board === FLOW);
  assert.equal(states.subject, 'The ' + timerName + ' is', 'the states do not begin with the thing they belong to');
  assert.ok(states.above && states.round, 'the subject line does not stand over round states: ' + JSON.stringify(states));
  assert.ok(states.causes.length === 3 && states.causes.every(Boolean), 'a line of the states says no cause: ' + JSON.stringify(states.causes));
  assert.equal(drawnFlow.subject, null, 'a flow begins with a subject line');
  assert.deepEqual(drawnFlow.steps.map((s) => s.num), drawnFlow.steps.map((_, i) => String(i + 1)), 'the flow\'s steps are not numbered in their order');
  for (const s of drawnFlow.steps) assert.ok(s.numLeft < s.name, 'a step\'s number does not stand before its name');
  for (const f of forms) if (['states', 'flow', 'architecture'].includes(f.kind)) assert.equal(f.ports, 0, f.board + ' draws ports');
  step('the states begin with “' + states.subject + '”, stand round and say a cause on every line (' + states.causes.join(', ') + '); the flow\'s ' + drawnFlow.steps.length + ' steps are numbered in order, without a subject line; no ports');
  await keysClearOfTies(page, 'fitted');
  await shot(page, '1-canvas-fitted');

  // A flow plays on its key: a light passes each step in turn, then a short comet runs along the arrow to the next, which
  // stays plain while the comet carries the light along it.
  const playKey = page.locator('.canvas-group-label[data-group="Flow"] .craft-key');
  const keyWidth = (await rect(playKey)).w;
  // The check's page stands still; the flow plays with the window's effects on.
  // Observe diagram-sweep and the 360 ms diagram-comet from before play begins so a late WebKit await cannot miss them.
  const stillWas = await page.evaluate((k) => {
    const was = document.documentElement.dataset.effects;
    document.documentElement.dataset.effects = 'full';
    const rec = (window.__flowPlay = { sweeps: [], comet: null, lineState: null });
    const scanSweep = () => {
      const board = document.querySelector('[data-board-key="' + k + '"]');
      if (!board) return;
      for (const a of board.getAnimations({ subtree: true })) {
        if (a.animationName !== 'diagram-sweep') continue;
        const node = a.effect?.target?.closest?.('[data-node]')?.dataset.node;
        const tag = 'diagram-sweep:' + node;
        if (node && !rec.sweeps.includes(tag)) rec.sweeps.push(tag);
      }
    };
    const onStart = (e) => {
      if (e.animationName !== 'diagram-sweep') return;
      const target = e.target;
      if (!(target instanceof Element) || !target.closest('[data-board-key="' + k + '"]')) return;
      const node = target.closest('[data-node]')?.dataset.node;
      const tag = 'diagram-sweep:' + node;
      if (node && !rec.sweeps.includes(tag)) rec.sweeps.push(tag);
    };
    const obs = new MutationObserver(scanSweep);
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] });
    document.addEventListener('animationstart', onStart, true);
    const origAnimate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const a = origAnimate.call(this, frames, options);
      if (this instanceof Element && this.classList.contains('diagram-comet') && this.closest('[data-board-key="' + k + '"]') && !rec.comet) {
        const c = this;
        const stop = document.getElementById(c.getAttribute('fill').slice(5, -1))?.querySelector('stop:last-child');
        const probe = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'color: var(--draw-active)' }));
        const accent = getComputedStyle(probe).color;
        probe.remove();
        a.pause();
        a.currentTime = Number(a.effect.getComputedTiming().duration) / 2;
        const r = c.getBoundingClientRect();
        const lineEl = document.querySelector('[data-board-key="' + k + '"] [data-line][data-to="flow/timer/count"]');
        const line = lineEl?.getBoundingClientRect();
        rec.comet = {
          running: true,
          opacity: Number(getComputedStyle(c).opacity),
          head: stop ? getComputedStyle(stop).stopColor === accent : false,
          onLine: !!line && r.left >= line.left - 1 && r.right <= line.right + 13 && Math.abs(r.top + r.height / 2 - (line.top + line.height / 2)) < 2,
        };
        rec.lineState = lineEl?.closest('.diagram-line')?.dataset.state ?? 'plain';
        a.currentTime = 0;
        a.play();
      }
      return a;
    };
    window.__stopFlowPlay = () => {
      scanSweep();
      obs.disconnect();
      document.removeEventListener('animationstart', onStart, true);
      Element.prototype.animate = origAnimate;
      delete window.__stopFlowPlay;
      return rec;
    };
    return was;
  }, FLOW);
  await playKey.click();
  const lit = () => page.locator('[data-board-key="' + FLOW + '"] [data-node][data-state=current]').getAttribute('data-node').catch(() => null);
  await waitFor(async () => (await lit()) === 'flow/timer/start', 'the first step lit');
  assert.equal(await playKey.locator(':scope > span').first().textContent(), 'Playing the flow');
  assert.equal((await rect(playKey)).w, keyWidth, 'the key that plays the flow changed its width with its words');
  await page.waitForFunction(() => window.__flowPlay?.sweeps.includes('diagram-sweep:flow/timer/start'), null, { timeout: 4000 });
  // Still, the step in play is lit at once and no light moves.
  const stillStep = await page.evaluate((k) => {
    document.documentElement.dataset.effects = 'still';
    const n = document.querySelector('[data-board-key="' + k + '"] [data-node][data-state=current]'), idle = document.querySelector('[data-board-key="' + k + '"] [data-node]:not([data-state])');
    const out = { lit: getComputedStyle(n).backgroundColor !== getComputedStyle(idle).backgroundColor, moving: n.getAnimations({ subtree: true }).length };
    document.documentElement.dataset.effects = 'full';
    return out;
  }, FLOW);
  assert.deepEqual(stillStep, { lit: true, moving: 0 }, 'still, the step in play is not lit at once or a light moves');
  await waitFor(async () => (await lit()) === 'flow/timer/count', 'the second step lit', 60);
  await page.waitForFunction(() => !!window.__flowPlay?.comet, null, { timeout: 4000 });
  const flowPlay = await page.evaluate(() => window.__stopFlowPlay());
  assert.ok(flowPlay.sweeps.includes('diagram-sweep:flow/timer/start'), 'no light passes the first step: ' + JSON.stringify(flowPlay.sweeps));
  // The comet shows on its way, its head in the accent: held halfway along, it stands on the arrow, whole.
  assert.deepEqual(flowPlay.comet, { running: true, opacity: 1, head: true, onLine: true }, 'the comet does not show along the arrow in the accent');
  assert.equal(flowPlay.lineState, 'plain', 'the arrow the comet runs along is not plain');
  await page.evaluate((was) => { if (was === undefined) delete document.documentElement.dataset.effects; else document.documentElement.dataset.effects = was; }, stillWas);
  await shot(page, '3-flow-playing');
  await waitFor(async () => (await page.locator('[data-board-key="' + FLOW + '"] [data-node][data-state=current]').count()) === 0, 'the flow done playing', 150);
  step('Play the flow lights each step of the flow in turn');

  // A badge opens its entry in free room beside the board; Escape closes it; another badge closes the first.
  await thing(page, P('201')).locator('.canvas-badge[data-kind=point]').click();
  const entry = page.locator('.canvas-entry');
  await entry.waitFor();
  assert.equal(await entry.locator('.canvas-entry-sentence').textContent(), 'Nothing says how the face reads from the back row.');
  assert.equal(await entry.locator('.canvas-entry-detail').textContent(), 'The digits are 62 px on the mock; the hall is 24 m deep.');
  // “Craft”: one surface; its head the sentence whole with the state word, kind and writer in the facts; the material in
  // wells; the keys in one row, the one that ends the entry in red and no other.
  const opened_ = () => entry.evaluate((e) => {
    const head = e.querySelector(':scope > .craft-head'), statement = head?.querySelector('.craft-statement');
    const probe = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'color: var(--craft-failed)' })), red = getComputedStyle(probe).color;
    probe.remove();
    const keys = [...e.querySelectorAll('.canvas-entry-keys > .craft-key')];
    return { surface: e.classList.contains('craft-surface'), tile: !!head?.querySelector('.craft-tile > *'),
      whole: !!statement && statement.scrollWidth <= statement.clientWidth + 1 && !statement.textContent.includes('…'),
      facts: [...(head?.querySelectorAll('.craft-facts > *') ?? [])].map((f) => f.textContent), tints: [...(head?.querySelectorAll('.craft-facts > *') ?? [])].map((f) => f.dataset.tint ?? ''),
      wells: [...e.querySelectorAll(':scope > .craft-well')].map((w) => w.textContent),
      keys: keys.map((k) => k.querySelector(':scope > span').textContent), red: keys.map((k) => getComputedStyle(k).color === red),
      row: new Set(keys.map((k) => Math.round(k.getBoundingClientRect().top))).size };
  });
  let shownEntry = await opened_();
  assert.ok(shownEntry.surface && shownEntry.tile && shownEntry.whole, 'the opened point is not one surface with its head and its sentence whole: ' + JSON.stringify(shownEntry));
  assert.deepEqual(shownEntry.facts, ['Gap', 'Codex'], 'the opened point\'s facts');
  assert.deepEqual(shownEntry.wells, ['The digits are 62 px on the mock; the hall is 24 m deep.'], 'the point\'s detail is not in its well');
  assert.deepEqual(shownEntry.keys, ['Add to my message', 'Show as title', 'Close this point unanswered']);
  assert.deepEqual(shownEntry.red, [false, false, true], 'not only the key that closes the point is red');
  assert.equal(shownEntry.row, 1, 'the keys do not stand in one row');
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
  // The person's own rule: their words as a quote in the well; the state word says whose rule it is.
  shownEntry = await opened_();
  assert.deepEqual(shownEntry.facts, ['Your rule', 'Rule', 'Claude Code', 'new'], 'the person\'s rule\'s facts');
  assert.deepEqual(shownEntry.tints, ['', '', '', 'active'], 'the person\'s rule\'s tints');
  assert.equal(await entry.locator('.craft-well q.canvas-entry-said').textContent(), 'make the last minute stand out in the warning colour.', 'the person\'s words are not quoted in the well');
  assert.deepEqual(shownEntry.keys, ['Add to my message', 'Show as title', 'Remove this rule']);
  assert.deepEqual(shownEntry.red, [false, false, true], 'not only Remove this rule is red');
  // “Keys that say their outcome”: Add to my message puts the entry in the task field as a chip and sends nothing.
  await entry.getByRole('button', { name: 'Add to my message' }).click();
  assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), ['decided/timer/warn-tone']);
  assert.match(await page.locator('.board-task-chip').textContent(), /^Warning tone/, 'Add to my message put no chip in the task field');
  assert.equal(calls.plan.length + calls.board.length, 0, 'Add to my message wrote to the plan');
  // Remove this rule: the opened rule shows as about to go while the key has the pointer or the keyboard.
  const remove = entry.getByRole('button', { name: 'Remove this rule' });
  const leaving = () => entry.evaluate((e) => ({ outcome: e.dataset.outcome ?? null, struck: getComputedStyle(e.querySelector('.canvas-entry-sentence')).textDecorationLine,
    faded: Number(getComputedStyle(e.querySelector(':scope > .craft-head')).opacity) < 0.6 }));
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
  const statesBadge = thing(page, 'states/timer').locator('.canvas-badge[data-kind=assumption]');
  await panIntoView(page, statesBadge);
  await statesBadge.click();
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
  const showAsBadge = title.getByRole('button', { name: 'Show as badge' });
  await panIntoView(page, showAsBadge);
  await showAsBadge.click();
  await waitFor(() => calls.board.at(-1).remove?.includes('assumed/the-hall-is-quiet'), 'the title taken back to its badge');
  await thing(page, 'states/timer').locator('.canvas-badge[data-kind=assumption]').waitFor();
  step('an entry placed as a title stands free with a hairline while selected, and goes back to its badge');

  // A text docked under its board opens in place.
  const dockRow = page.locator('[data-dock-key="' + P('204') + '"] .dock-entry');
  await panIntoView(page, dockRow);
  await dockRow.click();
  await page.locator('[data-dock-key="' + P('204') + '"] .entry-detail').waitFor();
  await shot(page, '7-text-open');
  step('a text docked under the flow opens in place');
  await page.locator('.project-board').click({ position: { x: 4, y: 4 } });

  // A dragged board keeps the place it was dropped at, in free room; nothing else moves; the tie follows.
  await panIntoView(page, thing(page, 'proofs/timer/digits').locator('.canvas-name-row'));
  const before = await layoutNow(page);
  const tieBefore = await page.locator('[data-edge="' + P('206') + '"] path.wire').getAttribute('d');
  const architecture = before.boards.find((b) => b.key === 'architecture/timer'), dragged = before.boards.find((b) => b.key === 'proofs/timer/digits');
  const writes = calls.board.length;
  await drag(page, thing(page, 'proofs/timer/digits').locator('.canvas-name-row'), { x: architecture.x - dragged.x + 30, y: architecture.y - dragged.y + 20 });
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
  const flowHead = thing(page, FLOW).locator('.canvas-name-row');
  const headBox = await rect(flowHead), source = after.boards.find(b => b.key === FLOW);
  const occupied = [...after.boards, ...after.labels, after.caption, ...after.titles];
  const left = Math.min(...occupied.map(b => b.x)) - source.w - 48 - source.x;
  const right = Math.max(...occupied.map(b => b.x + b.w)) + 48 - source.x;
  const dx = Math.abs(left) < right ? left : right;
  // The added Notes and Pictures groups occupy the old drop lane. Pan both ends of a drag
  // into view and use the clear column just outside the groups.
  const pan = { x: headBox.x + 40 - port.x - (port.w - dx) / 2, y: headBox.y - port.y - 100 };
  const panFlow = (direction) => page.locator('.project-board').dispatchEvent('wheel', {
    deltaX: pan.x * direction, deltaY: pan.y * direction, bubbles: true, cancelable: true,
  });
  await panFlow(1);
  await settle(page);
  assert.ok(await flowHead.evaluate(head => {
    const box = head.getBoundingClientRect();
    return head.contains(document.elementFromPoint(box.x + 40, box.y + 10));
  }), 'the flow drag must start on its head: ' + JSON.stringify({ head: await rect(flowHead), dx, pan, port }));
  const flowWas = (await layoutNow(page)).boards.find(b => b.key === FLOW);
  await drag(page, flowHead, { x: dx, y: 240 });
  await waitFor(() => calls.board.at(-1).put.some((i) => i.key === FLOW), 'the flow dropped');
  await settle(page);
  const last = await layoutNow(page);
  const flow = last.boards.find((b) => b.key === FLOW), label = last.labels.find((l) => l.key === 'Flow');
  assert.ok(flow.y > flowWas.y + 100, 'the flow did not move into its free column: ' + JSON.stringify({ flowWas, flow, dx, put: calls.board.at(-1).put }));
  assert.ok(Math.abs(flow.y - (label.y + label.h) - 12) <= 1.5 && Math.abs(label.x - flow.x) < 2, 'the Flow label stayed behind its moved board: ' + JSON.stringify([label, flow]));
  await keysClearOfTies(page, 'a board dragged');
  await shot(page, '4-board-dragged');
  await panFlow(-1);
  await settle(page);
  // The first board of a row moves away: its slot stays empty while the person is here. The canvas is panned first so
  // that the place it goes to is in view.
  const statesNow = await rect(thing(page, 'states/timer')), portNow = await rect(page.locator('.project-board'));
  const panStates = { x: Math.round(statesNow.x - (portNow.x + 120)), y: Math.round(statesNow.y - (portNow.y + 120)) };
  await page.locator('.project-board').dispatchEvent('wheel', { deltaX: panStates.x, deltaY: panStates.y, bubbles: true, cancelable: true });
  await settle(page);
  const rowWas = await layoutNow(page);
  const archWas = rowWas.boards.find((b) => b.key === 'architecture/timer');
  await drag(page, thing(page, 'states/timer').locator('.canvas-name-row'), { x: 0, y: 300 });
  await waitFor(() => calls.board.at(-1).put.some((i) => i.key === 'states/timer'), 'the states dropped');
  await settle(page);
  const held = (await layoutNow(page)).boards.find((b) => b.key === 'architecture/timer');
  assert.deepEqual([Math.round(held.x), Math.round(held.y)], [Math.round(archWas.x), Math.round(archWas.y)], 'the row closed up while the person is on the canvas');
  await page.locator('.project-board').dispatchEvent('wheel', { deltaX: -panStates.x, deltaY: -panStates.y, bubbles: true, cancelable: true });
  await settle(page);
  step('a dragged board keeps its place in free room, the others hold still, the tie follows, a lone board\'s label goes with it');

  // Each canvas keeps its own camera; going in and out starts the selection empty.
  const p202 = thing(page, P('202')).locator('.canvas-board-frame .craft-statement');
  await panIntoView(page, p202);
  await p202.click();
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
  await openPart(page, TIMER, 10);
  assert.equal(await camera(page), inner, 'the part\'s canvas lost its camera');
  // Opened again, the rows close up around the boards the person placed, and nothing lies over anything.
  const reopened = await layoutNow(page);
  const closed = reopened.boards.find((b) => b.key === 'architecture/timer'), inside = reopened.labels.find((l) => l.key === 'Inside');
  assert.ok(Math.abs(closed.x - inside.x) < 2 && Math.abs(closed.y - (inside.y + inside.h) - 12) <= 1.5, 'the row did not close up when the part opened again: ' + JSON.stringify([inside, closed]));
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

  // The List: the same unified groups and rows as the project's List; a selected board row travels to its board.
  await require('./part-list.cjs').chooseView(page, 'List', { keyboard: true });
  await page.locator('.part-entries-shell .list-entry-row').first().waitFor();
  await page.locator('.part-entries-shell .part-section[aria-label="Proofs"] .section-toggle').click();
  assert.deepEqual(await page.locator('.part-entries-shell .part-section[aria-label="Diagrams"] .sentence').allTextContents(),
    ['From the cue to the bell', 'States', 'Architecture']);
  assert.deepEqual(await page.locator('.part-entries-shell .part-section[aria-label="Mockups"] .sentence').allTextContents(),
    ['Counting down', 'Over time']);
  await page.locator('.part-entries-shell .entry-cell-media').first().waitFor();
  await shot(page, '8-list');
  await page.locator('.part-entries-shell [data-board="proofs/timer/digits"] .list-entry-line').click();
  await page.locator('.part-entries-shell [data-board="proofs/timer/digits"]').getByRole('button', { name: 'Show on board', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.board-plane > .canvas-board').length === 10);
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
  await openPart(page, CORE, 4);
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
  const destination = await rect(page.locator('[data-landing-for="states/core/waiting"]'));
  await page.mouse.up();
  await page.locator('[data-board-key="states/core"] [data-node="states/core/waiting"][data-pinned]').waitFor();
  await page.locator('[data-landing-for="states/core/waiting"]').waitFor({state:'detached'});
  await settle(page);
  const pinned = await nodeAt(), off = await offAt();
  const moved = { x: (pinned.x - off.x) - (was.x - offWas.x), y: (pinned.y - off.y) - (was.y - offWas.y) };
  assert.ok(Math.abs(pinned.x-destination.x) <= .5 && Math.abs(pinned.y-destination.y) <= .5,
    'the dragged node did not reach its landing rectangle: ' + JSON.stringify({pinned,destination}));
  const grid = await thing(page,'states/core').evaluate(e => parseFloat(getComputedStyle(e).getPropertyValue('--grid-size')));
  assert.ok(Math.abs(moved.x-40) <= grid/2+.5 && Math.abs(moved.y-40) <= grid/2+.5, 'the pin moved farther from the hand than a snap: ' + JSON.stringify(moved));
  for (const d of await diagramFaults(page)) assert.equal(d.counts.textOverflow + d.counts.lineThroughNode + d.counts.wordOnNode, 0, d.board + ' after a pin: ' + JSON.stringify(d.found));
  // Run asks the service to run the proof (proofs.md): its key and the command it showed, and nothing is typed anywhere.
  await page.locator('.board-plane > [data-board-key="proofs/core/reconnect"] .canvas-board-name').click();
  const run = page.locator('[data-board-key="proofs/core/reconnect"] .craft-key', { hasText: 'Run in a terminal' });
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
    return { role, text: (el.textContent || '').trim(), px: Math.round(size(el) * 100) / 100, shown: shown(el), contrast: Math.round(ratio(el instanceof SVGElement ? s.fill : s.color, ground(el)) * 100) / 100,
      box: { x: r.left, y: r.top, w: r.width, h: r.height }, board: el.closest('[data-board-key]')?.dataset.boardKey ?? '' };
  };
  const roles = {
    caption: '.canvas-caption-sentence', name: '.canvas-name-row > strong', label: '.canvas-group-label h2', count: '.canvas-group-label .canvas-group-count',
    badge: '.canvas-badge', node: '.canvas-diagram:not([data-kind=flow]) .diagram-text', word: '.canvas-diagram .diagram-word span', group: '.canvas-diagram .diagram-group-name',
    step: '.canvas-diagram[data-kind=flow] .diagram-text', proof: '.canvas-board-frame[data-kind=proof] .craft-statement', code: '.canvas-board-frame[data-kind=proof] .craft-cut', file: '.canvas-text-file', words: '.canvas-text-words',
    dock: '.canvas-board .board-dock .entry-sentence', tie: '.board-wires [data-caption] text', title: '.canvas-title-sentence',
    entry: '.canvas-entry-sentence', detail: '.canvas-entry-detail', head: '.canvas-entry .craft-facts > *',
    // “Craft”: a picture's sentence in its head and its facts; the subject line of states, in the quiet tint.
    picture: '.canvas-board-frame[data-kind=mock] .craft-statement', facts: '.canvas-board-frame[data-kind=mock] .craft-facts > *', subject: '.diagram-subject',
    num: '.canvas-diagram[data-kind=flow] .diagram-num',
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
/** The boxes that must not lie over each other at a level: what shows of the caption, labels, names, boards, titles
 *  and tie words. */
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
 *  part opens at 100 %, the whole part scales together with
 *  nothing over anything, text on the ground has the contrast it needs, and a badge reads at a glance. */
async function readable(browser, url) {
  const { page, scene, calls } = await start(browser, url);
  await page.locator('.project-board').waitFor();
  await settle(page);
  await openPart(page, CUES, 7);
  await page.waitForFunction(() => document.querySelectorAll('.canvas-board-frame[data-kind=mock][data-sized]').length === 3);
  await settle(page);
  // The part opens at 100 % on its caption and its first group.
  assert.equal(await scale(page), 1, 'the part opened shrunk');
  const port = await rect(page.locator('.project-board'));
  const caption = await rect(page.locator('.canvas-caption'));
  const first = await rect(page.locator('.canvas-group-label[data-group="Screens"]'));
  const tray = await rect(page.locator('.tool-tray')), path = await rect(page.locator('.project-page > .path-heading'));
  const left = tray.x + tray.w + 8, top = path.y + path.h + 8;
  assert.ok(caption.x >= left && caption.y >= top && caption.x < left + 64 && caption.y < top + 64, 'the caption does not open at the top left of the free canvas: ' + JSON.stringify(caption));
  assert.ok(first.y + first.h < port.y + port.h && first.x >= port.x, 'the first group is out of view');
  assert.equal(await page.locator('.project-board').getAttribute('data-detail'), 'near');

  // “Craft”, a picture: one surface; its sentence the head's statement, whole, with “Picture” and the day its file was
  // written in the facts; under it the picture whole in the well at its own size and density up to the cap of 960 by
  // 960 (never smaller), with its proportions, nothing cut and no inner scroll; no name over it at 100 %.
  const mocks = await page.$$eval('.canvas-board-frame[data-kind=mock]:not([data-missing])', (els) => els.map((f) => {
    const img = f.querySelector('img'), well = f.querySelector(':scope > .craft-well'), box = f.querySelector('.canvas-picture'), i = img.getBoundingClientRect(), b = box.getBoundingClientRect(), w = well.getBoundingClientRect();
    const head = f.querySelector(':scope > .craft-head'), statement = head.querySelector('.craft-statement'), r = f.getBoundingClientRect();
    const board = f.closest('[data-board-key]'), name = board.querySelector('.canvas-name-row'), band = board.querySelector('.canvas-board-name').getBoundingClientRect();
    return { key: board.dataset.boardKey, own: f.dataset.own, density: f.querySelector('.face-art').dataset.density ?? '1', w: i.width, h: i.height,
      img: { x: i.left - b.left, y: i.top - b.top, w: b.width, h: b.height }, inWell: i.left >= w.left && i.right <= w.right && i.top >= w.top && i.bottom <= w.bottom && w.bottom <= r.bottom && w.right <= r.right,
      surface: f.classList.contains('craft-surface'), statement: statement.textContent, whole: statement.scrollHeight <= statement.clientHeight + 1 && statement.scrollWidth <= statement.clientWidth + 1,
      facts: [...head.querySelectorAll('.craft-facts > *')].map((x) => x.textContent), natural: { w: img.naturalWidth, h: img.naturalHeight },
      scroll: [box.scrollWidth - box.clientWidth, box.scrollHeight - box.clientHeight], name: getComputedStyle(name).display, says: board.querySelector('.canvas-name-row > strong').dataset.full,
      band: band.height, mark: !!head.querySelector('.craft-tile .author-mark .amark'), frameTop: r.top - board.getBoundingClientRect().top };
  }));
  const expect = { [P('401')]: [900, 550, '2'], [P('402')]: [960, 600, '1'], [P('403')]: [288, 960, '1'] };
  assert.equal(mocks.length, 3, 'not every picture that reads shows');
  for (const m of mocks) {
    const [w, h, d] = expect[m.key];
    assert.ok(Math.abs(m.w - w) <= 1 && Math.abs(m.h - h) <= 1, m.key + ' shows at ' + m.w + ' by ' + m.h + ', not ' + w + ' by ' + h + ' (own ' + m.own + ')');
    assert.equal(m.density, d, m.key + ' density');
    assert.ok(m.w <= 960 && m.h <= 960, m.key + ' is larger than the cap');
    assert.ok(Math.abs(m.img.x) < 0.5 && Math.abs(m.img.y) < 0.5 && Math.abs(m.img.w - m.w) < 0.5 && Math.abs(m.img.h - m.h) < 0.5, m.key + ': the picture does not fill its place: ' + JSON.stringify(m.img));
    assert.ok(m.inWell && m.surface, m.key + ': the picture does not stand whole in the well of its one surface');
    assert.ok(Math.abs(m.natural.w / m.natural.h - m.w / m.h) < 0.01, m.key + ' lost its proportions');
    assert.deepEqual(m.scroll, [0, 0], m.key + ' scrolls inside itself');
    assert.ok(m.statement === m.says && m.whole, m.key + ': the head does not state the picture\'s sentence whole: ' + m.statement);
    assert.equal(m.facts[0], 'Picture', m.key + ': the facts do not say it is a picture');
    assert.equal(m.name, 'none', m.key + ': a name stands over the picture at 100 % as well as its head');
    // A row of pictures alone has no band over them: the surface is the board's top; the writer's mark is in the tile.
    assert.ok(m.band === 0 && Math.abs(m.frameTop) < 0.5, m.key + ': a band stands over a picture in a row of pictures: ' + m.band);
    assert.ok(m.mark, m.key + ': the picture\'s tile does not carry its writer\'s mark');
  }
  const screens = (await headingsNow(page)).find((h) => h.group === 'Screens');
  assert.ok(screens.bare && screens.over === 'surfaces' && Math.abs(screens.gap - 12) <= 1, 'the heading over a row of pictures does not stand 12 px over their surfaces: ' + JSON.stringify(screens));
  assert.deepEqual(mocks.find((m) => m.key === P('401')).facts, ['Picture', 'Dec 1'], 'the day the picture was written');
  step('a picture is one surface: its sentence the head\'s statement, “Picture Dec 1”, and the picture whole in the well at ' + mocks.map((m) => m.w + '×' + m.h).join(', ') + ' (double density at half its pixels, the wide one at the cap, the phone at the height cap)');

  // A picture that cannot be read: one statement in its head, its path in the well cut at the letter and whole under the
  // pointer, the key that reads it again; no red dot and nothing past its surface; its sentence stands as its name.
  const gone = thing(page, P('406')), frame = gone.locator('.canvas-board-frame[data-missing]');
  await frame.waitFor();
  const missing = await frame.evaluate((f) => {
    const r = f.getBoundingClientRect(), cut = f.querySelector('.craft-well .craft-cut'), c = cut.getBoundingClientRect();
    const past = [...f.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > r.right + 0.5 || b.bottom > r.bottom + 0.5); }).map((e) => e.className);
    return { statement: f.querySelector('.craft-statement').textContent, keys: [...f.querySelectorAll('.craft-head .craft-key > span:first-child')].map((k) => k.textContent),
      path: cut.textContent, cut: cut.scrollWidth > cut.clientWidth + 1, lines: Math.round(c.height / parseFloat(getComputedStyle(cut).lineHeight)), past,
      dots: f.querySelectorAll('.failure, .failed, [data-sign=failed], .face-art > *').length, name: getComputedStyle(f.closest('[data-board-key]').querySelector('.canvas-name-row')).display,
      says: f.querySelector('.craft-well .canvas-picture-says')?.textContent, mark: !!f.querySelector('.craft-head .craft-tile .author-mark .amark') };
  });
  assert.equal(missing.statement, 'This picture\u2019s file is missing');
  assert.deepEqual(missing.keys, ['Read picture again']);
  assert.ok(missing.path === GONE_FILE && missing.cut && missing.lines === 1, 'the missing picture\'s path is not cut on one line in the well: ' + JSON.stringify(missing));
  assert.deepEqual(missing.past, [], 'something runs past the missing picture\'s surface');
  assert.equal(missing.dots, 0, 'the missing picture shows a red dot or a failure of its own');
  assert.equal(missing.name, 'none', 'a name row stands over the missing picture at 100 %');
  assert.ok(missing.says === GONE_SAYS && missing.mark, 'the missing picture\'s sentence does not stand over its path in the well, or its tile does not carry its writer\'s mark');
  step('a picture whose file is gone says so in its head with “Read picture again” and its writer\'s mark, its sentence over its path in the well, the path on one line, nothing past its surface');

  // At 100 % no board's text is under 12 px, and what a person reads has at least 7 to 1 against what it stands on,
  // secondary text 4.5 to 1.
  const primary = ['caption', 'name', 'label', 'node', 'step', 'proof', 'code', 'words', 'dock', 'title', 'entry', 'detail', 'picture'];
  const read = async (where, zoom = 1) => {
    const all = await reading(page);
    for (const t of all.filter((x) => x.shown)) {
      assert.ok(t.px >= 12 * (t.role === 'tie' ? 1 : zoom) - 0.01, where + ': ' + t.role + ' "' + t.text + '" on ' + t.board + ' is ' + t.px + ' px on the screen');
      // The quiet tint on a surface (craft.css `[data-tint=quiet]`, the foundation's “Not run yet”) stands at 4.47 to 1.
      const need = primary.includes(t.role) ? 7 : t.role === 'subject' ? 4.45 : 4.5;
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
      column: !!b.closest('.canvas-caption'),
      number: tr[0] ? { x: tr[0].left, y: tr[0].top + tr[0].height / 2 } : null, parent: b.parentElement.closest('[data-board-key]')?.dataset.boardKey };
  }));
  assert.ok(badges.some((b) => b.text === '17'), 'the caption does not count 17 rules: ' + JSON.stringify(badges.map((b) => b.text)));
  for (const b of badges) {
    assert.equal(b.lines, 1, 'the badge ' + b.label + ' breaks its number over lines');
    assert.ok(b.px >= 12, 'the badge ' + b.label + ' is ' + b.px + ' px');
    // A board's badge is its glyph and its number side by side; the part's own count is a column, its number under its word.
    if (b.column) assert.ok(b.number.y > b.glyph.y + 4, 'the caption\'s count ' + b.label + ' does not stand its number under its word');
    else assert.ok(b.number.x >= b.glyph.r - 0.5 && Math.abs(b.number.y - b.glyph.y) < 2.5, 'the badge ' + b.label + ' does not stand its number beside its glyph');
    if (!b.column) assert.ok(b.h <= 24, 'the badge ' + b.label + ' is ' + b.h + ' px high');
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

  // A rule proven by a place in the code, opened from the part's count: the tick in its tile, “Proven” in green, its
  // kind and writer; in the well that line of code under its path, each on one line.
  for (let i = 0; i < 20 && !(await page.locator('.canvas-entry[data-entry="decided/cues/rule-1"]').count()); i++) {
    await page.locator('.canvas-caption .canvas-count[data-kind=decision]').click();
    await page.waitForTimeout(60);
  }
  const proven = page.locator('.canvas-entry[data-entry="decided/cues/rule-1"]');
  await proven.locator('.canvas-entry-code .craft-cut:nth-child(2)').waitFor();
  const ground = await proven.evaluate((e) => ({ verdict: e.querySelector('.craft-tile [data-verdict]')?.dataset.verdict, facts: [...e.querySelectorAll('.craft-facts > *')].map((f) => f.textContent),
    tint: e.querySelector('.craft-facts > *').dataset.tint, code: [...e.querySelectorAll('.craft-well .canvas-entry-code > .craft-cut')].map((c) => ({ text: c.textContent, mono: getComputedStyle(c).fontFamily.includes('mono'),
      lines: Math.round(c.getBoundingClientRect().height / parseFloat(getComputedStyle(c).lineHeight)) })) }));
  assert.equal(ground.verdict, 'passed', 'a proven rule\'s tile does not carry the tick');
  assert.deepEqual(ground.facts, ['Proven', 'Rule', 'Claude Code'], 'a proven rule\'s facts');
  assert.equal(ground.tint, 'passed', '“Proven” is not in green');
  assert.deepEqual(ground.code.map((c) => c.text), ['docs/cues.md:1', '- cue rule 1: a scene keeps its cues in performance order'], 'the well does not hold the line of code under its path');
  assert.ok(ground.code.every((c) => c.mono && c.lines === 1), 'the path or the line of code is not code on one line: ' + JSON.stringify(ground.code));
  await shot(page, '10-proven-rule');
  await page.keyboard.press('Escape');
  await waitFor(async () => (await proven.count()) === 0, 'Escape closing the proven rule');
  step('a rule proven by docs/cues.md:1 opens with the tick, “Proven” in green, and that line of code under its path in the well');
  await shot(page, '10-readable-100');

  // Every item keeps its words and its place on the part. Captions on connections keep their screen size.
  const places = await placesOf(page);
  const visible = (items) => items.filter((t) => t.shown).map(({ board, role, text }) => [board, role, text]);
  const content = visible(await reading(page));
  for (const role of ['caption', 'name', 'label', 'node', 'word', 'badge', 'tie'])
    assert.ok(content.some(([, kind]) => kind === role), 'no visible ' + role + ' at 100%');
  for (const z of [1, 0.6, 0.4, 0.3, 0.2, 0.12, 0.9]) {
    await zoomTo(page, z);
    assert.deepEqual(await placesOf(page), places, 'a board or a label moved at ' + z);
    assert.deepEqual(visible(await read('at ' + z, z)), content, 'the visible words changed at ' + z);
    for (const selector of ['.canvas-diagram [data-node]', '.board-wires [data-edge] path.wire', '.canvas-board-frame[data-kind=mock] img'])
      assert.equal(await page.locator('.board-plane ' + selector).first().evaluate((el) => getComputedStyle(el).visibility), 'visible', selector + ' at ' + z);
    const boxes = await standing(page);
    for (const a of boxes) for (const b of boxes) {
      if (a === b) continue;
      assert.ok(!overlap(a, b, -0.5), 'at ' + z + ' ' + a.what + ' lies over ' + b.what + ': ' + JSON.stringify([a, b]));
    }
    step('at ' + z + ' every word is present and the boards, names and captions stay apart');
    if (z === 0.6) await shot(page, '11-readable-middle');
    if (z < 0.86) {
      // The badge still opens its entry in free room beside its board.
      await page.locator('.canvas-caption .canvas-badge[data-kind=decision]').click();
      const panel = page.locator('.canvas-entry');
      await panel.waitFor();
      await settle(page);
      const sentence = (await reading(page)).find((t) => t.role === 'entry');
      assert.ok(sentence.shown && sentence.px >= 12 * z - 0.01 && sentence.contrast >= 7, 'at ' + z + ' the opened entry does not read: ' + JSON.stringify(sentence));
      const opened = await rect(panel);
      for (const b of await standing(page)) assert.ok(!overlap(opened, b, -0.5), 'at ' + z + ' the opened entry lies over ' + b.what + ' ' + JSON.stringify([opened, b]));
      await page.keyboard.press('Escape');
      await waitFor(async () => (await panel.count()) === 0, 'the entry closed');
    }
    if (z === 0.3) await shot(page, '12-readable-far');
  }

  await zoomTo(page, 1);
  await thing(page, P('401')).locator('.canvas-board-frame > .craft-head').dblclick();
  await settle(page);
  const filled = await rect(thing(page, P('401'))), room = await rect(page.locator('.project-board'));
  const composer = await rect(page.locator('.project-composer'));
  const free = { w: room.x + room.w - left, h: composer.y - top };
  assert.ok(filled.w > free.w - 100 || filled.h > free.h - 100, 'the mock does not fill the room: ' + JSON.stringify([filled, free]));
  assert.ok(filled.x >= left - 1 && filled.x + filled.w <= room.x + room.w + 1 && filled.y >= top - 1 && filled.y + filled.h <= composer.y + 1, 'the framed mock is cut by the room');
  step('a double-click frames a mock to fill the room at ' + (await scale(page)).toFixed(2));

  // The missing picture's path shows whole under the pointer, where it starts, once the camera has brought it into view.
  await page.evaluate(([p, k]) => __board.showOnBoard(p, k), [await page.evaluate(() => new URLSearchParams(location.search).get('project')), P('406')]);
  await settle(page);
  const path_ = await rect(thing(page, P('406')).locator('.craft-well .craft-cut'));
  await page.mouse.move(path_.x + path_.w / 2, path_.y + path_.h / 2);
  await page.locator('.name-reveal').waitFor();
  const whole = await rect(page.locator('.name-reveal'));
  assert.equal(await page.locator('.name-reveal').textContent(), GONE_FILE, 'the missing picture\'s path does not show whole under the pointer');
  assert.ok(whole.w > path_.w && whole.x <= path_.x && whole.x > path_.x - 12 && whole.y <= path_.y && whole.y > path_.y - 12, 'the whole path does not stand over the cut one where it starts: ' + JSON.stringify([whole, path_]));
  await page.mouse.move(2, 2);
  step('the missing picture\'s path stands whole under the pointer, over the cut one');


  await page.emulateMedia({ reducedMotion: 'reduce' });
  await zoomTo(page, 0.2);
  assert.deepEqual(visible(await reading(page)), content, 'reduced motion changed the visible words');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  // The Near and title faces share an origin. Only the near face shows a sentence and connection words.
  await page.keyboard.press('Escape');
  await leave(page);
  await page.mouse.move(1, 1);
  // Frame a resting part at 100%, then measure through hover, selection and keyboard focus.
  await page.evaluate(([project, key]) => __board.showOnBoard(project, key), [scene.id, CORE]);
  await page.waitForTimeout(800);
  await zoomTo(page, 1);
  await page.keyboard.press('Escape');
  const card = thing(page, CORE).locator('.part-card');
  const key = card.locator('.card-near .glance-open');
  const boxes = () => card.evaluate(el => [el, ...el.querySelectorAll('*')].map(n => {
    const { x, y, width, height } = n.getBoundingClientRect();
    return [x, y, width, height];
  }));
  assert.equal(await card.getAttribute('role'), 'group');
  assert.equal(await card.getByRole('link', { name: /^\d+ Diagrams, Core$/ }).count(), 1);
  await key.focus();
  await zoomTo(page, 0.6);
  assert.ok(await card.evaluate(el => el === document.activeElement), 'changing the face restores focus to its card');
  await page.keyboard.press(name === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  assert.ok(await card.locator('.card-title .glance-open').evaluate(el => el === document.activeElement));
  await zoomTo(page, 1);
  const keyAt = await key.boundingBox(), atRest = await boxes();
  assert.equal(keyAt.width, 28);
  assert.equal(keyAt.height, 28);
  await card.hover({ position: { x: 8, y: 8 } });
  assert.deepEqual(await boxes(), atRest, 'hovering the card moves or resizes an element');
  await key.hover();
  assert.deepEqual(await key.boundingBox(), keyAt, 'the Open key changes under the pointer');
  await card.click({ position: { x: 8, y: 8 } });
  assert.equal(await card.getAttribute('aria-current'), 'true');
  assert.deepEqual(await key.boundingBox(), keyAt, 'the selected card moves its Open key');
  await card.focus();
  await page.keyboard.press(name === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
  assert.ok(await key.evaluate(e => e === document.activeElement));
  assert.deepEqual(await key.boundingBox(), keyAt, 'keyboard focus changes the Open key');
  await page.keyboard.press('Escape');
  await card.locator('.glance-cell').first().click();
  assert.equal(await card.getAttribute('aria-current'), 'true', 'a single press on a preview only selects its part');
  await page.keyboard.press('Escape');
  await page.mouse.move(1, 1);
  const notes = card.getByRole('link', { name: /Note/ });
  await card.getByRole('link', { name: /Diagrams/ }).press('Space');
  const group = page.locator('.board-worktable[data-scope="' + CORE + '"] .canvas-board.selected');
  await group.nth(1).waitFor();
  assert.deepEqual((await group.evaluateAll(nodes => nodes.map(n => n.dataset.boardKey))).sort(), ['architecture/core', 'states/core']);
  await page.keyboard.press('Escape');
  await card.waitFor();
  assert.equal(await card.getAttribute('aria-current'), 'true');
  const pressBox = await notes.boundingBox(), writes = calls.board.length;
  await page.mouse.move(pressBox.x + 5, pressBox.y + 5);
  await page.mouse.down();
  await page.mouse.move(pressBox.x + 65, pressBox.y + 5, { steps: 6 });
  await page.mouse.up();
  await settle(page);
  assert.equal(calls.board.length, writes + 1);
  assert.ok(calls.board.at(-1).put.some(item => item.key === CORE));
  assert.equal(await page.locator('.board-worktable[data-scope]').count(), 0);
  await page.keyboard.press('Escape');
  let fullText, boardFont, origins;
  const faceBoxes = new Map();
  for (const z of [1, 0.8, 0.72, 0.68, 0.6, 0.45, 0.3, 0.2, 0.12, 0.7, 0.72]) {
    await zoomTo(page, z);
    const top = await page.evaluate(() => {
      const shown = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.visibility !== 'visible' || s.display === 'none') return false; } return el.getBoundingClientRect().width > 0; };
      const px = (el) => { if (el instanceof SVGElement) return parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM().a; let k = 1; for (let e = el; e && e !== document.body; e = e.parentElement) { const t = getComputedStyle(e).transform; if (t && t !== 'none') k *= new DOMMatrix(t).a; } return parseFloat(getComputedStyle(el).fontSize) * k; };
      // A name is measured by its words: a long word reaches past the name's own box.
      const box = (what, e, words = false) => { let b = e.getBoundingClientRect(); if (words) { const r = document.createRange(); r.selectNodeContents(e); b = r.getBoundingClientRect(); } return { what, x: b.left, y: b.top, w: b.width, h: b.height, px: px(e) }; };
      return {
        text: [...document.querySelectorAll('.part-card')].map(card => {
          const nodes = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), words = [];
          while (nodes.nextNode()) {
            const node = nodes.currentNode;
            if (node.textContent.trim() && shown(node.parentElement) && !node.parentElement.closest('.card-title, .tool-hint')) words.push(node.textContent.trim());
          }
          return words;
        }),
        footprints: [...document.querySelectorAll('.board-thing.part')].map(e => {
          const card = e.querySelector('.part-card');
          return [e.dataset.boardKey, e.offsetLeft, e.offsetTop, card.offsetWidth, card.offsetHeight];
        }),
        level: document.querySelector('.project-board').dataset.detail,
        counts: [...document.querySelectorAll('.part-card')].map(card => {
          const points = card.querySelector('.glance-counts [data-kind=point] b')?.textContent;
          return { points, shown: [...card.querySelectorAll('.compact-points')].filter(shown).map(e => e.textContent) };
        }),
        docks: document.querySelectorAll('.board-thing.part :is(.board-dock,.dock-row,.dock-more,.dock-summary)').length,
        names: [...document.querySelectorAll('.board-plane .part-card :is(.glance-name,.title-name)')].filter(shown).map(e => {
          const r = document.createRange();
          const broken = [...e.querySelectorAll('.name-word')].flatMap(word => {
            r.selectNodeContents(word);
            return new Set([...r.getClientRects()].map(b => b.top)).size > 1 ? [word.textContent] : [];
          });
          const lines = new Set([...e.querySelectorAll('.name-word')].map(w => w.offsetTop)).size;
          return { ...box('name ' + e.textContent, e, true), card: e.closest('[data-board-key]').dataset.boardKey, broken, lines };
        }),
        words: [...document.querySelectorAll('.board-plane .board-wires [data-caption] text')].filter(shown).map((e) => box('words ' + e.textContent, e)),
        cards: [...document.querySelectorAll('.board-plane > [data-board-key^="part/"]')].map(e => ({
          ...box('card ' + e.dataset.boardKey, e), surface: box('surface', e.querySelector('.part-card')),
        })),
        parts: [...document.querySelectorAll('.board-plane .part-card :is(.craft-tile, .glance-counts, .compact-points, .glance-says, .glance-foot)')].filter(shown).map((e) => box('inside ' + e.className, e)),
      };
    });
    assert.equal(top.level, z >= 0.72 ? 'near' : 'far');
    assert.ok(top.cards.length >= 4);
    assert.deepEqual(top.names.map(n => 'card ' + n.card).sort(), top.cards.map(c => c.what).sort(), 'exactly one name per card');
    if (z >= 0.72) assert.ok(top.words.length >= 1, 'Near shows the connection words');
    else assert.equal(top.words.length, 0, 'only Near shows the connection words');
    for (const t of top.words) assert.ok(t.px >= 12 - 0.01, 'at ' + z + ' the project board\'s ' + t.what + ' is ' + t.px.toFixed(2) + ' px');
    for (const n of top.names) for (const o of [...top.names, ...top.words, ...top.parts]) if (n !== o) assert.ok(!overlap(n, o, -0.5), 'at ' + z + ' ' + n.what + ' lies over ' + o.what);
    for (const w of top.words) for (const c of top.cards) assert.ok(!overlap(w, c, -0.5), 'at ' + z + ' ' + w.what + ' lies over ' + c.what);
    for (const n of top.names) {
      for (const c of top.cards) if (c.what !== 'card ' + n.card) assert.ok(!overlap(n, c, -0.5), 'at ' + z + ' ' + n.what + ' reaches over ' + c.what + ': ' + JSON.stringify([n,c,top.cards]));
      assert.ok(!n.broken.length, 'at ' + z + ' ' + n.what + ' unnecessarily breaks a word');
      const c = top.cards.find(c => c.what === 'card ' + n.card).surface;
      assert.ok(n.x >= c.x - 0.5 && n.y >= c.y - 0.5 && n.x + n.w <= c.x + c.w + 0.5 && n.y + n.h <= c.y + c.h + 0.5,
        'at ' + z + ' ' + n.what + ' overflows its own card');
      assert.ok(z >= 0.72 || n.lines <= 3, 'too many lines at ' + z + ': ' + n.what);
    }
    for (const [, , , width] of top.footprints) assert.equal(width, 280, 'board-space part width at ' + z);
    assert.equal(top.docks, 0, 'a project part still has a dock');
    const corners = top.footprints.map(([key, x, y]) => [key, x, y]);
    origins ??= corners;
    assert.deepEqual(corners, origins, 'changing detail moved a part');
    if (!faceBoxes.has(top.level)) faceBoxes.set(top.level, top.footprints);
    assert.deepEqual(top.footprints, faceBoxes.get(top.level), 'zoom changed a box within the ' + top.level + ' face');
    if (top.level === 'far') assert.notDeepEqual(top.footprints, faceBoxes.get('near'), 'the title face kept the Near heights');
    if (z === 1) fullText = top.text;
    else if (z >= 0.72) assert.deepEqual(top.text, fullText, 'all resting card text stays rendered at ' + z);
    else {
      assert.ok(top.text.every(words => !words.length), 'the near face still shows at ' + z);
      boardFont ??= Math.round(top.names[0].px / z);
      assert.ok([38, 34, 30].includes(boardFont));
      const expected = boardFont * z;
      for (const n of top.names) assert.ok(Math.abs(n.px - expected) < 0.1, n.what + ' reads at ' + n.px);
      assert.ok(top.counts.some(c => c.points), 'exercise a part with open points');
      for (const c of top.counts) assert.deepEqual(c.shown, c.points ? [c.points] : []);
    }
    step('the project board at ' + z + ': ' + top.level + ', name sizes ' + Math.min(...top.names.map(t => t.px)).toFixed(1) + '–' + Math.max(...top.names.map(t => t.px)).toFixed(1) + ' px');
    if (z === 0.3) await shot(page, '13-board-far');
  }
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

async function placedCardsAndFiles(browser, url) {
  const part = 'part/appendix', later = 'part/appendices';
  const { page, calls } = await start(browser, url, undefined, plan => {
    plan.items.push({element:{key:later, name:'Appendices',text:'',body:{kind:'part'},pictures:[]},agreement:'unagreed'});
    plan.items.push({element: {key: part, name: 'Appendix', text: '', body: {kind: 'part'}, pictures: []}, agreement: 'unagreed'});
    plan.board.push({key: later, x: 295, y: 1200, by_person: true, part: null, pin: null},
      {key: part, x: 290, y: 1200, by_person: true, part: null, pin: null},
      {key: P('811'), x: 0, y: 1200, by_person: true, part: null, pin: {agent: null, says: 'Earlier', body: {kind:'shape', shape:'box', color:'ice', weight:2, w:280, h:100}}},
      {key: P('812'), scope: part, group:'Files', x:0, y:0, part:null, pin:{agent:null,says:'Specification',body:{kind:'picture',file:'spec.txt'}}});
    const media = ['docs/cues.md', 'cues-window.png', GONE_FILE].map((file, i) => ({
      key: P(String(813 + i)), scope: later, group: i ? 'Pictures' : 'Files', x: 0, y: 0, part: null,
      pin: { agent: null, says: file, body: { kind: 'picture', file } },
    }));
    plan.board.push(...media);
    plan.canvases.push({ part: later, groups: ['Files', 'Pictures'],
      boards: media.map(i => ({ key: i.key, kind: 'mock', name: i.pin.says, group: i.group })) });
    return [later, part, P('811')].map((place, i) => ({id:'move-'+i, action:'moved', who:'you', place, when:3-i}));
  });
  try {
    const item = thing(page, part);
    await item.waitFor({state:'attached'});
    await settle(page);
    const at = await item.evaluate(el => [el.offsetLeft, el.offsetTop]);
    const shifted = thing(page, later);
    const foot = shifted.locator('.glance-foot');
    await foot.locator('[data-picture="cues-window.png"] img').evaluate(img => img.decode());
    await foot.getByRole('img', { name: 'Unavailable picture: ' + GONE_FILE.split('/').pop(), includeHidden: true }).waitFor({ state: 'attached' });
    assert.equal(await foot.locator('[data-picture="docs/cues.md"] img').count(), 0, 'a Markdown pin never creates an image');
    assert.deepEqual(await page.locator('.part-card img').evaluateAll(imgs =>
      imgs.filter(i => i.complete && !i.naturalWidth).map(i => i.alt)), [], 'a part card has a broken image');
    const from = await shifted.evaluate(el => [el.offsetLeft, el.offsetTop]);
    assert.notDeepEqual(from, [295, 1200], 'only the later of two overlapping cards yields');
    const card = shifted.getByRole('group', {name:'Appendices', exact:true});
    await card.press('Space');
    await card.press('ArrowRight');
    await waitFor(() => calls.board.length, 'the nudge reaches the service');
    const placed = calls.board.at(-1).put.find(i => i.key === later);
    assert.deepEqual([placed.x, placed.y], [from[0]+1, from[1]], 'the nudge starts from the displayed place');
    await require('./part-list.cjs').chooseView(page, 'List');
    const row = page.locator('[data-outline=part][data-key="'+part+'"]');
    await row.press('ArrowRight');
    assert.deepEqual({at, opened: await row.getAttribute('aria-expanded')}, {at:[290,1200],opened:'true'});
    const contents = page.locator('[data-outline-content="'+part+'"]');
    await contents.locator('.section-toggle').click();
    await contents.locator('[data-element="'+P('812')+'"] .plan-line').waitFor();
  } finally { await page.context().close(); }
}

async function narrow(browser, url) {
  const { page } = await start(browser, url, { width: 560, height: 900 });
  await page.locator('.project-board').waitFor();
  await settle(page);
  await openPart(page, TIMER, 10);
  const z = await scale(page);
  const port = await rect(page.locator('.project-board'));
  assert.equal(z, 1, 'the canvas did not open at 100 % beside a terminal: ' + z);
  const caption = await rect(page.locator('.canvas-caption'));
  assert.ok(caption.x >= port.x && caption.y >= port.y, 'the caption is out of view');
  const first = await rect(thing(page, P('201')));
  assert.ok(first.x >= port.x && first.x + first.w <= port.x + port.w, 'the first board is cut by the pane');
  await shot(page, '9-narrow-560');
  step('at ' + Math.round(port.w) + ' px the canvas opens at ' + z.toFixed(2) + ' on its caption and first group');
  // Keyboard focus reaching a card outside the narrow port brings it into view by the camera, with port scroll at [0, 0].
  const farCard = thing(page, 'states/timer').locator('> .board-card');
  const beforeFar = await rect(farCard);
  assert.ok(beforeFar.y > port.y + port.h || beforeFar.x > port.x + port.w, 'states/timer starts outside the narrow port');
  await page.locator('.board-plane > [data-board-key="states/timer"] > .board-card').evaluate((el) => el.focus({ preventScroll: true }));
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await settle(page);
  const afterFar = await rect(farCard);
  const scroll = await page.locator('.project-board').evaluate((p) => [p.scrollLeft, p.scrollTop]);
  assert.deepEqual(scroll, [0, 0], 'the clipped board port never scrolled natively on keyboard focus');
  assert.ok(afterFar.x < port.x + port.w && afterFar.x + afterFar.w > port.x && afterFar.y < port.y + port.h && afterFar.y + afterFar.h > port.y,
    'keyboard focus brought the offscreen card into view by the camera: ' + JSON.stringify({ afterFar, port }));
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

(async () => {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  let browser;
  try {
    browser = await engine.launch();
    for (const run of [placedCardsAndFiles, readable, timer, core, narrow])
      await run(browser, server.url).catch(async (e) => {
        if (out) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(out, 'fail-' + run.name + '-' + name + '.png') }).catch(() => {});
        throw e;
      });
    console.log(name + ': the part canvas check passed.');
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
