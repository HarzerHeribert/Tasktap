// “Board order”, Outline (D5): drive the List as the project's outline in the built window, then its way to the
// board and back. Pass a directory to keep the photographs for scripts/outline-sheets.cjs; --webkit runs WebKit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { outlinePlan, outlinePoint } = require('./outline-fixture.cjs');
const { duration, nextFrames, recordTiming, waitPlaneSettled } = require('./certain.cjs');

const out = process.argv.slice(2).find((a) => !a.startsWith('--'));
const name = engine.name();
const KINDS = ['Steps 4', 'States 2', 'Screen drawings 1', 'Decisions 3', 'Packages 1', 'Open points 3', 'Questions 2', 'Notes 2', 'Pictures 2'];
const gap = 'challenge/' + outlinePoint(1), cueNote = 'pin/0193a4b2-7c00-7000-8000-000000000104';
const breathing = (s) => { s.records.prefs = [...(s.records.prefs ?? []).filter((p) => p.id !== 'motion_ambient'), { id: 'motion_ambient', value: 'breathing', rev: 1 }]; };

/** What has the keyboard: a part row's key, an entry's key, a kind row's name. */
const focused = (page) => page.evaluate(() => {
  const a = document.activeElement;
  return a?.dataset.key ?? (a?.matches('.section-toggle') ? a.closest('.part-section').getAttribute('aria-label') : a?.closest('[data-element]')?.dataset.element) ?? a?.tagName;
});
/** Every sentence and name in the opened rows shows whole: nothing runs out of its box or the pane. */
async function nothingCut(page) {
  const cut = await page.locator('.part-list').evaluate((list) => {
    const edge = list.getBoundingClientRect().right + 0.5;
    return [...list.querySelectorAll('.outline-body .sentence, .outline-body .section-toggle > .section-label, .outline-group-name, .entry-detail .entry-text, .row-keys .btn, .row-end-key .craft-key, .point-ev > p, .point-todo > p, .package-outcome, .craft-fact > p, .craft-statement')]
      .filter((e) => e.getClientRects().length && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > edge))
      .map((e) => e.textContent);
  });
  assert.deepEqual(cut, [], 'Cut or overflowing words in the outline');
}
/** One column for marks and one for text: the left edges of a set of boxes agree within a pixel. */
async function aligned(locator, label) {
  const lefts = await locator.evaluateAll((es) => es.map((e) => e.getBoundingClientRect().left));
  assert.ok(lefts.length > 0, label + ': nothing to measure');
  assert.ok(Math.max(...lefts) - Math.min(...lefts) < 1, label + ' start at ' + lefts.join(', '));
  return lefts[0];
}
/** A token like a path or a file:line reference stays on one line inside its text when the line has room for it. */
async function whole(locator, token) {
  const lines = await locator.evaluate((el, token) => {
    // The token's letters may stand in several text nodes (a path breaks only after its slashes); count the lines they stand on.
    const texts = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node);
    const at = texts.map((n) => n.textContent).join('').indexOf(token);
    if (at < 0) return { lines: 0, room: true };
    const locate = (offset) => {
      let pos = 0;
      for (const n of texts) {
        if (offset <= pos + n.length) return [n, offset - pos];
        pos += n.length;
      }
    };
    const range = document.createRange();
    range.setStart(...locate(at)); range.setEnd(...locate(at + token.length));
    const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top).sort((a, b) => a - b);
    // A path or address longer than its whole line may break (after a slash or a dash); one that fits must not.
    const ruler = document.createElement('span');
    ruler.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
    ruler.textContent = range.startContainer.parentElement.closest('.entry-token')?.textContent ?? token;
    const holder = range.startContainer.parentElement;
    holder.append(ruler);
    const width = ruler.getBoundingClientRect().width;
    ruler.remove();
    const line = holder.closest('.entry-item > :last-child, .entry-text, .entry-words') ?? el;
    return { lines: tops.filter((top, i) => i === 0 || top - tops[i - 1] > 4).length, room: width <= line.getBoundingClientRect().width };
  }, token);
  assert.ok(lines.lines === 1 || (lines.lines > 1 && !lines.room), token + ' breaks across lines although its line has room for it');
}

/** Fault of 1 December 2026 (the real project): Show on board framed a wide area with its target small at its middle.
 *  The camera ends with the target's card (and its docked rows) at the reading zoom, or the zoom that fits it, in the
 *  middle of the board's free room: clear of the tool tray at its left and the task field at its foot. */
async function framedAtMiddle(page, key) {
  await waitPlaneSettled(page);
  const f = await page.evaluate((key) => {
    const box = (e) => e && e.getBoundingClientRect().toJSON();
    const port = document.querySelector('.project-board');
    return { port: box(port), tray: box(port.parentElement.querySelector('.tool-tray')), path: box(document.querySelector('.project-page > .path-heading')), task: box(document.querySelector('.project-composer')),
      card: box(document.querySelector('.board-plane > [data-board-key="' + key + '"]')), zoom: Number(document.querySelector('.board-plane').dataset.zoom) };
  }, key);
  const meets = (a, b) => b && b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const room = { left: f.port.left, top: f.port.top, right: f.port.right, bottom: f.port.bottom };
  if (meets(f.port, f.tray) && f.tray.left < f.port.left + f.port.width / 2) room.left = f.tray.right + 8;
  if (meets(f.port, f.path)) room.top = f.path.bottom + 8;
  if (meets(f.port, f.task)) room.bottom = f.task.top - 8;
  const fit = Math.min(1.5, (room.right - room.left - 48) / (f.card.width / f.zoom), (room.bottom - room.top - 48) / (f.card.height / f.zoom));
  assert.ok(Math.abs(f.zoom - fit) < 0.01, 'The camera frames ' + key + ' at the reading zoom or the zoom that fits it: ' + f.zoom + ' for ' + fit);
  const mid = (a, b) => (a + b) / 2;
  assert.ok(Math.abs(mid(f.card.left, f.card.right) - mid(room.left, room.right)) < 1.5 && Math.abs(mid(f.card.top, f.card.bottom) - mid(room.top, room.bottom)) < 1.5,
    key + ' stands in the middle of the free room: ' + JSON.stringify({ card: f.card, room }));
  assert.ok(f.card.left >= room.left - 0.5 && f.card.right <= room.right + 0.5 && f.card.top >= room.top - 0.5 && f.card.bottom <= room.bottom + 0.5 &&
    !meets(f.card, f.tray) && !meets(f.card, f.task), key + ' stands clear of the tool tray and the task field');
}
/** Observe the selected name and surface by event as the camera reaches it (no fixed wall window). */
const arrivalWatch = (page, selector) => page.evaluate((selector) => new Promise((done) => {
  const seen = { start: null, arrival: null, measuredMs: 0 };
  let startAt = 0;
  const probe = document.createElement('i');
  probe.style.color = 'var(--craft-active)';
  document.body.append(probe);
  const ice = getComputedStyle(probe).color;
  probe.remove();
  const state = () => {
    const el = document.querySelector(selector), name = el?.querySelector('.glance-name, .canvas-name-row > strong, .entry-sentence');
    const surface = el?.querySelector('.canvas-board-frame') ?? el?.querySelector(':scope > .entry-open') ?? el?.querySelector(':scope > :is(.board-card, .dock-entry)');
    const shadow = surface && getComputedStyle(surface).boxShadow;
    const glow = shadow?.includes('rgba(169, 192, 223, 0.3) 0px 0px 34px -2px');
    const light = el?.querySelector(':scope > :is(.board-card,.dock-entry) > .craft-light');
    return [name && getComputedStyle(name).color === ice ? 'ice' : 'plain', glow ? 'glow' : 'bare',
      light && getComputedStyle(light, '::before').animationName !== 'none' ? 'moving' : 'still'].join(' ');
  };
  let finished = false;
  const finish = async () => {
    if (finished) return;
    finished = true;
    obs.disconnect();
    const el = document.querySelector(selector);
    if (el) {
      const anims = el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations !== Infinity);
      if (anims.length) await Promise.allSettled(anims.map((a) => a.finished));
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    seen.arrival = state();
    seen.measuredMs = startAt ? performance.now() - startAt : 0;
    done(seen);
  };
  const check = () => {
    const port = document.querySelector('.project-board');
    if (seen.start === null && port?.hasAttribute('data-travel')) { seen.start = state(); startAt = performance.now(); }
    if (seen.start === null && port && document.querySelector(selector)?.matches('.selected')) { seen.start = 'jump'; startAt = performance.now(); }
    if (seen.start !== null && !port?.hasAttribute('data-travel')) void finish();
  };
  const obs = new MutationObserver(check);
  obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-travel', 'class', 'data-ring'] });
  check();
}), selector);

/** Observe `row` and `key` via MutationObserver + ResizeObserver from while `.way-back` stands until it goes (no 8 s timeout). */
const wayBackGoes = async (page, foot, row, key) => {
  const offerMs = await duration(page, '--t-offer');
  const res = await page.evaluate(([foot, row, key]) => new Promise((done) => {
    const pane = document.querySelector('.project-page');
    pane.scrollTop = pane.scrollHeight;
    const box = (e) => e && (({ x, y, width, height }) => ({ x, y, width, height }))(e.getBoundingClientRect());
    const frames = [], t0 = performance.now();
    const sample = () => {
      const at = [...document.querySelectorAll(row)].at(-1);
      frames.push({ row: box(at), key: key ? box(at?.querySelector(key)) : null, top: pane.scrollTop, stands: !!document.querySelector(foot + ' .way-back') });
      return frames[frames.length - 1];
    };
    sample();
    const check = () => {
      const f = sample();
      if (!f.stands) {
        obs.disconnect(); ro.disconnect();
        const endAt = performance.now();
        requestAnimationFrame(() => requestAnimationFrame(() => { sample(); done({ frames, measuredMs: endAt - t0 }); }));
      }
    };
    const obs = new MutationObserver(check);
    obs.observe(pane, { childList: true, subtree: true });
    const ro = new ResizeObserver(sample);
    ro.observe(pane);
  }), [foot, row, key]);
  recordTiming({ check: 'outline', engine: name, movement: 'way-back clears (' + foot + ')', states: [{ state: 'stands', t: 0 }, { state: 'gone', t: res.measuredMs }], measuredMs: res.measuredMs, declaredMs: offerMs, formula: '--t-offer' });
  return res.frames;
};
/** While the way back goes no row moves, and a row's key stays inside the row as it stood. */
function restsWhileWayBackGoes(frames, view) {
  assert.ok(frames[0].stands && frames[0].top > 0 && !frames.at(-1).stands, 'The way back stands while the ' + view + ' rests at its end, and goes');
  const rest = frames[0].row, same = (b) => JSON.stringify(b) === JSON.stringify(rest);
  assert.deepEqual(frames.map((f) => f.row).filter((b) => !same(b)), [], 'The way back going moves no row of the ' + view + ' from ' + JSON.stringify(rest));
  const inside = (k) => k && k.x + k.width <= rest.x + rest.width + 0.5 && k.y >= rest.y && k.y + k.height <= rest.y + rest.height;
  if (frames[0].key !== null) assert.deepEqual(frames.map((f) => f.key).filter((k) => !inside(k)), [], 'The key stays inside its row while the way back goes: ' + JSON.stringify(rest));
}

async function check(browser, url, width) {
  const page = await visit(browser, url, 'list', 'normal', (s) => {
    outlinePlan(s.plan);
    s.plan.board.push({ key: 'pin/0193a4b2-7c00-7000-8000-000000000105', x: 260, y: 760, part: 'part/timer',
      pin: { agent: 'codex', author: { kind: 'agent', agent: 'codex' }, says: 'Timer face at one minute left', body: { kind: 'picture', file: 'timer.svg' } } });
  });
  const shot = async (state) => {
    if (!out) return;
    const base = path.join(out, name + '-' + width + '-' + state);
    await page.screenshot({ path: base + '.png', scale: 'css', animations: 'disabled', caret: 'initial' });
  };
  try {
    page.setDefaultTimeout(5000);
    await page.setViewportSize({ width, height: 820 });
    const part = (key) => page.locator('[data-outline=part][data-key="' + key + '"]');
    const chooseView = (name) => require('./part-list.cjs').chooseView(page, name);
    const backToList = async () => {
      await page.locator('.path-up').click();
      await chooseView('List');
    };
    const content = (key) => page.locator('[data-outline-content="' + key + '"]');
    const kind = (key, label) => content(key).locator('.part-section[aria-label="' + label + '"]');
    const entry = (key) => page.locator('[data-element="' + key + '"]');
    const press = async (key, then) => { await page.keyboard.press(key); if (then) assert.equal(await focused(page), then, key + ' moves to ' + then); };

    const backlogHead = page.locator('.outline-points-row');
    await backlogHead.waitFor();
    assert.deepEqual(await page.locator('.list-table').evaluateAll(t => t.map(x => x.getAttribute('aria-label'))), ['Open points', 'Parts']);
    assert.deepEqual(await page.locator('.list-count').allTextContents(), ['4', '4']);
    assert.deepEqual(await page.locator('tr.outline-row .outline-name').allTextContents(), ['Cue sheet', 'Export', 'Rehearsal timer', 'Stage clock']);
    assert.equal(await part('part/export').getAttribute('aria-expanded'), null, 'A part without entries offers no disclosure');
    assert.equal(await page.locator('tr.outline-open').count(), 0);
    const nameX = await aligned(page.locator('tr.outline-row .outline-name'), 'Part names');
    const holdsX = await aligned(page.locator('.holds, .point-part, .list-head > :last-child'), 'Column headings and facts');
    assert.ok(holdsX > nameX);
    const fresh = await page.locator('.list-new').allTextContents();
    assert.deepEqual(fresh.filter(s => !/^\d+ new$/.test(s)), []);
    assert.equal(await page.locator('.row-end-key').count(), 0, 'A row offers its key before it is selected');
    await backlogHead.getByRole('button').click();
    await content('open-points').waitFor({state:'detached'});
    await shot('closed');

    // A part opens in place to its kinds in the part view's order, each a closed counted row under the part's name.
    await part('part/timer').focus();
    await press('ArrowRight', 'part/timer');
    const toggles = content('part/timer').locator('.section-toggle');
    assert.deepEqual(await toggles.evaluateAll((es) => es.map((e) => e.closest('.part-section').getAttribute('aria-label') + ' ' + e.querySelector('.section-count').textContent)), KINDS);
    assert.deepEqual([...new Set(await toggles.evaluateAll((es) => es.map((e) => e.getAttribute('aria-expanded'))))], ['false']);
    // WebKit 26.4 intermittently caches false negatives for SelectorQuery :has() calls; check the exact same structure directly.
    assert.equal(await toggles.evaluateAll(heads => heads.every(head =>
      head.children.length === 3 &&
      head.firstElementChild.matches('.outline-chevron') &&
      !!head.firstElementChild.querySelector('.section-chevron') &&
      head.lastElementChild.matches('.section-label') &&
      !!head.lastElementChild.querySelector('.section-count'))), true);
    assert.ok(Math.abs(await aligned(toggles.locator(':scope > :nth-child(2)'), 'Kind glyphs') - nameX) < 1, 'Kind glyphs stand under the part name');
    await nothingCut(page);
    await shot('part');

    // The keyboard walks the visible rows and opens, closes and leaves them without losing its place.
    await press('ArrowDown', 'Steps');
    await press('ArrowRight', 'Steps');
    assert.equal(await kind('part/timer', 'Steps').locator('.section-toggle').getAttribute('aria-expanded'), 'true');
    await press('ArrowRight', 'flow/timer/start');
    for (const key of ['flow/timer/count', 'flow/timer/warn', 'flow/timer/end', 'States']) await press('ArrowDown', key);
    await press('ArrowUp', 'flow/timer/end');
    await press('ArrowLeft', 'Steps');
    await press('ArrowDown', 'flow/timer/start');
    await press('Escape', 'Steps');
    assert.equal(await kind('part/timer', 'Steps').locator('.plan-line').count(), 0, 'Escape closes the innermost open row');
    await press('Escape', 'part/timer');
    assert.equal(await content('part/timer').count(), 0, 'Escape on a closed kind closes its part');
    await press('ArrowUp', 'part/export');
    await press('ArrowDown', 'part/timer');
    await press('ArrowRight', 'part/timer');
    await press('ArrowDown', 'Steps');
    await press('ArrowLeft', 'part/timer');
    await press('ArrowLeft', 'part/timer');
    assert.equal(await content('part/timer').count(), 0, 'Left closes an open part');
    await press('ArrowRight', 'part/timer');

    // Between two parts stands one hairline: the part's own bottom hairline, never doubled by the last group row.
    const closedLines = await content('part/timer').evaluate((wrap) => {
      const body = wrap.querySelector('.outline-body');
      const heads = [...wrap.querySelectorAll('.list-entries > .part-section > .part-tool-heading')];
      return {
        body: getComputedStyle(body).borderBottomWidth,
        earlier: heads.slice(0, -1).map((h) => getComputedStyle(h).borderBottomWidth),
        last: getComputedStyle(heads.at(-1)).borderBottomWidth,
      };
    });
    assert.equal(closedLines.body, '1px', 'Opened part keeps its bottom hairline');
    assert.ok(closedLines.earlier.every((w) => w === '1px'), 'Earlier group rows keep their hairlines');
    assert.equal(closedLines.last, '0px', 'Last closed group row drops its hairline so two lines never stand between parts');

    // Opened kinds use the unified row and tile form: plain groups omit the leading sign cell and align under the group heading;
    // media groups keep their leading 76 px cell in the narrow form and lay out as tiles when wide; maker and day columns stay fixed.
    for (const label of ['Decisions', 'Open points', 'Notes', 'Pictures']) await kind('part/timer', label).locator('.section-toggle').click();
    assert.equal(await focused(page), 'Pictures', 'A pressed kind row keeps the keyboard');
    const lines = content('part/timer').locator('.plan-line');
    assert.equal(await lines.count(), 3 + 3 + 2 + 2);
    const openLastLines = await content('part/timer').evaluate((wrap) => {
      const lastSection = wrap.querySelector('.list-entries > .part-section:last-child');
      const head = lastSection.querySelector(':scope > .part-tool-heading');
      const lastRow = lastSection.querySelector('.entry-list > :last-child');
      return {
        head: getComputedStyle(head).borderBottomWidth,
        lastRow: getComputedStyle(lastRow).borderBottomWidth,
      };
    });
    assert.equal(openLastLines.head, '1px', 'An opened last group keeps the hairline below its heading');
    assert.equal(openLastLines.lastRow, '0px', 'The last entry of an opened group drops its hairline so it does not double the part line');
    const picEntries = kind('part/timer', 'Pictures').locator('.list-entry-line');
    await page.waitForFunction(() => {
      const imgs = [...document.querySelectorAll('[data-outline-content="part/timer"] .entry-cell-media img')];
      return imgs.length === 2 && imgs.every((i) => i.complete && i.naturalWidth > 0);
    });
    assert.equal(await picEntries.locator('.entry-cell-media').count(), 2, 'Picture cells exist');
    assert.deepEqual(await picEntries.locator('.sentence').allTextContents(), ['Timer face at full size', 'Timer face at one minute left']);
    const picBoxes = await picEntries.evaluateAll((es) => es.map((e) => e.getBoundingClientRect().toJSON()));
    const wide = await content('part/timer').locator('.list-entries').evaluate((el) => el.clientWidth >= 700);
    if (wide) {
      assert.ok(Math.abs(picBoxes[0].y - picBoxes[1].y) < 1, 'Wide picture tiles share one top edge: ' + JSON.stringify(picBoxes));
      assert.ok(Math.abs(picBoxes[0].width - picBoxes[1].width) < 1, 'Wide picture tiles share one width: ' + JSON.stringify(picBoxes));
      assert.ok(picBoxes[1].x > picBoxes[0].x + picBoxes[0].width, 'Wide picture tiles stand side by side');
      await picEntries.first().focus();
      await press('ArrowRight', 'pin/0193a4b2-7c00-7000-8000-000000000105');
      await press('ArrowLeft', 'pin/0193a4b2-7c00-7000-8000-000000000103');
    } else {
      assert.ok(picBoxes[1].y >= picBoxes[0].y + picBoxes[0].height - 1, 'Narrow picture entries stack as rows: ' + JSON.stringify(picBoxes));
      assert.ok(Math.abs(picBoxes[0].x - picBoxes[1].x) < 1, 'Narrow picture rows share one left edge');
      await aligned(picEntries.locator('> .entry-cell'), 'Picture leading cells');
      await aligned(picEntries.locator('> .sentence'), 'Picture row sentences');
    }
    const plainRows = content('part/timer').locator('.entry-list-plain .list-entry-line');
    assert.equal(await plainRows.count(), 3 + 3 + 2);
    assert.equal(await plainRows.locator('> .entry-cell').count(), 0, 'Plain groups carry no leading sign cell');
    const headingX = await aligned(content('part/timer').locator('.section-toggle > .section-label'), 'Group headings');
    const sentenceX = await aligned(plainRows.locator('> .sentence'), 'Plain entry sentences');
    assert.ok(Math.abs(sentenceX - headingX) < 1, 'Plain row sentences start under the group name: ' + sentenceX + ' vs ' + headingX);
    assert.equal(await plainRows.first().locator('> .sentence').evaluate((e) => getComputedStyle(e).maxWidth !== 'none'), true, 'Plain row sentences cap their measure');
    if (wide) {
      await aligned(plainRows.locator('> .entry-maker'), 'Maker columns');
      if (await plainRows.locator('> .entry-day:visible').count()) await aligned(plainRows.locator('> .entry-day:visible'), 'Day columns');
    } else {
      // Narrow container (< 700 px): sentence gets full width beside its picture (or plain inset), maker and day sit
      // together on one quiet line under the sentence, and a selected entry's key lines up with the sentence's left edge.
      const narrowCheck = await lines.evaluateAll((els) => els.map((line) => {
        const lr = line.getBoundingClientRect();
        const s = line.querySelector(':scope > .sentence').getBoundingClientRect();
        const m = line.querySelector(':scope > .entry-maker').getBoundingClientRect();
        const d = line.querySelector(':scope > .entry-day').getBoundingClientRect();
        const cell = line.querySelector(':scope > .entry-cell')?.getBoundingClientRect();
        return {
          sentenceFull: Math.abs((s.left + s.width) - (lr.left + lr.width)) < 2,
          besideCell: !cell || s.left >= cell.right + 8,
          makerUnderSentence: m.top >= s.bottom - 1 && Math.abs(m.left - s.left) < 1.5,
          dayWithMaker: d.width === 0 || (Math.abs(d.top - m.top) < 6 && d.left >= m.right - 1),
        };
      }));
      assert.ok(narrowCheck.every((r) => r.sentenceFull && r.besideCell && r.makerUnderSentence && r.dayWithMaker),
        'Narrow rows stack maker and day under full-width sentence: ' + JSON.stringify(narrowCheck));
      await picEntries.first().click();
      const selPic = kind('part/timer', 'Pictures').locator('.list-entry-row.selected');
      const [sBox, kBox] = await Promise.all([
        selPic.locator('.sentence').boundingBox(),
        selPic.locator('.row-keys button').first().boundingBox(),
      ]);
      assert.ok(Math.abs(kBox.x - sBox.x) < 1.5, 'Selected picture key lines up with sentence left edge: ' + kBox.x + ' vs ' + sBox.x);
      assert.ok(kBox.y >= sBox.y + sBox.height, 'Selected picture key stands below the sentence');
      await picEntries.first().click();
    }
    const nestedPoints = content('part/timer').locator('.point-select');
    assert.equal(await nestedPoints.count(), 3);
    assert.ok(Math.abs(await aligned(nestedPoints.locator('.sentence'), 'Point sentences') - sentenceX) < 1);
    assert.equal(await content('part/timer').locator('.entry-detail, .row-keys').count(), 0, 'Only a selected entry shows more than its sentence');
    await nothingCut(page);

    // Enter on an entry does what it does in the part view: its editor opens in place, Escape hands the keyboard back.
    await entry('decided/timer/bell').locator('.plan-line').focus();
    await page.keyboard.press('Enter');
    const editor = content('part/timer').locator('.entry-editor');
    await editor.waitFor();
    assert.ok(await editor.evaluate((e) => e.contains(document.activeElement)), 'The editor takes the keyboard');
    await page.keyboard.press('Escape');
    await editor.waitFor({ state: 'detached' });
    assert.equal(await focused(page), 'decided/timer/bell');

    // The backlog: every open point under its part's name, sorted as the table. “Craft”: a point is a head: its kind's
    // glyph in the tile, its sentence whole, then its kind, its part and its day; nothing more until it is selected.
    await page.locator('[data-outline=points]').click();
    assert.equal(await focused(page), 'open-points');
    const backlog = content('open-points');
    assert.deepEqual(await backlog.locator('.point-part').allTextContents(), ['Cue sheet', 'Rehearsal timer', 'Rehearsal timer', 'Rehearsal timer']);
    const points = backlog.locator('.point-select');
    assert.deepEqual(await points.locator('.sentence').allTextContents(), ['Which cue ends the rehearsal?',
      'Nothing says what the timer shows when the stage clock is lost.', 'Pause keeps the time while the stage clock runs on.',
      'The bell is assumed to carry over the orchestra.']);
    assert.equal(await points.locator('.outline-chevron').count(), 4);
    assert.equal(await backlog.locator('.craft-well, .point-todo, .row-keys').count(), 0, 'A point shows more than its head before it is selected');
    assert.deepEqual(await backlog.locator('.point-entry .craft-key').evaluateAll((es) => es.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible').length), 0,
      'A point shows its key before it is selected');
    await aligned(points.locator('.sentence'), 'Backlog sentences');
    await aligned(points.locator('.outline-chevron'), 'Backlog glyphs');
    await nothingCut(page);
    await page.locator('.part-list').evaluate((list) => list.closest('.project-page').scrollTo(0, 0));
    await shot('points');

    // A selected point shows its evidence in the well with its writer's mark, the key to the board at its head's right
    // and its own keys under; a path in the evidence stays whole.
    const point = backlog.locator('[data-element="' + gap + '"]');
    const before = await point.locator('.point-select').boundingBox();
    await point.locator('.point-select').click();
    assert.equal(await focused(page), gap);
    assert.deepEqual(await point.locator('.point-select').boundingBox(), before, 'The pressed row stays under the pointer');
    const detail = point.locator('.craft-well');
    await detail.waitFor();
    assert.equal(await detail.locator(':scope > .craft-who .author-mark').count(), 1, 'The evidence carries its writer\'s mark');
    assert.match(await detail.locator('.point-evidence').innerText(), /^Count down reads the stage clock/);
    await whole(detail, 'src/stage/clock.rs:88');
    assert.deepEqual(await point.locator(':scope > .point-expanded .show-on-board').allTextContents(), ['Show on board']);
    // “Keys that say their outcome”: the point Claude Code raised is removed by its key, and shows as about to go while
    // the key has the pointer or the keyboard.
    assert.deepEqual(await point.locator('.row-keys button').allTextContents(), ['Remove this point⌥⌘Z']);
    const remove = point.locator('.row-keys .take-back');
    await remove.hover();
    assert.equal(await point.getAttribute('data-outcome'), 'leaves');
    assert.equal(await point.locator('.point-select .sentence').evaluate((e) => getComputedStyle(e).textDecorationLine), 'line-through');
    assert.equal(await remove.evaluate((e) => getComputedStyle(e).opacity), '1', 'the key fades with its point');
    await page.mouse.move(2, 2);
    assert.equal(await point.getAttribute('data-outcome'), null);
    await remove.focus();
    assert.equal(await point.getAttribute('data-outcome'), 'leaves', 'the keyboard on the key shows no preview');
    await remove.blur();
    const box = await detail.boundingBox(), head = await point.locator(':scope > .point-subject-row').boundingBox();
    const tile = await point.locator('.outline-chevron').boundingBox();
    assert.ok(box.y >= head.y + head.height - 1 && box.x <= tile.x + 1 && box.x + box.width <= head.x + head.width + 0.5, 'The well stands under the head, from the tile to the head\'s end');
    await nothingCut(page);
    await shot('detail');
    // The press takes the point back; the way back stands under the List with its key.
    await remove.click();
    const back = page.locator('.view-foot .way-back');
    await back.waitFor();
    assert.deepEqual(await back.evaluate((b) => [b.querySelector('.way-back-said').textContent, b.querySelector('.way-back-key').textContent]), ['Point removed', 'Put back the point⌘Z']);

    // Show on board: the board takes the pane, the camera glides to the point's part and frames it in the middle of the
    // free room at the reading zoom, selects it, and (“Craft”, form A) its name turns ice and its surface glows as
    // the camera arrives; no ring is set off from it.
    const watched = arrivalWatch(page, '.board-plane > [data-board-key="part/timer"]');
    await point.getByRole('button', { name: 'Show on board', exact: true }).click();
    const marked = await watched;
    assert.ok(marked.arrival === 'ice glow still', 'The name turns ice and the card glows as the camera arrives: ' + JSON.stringify(marked));
    const ring = page.locator('.board-plane > [data-ring][data-board-key="part/timer"]');
    await ring.waitFor();
    assert.match(await ring.getAttribute('class'), /\bselected\b/);
    await framedAtMiddle(page, 'part/timer');
    // No outline set off from the card: no ring round it, and its own edge as an unselected card's.
    assert.deepEqual(await ring.evaluate((e) => {
      const other = document.querySelector('.board-plane > .board-thing:not(.selected) > .board-card.part-card');
      return [getComputedStyle(e, '::after').content, getComputedStyle(e.querySelector(':scope > .board-card')).boxShadow === getComputedStyle(other).boxShadow];
    }), ['none', false], 'The arrived card needs a glow on its own surface');
    await shot('board');
    await page.waitForFunction(() => !document.querySelector('[data-ring]'), null, { timeout: 0 });

    // Back to the List: the rows that were open stand open and the point is still selected, its row has the keyboard.
    await chooseView('List');
    await point.locator('.craft-well').waitFor();
    assert.equal(await page.locator('[data-outline=points]').getAttribute('aria-expanded'), 'true');
    assert.equal(await part('part/timer').getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await content('part/timer').locator('.section-toggle[aria-expanded=true]').evaluateAll((es) => es.map((e) => e.closest('.part-section').getAttribute('aria-label'))),
      ['Decisions', 'Open points', 'Notes', 'Pictures']);
    assert.equal(await focused(page), gap);
    await shot('back');

    // From the board to the outline: a pin selected on the board opens its part and kind and is the selection.
    await chooseView('Board');
    // F frames the whole board, so the note is in view to be pressed at every width.
    await page.locator('.project-board').focus();
    await page.keyboard.press('f');
    await page.evaluate(key => __board.showOnBoard(new URLSearchParams(location.search).get('project'), key), cueNote);
    await page.locator('.selected[data-board-key="' + cueNote + '"]').waitFor();
    await page.locator('.path-up').click();
    await chooseView('List');
    const note = entry(cueNote);
    await note.locator('.row-keys').waitFor();
    assert.equal(await part('part/cues').getAttribute('aria-expanded'), 'true');
    assert.equal(await kind('part/cues', 'Notes').locator('.section-toggle').getAttribute('aria-expanded'), 'true');
    assert.equal(await focused(page), cueNote);
    const seen = await note.boundingBox(), pane = await page.locator('.project-page').boundingBox();
    assert.ok(seen.y >= pane.y && seen.y + seen.height <= pane.y + pane.height, 'The selected entry is scrolled into view');
    await whole(note.locator('.entry-detail'), 'https://example.com/lighting-desk/manual/cue-import-format-version-4');
    // A board selection left untouched since the List does not take the selection over again.
    await page.locator('tr.outline-row').filter({ has: part('part/export') }).locator('td[data-column=Part]').click();
    await chooseView('Board');
    await chooseView('List');
    assert.equal(await focused(page), 'part/export');
    assert.match(await page.locator('tr.outline-row').filter({ has: part('part/export') }).getAttribute('class'), /\bselected\b/);

    // Show on board for a docked note: the board frames its part's card, selects the note and rings its row.
    await note.locator('.plan-line').click();
    const watchedRow = arrivalWatch(page, '.board-plane [data-board-key="' + cueNote + '"]');
    await note.getByRole('button', { name: 'Show on board', exact: true }).click();
    const markedRow = await watchedRow;
    assert.ok(markedRow.arrival === 'ice glow still',
      'The docked row\'s sentence turns ice and its surface glows as the camera arrives: ' + JSON.stringify(markedRow));
    const docked = page.locator('[data-ring].selected[data-board-key="' + cueNote + '"]');
    await docked.waitFor();
    await framedAtMiddle(page, cueNote);
    const frameBox = await page.locator('.project-board').boundingBox(), cues = await page.locator('.board-plane > [data-board-key="' + cueNote + '"] .board-card').boundingBox();
    assert.ok(cues.x >= frameBox.x && cues.y >= frameBox.y && cues.x + cues.width <= frameBox.x + frameBox.width && cues.y + cues.height <= frameBox.y + frameBox.height, 'The note\'s part is in view');
    // “Craft”, form A: no ring is set off from the row or its opened face.
    assert.deepEqual(await docked.evaluate((e) => [e, ...e.querySelectorAll(':scope > .entry-open')].map((x) => getComputedStyle(x, '::after').content)
      .filter((c) => c !== 'none')), [], 'A ring marks the docked row');
    await page.waitForFunction(() => !document.querySelector('[data-ring]'), null, { timeout: 0 });
    await page.locator('.path-up').click();
    await chooseView('List');
    assert.equal(await focused(page), cueNote);

    // A part's row: a press selects it and its key stands over the row's end without moving the row.
    const clock = page.locator('tr.outline-row').filter({ has: part('part/clock') });
    await clock.scrollIntoViewIfNeeded();
    const rest = await clock.boundingBox();
    // A press anywhere on the row away from its name (a cell may be empty) selects it.
    await clock.click({ position: { x: rest.width / 2, y: rest.height / 2 } });
    assert.match(await clock.getAttribute('class'), /\bselected\b/);
    assert.deepEqual(await clock.boundingBox(), rest, 'Selecting a part row moves nothing');
    const key = clock.locator('.row-end-key .craft-key');
    assert.equal(await key.innerText(), 'Show on board');
    const keyBox = await key.boundingBox();
    assert.ok(keyBox.x + keyBox.width <= rest.x + rest.width + 0.5 && keyBox.y >= rest.y && keyBox.y + keyBox.height <= rest.y + rest.height, 'The key stays inside its row: ' + JSON.stringify({ keyBox, rest }));
    assert.equal(await focused(page), 'part/clock');
    await key.click();
    await page.locator('.board-plane > [data-ring][data-board-key="part/clock"]').waitFor();
    await chooseView('List');
    assert.equal(await focused(page), 'part/clock');
    // A double press on a part's row opens its part view, also where the second press lands on the key.
    await clock.locator('td[data-column=Part]').click();
    assert.doesNotMatch(await clock.getAttribute('class'), /\bselected\b/, 'A press on a selected row lets it go');
    await clock.dblclick({ position: { x: rest.width / 2, y: rest.height / 2 } });
    await page.locator('.part-worktable').waitFor();
    assert.equal(await page.locator('.project-board').count(), 0, 'The double press did not show the board');
    await backToList();
    await part('part/clock').focus();
    // Enter on a part's row opens its part view as before.
    await page.keyboard.press('Enter');
    await page.locator('.part-worktable').waitFor();

    // Fault of 2 December 2026, twice on GitHub's Mac runner (WebKit at 1180 px: “Selecting a part row moves nothing”,
    // then “The key stays inside its row”): the way back of the point removed above took room at the List's foot, and
    // when it went, --t-offer after its press, the List lost that room; scrolled to its end, every row slid down by it,
    // once between the row's measure and its press, once before its key was read. A part view's way back took its
    // foot's row and the gap before it. Now a way back takes no room. Each surface owns its own way back: removing an
    // open point on the List gives a fresh way back there, the Stage clock's row selected with its key, the List at its end.
    await backToList();
    const listEntry = entry('decided/timer/source');
    await listEntry.locator('.plan-line').click();
    await listEntry.locator('.row-keys .take-back').click();
    await page.locator('.view-foot .way-back').waitFor();
    if (!/\bselected\b/.test(await clock.getAttribute('class'))) await clock.locator('td[data-column=Part]').click();
    await clock.locator('.row-end-key .craft-key').waitFor();
    await page.mouse.move(2, 2);
    restsWhileWayBackGoes(await wayBackGoes(page, '.view-foot', 'tr.outline-row.selected', '.row-end-key .craft-key'), 'List');
    // The same in the timer's part List view, read at its last section's heading.
    await part('part/timer').focus();
    await page.keyboard.press('Enter');
    // Timer's attached entries give it a canvas. Its Open points section lives in the part's List.
    await require('./part-list.cjs')(page);
    // Part's own List view uses the same unified entries component (wide tiles vs narrow rows).
    const partPics = page.locator('.part-entries-shell .part-section[aria-label="Pictures"] .list-entry-line');
    await partPics.first().waitFor();
    const partPicBoxes = await partPics.evaluateAll((es) => es.map((e) => e.getBoundingClientRect().toJSON()));
    const partWide = await page.locator('.part-entries-shell .list-entries').evaluate((el) => el.clientWidth >= 700);
    if (partWide) {
      assert.ok(Math.abs(partPicBoxes[0].y - partPicBoxes[1].y) < 1 && Math.abs(partPicBoxes[0].width - partPicBoxes[1].width) < 1, 'Part List wide tiles share top edge and width');
    } else {
      assert.ok(partPicBoxes[1].y >= partPicBoxes[0].y + partPicBoxes[0].height - 1, 'Part List narrow picture entries stack as rows');
    }
    const partDecisions = page.locator('.part-entries-shell .part-section[aria-label="Decisions"]');
    if (await partDecisions.locator('.section-toggle').getAttribute('aria-expanded') !== 'true') await partDecisions.locator('.section-toggle').click();
    assert.equal(await partDecisions.locator('.list-entry-line > .entry-cell').count(), 0, 'Part List plain groups carry no leading sign cell');
    const partLabelX = (await partDecisions.locator('.section-toggle > .section-label').boundingBox()).x;
    assert.ok(Math.abs(await aligned(partDecisions.locator('.list-entry-line > .sentence'), 'Part List plain sentences') - partLabelX) < 1, 'Part List plain sentences start under the group name');
    const questions = page.getByRole('region', {name:'Questions', exact:true});
    await questions.locator('.section-toggle').click();
    await questions.locator('.plan-line').first().click();
    await page.keyboard.press('n');
    const questionField = questions.getByRole('textbox', {name:'Question', exact:true});
    await questionField.waitFor();
    assert.ok(await questionField.evaluate(field => field.closest('form') === field.closest('section').lastElementChild),
      'The ordinary shortcut appends its typing row even with an earlier question selected');
    await questionField.press('Escape');
    await questions.locator('.section-toggle').click();
    const challenges = page.locator('.part-section[aria-label="Open points"]');
    await challenges.locator('.section-toggle').click();
    await challenges.locator('.point-select').first().click();
    await page.getByRole('button', { name: 'Close this point unanswered', exact: true }).click();
    await page.locator('.part-foot .way-back').waitFor();
    // The pointer on the way back keeps it; away, it goes --t-linger later.
    await page.mouse.move(2, 2);
    restsWhileWayBackGoes(await wayBackGoes(page, '.part-foot', '.part-worktable .part-tool-heading'), 'part view');
    if (width === 1180) {
      await page.setViewportSize({ width: 1440, height: 820 });
      const partWidth = (await page.locator('.part-worktable').boundingBox()).width;
      assert.ok(partWidth > 1040, 'Part List uses the wide pane: ' + partWidth);
      await backToList();
      const listWidth1440 = (await page.locator('.part-list').boundingBox()).width;
      assert.ok(listWidth1440 > 980, 'Project List uses the wide pane: ' + listWidth1440);
      await page.setViewportSize({ width: 2100, height: 820 });
      const listWidth2100 = (await page.locator('.part-list').boundingBox()).width;
      assert.ok(listWidth2100 >= 1598 && listWidth2100 <= 1601, 'Project List caps content at 1600 px: ' + listWidth2100);
      await chooseView('Rules');
      await page.locator('.project-rules').waitFor();
      const rulesWidth = (await page.locator('.project-rules .view-body').boundingBox()).width;
      assert.ok(rulesWidth <= 981, 'Rules keeps its narrower reading column: ' + rulesWidth);
    }
    assert.deepEqual(page.errors, []);
    console.log(name, width, 'outline rows, keyboard, backlog, detail, Show on board and the way back passed');
  } finally {
    await page.context().close();
  }
}

/** With motion, the camera glides from where the board opens to the target, whose name turns ice inside a steady glow.
 *  With reduced motion the camera and glow reach their end state at once. */
async function glide(browser, url, reduced) {
  const page = await visit(browser, url, 'list', 'normal', (s) => { outlinePlan(s.plan); breathing(s); });
  try {
    page.setDefaultTimeout(0);
    const cardMs = await duration(page, '--t-card');
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.locator('[data-outline=part][data-key="part/clock"]').click();
    const camPromise = page.evaluate((red) => new Promise((resolve) => {
      const round = (m) => m.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 100) / 100));
      let captured = null;
      const samples = [];
      let playAt = 0;
      const onRun = (e) => {
        if (e.propertyName !== 'transform') return;
        const plane = document.querySelector('.board-plane');
        if (!plane || e.target !== plane || captured) return;
        const tr = plane.getAnimations().find((a) => a.transitionProperty === 'transform');
        if (!tr) return;
        document.removeEventListener('transitionrun', onRun, true);
        tr.pause();
        const dur = Number(tr.effect.getTiming().duration);
        for (const f of [0, 0.25, 0.5, 0.75, 1]) {
          tr.currentTime = dur * f;
          samples.push(round(getComputedStyle(plane).transform));
        }
        captured = { dur, samples };
        tr.currentTime = 0;
        playAt = performance.now();
        tr.play();
      };
      if (!red) document.addEventListener('transitionrun', onRun, true);
      const checkDone = () => {
        const port = document.querySelector('.project-board'), plane = document.querySelector('.board-plane');
        const ringed = !!document.querySelector('.board-plane > [data-ring][data-board-key="part/clock"]');
        if (!port || !plane || !ringed) return;
        if (red) {
          obs.disconnect();
          const cur = round(getComputedStyle(plane).transform);
          requestAnimationFrame(() => requestAnimationFrame(() => resolve({ dur: 0, frames: [cur, round(getComputedStyle(plane).transform)], measuredMs: 0 })));
        } else if (captured && !port.hasAttribute('data-travel')) {
          obs.disconnect();
          const endAt = performance.now();
          requestAnimationFrame(() => requestAnimationFrame(() => resolve({ dur: captured.dur, frames: [...captured.samples, round(getComputedStyle(plane).transform)], measuredMs: endAt - playAt })));
        }
      };
      const obs = new MutationObserver(checkDone);
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-travel', 'data-ring'] });
    }), reduced);
    const watched = arrivalWatch(page, '.board-plane > [data-board-key="part/clock"]');
    await page.locator('.row-end-key .craft-key').click();
    const [marked, cam] = await Promise.all([watched, camPromise]);
    if (reduced) assert.deepEqual({ start: marked.start, arrival: marked.arrival }, { start: 'jump', arrival: 'ice glow still' }, 'With reduced motion the name stands ice at once and no light crosses');
    else assert.equal(marked.arrival, 'ice glow still', 'The name turns ice and the card glows as the camera arrives: ' + JSON.stringify(marked));
    const distinct = [...new Set(cam.frames)];
    if (reduced) assert.equal(distinct.length, 1, 'With reduced motion the camera jumps: ' + distinct.join(' | '));
    else {
      assert.equal(cam.dur, cardMs, 'The camera glide duration matches --t-card: ' + cam.dur);
      assert.ok(distinct.length >= 4, 'The camera glides through intermediate positions: ' + distinct.join(' | '));
      recordTiming({ check: 'outline', engine: name, movement: 'Show on board camera glide', states: [{ state: 'travelling', t: 0 }, { state: 'arrived', t: cam.measuredMs }], measuredMs: cam.measuredMs, declaredMs: cardMs, formula: '--t-card' });
    }
    assert.equal(cam.frames.at(-1), distinct.at(-1));
    assert.deepEqual(page.errors, []);
    console.log(name, reduced ? 'reduced motion: the camera jumps and the name stands ice' : 'the camera glides to the part, whose name turns ice and whose surface glows as the camera arrives');
  } finally {
    await page.context().close();
  }
}

async function main() {
  if (out) fs.mkdirSync(out, { recursive: true });
  const server = await serve(path.join(__dirname, '../ui/dist'));
  let browser;
  try {
    browser = await engine.launch();
    for (const width of [360, 420, 720, 1180]) await check(browser, server.url, width);
    await glide(browser, server.url, false);
    await glide(browser, server.url, true);
  } finally {
    await browser?.close();
    await server.close();
  }
}
module.exports = { framedAtMiddle };
if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });
