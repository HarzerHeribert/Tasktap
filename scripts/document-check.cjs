// “Many views”, the Document (ui/src/workspace/document.tsx) on the canvas project with its reading order
// (document-fixture.cjs): the parts and their entries in the order the service gives, not the plan's; every kind of
// entry; a picture whole at its own proportions; the drawings drawn by the app's diagram module without a fault; a rule
// with its ground and one without; the outline's counts of what is new and the mark of an agent working in a part; the
// way from an entry to its place; an agent's write arriving above and in view while the reading place stands still,
// measured every frame; nothing running at rest; the same arrival with reduced motion; and what stood in view counting
// as read when the person leaves.
// node scripts/document-check.cjs [--webkit] [--pictures <dir>]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { durations, finishMotion, nextFrames, recordTiming, waitAtRest } = require('./certain.cjs');
const { documentScene, documentOf, TIMER, CORE, CUES, FLOW, P } = require('./document-fixture.cjs');

const name = engine.name();
const flag = process.argv.indexOf('--pictures');
const out = flag > 0 ? path.resolve(process.argv[flag + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (s) => console.log(name + ': ' + s);
const rect = (l) => l.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const words = (l) => l.evaluate((el) => el.textContent.replace(/\s+/g, ' ').trim());

/** Every picture has loaded, every diagram is drawn, finite animations have finished, and layout has committed. */
const settle = async (page) => {
  await page.waitForFunction(() => [...document.querySelectorAll('.project-document img')].every((i) => i.complete)
    && !document.querySelector('.canvas-diagram-wait')
    && [...document.querySelectorAll('.doc-picture')].every((p) => p.hasAttribute('data-sized') || p.querySelector('.failed')), null, { timeout: 0 });
  await finishMotion(page.locator('.project-document'));
  await page.evaluate(() => new Promise((done) => {
    const read = () => { const doc = document.querySelector('.doc-text'); return doc ? doc.scrollHeight + '|' + document.querySelector('.project-page').scrollTop : ''; };
    let prev = read();
    const check = () => { const cur = read(); if (cur === prev) done(); else { prev = cur; requestAnimationFrame(check); } };
    requestAnimationFrame(check);
  }));
};
const shot = async (page, label) => {
  if (!out) return;
  await settle(page);
  const file = path.join(out, label + '-' + name + '.png');
  await page.screenshot({ path: file });
  console.log(file);
};
/** Animations running inside the Document. */
const running = (page) => page.evaluate(() => document.querySelector('.project-document').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);

async function start(browser, url, { width = 1440, height = 900, reduced = false, scene = documentScene() } = {}) {
  // An arrival moves at the full level of effects (the fixtures hold them still); with reduced motion it does not.
  if (!reduced) scene.records.prefs = scene.records.prefs.map((p) => (p.id === 'motion_ambient' ? { ...p, value: 'breathing' } : p));
  const page = await open(browser, { label: 'workspace', records: scene.records, url, query: '?project=' + scene.id + '&tab=project', projectFixture: scene.fixtureCall,
    dpr: 2, viewport: { width, height }, init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(scene.id) + ')' });
  page.setDefaultTimeout(0);
  if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
  await require('./part-list.cjs').chooseView(page, 'Document');
  await page.locator('.project-document').waitFor();
  await settle(page);
  return { page, scene };
}

/** The fault checks of the diagram module's proof (as part-canvas-check reads them), on the Document's drawings. */
const diagramFaults = (page) => page.evaluate(() => {
  let origin = { x: 0, y: 0, k: 1 };
  const local = (r) => ({ x: (r.left - origin.x) / origin.k, y: (r.top - origin.y) / origin.k, width: r.width / origin.k, height: r.height / origin.k });
  const textBox = (el) => { const range = document.createRange(); range.selectNodeContents(el); return local(range.getBoundingClientRect()); };
  const shapeOf = (g) => { const b = local(g.getBoundingClientRect()); return { id: g.dataset.node, x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, rx: parseFloat(getComputedStyle(g).borderTopLeftRadius) }; };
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
  const union = (bs) => { const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y)); return { x, y, w: Math.max(...bs.map((b) => b.x + b.width)) - x, h: Math.max(...bs.map((b) => b.y + b.height)) - y }; };
  return [...document.querySelectorAll('.project-document .canvas-diagram')].map((svg) => {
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
    return { board: svg.closest('[data-board]')?.dataset.board, title: named('aria-labelledby'), sentences: named('aria-describedby')?.split('\n'),
      counts: Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.length])), found };
  });
});

/** The reading order, kinds, pictures, drawings, grounds, outline and ways, at 1440 px. */
async function reading(browser, url) {
  const { page, scene } = await start(browser, url);
  try {
    const project = scene.id, plan = scene.plan;
    const given = plan.document.flatMap((c) => c.entries.map((e) => e.key));
    const shown = await page.$$eval('.doc-text [data-read]:not(.doc-node)', (els) => els.flatMap((e) => e.dataset.read.split(' ')));
    assert.deepEqual(shown, given, 'the Document does not read in the service\'s order');
    const chapters = await page.$$eval('.doc-chapter', (els) => els.map((e) => e.dataset.chapter));
    assert.deepEqual(chapters, ['', TIMER, CORE, CUES, 'part/clock', 'part/export']);
    const listed = plan.items.filter((i) => i.element.body.kind === 'part').map((i) => i.element.key);
    assert.ok(listed.indexOf(CORE) > listed.indexOf(CUES), 'the fixture lists the Core after the cue sheet, so the order shown is the service\'s');
    assert.deepEqual(await page.$$eval('.doc-outline-row', (els) => els.map((e) => e.querySelector('.doc-outline-name').textContent)),
      ['Purpose', 'Rehearsal timer', 'Core', 'Cue sheet', 'Stage clock', 'Export']);
    step('the parts and their entries read in the order the service gives, the Core second where the plan lists it last');

    for (const kind of ['purpose', 'vision', 'lede', 'package', 'caption', 'node', 'proof', 'note', 'rule', 'assumption', 'point', 'question'])
      assert.ok(await page.locator('.project-document .doc-' + kind).count() > 0, 'no ' + kind + ' in the Document');
    assert.deepEqual(await page.$$eval('.doc-chapter[data-chapter="' + TIMER + '"] .doc-section > h3', (els) => els.map((e) => e.textContent)),
      ['To be built', 'What it looks like', 'Pinned', 'Rules', 'Assumed', 'Still open']);
    assert.equal(await words(page.locator('.doc-entry[data-entry="package/timer"] .doc-name')), 'Build the rehearsal timerReady');
    assert.equal(await words(page.locator('.doc-entry[data-entry="proofs/timer/digits"] .doc-ground')), 'Shown by npm test -- timer-digits');
    assert.equal(await words(page.locator('.doc-entry[data-entry="challenge/0193a4b2-7c00-7000-8000-000000000001"] .doc-ground')), 'Gap');
    assert.equal(await words(page.locator('.doc-entry[data-entry="open/timer/stop"] .doc-ground')), 'Question');
    step('every kind of entry stands: the purpose, the vision lines, a part\'s sentence, a package, drawings with their entries, a proof, pins, rules, an assumption, points and questions');

    // Rules with and without a ground; an assumption binds no one.
    const ground = (key) => words(page.locator('.doc-entry[data-entry="' + key + '"] .doc-ground'));
    assert.equal(await ground('decided/timer/warn-tone'), 'You said “make the last minute stand out in the warning colour.”');
    assert.equal(await ground('decided/timer/pause'), 'Your rule.');
    assert.equal(await ground('decided/timer/source'), 'No ground, so it binds no one.');
    assert.equal(await ground('decided/cues/rule-1'), 'Proven by docs/cues.md:1');
    assert.equal(await ground('decided/one-clock'), 'You said “there has to be one clock for the whole rehearsal”');
    assert.equal(await ground('assumed/the-hall-is-quiet'), 'Codex assumes this, and it binds no one.');
    step('a rule shows its ground, a rule without one and an assumption say that they bind no one');

    // Pictures whole: their own proportions, never wider than the column or their own size, nothing cut.
    const pictures = await page.$$eval('.doc-picture[data-sized]', (els) => els.map((el) => {
      const r = el.getBoundingClientRect(), img = el.querySelector('img'), i = img.getBoundingClientRect();
      const column = el.closest('.doc-picture-room, .doc-figure').getBoundingClientRect();
      const [w, h] = el.dataset.own.split('x').map(Number);
      return { file: el.querySelector('[data-picture]').dataset.picture, w: r.width, h: r.height, own: { w, h }, img: { w: i.width, h: i.height, x: i.left - r.left, y: i.top - r.top },
        column: column.width, natural: img.naturalWidth / img.naturalHeight, inner: el.scrollHeight - el.clientHeight, right: r.right - column.right };
    }));
    assert.ok(pictures.length >= 6, 'pictures: ' + pictures.length);
    for (const p of pictures) {
      assert.ok(Math.abs(p.w - Math.min(p.own.w, p.column)) < 1, p.file + ' does not fill the space up to its own width: ' + JSON.stringify(p));
      assert.ok(Math.abs(p.w / p.h - p.own.w / p.own.h) < 0.01, p.file + ' lost its proportions: ' + JSON.stringify(p));
      assert.ok(Math.abs(p.img.w - p.w) < 1 && Math.abs(p.img.h - p.h) < 1 && Math.abs(p.img.x) < 1 && Math.abs(p.img.y) < 1, p.file + ' is not whole in its frame: ' + JSON.stringify(p));
      assert.ok(p.inner <= 0 && p.right <= 0.5, p.file + ' is cut or scrolls: ' + JSON.stringify(p));
    }
    const key = page.locator('.doc-picture [data-picture="cues-wide.svg"] .open-plan-picture');
    await key.scrollIntoViewIfNeeded();
    const scroll = await page.locator('.project-page').evaluate(el => el.scrollTop);
    await key.click();
    const panel = page.getByRole('tabpanel', { name: 'Picture', exact: true });
    await panel.locator('[data-picture="cues-wide.svg"] .picture-viewport img').waitFor();
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    assert.ok(await key.evaluate(el => document.activeElement === el), 'Escape did not return focus to the opening picture');
    assert.equal(await page.locator('.project-page').evaluate(el => el.scrollTop), scroll, 'Escape lost the reading place');
    await key.click();
    // A plan refresh can remove the originating control while the picture pane is open.
    const fallback = await key.evaluateHandle(el => el.closest('.picture-strip, .project-page'));
    await key.evaluate(el => el.remove());
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'detached' });
    assert.ok(await fallback.evaluate(el => el === document.activeElement), 'the originating view takes focus when its picture is gone');
    step('the pictures fill their columns at their own proportions, the pressed picture opens in the pane and Escape returns to it');

    // Drawings: by the app's diagram module, without a fault; one too large to read says so.
    const drawn = await diagramFaults(page);
    const boards = plan.canvases.flatMap((c) => c.boards).filter((b) => b.drawing && b.drawing.nodes.length <= 20 && plan.document.some((d) => d.entries.some((e) => e.board === b.key)));
    assert.deepEqual(drawn.map((d) => d.board).sort(), boards.map((b) => b.key).sort());
    for (const d of drawn) {
      assert.deepEqual(d.counts, { textOverflow: 0, wordOnNode: 0, wordOnWord: 0, lineThroughNode: 0, outside: 0 }, d.board + ': ' + JSON.stringify(d.found));
      assert.ok(d.title && d.sentences.length >= 1, d.board + ' has no title or sentences');
    }
    assert.equal(await page.locator('.doc-figure[data-board="states/clock"] .canvas-diagram-refused').count(), 1);
    step(drawn.length + ' drawings drawn by the diagram module without a fault; the stage clock\'s 26 states are refused in one sentence');

    // The outline counts what is new per part and marks the agent working in the Core.
    const unseen = new Set(plan.unseen.map((w) => w.at));
    const expected = plan.document.map((c) => { const n = new Set(c.entries.map((e) => e.key).filter((k) => unseen.has(k))).size; return n ? n + ' new' : ''; });
    const rules = await page.$$eval('.doc-part-head', (els) => els.map((e) => getComputedStyle(e).borderTopWidth));
    assert.equal(rules[0], '0px', 'The first section of the Document begins without a rule above it');
    assert.ok(rules.slice(1).every((w) => w === '1px'), 'Later sections of the Document keep their top rule: ' + rules.join(', '));
    const counts = await page.$$eval('.doc-part-head', (els) => els.map((e) => e.querySelector('.doc-new-count')?.textContent ?? ''));
    assert.deepEqual(counts, expected);
    assert.equal(await words(page.locator('.doc-new-total')), expected.reduce((n, c) => n + (parseInt(c) || 0), 0) + ' new since you last read');
    assert.equal(await page.locator('.doc-outline-row[data-chapter="' + CORE + '"] .doc-working .amark').count(), 1, 'the Core carries no mark of the agent working there');
    assert.equal(await page.locator('.doc-outline-row[data-chapter="' + CORE + '"]').getAttribute('title'), 'Claude Code works in Core');
    // “Craft”: the writer's mark in the margin says what is new, in place of the word: lit while new, grey once read; the
    // outline counts what is new in the same tint.
    assert.equal(await page.locator('.project-document .doc-new').count(), 0, 'the word “new” still stands in the text');
    assert.equal(await page.locator('.doc-entry[data-entry="decided/timer/warn-tone"][data-new] > .mark-column > .author-mark[data-new]').count(), 1, 'a new entry is not marked new where it stands');
    const marks = await page.$$eval('.doc-entry', (els) => els.map((e) => [e.dataset.entry, !!e.dataset.new, e.querySelector(':scope > .mark-column > .author-mark')?.hasAttribute('data-new') ?? null]));
    assert.deepEqual(marks.filter(([, fresh, lit]) => lit !== null && lit !== fresh), [], 'a mark is lit for a read entry or grey for a new one');
    const countTint = await page.locator('.doc-new-count').first().evaluate(e => getComputedStyle(e).color);
    assert.equal(countTint, 'rgb(155, 203, 167)');
    const rail = page.locator('.doc-outline-row[data-chapter="' + CORE + '"]');
    await rail.click();
    await page.waitForFunction(key => document.querySelector('.doc-outline-row[aria-current=true]')?.dataset.chapter === key, CORE);
    await page.locator('.doc-outline-row').first().click();
    await page.waitForFunction(() => document.querySelector('.doc-outline-row[aria-current=true]')?.dataset.chapter === '');
    step('the outline counts ' + counts.filter(Boolean).join(', ') + ' and marks Claude Code working in the Core');

    // The new-entries count in the path bar is a plain text key that steps through every new entry and wraps around.
    const newTotal = page.locator('.doc-new-total');
    const totalCount = expected.reduce((n, c) => n + (parseInt(c) || 0), 0);
    const keyMeta = await newTotal.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName,
        label: el.getAttribute('aria-label'),
        cursor: cs.cursor,
        bg: cs.backgroundColor,
        border: cs.borderTopWidth,
        pad: cs.paddingTop + ' ' + cs.paddingLeft,
      };
    });
    assert.equal(keyMeta.tag, 'BUTTON');
    assert.equal(keyMeta.label, 'Go to the next new entry, ' + totalCount + ' new since you last read');
    assert.equal(keyMeta.cursor, 'pointer');
    assert.equal(keyMeta.bg, 'rgba(0, 0, 0, 0)');
    assert.equal(keyMeta.border, '0px');
    assert.equal(keyMeta.pad, '0px 0px');
    const newKeys = await page.$$eval('.doc-entry[data-new]', (els) => els.map((e) => e.dataset.entry));
    assert.ok(newKeys.length >= 2, 'Fixture must have multiple new entries to verify stepping and wrap');
    const focusedEntry = () => page.evaluate(() => document.activeElement?.closest('.doc-entry')?.dataset.entry ?? '');
    const inView = (key) => page.evaluate((k) => {
      const el = document.querySelector('.doc-entry[data-entry="' + CSS.escape(k) + '"]');
      const port = document.querySelector('.project-page');
      const bar = document.querySelector('.project-document > .path-heading');
      const r = el.getBoundingClientRect(), p = port.getBoundingClientRect(), b = bar.getBoundingClientRect();
      return r.top >= b.bottom - 1 && r.bottom <= p.bottom + 1;
    }, key);
    for (let i = 0; i <= newKeys.length; i++) {
      const want = newKeys[i % newKeys.length];
      if (i === 1) { await newTotal.focus(); await page.keyboard.press('Enter'); }
      else if (i === 2) { await newTotal.focus(); await page.keyboard.press('Space'); }
      else await newTotal.click();
      await settle(page);
      assert.equal(await focusedEntry(), want, 'Press ' + (i + 1) + ' focuses new entry ' + want);
      assert.equal(await inView(want), true, 'Press ' + (i + 1) + ' brings ' + want + ' into view');
      const ring = await page.evaluate((k) => {
        const entry = document.querySelector('.doc-entry[data-entry="' + CSS.escape(k) + '"]');
        const fig = entry.parentElement?.classList.contains('doc-figure') ? entry.parentElement : null;
        const box = fig ?? entry;
        const br = box.getBoundingClientRect();
        const pic = fig?.querySelector('.doc-picture')?.getBoundingClientRect();
        const cap = entry.getBoundingClientRect();
        return {
          isFig: !!fig,
          boxShadow: getComputedStyle(box).boxShadow,
          innerShadow: fig ? getComputedStyle(entry).boxShadow : null,
          outline: getComputedStyle(entry).outlineStyle,
          enclosesPic: !pic || (br.top <= pic.top && br.bottom >= cap.bottom - 1 && br.left <= cap.left + 1 && Math.abs((br.right - pic.right) - 8) <= 2 || br.right >= cap.right - 1),
          enclosesCaption: br.top <= cap.top + 1 && br.bottom >= cap.bottom - 1 && br.left <= cap.left + 1 && br.right >= cap.right - 1,
          hugsPic: !pic || (br.right - Math.max(pic.right, cap.right)) <= 12,
        };
      }, want);
      assert.notEqual(ring.boxShadow, 'none', 'Jump ring stands on whole entry for ' + want);
      if (ring.isFig) assert.equal(ring.innerShadow, 'none', 'Figure caption does not draw a second inner ring for ' + want);
      assert.equal(ring.outline, 'none', 'No duplicate outline on ' + want);
      assert.ok(ring.enclosesPic && ring.enclosesCaption && ring.hugsPic, 'Jump ring encloses and hugs ' + want + ': ' + JSON.stringify(ring));
    }
    await page.locator('.doc-outline-row').first().click();
    await page.waitForFunction(() => document.querySelector('.doc-outline-row[aria-current=true]')?.dataset.chapter === '');
    step('the new-entries key steps through all ' + newKeys.length + ' new entries (click, Enter, Space) and wraps to the first');
    assert.equal(await running(page), 0, 'something runs in the Document at rest');
    await shot(page, '1-document-top');

    // The way to an entry: one quiet key while it is selected, named by where it goes.
    const way = async (key) => {
      const words = page.locator('.doc-entry[data-entry="' + key + '"] > .doc-words');
      await words.scrollIntoViewIfNeeded();
      await words.click();
      const label = (await page.locator('.doc-entry[data-entry="' + key + '"] .doc-way').textContent()).trim();
      assert.equal(await page.locator('.doc-way').count(), 1, 'more than one way stands');
      return label;
    };
    assert.equal(await way('package/timer'), 'Open package');
    assert.equal(await way('open/timer/stop'), 'Show in the List');
    assert.equal(await way('decided/one-clock'), 'Show in Rules');
    assert.equal(await way(P('101')), 'Show on Rehearsal timer’s canvas');
    assert.equal(await way(TIMER), 'Show on Rehearsal timer’s canvas');
    assert.equal(await way('decided/timer/warn-tone'), 'Show on Rehearsal timer’s canvas');
    const lit = await page.locator('.doc-entry[data-entry="decided/timer/warn-tone"]').evaluate((el) => [el.hasAttribute('data-selected'), getComputedStyle(el).backgroundColor]);
    assert.equal(lit[0], true);
    assert.notEqual(lit[1], 'rgba(0, 0, 0, 0)', 'the selected entry is not lit');
    await shot(page, '2-document-selected');
    await page.locator('.doc-way').click();
    await page.waitForFunction(() => document.querySelector('.canvas-entry')?.dataset.entry === 'decided/timer/warn-tone');
    assert.deepEqual(await page.evaluate((p) => __board.selection(p), project), ['decided/timer/warn-tone']);
    step('a selected entry offers one way named by where it goes; Show on Rehearsal timer’s canvas opens the rule beside its board');

    // A picture open in Document must not carry over and squeeze List after switching through the path menu.
    await page.locator('.path-up').click();
    await require('./part-list.cjs').chooseView(page, 'Document');
    await page.locator('.project-document').waitFor();
    await settle(page);
    const wsWidth = (await rect(page.locator('.picture-workspace'))).w;
    const openKey = page.locator('.doc-picture .open-plan-picture').first();
    await openKey.scrollIntoViewIfNeeded();
    await openKey.click();
    await page.locator('.picture-panel').waitFor();
    assert.ok((await rect(page.locator('.project-page'))).w < wsWidth * 0.6, 'Open picture splits the Document pane while inspecting');
    await require('./part-list.cjs').chooseView(page, 'List');
    await page.locator('.part-list').waitFor();
    assert.equal(await page.locator('.picture-panel').count(), 0, 'Switching from Document to List closes the Document picture panel');
    assert.equal(await page.locator('.picture-workspace').getAttribute('data-inspecting'), null, 'Picture inspecting state clears when switching views');
    const pageAfter = await rect(page.locator('.project-page'));
    assert.ok(Math.abs(pageAfter.w - wsWidth) < 1, 'List receives the pane full width (' + pageAfter.w + ' vs ' + wsWidth + ')');
    const timerRow = page.locator('[data-outline=part][data-key="' + TIMER + '"]');
    if ((await timerRow.getAttribute('aria-expanded')) !== 'true') await timerRow.locator('.outline-chevron').click();
    const firstGroup = page.locator('[data-outline-content="' + TIMER + '"] .section-toggle').first();
    if ((await firstGroup.getAttribute('aria-expanded')) !== 'true') await firstGroup.click();
    await page.locator('[data-outline-content="' + TIMER + '"] .list-entry-line').first().click();
    const listBox = await rect(page.locator('.part-list'));
    assert.ok(listBox.w > wsWidth * 0.85, 'Opened List part and entry keep the full width: ' + listBox.w + ' vs ' + wsWidth);
    step('switching from Document with an open picture to List closes the picture panel and gives List the full pane width');
    assert.deepEqual(page.errors, []);
  } finally {
    await page.context().close();
  }
}

/** An agent's write: one new rule and one changed sentence above the reading place, one new assumption in view. */
function written(plan, n) {
  const next = structuredClone(plan);
  const claude = { kind: 'agent', agent: 'claude' };
  next.items.push({ agreement: 'unagreed', element: { key: 'decided/timer/arrived-' + n, name: 'Arrived', text: 'The bell rings once more when a scene runs over by a minute.',
    body: { kind: 'decision', at: TIMER }, pictures: [], author: claude } });
  next.items.push({ agreement: 'unagreed', element: { key: 'assumed/core/arrived-' + n, name: 'Arrived', text: 'The Core starts in under a second on a laptop.',
    body: { kind: 'assumption', at: CORE }, pictures: [], author: claude } });
  const source = next.items.find((i) => i.element.key === 'decided/timer/source').element;
  source.text = 'The stage clock supplies the time, the timer never keeps its own, and a lost clock shows the last time it read, dimmed, until the clock is back.';
  source.author = { kind: 'agent', agent: 'codex' };
  next.unseen.push({ at: 'decided/timer/arrived-' + n, record: 'record-arrived-' + n }, { at: 'assumed/core/arrived-' + n, record: 'record-arrived-c' + n });
  next.document = documentOf(next);
  return next;
}

/** The reading place under an agent's write: sampled every frame from before the write until it rests. */
async function arrival(browser, url, reduced) {
  const { page, scene } = await start(browser, url, { reduced });
  try {
    // The reading place: the Core's proof, its last entry, in the upper half of the view, far below the rehearsal
    // timer's rules; the Core's new assumption arrives under it.
    const anchor = '.doc-entry[data-entry="proofs/core/reconnect"]';
    await page.evaluate((a) => {
      const port = document.querySelector('.project-page'), el = document.querySelector(a);
      port.scrollTop += el.getBoundingClientRect().top - port.getBoundingClientRect().top - 240;
    }, anchor);
    await settle(page);
    assert.equal(await running(page), 0, 'something runs in the Document at rest');
    const T = await durations(page, ['--draw-still', '--draw-title-strike', '--draw-title-now', '--draw-dwell']);
    const arrivalDone = page.evaluate(([a, key, red]) => new Promise((resolve) => {
      const el = document.querySelector(a), port = document.querySelector('.project-page'), doc = document.querySelector('.project-document');
      const start = el.getBoundingClientRect().top, t0 = performance.now();
      const s = { frames: 0, moved: [], arrived: 0, struck: 0, sawNow: 0, outlined: 0, startAt: 0, states: [{ state: 'before', t: 0 }] };
      const note = (st) => { if (s.states[s.states.length - 1].state !== st) s.states.push({ state: st, t: performance.now() - t0 }); };
      let settled = false;
      const sample = () => {
        s.frames++;
        const now = el.getBoundingClientRect().top;
        if (Math.abs(now - start) >= 0.5) s.moved.push(Math.round((now - start) * 10) / 10);
        const fresh = document.querySelector('.doc-entry[data-entry="' + key + '"]');
        if (fresh?.getAnimations().some((x) => x.playState === 'running')) { if (!s.startAt) s.startAt = performance.now(); s.arrived++; note('arriving'); }
        if (fresh?.hasAttribute('data-arrived')) { if (!s.startAt) s.startAt = performance.now(); s.outlined++; note('arriving'); }
        if (document.querySelector('.doc-entry[data-entry="decided/timer/source"] [data-title-state="was"], .doc-entry[data-entry="decided/timer/source"] .arrival-was')) {
          if (!s.startAt) s.startAt = performance.now(); s.struck++; note('was');
        }
        if (document.querySelector('.doc-entry[data-entry="decided/timer/source"] [data-title-state="now"], .doc-entry[data-entry="decided/timer/source"] .arrival-now')) {
          s.sawNow++; note('now');
        }
        const addedAbove = !!document.querySelector('.doc-entry[data-entry="decided/timer/arrived-1"]');
        const freshState = fresh?.getAttribute('data-arrival-state');
        const sourceDone = red || (s.struck > 0 && s.sawNow > 0 && !document.querySelector('.doc-entry[data-entry="decided/timer/source"] :is(.arrival-was, .arrival-now)'));
        const freshDone = freshState === 'settled' && !fresh.hasAttribute('data-arrived');
        if (!settled && addedAbove && fresh && freshDone && sourceDone) {
          settled = true;
          note('settled');
          const endAt = performance.now();
          ro.disconnect(); mo.disconnect(); port.removeEventListener('scroll', sample);
          requestAnimationFrame(() => requestAnimationFrame(() => {
            sample();
            resolve({ ...s, measuredMs: endAt - (s.startAt || t0) });
          }));
        }
      };
      const ro = new ResizeObserver(sample);
      ro.observe(el); ro.observe(doc);
      const mo = new MutationObserver(sample);
      mo.observe(doc, { childList: true, subtree: true, attributes: true, characterData: true });
      port.addEventListener('scroll', sample, { passive: true });
      sample();
    }), [anchor, 'assumed/core/arrived-1', reduced]);
    scene.ctl.wake(written(scene.plan, 1));
    const s = await arrivalDone;
    assert.ok(s.frames >= 2, 'too few observations sampled: ' + s.frames);
    assert.deepEqual(s.moved, [], 'the reading place moved while an agent\'s write arrived');
    const [fresh, port] = await Promise.all([rect(page.locator('.doc-entry[data-entry="assumed/core/arrived-1"]')), rect(page.locator('.project-page'))]);
    assert.ok(fresh.y > port.y && fresh.y + fresh.h < port.y + port.h, 'the new assumption is not in view');
    if (reduced) {
      assert.equal(s.arrived, 0, 'an arrival moved with reduced motion');
      assert.equal(s.struck, 0, 'a changed sentence showed its change with reduced motion');
      assert.ok(s.outlined > 0, 'an arrival with reduced motion carried no still mark');
      recordTiming({ check: 'document', engine: name, movement: 'reduced-motion document arrival', states: s.states, measuredMs: s.measuredMs, declaredMs: T['--draw-still'], formula: '--draw-still' });
    } else {
      assert.ok(s.arrived > 0, 'the new assumption in view did not settle in');
      assert.ok(s.struck > 0, 'the changed sentence did not show its old words struck');
      recordTiming({ check: 'document', engine: name, movement: 'document arrival + changed sentence', states: s.states, measuredMs: s.measuredMs, declaredMs: T['--draw-title-strike'] + T['--draw-title-now'], formula: '--draw-title-strike + --draw-title-now' });
    }
    assert.equal(await page.locator('.doc-entry[data-entry="assumed/core/arrived-1"] > .mark-column > .author-mark[data-new]').count(), 1, 'the arrival is not marked new');
    assert.deepEqual(await waitAtRest(page, '.project-document'), [], 'something runs in the Document after the arrival rests');
    step((reduced ? 'with reduced motion: ' : '') + 'an agent\'s write above and in view arrives' + (reduced ? ' still, marked for a moment,' : ' (settling in, the changed sentence struck then new)')
      + ' while the reading place stood still across ' + s.frames + ' observations, and nothing runs at rest');
    if (reduced) {
      const firstNew = await page.locator('.doc-entry[data-new]').first().getAttribute('data-entry');
      await page.locator('.doc-new-total').click();
      assert.equal(await page.evaluate(() => document.activeElement?.closest('.doc-entry')?.dataset.entry ?? ''), firstNew, 'With reduced motion the new-entries key focuses the first new entry at once');
      assert.equal(await running(page), 0, 'With reduced motion jumping to a new entry runs no animation');
    }
    if (!reduced) {
      await shot(page, '3-document-arrived');
      // What stood in view counts as read when the person leaves; what never came into view stays new.
      await page.locator('.project-document .path-up').click();
      await page.waitForFunction(() => !document.querySelector('.project-document'), null, { timeout: 0 });
      await nextFrames(page, 2);
      assert.ok(scene.ctl.seen.includes('assumed/core/arrived-1'), 'the arrival in view was not counted as read: ' + JSON.stringify(scene.ctl.seen));
      assert.ok(!scene.ctl.seen.includes('flow/clock/sync'), 'an entry never in view was counted as read');
      step('leaving, what stood in view counts as read and what never came into view stays new');
    }
    assert.deepEqual(page.errors, []);
  } finally {
    await page.context().close();
  }
}

/** “Craft”: an agent writes in the Core. Its work sign stands in the margin where its mark stood, “Claude Code writes here”
 *  and the clock over the words, and the outline marks the Core with the sign; when it stops, all of it goes. The
 *  reading place, just under the Core's sentence, never moves in any frame while the work starts and ends. */
async function working(browser, url) {
  const scene = documentScene();
  scene.records.liveFromService = true;
  const live = { version: 1, marks: [], waiting: [] };
  const set = (marks) => { live.marks = marks; live.version++; for (const w of live.waiting.splice(0)) w({ version: String(live.version), marks }); };
  const base = scene.fixtureCall;
  scene.fixtureCall = (n, a = {}) => (n !== 'project.live' ? base(n, a)
    : a.since === String(live.version) ? new Promise((r) => live.waiting.push(r)) : { version: String(live.version), marks: live.marks });
  const { page } = await start(browser, url, { scene });
  try {
    const lede = '.doc-entry[data-entry="' + CORE + '"]';
    // The reading place: the first entry under the Core's sentence, at the top of the view; the sentence above it.
    const anchor = await page.evaluate((l) => {
      const port = document.querySelector('.project-page'), el = document.querySelector(l);
      const next = [...document.querySelectorAll('[data-anchor]')].find((a) => a.getBoundingClientRect().top >= el.getBoundingClientRect().bottom - 1 && !el.contains(a));
      port.scrollTop += next.getBoundingClientRect().top - port.getBoundingClientRect().top - 2;
      next.dataset.reading = '';
      return next.dataset.entry ?? next.dataset.board ?? '';
    }, lede);
    await settle(page);
    const watch = () => page.evaluate(() => {
      const el = document.querySelector('[data-reading]'), doc = document.querySelector('.project-document'), port = document.querySelector('.project-page');
      const start = el.getBoundingClientRect().top;
      const s = { frames: 0, moved: [] };
      const sample = () => {
        s.frames++;
        const now = el.getBoundingClientRect().top;
        if (Math.abs(now - start) >= 0.5) s.moved.push(Math.round((now - start) * 10) / 10);
      };
      const ro = new ResizeObserver(sample);
      ro.observe(el); ro.observe(doc);
      const mo = new MutationObserver(sample);
      mo.observe(doc, { childList: true, subtree: true, attributes: true });
      port.addEventListener('scroll', sample, { passive: true });
      sample();
      window.__docWatch = { stop: () => { sample(); ro.disconnect(); mo.disconnect(); port.removeEventListener('scroll', sample); return s; } };
    });
    const stop = () => page.evaluate(() => window.__docWatch.stop());
    await watch();
    set([{ agent: 'claude', terminal: null, at: CORE, word: 'writing', since: Date.now() - 42000, refusal: null }]);
    await page.locator(lede + '[data-live]').waitFor();
    await nextFrames(page, 2);
    let s = await stop();
    assert.ok(s.frames >= 2, 'too few observations sampled: ' + s.frames);
    assert.deepEqual(s.moved, [], 'the reading place (' + anchor + ') moved as an agent began to write above it');
    assert.equal(await page.locator(lede + ' > .mark-column > .craft-sign[data-sign=working]').count(), 1, 'the agent\'s work sign does not stand in the margin');
    assert.equal(await page.locator(lede + ' > .mark-column > .author-mark').count(), 0, 'the writer\'s still mark stands beside the work sign');
    assert.match(await words(page.locator(lede + ' .doc-at-work')), /^Claude Code writes here ?\d+:\d\d$/);
    const row = page.locator('.doc-outline-row[data-chapter="' + CORE + '"]');
    assert.equal(await row.getAttribute('data-live'), '', 'the outline does not mark the part where the agent works');
    assert.equal(await row.locator('.doc-working .craft-sign[data-sign=working]').count(), 1);
    assert.equal(await row.getAttribute('title'), 'Claude Code writes in Core');
    assert.equal(await page.locator('.doc-entry[data-live]').count(), 1, 'the work shows at more than its place');
    await shot(page, '5-document-working');
    await watch();
    set([]);
    await page.locator(lede + '[data-live]').waitFor({ state: 'detached' });
    await waitAtRest(page, '.project-document');
    s = await stop();
    assert.deepEqual(s.moved, [], 'the reading place moved as the agent stopped');
    assert.equal(await page.locator('.project-document .craft-sign[data-sign=working], .doc-at-work').count(), 0, 'the work still shows after it ended');
    step('an agent writing in the Core shows its work sign, its words and the clock there and in the outline, and the reading place stood still in every frame as it began and ended');
    assert.deepEqual(page.errors, []);
  } finally {
    await page.context().close();
  }
}

/** Narrower panes: the outline steps back, the text keeps its measure, the key stands under the words. */
async function narrow(browser, url) {
  for (const width of [720, 390]) {
    const { page } = await start(browser, url, { width, height: 860 });
    try {
      assert.equal(await page.locator('.doc-outline').isVisible(), await page.locator('.project-page').evaluate(e => e.clientWidth >= 720));
      const words = page.locator('.doc-entry[data-entry="decided/timer/warn-tone"] > .doc-words');
      await words.scrollIntoViewIfNeeded();
      await words.click();
      const [w, k] = await Promise.all([rect(words), rect(page.locator('.doc-way'))]);
      assert.ok(k.y >= w.y + w.h - 1 && Math.abs(k.x - w.x) < 1, 'the way does not stand under the words at ' + width);
      const over = await page.evaluate(() => document.querySelector('.project-page').scrollWidth - document.querySelector('.project-page').clientWidth);
      assert.ok(over <= 0, 'the Document scrolls sideways at ' + width);
      await shot(page, '4-document-' + width);
      step('at ' + width + ' px the rail follows the pane width, nothing scrolls sideways and the way stands under the words');
      assert.deepEqual(page.errors, []);
    } finally {
      await page.context().close();
    }
  }
}

(async () => {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  let browser;
  try {
    // A browser that cannot start ends the check at once, with the server closed.
    browser = await engine.launch();
    for (const run of [reading, (b, u) => arrival(b, u, false), (b, u) => arrival(b, u, true), working, narrow])
      await run(browser, server.url).catch(async (e) => {
        if (out) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(out, 'fail-' + name + '.png') }).catch(() => {});
        throw e;
      });
    console.log(name + ': the Document check passed.');
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
