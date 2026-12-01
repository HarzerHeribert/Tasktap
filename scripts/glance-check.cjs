// “Same page”, 3.5: the project at a glance shows facts, not stages. Drives the built window: a part's card on the
// board (name, thumbnails, counts, the agent working there, entries new to this device), a part nobody has drawn for,
// the List's Drawn column, the project's head, and the absence of the stage ladder and of Agreed in every Project view.
// node scripts/glance-check.cjs [--webkit] [--pictures <dir>]  (ui/dist must be built; --pictures keeps the photographs).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { fixture, now } = require('./craft-scenes.cjs');
const { glancePlan, glanceFiles, parts } = require('./glance-fixture.cjs');

const name = engine.name();
const flag = process.argv.indexOf('--pictures');
const out = flag > 0 ? process.argv[flag + 1] : undefined;
const { S, C, M, W, P, R } = parts;

async function start(browser, url, screen, viewport) {
  const scene = fixture('normal', screen);
  glancePlan(scene.plan);
  glanceFiles(scene.records, scene.project.folder);
  const query = '?project=' + scene.id + '&tab=project';
  const page = await open(browser, {
    label: 'workspace', records: scene.records, url, query, projectFixture: scene.fixtureCall, dpr: 2, fixed: new Date(now), viewport,
    init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(scene.id) + ')',
  });
  page.setDefaultTimeout(12000);
  return page;
}
const settle = (page) => page.evaluate(() => new Promise((done) => {
  let last = '', still = 0, n = 0;
  const tick = () => {
    const plane = document.querySelector('.board-plane');
    const t = plane ? getComputedStyle(plane).transform : '';
    const loaded = [...document.querySelectorAll('.board-plane img, .part-list img')].every((i) => i.complete);
    still = t === last && loaded ? still + 1 : 0;
    last = t;
    if (still >= 8 || ++n > 300) done(); else requestAnimationFrame(tick);
  };
  tick();
}));
const shot = async (target, label) => {
  if (!out) return;
  fs.mkdirSync(out, { recursive: true });
  await target.screenshot({ path: path.join(out, label + '-' + name + '.png') });
};
const card = (page, key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
const text = (l) => l.evaluate((e) => e.innerText.replace(/\s+/g, ' ').trim());
const rect = (l) => l.evaluate((e) => e.getBoundingClientRect().toJSON());

/** The stage ladder and the Agreed mark are drawn nowhere: no element, no word. */
async function noStages(page, where) {
  const found = await page.evaluate(() => ({
    elements: document.querySelectorAll('.stage-line,.stage-mark,.part-stage,.agreed-mark,.agreed-check,[aria-label*="tested yes"]').length,
    text: document.body.innerText,
  }));
  assert.equal(found.elements, 0, where + ': a stage mark or an Agreed mark is drawn');
  for (const word of ['Sketched', 'Tested', 'Agreed', 'Building', 'parts tested', 'part tested', 'lines written', 'Read stages']) {
    assert.ok(!found.text.includes(word), where + ': the word "' + word + '" is on the page');
  }
  assert.ok(!/(^|\n)Drawn(\n|$)/.test(found.text.replace(/\n\s*\n/g, '\n')) || where === 'list', where + ': Drawn stands alone as a stage word');
}

async function board(browser, url, width) {
  const page = await start(browser, url, 'board', { width, height: 900 });
  try {
    await page.locator('.part-card').first().waitFor();
    await settle(page);
    // 1. Each card shows facts. The purpose sentence, the ladder and the check are gone from it.
    const words = {
      [S]: { counts: '3 mockups, 1 flow', thumbs: 3, live: '' },
      [C]: { counts: '2 diagrams, 1 proof, 2 rules', thumbs: 3, live: '' },
      [M]: { counts: '3 mockups', thumbs: 3, live: 'Claude Code is working here5 new' },
      [W]: { counts: '1 mockup, 1 flow, 1 open point', thumbs: 2, live: 'Codex is working here' },
      [P]: { counts: '1 flow', thumbs: 1, live: '' },
    };
    const title = { [S]: 'Project surface', [C]: 'Core', [M]: 'Menu bar icon', [W]: 'Workspace window', [P]: 'Speech', [R]: 'Record' };
    for (const [key, w] of Object.entries(words)) {
      const c = card(page, key);
      assert.equal(await text(c.locator('.glance-name')), title[key]);
      assert.equal((await text(c.locator('.glance-words'))), w.counts, key + ' counts');
      assert.equal(await c.locator('.glance-thumb').count(), w.thumbs, key + ' thumbnails');
      assert.equal((await c.locator('.glance-live').count() ? await c.locator('.glance-live').evaluate((e) => e.textContent.replace(/\s+/g, ' ').trim()) : ''), w.live.replace('here5', 'here5'), key + ' live line');
      assert.equal(await c.locator('.glance[data-bare]').count(), 0, key + ' is not bare');
    }
    // The open point of the window is a count in plain words in the line of counts, with no dot and no code face; the
    // working agents have their marks.
    assert.equal(await card(page, W).locator('.glance-counts .challenge-count, .glance-counts code, .glance-counts [class*=dot]').count(), 0, 'the open points are words in the line of counts');
    assert.equal(await card(page, M).locator('.glance-new').textContent(), '5 new');
    assert.equal(await card(page, M).locator('.glance-working .amark').count(), 1, 'the agent mark stands before the working words');
    assert.equal(await card(page, S).locator('.glance-live').count(), 0, 'no live line without an agent or new entries');
    // Thumbnails: a mock shows its picture reduced, the others a small drawing per kind.
    assert.equal(await card(page, S).locator('.glance-thumb[data-kind=mock] img').count(), 2 + 1, 'the three mocks show their pictures');
    assert.deepEqual(await card(page, C).locator('.glance-thumb').evaluateAll((l) => l.map((e) => e.dataset.kind)), ['states', 'architecture', 'proof']);
    assert.equal(await card(page, C).locator('.glance-thumb svg').count(), 3, 'a flow, states, an architecture and a proof are drawn as glyphs');
    // The card holds none of the old content.
    for (const key of [S, C, M, W, P, R]) {
      const c = card(page, key);
      assert.equal(await c.locator('.board-copy,.part-stage,.agreed-mark,.part-faces').count(), 0, key + ' has old content');
    }
    for (const sentence of ['Show the plan to the person.', 'Keep the plan and serve it.', 'Hold the panes.']) assert.ok(!(await page.locator('.board-plane').innerText()).includes(sentence), 'purpose sentence on a card: ' + sentence);
    // 2. A part nobody has drawn for is only its name, drawn quieter: no thumbnails, no slots, no counts, no invitation.
    const bare = card(page, R);
    assert.equal(await text(bare), 'Record');
    assert.equal(await bare.locator('.glance[data-bare]').count(), 1);
    assert.equal(await bare.locator('.glance-thumbs,.glance-thumb,.glance-counts,.glance-live,button:not(.board-card),a').count(), 0);
    assert.equal(await bare.locator('.board-card').evaluate((e) => getComputedStyle(e).borderTopStyle), 'dashed', 'a bare part is drawn quieter');
    // 3. The arrows between parts stay.
    assert.equal(await page.locator('.board-plane [data-edge]').count(), 3, 'the three arrows between parts');
    assert.deepEqual((await page.locator('.board-plane [data-edge]').evaluateAll((l) => l.map((e) => e.textContent.trim()))).sort(), ['feeds', 'holds', 'reads']);
    // 4. One size class per content, edges and baselines aligned, nothing cut or pushed.
    const box = async (key) => {
      const c = card(page, key), r = await rect(c.locator('.board-card'));
      const offset = async (sel) => c.locator(sel).count().then(async (n) => n ? (await rect(c.locator(sel).first())).top - r.top : null);
      return { r, name: await offset('.glance-name'), nameLeft: (await rect(c.locator('.glance-name'))).left - r.left, thumbs: await offset('.glance-thumbs'), counts: await offset('.glance-counts') };
    };
    const boxes = Object.fromEntries(await Promise.all([S, C, M, W, P, R].map(async (k) => [k, await box(k)])));
    const widths = new Set(Object.values(boxes).map((b) => b.r.width.toFixed(1)));
    assert.equal(widths.size, 1, 'every card has the same width: ' + [...widths]);
    const unbare = [S, C, M, W, P].map((k) => boxes[k]);
    assert.equal(new Set(unbare.map((b) => b.name.toFixed(1))).size, 1, 'names stand at one height in every card');
    assert.equal(new Set(unbare.map((b) => b.nameLeft.toFixed(1))).size, 1, 'names start at one edge in every card');
    assert.equal(new Set(unbare.map((b) => b.thumbs.toFixed(1))).size, 1, 'thumbnails stand at one height in every card');
    assert.equal(new Set(unbare.map((b) => b.counts.toFixed(1))).size, 1, 'counts stand at one height in every card');
    const lefts = await card(page, S).locator('.glance-thumb').evaluateAll((l) => l.map((e) => e.getBoundingClientRect().left));
    assert.ok(Math.abs(lefts[0] - (await rect(card(page, S).locator('.glance-name'))).left) < 1, 'thumbnails start at the name\'s edge');
    // The same content gives the same size class.
    assert.ok(Math.abs(boxes[S].r.height - boxes[C].r.height) < 1, 'surface and core have the same content rows and the same height');
    const cut = await page.locator('.part-card').evaluateAll((cards) => cards.flatMap((c) => [...c.querySelectorAll('.glance-name,.glance-words,.glance-live,.glance-live span')]
      .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > c.getBoundingClientRect().right - 8).map((e) => e.textContent)));
    assert.deepEqual(cut, [], 'cut or overflowing words in a card');
    const midword = await page.locator('.glance').evaluateAll((l) => l.map((e) => getComputedStyle(e.querySelector('.glance-name')).overflowWrap + ' ' + getComputedStyle(e.querySelector('.glance-name')).wordBreak));
    assert.ok(midword.every((m) => !m.includes('anywhere') && !m.includes('break-all')), 'words never break inside: ' + midword[0]);
    // The working line and the new count never push the name: every card's name is where the core's is.
    assert.equal(boxes[M].name, boxes[C].name);
    const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const all = Object.values(boxes).map((b) => b.r);
    assert.ok(all.every((a, i) => all.every((b, j) => i === j || !overlap(a, b))), 'cards overlap');
    await noStages(page, 'board');
    assert.deepEqual(page.errors, []);
    if (width === 1440) {
      await shot(page, '1-board-fitted');
      for (const [key, label] of [[S, 'mocks'], [C, 'backend'], [M, 'working-new'], [W, 'working-other'], [P, 'one-flow'], [R, 'nothing']]) await shot(card(page, key).locator('.board-card'), '2-card-' + label);
    } else {
      // The board opens as the board's own camera frames it; the photograph shows everything fitted into the narrow pane.
      await page.keyboard.press('f');
      await settle(page);
      await shot(page, '5-board-' + width);
    }
    console.log(name, width, 'board: cards show facts, a bare part is a name, the arrows stay');
  } finally {
    await page.context().close();
  }
}

async function list(browser, url) {
  const page = await start(browser, url, 'board', { width: 1440, height: 900 });
  try {
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.locator('.part-list table').waitFor();
    assert.deepEqual(await page.locator('.part-list thead th[data-column]').evaluateAll((l) => l.map((e) => e.dataset.column)), ['Part', 'Drawn', 'Open', 'Package', 'Changed']);
    const row = (key) => page.locator('[data-outline=part][data-key="' + key + '"]').locator('xpath=ancestor::tr');
    assert.equal(await text(row(S).locator('[data-column=Drawn]')), '3 mocks, 1 flow');
    assert.equal(await text(row(C).locator('[data-column=Drawn]')), '2 diagrams, 1 proof, 2 rules');
    assert.equal(await text(row(R).locator('[data-column=Drawn]')), '');
    assert.equal(await text(row(W).locator('[data-column=Open]')), '1');
    await noStages(page, 'list');
    const cut = await page.locator('.part-list td[data-column=Drawn]').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    assert.deepEqual(cut, [], 'the Drawn column shows its words whole');
    // Sorted by Drawn, the part with the most things (the core: five) comes first when descending.
    await page.locator('.part-list th[data-column=Drawn] button').click();
    await page.locator('.part-list th[data-column=Drawn] button').click();
    assert.equal(await page.locator('.part-list tbody tr.outline-row [data-outline=part]').first().getAttribute('data-key'), C);
    await settle(page);
    await shot(page.locator('.project-page'), '3-list');
    assert.deepEqual(page.errors, []);
    console.log(name, 'list: the Drawn column replaces the stage column');
  } finally {
    await page.context().close();
  }
}

async function head(browser, url) {
  const page = await start(browser, url, 'board', { width: 1440, height: 900 });
  try {
    await page.locator('.project-facts').waitFor();
    assert.equal(await text(page.locator('.project-facts')), '6 parts, 5 drawn 2 agents working');
    assert.equal(await page.locator('.project-facts button').count(), 0, 'no package, no Build key');
    assert.equal(await page.locator('.stage-head .stage-line, .stage-head [aria-label="Project stages"]').count(), 0);
    for (const word of ['Vision', 'Plan', 'Build', 'tested']) assert.ok(!(await text(page.locator('.stage-head'))).includes(word), 'the head names no stage: ' + word);
    await shot(page.locator('.stage-head'), '4-head');
    // A part opened shows neither the ladder nor the check in its header.
    await card(page, S).locator('.board-card').dblclick();
    await page.locator('.part-heading').waitFor();
    await noStages(page, 'part');
    assert.equal(await page.locator('.part-heading .part-marks').count(), 0);
    // The part's List carries no stage mark either: neither its heading nor its rows.
    await require('./part-list.cjs')(page);
    await page.locator('.part-worktable').waitFor();
    await noStages(page, 'part list');
    assert.equal(await page.locator('.part-heading .part-marks, .part-heading .part-stage').count(), 0, 'the part\'s List names no stage in its heading');
    assert.deepEqual(page.errors, []);
    console.log(name, 'head: states what exists, the part header and the part\'s List name no stage');
  } finally {
    await page.context().close();
  }
}

async function main() {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    await board(browser, server.url, 1440);
    await board(browser, server.url, 900);
    await list(browser, server.url);
    await head(browser, server.url);
  } finally {
    await browser.close();
    await server.close();
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
