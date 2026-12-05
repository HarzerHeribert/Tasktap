// “Many views”, one entry in five readings: an entry selected in any reading of the plan (a part's canvas, the List,
// the Document, the Rules, the Record) is found, lit and in sight, in the reading the person switches to. Each reading
// is once the place the entry is selected and once the place it is found, on the Document's project
// (document-fixture.cjs).
// node scripts/one-entry-check.cjs [--webkit] [--pictures <dir>]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { finishMotion, nextFrames, waitPlaneSettled } = require('./certain.cjs');
const { documentScene, TIMER, FLOW } = require('./document-fixture.cjs');

const name = engine.name();
const flag = process.argv.indexOf('--pictures');
const out = flag > 0 ? path.resolve(process.argv[flag + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (s) => console.log(name + ': ' + s);
const RULE = 'decided/timer/warn-tone', ASSUMED = 'assumed/the-hall-is-quiet', POINT = 'challenge/0193a4b2-7c00-7000-8000-000000000001', CUES_RULE = 'decided/cues/order';

/** Whether `el` stands whole inside the visible part of the scroller or board that holds it. */
const inSight = (locator) => locator.evaluate((el) => {
  const room = el.closest('.project-board, .project-page').getBoundingClientRect(), r = el.getBoundingClientRect();
  return r.height > 0 && r.top >= room.top - 0.5 && r.bottom <= room.bottom + 0.5 && r.left >= room.left - 0.5 && r.right <= room.right + 0.5;
});
async function waitFor(fn, what) {
  while (!(await fn())) await new Promise((r) => setTimeout(r, 20));
}

(async () => {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  let browser, page;
  try {
    // A browser that cannot start ends the check at once, with the server closed.
    browser = await engine.launch();
    const scene = documentScene(), project = scene.id;
    page = await open(browser, { label: 'workspace', records: scene.records, url: server.url, query: '?project=' + project + '&tab=project', projectFixture: scene.fixtureCall,
      dpr: 2, viewport: { width: 1440, height: 900 }, init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(project) + ')' });
    page.setDefaultTimeout(0);
    const view = (label) => require('./part-list.cjs').chooseView(page, label);
    const toBoard = async () => {
      await page.locator('.path-heading .path-up').first().click();
      await page.locator('.board-worktable:not([data-scope])').waitFor();
    };
    const shot = async (label) => { if (out) await page.screenshot({ path: path.join(out, label + '-' + name + '.png') }); };
    // Found, and still in sight once the pictures above it have loaded and the drawings have taken their size.
    const found = async (what, locator) => {
      await locator.first().waitFor();
      await page.waitForFunction(() => !document.querySelector('.canvas-diagram-wait')
        && [...document.querySelectorAll('.project-document img, .board-plane img')].every((i) => i.complete)
        && [...document.querySelectorAll('.doc-picture')].every((p) => p.hasAttribute('data-sized') || p.querySelector('.failed')), null, { timeout: 0 });
      await waitPlaneSettled(page);
      await finishMotion(page);
      await waitFor(() => inSight(locator.first()), what + ' in sight');
      await nextFrames(page, 2);
      assert.ok(await inSight(locator.first()), what + ': the entry left the view while the reading settled');
      await shot(what);
    };
    await page.locator('.project-board').waitFor();

    // The Rules: the rule is selected there.
    await view('Rules');
    await page.locator('.rule-row[data-key="' + RULE + '"] .rule-select').click();
    assert.equal(await page.locator('.rule-row[data-key="' + RULE + '"]').getAttribute('data-selected'), 'true');
    // The Board: its badge on the rehearsal timer's canvas, opened.
    await page.locator('.project-rules .path-up').click();
    await page.locator('.board-worktable[data-scope="' + TIMER + '"]').waitFor();
    await found('1-canvas-from-rules', page.locator('.canvas-entry[data-entry="' + RULE + '"]'));
    assert.equal(await page.locator('.canvas-badge[aria-expanded=true]').count(), 1, 'the badge that counts the rule is not opened');
    assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), [RULE]);
    step('selected in the Rules, the rule is found on the Board as its badge on the rehearsal timer\'s canvas, opened');

    // The List: the row under its part. The Document: the paragraph. The Record: the line that wrote it.
    await toBoard();
    await view('List');
    await found('2-list-from-canvas', page.locator('[data-element="' + RULE + '"].selected'));
    step('the same rule, left on the canvas, is the List\'s row under its part, lit and in sight');
    await view('Document');
    await found('3-document-from-list', page.locator('.doc-entry[data-entry="' + RULE + '"][data-selected]'));
    assert.equal(await page.locator('.doc-outline-row[aria-current=true]').getAttribute('data-chapter'), TIMER, 'the outline does not stand on the rule\'s part');
    step('from the List, the Document opens on the same rule in the middle of its text');
    await page.locator('.project-document .path-up').click();
    await page.locator('.canvas-entry[data-entry="' + RULE + '"]').waitFor();
    await toBoard();
    await view('Record');
    const line = scene.lines.find((l) => l.place === RULE).id;
    await found('4-record-from-document', page.locator('.record-line[data-line="' + line + '"][data-pointed]'));
    step('from the Document, the Record opens the run that holds the rule\'s write and stands on that line');

    // The canvas as the place of selection: a point opened from its badge is the List's row.
    await page.locator('.project-record .path-up').click();
    await page.locator('.canvas-entry[data-entry="' + RULE + '"]').waitFor();
    // The flow with the rule's entry beside it is wider than the pane at reading size: the person moves the canvas until
    // the flow's badges are in view.
    const badge = page.locator('.board-plane > [data-board-key="' + FLOW + '"] .canvas-badge[data-kind=point]');
    const [b, v] = await Promise.all([badge.boundingBox(), page.locator('.project-board').boundingBox()]);
    await page.mouse.move(v.x + v.width / 2, v.y + v.height / 2);
    await page.mouse.wheel(Math.round(b.x - (v.x + 160)), 0);
    await nextFrames(page, 2);
    await waitPlaneSettled(page);
    await badge.click();
    await page.locator('.canvas-entry[data-entry="' + POINT + '"]').waitFor();
    await toBoard();
    await view('List');
    await found('5-list-from-canvas', page.locator('[data-element="' + POINT + '"].selected'));
    step('a point opened from its badge on a canvas is found in the List, lit and in sight');

    // The List as the place of selection: a rule of the cue sheet is the Document's paragraph.
    await page.locator('tr.outline-row', { hasText: 'Cue sheet' }).first().locator('.outline-chevron').click();
    await page.locator('[data-outline-content="part/cues"] .section-toggle', { hasText: 'Decisions' }).click();
    await page.locator('[data-element="' + CUES_RULE + '"] .plan-line').first().click();
    await page.locator('[data-element="' + CUES_RULE + '"].selected').waitFor();
    await view('Document');
    await found('6-document-from-list', page.locator('.doc-entry[data-entry="' + CUES_RULE + '"][data-selected]'));
    step('a rule selected in the List is found in the Document');

    // The Document as the place of selection: an assumption is the Rules' row under Assumptions.
    const words = page.locator('.doc-entry[data-entry="' + ASSUMED + '"] > .doc-words');
    await words.scrollIntoViewIfNeeded();
    await words.click();
    await page.locator('.project-document .path-up').click();
    await page.locator('.board-worktable[data-scope="' + TIMER + '"]').waitFor();
    await toBoard();
    await view('Rules');
    await found('7-rules-from-document', page.locator('.rule-row[data-key="' + ASSUMED + '"][data-selected]'));
    assert.equal(await page.getByRole('navigation', { name: 'Rules filter' }).getByRole('button', { name: /^Assumptions/ }).getAttribute('aria-pressed'), 'true');
    step('an assumption selected in the Document is found in the Rules under Assumptions');

    // The Record as the place of selection: the line of the bell's rule names it for the next reading.
    await page.locator('.project-rules .path-up').click();
    await page.locator('.board-worktable[data-scope="' + TIMER + '"]').waitFor();
    await toBoard();
    await view('Record');
    const bell = scene.lines.find((l) => l.place === 'decided/timer/bell');
    // “Craft”: a line stands in its run's well (the run shows its newest three until its key shows all), or is a surface
    // of its own.
    const row = page.locator('[data-line="' + bell.id + '"] .record-row');
    await page.locator('.record-run').first().waitFor();
    for (const more of await page.locator('.record-run > .craft-head .craft-key').all())
      if (!(await row.count()) && /^Show all/.test(await more.innerText())) await more.click();
    await row.click();
    await page.locator('.path-heading .path-up').first().click();
    await view('Document');
    await found('8-document-from-record', page.locator('.doc-entry[data-entry="decided/timer/bell"][data-selected]'));
    step('a rule whose line was pressed in the Record is found in the Document');

    assert.deepEqual(page.errors, []);
    console.log(name + ': the one entry check passed.');
  } catch (e) {
    if (out && page) await page.screenshot({ path: path.join(out, 'fail-' + name + '.png') }).catch(() => {});
    throw e;
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
