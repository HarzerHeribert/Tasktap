// “Depth by rank” (align52-work/briefs/sp-style.md, B and D). Every key and surface of the Project views and the task
// field is held to its rank, read from computed styles (scripts/depth.cjs): the one main key of a surface wears the
// whole recipe (ring, top highlight, bottom shade, contact and soft shadow, a halo in its colour, a sheen), an ordinary
// key its ring, top highlight and contact shadow, rows, quiet keys and chips stay flat with a wash under the pointer,
// panels and the opened entry are a ring and one soft shadow, and pressed the recipe turns over and the key shrinks to
// about 0.97.
// An opened fold's lines arrive one after another, an opened entry's parts arrive 80 ms apart,
// each once and then still, and not at all under reduced motion; detail hung under its row is joined by rounded tree
// lines; a scrolling detail ends in a soft edge. The leftovers: a writer the plan does not know has no dot and no
// name; the board's own Undo and Redo and the person's way back name their thing and show their outcome.
// node scripts/depth-check.cjs [--webkit]
const assert = require('node:assert/strict');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { fixture, now } = require('./craft-scenes.cjs');
const { canvasPlan, TIMER, FLOW } = require('./part-canvas-fixture.cjs');
const { layers, rank, scaleOf } = require('./depth.cjs');

const name = engine.name();
const step = (s) => console.log(name + ': ' + s);
const claude = { kind: 'agent', agent: 'claude' };

/** The board scene, with a rule and an assumption that name no writer, a note whose detail scrolls, and a run of
 *  three lines in the record; every write the window makes holds at once and wakes the plan's reader. */
function boardScene() {
  const scene = fixture('normal', 'board');
  const plan = scene.plan;
  const item = (key, kind, text) => ({ agreement: 'unagreed', element: { key, name: text, text, body: { kind, at: null }, pictures: [] } });
  plan.items.push(item('decided/old-rule', 'decision', 'An old rule written before writers were recorded.'),
    item('assumed/old-guess', 'assumption', 'An old assumption with no writer.'));
  plan.board.push({ key: 'pin/long', x: -360, y: 0, part: null,
    pin: { says: 'Hall measurements, every row', agent: 'claude', author: claude, body: { kind: 'note', words: Array.from({ length: 60 }, (_, n) => 'Row ' + (n + 1) + ' hears the bell.').join('\n') } } });
  plan.unseen = [...(plan.unseen ?? []), { at: 'pin/long', record: 'record-long-note', added: true }];
  const line = (id, minutes, thing) => ({ id, when: now - minutes * 60000, who: 'claude', action: 'added', thing, tool: 'Note', place: 'pin/long', decision: false, replaces: null,
    blocks: [{ at: 'pin/long', file: 'board/pins/long.json', previous: null, previous_after: null, written_digest: '0'.repeat(64) }] });
  // “Craft”: a run shows its newest three lines; four more stand in its fold.
  scene.extra = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].map((n, i) => line('run-' + (i + 1), i + 1, 'Row ' + n));
  return scene;
}

async function start(browser, url, scene, viewport = { width: 1440, height: 900 }) {
  const calls = [];
  // The motions under test answer the person's action at the full level of effects (the fixtures hold them still).
  scene.records.prefs = scene.records.prefs.map((p) => (p.id === 'motion_ambient' ? { ...p, value: 'breathing' } : p));
  let page = scene.plan, serial = 0;
  const waiting = [];
  const publish = (next) => {
    page = { ...next, rev: page.rev + 1 };
    for (const wake of waiting.splice(0)) wake(page);
  };
  const receipt = () => ({ rev: page.rev, at: now, record: 'record-' + ++serial, action_id: 'board-' + serial });
  const held = { board: 0 };
  const base = scene.fixtureCall;
  const call = (n, a) => {
    if (n === 'plan.read') return a.since == null || a.since < page.rev ? page : new Promise((wake) => waiting.push(wake));
    if (n === 'plan.record' && scene.extra) { const r = base(n, a); return { ...r, lines: [...scene.extra, ...r.lines] }; }
    if (n === 'plan.write') {
      calls.push({ name: n, args: a });
      const e = a.edit;
      if (e.kind === 'write') {
        const at = e.element.key, element = { ...e.element, author: { kind: 'person' } };
        const items = page.items.some((i) => i.element.key === at) ? page.items.map((i) => (i.element.key === at ? { ...i, element } : i)) : [...page.items, { agreement: 'unagreed', element }];
        publish({ ...page, items, unseen: (page.unseen ?? []).filter((w) => w.at !== at) });
      }
      return receipt();
    }
    if (n === 'plan.board_write') {
      // `held.board`: the service answers a board edit that much later, as a loaded machine does.
      const answer = receipt(), late = held.board;
      calls.push({ name: n, args: a, action: answer.action_id });
      const put = new Map(a.put.map((i) => [i.key, i]));
      const land = () => (publish({ ...page, board: [...page.board.filter((i) => !a.remove.includes(i.key) && !put.has(i.key)), ...put.values()] }), { ...answer, rev: page.rev });
      return late ? new Promise((done) => setTimeout(() => done(land()), late)) : land();
    }
    if (n === 'plan.board_history') { calls.push({ name: n, args: a }); return { action_id: 'board-' + ++serial }; }
    return base(n, a);
  };
  const tab = await open(browser, {
    label: 'workspace', records: scene.records, url, query: '?project=' + scene.id + '&tab=project', projectFixture: call, dpr: 1,
    fixed: new Date(now), viewport, init: 'localStorage.setItem("align52.lastProject",' + JSON.stringify(scene.id) + ')',
  });
  tab.setDefaultTimeout(15000);
  await tab.locator('.project-board').waitFor();
  return { page: tab, calls, held };
}

const style = (l, pseudo) => l.evaluate((e, p) => { const s = getComputedStyle(e, p); return { shadow: s.boxShadow, filter: s.filter, transform: s.transform, background: s.backgroundColor + ' ' + s.backgroundImage, border: s.borderTopWidth }; }, pseudo ?? null);
const thing = (page, key) => page.locator('.board-plane > [data-board-key="' + key + '"]');
async function waitFor(fn, what, tries = 150) {
  for (let n = 0; n < tries; n++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 40)); }
  throw new Error('waited in vain: ' + what);
}
/** A key at rest, under the pointer and pressed: its rank in each, and its scale pressed. The press is let go away
 *  from the key, so that it does not act. */
async function pressable(page, key, expected, where) {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(150);
  const rest = await style(key);
  assert.equal(rank(rest.shadow), expected, where + ' at rest ' + rest.shadow);
  assert.equal(rest.filter, 'none', where + ' wears a filter');
  const b = await key.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(150);
  const hover = await style(key);
  assert.equal(rank(hover.shadow), expected, where + ' under the pointer ' + hover.shadow);
  assert.equal(hover.filter, 'none', where + ' wears a filter under the pointer');
  assert.notEqual(hover.background, rest.background, where + ' does not brighten under the pointer');
  await page.mouse.down();
  await page.waitForTimeout(220);
  const down = await style(key);
  await page.mouse.move(2, 2);
  await page.mouse.up();
  assert.equal(rank(down.shadow), 'pressed', where + ' pressed ' + down.shadow);
  assert.ok(Math.abs(scaleOf(down.transform) - 0.97) < 0.005, where + ' pressed is scaled ' + down.transform);
}
/** A key inside a floating ground: a word with its chord, flat at rest (no fill, ring or shadow), a faint wash under the
 *  pointer and under the keyboard, pressed by its tone alone (no shadow turned over, no scale). */
async function floatingWord(page, key, where) {
  const clear = 'rgba(0, 0, 0, 0)';
  await page.mouse.move(2, 2);
  await key.evaluate((k) => k.blur());
  await page.waitForTimeout(150);
  const rest = await style(key);
  assert.deepEqual([rank(rest.shadow), rest.background.startsWith(clear) ? 'clear' : rest.background, rest.filter], ['flat', 'clear', 'none'], where + ' at rest is not a flat word ' + JSON.stringify(rest));
  // The keyboard comes onto the key: focused, and a key pressed while it holds the focus. Chromium then shows the focus
  // as the keyboard's; WebKit keeps a button's focus from the pointer's kind (it does not tab to buttons either), so
  // there the keyboard's wash is read in Chromium alone.
  await key.focus();
  await page.keyboard.press('Shift');
  if (name === 'chromium' || await key.evaluate((k) => k.matches(':focus-visible'))) {
    assert.ok(await key.evaluate((k) => document.activeElement === k && k.matches(':focus-visible')), where + ' did not take the keyboard');
    const focused = await style(key);
    assert.equal(rank(focused.shadow), 'flat', where + ' under the keyboard wears a shadow ' + focused.shadow);
    assert.notEqual(focused.background, rest.background, where + ' has no wash under the keyboard');
  }
  await key.evaluate((k) => k.blur());
  const b = await key.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(150);
  const hover = await style(key);
  assert.equal(rank(hover.shadow), 'flat', where + ' under the pointer wears a shadow ' + hover.shadow);
  assert.notEqual(hover.background, rest.background, where + ' has no wash under the pointer');
  await page.mouse.down();
  await page.waitForTimeout(150);
  const down = await style(key);
  await page.mouse.move(2, 2);
  await page.mouse.up();
  await key.evaluate((k) => k.blur());
  assert.equal(rank(down.shadow), 'flat', where + ' pressed wears a shadow ' + down.shadow);
  assert.equal(scaleOf(down.transform), 1, where + ' pressed moves ' + down.transform);
  assert.ok(down.background !== rest.background && down.background !== hover.background, where + ' pressed keeps its tone ' + JSON.stringify([rest.background, hover.background, down.background]));
}
/** A row, a quiet key or a chip: flat, with a wash under the pointer. */
async function flat(page, l, where) {
  await page.mouse.move(2, 2);
  await page.waitForTimeout(120);
  const rest = await style(l);
  assert.equal(rank(rest.shadow), 'flat', where + ' is not flat ' + rest.shadow);
  await l.hover();
  await page.waitForTimeout(120);
  const hover = await style(l);
  assert.equal(rank(hover.shadow), 'flat', where + ' is not flat under the pointer ' + hover.shadow);
  assert.notEqual(hover.background, rest.background, where + ' has no wash under the pointer');
}
// The glow has three ice layers. Read the underlying surface separately when a selection is visible.
function restingShadow(shadow, selected = true) {
  return shadow.split(/,(?![^()]*\))/).filter(part => {
    const [layer] = layers(part);
    if (!layer) return true;
    const [r, g, b, alpha] = layer.color;
    return !((selected || alpha === 0) && r === 169 && g === 192 && b === 223 && layer.x === 0 && layer.y === 0 &&
      (layer.blur === 34 && layer.spread === -2 || layer.blur === 0 && [1, 4].includes(layer.spread)));
  }).join(',');
}
/** The height of the first element `selector` finds, every frame for `ms` from before `act` runs; -1 while there is
 *  none. */
async function heights(page, selector, act, ms = 520) {
  const sampled = page.evaluate(([sel, ms]) => new Promise((done) => {
    const out = [], t0 = performance.now();
    const tick = () => {
      const el = document.querySelector(sel);
      out.push(el ? Math.round(el.getBoundingClientRect().height * 10) / 10 : -1);
      if (performance.now() - t0 < ms) requestAnimationFrame(tick);
      else done(out);
    };
    requestAnimationFrame(tick);
  }), [selector, ms]);
  await page.waitForTimeout(40);
  await act();
  return sampled;
}
/** A fold's heights, frame by frame: opening they pass through values between nothing and what it holds and end at
 *  rest on its height; closing they pass through values between its height and nothing and end with the fold gone;
 *  under reduced motion the height comes, or goes, at once. */
function folds(seen, how, what) {
  const there = seen.filter((h) => h >= 0), last = seen.at(-1), top = Math.max(...there);
  const between = there.filter((h) => h > 1 && h < top - 1);
  if (how === 'opens') {
    assert.ok(top > 8 && last === top && seen.slice(-6).every((h) => h === top), what + ' does not end at rest on its height ' + JSON.stringify(seen));
    assert.ok(between.length >= 2 && between.some((h, i) => i && h > between[i - 1]), what + ' does not grow through its height ' + JSON.stringify(seen));
  } else if (how === 'closes') {
    assert.equal(last, -1, what + ' stays in the page ' + JSON.stringify(seen));
    assert.ok(between.length >= 2 && between.some((h, i) => i && h < between[i - 1]), what + ' does not shrink through its height ' + JSON.stringify(seen));
  } else if (how === 'at once') {
    assert.deepEqual(there.filter((h) => h !== top), [], what + ' moves ' + JSON.stringify(seen));
    assert.ok(top > 8, what + ' did not open ' + JSON.stringify(seen));
  } else {
    assert.equal(last, -1, what + ' stays in the page ' + JSON.stringify(seen));
    assert.deepEqual(there.filter((h) => h !== top), [], what + ' moves ' + JSON.stringify(seen));
  }
}
/** The motions running inside an element, by name, with their delays; and whether any still runs. */
const motions = (l) => l.evaluate((e) => e.getAnimations({ subtree: true }).map((a) => ({ name: a.animationName, delay: a.effect.getTiming().delay, state: a.playState,
  at: a.effect.target === e ? 'self' : [...e.querySelectorAll('*')].indexOf(a.effect.target) })));
/** Record every CSS animation named `animName` inside `selector` from before the action that triggers it, via both
 *  `getAnimations({ subtree: true })` (on mutation and every frame) and `animationstart`, so short `backwards`-filled
 *  animations (220 ms `line-in` / `part-in`) are never missed if the check's next await resolves late. */
async function watchAnimations(page, selector, animName) {
  const key = '__watchAnim_' + Math.random().toString(36).slice(2);
  await page.evaluate(([k, sel, anim]) => {
    const seen = new Map();
    const recordTarget = (root, target, delay, state) => {
      if (!(target instanceof Element) || seen.has(target)) return;
      const all = [...root.querySelectorAll('*')];
      seen.set(target, { name: anim, delay, state, at: target === root ? -1 : all.indexOf(target) });
    };
    const scan = () => {
      const root = document.querySelector(sel);
      if (!root) return;
      void getComputedStyle(root).opacity;
      for (const a of root.getAnimations({ subtree: true })) {
        if (a.animationName !== anim) continue;
        recordTarget(root, a.effect?.target, Number(a.effect.getTiming().delay) || 0, a.playState);
      }
    };
    const onStart = (e) => {
      if (e.animationName !== anim) return;
      const root = document.querySelector(sel);
      if (!root || !root.contains(e.target)) return;
      scan();
      if (!seen.has(e.target)) {
        const delayMs = Math.round((parseFloat(getComputedStyle(e.target).animationDelay) || 0) * 1000);
        recordTarget(root, e.target, delayMs, 'running');
      }
    };
    let active = true;
    let raf = 0;
    const tick = () => {
      if (!active) return;
      scan();
      raf = requestAnimationFrame(tick);
    };
    const obs = new MutationObserver(scan);
    obs.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('animationstart', onStart, true);
    raf = requestAnimationFrame(tick);
    window[k] = async () => {
      scan();
      if (seen.size === 0) {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        scan();
      }
      active = false;
      cancelAnimationFrame(raf);
      obs.disconnect();
      document.removeEventListener('animationstart', onStart, true);
      const out = [...seen.values()].sort((a, b) => a.at - b.at);
      delete window[k];
      return out;
    };
  }, [key, selector, animName]);
  return () => page.evaluate((k) => window[k](), key);
}
const stillAfter = async (page, l, ms, what) => {
  await page.waitForTimeout(ms);
  const running = (await motions(l)).filter((m) => m.state === 'running');
  assert.deepEqual(running, [], what + ' still moves');
};

/** Pinch down to 20% on either the project board or a part canvas. */
async function zoomOut(page) {
  await page.evaluate(() => {
    const port = document.querySelector('.project-board'), r = port.getBoundingClientRect();
    const zoom = Number(port.querySelector('.board-plane').dataset.zoom);
    port.dispatchEvent(new WheelEvent('wheel', { deltaY: -Math.log(0.2 / zoom) / 0.009, ctrlKey: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, cancelable: true, bubbles: true }));
  });
  await page.waitForFunction(() => Math.abs(Number(document.querySelector('.board-plane')?.dataset.zoom) - 0.2) < 0.001);
  await page.waitForTimeout(300);
}

async function board(browser, url) {
  const scene = boardScene();
  const { page, calls, held } = await start(browser, url, scene);
  await page.waitForTimeout(400);

  // A part's card uses the shared surface.
  assert.equal(rank(restingShadow((await style(thing(page, 'part/timer').locator('.board-card').first())).shadow, false)), 'surface', 'a part\'s card is one surface');
  // The task field is a light typing field; its send key the one main key; the view switch a row of quiet keys.
  assert.equal(rank((await style(page.locator('.project-composer .cap'))).shadow), 'field', 'the task field');
  await page.locator('.project-composer textarea').fill('Draw the hall from the stage.');
  const send = page.locator('.project-composer button.key[type=submit]');
  await page.waitForTimeout(200);
  const halo = layers((await style(send)).shadow).find((l) => !l.inset && !l.y && l.blur > 0);
  assert.ok(halo && halo.color[3] <= 0.2, 'the halo is minuscule ' + JSON.stringify(halo));
  assert.match((await style(send)).background, /linear-gradient/, 'the main key has its sheen');
  await pressable(page, send, 'main', 'the send key');
  await page.locator('.project-composer textarea').fill('');
  await flat(page, page.locator('.project-path .path-picker > button.path-step'), 'the path view step');
  step('the task field is a light field, its send key the main key, the view step quiet');

  // A selected note an agent added: the floating ground at it is a surface, and every key inside it is a word with its
  // chord (the owner: “flat words as before”); its chip in the task field is flat.
  await thing(page, 'pin/long').locator('.board-card').first().click();
  const panel = page.locator('.selection-keys:not([hidden])');
  await panel.locator('.btn').first().waitFor();
  assert.equal(rank((await style(panel)).shadow), 'surface', 'the floating keys\' ground');
  const words = panel.locator('.btn');
  for (let n = 0; n < await words.count(); n++) await floatingWord(page, words.nth(n), 'the floating key “' + (await words.nth(n).textContent()).trim() + '”');
  // “Craft”: the chip in the task field is a small well, one hairline ring and no shadow, a wash under the pointer.
  const chip = page.locator('.project-composer :is(.about-chip, .board-task-chip)').first();
  if (await chip.count()) {
    await page.mouse.move(2, 2);
    await page.waitForTimeout(120);
    const rest = await style(chip);
    assert.ok(rank(rest.shadow) === 'ring' && layers(rest.shadow).every((l) => l.spread <= 0.5), 'the chip in the task field is a small well with one hairline ' + rest.shadow);
    await chip.hover();
    await page.waitForTimeout(120);
    const hover = await style(chip);
    assert.equal(rank(hover.shadow), 'ring', 'the chip keeps its hairline under the pointer ' + hover.shadow);
    assert.notEqual(hover.background, rest.background, 'the chip has a wash under the pointer');
  }
  step('the keys at a selection are flat words with their chord on a surface: a wash under the pointer and the keyboard, a tone pressed, nothing moves; the chip is a small well');

  // The board's own Undo and Redo name their thing and show their outcome.
  await thing(page, 'part/timer').locator('.board-card').first().click();
  await page.keyboard.press('ArrowRight');
  const offer = page.locator('.board-foot .board-offer');
  await waitFor(async () => /^Move Rehearsal timer back/.test((await offer.textContent().catch(() => '')) ?? ''), 'the undo of a move');
  await offer.hover();
  assert.equal(await thing(page, 'part/timer').getAttribute('data-outcome'), 'returns', 'the moved card shows where it returns');
  await offer.click();
  await waitFor(() => calls.some((c) => c.name === 'plan.board_history' && c.args.direction === 'undo'), 'the undo');
  await waitFor(async () => /^Move Rehearsal timer again/.test((await offer.textContent().catch(() => '')) ?? ''), 'the redo of a move');
  await page.mouse.move(2, 2);
  step('Undo after a move says "Move Rehearsal timer back" and shows the card returning; Redo says "Move Rehearsal timer again"');

  // ⌘Z while the person's latest board edit is still on its way to the service takes back that edit, once it has
  // landed, and not the edit before it (connection-check, under load, undid the pen's connection instead of the move).
  await thing(page, 'part/timer').locator('.board-card').first().click();
  await page.keyboard.press('ArrowLeft');
  await waitFor(async () => /^Move Rehearsal timer back/.test((await offer.textContent().catch(() => '')) ?? ''), 'the first move landed');
  const before = calls.filter((c) => c.name === 'plan.board_write').length;
  held.board = 1500;
  await page.keyboard.press('ArrowDown');
  await waitFor(() => calls.filter((c) => c.name === 'plan.board_write').length === before + 1, 'the second move sent');
  const latest = calls.filter((c) => c.name === 'plan.board_write').at(-1).action;
  const undone = calls.filter((c) => c.name === 'plan.board_history').length;
  await page.keyboard.press('Meta+z');
  held.board = 0;
  await waitFor(() => calls.filter((c) => c.name === 'plan.board_history').length === undone + 1, 'the undo while the move was on its way', 150);
  assert.deepEqual(calls.filter((c) => c.name === 'plan.board_history').at(-1).args.action_id, latest, 'the undo took back an earlier edit than the latest');
  step('⌘Z pressed while the latest move is on its way takes back that move once it lands');

  // A scrolling detail inside the opened entry ends in a soft edge.
  await page.keyboard.press('Escape');
  await thing(page, 'pin/long').locator('.board-card').first().click();
  const detail = page.locator('.entry-detail').first();
  await detail.waitFor();
  await waitFor(async () => /down/.test((await detail.getAttribute('data-more')) ?? ''), 'the detail says there is more below');
  assert.match(await detail.evaluate((e) => { const s = getComputedStyle(e); return s.maskImage || s.webkitMaskImage; }), /gradient/, 'the detail ends in a soft edge');
  await page.keyboard.press('Escape');
  step('a long detail ends in a soft masked edge');

  // A Vision line of the person's own: its way back names the line and shows the earlier words in place. The person
  // reads the purpose at 100 %, its head in view.
  await page.locator('.project-board').focus();
  await page.evaluate(() => __ws.command('reset'));
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const port = document.querySelector('.project-board'), v = port.getBoundingClientRect();
    const c = port.querySelector('.board-plane > [data-board-key="purpose"] > .board-card').getBoundingClientRect();
    port.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: c.left - v.left - 80, deltaY: c.top - v.top - 24 }));
  });
  await page.waitForTimeout(200);
  await thing(page, 'purpose').locator('.board-card').first().click({ position: { x: 12, y: 8 } });
  const line = page.locator('.vision-line[data-vision="vision/for-whom"]').first();
  const was = scene.plan.items.find((i) => i.element.key === 'vision/for-whom').element.text;
  await line.locator('button.vision-value').click();
  await line.locator('textarea').fill('A stage manager and the cast.');
  await line.locator('textarea').press('Enter');
  const back = line.getByRole('button', { name: 'Undo your change to For whom' });
  await back.waitFor();
  // The key came where the pointer was not: the pointer moves onto it.
  await page.mouse.move(2, 2);
  await back.hover();
  const earlier = line.locator('.foretold[data-outcome=returns] .foretold-was');
  await earlier.waitFor();
  assert.equal((await earlier.textContent()).trim(), was.trim(), 'the earlier words');
  assert.equal(await earlier.evaluate((e) => getComputedStyle(e).visibility), 'visible', 'the earlier words stand in place');
  await page.mouse.move(2, 2);
  step('a Vision line\'s way back says "Undo your change to For whom" and shows the earlier words in place');

  // The Rules: a rule and an assumption with no known writer have no dot and no name; a selected rule's keys are
  // ordinary keys; its rows are flat.
  await page.keyboard.press('Escape');
  await require('./part-list.cjs').chooseView(page, 'Rules');
  const old = page.locator('.rule-row[data-key="decided/old-rule"]');
  await old.waitFor();
  assert.equal(await old.locator('.author-mark, svg circle').count(), 0, 'a rule with no writer carries a mark');
  for (const filter of ['All', 'Assumptions']) {
    const button = page.locator('nav[aria-label="Rules filter"] button', { hasText: filter });
    if (await button.count()) await button.first().click();
    assert.ok(!(await page.locator('.project-rules').textContent()).includes('Unknown agent'), 'the Rules name an unknown agent');
  }
  await page.locator('nav[aria-label="Rules filter"] button', { hasText: 'All' }).first().click();
  await flat(page, page.locator('.rule-row:not([data-selected])').first(), 'a rule\'s row');
  await old.locator('.rule-select').click();
  await pressable(page, old.locator('.rule-keys .craft-key:not(.rule-take-back)').first(), 'key', 'a rule\'s key');
  step('a rule and an assumption with no known writer show no dot and no name; rule keys are ordinary keys, rows flat');

  // The Record (“Craft”): a run shows its newest three lines in its well; its key opens the rest in place, the fold
  // growing by its own row while the lines arrive one after another; the key closes it again.
  await require('./part-list.cjs').chooseView(page, 'Record');
  const head = page.locator('.record-run[data-run="run-1"] > .craft-head .craft-key');
  await head.waitFor();
  const runFold = '.record-run[data-run="run-1"] .record-more-lines';
  const lines = page.locator(runFold);
  const stopLines = await watchAnimations(page, runFold, 'line-in');
  const opening = await heights(page, runFold, async () => {
    await head.click();
    await lines.waitFor();
  });
  const moving = await stopLines();
  const arriving = moving.filter((m) => m.name === 'line-in').map((m) => m.delay);
  assert.ok(arriving.length >= 3 && arriving.every((d, i) => !i || d > arriving[i - 1]), 'the lines arrive one after another ' + JSON.stringify(arriving));
  folds(await opening, 'opens', 'the run');
  assert.notEqual(await lines.locator('.record-line').first().evaluate((e) => getComputedStyle(e).boxShadow), 'none', 'the first line of the fold stands under a hairline as every line does');
  await stillAfter(page, lines, 600, 'the opened run');
  assert.equal(await lines.getAttribute('data-moving'), null, 'the opened run is still on its way');
  folds(await heights(page, runFold, () => head.click()), 'closes', 'the run');
  assert.equal(await lines.count(), 0, 'the closed run stays in the page');
  step('a run’s key opens the rest of its lines by its fold, the lines arriving one after another, rests with nothing running, and closes it again');

  // Reduced motion: the same run opens and closes at once, without a motion.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  folds(await heights(page, runFold, () => head.click()), 'at once', 'the run under reduced motion');
  assert.deepEqual((await motions(lines)).filter((m) => m.state === 'running'), [], 'a motion under reduced motion');
  folds(await heights(page, runFold, () => head.click()), 'gone at once', 'the run under reduced motion');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  step('under reduced motion the run opens and closes at once');

  // The List: a part, the open points and an open point's detail open by their row with their lines in turn.
  await require('./part-list.cjs').chooseView(page, 'List');
  const partFold = 'tr.outline-open:not([data-outline-content="open-points"]) .fold-row';
  folds(await heights(page, partFold, () => page.locator('.outline-button[data-outline=part][data-filled] .outline-chevron').first().click()), 'opens', 'a part in the List');
  const fold = page.locator(partFold).first();
  await stillAfter(page, fold, 600, 'the opened part');
  folds(await heights(page, partFold, () => page.locator('.outline-button[data-outline=part][data-filled] .outline-chevron').first().click()), 'closes', 'a part in the List');
  const pointsFold = '[data-outline-content="open-points"] > .fold-row';
  folds(await heights(page, pointsFold, () => page.locator('.outline-points-row .outline-button').click()), 'closes', 'the open points');
  folds(await heights(page, pointsFold, () => page.locator('.outline-points-row .outline-button').click()), 'opens', 'the open points');
  await stillAfter(page, page.locator(pointsFold), 600, 'the open points');
  const pointFold = '.outline-point .fold-row';
  folds(await heights(page, pointFold, () => page.locator('.outline-point .plan-line').first().click()), 'opens', 'an open point\'s detail');
  await stillAfter(page, page.locator(pointFold), 600, 'an open point\'s detail');
  folds(await heights(page, pointFold, () => page.locator('.outline-point .plan-line').first().click()), 'closes', 'an open point\'s detail');
  step('a part, the open points and a point\'s detail open in the List by their row, rest with nothing running, and close by their row');

  // A part keeps its resting surface when its content changes to the title.
  await require('./part-list.cjs').chooseView(page, 'Board');
  await page.locator('.board-worktable:not([data-scope])').waitFor();
  const shadows = () => page.locator('.part-card').evaluateAll(cards => cards.map(c => [c.dataset.part, getComputedStyle(c).boxShadow]));
  const near = await shadows();
  await zoomOut(page);
  assert.deepEqual(await shadows(), near, 'the title face changes a card shadow');
  step('each part keeps its surface at the far level');

  assert.deepEqual(page.errors, []);
  await page.context().close();
}

async function canvas(browser, url) {
  const scene = fixture('normal', 'board');
  canvasPlan(scene.plan, scene.records, scene.project.folder);
  // The entries counted on the flow name no writer.
  for (const i of scene.plan.items) if (i.element.body.kind === 'decision') delete i.element.author;
  const { page } = await start(browser, url, scene);
  await thing(page, TIMER).locator('.board-card').dblclick({position:{x:8,y:8}});
  await page.waitForFunction(() => document.querySelectorAll('.board-plane > .canvas-board').length === 10);
  await page.waitForTimeout(600);
  // The text file under the flow hangs on a rounded tree line.
  const docked = page.locator('.board-worktable[data-scope] .board-dock .dock-entry').first();
  await docked.waitFor();
  const tree = await docked.evaluate((e) => { const s = getComputedStyle(e, '::before'); return { radius: s.borderBottomLeftRadius, left: s.borderLeftWidth, bottom: s.borderBottomWidth }; });
  assert.deepEqual(tree, { radius: '6px', left: '1px', bottom: '1px' }, 'the text file hangs on a rounded tree line');

  await flat(page, thing(page, FLOW).locator('.canvas-badge').first(), 'a badge');
  const stopParts = await watchAnimations(page, '.canvas-entry', 'part-in');
  await thing(page, FLOW).locator('.canvas-badge[data-kind=decision]').click();
  const entry = page.locator('.canvas-entry');
  await entry.waitFor();
  const parts = (await stopParts()).filter((m) => m.name === 'part-in');
  const delays = parts.map((m) => m.delay).sort((a, b) => a - b);
  // “Craft”: its head, its well and its keys.
  assert.ok(delays.length >= 3, 'the opened entry has too few parts: ' + JSON.stringify(parts));
  assert.deepEqual(delays, delays.map((_, i) => i * 80), 'the opened entry\'s parts arrive 80 ms apart ' + JSON.stringify(parts));
  await stillAfter(page, entry, 900, 'the opened entry');
  const picked = (await style(entry)).shadow, base = restingShadow(picked);
  assert.deepEqual([layers(picked).length - layers(base).length, rank(base)], [3, 'surface'], 'the opened entry glows over its resting surface');
  assert.ok(!(await entry.locator('.craft-facts > *').allTextContents()).some((f) => /Claude|Codex|agent/i.test(f)), 'an entry with no writer names one');
  assert.ok(!(await entry.textContent()).includes('Unknown agent'), 'the opened entry names an unknown agent');
  await pressable(page, entry.locator('.canvas-entry-keys > .craft-key').first(), 'key', 'a key of the opened entry');
  step('the opened entry is a surface whose parts arrive 80 ms apart and then rest; an entry with no writer names none; its keys are ordinary');

  // A part keeps each drawing's resting surface through the pinch.
  await page.keyboard.press('Escape');
  const surfaces = () => page.locator('.canvas-board-frame').evaluateAll(els => els.filter(e =>
    e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(e => [e.dataset.kind, getComputedStyle(e).boxShadow]));
  const near = await surfaces();
  assert.ok(near.length > 0, 'no visible drawing surfaces before the pinch');
  await zoomOut(page);
  assert.deepEqual(await surfaces(), near, 'zoom changed a drawing surface');
  step('all drawing surfaces keep their resting depth at 20%');
  assert.deepEqual(page.errors, []);
  await page.context().close();
}

(async () => {
  const server = await serve(path.join(__dirname, '../ui/dist'));
  let browser;
  try {
    browser = await engine.launch();
    await board(browser, server.url);
    await canvas(browser, server.url);
    console.log(name + ': the depth check passed.');
  } finally {
    await browser?.close();
    await server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
