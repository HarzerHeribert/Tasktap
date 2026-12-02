// “A name shown whole”, in the built window. Where names stand side by side (the steps of a flow in a part's List) a
// name too long for its card is cut after its last whole word, then “…”; where names stand under each other in a
// column (the parts in the List's table) the browser cuts them at the letter, so the column's edge stays even. Either
// way the whole name shows while the pointer rests on it or the keyboard is on it: in place, bright, on the surface
// rank, inside the pane, and nothing in the view moves or changes its box in any frame; with reduced motion at once.
// A flow's step shows its whole name in its own column, so the arrow and the next step's start stay in view.
// node scripts/name-reveal-check.cjs [--webkit] [--pictures <dir>]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { outlinePlan } = require('./outline-fixture.cjs');

const name = engine.name();
const at = process.argv.indexOf('--pictures');
const out = at > 0 ? path.resolve(process.argv[at + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
const LONG = 'Advance to the next rehearsal cue when the music reaches the last bar and the lights are ready';
const steps = ['Choose a cue', LONG, 'Call the next cue', 'Ring the bell'];
const PARTS = { 'part/timer': 'Rehearsal timer that keeps the remaining scene time in view of the whole cast',
  'part/cues': 'Cue sheet in performance order with every lighting and sound cue',
  'part/clock': 'Stage clock for the crew on both sides of the stage, read from the network' };
const claude = { kind: 'agent', agent: 'claude' };
const entry = (key, nm, text, body) => ({ agreement: 'unagreed', element: { key, name: nm, text, body, pictures: [], author: claude } });

/** The boxes of everything the view lays out, frame by frame while `act` runs: none may change. */
async function nothingMoves(page, act, what) {
  await page.evaluate(() => {
    const boxes = () => [...document.querySelectorAll('.project-page *')].filter((e) => !e.closest('.name-reveal'))
      .map((e) => { const r = e.getBoundingClientRect(); return r.x + ',' + r.y + ',' + r.width + ',' + r.height; }).join(';');
    const first = boxes();
    window.__moved = [];
    window.__watching = true;
    const frame = () => { if (!window.__watching) return; if (boxes() !== first) window.__moved.push(performance.now()); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  });
  await act();
  await page.waitForTimeout(400);
  const moved = await page.evaluate(() => { window.__watching = false; return window.__moved.length; });
  assert.equal(moved, 0, what + ': something in the view moved or changed its box in ' + moved + ' frames');
}

/** The shown whole name: its words, its look, where its text starts and its box, and the pane's box. */
const revealed = (page) => page.evaluate(() => {
  const layer = document.querySelector('.name-reveal');
  if (!layer) return null;
  const look = getComputedStyle(layer), r = layer.getBoundingClientRect(), pane = document.querySelector('.project-page').getBoundingClientRect();
  return { words: layer.textContent, color: look.color, ground: look.backgroundColor, shadow: look.boxShadow, opacity: look.opacity,
    textX: r.left + parseFloat(look.paddingLeft), textY: r.top + parseFloat(look.paddingTop), box: r.toJSON(), pane: pane.toJSON(), count: document.querySelectorAll('.name-reveal').length };
});
const inside = (box, pane) => box.left >= pane.left - 0.5 && box.right <= pane.right + 0.5 && box.top >= pane.top - 0.5 && box.bottom <= pane.bottom + 0.5;

async function shot(page, label) {
  if (out) await page.screenshot({ path: path.join(out, name + '-' + label + '.png') });
}

/** A flow's steps in a part's List: the long name is cut after a whole word and reveals whole in its own column. */
async function flow(browser, url, width, reduced) {
  const page = await visit(browser, url, 'part', 'normal', (scene) => {
    const items = scene.plan.items.filter((i) => i.element.body.kind !== 'step');
    steps.forEach((s, i) => items.push(entry('flow/timer/' + i, s, s + '.', { kind: 'step', part: 'part/timer' })));
    scene.plan.items = items;
  });
  try {
    await page.setViewportSize({ width, height: 820 });
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    const flowRegion = page.getByRole('region', { name: 'Flow', exact: true }), nodes = flowRegion.locator('.flow-node');
    await nodes.nth(3).waitFor();
    const card = flowRegion.locator('[data-step="flow/timer/1"]');
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    // The cut: one line, after a whole word, then “…”, and nothing more cut by the browser.
    const cut = await card.locator('strong').evaluate((s, full) => {
      const text = s.textContent, kept = text.slice(0, -1), next = full.slice(kept.length);
      const lines = Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight));
      return { text, ok: text.endsWith('…') && full.startsWith(kept) && /^[,;:.]?\s/.test(next) && !/\s$/.test(kept), lines, fits: s.scrollWidth <= s.clientWidth };
    }, LONG);
    assert.ok(cut.ok, 'the long step is not cut after a whole word: ' + cut.text);
    assert.equal(cut.lines, 1, 'the long step takes ' + cut.lines + ' lines');
    assert.ok(cut.fits, 'the browser cuts the step further: ' + cut.text);
    const short = await nodes.nth(0).locator('strong').textContent();
    assert.equal(short, steps[0], 'a short step is cut');
    const strong = await card.locator('strong').boundingBox(), cardBox = await card.boundingBox();
    // The pointer rests on the step: the whole name, in place, in the step's own column.
    await nothingMoves(page, async () => {
      await page.mouse.move(cardBox.x + cardBox.width / 2, cardBox.y + cardBox.height / 2);
      const first = await revealed(page);
      assert.ok(first && first.opacity === '1', 'the whole name does not show at once' + (reduced ? ' with reduced motion' : '') + ': ' + JSON.stringify(first));
    }, 'the pointer on a step');
    const shown = await revealed(page);
    assert.equal(shown.words, LONG, 'the reveal does not show the whole name');
    assert.equal(shown.count, 1);
    assert.equal(shown.color, 'rgb(242, 242, 243)', 'the whole name is not in the bright tone');
    assert.ok(shown.ground !== 'rgba(0, 0, 0, 0)' && shown.shadow !== 'none', 'the whole name stands on no surface');
    assert.ok(Math.abs(shown.textX - strong.x) < 1 && Math.abs(shown.textY - strong.y) < 1, 'the whole name does not start where the cut one does: ' + JSON.stringify([shown.textX, shown.textY, strong.x, strong.y]));
    assert.ok(shown.box.right <= cardBox.x + cardBox.width + 0.5, 'the whole name covers the arrow to the next step');
    assert.ok(inside(shown.box, shown.pane), 'the whole name leaves the pane');
    await shot(page, width + '-step-pointer' + (reduced ? '-reduced' : ''));
    await nothingMoves(page, () => page.mouse.move(2, 2), 'the pointer leaving');
    assert.equal(await revealed(page), null, 'the whole name stays after the pointer left');
    // The keyboard on the step shows it too, and going on to the next step takes it away.
    await nothingMoves(page, () => card.focus(), 'the keyboard on a step');
    assert.equal((await revealed(page))?.words, LONG, 'the keyboard on the step does not show the whole name');
    await shot(page, width + '-step-keyboard' + (reduced ? '-reduced' : ''));
    await page.keyboard.press('ArrowRight');
    assert.equal(await revealed(page), null, 'the whole name stays after the keyboard left');
    await page.mouse.move(2, 2);
    // A step whose name fits shows nothing more.
    const fitBox = await nodes.nth(2).boundingBox();
    await page.mouse.move(fitBox.x + fitBox.width / 2, fitBox.y + fitBox.height / 2);
    assert.equal(await revealed(page), null, 'a whole name is revealed again');
    step(width + (reduced ? ', reduced motion' : '') + ': a step\'s long name is cut after a whole word (“' + cut.text + '”), shows whole in its own column on pointer and keyboard, inside the pane, and nothing moves');
  } finally {
    await page.close();
  }
}

/** The parts in the List's table: cut at the letter with an even edge, revealed whole to the right. */
async function column(browser, url, width) {
  const page = await visit(browser, url, 'list', 'normal', (s) => {
    outlinePlan(s.plan);
    for (const i of s.plan.items) if (PARTS[i.element.key]) i.element.name = PARTS[i.element.key];
  });
  try {
    await page.setViewportSize({ width, height: 820 });
    await page.locator('.outline-points-row').waitFor();
    const names = Object.keys(PARTS).map((k) => page.locator('[data-outline=part][data-key="' + k + '"] .outline-name'));
    await page.waitForTimeout(200);
    // The browser's own cut at the letter: the whole words stay in the page, the edge is the column's.
    const cells = await Promise.all(names.map((n) => n.evaluate((e) => ({ text: e.textContent, cut: e.scrollWidth > e.clientWidth, overflow: getComputedStyle(e).textOverflow, right: e.getBoundingClientRect().right }))));
    cells.forEach((c, i) => {
      assert.equal(c.text, Object.values(PARTS)[i], 'a part\'s name was changed in the page');
      assert.ok(c.cut && c.overflow === 'ellipsis', 'a long part name is not cut by the browser: ' + JSON.stringify(c));
    });
    const edges = cells.map((c) => c.right);
    assert.ok(Math.max(...edges) - Math.min(...edges) < 1, 'the column\'s cut names end at different edges: ' + edges);
    // Where the ink of each cut name ends, read from the window's own picture of the column.
    const boxes = await Promise.all(names.map((n) => n.boundingBox()));
    const clip = { x: Math.floor(Math.min(...boxes.map((b) => b.x))), y: Math.floor(Math.min(...boxes.map((b) => b.y))) };
    clip.width = Math.ceil(Math.max(...boxes.map((b) => b.x + b.width))) - clip.x + 2;
    clip.height = Math.ceil(Math.max(...boxes.map((b) => b.y + b.height))) - clip.y + 2;
    const png = (await page.screenshot({ clip, scale: 'css' })).toString('base64');
    const ends = await page.evaluate(async ({ png, rows, clip }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + png;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      return rows.map((r) => {
        let last = -1;
        for (let y = Math.round(r.y - clip.y); y < Math.round(r.y - clip.y + r.height); y++)
          for (let x = 0; x < c.width; x++) { const k = (y * c.width + x) * 4; if (d[k] + d[k + 1] + d[k + 2] > 360) last = Math.max(last, x); }
        return clip.x + last + 1;
      });
    }, { png, rows: boxes, clip });
    const glyph = await names[0].evaluate((e) => { const c = document.createElement('canvas').getContext('2d'); const s = getComputedStyle(e); c.font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily; return c.measureText('W').width; });
    ends.forEach((x) => assert.ok(edges[0] - x < glyph && x <= edges[0] + 0.5, 'a cut name ends ' + (edges[0] - x).toFixed(1) + ' px before the column\'s edge, more than a letter'));
    const spread = Math.max(...ends) - Math.min(...ends);
    // The pointer on a cut name shows it whole, running on to the right inside the pane.
    const first = names[0], firstBox = boxes[0];
    await nothingMoves(page, async () => {
      await first.hover();
      const now = await revealed(page);
      assert.ok(now && now.opacity === '1', 'the whole part name does not show at once');
    }, 'the pointer on a part\'s name');
    const shown = await revealed(page);
    assert.equal(shown.words, Object.values(PARTS)[0]);
    assert.ok(Math.abs(shown.textX - firstBox.x) < 1 && Math.abs(shown.textY - firstBox.y) < 1, 'the whole part name does not start where the cut one does');
    assert.ok(inside(shown.box, shown.pane), 'the whole part name leaves the pane');
    assert.equal(shown.color, 'rgb(242, 242, 243)');
    await shot(page, width + '-column-pointer');
    await nothingMoves(page, () => page.mouse.move(2, 2), 'the pointer leaving a part\'s name');
    assert.equal(await revealed(page), null);
    // The keyboard on a part's row shows its name whole.
    await nothingMoves(page, () => page.locator('[data-outline=part][data-key="part/clock"]').focus(), 'the keyboard on a part\'s row');
    assert.equal((await revealed(page))?.words, PARTS['part/clock'], 'the keyboard on a part\'s row does not show its whole name');
    await shot(page, width + '-column-keyboard');
    await page.locator('[data-outline=part][data-key="part/clock"]').evaluate((e) => e.blur());
    assert.equal(await revealed(page), null, 'the whole part name stays after the keyboard left');
    step(width + ': three cut part names end at the column\'s edge within ' + (Math.max(...edges) - Math.min(...edges)).toFixed(1) + ' px, their letters within ' + spread.toFixed(1) +
      ' px of each other (the browser\'s ellipsis, at the letter), and show whole to the right on pointer and keyboard, inside the pane, moving nothing');
  } finally {
    await page.close();
  }
}

async function main() {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  let browser;
  try {
    browser = await engine.launch();
    for (const width of [1180, 720]) await flow(browser, server.url, width, false);
    await flow(browser, server.url, 1180, true);
    for (const width of [720, 1180]) await column(browser, server.url, width);
    step('the name reveal check passed.');
  } finally {
    await browser?.close();
    await server.close();
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
