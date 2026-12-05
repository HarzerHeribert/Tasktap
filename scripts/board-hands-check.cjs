// Foundry 29. Drive the same board, terminal and Composer in both browser
// engines and the isolated Mac host. DataTransfer keeps the test's clip local.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { duration, observeTravel, recordTiming, waitAtRest, waitGone } = require('./certain.cjs');
const engineName = require('./check-browser.cjs').name();
const { planService } = require('./project-surface-check.cjs');
const { connectPage } = require('./rebuild-loop.cjs');
const { serve } = require('./motion-pages.cjs');
const { launch, DEBUG, root } = require('./app-driver.cjs');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function plan(folder, source) {
  const dir = path.join(folder, '.align52/project');
  fs.mkdirSync(path.join(dir, 'flow'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'purpose.md'), '# Purpose\n\nChoose a tea and time its steep.\n');
  fs.writeFileSync(
    path.join(dir, 'parts.md'),
    source
      ? '# Parts\n\n## Tea picker\nKey: part/tea-picker\n\nChoose a tea by name.\n\n## Timer\nKey: part/timer\n\nRing when the tea is ready.\n'
      : '# Parts\n\n## Kettle\nKey: part/kettle\n\nHeat the water.\n',
  );
  if (source) {
    fs.writeFileSync(
      path.join(dir, 'flow/tea-picker.md'),
      '# Flow\n\n## Find tea\nKey: step/find-tea\nPicture: steep.webm | The first pour.\n\nRead the tea name.\n',
    );
    const recording = Buffer.alloc(260000);
    for (let i = 0; i < recording.length; i++) recording[i] = i % 251;
    fs.writeFileSync(path.join(folder, 'steep.webm'), recording);
  }
}

// This function runs inside the actual window. Keep its helpers independent
// of Playwright so WKWebView receives the same clipboard and drag events.
function controls(tin) {
  document.addEventListener('pointerdown', e => hand.lastPointer = e.pointerId, true);
  const q = (s) => document.querySelector(s);
  const board = () => q('.project-board');
  // A pin docked under its part's card is a row there, with no card of its own.
  const node = (key) => q('[data-board-key="' + key + '"] .board-card') ?? q('[data-dock-key="' + key + '"] > .dock-entry');
  const xy = (el) => {
    const r = el.getBoundingClientRect();
    return { clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
  };
  const empty = () => {
    const r = board().getBoundingClientRect();
    return { clientX: r.x + r.width - 18, clientY: r.y + 18 };
  };
  const pointer = (type, el, pt, extra = {}) =>
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 17,
        button: 0,
        ...pt,
        ...extra,
      }),
    );
  const drag = (type, el, dt, pt) => {
    const e = new MouseEvent(type, { bubbles: true, cancelable: true, ...pt });
    Object.defineProperty(e, 'dataTransfer', { value: dt });
    return el.dispatchEvent(e);
  };
  const clip = (type, dt, el = board()) => {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'clipboardData', { value: dt });
    return el.dispatchEvent(e);
  };
  const key = (key, el = board(), shiftKey = false) => {
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, metaKey: true, bubbles: true, cancelable: true }));
  };
  const pick = (id, shiftKey = false) => {
    const el = node(id),
      place = xy(el);
    pointer('pointerdown', el, place, { shiftKey });
    pointer('pointerup', el, place, { shiftKey });
  };
  const files = (...names) => {
    const data = new DataTransfer();
    const leaf =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#dedac8"/><path d="M45 65Q52 18 122 15Q114 64 45 65Z" fill="#476345"/><path d="M39 72L103 29" stroke="#83936b" stroke-width="3"/></svg>';
    names.forEach((name) =>
      data.items.add(new File([name === 'Tin.svg' ? tin : leaf], name, { type: 'image/svg+xml' })),
    );
    return data;
  };
  const words = (text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    return data;
  };
  const over = (data, id) => drag('dragover', id ? node(id) : board(), data, id ? xy(node(id)) : empty());
  const drop = (data, id) => drag('drop', id ? node(id) : board(), data, id ? xy(node(id)) : empty());
  const reference = (id, destination) => {
    const source = node(id);
    pointer('pointerdown', source, xy(source));
    pointer('pointermove', board(), xy(destination));
    pointer('pointerup', board(), xy(destination));
  };
  // Sample the pointer-owned lift and the saved landing from the same press.
  const watch = async (id) => {
    const el = node(id), thing = el.closest('[data-board-key]');
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    };
    const run = window.__drop = { frames: [], start: box(thing), done: false };
    const p = xy(el), to = { clientX: p.clientX + 48, clientY: p.clientY + 32 };
    pointer('pointerdown', el, p);
    pointer('pointermove', board(), to);
    // Let the lift transition finish naturally, as under a hand held before release.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await Promise.allSettled(thing.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming?.().iterations !== Infinity).map((a) => a.finished));
    await new Promise((r) => requestAnimationFrame(r));
    const rectangle = q('[data-landing-for="' + id + '"]');
    run.target = box(rectangle);
    run.world = [parseFloat(rectangle.style.left), parseFloat(rectangle.style.top)];
    run.lifted = box(thing);
    const startTime = performance.now();
    const tick = () => {
      run.frames.push(box(thing));
      const landing = thing.hasAttribute('data-hand');
      const running = thing.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect?.getTiming?.().iterations !== Infinity);
      if (landing || running) requestAnimationFrame(tick);
      else {
        run.measuredMs = performance.now() - startTime;
        run.done = true;
      }
    };
    requestAnimationFrame(tick);
    pointer('pointerup', board(), to);
    return true;
  };
  window.hand = {
    watch,
    q,
    node,
    board,
    xy,
    empty,
    pointer,
    drag,
    clip,
    key,
    pick,
    files,
    words,
    over,
    drop,
    reference,
  };
  return true;
}

// Cross the pointer threshold in small steps and repeat on the same live DOM.
async function consecutiveDrags(page, project, card, note) {
  await page.evaluate(() => {
    hand.pointers = new Set();
    document.addEventListener('selectionchange', () => {
      if (getSelection().toString()) hand.selectedText = true;
    });
    document.addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') hand.pointers.add(e.pointerId);
    }, true);
  });
  const clean = '[data-hand],[data-drag-source],[data-landing-for],[data-dragging]';
  let framed;
  // Cancel the first lift, then make five consecutive drops in the same page.
  for (const [index, key] of [card, card, card, card, note, note].entries()) {
    const item = page.locator('[data-board-key="' + key + '"]');
    if (key !== framed) {
      await page.evaluate(([project, key]) => __board.showOnBoard(project, key), [project, key]);
      await item.locator('> .board-card:is([aria-current=true],[aria-pressed=true])').waitFor();
      await page.waitForFunction(() => !document.querySelector('.project-board[data-travel], .project-board[data-prepare-travel]'));
      framed = key;
    }
    const words = item.locator(key === note ? '.entry-card-words .entry-text' : '.glance-says').first();
    // The board's port is `overflow: clip`, so nothing but the camera can move it; verify the port starts at [0, 0]
    // with the camera-framed card inside it before hovering.
    const framedInside = await words.evaluate((el) => {
      const port = el.closest('.project-board');
      const w = el.getBoundingClientRect(), p = port.getBoundingClientRect();
      return {
        scroll: [port.scrollLeft, port.scrollTop],
        inside: w.left >= p.left && w.left + 16 <= p.right && w.top >= p.top && w.top + 16 <= p.bottom,
        words: [w.x, w.y],
        port: [p.x, p.y, p.width, p.height],
      };
    });
    assert.deepEqual(framedInside.scroll, [0, 0], 'drag ' + index + ': the board\'s port was scrolled before the drag ' + JSON.stringify(framedInside));
    assert.ok(framedInside.inside, 'drag ' + index + ': the camera framed the card inside the board ' + JSON.stringify(framedInside));
    await words.hover({ position: { x: 8, y: 8 } });
    const text = await words.boundingBox(), before = await item.boundingBox();
    const x = text.x + 8, y = text.y + 8, dx = index % 2 ? -46 : 46;
    await page.evaluate(() => { hand.pointers.clear(); hand.selectedText = false; });
    const sample = key === note && index === 4;
    if (sample) {
      // Count executions of the other card faces, including renders that leave their DOM identical.
      await page.evaluate(() => {
        const opts = __board.renderOptions, render = opts.__r, send = window.windowWire;
        hand.during = { otherCards: 0, messages: 0 };
        opts.__r = vnode => {
          render?.(vnode);
          if (vnode.props.part?.key && vnode.props.page && typeof vnode.props.enter === 'function')
            hand.during.otherCards++;
        };
        window.windowWire = bytes => { hand.during.messages++; return send(bytes); };
        hand.endSample = () => { opts.__r = render; window.windowWire = send; return hand.during; };
      });
    }
    await page.mouse.down();
    await page.mouse.move(x + 4, y, { steps: 2 });
    await page.mouse.move(x + dx, y + 33, { steps: 8 });
    await page.mouse.move(x + dx, y + 34);
    await page.locator('[data-board-key="' + key + '"][data-hand=lifted]').waitFor();
    if (sample) {
      await page.mouse.move(x + dx + 18, y + 40, { steps: 12 });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.deepEqual(await page.evaluate(() => hand.endSample()), { otherCards: 0, messages: 0 },
        'moving the note leaves the neighbouring part card and service idle');
    }
    const target = await page.locator('[data-landing-for="' + key + '"]').boundingBox();
    assert.ok(target && Math.hypot(target.x - before.x, target.y - before.y) > 3, 'drag ' + index + ' previews a move');
    const cancel = index === 0;
    if (cancel) await page.keyboard.press('Escape');
    // What the release meets, said with a failure: the board's port and native scroll, the camera, and the element under
    // the pointer where the button comes up.
    const release = [x + dx + (sample ? 18 : 0), y + (sample ? 40 : 34)];
    const met = await item.evaluate((card, [px, py]) => {
      const port = card.closest('.project-board'), r = port.getBoundingClientRect(), under = document.elementFromPoint(px, py);
      const name = (el) => el ? el.tagName.toLowerCase() + '.' + String(el.className?.baseVal ?? el.className).trim().split(/\s+/).slice(0, 3).join('.') : 'nothing';
      return { port: [r.x, r.y, r.width, r.height], scroll: [port.scrollLeft, port.scrollTop], travel: port.hasAttribute('data-travel') || port.hasAttribute('data-prepare-travel'),
        camera: getComputedStyle(port.querySelector('.board-plane')).transform, under: name(under), within: name(under?.closest('.board-tools, .project-composer, .board-plane, .project-board, .side')) };
    }, release);
    assert.deepEqual(met.scroll, [0, 0], 'drag ' + index + ': the board\'s port was scrolled during the drag ' + JSON.stringify({ key, release, met }));
    await page.mouse.up();
    await page.waitForFunction(selector => !document.querySelector(selector), clean);
    const after = await item.boundingBox(), expected = cancel ? before : target;
    assert.ok(['x', 'y', 'width', 'height'].every(k => Math.abs(after[k] - expected[k]) <= 0.5),
      (cancel ? 'Escape restores the card' : 'drag ' + index + ' lands in its rectangle') + JSON.stringify({ key, after, expected, before, release, met }));
    const state = await page.evaluate(() => ({
      captured: [...hand.pointers].some(id => [...document.querySelectorAll('*')].some(el => el.hasPointerCapture(id))),
      observed: hand.pointers.size > 0,
      selectedText: hand.selectedText,
      selection: getSelection().rangeCount,
    }));
    assert.deepEqual(state, {captured: false, observed: true, selectedText: false, selection: 0}, 'drag ' + index + ' releases the hand');
  }
}

async function story(ask, rpc, folder, other, exe, record, browserPage) {
  const check = async (expr) => {
    while (!(await ask('Boolean(' + expr + ')'))) await wait(40);
  };
  await check('window.__ws?.ui.ready');
  const first = await ask('__ws.uuid7()'),
    second = await ask('__ws.uuid7()');
  await rpc('project.add', { id: first, folder });
  await rpc('project.add', { id: second, folder: other });
  const show = async (id, part) => {
    await ask('(__ws.show(' + JSON.stringify(id) + '),true)');
    await check('document.querySelector(\'[data-part="' + part + '"]\')');
  };
  await show(first, 'part/tea-picker');
  await ask(
    '(' +
      controls.toString() +
      ')(' +
      JSON.stringify(fs.readFileSync(path.join(root, 'scripts/fixtures/tea-tin.svg'), 'utf8')) +
      ')',
  );
  if (browserPage) {
    const board = browserPage.locator('.project-board');
    await board.focus();
    await browserPage.keyboard.press('p');
    await browserPage.locator('[data-pen=line]').click();
    const rect = await board.boundingBox(), x = rect.x + rect.width * .6, y = rect.y + rect.height * .6;
    for (const end of ['Escape', 'blur', 'hidden', 'lostpointercapture', 'pointercancel', 'outside']) {
      await browserPage.mouse.move(x, y);
      await browserPage.mouse.down();
      await browserPage.mouse.move(x + 35, y + 32, { steps: 4 });
      await browserPage.locator('.shape-sketch').waitFor({ state: 'attached' });
      if (end === 'Escape') await browserPage.keyboard.press('Escape');
      if (end === 'blur') await browserPage.evaluate(() => window.dispatchEvent(new Event('blur')));
      if (end === 'hidden') await browserPage.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value:true, configurable:true });
        try { document.dispatchEvent(new Event('visibilitychange')); } finally { delete document.hidden; }
      });
      if (end === 'lostpointercapture' || end === 'pointercancel') {
        await board.evaluate((el, type) => {
          const id = hand.lastPointer;
          const owner = [...el.querySelectorAll('*'), el].find(node => node.hasPointerCapture(id));
          if (type === 'lostpointercapture') owner.releasePointerCapture(id);
          else owner.dispatchEvent(new PointerEvent(type, { pointerId: id, bubbles: true }));
        }, end);
        await browserPage.mouse.move(x + 38, y + 32);
      }
      if (end === 'outside') await browserPage.mouse.move(2, 2);
      if (end !== 'outside') assert.equal(await browserPage.locator('.shape-sketch').count(), 0, end + ' ends the gesture before release');
      await browserPage.mouse.up();
      assert.equal(await browserPage.locator('.shape-sketch,.board-thing.shape-line').count(), 0, end + ' discards the shape');
    }
    await board.evaluate(el => {
      el.setPointerCapture = () => { throw new DOMException('Pointer ended', 'NotFoundError'); };
    });
    try {
      await browserPage.mouse.move(x, y);
      await browserPage.mouse.down();
      await browserPage.mouse.move(x, y);
      await browserPage.mouse.up();
    } finally { await board.evaluate(el => delete el.setPointerCapture); }
    await browserPage.mouse.click(x, y);
    const line = browserPage.locator('.board-thing.shape-line');
    await line.waitFor();
    await browserPage.keyboard.press('Escape');
    const grip = line.locator('[data-grip=end]');
    const before = await grip.boundingBox();
    assert.ok(before);
    await browserPage.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await browserPage.mouse.down();
    await browserPage.mouse.move(x + 75, y + 32, {steps: 3});
    await board.evaluate(el => el.releasePointerCapture(hand.lastPointer));
    await browserPage.mouse.move(x + 76, y + 32);
    await browserPage.mouse.up();
    assert.deepEqual(await grip.boundingBox(), before, 'losing capture restores the original endpoint');
    await board.focus();
    await browserPage.keyboard.press('Meta+z');
    await line.waitFor({state:'detached'});
    const free = await board.evaluate(() => hand.empty());
    const dragFree = async (dx = -45, dy = 36) => {
      await browserPage.mouse.move(free.clientX, free.clientY);
      await browserPage.mouse.down();
      await browserPage.mouse.move(free.clientX + dx, free.clientY + dy, {steps: 3});
    };
    const cameraXY = () => board.locator('.board-plane').evaluate(el => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return { x: m.e, y: m.f, scroll: [el.parentElement.scrollLeft, el.parentElement.scrollTop] };
    });
    const boardCursor = () => board.evaluate(el => ({
      cursor: getComputedStyle(el).cursor,
      panning: el.hasAttribute('data-panning'),
    }));
    // (b) Shift+drag on empty ground draws the selection box; Escape cancels it.
    await browserPage.keyboard.down('Shift');
    await dragFree();
    const box = browserPage.locator('.board-rectangle');
    await box.waitFor();
    await browserPage.keyboard.press('Escape');
    await box.waitFor({state:'detached'});
    await browserPage.mouse.up();
    await browserPage.keyboard.up('Shift');

    // (a) Primary drag on empty ground moves the board 1:1, shows the grabbing cursor only while moving,
    // keeps the current selection on drag, and clears it on a click without movement.
    const teaCard = browserPage.locator('[data-board-key="part/tea-picker"]');
    await teaCard.locator('> .board-card').click();
    await teaCard.locator('> .board-card[aria-current=true]').waitFor();
    await browserPage.mouse.move(free.clientX, free.clientY);
    assert.equal((await boardCursor()).panning, false, 'hovering empty ground never shows panning');
    assert.notEqual((await boardCursor()).cursor, 'grabbing', 'hovering empty ground keeps default cursor');
    const beforePan = await cameraXY();
    await dragFree(-45, 36);
    assert.equal(await box.count(), 0, 'plain drag on empty ground draws no selection box');
    assert.deepEqual(await boardCursor(), { cursor: 'grabbing', panning: true }, 'moving empty-ground drag shows grabbing hand');
    const midPan = await cameraXY();
    assert.ok(Math.abs(midPan.x - (beforePan.x - 45)) < 0.5 && Math.abs(midPan.y - (beforePan.y + 36)) < 0.5,
      'empty-ground drag moved camera by dragged distance ' + JSON.stringify({ beforePan, midPan }));
    assert.deepEqual(midPan.scroll, [0, 0], 'empty-ground pan never scrolls the port');
    await browserPage.mouse.up();
    assert.equal((await boardCursor()).panning, false, 'releasing ends grabbing state');
    assert.equal(await teaCard.locator('> .board-card[aria-current=true]').count(), 1, 'dragging empty ground keeps selection');
    const afterPan = await cameraXY();
    assert.ok(Math.abs(afterPan.x - midPan.x) < 0.5 && Math.abs(afterPan.y - midPan.y) < 0.5, 'releasing keeps the dragged camera');
    // Plain click on empty ground clears selection without moving the camera.
    await browserPage.mouse.click(free.clientX, free.clientY);
    assert.equal(await browserPage.locator('.board-thing.selected').count(), 0, 'clicking empty ground clears selection');
    const afterClick = await cameraXY();
    assert.ok(Math.abs(afterClick.x - afterPan.x) < 0.5 && Math.abs(afterClick.y - afterPan.y) < 0.5, 'click without movement leaves camera still');

    // (b) Completed Shift+drag over a card selects it without moving the camera.
    const teaBox = await teaCard.boundingBox();
    const beforeBox = await cameraXY();
    await browserPage.keyboard.down('Shift');
    await browserPage.mouse.move(teaBox.x - 12, teaBox.y - 12);
    await browserPage.mouse.down();
    await browserPage.mouse.move(teaBox.x + teaBox.width + 12, teaBox.y + teaBox.height + 12, { steps: 4 });
    await box.waitFor();
    await browserPage.mouse.up();
    await browserPage.keyboard.up('Shift');
    assert.equal(await teaCard.locator('> .board-card[aria-current=true]').count(), 1, 'Shift+drag selects the enclosed card');
    const afterBox = await cameraXY();
    assert.ok(Math.abs(afterBox.x - beforeBox.x) < 0.5 && Math.abs(afterBox.y - beforeBox.y) < 0.5, 'Shift+drag selection box does not pan');
    await browserPage.keyboard.press('Escape');

    // (c) Middle-button drag started on a card moves the board and leaves the card where it was.
    const teaBeforeWorld = await teaCard.evaluate(el => [el.style.left, el.style.top]);
    const teaScreen = await teaCard.boundingBox();
    const beforeMiddle = await cameraXY();
    const mx = teaScreen.x + teaScreen.width / 2, my = teaScreen.y + teaScreen.height / 2;
    await browserPage.mouse.move(mx, my);
    await browserPage.mouse.down({ button: 'middle' });
    await browserPage.mouse.move(mx + 52, my - 28, { steps: 4 });
    assert.deepEqual(await boardCursor(), { cursor: 'grabbing', panning: true }, 'middle-button drag shows grabbing hand');
    const midMiddle = await cameraXY();
    assert.ok(Math.abs(midMiddle.x - (beforeMiddle.x + 52)) < 0.5 && Math.abs(midMiddle.y - (beforeMiddle.y - 28)) < 0.5,
      'middle-button drag moved camera by dragged distance ' + JSON.stringify({ beforeMiddle, midMiddle }));
    assert.deepEqual(midMiddle.scroll, [0, 0], 'middle-button pan never scrolls the port');
    await browserPage.mouse.up({ button: 'middle' });
    assert.equal((await boardCursor()).panning, false, 'releasing middle button clears grabbing state');
    assert.deepEqual(await teaCard.evaluate(el => [el.style.left, el.style.top]), teaBeforeWorld, 'middle-button drag leaves the card at its world position');
    assert.equal(await browserPage.locator('.board-thing.selected').count(), 0, 'middle-button drag on a card does not select it');

    // (e) Arrow keys pan the board when nothing is selected and the board has focus; Shift steps farther.
    await board.focus();
    const beforeKeys = await cameraXY();
    await browserPage.keyboard.press('ArrowRight');
    const afterRight = await cameraXY();
    assert.ok(Math.abs(afterRight.x - (beforeKeys.x - 80)) < 0.5 && Math.abs(afterRight.y - beforeKeys.y) < 0.5,
      'ArrowRight pans the board by one step ' + JSON.stringify({ beforeKeys, afterRight }));
    await browserPage.keyboard.press('Shift+ArrowDown');
    const afterDown = await cameraXY();
    assert.ok(Math.abs(afterDown.x - afterRight.x) < 0.5 && Math.abs(afterDown.y - (afterRight.y - 240)) < 0.5,
      'Shift+ArrowDown pans the board by a larger step ' + JSON.stringify({ afterRight, afterDown }));
    assert.deepEqual(afterDown.scroll, [0, 0], 'arrow-key pan never scrolls the port');
    await browserPage.keyboard.press('f');

    // (d) Space+drag stays, and Escape restores the camera before a pan.
    const camera = () => board.locator('.board-plane').evaluate(el => getComputedStyle(el).transform);
    const start = await camera();
    await board.focus();
    await browserPage.keyboard.down('Space');
    await dragFree();
    assert.notEqual(await camera(), start);
    await browserPage.keyboard.press('Escape');
    await browserPage.mouse.up();
    await browserPage.keyboard.up('Space');
    assert.equal(await camera(), start, 'Escape restores the camera before a pan');
    await browserPage.locator('[data-tool=connection]').click();
    const handle = browserPage.locator('[data-board-key="part/tea-picker"] .connection-handle').first();
    await handle.scrollIntoViewIfNeeded();
    const point = await handle.boundingBox();
    await browserPage.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
    await browserPage.mouse.down();
    await browserPage.mouse.move(point.x + 45, point.y + 35, {steps: 3});
    assert.ok(await board.evaluate(el => el.hasAttribute('data-connecting')));
    await board.evaluate(el => el.releasePointerCapture(hand.lastPointer));
    await browserPage.mouse.move(point.x + 46, point.y + 35);
    await browserPage.mouse.up();
    assert.equal(await board.getAttribute('data-connecting'), null, 'the loose end is gone');
    await browserPage.keyboard.press('Escape');
  }
  if (browserPage && process.argv.includes('--webkit')) {
    await observeTravel(browserPage, () => browserPage.evaluate((p) => __board.showOnBoard(p, 'part/timer'), first),
      { check: 'board-hands', engine: engineName, movement: 'show Timer on board' });
    // The timer's words and its one crossing share a card. Measure the same words on the neighbouring Tea picker.
    const neighbor = browserPage.locator('[data-part="part/tea-picker"] .glance-says');
    const r = await neighbor.boundingBox(), port = await browserPage.locator('.project-board').boundingBox();
    const x = Math.ceil(Math.max(r.x, port.x + 60)), y = Math.ceil(Math.max(r.y, port.y));
    const clip = { x, y, width: Math.floor(Math.min(r.x+r.width, port.x+port.width)-x), height: Math.floor(Math.min(r.y+r.height,port.y+port.height)-y) };
    assert.ok(clip.width >= 24 && clip.height >= 8, 'neighbouring text visible in the crop: ' + JSON.stringify({clip,r,port}));
    const photo = () => browserPage.screenshot({clip});
    const arrived = await photo();
    const arrivedMs = await duration(browserPage, '--t-arrived');
    const ringRes = await waitGone(browserPage, '[data-ring]');
    await waitAtRest(browserPage);
    recordTiming({ check: 'board-hands', engine: engineName, movement: 'arrival ring clears', states: [{ state: 'ring', t: 0 }, { state: 'rested', t: ringRes.measuredMs }], measuredMs: ringRes.measuredMs, declaredMs: arrivedMs, formula: '--t-arrived' });
    const rested = await photo();
    await rpc('project.signal', {folder, agent: 'claude', places:['part/timer'], word:'writing', refusal:null});
    await check('hand.node("part/timer").querySelector("[data-work=light]") && hand.node("part/timer").querySelector("[data-work=sign]")');
    const working = await photo();
    assert.ok(arrived.equals(rested) && working.equals(rested), 'text at rest, with work running and two frames after a glide must match');
    await rpc('project.signal', {folder, agent:'claude', places:['outside-the-board'], word:'writing', refusal:null});
    await ask('hand.q(".board-fit").click()');
  }
  // UI rules 9 and 10: a dropped card stays at the drop point while the board saves. No frame from
  // the release on shows it back at its start; the last one shows it where it was put, and saved there.
  const placed = async (key) => (await rpc('plan.read', { project_id: first })).board.find((i) => i.key === key);
  const starts = [];
  for (const key of ['purpose', 'part/tea-picker']) {
    const before = await placed(key);
    starts.push(before);
    await ask('hand.watch(' + JSON.stringify(key) + ')');
    await check('window.__drop.done', key + ' drop frames');
    const run = await ask('window.__drop');
    const near = ([x, y], dx, dy) => Math.abs(x - run.start[0] - dx) < 3 && Math.abs(y - run.start[1] - dy) < 3;
    const back = run.frames.findIndex((f) => near(f, 0, 0));
    assert.ok(run.frames.length >= 1, key + ' was sampled in ' + run.frames.length + ' frames');
    if (browserPage) {
      const settleMs = await duration(browserPage, '--t-settle-short');
      recordTiming({ check: 'board-hands', engine: engineName, movement: 'drop settles ' + key, states: [{ state: 'landing', t: 0 }, { state: 'landed', t: run.measuredMs }], measuredMs: run.measuredMs, declaredMs: settleMs, formula: '--t-settle-short' });
    }
    assert.equal(back, -1, key + ' was back at its start in frame ' + back + ' of ' + run.frames.length);
    for (const [n, frame] of run.frames.entries()) {
      for (const [i, edge] of frame.entries()) {
        const a = run.lifted[i], b = run.target[i];
        assert.ok(edge >= Math.min(a,b) - .5 && edge <= Math.max(a,b) + .5,
          key + ' passed its landing rectangle in frame ' + n + ': ' + JSON.stringify({ frame, lifted: run.lifted, target: run.target }));
      }
    }
    assert.ok(run.frames.at(-1).every((v,i) => Math.abs(v-run.target[i]) <= .5), key + ' rests in its preview rectangle');
    const after = await placed(key);
    const origin = await ask('((el) => [el.offsetLeft, el.offsetTop])(hand.node(' + JSON.stringify(key) + ').closest("[data-board-key]"))');
    assert.deepEqual(origin, run.world, key + ' occupies the previewed world coordinates');
    assert.ok(after.x > before.x && after.y > before.y, key + ' was saved at its new place');
  }
  for (const start of starts.reverse()) {
    await ask("hand.key('z')");
    while ((await placed(start.key)).x !== start.x) await wait(40);
    assert.deepEqual([(await placed(start.key)).x, (await placed(start.key)).y], [start.x, start.y], 'Undo takes ' + start.key + ' back');
  }
  // The installed core used to send this OS diagnosis as the entire failure.
  // Feed that one reply through the browser bridge, then retry on the real core.
  if (browserPage) {
    await browserPage.evaluate(() => {
      const send = window.windowWire;
      window.windowWire = bytes => {
        const view = new DataView(Uint8Array.from(bytes).buffer);
        for (let at = 0; at < bytes.length;) {
          const end = at + 4 + view.getUint32(at, true);
          if (bytes[at + 4] === 0) {
            const call = JSON.parse(new TextDecoder().decode(new Uint8Array(view.buffer, at + 5, end - at - 5)));
            if (call.name === 'plan.board_write') {
              window.windowWire = send;
              const rest = bytes.slice(0, at).concat(bytes.slice(end));
              const data = new TextEncoder().encode(JSON.stringify({ t: 'reply', id: call.id,
                err: {code: 'failed', message: 'Cannot read the plan: Too many open files (os error 24)'} }));
              const reply = new Uint8Array(5 + data.length);
              new DataView(reply.buffer).setUint32(0, data.length + 1, true);
              reply.set(data, 5);
              window.deliver(Array.from(reply));
              if (rest.length) return send(rest);
              return;
            }
          }
          at = end;
        }
        return send(bytes);
      };
    });
    await ask("hand.watch('purpose')");
    await check("hand.q('.board-refusal [data-sign=refused]')?.textContent.includes('Align52 could not save the board change. Try again.')");
    const details = browserPage.locator('.board-refusal details');
    assert.equal(await details.getAttribute('open'), null);
    await details.locator('summary').click();
    assert.match(await details.innerText(), /Too many open files \(os error 24\)/);
    assert.doesNotMatch(await browserPage.locator('.board-refusal [data-sign=refused]').innerText(), /Error:|os error/);
  }
  // y-board, sections 1 and 5: a move the core refuses takes the card back and shows the reason at the card, in
  // plain words without "Error:"; another failed action is one line over the board's lower edge; both leave when
  // the next action works. The board's folder is made read-only for the refusal, so the core truly fails.
  const boardDir = path.join(folder, '.align52/project/board');
  const mode = fs.statSync(boardDir).mode & 0o777;
  const held = await placed('part/tea-picker');
  fs.chmodSync(boardDir, 0o555);
  try {
    await ask('hand.watch("part/tea-picker", false)');
    await check('window.__drop.done', 'refused drop frames');
    await check("document.querySelector('[data-board-key=\"part/tea-picker\"] .board-refusal')", 'the reason stands at the refused card');
    const refused = await ask("[document.querySelector('.board-refusal [role=alert]').textContent, document.querySelector('[data-board-key=\"part/tea-picker\"] .board-card').dataset.refused]");
    assert.ok(refused[0] === 'Align52 could not save the board change. Try again.' && refused[1] === 'true', 'A refused move says why at the card, without "Error:": ' + refused);
    const run = await ask('window.__drop');
    assert.ok(Math.abs(run.frames.at(-1)[0] - run.start[0]) < 3 && Math.abs(run.frames.at(-1)[1] - run.start[1]) < 3, 'The refused card went back to its place');
    assert.deepEqual([(await placed('part/tea-picker')).x, (await placed('part/tea-picker')).y], [held.x, held.y], 'Nothing was saved');
    assert.equal(await ask("document.querySelectorAll('.board-command-row,.board-actions').length"), 0, 'No standing row under the board');
    // Another action fails: its reason is one line over the board's lower edge.
    await ask("(document.querySelector('[data-board-key=\"part/tea-picker\"] .board-card').focus(), document.querySelector('[data-board-key=\"part/tea-picker\"] .board-card').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true})), true)");
    await check("document.querySelector('.board-foot .board-failure')", 'a failed nudge says why over the board');
    const line = await ask("(()=>{const f=document.querySelector('.board-failure'),b=document.querySelector('.project-board').getBoundingClientRect(),r=f.getBoundingClientRect();return [f.querySelector('[role=alert]').textContent,r.bottom<=b.bottom+0.5&&r.bottom>=b.bottom-48,getComputedStyle(f).whiteSpace]})()");
    assert.ok(line[0] === 'Align52 could not save the board change. Try again.' && line[1] && line[2] === 'nowrap', 'One line over the lower edge, without "Error:": ' + line);
    assert.equal(await ask("!!document.querySelector('.board-refusal')"), false, 'Only the current failure is shown');
    await ask("document.querySelector('.board-failure summary').click()");
    await check("document.querySelector('.board-failure details[open]')?.innerText.includes('os error')", 'The failed save keeps its system diagnosis');
  } finally {
    fs.chmodSync(boardDir, mode);
  }
  await ask('hand.watch("part/tea-picker", false)');
  await check('window.__drop.done', 'drop after the refusal');
  await check("!document.querySelector('.board-refusal') && !document.querySelector('.board-failure')", 'the reasons leave once the next action works');
  await ask("hand.key('z')");
  while ((await placed('part/tea-picker')).x !== held.x) await wait(40);
  assert.deepEqual([(await placed('part/tea-picker')).x, (await placed('part/tea-picker')).y], [held.x, held.y], 'Undo takes the card back after the refusal');
  await ask("hand.pointer('pointermove',hand.board(),hand.empty())");
  await ask("hand.clip('paste',hand.words('Steep for three minutes.'))");
  await check("hand.q('.board-thing.note .entry-sentence')?.textContent === 'Steep for three minutes.'");
  const displacement = await ask(
    "(()=>{const r=hand.q('.board-thing.note').getBoundingClientRect(), p=hand.empty();return Math.hypot(r.x-p.clientX,r.y-p.clientY)})()",
  );
  assert.ok(displacement <= 2, 'The pasted note starts at the pointer');
  await ask("hand.clip('paste',hand.words('https://example.org/tea'))");
  await check("hand.q('.board-thing.note .entry-sentence a')?.href === 'https://example.org/tea'");
  await ask("hand.key('z')");
  await check("!hand.q('.board-thing.note .entry-sentence a')");
  const pins = (n) => "document.querySelectorAll('.board-thing.picture').length === " + n;
  const countAt = (kind, n) => `hand.q('[data-board-key="part/tea-picker"] [data-kind="${kind}"] b')?.textContent === "${n}"`;
  const inspectPin = async (item, content) => {
    await ask('__board.showOnBoard(' + JSON.stringify(first) + ',' + JSON.stringify(item) + ',{reading:true})');
    await check(`hand.q('.selected[data-board-key="${item}"] ${content}')`);
    await ask("hand.q('.path-up').click()");
    await check("hand.q('.part-card')");
  };
  await ask("hand.clip('paste',hand.files('First.svg','Second.svg'))");
  await check(pins(2));
  const positions = await ask(
    "[...document.querySelectorAll('.board-thing.picture')].map(i=>[i.offsetLeft,i.offsetTop])",
  );
  assert.equal(positions[0][1], positions[1][1]);
  assert.equal(Math.abs(positions[0][0] - positions[1][0]), 240);
  await ask("hand.key('z')");
  await check(pins(0));
  await ask("hand.key('z',hand.board(),true)");
  await check(pins(2), 'Redo restores both files together');
  await ask("hand.key('z')");
  await check(pins(0));
  if (browserPage && !process.argv.includes('--webkit')) {
    await browserPage.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    // A sound picture: Chromium's clipboard refuses one whose chunk check fails, which a page still draws.
    await ask(`(() => { const data=new DataTransfer(); const bytes=Uint8Array.from(atob(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='),c=>c.charCodeAt(0));
      data.items.add(new File([bytes],'Tea.png',{type:'image/png'})); hand.clip('paste',data); return true; })()`);
    await check("hand.q('.picture img')?.complete && hand.q('.picture img').naturalWidth === 1");
    const png = browserPage.locator('.board-thing.picture .board-card');
    await png.focus();
    await browserPage.keyboard.press('Meta+c');
    // Read again until the copy is there: `waitForFunction` takes the Promise of an async predicate as true at once.
    while (
      !(await browserPage.evaluate(async () => {
        const entries = await navigator.clipboard.read();
        return entries.some((i) => i.types.includes('image/png') && i.types.includes('text/plain'));
      }))
    ) {
      await wait(40);
    }
    assert.equal(await browserPage.evaluate(() => navigator.clipboard.readText()), 'Tea');
    await browserPage.locator('.project-board').focus();
    await browserPage.keyboard.press('Meta+v');
    await check(pins(2));
    await ask("hand.key('z')");
    await check(pins(1));
    await ask("hand.key('z')");
    await check(pins(0));
  }
  // The browser itself can refuse a file before a single byte reaches the core.
  await ask(`(() => {
    const file = new File(['file'], 'Leaf.svg', {type:'image/svg+xml'});
    const slice = Blob.prototype.slice;
    Blob.prototype.slice = function (...args) {
      const part = slice.apply(this,args);
      part.arrayBuffer = () => Promise.reject(new DOMException('Device read failed', 'NotReadableError'));
      return part;
    };
    window.restoreFileRead = () => { Blob.prototype.slice = slice; };
    const data = new DataTransfer();
    data.items.add(file);
    hand.drop(data);
    return true;
  })()`);
  try {
    await check("hand.q('.board-transfer [role=alert]')?.textContent === 'Align52 could not save the board change. Try again.'");
    await ask("hand.q('.board-transfer summary').click()");
    await check("hand.q('.board-transfer details[open]')?.innerText.includes('Device read failed')");
  } finally { await ask("window.restoreFileRead()"); }
  await ask("hand.over(hand.files('Leaf.svg'),'part/tea-picker')");
  await check("hand.q('[data-attach-target]')?.dataset.boardKey === 'part/tea-picker'");
  await record('drag over part');
  await ask("hand.drop(hand.files('Leaf.svg','Tin.svg'),'part/tea-picker')");
  await check(pins(0));
  await check(countAt('picture', 2));
  const attachedPicture = (await rpc('plan.read', {project_id: first})).board.find(i => i.part === 'part/tea-picker' && i.pin?.body.kind === 'picture');
  await inspectPin(attachedPicture.key, 'img');
  if (process.argv.includes('--shots')) {
    await ask("hand.pointer('pointermove', hand.board(),{clientX:220,clientY:670})");
    await ask("hand.clip('paste',hand.words('https://example.org/tea'))");
    await check("!!hand.q('.board-thing.note .entry-sentence a')");
    await ask("hand.q('.board-fit').click()");
    await record('board paste and drop');
    await ask("hand.key('z')");
    await check("!hand.q('.board-thing.note .entry-sentence a')");
  }
  await ask("hand.drop(hand.files('Unusable.zip'))");
  await check("hand.q('[data-sign=refused]')?.textContent.includes('Unusable.zip')");
  await record('refused file');
  await ask(`(() => {
    const data = new DataTransfer(), size=96*1024*3, slice=Blob.prototype.slice;
    Blob.prototype.slice=function(start,...args) {
      const piece=slice.call(this,start,...args);
      if(this.size===size && start===96*1024) {
        const read=piece.arrayBuffer.bind(piece);
        piece.arrayBuffer=() => new Promise(resolve => {window.resumeBoardRead=() => resolve(read());});
      }
      return piece;
    };
    window.restoreSlice=()=>{Blob.prototype.slice=slice;window.resumeBoardRead();};
    data.items.add(new File([new Uint8Array(size)],'Steep.mp4'));
    hand.drop(data);
    return !hand.q('.board-transfer progress,[data-sign=loading]');
  })()`).then((quiet) => assert.ok(quiet));
  await check("window.resumeBoardRead && hand.q('.board-transfer [data-sign=loading]')");
  await check(
    "hand.q('.board-transfer progress')?.value === 96*1024 && hand.q('.board-transfer .v')?.textContent.includes('left')",
  );
  await ask("(hand.q('.board-transfer button').click(),window.restoreSlice(),true)");
  await check("!hand.q('.board-transfer')");
  await check(pins(0));
  await check(countAt('picture', 2));
  const read = async (id) => rpc('plan.read', { project_id: id });
  const originalPartOrder = () =>
    fs.readFileSync(path.join(folder, '.align52/project/parts.md'), 'utf8').match(/^Key: .*$/gm);
  const originalOrder = originalPartOrder();
  const before = await read(first);
  const pic = before.board.find((i) => i.pin?.body.kind === 'picture');
  const note = before.board.find((i) => i.pin?.body.words === 'Steep for three minutes.').key;
  const line = {
    key: 'pin/tea-connection',
    x: 0,
    y: 0,
    part: null,
    pin: {
      says: 'shows',
      agent: null,
      body: { kind: 'line', from: 'part/tea-picker', to: pic.key, relation: 'refers-to' },
    },
  };
  const drawing = {
    key: 'pin/tea-sketch',
    x: pic.x + 480,
    y: pic.y,
    part: 'part/tea-picker',
    pin: {
      says: 'Tea leaf',
      agent: null,
      body: {
        kind: 'drawing',
        width: 80,
        pad: {
          drawing: await ask('__ws.uuid7()'),
          part: 'part/tea-picker',
          caption: 'Tea leaf',
          names: [],
          colors: [],
          version: 1,
          strokes: [
            {
              color: 0,
              points: [
                [0, 0],
                [630, 380],
              ],
            },
          ],
          labels: [],
        },
      },
    },
  };
  await rpc('plan.board_write', { project_id: first, if_rev: before.rev, put: [drawing, line], remove: [] });
  await check("hand.node('pin/tea-sketch')");
  await ask("hand.q('.board-fit').click()");
  await ask("hand.pick('part/tea-picker')");
  await ask('hand.pick(' + JSON.stringify(note) + ',true)');
  await record('group');
  await ask("hand.key('d',hand.node('part/tea-picker'))");
  await check("hand.node('part/tea-picker-2')", 'Duplicate the selected part');
  await record('duplicate');
  let page = await read(first);
  function verifyCopy(page, key) {
    assert.ok(
      page.items.some((i) => i.element.body.part === key && i.element.text === 'Read the tea name.'),
    );
    const children = page.board.filter((i) => i.part === key);
    assert.equal(children.filter((i) => i.pin.body.kind === 'picture').length, 2);
    assert.equal(
      children.filter((i) => i.pin.body.kind === 'drawing' && i.pin.body.pad.part === key).length,
      1,
    );
    assert.ok(
      page.board.some((i) => i.pin?.body.from === key && children.some((c) => i.pin.body.to === c.key)),
    );
  }
  verifyCopy(page, 'part/tea-picker-2');
  assert.equal(page.board.filter((i) => i.pin?.body.words === 'Steep for three minutes.').length, 2);
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker-2')");
  await ask("hand.key('z',hand.board(),true)");
  await check("hand.node('part/tea-picker-2')");
  verifyCopy(await read(first),'part/tea-picker-2');
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker-2')");
  await ask("hand.pick('part/tea-picker')");
  await ask('hand.pick(' + JSON.stringify(note) + ',true)');
  await ask("hand.clip('copy',window.plainClip=new DataTransfer())");
  assert.match(await ask("plainClip.getData('text/plain')"), /Choose a tea by name/);
  await check("hand.node('part/tea-picker')");
  const systemClipboard = browserPage && !process.argv.includes('--webkit');
  if (systemClipboard) {
    await browserPage.locator('.project-board').focus();
    await browserPage.keyboard.press('Meta+x');
  } else await ask("hand.clip('cut',window.boardClip=new DataTransfer())");
  await check("!hand.node('part/tea-picker')");
  assert.match(
    systemClipboard
      ? await browserPage.evaluate(() => navigator.clipboard.readText())
      : await ask("boardClip.getData('text/plain')"),
    /Tea picker[\s\S]*Read the tea name/,
  );
  await record('cut');
  await show(second, 'part/kettle');
  await record('destination');
  if (systemClipboard) {
    await browserPage.locator('.project-board').focus();
    await browserPage.keyboard.press('Meta+v');
  } else await ask("hand.clip('paste',boardClip)");
  await check("hand.node('part/tea-picker')", 'Paste into the other project');
  page = await read(second);
  verifyCopy(page, 'part/tea-picker');
  assert.ok(page.board.some((i) => i.pin?.body.words === 'Steep for three minutes.' && !i.part));
  const copiedFile = page.items.find((i) => i.element.body.part === 'part/tea-picker').element.pictures[0]
    .file;
  assert.deepEqual(
    fs.readFileSync(path.join(other, copiedFile)),
    fs.readFileSync(path.join(folder, 'steep.webm')),
  );
  for (const i of page.board.filter((i) => i.pin?.body.kind === 'picture')) {
    const original = before.board.find((p) => p.pin?.says === i.pin.says);
    assert.deepEqual(
      fs.readFileSync(path.join(other, i.pin.body.file)),
      fs.readFileSync(path.join(folder, original.pin.body.file)),
    );
  }
  await ask("hand.q('.board-fit').click()");
  await record('paste');
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker')");
  await show(first, 'part/timer');
  await ask("hand.key('z')");
  await check("hand.node('part/tea-picker')", 'Undo the cut in the original project');
  verifyCopy(await read(first), 'part/tea-picker');
  assert.deepEqual(originalPartOrder(), originalOrder);
  await ask("hand.key('z',hand.board(),true)");
  await check("!hand.node('part/tea-picker')", 'Redo cuts the same group');
  await ask("hand.key('z')");
  await check("hand.node('part/tea-picker')");
  assert.deepEqual(originalPartOrder(),originalOrder);
  await ask("hand.q('.board-fit').click()");
  await ask(`(() => { const el=hand.node('part/tea-picker'), a=hand.xy(el), b={clientX:a.clientX+55,clientY:a.clientY+28};
    hand.pointer('pointerdown',el,a,{altKey:true}); hand.pointer('pointermove',el,b,{altKey:true}); hand.pointer('pointerup',el,b,{altKey:true}); return true })()`);
  await check("hand.node('part/tea-picker-2')", 'Option-drag');
  await record('Option drag');
  await ask("hand.key('z')");
  await check("!hand.node('part/tea-picker-2')");
  await record('speaker');
  const thought = await ask('__ws.uuid7()');
  fs.writeFileSync(
    path.join(folder, 'tea.steps'),
    'event:ready\nevent:turn_started\nprint:Sencha needs cool water.\nevent:turn_finished:Sencha needs cool water.\nwait:\nread:part/tea-picker\nwait:\n',
  );
  await rpc('agents.detect', { agents: ['fixture'], unchecked: false });
  await rpc('thought.capture', {
    id: thought,
    project_id: first,
    agent: 'fixture',
    text: 'script:tea.steps',
    source: 'typed',
    strokes: [],
  });
  await check(
    '[...__ws.records.sessions.values()].some(s=>s.thought_id===' +
      JSON.stringify(thought) +
      ' && s.terminal_id)',
    'Fixture agent started',
  );
  const terminal = await ask(
    '[...__ws.records.sessions.values()].find(s=>s.thought_id===' +
      JSON.stringify(thought) +
      ').terminal_id',
  );
  // Wait until the workspace has placed the launched terminal in the layout and saved its revision
  // before splitting it beside Project, so our layout put never races the launch's own layout write.
  await check(
    '!!__ws.L.paneOf(__ws.L.normalize(__ws.records.layouts.get(' + JSON.stringify(first) + ')?.tree),' + JSON.stringify(terminal) + ')',
    'Launched terminal persisted in core layout record',
  );
  const layout = await ask(
    '(()=>{const l=__ws.layout(' +
      JSON.stringify(first) +
      ');return __ws.L.split(l,__ws.L.paneOf(l,"project").id,"x",' +
      JSON.stringify(terminal) +
      ')})()',
  );
  await rpc('put', { c: 'layouts', id: first, patch: { tree: layout } });
  await check(
    "!!document.querySelector('.xterm') && !!hand.board()",
    'Terminal and project board in separate panes',
  );
  await ask('window.teaTerm=__ws.engines.get(' + JSON.stringify(terminal) + '),true');
  await check(
    "Array.from({length:teaTerm.term.buffer.active.length},(_,i)=>teaTerm.term.buffer.active.getLine(i)?.translateToString(true)).includes('Sencha needs cool water.')",
  );
  await ask(`(() => { const term=teaTerm.term, b=term.buffer.active, text='Sencha needs cool water.';
    const y=Array.from({length:b.length},(_,i)=>b.getLine(i)?.translateToString(true)).indexOf(text);
    term.select(0,y,text.length); window.answerDrag=new DataTransfer();
    const source=teaTerm.element.querySelector('.term-view');
    hand.drag('dragstart',source,answerDrag,hand.xy(source)); return true; })()`);
  await ask("hand.q('.board-fit').click()");
  await record('terminal selection');
  if (browserPage) {
    const start = await ask(`(()=>{const t=teaTerm.term,p=t.getSelectionPosition().start,
      r=teaTerm.element.querySelector('.xterm-screen').getBoundingClientRect();
      return {x:r.x+(p.x+1.5)*r.width/t.cols,y:r.y+(p.y-t.buffer.active.viewportY+.5)*r.height/t.rows}})()`);
    const end = await ask("hand.xy(hand.node('part/tea-picker'))");
    await browserPage.mouse.move(start.x, start.y);
    await browserPage.mouse.down();
    await browserPage.mouse.move(start.x + 8, start.y, { steps: 4 });
    await browserPage.mouse.move(end.clientX, end.clientY, { steps: 16 });
    await browserPage.mouse.move(end.clientX + 1, end.clientY);
    await check("hand.q('[data-attach-target]')");
    await browserPage.mouse.up();
  } else {
    await ask("hand.over(answerDrag,'part/tea-picker')");
    await record('attachment');
    await check("hand.q('[data-attach-target]')");
    await ask("hand.drop(answerDrag,'part/tea-picker')");
  }
  await check(countAt('note', 1));
  const quote = (await read(first)).board.find((i) => i.pin?.body.words === 'Sencha needs cool water.');
  assert.ok(quote.pin.agent && quote.pin.placed_by_person);
  await inspectPin(quote.key, '.craft-facts .entry-by');
  for (const at of [quote.key, 'part/tea-picker']) {
    const words = execFileSync(exe, ['project', 'read', '--at', at], {
      cwd: folder,
      env: { HOME: path.dirname(folder), PATH: process.env.PATH },
      encoding: 'utf8',
    });
    assert.ok(
      words.includes(quote.key) &&
        words.includes('Sencha needs cool water.') &&
        words.includes('From ' + quote.pin.agent),
    );
  }
  await record('speaker on the note');
  const sessionId = await ask(
    '[...__ws.records.sessions.values()].find(s=>s.thought_id===' + JSON.stringify(thought) + ').id',
  );
  await ask('(__ws.open({kind:"session",id:' + JSON.stringify(sessionId) + '}),true)');
  await check("hand.q('.tn-r[draggable=true]')");
  const displayed = await ask("hand.q('.tn-r[draggable=true]').textContent");
  await ask(
    "(()=>{const source=hand.q('.tn-r[draggable=true]');window.resultDrag=new DataTransfer();hand.drag('dragstart',source,resultDrag,hand.xy(source));return true})()",
  );
  await check("hand.q('.popup-layer[data-dragging-answer]')");
  await ask('hand.drop(resultDrag)');
  await ask('(__ws.dismiss(),true)');
  await check(
    "[...document.querySelectorAll('.board-thing.note')].some(i=>!i.dataset.ownedBy && i.textContent.includes(" +
      JSON.stringify(displayed) +
      ") && i.querySelector('.author-mark, .craft-facts > .entry-by'))",
  );
  await ask("hand.key('z')");
  await check("![...document.querySelectorAll('.board-thing.note')].some(i=>i.textContent.includes("+JSON.stringify(displayed)+"))");
  await check(countAt('note', 1));
  await record('reference');
  await ask(
    "(()=>{const f=hand.q('.capture textarea');f.focus();document.execCommand('insertText',false,'Review');return true})()",
  );
  for (const item of ['part/tea-picker', pic.key, quote.key]) {
    // Frame each source on its own canvas before picking it up.
    await ask('__board.showOnBoard(' + JSON.stringify(first) + ',' + JSON.stringify(item) + ',{reading:true})');
    await check('hand.node(' + JSON.stringify(item) + ')?.matches("[aria-current=true],[aria-pressed=true]")');
    if (browserPage) {
      const holder = browserPage.locator('[data-board-key="' + item + '"], [data-dock-key="' + item + '"]');
      const opened = holder.locator(':scope > .entry-open');
      const source = await opened.isVisible() ? opened : holder.locator(':scope > .board-card, :scope > .dock-entry');
      await source.dragTo(browserPage.locator('.capture textarea'));
    } else {
      await ask('hand.reference(' + JSON.stringify(item) + ',hand.q(".capture textarea"))');
    }
    await check(
      "hand.q('.capture textarea').value.includes(" +
        JSON.stringify('align52 project read --at ' + item) +
        ')',
    );
  }
  await check(
    "!hand.q('.capture textarea[data-board-context]') && hand.q('.capture textarea').value.startsWith('Review ')",
  );
  await ask("hand.q('.path-up').click()");
  await check("hand.q('.part-card')");
  await record('Composer references');
  if (browserPage) {
    await browserPage
      .locator('[data-part="part/tea-picker"]')
      .dragTo(browserPage.locator('.term-view:visible'));
  } else {
    await ask("hand.reference('part/tea-picker',teaTerm.element)");
  }
  await check(
    "Array.from({length:teaTerm.term.buffer.active.length},(_,i)=>teaTerm.term.buffer.active.getLine(i)?.translateToString(true)).join('').includes('align52 project read --at part/tea-picker')",
  );
  await record('terminal reference');
  // The drop leaves Return to the person. Release the fixture's wait and let
  // the agent read this project's real pins using its own session credentials.
  await ask('(()=>{teaTerm.write(new Uint8Array([13]));return true})()');
  await check(
    "Array.from({length:teaTerm.term.buffer.active.length},(_,i)=>teaTerm.term.buffer.active.getLine(i)?.translateToString(true)).join('').includes('From fixture')",
  );
  const count = (await read(first)).board.length;
  for (const target of ['.capture textarea', '.xterm-helper-textarea']) {
    assert.ok(
      (await ask(
        "hand.clip('paste',hand.words('Ordinary field text'),hand.q(" + JSON.stringify(target) + '))',
      )) || target.includes('xterm'),
    );
    await ask("hand.clip('copy',new DataTransfer(),hand.q(" + JSON.stringify(target) + '))');
  }
  assert.equal((await read(first)).board.length, count);
  const history=[];
  // The Mac debug channel matches one reply at a time by command name.
  for(const project_id of [first,second]) history.push(...(await rpc('plan.record',{project_id})).lines);
  for (const verb of ['pasted','dropped','cut','duplicated','undid','redid'])
    assert(history.some(line=>line.action===verb),'Record includes '+verb);
  assert(history.some(line=>line.thing.includes('(from fixture)')),'The note records the fixture speaker');
  if (browserPage) {
    await show(second, 'part/kettle');
    const page = await read(second), key = 'pin/' + await ask('__ws.uuid7()');
    await rpc('plan.board_write', { project_id: second, if_rev: page.rev, remove: [],
      put: [{ key, x: -180, y: -200, part: null, pin: {agent: null, says: 'Water temperature',
        body: {kind: 'note', words: 'Use water just below boiling.'}} }] });
    await check('hand.node(' + JSON.stringify(key) + ')');
    await consecutiveDrags(browserPage, second, 'part/kettle', key);
  }
  return { first, second };
}

async function main() {
  const native = process.argv.includes('--native');
  const name = native ? 'mac' : process.argv.includes('--webkit') ? 'webkit' : 'chromium';
  const tmp = temporaryFolder(path.join(os.tmpdir(), 'hands-' + name + '-'));
  const exe = process.env.ALIGN52_TEST_CORE || path.resolve(process.env.CARGO_TARGET_DIR || path.join(root, 'core/target'), 'debug/align52');
  const dest = path.join(root, 'output/rebuild/motion');
  let core,
    app,
    server,
    browser,
    page,
    recording = [];
  try {
    let ask,
      rpc,
      folder = path.join(tmp, 'Tea card');
    const other = path.join(tmp, 'Tea shop');
    if (native) {
      app = await launch({
        exe: DEBUG,
        fixture: true,
        prefs: { setup_hidden: true },
        width: 1280,
        height: 800,
      });
      app.send('show');
      folder = app.project;
      ask = (expr) => app.ask('workspace', expr, undefined, 15000);
      rpc = async (name, args) => {
        const from = app.events.length;
        app.send('call ' + name + ' ' + JSON.stringify(args));
        for (let n = 0; n < 150; n++) {
          const event = app.events.slice(from).find((e) => e.event === 'reply' && e.name === name);
          if (event) {
            if (!event.outcome || event.outcome.err) throw Error(JSON.stringify(event));
            return event.outcome.ok;
          }
          await wait(50);
        }
        throw Error('No reply to ' + name);
      };
    } else {
      const bin = path.join(tmp, 'bin');
      fs.mkdirSync(bin);
      fs.symlinkSync(exe, path.join(bin, 'fixture-agent'));
      core = await planService(tmp, bin, process.env, process.env.ALIGN52_TEST_CORE);
      server = await serve(path.join(root, 'ui/dist'));
      browser = await require('./check-browser.cjs').launch();
      page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'no-preference' });
      page.on('pageerror', (e) => console.error(e));
      await core.rpc('put', { c: 'prefs', id: 'setup_hidden', patch: true });
      await connectPage(page, core, server.url);
      ask = (expr) => page.evaluate(expr);
      rpc = core.rpc;
    }
    plan(folder, true);
    plan(other, false);
    if (native) await wait(350);
    const take = async (label) => {
      if (!process.argv.includes('--record')) return;
      const file = path.join(tmp, String(recording.length).padStart(4, '0') + '.png');
      if (app) await app.snapshot('workspace', file);
      else await page.screenshot({ path: file });
      recording.push({ file, label, time: Date.now() });
    };
    let frame,
      done = false;
    const record = async (label) => {
      if (page && process.argv.includes('--shots') && ['drag over part','refused file','board paste and drop'].includes(label)) {
        const dir=path.join(root,'output/rebuild/join-4');
        fs.mkdirSync(dir,{recursive:true});
        await page.screenshot({path:path.join(dir,label.replaceAll(' ','-')+'.png')});
      }
      if (!process.argv.includes('--record')) return;
      if (!frame)
        frame = (async () => {
          while (!done) {
            await take(label);
            await wait(180);
          }
        })();
      frame.catch(() => {});
      await wait(950);
    };
    try {
      const ids = await story(ask, rpc, folder, other, exe, record, page);
      assert.ok(ids.first !== ids.second);
      if (process.argv.includes('--record')) await wait(500);
    } finally {
      done = true;
      if (frame) await frame;
    }
    if (recording.length) {
      const list =
        recording
          .map(
            (f, i) =>
              "file '" +
              f.file +
              "'\nduration " +
              Math.max(0.1, ((recording[i + 1]?.time ?? Date.now()) - f.time) / 1000),
          )
          .join('\n') +
        "\nfile '" +
        recording.at(-1).file +
        "'\n";
      const frames = path.join(tmp, 'frames.txt');
      fs.writeFileSync(frames, list);
      fs.mkdirSync(dest, { recursive: true });
      execFileSync('ffmpeg', [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        frames,
        '-vf',
        'scale=1280:-2',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        path.join(dest, 'board-hands-' + name + '.mp4'),
      ]);
    }
    console.log(
      name +
        ': text, URLs, file groups, refusal, copy/cut across projects, duplicate, Option-drag, undo, attributed selection, CLI reads and reference drops passed.',
    );
  } finally {
    await browser?.close();
    await server?.close();
    await core?.close();
    await app?.quit();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
