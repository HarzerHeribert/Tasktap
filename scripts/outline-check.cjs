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
    return [...list.querySelectorAll('.outline-body .sentence, .outline-body .section-toggle > span:nth-child(2), .outline-group-name, .entry-detail .entry-text, .row-keys .btn, .row-end-key .btn')]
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
/** Whether the ring stands on `selector`: from the frame the glide starts, and at the frame the camera arrives. Without
 *  motion the camera jumps (`start: 'jump'`) and the ring stands once the target is selected. */
const ringWatch = (page, selector) => page.evaluate((selector) => new Promise((done) => {
  const seen = { start: null, arrival: null }, t0 = performance.now();
  // The ring's opacity, or 'none' while the target wears no ring (a pseudo-element that is not drawn reads as opaque).
  const ring = () => {
    const el = document.querySelector(selector);
    if (!el?.hasAttribute('data-ring')) return 'none';
    const style = getComputedStyle(el.matches('.dock-row') && el.querySelector(':scope > .entry-open') || el, '::after');
    return style.content === 'none' ? 'none' : style.opacity;
  };
  const tick = () => {
    const port = document.querySelector('.project-board');
    if (seen.start === null && port?.hasAttribute('data-travel')) seen.start = ring();
    // The jump: read the ring once this frame's callbacks have run, as the frame is painted.
    if (seen.start === null && port && document.querySelector(selector)?.matches('.selected')) return void setTimeout(() => done({ start: 'jump', arrival: ring() }));
    if (seen.start !== null && !port?.hasAttribute('data-travel')) return done({ ...seen, arrival: ring() });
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
    assert.ok(Math.abs((await page.locator('th[data-column=Part] button').boundingBox()).x - nameX) < 1, 'The Part heading stands over the names');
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
    const sentenceX = await aligned(content('part/timer').locator('.plan-line .sentence, .section-toggle > span:nth-child(2)'), 'Sentences and kind names');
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

    // The backlog: every open point under its part's name, sorted as the table; a row is a glyph, a mark and a sentence.
    await page.locator('[data-outline=points]').click();
    assert.equal(await focused(page), 'open-points');
    const backlog = content('open-points');
    assert.deepEqual(await backlog.locator('.outline-group-name').allTextContents(), ['Cue sheet', 'Rehearsal timer']);
    const points = backlog.locator('.plan-line');
    assert.deepEqual(await points.locator('.sentence').allTextContents(), ['Which cue ends the rehearsal?',
      'Nothing says what the timer shows when the stage clock is lost.', 'Pause keeps the time while the stage clock runs on.',
      'The bell is assumed to carry over the orchestra.']);
    assert.equal(await points.locator('.outline-glyph .tool-drawing').count(), 4);
    assert.equal(await points.locator('.author-mark').count(), 4);
    assert.equal(await backlog.locator('.entry-detail, .row-keys').count(), 0);
    await aligned(points.locator('.sentence'), 'Backlog sentences');
    await aligned(points.locator('.outline-glyph'), 'Backlog glyphs');
    await nothingCut(page);
    await page.locator('.part-list').evaluate((list) => list.closest('.project-page').scrollTo(0, 0));
    await shot('points');

    // A selected point shows its evidence in place and its keys; a path in the evidence stays whole.
    const point = backlog.locator('[data-element="' + gap + '"]');
    const before = await point.locator('.plan-line').boundingBox();
    await point.locator('.plan-line').click();
    assert.equal(await focused(page), gap);
    assert.deepEqual(await point.locator('.plan-line').boundingBox(), before, 'The pressed row stays under the pointer');
    const detail = point.locator('.entry-detail');
    assert.match(await detail.innerText(), /^Count down reads the stage clock/);
    await whole(detail, 'src/stage/clock.rs:88');
    // “Keys that say their outcome”: the point Claude Code raised is removed by its key, and shows as about to go while
    // the key has the pointer or the keyboard.
    assert.deepEqual(await point.locator('.row-keys button').allTextContents(), ['Remove this point⌥⌘Z', 'Show on board']);
    const remove = point.locator('.row-keys .take-back');
    await remove.hover();
    assert.equal(await point.getAttribute('data-outcome'), 'leaves');
    assert.equal(await point.locator('.plan-line .sentence').evaluate((e) => getComputedStyle(e).textDecorationLine), 'line-through');
    assert.equal(await remove.evaluate((e) => getComputedStyle(e).opacity), '1', 'the key fades with its point');
    await page.mouse.move(2, 2);
    assert.equal(await point.getAttribute('data-outcome'), null);
    await remove.focus();
    assert.equal(await point.getAttribute('data-outcome'), 'leaves', 'the keyboard on the key shows no preview');
    await remove.blur();
    const box = await point.locator('.entry-detail').boundingBox();
    assert.ok(box.width <= 440.5, 'The detail block is at most 440 px wide');
    const said = await point.locator('.plan-line .sentence').boundingBox();
    assert.ok(box.y >= said.y + said.height - 1 && Math.abs(box.x - said.x) < 1, 'The detail stands under its sentence, where the sentence starts');
    await nothingCut(page);
    await shot('detail');
    // The press takes the point back; the way back stands under the List with its key.
    await remove.click();
    const back = page.locator('.view-foot .way-back');
    await back.waitFor();
    assert.deepEqual(await back.evaluate((b) => [b.querySelector('.way-back-said').textContent, b.querySelector('.way-back-key').textContent]), ['Point removed', 'Put back the point⌘Z']);

    // Show on board: the board takes the pane, the camera glides to the point's part and frames it in the middle of the
    // free room at the reading zoom, selects it, and the ring stands from the glide's start through the camera's arrival.
    const watched = ringWatch(page, '.board-plane > [data-board-key="part/timer"]');
    await point.getByRole('button', { name: 'Show on board', exact: true }).click();
    const marked = await watched;
    assert.ok(['1', 'jump'].includes(marked.start) && marked.arrival === '1', 'The ring stands as the glide starts and when the camera arrives: ' + JSON.stringify(marked));
    const ring = page.locator('.board-plane > [data-ring][data-board-key="part/timer"]');
    await ring.waitFor();
    assert.match(await ring.getAttribute('class'), /\bselected\b/);
    await framedAtMiddle(page, 'part/timer');
    // The ring stands outside the card, unclipped by it.
    assert.deepEqual(await ring.evaluate((e) => {
      const s = getComputedStyle(e, '::after'), card = e.querySelector('.board-card').getBoundingClientRect(), box = e.getBoundingClientRect();
      return [s.borderTopStyle, s.borderTopWidth, parseFloat(s.top) < 0 && box.width >= card.width - 0.5 && getComputedStyle(e).overflow === 'visible'];
    }), ['solid', '1px', true], 'A hairline ring marks the card');
    await shot('board');
    await page.waitForFunction(() => !document.querySelector('[data-ring]'), null, { timeout: 4000 });

    // Back to the List: the rows that were open stand open and the point is still selected, its row has the keyboard.
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await point.locator('.entry-detail').waitFor();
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
    const watchedRow = ringWatch(page, '.board-plane [data-dock-key="' + cueNote + '"]');
    await note.getByRole('button', { name: 'Show on board', exact: true }).click();
    const markedRow = await watchedRow;
    assert.ok(['1', 'jump'].includes(markedRow.start) && markedRow.arrival === '1', 'The docked row\'s ring stands as the glide starts and when the camera arrives: ' + JSON.stringify(markedRow));
    const docked = page.locator('[data-ring].selected[data-dock-key="' + cueNote + '"]');
    await docked.waitFor();
    await framedAtMiddle(page, 'part/cues');
    const frameBox = await page.locator('.project-board').boundingBox(), cues = await page.locator('.board-plane > [data-board-key="part/cues"] .board-card').boundingBox();
    assert.ok(cues.x >= frameBox.x && cues.y >= frameBox.y && cues.x + cues.width <= frameBox.x + frameBox.width && cues.y + cues.height <= frameBox.y + frameBox.height, 'The note\'s part is in view');
    assert.deepEqual(await docked.evaluate((e) => {
      const s = getComputedStyle(e.querySelector(':scope > .entry-open') ?? e, '::after');
      return [s.borderTopStyle, s.borderTopWidth];
    }), ['solid', '1px'], 'A hairline ring marks the docked row');
    await page.waitForFunction(() => !document.querySelector('[data-ring]'), null, { timeout: 4000 });
    await page.getByRole('button', { name: 'List', exact: true }).click();
    assert.equal(await focused(page), cueNote);

    // A part's row: a press selects it and its key stands over the row's end without moving the row.
    const clock = page.locator('tr.outline-row').filter({ has: part('part/clock') });
    await clock.scrollIntoViewIfNeeded();
    const rest = await clock.boundingBox();
    await clock.locator('td[data-column=Drawn]').click();
    assert.match(await clock.getAttribute('class'), /\bselected\b/);
    assert.deepEqual(await clock.boundingBox(), rest, 'Selecting a part row moves nothing');
    const key = clock.locator('.row-end-key .btn');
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
    await clock.locator('td[data-column=Open]').dblclick();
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
    await clock.locator('.row-end-key .btn').waitFor();
    await page.mouse.move(2, 2);
    restsWhileWayBackGoes(await wayBackGoes(page, '.view-foot', 'tr.outline-row.selected', '.row-end-key .btn'), 'List');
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

/** With motion, the camera glides from where the board opens to the target, the ring standing from the glide's start;
 *  with reduced motion it stands there at once. */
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
    const watched = ringWatch(page, '.board-plane > [data-board-key="part/clock"]');
    await page.locator('.row-end-key .btn').click();
    assert.deepEqual(await watched, reduced ? { start: 'jump', arrival: '1' } : { start: '1', arrival: '1' }, 'The ring stands from the glide\'s start and when the camera arrives');
    await page.locator('.board-plane > [data-ring][data-board-key="part/clock"]').waitFor();
    await page.waitForTimeout(800);
    // A frame is its place to a hundredth of a pixel: an engine reports the same place with float noise far below anything drawn.
    const frames = (await page.evaluate(() => window.__camera)).map((m) => m.replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 100) / 100)));
    const distinct = [...new Set(frames)];
    if (reduced) assert.equal(distinct.length, 1, 'With reduced motion the camera jumps: ' + distinct.join(' | '));
    else assert.ok(distinct.length >= 4, 'The camera glides through the frames: ' + distinct.join(' | '));
    assert.equal(frames.at(-1), distinct.at(-1));
    assert.deepEqual(page.errors, []);
    console.log(name, reduced ? 'reduced motion: the camera jumps and the ring stands' : 'the camera glides to the part, the ring standing from the glide start');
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
