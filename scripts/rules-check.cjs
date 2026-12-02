// “Same page”, 3.4: the Rules view and the Record grouped by run, driven in the built window. --webkit runs WebKit.
const assert = require('node:assert/strict');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { rank } = require('./depth.cjs');
const { serve, open } = require('./motion-pages.cjs');
const { now } = require('./craft-scenes.cjs');
const { rulesScene } = require('./rules-fixtures.cjs');

// Blocks stand one under the other with no space between them in the text: join them as a reader hears them.
const said = (el) => {
  const spoken = (e) => (e.children.length > 1 ? [...e.children].map(spoken).join(' ') : e.textContent).replace(/\s+/g, ' ').trim();
  return spoken(el);
};
const text = (locator) => locator.evaluate(said);
async function waitFor(fn, what, tries = 100) {
  for (let n = 0; n < tries; n++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 40)); }
  throw new Error('waited in vain: ' + what);
}
const texts = (locator) => locator.evaluateAll((els) => els.map((el) => {
  const spoken = (e) => (e.children.length > 1 ? [...e.children].map(spoken).join(' ') : e.textContent).replace(/\s+/g, ' ').trim();
  return spoken(el);
}));

/** The Rules view opened from the tab row of a project of eight rules and four assumptions. */
async function openRules(browser, url, width = 1280, scene = rulesScene()) {
  const page = await open(browser, { label: 'workspace', records: scene.records, url, projectFixture: scene.fixtureCall,
    query: '?project=' + scene.id + '&tab=project', fixed: new Date(now), dpr: 1, viewport: { width, height: 800 } });
  page.setDefaultTimeout(8000);
  const nav = page.getByRole('navigation', { name: 'Plan view' });
  await nav.getByRole('button', { name: 'Rules', exact: true }).click();
  await page.getByRole('region', { name: 'Rules', exact: true }).waitFor();
  return { page, scene, nav };
}

async function checkRules(browser, url) {
  const { page, scene, nav } = await openRules(browser, url);
  const { RULES } = scene;
  try {
    // The tab row offers Rules between List and Record.
    const view = page.getByRole('region', { name: 'Rules', exact: true });
    const group = (name) => view.locator('.rule-group[aria-label="' + name + '"]');
    const row = (key) => view.locator('.rule-row[data-key="' + key + '"]');

    // Groups by what the rule binds: the whole project, each part in the board's order, then rules that bind no one.
    assert.deepEqual(await texts(view.locator('.rule-group > header')), ['Whole project 2', 'Rehearsal timer 3', 'Cue sheet 1', 'No ground 2']);
    assert.deepEqual(await texts(view.locator('.plan-view-switch button')), ['All 8', 'Yours 3', 'Proven 3', 'Assumptions 4']);
    assert.deepEqual(await texts(view.locator('.rules-head span')), ['', 'Rule', 'Ground']);
    assert.deepEqual(await texts(view.locator('[data-ground=none] .rule-ground')), ['Cue sheet', 'Stage clock'], 'A rule without a ground names what it would bind');

    // The ground beside every rule.
    assert.equal(await text(row(RULES.own).locator('.rule-ground')), 'You');
    assert.equal(await text(row(RULES.own).locator('.mark-column')), '', 'The person\'s own rule carries no agent mark');
    assert.equal(await row(RULES.long).locator('.author-mark').count(), 1, 'An agent\'s rule carries its mark');
    assert.equal(await text(row(RULES.long).locator('.ground-who')), 'You said');
    assert.equal(await text(row(RULES.long).locator('.rule-quote')), '“' + scene.LONG + '”', 'The quote is the typed words exactly as stored');
    assert.equal(await text(row(RULES.short).locator('.rule-ground')), 'You said “' + scene.SHORT + '”');
    assert.equal(await text(row(RULES.proof).locator('.rule-ground')), 'Proven The notarised bundle was rejected at 9 MB.');
    assert.equal(await text(row(RULES.line).locator('.rule-ground')), 'Proven Codex decided “Pause keeps the remaining time when the window closes.”', 'A record line reads as what it says');
    assert.equal(await text(row(RULES.code).locator('.rule-ground')), 'Proven src/stage/clock.rs:88');
    const fonts = await page.evaluate((key) => {
      const r = document.querySelector('.rule-row[data-key="' + key + '"]');
      return [getComputedStyle(r.querySelector('code.ground-code')).fontFamily, getComputedStyle(r.querySelector('.rule-select')).fontFamily];
    }, RULES.code);
    assert.notEqual(fonts[0], fonts[1], 'A path and line stand in the code face');
    assert.match(fonts[0], /mono/i);

    // A long quote shows three lines and opens in place; a short one has nothing to open.
    const quote = row(RULES.long).locator('.rule-quote');
    const measure = () => quote.evaluate((el) => { const w = el.firstElementChild; return { shown: w.clientHeight, whole: w.scrollHeight, line: parseFloat(getComputedStyle(w).lineHeight), open: el.getAttribute('aria-expanded') }; });
    let q = await measure();
    assert.ok(q.whole > q.shown + 1 && q.shown <= q.line * 3 + 1 && q.shown >= q.line * 3 - 1, 'A long quote is cut at three lines: ' + JSON.stringify(q));
    assert.equal(q.open, 'false');
    await quote.click();
    q = await measure();
    assert.equal(q.open, 'true');
    assert.ok(q.shown >= q.whole - 1 && q.shown > q.line * 3 + 1, 'The long quote opens in place whole: ' + JSON.stringify(q));
    assert.equal(await row(RULES.long).getAttribute('data-selected'), null, 'Opening a quote does not select its rule');
    await quote.click();
    assert.equal((await measure()).open, 'false');
    assert.equal(await row(RULES.short).locator('.rule-quote').getAttribute('aria-expanded'), null, 'A short quote has nothing to open');

    // Rules without a ground stand last under their own heading; their sentence reads in the bright tone as every
    // other (“Readable at every zoom”: what a person reads is never the quiet tone).
    assert.deepEqual(await view.locator('[data-ground=none] .rule-select').evaluateAll((els) => els.map((e) => e.closest('.rule-group').getAttribute('aria-label'))), ['No ground', 'No ground']);
    const grey = await page.evaluate(() => {
      const luminance = (el) => getComputedStyle(el).color.match(/\d+(\.\d+)?/g).slice(0, 3).reduce((a, b) => a + Number(b), 0);
      return [luminance(document.querySelector('[data-ground=none] .rule-select')), luminance(document.querySelector('[data-ground=you] .rule-select'))];
    });
    assert.equal(grey[0], grey[1], 'A rule without a ground is drawn in a quieter tone: ' + grey);

    // One column for sentences and one for grounds.
    const lefts = async (selector) => (await view.locator(selector).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left))));
    assert.equal(new Set(await lefts('.rule-select')).size, 1, 'Sentences start at one place');
    assert.equal(new Set(await lefts('.rule-ground')).size, 1, 'Grounds start at one place');

    // The filters, each with its rows; assumptions never mix with rules.
    const filter = (label) => view.locator('.plan-view-switch button', { hasText: label });
    await filter('Yours').click();
    assert.deepEqual(await view.locator('.rule-row').evaluateAll((els) => els.map((e) => e.dataset.key)), [RULES.own, RULES.long, RULES.short]);
    assert.deepEqual(await texts(view.locator('.rule-group > header')), ['Whole project 2', 'Cue sheet 1']);
    await filter('Proven').click();
    assert.deepEqual(await view.locator('.rule-row').evaluateAll((els) => els.map((e) => e.dataset.key)), [RULES.proof, RULES.line, RULES.code]);
    assert.deepEqual(await texts(view.locator('.rule-group > header')), ['Rehearsal timer 3']);
    await filter('Assumptions').click();
    assert.deepEqual(await texts(view.locator('.rule-group > header')), ['Rehearsal timer 2', 'Cue sheet 1', 'Export 1']);
    assert.equal(await view.locator('.rule-row .author-mark').count(), 4, 'Each assumption carries its writer\'s mark');
    assert.equal(await view.locator('.rule-row[data-key^="decided/"]').count(), 0);
    assert.deepEqual(await texts(view.locator('.rules-head span')), ['', 'Assumption', 'Writer']);
    await filter('All').click();
    assert.equal(await view.locator('.rule-row[data-key^="assumed/"]').count(), 0, 'All lists the rules and no assumption');

    // A selected rule shows two keys in place: no approval, no answer field. The arrow keys move between rows.
    const first = view.locator('.rule-select').first();
    await first.focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement.closest('.rule-row').dataset.key), RULES.long, 'Down moves to the next rule');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    assert.equal(await row(RULES.own).getAttribute('data-selected'), 'true');
    assert.deepEqual(await texts(row(RULES.own).locator('.rule-keys .btn')), ['Remove this rule', 'Add to my message']);
    assert.equal(await row(RULES.own).locator('input,textarea').count(), 0, 'A selected rule asks for nothing');
    await page.keyboard.press('Escape');
    assert.equal(await row(RULES.own).getAttribute('data-selected'), null, 'Escape lets go of the row');
    assert.equal(await view.count(), 1, 'and keeps the view');

    // Add to my message: the entry becomes the chip in the task field; nothing is written or sent.
    await row(RULES.proof).locator('.rule-select').click();
    assert.equal(await view.locator('.rule-keys').count(), 1, 'One rule is selected at a time');
    const writes = scene.calls.length;
    await row(RULES.proof).getByRole('button', { name: 'Add to my message' }).click();
    const chip = page.locator('.board-task-chip');
    await chip.waitFor();
    assert.match(await text(chip), /Bundle edge/);
    assert.equal(scene.calls.length, writes, 'Add to my message wrote to the plan');

    // “Keys that say their outcome”. Claude Code changed the bundle's rule: its key undoes that change, and while the
    // key has the pointer or the keyboard the earlier sentence stands in the rule's place without moving the row.
    const undo = row(RULES.proof).locator('.rule-take-back');
    await undo.waitFor();
    assert.equal(await text(undo), 'Undo Claude Code’s change ' + (await undo.locator('kbd').textContent()).trim());
    const was = row(RULES.proof).locator('.foretold-was');
    await was.waitFor({ state: 'attached' });
    // The key appears where Add to my message stood, under the pointer that pressed it: the pointer leaves it first.
    await page.mouse.move(2, 2);
    const height = (await row(RULES.proof).boundingBox()).height;
    assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'hidden');
    // The key came in beside Add to my message, where the pointer may already rest: the pointer comes onto it.
    await page.mouse.move(2, 2);
    await undo.hover();
    assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'visible', 'the earlier sentence does not stand in place on hover');
    assert.equal(await text(was), 'The notarised bundle stays under 10 MB.');
    assert.equal((await row(RULES.proof).boundingBox()).height, height, 'the row moved while the earlier sentence showed');
    await page.mouse.move(2, 2);
    assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'hidden');
    await undo.focus();
    assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'visible', 'the keyboard on the undo key shows no earlier sentence');
    await undo.blur();
    await undo.click();
    await waitFor(() => scene.calls.some((c) => c.name === 'plan.take_back'), 'the change undone');
    assert.equal(scene.calls.filter((c) => c.name === 'plan.take_back').at(-1).args.record, 'record-bundle', 'The undo took back another write than the change');
    const back = view.locator('.view-foot .way-back');
    await back.waitFor();
    assert.equal(await text(back.locator('.way-back-said')), 'Change undone');
    assert.equal(await text(back.locator('.way-back-key')), 'Put back the change ' + (await back.locator('kbd').textContent()).trim());

    // The person's own rule is removed; an agent's new rule is removed through the write that made it. While the key
    // has the pointer, the rule shows as about to go; after the press the way back stands and ⌘Z takes it.
    await row(RULES.own).locator('.rule-select').click();
    const remove = row(RULES.own).getByRole('button', { name: 'Remove this rule' });
    await remove.hover();
    assert.equal(await row(RULES.own).getAttribute('data-outcome'), 'leaves');
    assert.equal(await row(RULES.own).locator('.rule-select').evaluate((e) => getComputedStyle(e).textDecorationLine), 'line-through');
    assert.ok(Number(await row(RULES.own).locator('.rule-select').evaluate((e) => getComputedStyle(e).opacity)) < 0.6, 'the rule does not fade');
    await remove.click();
    const removal = scene.calls.find((c) => c.name === 'plan.write');
    assert.deepEqual(removal?.args.edit, { kind: 'remove', at: RULES.own }, 'The person\'s own rule is removed');
    await waitFor(async () => (await text(back.locator('.way-back-said')).catch(() => '')) === 'Rule removed', 'the way back after the removal');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
    await waitFor(() => scene.calls.filter((c) => c.name === 'plan.take_back').at(-1).args.record === 'record-plan.write', 'Put back the rule with ⌘Z');
    await row(RULES.line).locator('.rule-select').click();
    const agents = row(RULES.line).locator('.rule-take-back');
    await agents.waitFor();
    assert.equal(await text(agents), 'Remove this rule ' + (await agents.locator('kbd').textContent()).trim());
    await agents.click();
    await waitFor(() => scene.calls.filter((c) => c.name === 'plan.take_back').at(-1).args.record === 'record-rule', 'An agent\'s rule is taken back through the write that made it');

    // A proof travels to its board; a record line opens the Record at that line, reading on to it.
    await row(RULES.line).locator('.ground-link').click();
    await page.getByRole('region', { name: 'Project record' }).waitFor();
    const target = page.locator('[data-line="record-rule"]');
    // The Record stands on the line in the render after the one that read it, so the line may show a frame before.
    await target.and(page.locator('[data-pointed="true"]')).waitFor({ timeout: 5000 })
      .catch(async () => assert.equal(await target.getAttribute('data-pointed'), 'true', 'The record stands on the grounding line'));
    assert.ok(await target.locator('.record-row').evaluate((el) => el === document.activeElement), 'and the keyboard is on it');
    assert.ok(await target.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'in view');
    await page.locator('.project-record .path-up').click();
    await nav.getByRole('button', { name: 'Rules', exact: true }).click();
    await row(RULES.proof).locator('.ground-link').click();
    await page.locator('.project-board').waitFor();
    assert.equal(await page.getByRole('region', { name: 'Rules', exact: true }).count(), 0, 'A proof leaves the rules for the board');

    assert.deepEqual(page.errors, []);
  } finally { await page.context().close(); }
}

async function checkRecord(browser, url) {
  const scene = rulesScene();
  const page = await open(browser, { label: 'workspace', records: scene.records, url, projectFixture: scene.fixtureCall,
    query: '?project=' + scene.id + '&tab=project', fixed: new Date(now), dpr: 1, viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(8000);
  try {
    await page.getByRole('navigation', { name: 'Plan view' }).getByRole('button', { name: 'Record', exact: true }).click();
    const view = page.getByRole('region', { name: 'Project record' });
    await view.locator('.record-run').first().waitFor();
    const heads = view.locator('.record-run-head .record-row');
    assert.deepEqual(await heads.evaluateAll((els) => els.map((e) => e.querySelector('.record-who').textContent + ' ' + e.querySelector('.record-action').textContent)),
      ['You moved 3 things', 'Claude Code changed the detail of 9 points', 'Codex raised 7 points'], 'Consecutive lines of one writer and action are one row that counts them');
    assert.equal(await view.locator('.record-run').count(), 3);
    assert.equal(await view.locator('.record-day > .record-line').count(), 1, 'a single line stays a single row');
    const stamp = await heads.first().locator('time').getAttribute('datetime');
    assert.equal(stamp, new Date(now - 60000).toISOString(), 'A run states the time of its newest line');
    assert.equal(await heads.first().getAttribute('aria-expanded'), 'false');
    assert.equal(await view.locator('.record-run-lines').count(), 0, 'A run starts closed');

    // Opened: its lines stand indented with their own key, the first three and then a row that opens the rest.
    await heads.nth(1).click();
    const lines = view.locator('.record-run[data-count="9"] .record-run-lines');
    assert.equal(await heads.nth(1).getAttribute('aria-expanded'), 'true');
    assert.equal(await lines.locator('.record-line:not(.record-more) .record-row').count(), 3);
    assert.equal(await text(lines.locator('.record-more')), '6 more');
    const heading = await heads.nth(1).locator('.record-who').boundingBox(), inner = await lines.locator('.record-who').first().boundingBox();
    assert.ok(inner.x > heading.x + 16, 'Opened lines are indented under their run');
    // The run's row states the writer once; its lines keep the writer's mark and leave the name out.
    assert.deepEqual(await lines.locator('.record-line:not(.record-more) .record-who').evaluateAll((els) => els.map((e) => e.textContent.trim())), ['', '', ''],
      'an opened run repeats the writer\'s name on its lines');
    assert.equal(await lines.locator('.record-line:not(.record-more) .record-who .mark-column svg').count(), 3, 'each line of a run keeps its writer\'s mark');
    const key = lines.locator('.record-line').first();
    await key.hover();
    // A line that changed a point's detail undoes Claude Code's change; while the key has the pointer, the line shows
    // as the one taken back; after the press the way back stands.
    assert.equal(await text(key.locator('.take-back')), 'Undo Claude Code’s change ' + (await key.locator('.take-back kbd').textContent()).trim());
    await key.locator('.take-back').hover();
    assert.equal(await key.getAttribute('data-outcome'), 'leaves');
    assert.equal(await key.locator('.record-action').evaluate((e) => getComputedStyle(e).textDecorationLine), 'line-through');
    await key.locator('.take-back').click();
    await page.waitForTimeout(100);
    assert.equal(scene.calls.filter((c) => c.name === 'plan.take_back').at(-1).args.record, 'record-3', 'A line in a run takes back its own write');
    const recordBack = view.locator('.view-foot .way-back');
    await recordBack.waitFor();
    assert.equal(await text(recordBack.locator('.way-back-said')), 'Change undone');
    await lines.locator('.record-more .record-row').click();
    assert.equal(await lines.locator('.record-line:not(.record-more)').count(), 9, 'The rest opens in place');
    assert.equal(await lines.locator('.record-more').count(), 0);
    await heads.nth(1).click();
    assert.equal(await view.locator('.record-run-lines').count(), 0, 'and the run closes again');

    // Earlier entries continue a run of the page before. Its key is borderless and tinted, as the house's keys are, and
    // wears the depth of an ordinary key: its ring, top highlight and contact shadow (tokens.css, Depth by rank).
    const earlier = page.getByRole('button', { name: 'Earlier entries' });
    const look = await earlier.evaluate((b) => { const s = getComputedStyle(b); return { shadow: s.boxShadow, border: s.borderTopWidth, ground: s.backgroundColor }; });
    assert.deepEqual([rank(look.shadow), look.border], ['key', '0px'], 'Earlier entries is not an ordinary key ' + JSON.stringify(look));
    assert.notEqual(look.ground, 'rgba(0, 0, 0, 0)', 'Earlier entries is tinted');
    await earlier.click();
    await view.locator('.record-run[data-count="10"]').waitFor();
    assert.equal(await view.locator('.record-run[data-count="10"] .record-action').textContent(), 'raised 10 points', 'A run continues over the page it was read in');
    assert.equal(await view.locator('.record-run').count(), 3);

    // The filters keep working; Decisions is now called Rules.
    const names = await texts(view.locator('.plan-view-switch button'));
    assert.deepEqual(names, ['All', 'Rules']);
    await view.getByRole('button', { name: 'Rules', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.record-row').length === 2);
    assert.equal(await view.locator('.record-run').count(), 0, 'Each rule line is one row');
    await view.getByRole('button', { name: 'All', exact: true }).click();
    await view.locator('.record-run').first().waitFor();

    assert.deepEqual(page.errors, []);
  } finally { await page.context().close(); }
}

async function checkNarrow(browser, url) {
  const { page, scene } = await openRules(browser, url, 560);
  try {
    const view = page.getByRole('region', { name: 'Rules', exact: true });
    const overflow = () => page.evaluate(() => [...document.querySelectorAll('.project-rules *')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > document.querySelector('.project-page').getBoundingClientRect().right + 1).map((e) => e.className || e.tagName));
    assert.deepEqual(await overflow(), [], 'Nothing runs out of the pane at 560 pixels');
    const row = view.locator('.rule-row[data-key="' + scene.RULES.long + '"]');
    const [sentence, ground] = await Promise.all([row.locator('.rule-select').boundingBox(), row.locator('.rule-ground').boundingBox()]);
    assert.ok(ground.y >= sentence.y + sentence.height - 1 && Math.abs(ground.x - sentence.x) < 1, 'The ground stands under its sentence when the pane is narrow');
    await page.getByRole('navigation', { name: 'Rules filter' }).waitFor();
  } finally { await page.context().close(); }
}

/** The rules project whose answers the check holds back: `hold` keeps the record's answers until `release`, `phase` A
 *  answers Claude Code's change to the bundle's rule with a change that kept its sentence, and `wake` delivers the next
 *  revision of the plan, so the window reads the rule's newest write again. */
function lateScene() {
  const scene = rulesScene(), base = scene.fixtureCall;
  const ctl = { hold: false, held: [], phase: 'B', wake: undefined, release() { this.hold = false; for (const go of this.held.splice(0)) go(); } };
  const kept = '## Bundle edge\nKey: decided/bundle-edge\nBy: claude\nAt: part/timer\nBecause: proof/timer/old-bundle\n\nThe notarised bundle stays under 9 MB.\n';
  scene.fixtureCall = (name, args = {}) => {
    if (name === 'plan.read' && args.since != null && !args.cursor)
      return new Promise((done) => { ctl.wake = () => done({ ...scene.plan, rev: args.since + 1, record_version: String(args.since + 1) }); });
    if (name === 'plan.record') {
      const answer = () => {
        const r = base(name, args);
        return { ...r, lines: r.lines.map((l) => (l.id === 'record-bundle' && ctl.phase === 'A' ? { ...l, blocks: [{ ...l.blocks[0], previous: kept }] } : l)) };
      };
      return ctl.hold ? new Promise((done) => ctl.held.push(() => done(answer()))) : answer();
    }
    return base(name, args);
  };
  return { scene, ctl };
}

/** “Keys that say their outcome”: the preview is what the key with the pointer or the keyboard would change, whenever
 *  the page draws it. Under load the rule's newest write is read after the pointer already rests where the undo key
 *  appears, and the earlier sentence is drawn a render after the key; and an agent's next write can draw the earlier
 *  sentence while the pointer or the keyboard is already on the key. Each time the earlier sentence stands in place
 *  without the pointer moving, and goes when the pointer or the keyboard leaves. */
async function checkLateEarlier(browser, url) {
  const visible = (was) => async () => (await was.count()) === 1 && (await was.evaluate((e) => getComputedStyle(e).visibility)) === 'visible';
  {
    const { scene, ctl } = lateScene();
    const { page } = await openRules(browser, url, 1280, scene);
    try {
      const view = page.getByRole('region', { name: 'Rules', exact: true }), row = view.locator('.rule-row[data-key="' + scene.RULES.proof + '"]');
      await view.locator('.rule-row[data-key="' + scene.RULES.line + '"] .ground-link', { hasText: 'Codex decided' }).waitFor();
      ctl.hold = true;
      await row.locator('.rule-select').click();
      const add = row.getByRole('button', { name: 'Add to my message' }), at = await add.boundingBox();
      await add.click();
      await waitFor(() => ctl.held.length > 0, 'the rule\'s newest write being read');
      assert.equal(await row.locator('.rule-take-back').count(), 0, 'the undo key stood before its write was read');
      ctl.release();
      const undo = row.locator('.rule-take-back');
      await undo.waitFor();
      const key = await undo.boundingBox(), x = at.x + at.width / 2, y = at.y + at.height / 2;
      assert.ok(x >= key.x && x <= key.x + key.width && y >= key.y && y <= key.y + key.height, 'the undo key did not appear under the resting pointer');
      const was = row.locator('.foretold-was');
      await waitFor(visible(was), 'the earlier sentence standing in place while the pointer rests on the undo key that appeared under it');
      assert.equal(await row.getAttribute('data-outcome'), 'returns');
      await page.mouse.move(2, 2);
      assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'hidden', 'the earlier sentence stays after the pointer left');
      assert.equal(await row.getAttribute('data-outcome'), null);
      assert.deepEqual(page.errors, []);
    } finally { await page.context().close(); }
  }
  for (const by of ['pointer', 'keyboard']) {
    const { scene, ctl } = lateScene();
    ctl.phase = 'A';
    const { page } = await openRules(browser, url, 1280, scene);
    try {
      const view = page.getByRole('region', { name: 'Rules', exact: true }), row = view.locator('.rule-row[data-key="' + scene.RULES.proof + '"]');
      await row.locator('.rule-select').click();
      const undo = row.locator('.rule-take-back');
      await undo.waitFor();
      assert.equal(await text(undo), 'Undo Claude Code’s change ' + (await undo.locator('kbd').textContent()).trim());
      assert.equal(await row.locator('.foretold').count(), 0, 'a change that kept the sentence has an earlier sentence');
      if (by === 'pointer') await undo.hover();
      else await undo.focus();
      assert.equal(await row.getAttribute('data-outcome'), 'returns');
      // Claude Code's newest write, read again after the next revision, changed the sentence: it is drawn now.
      ctl.phase = 'B';
      await waitFor(() => !!ctl.wake, 'the window waiting for the next revision');
      ctl.wake();
      const was = row.locator('.foretold-was');
      await was.waitFor({ state: 'attached' });
      assert.equal(await text(was), 'The notarised bundle stays under 10 MB.');
      await waitFor(visible(was), 'the earlier sentence drawn while the ' + by + ' is on the undo key standing in place');
      if (by === 'pointer') await page.mouse.move(2, 2);
      else await undo.blur();
      assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'hidden', 'the earlier sentence stays after the ' + by + ' left');
      assert.deepEqual(page.errors, []);
    } finally { await page.context().close(); }
  }
}

(async () => {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  try {
    const browser = await engine.launch();
    try {
      await checkRules(browser, server.url);
      await checkRecord(browser, server.url);
      await checkNarrow(browser, server.url);
      await checkLateEarlier(browser, server.url);
    } finally { await browser.close(); }
    console.log(engine.name() + ' passed the Rules view and the Record grouped by run.');
  } finally { await server.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
