// “Board order”, Outline (D5): drive the List as the project's outline in the built window, then its way to the
// board and back. Pass a directory to keep the photographs for scripts/outline-sheets.cjs; --webkit runs WebKit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { outlinePlan, outlinePoint } = require('./outline-fixture.cjs');

const out = process.argv.slice(2).find((a) => !a.startsWith('--'));
const name = engine.name();
const KINDS = ['Steps 4', 'States 2', 'Screen drawings 1', 'Decisions 3', 'Packages 1', 'Open points 3', 'Questions 2', 'Notes 2', 'Pictures 1'];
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
    return [...list.querySelectorAll('.outline-body .sentence, .outline-body .section-toggle > span:nth-child(2), .outline-group-name, .entry-detail .entry-text, .row-keys .btn, .row-end-key .craft-key, .point-ev > p, .point-todo > p, .package-outcome, .craft-fact > p, .craft-statement')]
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
  // The camera has come to rest: a card that changed its size on selection is framed again in the frame after.
  await page.evaluate(() => new Promise((done) => {
    let last = '', still = 0;
    const tick = () => {
      const now = getComputedStyle(document.querySelector('.board-plane')).transform;
      still = now === last && !document.querySelector('.project-board[data-travel]') ? still + 1 : 0;
      last = now;
      if (still >= 4) done(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  const f = await page.evaluate((key) => {
    const box = (e) => e && e.getBoundingClientRect().toJSON();
    const port = document.querySelector('.project-board');
    return { port: box(port), tray: box(port.parentElement.querySelector('.tool-tray')), task: box(document.querySelector('.project-composer')),
      card: box(document.querySelector('.board-plane > [data-board-key="' + key + '"]')), zoom: Number(document.querySelector('.board-plane').dataset.zoom) };
  }, key);
  const meets = (a, b) => b && b.width > 0 && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const room = { left: f.port.left, top: f.port.top, right: f.port.right, bottom: f.port.bottom };
  if (meets(f.port, f.tray) && f.tray.left < f.port.left + f.port.width / 2) room.left = f.tray.right + 8;
  if (meets(f.port, f.task)) room.bottom = f.task.top - 8;
  const fit = Math.min(1.5, (room.right - room.left - 48) / (f.card.width / f.zoom), (room.bottom - room.top - 48) / (f.card.height / f.zoom));
  assert.ok(Math.abs(f.zoom - fit) < 0.01, 'The camera frames ' + key + ' at the reading zoom or the zoom that fits it: ' + f.zoom + ' for ' + fit);
  const mid = (a, b) => (a + b) / 2;
  assert.ok(Math.abs(mid(f.card.left, f.card.right) - mid(room.left, room.right)) < 1.5 && Math.abs(mid(f.card.top, f.card.bottom) - mid(room.top, room.bottom)) < 1.5,
    key + ' stands in the middle of the free room: ' + JSON.stringify({ card: f.card, room }));
  assert.ok(f.card.left >= room.left - 0.5 && f.card.right <= room.right + 0.5 && f.card.top >= room.top - 0.5 && f.card.bottom <= room.bottom + 0.5 &&
    !meets(f.card, f.tray) && !meets(f.card, f.task), key + ' stands clear of the tool tray and the task field');
}
/** “Craft”, form A: how a board is arrived at, from the frame the glide starts and at the frame the camera arrives (or,
 *  without motion, once the target is selected: `start: 'jump'`): its name in ice or not, and whether its light is
 *  crossing it once (`ice crossing`). The crossing starts as the camera arrives, so a few frames after the arrival
 *  are watched for it. */
const arrivalWatch = (page, selector) => page.evaluate((selector) => new Promise((done) => {
  const seen = { start: null, arrival: null }, t0 = performance.now();
  const probe = document.createElement('i');
  probe.style.color = 'var(--craft-active)';
  document.body.append(probe);
  const ice = getComputedStyle(probe).color;
  probe.remove();
  const state = () => {
    const el = document.querySelector(selector), name = el?.querySelector('.glance-name, .canvas-name-row > strong, .entry-sentence');
    const light = el?.querySelector(':scope > :is(.board-card, .dock-entry) > .craft-light');
    const crossing = !!light?.getAnimations({ subtree: true }).some((a) => a.animationName === 'craft-cross-once' && a.playState === 'running');
    return (name && getComputedStyle(name).color === ice ? 'ice' : 'plain') + (crossing ? ' crossing' : '');
  };
  let after = 0;
  const tick = () => {
    const port = document.querySelector('.project-board');
    if (seen.start === null && port?.hasAttribute('data-travel')) seen.start = state();
    if (seen.start === null && port && document.querySelector(selector)?.matches('.selected')) return void setTimeout(() => done({ start: 'jump', arrival: state() }));
    if (seen.start !== null && !port?.hasAttribute('data-travel')) {
      seen.arrival = state();
      if (seen.arrival.endsWith('crossing') || ++after > 20) return done(seen);
    }
    if (performance.now() - t0 < 4000) requestAnimationFrame(tick);
    else done(seen);
  };
  requestAnimationFrame(tick);
}), selector);

/** With the view scrolled to its end, `row` (the last that matches) and `key` every frame, from while a way back stands
 *  in `foot` until it has gone. */
const wayBackGoes = (page, foot, row, key) => page.evaluate(([foot, row, key]) => new Promise((done) => {
  const pane = document.querySelector('.project-page');
  pane.scrollTop = pane.scrollHeight;
  const box = (e) => e && (({ x, y, width, height }) => ({ x, y, width, height }))(e.getBoundingClientRect());
  const frames = [], t0 = performance.now();
  const tick = () => {
    const at = [...document.querySelectorAll(row)].at(-1);
    frames.push({ row: box(at), key: key ? box(at?.querySelector(key)) : null, top: pane.scrollTop, stands: !!document.querySelector(foot + ' .way-back') });
    if (frames.filter((f) => !f.stands).length > 2 || performance.now() - t0 > 8000) done(frames);
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), [foot, row, key]);
/** While the way back goes no row moves, and a row's key stays inside the row as it stood. */
function restsWhileWayBackGoes(frames, view) {
  assert.ok(frames[0].stands && frames[0].top > 0 && !frames.at(-1).stands, 'The way back stands while the ' + view + ' rests at its end, and goes');
  const rest = frames[0].row, same = (b) => JSON.stringify(b) === JSON.stringify(rest);
  assert.deepEqual(frames.map((f) => f.row).filter((b) => !same(b)), [], 'The way back going moves no row of the ' + view + ' from ' + JSON.stringify(rest));
  const inside = (k) => k && k.x + k.width <= rest.x + rest.width + 0.5 && k.y >= rest.y && k.y + k.height <= rest.y + rest.height;
  if (frames[0].key !== null) assert.deepEqual(frames.map((f) => f.key).filter((k) => !inside(k)), [], 'The key stays inside its row while the way back goes: ' + JSON.stringify(rest));
}

async function check(browser, url, width) {
  const page = await visit(browser, url, 'list', 'normal', (s) => outlinePlan(s.plan));
  const shot = async (state) => {
    if (!out) return;
    const base = path.join(out, name + '-' + width + '-' + state);
    await page.screenshot({ path: base + '.png', scale: 'css', animations: 'disabled', caret: 'initial' });
  };
  try {
    page.setDefaultTimeout(5000);
    await page.setViewportSize({ width, height: 820 });
    const part = (key) => page.locator('[data-outline=part][data-key="' + key + '"]');
    const content = (key) => page.locator('[data-outline-content="' + key + '"]');
    const kind = (key, label) => content(key).locator('.part-section[aria-label="' + label + '"]');
    const entry = (key) => page.locator('[data-element="' + key + '"]');
    const press = async (key, then) => { await page.keyboard.press(key); if (then) assert.equal(await focused(page), then, key + ' moves to ' + then); };

    // The List closed: the backlog's row with the project's count stands above the parts in the table's order.
    await page.locator('.outline-points-row').waitFor();
    assert.deepEqual(await page.locator('tr.outline-row .outline-name').allTextContents(), ['Open points', 'Cue sheet', 'Export', 'Rehearsal timer', 'Stage clock']);
    assert.equal(await page.locator('.outline-points-row td[data-column=Open]').innerText(), '4');
    assert.equal(await part('part/export').getAttribute('aria-expanded'), null, 'A part without entries offers no disclosure');
    assert.equal(await page.locator('tr.outline-open').count(), 0);
    const nameX = await aligned(page.locator('tr.outline-row .outline-name'), 'Part names');
    // “Craft”: the table is one surface; at its width the column heads stand over their columns, the Part heading over
    // the names; on a narrow pane there are no heads and each row is the part's name over its facts.
    assert.equal(await page.locator('.part-list .list-surface.craft-surface table').count(), 1, 'The table is one surface');
    const heading = await page.locator('th[data-column=Part] button').boundingBox();
    if (width > 600) assert.ok(heading && Math.abs(heading.x - nameX) < 1, 'The Part heading stands over the names');
    else {
      assert.equal(heading, null, 'A narrow pane shows column heads');
      const stacked = await page.locator('tr.outline-row:not(.outline-points-row)').evaluateAll((rows) => rows.map((r) => {
        const name = r.querySelector('.outline-name').getBoundingClientRect(), cell = r.querySelector('td[data-column=Drawn]');
        if (!cell?.textContent.trim()) return true;
        const range = document.createRange();
        range.selectNodeContents(cell);
        const drawn = range.getClientRects()[0];
        return drawn.top >= name.bottom - 1 && Math.abs(drawn.left - name.left) < 1;
      }));
      assert.deepEqual([...new Set(stacked)], [true], 'On a narrow pane a row is not its name over its facts');
    }
    // Only the columns that hold something stand; every column keeps one edge down the table; what is new in a part
    // has the last column, in the tint of a new writer's mark; no row offers its key before it is selected.
    const columns = await page.locator('.part-list table').evaluate((table) => {
      const heads = [...table.querySelectorAll('thead th[data-column]')].map((th) => th.dataset.column);
      const rows = [...table.querySelectorAll('tbody tr.outline-row')];
      const cells = (c) => rows.map((r) => r.querySelector('td[data-column="' + c + '"]')).filter(Boolean);
      const empty = heads.filter((c) => c !== 'Part' && c !== 'New' && cells(c).every((td) => !td.textContent.trim()));
      const edges = heads.filter((c) => c !== 'Part').map((c) => [c, new Set(cells(c).map((td) => Math.round(td.getBoundingClientRect()[getComputedStyle(td).textAlign === 'right' || c === 'New' ? 'right' : 'left']))).size]);
      const fresh = [...table.querySelectorAll('.list-new')].map((n) => [n.textContent, getComputedStyle(n).color]);
      return { heads, empty, edges, fresh, keys: table.querySelectorAll('.row-end-key').length };
    });
    assert.deepEqual(columns.empty, [], 'A column stands that holds nothing: ' + JSON.stringify(columns.heads));
    if (width > 600) assert.deepEqual(columns.edges.filter(([, n]) => n > 1), [], 'A column does not keep one edge: ' + JSON.stringify(columns.edges));
    assert.equal(columns.heads.at(-1), 'New', 'What is new has the last column');
    assert.deepEqual(columns.fresh.filter(([words]) => !/^\d+ new$/.test(words)), [], 'What is new is counted: ' + JSON.stringify(columns.fresh));
    assert.equal(new Set(columns.fresh.map(([, color]) => color)).size <= 1, true, 'What is new stands in one tint');
    assert.equal(columns.keys, 0, 'A row offers its key before it is selected');
    await shot('closed');

    // A part opens in place to its kinds in the part view's order, each a closed counted row under the part's name.
    await part('part/timer').focus();
    await press('ArrowRight', 'part/timer');
    const toggles = content('part/timer').locator('.section-toggle');
    assert.deepEqual(await toggles.evaluateAll((es) => es.map((e) => e.closest('.part-section').getAttribute('aria-label') + ' ' + e.querySelector('.section-count').textContent)), KINDS);
    assert.deepEqual([...new Set(await toggles.evaluateAll((es) => es.map((e) => e.getAttribute('aria-expanded'))))], ['false']);
    assert.ok(Math.abs(await aligned(toggles.locator('.tool-drawing'), 'Kind glyphs') - nameX) < 1, 'Kind glyphs stand under the part name');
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

    // Opened kinds read as the part view's rows: the writers' marks in one column under the name, the sentences in one.
    for (const label of ['Decisions', 'Open points', 'Notes', 'Pictures']) await kind('part/timer', label).locator('.section-toggle').click();
    assert.equal(await focused(page), 'Pictures', 'A pressed kind row keeps the keyboard');
    const lines = content('part/timer').locator('.plan-line');
    assert.equal(await lines.count(), 3 + 3 + 2 + 1);
    assert.ok(Math.abs(await aligned(lines.locator('> .mark-column'), 'Writer marks') - nameX) < 1, 'Marks stand under the part name');
    const sentenceX = await aligned(content('part/timer').locator(':not(.craft-statement) > .plan-line .sentence, .section-toggle > span:nth-child(2)'), 'Sentences and kind names');
    // “Craft”: an open point (and a package) is a head: its tile starts where the marks do, its statement after the tile,
    // the same for each.
    const heads = content('part/timer').locator('.point-entry > .craft-head');
    assert.equal(await heads.count(), 3);
    assert.ok(Math.abs(await aligned(heads.locator('> .craft-tile'), 'Point tiles') - await aligned(lines.locator('> .mark-column'), 'Writer marks')) < 1, 'A point\'s tile starts in the marks\' column');
    assert.ok(await aligned(heads.locator('.point-select .sentence'), 'Point sentences') > sentenceX, 'A point\'s sentence stands after its tile');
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
    assert.deepEqual(await backlog.locator('.outline-group-name').allTextContents(), ['Cue sheet', 'Rehearsal timer']);
    const points = backlog.locator('.point-select');
    assert.deepEqual(await points.locator('.sentence').allTextContents(), ['Which cue ends the rehearsal?',
      'Nothing says what the timer shows when the stage clock is lost.', 'Pause keeps the time while the stage clock runs on.',
      'The bell is assumed to carry over the orchestra.']);
    assert.equal(await backlog.locator('.point-entry > .craft-head > .craft-tile .tool-drawing').count(), 4);
    const facts = await backlog.locator('.point-entry > .craft-head .craft-facts').evaluateAll((es) => es.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
    assert.deepEqual(facts.filter((f) => !/^(Gap|Contradiction|Assumption|Unclear) (Cue sheet|Rehearsal timer)( (Today|[A-Z][a-z]{2} \d{1,2}))?( new)?$/.test(f)), [],
      'A point states its kind, its part and its day: ' + JSON.stringify(facts));
    assert.equal(await backlog.locator('.craft-well, .point-todo, .row-keys').count(), 0, 'A point shows more than its head before it is selected');
    assert.deepEqual(await backlog.locator('.point-entry .craft-key').evaluateAll((es) => es.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible').length), 0,
      'A point shows its key before it is selected');
    await aligned(points.locator('.sentence'), 'Backlog sentences');
    await aligned(backlog.locator('.point-entry > .craft-head > .craft-tile'), 'Backlog glyphs');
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
    assert.deepEqual(await point.locator(':scope > .craft-head > .craft-key').allTextContents(), ['Show on board']);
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
    const box = await detail.boundingBox(), head = await point.locator(':scope > .craft-head').boundingBox();
    const tile = await point.locator(':scope > .craft-head > .craft-tile').boundingBox();
    assert.ok(box.y >= head.y + head.height - 1 && box.x <= tile.x + 1 && box.x + box.width <= head.x + head.width + 0.5, 'The well stands under the head, from the tile to the head\'s end');
    await nothingCut(page);
    await shot('detail');
    // The press takes the point back; the way back stands under the List with its key.
    await remove.click();
    const back = page.locator('.view-foot .way-back');
    await back.waitFor();
    assert.deepEqual(await back.evaluate((b) => [b.querySelector('.way-back-said').textContent, b.querySelector('.way-back-key').textContent]), ['Point removed', 'Put back the point⌘Z']);

    // Show on board: the board takes the pane, the camera glides to the point's part and frames it in the middle of the
    // free room at the reading zoom, selects it, and (“Craft”, form A) its name turns ice and its light crosses it once as
    // the camera arrives; no ring is set off from it.
    const watched = arrivalWatch(page, '.board-plane > [data-board-key="part/timer"]');
    await point.getByRole('button', { name: 'Show on board', exact: true }).click();
    const marked = await watched;
    assert.ok(marked.start === 'jump' ? marked.arrival.startsWith('ice') : marked.arrival === 'ice crossing', 'The name turns ice and the light crosses the card once as the camera arrives: ' + JSON.stringify(marked));
    const ring = page.locator('.board-plane > [data-ring][data-board-key="part/timer"]');
    await ring.waitFor();
    assert.match(await ring.getAttribute('class'), /\bselected\b/);
    await framedAtMiddle(page, 'part/timer');
    // No outline set off from the card: no ring round it, and its own edge as an unselected card's.
    assert.deepEqual(await ring.evaluate((e) => {
      const other = document.querySelector('.board-plane > .board-thing:not(.selected) > .board-card.part-card');
      return [getComputedStyle(e, '::after').content, getComputedStyle(e.querySelector(':scope > .board-card')).boxShadow === getComputedStyle(other).boxShadow];
    }), ['none', true], 'An outline marks the arrived card');
    await shot('board');
    await page.waitForFunction(() => !document.querySelector('[data-ring]'), null, { timeout: 4000 });

    // Back to the List: the rows that were open stand open and the point is still selected, its row has the keyboard.
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await point.locator('.craft-well').waitFor();
    assert.equal(await page.locator('[data-outline=points]').getAttribute('aria-expanded'), 'true');
    assert.equal(await part('part/timer').getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await content('part/timer').locator('.section-toggle[aria-expanded=true]').evaluateAll((es) => es.map((e) => e.closest('.part-section').getAttribute('aria-label'))),
      ['Decisions', 'Open points', 'Notes', 'Pictures']);
    assert.equal(await focused(page), gap);
    await shot('back');

    // From the board to the outline: a pin selected on the board opens its part and kind and is the selection.
    await page.getByRole('button', { name: 'Board', exact: true }).click();
    // F frames the whole board, so the note is in view to be pressed at every width.
    await page.locator('.project-board').focus();
    await page.keyboard.press('f');
    // “Board order”, D2: the note made at the cue sheet is a row docked under its card.
    await page.locator('[data-dock-key="' + cueNote + '"] > .dock-entry').click({ position: { x: 3, y: 3 } });
    await page.locator('.selected[data-dock-key="' + cueNote + '"]').waitFor();
    await page.getByRole('button', { name: 'List', exact: true }).click();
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
    await page.getByRole('button', { name: 'Board', exact: true }).click();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    assert.equal(await focused(page), 'part/export');
    assert.match(await page.locator('tr.outline-row').filter({ has: part('part/export') }).getAttribute('class'), /\bselected\b/);

    // Show on board for a docked note: the board frames its part's card, selects the note and rings its row.
    await note.locator('.plan-line').click();
    const watchedRow = arrivalWatch(page, '.board-plane [data-dock-key="' + cueNote + '"]');
    await note.getByRole('button', { name: 'Show on board', exact: true }).click();
    const markedRow = await watchedRow;
    assert.ok(markedRow.start === 'jump' ? markedRow.arrival.startsWith('ice') : markedRow.arrival === 'ice crossing',
      'The docked row\'s sentence turns ice and its light crosses it once as the camera arrives: ' + JSON.stringify(markedRow));
    const docked = page.locator('[data-ring].selected[data-dock-key="' + cueNote + '"]');
    await docked.waitFor();
    await framedAtMiddle(page, 'part/cues');
    const frameBox = await page.locator('.project-board').boundingBox(), cues = await page.locator('.board-plane > [data-board-key="part/cues"] .board-card').boundingBox();
    assert.ok(cues.x >= frameBox.x && cues.y >= frameBox.y && cues.x + cues.width <= frameBox.x + frameBox.width && cues.y + cues.height <= frameBox.y + frameBox.height, 'The note\'s part is in view');
    // “Craft”, form A: no ring is set off from the row or its opened face.
    assert.deepEqual(await docked.evaluate((e) => [e, ...e.querySelectorAll(':scope > .entry-open')].map((x) => getComputedStyle(x, '::after').content)
      .filter((c) => c !== 'none')), [], 'A ring marks the docked row');
    await page.waitForFunction(() => !document.querySelector('[data-ring]'), null, { timeout: 4000 });
    await page.getByRole('button', { name: 'List', exact: true }).click();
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
    assert.ok(keyBox.x + keyBox.width <= rest.x + rest.width + 0.5 && keyBox.y >= rest.y && keyBox.y + keyBox.height <= rest.y + rest.height, 'The key stays inside its row');
    assert.equal(await focused(page), 'part/clock');
    await key.click();
    await page.locator('.board-plane > [data-ring][data-board-key="part/clock"]').waitFor();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    assert.equal(await focused(page), 'part/clock');
    // A double press on a part's row opens its part view, also where the second press lands on the key.
    await clock.locator('td[data-column=Part]').click();
    assert.doesNotMatch(await clock.getAttribute('class'), /\bselected\b/, 'A press on a selected row lets it go');
    await clock.dblclick({ position: { x: rest.width / 2, y: rest.height / 2 } });
    await page.locator('.part-worktable').waitFor();
    assert.equal(await page.locator('.project-board').count(), 0, 'The double press did not show the board');
    await page.locator('.path-up').click();
    await part('part/clock').focus();
    // Enter on a part's row opens its part view as before.
    await page.keyboard.press('Enter');
    await page.locator('.part-worktable').waitFor();

    // Fault of 2 December 2026, twice on GitHub's Mac runner (WebKit at 1180 px: “Selecting a part row moves nothing”,
    // then “The key stays inside its row”): the way back of the point removed above took room at the List's foot, and
    // when it went, --t-offer after its press, the List lost that room; scrolled to its end, every row slid down by it,
    // once between the row's measure and its press, once before its key was read. A part view's way back took its
    // foot's row and the gap before it. Now a way back takes no room. A point of the timer set aside in its part view
    // gives a fresh way back; the List takes it over, the Stage clock's row selected with its key, the List at its end.
    await page.locator('.path-up').click();
    await part('part/timer').focus();
    await page.keyboard.press('Enter');
    const challenges = page.locator('.part-section[aria-label=Challenges]');
    await challenges.locator('.section-toggle').click();
    const setAside = async (n) => {
      await challenges.locator('.challenge-words').nth(n).click();
      await page.getByRole('button', { name: 'Close this point unanswered', exact: true }).click();
      await page.locator('.way-back').waitFor();
      // The pointer on the way back keeps it; away, it goes --t-linger later.
      await page.mouse.move(2, 2);
    };
    await setAside(0);
    await page.locator('.path-up').click();
    if (!/\bselected\b/.test(await clock.getAttribute('class'))) await clock.locator('td[data-column=Part]').click();
    await clock.locator('.row-end-key .craft-key').waitFor();
    await page.mouse.move(2, 2);
    restsWhileWayBackGoes(await wayBackGoes(page, '.view-foot', 'tr.outline-row.selected', '.row-end-key .craft-key'), 'List');
    // The same in the timer's long part view, read at its last section's heading.
    await part('part/timer').focus();
    await page.keyboard.press('Enter');
    if (await challenges.locator('.section-toggle').getAttribute('aria-expanded') !== 'true') await challenges.locator('.section-toggle').click();
    await setAside(1);
    restsWhileWayBackGoes(await wayBackGoes(page, '.part-foot', '.part-worktable .part-tool-heading'), 'part view');
    assert.deepEqual(page.errors, []);
    console.log(name, width, 'outline rows, keyboard, backlog, detail, Show on board and the way back passed');
  } finally {
    await page.context().close();
  }
}

/** With motion, the camera glides from where the board opens to the target, whose name is ice and whose light crosses
 *  it once as the camera arrives; with reduced motion the camera stands there at once and the name is ice. */
async function glide(browser, url, reduced) {
  const page = await visit(browser, url, 'list', 'normal', (s) => { outlinePlan(s.plan); breathing(s); });
  try {
    page.setDefaultTimeout(5000);
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.locator('[data-outline=part][data-key="part/clock"]').click();
    await page.evaluate(() => {
      window.__camera = [];
      const t0 = performance.now();
      const tick = () => {
        const plane = document.querySelector('.board-plane');
        if (plane) window.__camera.push(getComputedStyle(plane).transform);
        if (performance.now() - t0 < 1400) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const watched = arrivalWatch(page, '.board-plane > [data-board-key="part/clock"]');
    await page.locator('.row-end-key .craft-key').click();
    const marked = await watched;
    if (reduced) assert.deepEqual(marked, { start: 'jump', arrival: 'ice' }, 'With reduced motion the name stands ice at once and no light crosses');
    else assert.equal(marked.arrival, 'ice crossing', 'The name turns ice and the light crosses the card once as the camera arrives: ' + JSON.stringify(marked));
    await page.locator('.board-plane > [data-ring][data-board-key="part/clock"]').waitFor();
    await page.waitForTimeout(800);
    // A frame is its place to a hundredth of a pixel: an engine reports the same place with float noise far below anything drawn.
    const frames = (await page.evaluate(() => window.__camera)).map((m) => m.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 100) / 100)));
    const distinct = [...new Set(frames)];
    if (reduced) assert.equal(distinct.length, 1, 'With reduced motion the camera jumps: ' + distinct.join(' | '));
    else assert.ok(distinct.length >= 4, 'The camera glides through the frames: ' + distinct.join(' | '));
    assert.equal(frames.at(-1), distinct.at(-1));
    assert.deepEqual(page.errors, []);
    console.log(name, reduced ? 'reduced motion: the camera jumps and the name stands ice' : 'the camera glides to the part, whose name turns ice and whose light crosses it once as the camera arrives');
  } finally {
    await page.context().close();
  }
}

async function main() {
  if (out) fs.mkdirSync(out, { recursive: true });
  const server = await serve(path.join(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    for (const width of [360, 720, 1180]) await check(browser, server.url, width);
    await glide(browser, server.url, false);
    await glide(browser, server.url, true);
  } finally {
    await browser.close();
    await server.close();
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
