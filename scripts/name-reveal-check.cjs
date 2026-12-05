// “A name shown whole”, in the built window. Where a task's name stands in the sidebar's narrow column (two lines at
// most) it is cut after its last whole word, then “…”; while the pointer rests on it or the keyboard is on it, the
// whole name shows in place, bright, on the surface rank, in its own column and inside the window, and nothing in the
// view moves or changes its box in any frame; with reduced motion at once. Where names stand in the unified List
// (steps of a part or parts in the project's List) they wrap whole in their column without cutting.
// node scripts/name-reveal-check.cjs [--webkit] [--pictures <dir>]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { finishMotion, nextFrames } = require('./certain.cjs');
const { outlinePlan } = require('./outline-fixture.cjs');

const name = engine.name();
const at = process.argv.indexOf('--pictures');
const out = at > 0 ? path.resolve(process.argv[at + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (words) => console.log(name + ': ' + words);
const LONG = 'Advance to the next rehearsal cue when the music reaches the last bar and the lights are ready';
const SHORT = 'Check the cues';
const steps = ['Choose a cue', LONG, 'Call the next cue', 'Ring the bell'];
const PARTS = { 'part/timer': 'Rehearsal timer that keeps the remaining scene time in view of the whole cast',
  'part/cues': 'Cue sheet in performance order with every lighting and sound cue',
  'part/clock': 'Stage clock for the crew on both sides of the stage, read from the network' };
const claude = { kind: 'agent', agent: 'claude' };
const entry = (key, nm, text, body) => ({ agreement: 'unagreed', element: { key, name: nm, text, body, pictures: [], author: claude } });

/** Wait until visible terminals have attached/replayed and every box inside `scope` stays still across frames. */
async function waitSettled(page, scope = '.win') {
  await page.waitForFunction(() => {
    const panes = [...document.querySelectorAll('.pane:not([hidden]) .term[data-id], .pane:not([hidden]) .term')];
    if (!panes.length) return true;
    const engines = window.__ws?.engines;
    if (!engines || !engines.size) return false;
    return [...engines.values()].every((e) => !e.opening);
  }, null, { timeout: 0 });
  await page.evaluate(() => document.fonts.ready);
  await finishMotion(page);
  await page.evaluate((root) => new Promise((resolve) => {
    const snap = () => [...document.querySelectorAll(root + ' *')].filter((e) => !e.closest('.name-reveal'))
      .map((e) => { const r = e.getBoundingClientRect(); return r.x + ',' + r.y + ',' + r.width + ',' + r.height; }).join(';');
    let prev = snap();
    const check = () => {
      const cur = snap();
      if (cur === prev) return resolve();
      prev = cur;
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }), scope);
}

/** The boxes of everything the view lays out across `act`, observed via ResizeObserver + MutationObserver + before/after snapshots: none may change. */
async function nothingMoves(page, act, what, scope = '.project-page') {
  await page.evaluate((root) => {
    const snap = () => [...document.querySelectorAll(root + ' *')].filter((e) => !e.closest('.name-reveal'))
      .map((e) => {
        const r = e.getBoundingClientRect();
        return { tag: e.tagName, cls: String(e.className?.baseVal ?? e.className ?? ''), box: r.x + ',' + r.y + ',' + r.width + ',' + r.height };
      });
    const first = snap();
    const firstKey = first.map((e) => e.box).join(';');
    let moved = 0, firstDiff = null;
    const check = () => {
      const cur = snap();
      if (cur.map((e) => e.box).join(';') !== firstKey) {
        moved++;
        if (!firstDiff) {
          if (cur.length !== first.length) firstDiff = { kind: 'count', was: first.length, now: cur.length };
          else {
            const diff = [];
            for (let i = 0; i < cur.length && diff.length < 3; i++) {
              if (cur[i].box !== first[i].box) diff.push({ tag: cur[i].tag, cls: cur[i].cls, was: first[i].box, now: cur[i].box });
            }
            firstDiff = { kind: 'box', diff };
          }
        }
      }
    };
    const host = document.querySelector(root) || document.body;
    const ro = new ResizeObserver(check);
    ro.observe(host);
    for (const el of host.querySelectorAll('*')) if (!el.closest('.name-reveal')) ro.observe(el);
    const mo = new MutationObserver(check);
    mo.observe(host, { childList: true, subtree: true, attributes: true });
    window.__nrWatch = { stop: () => { check(); ro.disconnect(); mo.disconnect(); return { moved, firstDiff }; } };
  }, scope);
  await act();
  await page.evaluate(() => document.fonts.ready);
  await finishMotion(page);
  await nextFrames(page, 2);
  const { moved, firstDiff } = await page.evaluate(() => window.__nrWatch.stop());
  assert.equal(moved, 0, what + ': something in the view moved or changed its box in ' + moved + ' observations' + (firstDiff ? ' ' + JSON.stringify(firstDiff) : ''));
}

/** The shown whole name: its words, its look, where its text starts and its box, and the pane's box. */
const revealed = (page, paneSelector = '.project-page') => page.evaluate((sel) => {
  const layer = document.querySelector('.name-reveal');
  if (!layer) return null;
  const look = getComputedStyle(layer), r = layer.getBoundingClientRect();
  const pane = (document.querySelector(sel) ?? document.documentElement).getBoundingClientRect();
  return { words: layer.textContent, color: look.color, ground: look.backgroundColor, shadow: look.boxShadow, opacity: look.opacity,
    textX: r.left + parseFloat(look.paddingLeft), textY: r.top + parseFloat(look.paddingTop), box: r.toJSON(), pane: pane.toJSON(), count: document.querySelectorAll('.name-reveal').length };
}, paneSelector);
const inside = (box, pane) => box.left >= pane.left - 0.5 && box.right <= pane.right + 0.5 && box.top >= pane.top - 0.5 && box.bottom <= pane.bottom + 0.5;

async function shot(page, label) {
  if (out) await page.screenshot({ path: path.join(out, name + '-' + label + '.png') });
}

/** A cut whole-word name in the sidebar (`data-reveal="down"`): cut after a whole word and revealed whole in its own column. */
async function reveal(browser, url, width, reduced) {
  const page = await visit(browser, url, 'startup', 'normal', (scene) => {
    const project = scene.id;
    const ours = scene.records.sessions.filter((s) => s.project_id === project && !s.local_server);
    for (const s of scene.records.sessions) {
      if (s.state === 'working') s.state = 'idle';
    }
    scene.records.questions = [];
    if (ours[0]) ours[0].name = LONG;
    if (ours[1]) ours[1].name = SHORT;
  });
  try {
    await page.setViewportSize({ width, height: 820 });
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    if (width < 800) {
      await page.locator('button[aria-label="Show sidebar"]').click();
      await page.locator('.side').waitFor();
    }
    const row = page.locator('.side .srow button.told:has(.task[data-full="' + LONG + '"])').first();
    await row.waitFor();
    await row.scrollIntoViewIfNeeded();
    await waitSettled(page, '.win');
    // The cut: at most two lines, after a whole word, then “…”, and nothing more cut by the browser.
    const cut = await row.locator('.task').evaluate((s, full) => {
      const text = s.textContent, kept = text.slice(0, -1), next = full.slice(kept.length);
      const lines = Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight));
      return { text, ok: text.endsWith('…') && full.startsWith(kept) && /^[,;:.]?\s/.test(next) && !/\s$/.test(kept), lines, fits: s.scrollWidth <= s.clientWidth + 0.5 };
    }, LONG);
    assert.ok(cut.ok, 'the long task name is not cut after a whole word: ' + cut.text);
    assert.ok(cut.lines >= 1 && cut.lines <= 2, 'the long task name takes ' + cut.lines + ' lines');
    assert.ok(cut.fits, 'the browser cuts the task name further: ' + cut.text);
    const shortRow = page.locator('.side .srow button.told:has(.task[data-full="' + SHORT + '"])').first();
    assert.equal(await shortRow.locator('.task').textContent(), SHORT, 'a short task name is cut');
    const taskBox = await row.locator('.task').boundingBox(), rowBox = await row.boundingBox();
    // The pointer rests on the row: the whole name, in place, in the task's own column.
    await nothingMoves(page, async () => {
      await page.mouse.move(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
      const first = await revealed(page, 'html');
      assert.ok(first && first.opacity === '1', 'the whole name does not show at once' + (reduced ? ' with reduced motion' : '') + ': ' + JSON.stringify(first));
    }, 'the pointer on a cut task name', '.win');
    const shown = await revealed(page, 'html');
    assert.equal(shown.words, LONG, 'the reveal does not show the whole name');
    assert.equal(shown.count, 1);
    assert.equal(shown.color, 'rgb(242, 242, 243)', 'the whole name is not in the bright tone');
    assert.ok(shown.ground !== 'rgba(0, 0, 0, 0)' && shown.shadow !== 'none', 'the whole name stands on no surface');
    assert.ok(Math.abs(shown.textX - taskBox.x) < 1 && Math.abs(shown.textY - taskBox.y) < 1, 'the whole name does not start where the cut one does: ' + JSON.stringify([shown.textX, shown.textY, taskBox.x, taskBox.y]));
    assert.ok(shown.box.right <= rowBox.x + rowBox.width + 1, 'the whole name leaves its column');
    assert.ok(inside(shown.box, shown.pane), 'the whole name leaves the window');
    await shot(page, width + '-task-pointer' + (reduced ? '-reduced' : ''));
    await nothingMoves(page, () => page.mouse.move(width - 2, 2), 'the pointer leaving', '.win');
    assert.equal(await revealed(page, 'html'), null, 'the whole name stays after the pointer left');
    // The keyboard on the row shows it too, and moving focus away takes it away.
    await nothingMoves(page, () => row.focus(), 'the keyboard on a cut task name', '.win');
    assert.equal((await revealed(page, 'html'))?.words, LONG, 'the keyboard on the row does not show the whole name');
    await shot(page, width + '-task-keyboard' + (reduced ? '-reduced' : ''));
    await shortRow.focus();
    assert.equal(await revealed(page, 'html'), null, 'the whole name stays after the keyboard left');
    // A task whose name fits shows nothing more.
    const shortBox = await shortRow.locator('.task').boundingBox();
    await page.mouse.move(shortBox.x + shortBox.width / 2, shortBox.y + shortBox.height / 2);
    assert.equal(await revealed(page, 'html'), null, 'a whole name is revealed again');
    step(width + (reduced ? ', reduced motion' : '') + ': a cut task name (“' + cut.text + '”) shows whole in its own column on pointer and keyboard, inside the window, and nothing moves');
  } finally {
    await page.close();
  }
}

/** A part's steps in its List view: all four stand in order, and a long step wraps whole without cutting. */
async function flow(browser, url, width) {
  const page = await visit(browser, url, 'part', 'normal', (scene) => {
    const items = scene.plan.items.filter((i) => i.element.body.kind !== 'step');
    steps.forEach((s, i) => items.push(entry('flow/timer/' + i, s, s + '.', { kind: 'step', part: 'part/timer' })));
    scene.plan.items = items;
  });
  try {
    await page.setViewportSize({ width, height: 820 });
    await require('./part-list.cjs')(page);
    const stepsRegion = page.getByRole('region', { name: 'Steps', exact: true });
    await stepsRegion.locator('.section-toggle').click();
    const rows = stepsRegion.locator('.list-entry-row');
    await rows.nth(3).waitFor();
    assert.deepEqual(await rows.locator('.sentence > span:first-child').allTextContents(), steps, 'all four steps stand in order under Steps');
    const longRow = stepsRegion.locator('[data-element="flow/timer/1"]');
    const el = longRow.locator('.sentence > span:first-child');
    const btn = longRow.locator('.plan-line');
    await longRow.scrollIntoViewIfNeeded();
    await waitSettled(page, '.project-page');
    const whole = async () => {
      assert.equal(await el.textContent(), LONG);
      assert.equal(await el.evaluate((e) => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1), true);
      assert.equal(await revealed(page), null);
    };
    await whole();
    await nothingMoves(page, () => el.hover(), 'the pointer on a wrapped step name');
    await whole();
    await nothingMoves(page, () => btn.focus(), 'the keyboard on a wrapped step name');
    await whole();
    step(width + ': four steps stand in order under Steps and a long step name remains whole at rest and under pointer and keyboard');
  } finally {
    await page.close();
  }
}

/** Long names in the List wrap in their column and keep their place. */
async function column(browser, url, width) {
  const page = await visit(browser, url, 'list', 'normal', (s) => {
    outlinePlan(s.plan);
    for (const i of s.plan.items) if (PARTS[i.element.key]) i.element.name = PARTS[i.element.key];
  });
  try {
    await page.setViewportSize({ width, height: 820 });
    await page.locator('.outline-points-row').waitFor();
    const names = Object.keys(PARTS).map((k) => page.locator('[data-outline=part][data-key="' + k + '"] .outline-name'));
    await waitSettled(page, '.project-page');
    for (const [i, el] of names.entries()) {
      const row = el.locator('..');
      await row.scrollIntoViewIfNeeded();
      const whole = async () => {
        assert.equal(await el.textContent(), Object.values(PARTS)[i]);
        assert.equal(await el.evaluate(e => e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1), true);
        assert.equal(await revealed(page), null);
      };
      await whole();
      await nothingMoves(page, () => el.hover(), 'the pointer on a wrapped name');
      await whole();
      await nothingMoves(page, () => row.focus(), 'the keyboard on a wrapped name');
      await whole();
    }
    step(width + ': long part names remain whole at rest and under the pointer and keyboard');
  } finally {
    await page.close();
  }
}

async function main() {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  let browser;
  try {
    browser = await engine.launch();
    for (const width of [1180, 720]) await reveal(browser, server.url, width, false);
    await reveal(browser, server.url, 1180, true);
    for (const width of [1180, 720]) await flow(browser, server.url, width);
    for (const width of [720, 1180]) await column(browser, server.url, width);
    step('the name reveal check passed.');
  } finally {
    await browser?.close();
    await server.close();
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
