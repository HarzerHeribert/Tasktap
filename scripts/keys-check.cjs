// “Keys that say their outcome” (the owner, 2026-12-01: “what is that take back and what is what changed?”). On the
// project board a selected entry an agent added offers “Remove this note”, one an agent changed “Undo Codex’s change”;
// while the pointer or the keyboard is on the key, what it removes shows as about to go and what it brings back stands
// where it returns; after the press, the way back stands at the lower left with ⌘Z. “Show what changed” is a real
// comparison: one statement of whose change and to what, a changed sentence once, whole and wrapped, with only the words
// that differ marked; an unchanged sentence or a moved note is one statement, at 1440 and at 560 px. The keys under an
// opened entry on a part's canvas say theirs too.
// node scripts/keys-check.cjs [--webkit] [--pictures <dir>]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { fixture, now } = require('./craft-scenes.cjs');
const { canvasPlan, TIMER, FLOW, P } = require('./part-canvas-fixture.cjs');

const name = engine.name();
const flag = process.argv.indexOf('--pictures');
const out = flag > 0 ? path.resolve(process.argv[flag + 1]) : '';
if (out) fs.mkdirSync(out, { recursive: true });
const step = (s) => console.log(name + ': ' + s);

const EARLIER = 'Keep the remaining scene time visible to the stage manager and the cast from every seat in the hall, even when the lights go down.';
const LATER = 'Keep the remaining scene time visible to the stage manager and the cast from every row in the hall, even when the lights go down.';
const claude = { kind: 'agent', agent: 'claude' }, codex = { kind: 'agent', agent: 'codex' };
const note = (key, x, y, author, says, words) => ({ key, x, y, part: null, pin: { says, agent: author.agent, author, body: { kind: 'note', words } } });
const line = (id, who, tool, action, thing, place, blocks) => ({ id, when: now - 60000, who, action, thing, tool, place, decision: false, replaces: null, blocks });
const block = (at, file, previous) => ({ at, file, previous, previous_after: null, written_digest: previous === null || file ? '0'.repeat(64) : null });
const pinJson = (says, words) => JSON.stringify({ says, body: { kind: 'note', words } });
// A part's picture before and after Codex drew it again: two boxes feeding a third, then three.
const svgOf = (n) => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="128" viewBox="0 0 120 64"><rect width="120" height="64" fill="#111114"/>${[...Array(n)].map((_, i) => `<rect x="10" y="${n === 2 ? 12 + i * 20 : 8 + i * 18}" width="30" height="11" rx="3" fill="#3a3a40"/>`).join('')}<rect x="74" y="22" width="36" height="16" rx="3" fill="${n === 2 ? '#55555c' : '#7d8ca3'}"/></svg>`;

/** The project board with one part an agent reworded at length and four notes: one Claude Code added, one Codex
 *  reworded, one whose detail Codex changed and one Codex moved. */
function boardScene() {
  const scene = fixture('normal', 'board');
  const plan = scene.plan;
  const part = plan.items.find((i) => i.element.key === 'part/timer').element;
  part.text = LATER;
  part.author = claude;
  const pictures = part.pictures.map((p) => (p.view ? p.view[0].toUpperCase() + p.view.slice(1) + ' picture' : 'Picture') + ': ' + p.file + ' | ' + p.sentence);
  plan.board.push(
    note('pin/added', -360, 0, claude, 'Bring the bell forward by two seconds.', 'The cast misses the bell when the applause runs long.'),
    note('pin/reworded', -360, 120, codex, 'The orchestra tunes to the oboe before each act.', 'The oboe gives the A.'),
    note('pin/detail', -360, 240, codex, 'Hall measurements', 'Row 20 hears the bell at 52 dB.\nThe orchestra peaks at 61 dB.'),
    note('pin/moved', -360, 360, codex, 'The stage door stays shut during a scene.', 'The draught moves the curtain.'),
  );
  // The list's picture, drawn again by Codex: the earlier one stays in the folder.
  const list = plan.items.find((i) => i.element.key === 'part/list').element;
  list.pictures = [{ file: 'list.svg', sentence: 'The cue list in show order.', view: null }];
  list.author = codex;
  const folder = Object.keys(scene.records.reads)[0].replace(/\/timer\.svg$/, '');
  Object.assign(scene.records.reads, { [folder + '/list.svg']: { kind: 'svg', text: svgOf(3) }, [folder + '/list-old.svg']: { kind: 'svg', text: svgOf(2) } });
  plan.unseen = [
    { at: 'part/list', record: 'record-picture' },
    { at: 'part/timer', record: 'record-long' },
    { at: 'pin/added', record: 'record-added', added: true },
    { at: 'pin/reworded', record: 'record-reworded' },
    { at: 'pin/detail', record: 'record-detail' },
    { at: 'pin/moved', record: 'record-moved' },
  ];
  scene.extra = [
    line('record-picture', 'codex', 'Part', 'changed', list.name, 'part/list',
      [block('part/list', 'parts.md', ['## ' + list.name, 'Key: part/list', 'By: codex', 'Picture: list-old.svg | The cue list in show order.', '', list.text, ''].join('\n'))]),
    line('record-long', 'claude', 'Part', 'changed', 'Rehearsal timer', 'part/timer',
      [block('part/timer', 'parts.md', ['## Rehearsal timer', 'Key: part/timer', 'By: claude', ...pictures, '', EARLIER, ''].join('\n'))]),
    line('record-added', 'claude', 'Note', 'added', 'Bring the bell forward by two seconds.', 'pin/added',
      [block('pin/added', 'board/pins/added.json', null), block('pin/added', 'board/places.jsonl', null)]),
    line('record-reworded', 'codex', 'Note', 'changed', 'The orchestra tunes to the oboe before each act.', 'pin/reworded',
      [block('pin/reworded', 'board/pins/reworded.json', pinJson('The orchestra tunes to the piano before each act.', 'The oboe gives the A.'))]),
    line('record-detail', 'codex', 'Note', 'changed', 'Hall measurements', 'pin/detail',
      [block('pin/detail', 'board/pins/detail.json', pinJson('Hall measurements', 'Row 20 hears the bell at 48 dB.'))]),
    line('record-moved', 'codex', 'Board', 'moved', 'The stage door stays shut during a scene.', 'pin/moved',
      [block('pin/moved', 'board/places.jsonl', JSON.stringify({ key: 'pin/moved', part: null, x: -360, y: 520 }))]),
  ];
  return scene;
}

async function start(browser, url, scene, viewport = { width: 1440, height: 900 }) {
  const calls = [];
  const base = scene.fixtureCall;
  const call = (n, a) => {
    if (['plan.take_back', 'plan.write', 'challenge.change'].includes(n)) calls.push({ name: n, args: a });
    if (n === 'plan.record' && scene.extra) {
      const r = base(n, a);
      return { ...r, lines: [...scene.extra, ...r.lines] };
    }
    return base(n, a);
  };
  const page = await open(browser, {
    label: 'workspace', records: scene.records, url, query: '?project=' + scene.id + '&tab=project', projectFixture: call, dpr: 2,
    fixed: new Date(now), viewport, init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(scene.id) + ')',
  });
  page.setDefaultTimeout(15000);
  return { page, calls };
}

/** The words of an element, one space between the words of its pieces. */
const text = (l) => l.evaluate((el) => {
  const all = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (walk.currentNode.textContent.trim()) all.push(walk.currentNode.textContent.trim());
  return all.join(' ').replace(/\s+/g, ' ');
});
const rect = (l) => l.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const thing = (page, key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
const keys = (page) => page.locator('.selection-keys');
async function waitFor(fn, what, tries = 100) {
  for (let n = 0; n < tries; n++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 40)); }
  throw new Error('waited in vain: ' + what);
}
const settle = (page) => page.evaluate(() => new Promise((done) => {
  let last = '', still = 0, n = 0;
  const tick = () => {
    const plane = document.querySelector('.board-plane');
    const at = plane ? getComputedStyle(plane).transform + [...document.querySelectorAll('.selection-keys')].map((k) => k.style.transform).join() : '';
    still = at === last ? still + 1 : 0;
    last = at;
    if (still >= 6 || ++n > 300) done();
    else requestAnimationFrame(tick);
  };
  tick();
}));
const shot = async (page, label) => {
  if (!out) return;
  await settle(page);
  const file = path.join(out, `${label}-${name}.png`);
  await page.screenshot({ path: file });
  console.log(file);
};
const select = async (page, key) => {
  if (!/\bselected\b/.test(await thing(page, key).getAttribute('class'))) await thing(page, key).locator('.board-card').first().click();
  await keys(page).waitFor();
  await settle(page);
};
/** The outcome a key's preview put on a place, and how the place looks meanwhile. */
const looks = (page, key) => thing(page, key).evaluate((el) => {
  const words = el.querySelector('.entry-sentence, strong');
  const card = el.querySelector('.board-card');
  const face = el.querySelector(':scope > .entry-open > *') ?? card?.firstElementChild ?? el;
  return { outcome: el.dataset.outcome ?? null, opacity: Number(getComputedStyle(face).opacity), struck: !!words && getComputedStyle(words).textDecorationLine.includes('line-through'),
    outline: card ? getComputedStyle(card).outlineStyle : '' };
});

async function removal(page, calls) {
  // An entry Claude Code added: the key removes it, says so, and shows the note as about to go before the press.
  await select(page, 'pin/added');
  const key = keys(page).locator('.take-back');
  assert.equal(await text(key), 'Remove this note ⌥⌘Z');
  assert.match(await key.getAttribute('title'), /^Removes “Bring the bell forward by two seconds\.”/);
  assert.equal(await keys(page).getByRole('button', { name: /what changed/ }).count(), 0, 'an added note offers a comparison');
  assert.deepEqual(await looks(page, 'pin/added'), { outcome: null, opacity: 1, struck: false, outline: 'none' });
  await shot(page, '2-floating-key-after');
  await key.hover();
  const hovered = await looks(page, 'pin/added');
  assert.equal(hovered.outcome, 'leaves');
  assert.ok(hovered.opacity < 0.6 && hovered.struck, 'the note does not show as about to go while the key has the pointer: ' + JSON.stringify(hovered));
  assert.equal(await key.evaluate((k) => getComputedStyle(k).opacity), '1', 'the key itself fades with the note');
  await shot(page, '4-preview-remove-hover');
  await page.mouse.move(4, 600);
  assert.equal((await looks(page, 'pin/added')).outcome, null, 'the preview stays after the pointer left');
  await key.focus();
  assert.equal((await looks(page, 'pin/added')).outcome, 'leaves', 'the keyboard on the key shows no preview');
  await key.blur();
  assert.equal((await looks(page, 'pin/added')).outcome, null);
  // The press takes the write back; the way back stands at the lower left and ⌘Z takes it.
  await key.click();
  await waitFor(() => calls.some((c) => c.name === 'plan.take_back'), 'the note taken back');
  assert.equal(calls.at(-1).args.record, 'record-added');
  const back = page.locator('.board-foot .way-back');
  await back.waitFor();
  assert.equal(await text(back.locator('.way-back-said')), 'Note removed');
  assert.equal(await text(back.locator('.way-back-key')), 'Put back the note ⌘Z');
  await shot(page, '6-way-back-after-remove');
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await waitFor(() => calls.filter((c) => c.name === 'plan.take_back').length === 2, 'the way back taken with ⌘Z');
  assert.equal(calls.at(-1).args.record, 'record-plan.take_back', 'the way back takes back the take-back');
  await waitFor(async () => (await back.count()) === 0, 'the way back leaving once taken');
  step('Remove this note: the label, the note about to go on hover and on focus, the take-back, and Put back the note with ⌘Z');
}

async function undo(page, calls) {
  // A note Codex reworded: the key undoes Codex's change; the earlier sentence stands where it will return, in the
  // room the note kept for it, so nothing moves.
  await select(page, 'pin/reworded');
  assert.equal((await looks(page, 'pin/added')).outcome, null, 'a preview outlived its key');
  const key = keys(page).locator('.take-back');
  assert.equal(await text(key), 'Undo Codex’s change ⌥⌘Z');
  // The selected note lies open over its card; its opened line is the one in sight.
  const told = thing(page, 'pin/reworded').locator('.entry-open .foretold');
  await waitFor(async () => (await told.count()) === 1, 'the earlier sentence kept under the note');
  assert.match(await key.getAttribute('title'), /^Brings back “The orchestra tunes to the piano before each act\.”/);
  const before = await rect(thing(page, 'pin/reworded').locator('.entry-open'));
  const was = told.locator('.foretold-was');
  assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'hidden');
  await key.hover();
  assert.equal(await told.getAttribute('data-outcome'), 'returns');
  assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'visible');
  assert.equal(await text(was), 'The orchestra tunes to the piano before each act.');
  assert.equal(await told.locator('.foretold-now').evaluate((e) => getComputedStyle(e).visibility), 'hidden');
  assert.deepEqual(await rect(thing(page, 'pin/reworded').locator('.entry-open')), before, 'the note moved or grew while the earlier sentence showed');
  await shot(page, '5-preview-undo-hover');
  await page.mouse.move(4, 600);
  assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'hidden');
  await key.focus();
  assert.equal(await was.evaluate((e) => getComputedStyle(e).visibility), 'visible', 'the keyboard on the key shows no earlier sentence');
  await key.blur();
  await key.click();
  await waitFor(() => calls.filter((c) => c.name === 'plan.take_back').length === 3, 'the change undone');
  assert.equal(calls.at(-1).args.record, 'record-reworded');
  const back = page.locator('.board-foot .way-back');
  await back.waitFor();
  assert.equal(await text(back), 'Change undone Put back the change ⌘Z');
  await back.locator('.way-back-key').click();
  await waitFor(() => calls.filter((c) => c.name === 'plan.take_back').length === 4, 'the change put back');
  assert.equal(calls.at(-1).args.record, 'record-plan.take_back');
  // The part's card shows no sentence: while its undo key has the pointer, the card is marked as the one that returns.
  await select(page, 'part/timer');
  const partKey = keys(page).locator('.take-back');
  assert.equal(await text(partKey), 'Undo Claude Code’s change ⌥⌘Z');
  await partKey.hover();
  const marked = await looks(page, 'part/timer');
  assert.equal(marked.outcome, 'returns');
  assert.equal(marked.outline, 'dashed');
  assert.equal(marked.opacity, 1, 'an undo fades the part as if it went');
  await page.mouse.move(4, 600);
  step('Undo Codex’s change: the earlier sentence in place on hover and on focus with nothing moved, the undo, and Put back the change; the part card marked by its undo');
}

/** The comparison under the keys: its statement, its words, and whether anything of it is cut. */
const comparison = (page) => page.locator('.selection-keys .change-panel').evaluate((panel) => {
  const r = (e) => e.getBoundingClientRect();
  const board = r(document.querySelector('.project-board')), p = r(panel);
  const words = panel.querySelector('.change-words');
  return {
    heading: panel.querySelector('.change-heading')?.textContent ?? '',
    words: words ? words.textContent.replace(/\s+/g, ' ').trim() : null,
    del: [...panel.querySelectorAll('del')].map((e) => e.textContent), ins: [...panel.querySelectorAll('ins')].map((e) => e.textContent),
    plain: words ? [...words.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').replace(/\s+/g, ' ').trim() : null,
    inside: p.left >= board.left - 0.5 && p.right <= board.right + 0.5 && p.top >= board.top - 0.5 && p.bottom <= board.bottom + 0.5 && p.right <= innerWidth,
    cut: panel.scrollWidth > panel.clientWidth + 1 || (!!words && words.scrollWidth > words.clientWidth + 1),
    lines: words ? Math.round(r(words).height / parseFloat(getComputedStyle(words).lineHeight)) : 0,
    width: p.width,
  };
});
async function whatChanged(page, width) {
  // On a narrow board (which opens framed on the purpose), Fit (F) brings all cards into view by the camera.
  if (width < 800) {
    await page.locator('.project-board').focus();
    await page.keyboard.press('f');
    await settle(page);
  }
  // One word in the middle of a long sentence: both sentences whole, only that word marked.
  await select(page, 'part/timer');
  const show = keys(page).getByRole('button', { name: 'Show what changed' });
  await show.click();
  await keys(page).locator('.change-panel').waitFor();
  await settle(page);
  let c = await comparison(page);
  assert.equal(c.heading, 'Claude Code changed this part’s sentence');
  assert.deepEqual(c.del, ['seat']);
  assert.deepEqual(c.ins, ['row']);
  assert.equal(c.words.replace(' row', ''), EARLIER, 'the earlier sentence is not whole');
  assert.equal(c.words.replace(' seat', ''), LATER, 'the sentence now is not whole');
  assert.equal(c.plain, EARLIER.replace(' seat', ''), 'an unchanged word is marked or stands twice');
  assert.ok(c.inside && !c.cut, 'the comparison is cut by the panel or the board at ' + width + ': ' + JSON.stringify(c));
  assert.ok(c.lines >= 2 && c.width <= 440 + 16, 'the long sentence does not wrap in a panel of at most 440 px: ' + JSON.stringify(c));
  assert.equal(await keys(page).getByRole('button', { name: 'Hide what changed' }).getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await keys(page).locator('.change-panel').evaluate((p) => [!!p.querySelector(':scope > .craft-head .craft-tile svg.amark'), !!p.querySelector(':scope > .craft-well > .change-words')]), [true, true],
    'the preview: a head with the writer\'s mark, the sentence in a well');
  await shot(page, '3-what-changed-after-' + width);
  // A short sentence with one word changed. A narrow board frames its notes first (F).
  if (width < 800) {
    await page.mouse.click(300, 560);
    await page.keyboard.press('f');
    await settle(page);
  }
  await select(page, 'pin/reworded');
  await keys(page).getByRole('button', { name: 'Show what changed' }).click();
  await keys(page).locator('.change-panel').waitFor();
  c = await comparison(page);
  assert.equal(c.heading, 'Codex changed this note’s sentence');
  assert.deepEqual([c.del, c.ins], [['piano'], ['oboe']]);
  // The sentence stayed and its detail changed: one statement, no two equal lines.
  await select(page, 'pin/detail');
  await keys(page).getByRole('button', { name: 'Show what changed' }).click();
  await keys(page).locator('.change-panel').waitFor();
  c = await comparison(page);
  assert.equal(c.heading, 'Codex changed this note’s detail');
  assert.equal(c.words, null, 'an unchanged sentence printed as a comparison');
  assert.ok(c.inside && !c.cut);
  await shot(page, '3-what-changed-detail-' + width);
  // A moved note: one statement.
  await select(page, 'pin/moved');
  await keys(page).getByRole('button', { name: 'Show what changed' }).click();
  await keys(page).locator('.change-panel').waitFor();
  c = await comparison(page);
  assert.equal(c.heading, 'Codex moved this note');
  assert.equal(c.words, null, 'a moved note printed its sentence twice');
  assert.ok(c.inside && !c.cut);
  await shot(page, '3-what-changed-moved-' + width);
  // “Craft”: the preview's head, the writer's mark in its tile, whose change and when; a picture put in the place of
  // another, the one before and the one now side by side in a well, the old one stepped back.
  if (width > 800) {
    await page.mouse.click(300, 560);
    await select(page, 'part/list');
    await keys(page).getByRole('button', { name: 'Show what changed' }).click();
    await keys(page).locator('.change-panel .change-pictures img').nth(1).waitFor();
    const p = await keys(page).locator('.change-panel').evaluate((panel) => ({ heading: panel.querySelector('.change-heading').textContent, mark: !!panel.querySelector('.craft-head > .craft-tile svg.amark'),
      facts: [...panel.querySelector('.craft-head .craft-facts').children].map((c) => c.textContent),
      pictures: [...panel.querySelectorAll('.change-picture')].map((f) => ({ label: f.querySelector('.change-picture-label').textContent, file: f.querySelector('.face-art').dataset.picture,
        opacity: getComputedStyle(f.querySelector('.face-art')).opacity, top: Math.round(f.getBoundingClientRect().top), loaded: f.querySelector('img').naturalWidth > 0 })),
      inWell: !!panel.querySelector('.craft-well.change-pictures') }));
    const day = await page.evaluate((t) => [new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(t), new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(t)], now - 60000);
    assert.deepEqual([p.heading, p.mark, p.facts, p.inWell], ['Codex changed this part’s picture', true, day, true], 'the head: whose change, to what, when: ' + JSON.stringify(p));
    assert.deepEqual(p.pictures.map((x) => [x.label, x.file, x.loaded]), [['Before', 'list-old.svg', true], ['Now', 'list.svg', true]], 'before and now: ' + JSON.stringify(p.pictures));
    assert.ok(p.pictures[0].top === p.pictures[1].top && Number(p.pictures[0].opacity) < 0.6 && Number(p.pictures[1].opacity) === 1, 'side by side, the old one stepped back: ' + JSON.stringify(p.pictures));
    assert.equal(await keys(page).locator('.take-back').count(), 1, 'the undo key stands once, at the preview\'s head');
    await shot(page, '3-what-changed-picture-' + width);
    if (out) await keys(page).screenshot({ path: path.join(out, '3-what-changed-picture-piece-' + name + '.png') });
  }
  step('Show what changed at ' + width + ' px: a long sentence whole with only “seat” and “row” marked, a short one with “piano” and “oboe”, a changed detail and a moved note as one statement each, nothing cut' + (width > 800 ? ', a picture before and now side by side' : ''));
}

async function board(browser, url) {
  const { page, calls } = await start(browser, url, boardScene());
  await page.locator('.project-board').waitFor();
  await settle(page);
  await removal(page, calls);
  await undo(page, calls);
  assert.deepEqual(page.errors, []);
  await page.context().close();
  // Selecting an entry acknowledges its write, and its keys stand while it stays selected: each width starts afresh.
  for (const width of [1440, 560]) {
    const fresh = await start(browser, url, boardScene(), { width, height: 900 });
    await fresh.page.locator('.project-board').waitFor();
    await settle(fresh.page);
    await whatChanged(fresh.page, width);
    assert.deepEqual(fresh.page.errors, []);
    await fresh.page.context().close();
  }
}

/** The owner's first photograph: the keys under an opened entry on a part's canvas. */
async function canvas(browser, url) {
  const scene = fixture('normal', 'board');
  canvasPlan(scene.plan, scene.records, scene.project.folder);
  const { page, calls } = await start(browser, url, scene);
  await page.locator('.project-board').waitFor();
  await thing(page, TIMER).locator('.board-card').dblclick({position:{x:8,y:8}});
  await page.waitForFunction(() => document.querySelectorAll('.board-plane > .canvas-board').length === 10);
  await settle(page);
  await thing(page, FLOW).locator('.canvas-badge[data-kind=decision]').click();
  const entry = page.locator('.canvas-entry');
  await entry.waitFor();
  assert.deepEqual(await entry.locator('.canvas-entry-keys > .craft-key > span:first-child').allTextContents(), ['Add to my message', 'Show as title', 'Remove this rule']);
  await shot(page, '1-entry-keys-after');
  await entry.getByRole('button', { name: 'Remove this rule' }).hover();
  assert.equal(await entry.getAttribute('data-outcome'), 'leaves');
  assert.equal(await entry.locator('.canvas-entry-sentence').evaluate((e) => getComputedStyle(e).textDecorationLine), 'line-through');
  await shot(page, '4-preview-canvas-remove-hover');
  await entry.getByRole('button', { name: 'Remove this rule' }).click();
  await waitFor(() => calls.some((c) => c.name === 'plan.write'), 'the rule removed');
  const back = page.locator('.board-foot .way-back');
  await back.waitFor();
  assert.equal(await text(back), 'Rule removed Put back the rule ⌘Z');
  await shot(page, '6-way-back-after-canvas-remove');
  assert.deepEqual(page.errors, []);
  await page.context().close();
  step('the keys under an opened entry on a canvas: Show as title, Add to my message, Remove this rule with its preview and its way back');
}

(async () => {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  const browser = await engine.launch();
  try {
    for (const run of [board, canvas])
      await run(browser, server.url).catch(async (e) => {
        if (out) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: path.join(out, 'fail-' + run.name + '-' + name + '.png') }).catch(() => {});
        throw e;
      });
    console.log(name + ': the keys check passed.');
  } finally {
    await browser.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
