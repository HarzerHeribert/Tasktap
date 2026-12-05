// Run once per engine, against a disposable folder and a real plan service.
const { temporaryFolder } = require('./test-folder.cjs');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { planService } = require('./project-surface-check.cjs'),
  { connectPage } = require('./rebuild-loop.cjs'),
  { serve } = require('./motion-pages.cjs');
const { setup, story, pk, parts, note, selector } = require('./connection-story.cjs');
const { nextFrames, recordTiming } = require('./certain.cjs');
const root = path.resolve(__dirname, '..'),
  engine = process.argv.includes('--webkit') ? 'webkit' : 'chromium';
// In a page lane the pictures stay with the lane's other files; at a desk they refresh the record under output/rebuild.
const pictures = process.env.RUNNER_TEMP ? path.join(process.env.RUNNER_TEMP, 'pages', 'connections') : path.join(root, 'output/rebuild');
const dest = path.join(pictures, 'surface', engine === 'webkit' ? 'webkit' : ''),
  evidence = path.join(pictures, 'connection-check');
const edge = (id, from, to, relation = 'joins', says = '', agent = null) => ({
  key: 'pin/' + id,
  x: 0,
  y: 0,
  part: null,
  pin: { says, agent, body: { kind: 'line', from, to, relation } },
});
function worker() {
  const fs = require('node:fs'),
    { execFileSync } = require('node:child_process');
  if (!process.argv.includes('--hook')) return console.log('fixture-agent');
  const cli = process.argv[process.argv.indexOf('--hook') + 1];
  const out = execFileSync(
    cli,
    [
      'fixture-agent',
      '--hook',
      cli,
      'join:Tea picker:Tea list:refers-to:reads',
      'join:Tea picker:Steep timer:leads-to:starts',
      'join:Green tea card:Tea picker:kind-of:inherits',
      'join:Tea card:Tea picker:joins:shares the selection',
      'read:Tea picker',
    ],
    { encoding: 'utf8' },
  );
  fs.writeFileSync('fixture-read.tmp', out.slice(out.indexOf('part/tea-picker —')));
  fs.renameSync('fixture-read.tmp','fixture-read.txt');
  process.stdin.resume();
}
const {
  measure,
  checkArrangements,
  teaArrangement,
  teaWords,
  teaLabels,
  teaKinds,
} = require('./connection-arrangements.cjs');
function captionCollisions() {
  const labels = [...document.querySelectorAll('[data-caption]')].map((el) => ({
    key: el.dataset.caption,
    rect: el.querySelector('g').getBoundingClientRect(),
  }));
  const errors = [];
  for (const path of document.querySelectorAll('[data-edge] > .wire')) {
    const key = path.parentElement.dataset.edge,
      matrix = path.getScreenCTM(),
      length = path.getTotalLength();
    for (let d = 0; d < length; d += 2) {
      const { x, y } = path.getPointAtLength(d).matrixTransform(matrix);
      for (const { key: label, rect: r } of labels)
        if (key !== label && x > r.left && x < r.right && y > r.top && y < r.bottom)
          errors.push([key, label]);
    }
  }
  return errors;
}
async function benchmark(page, original, previous, edit, click) {
  const notes = Array.from({ length: 193 }, (_, n) => ({
    key: 'pin/perf-' + n,
    x: (n % 15) * 340,
    y: 850 + Math.floor(n / 15) * 180,
    part: null,
    pin: { agent: null, says: 'Note ' + n, body: { kind: 'note', words: 'Board frame sample ' + n } },
  }));
  const many = Array.from({ length: 150 }, (_, n) =>
    edge(
      'perf-edge-' + n,
      notes[n].key,
      notes[n + 1].key,
      ['joins', 'leads-to', 'kind-of', 'refers-to'][n % 4],
      n % 5 === 0 ? 'reads' : '',
      n % 15 === 0 ? 'fixture' : null,
    ),
  );
  await edit(
    [...original, ...notes],
    previous.map((i) => i.key),
  );
  await click('.board-fit');
  const measureFrames = () =>
    page.evaluate(async () => {
      const board = document.querySelector('.project-board'),
        b = board.getBoundingClientRect(),
        times = [];
      await new Promise((resolve) => {
        let last;
        function tick(t) {
          if (last) times.push(t - last);
          last = t;
          board.dispatchEvent(
            new WheelEvent('wheel', {
              bubbles: true,
              cancelable: true,
              deltaX: 2,
              deltaY: times.length % 60 < 30 ? 2 : -2,
              metaKey: times.length % 2 === 0,
              clientX: b.x + 80,
              clientY: b.y + 80,
            }),
          );
          if (times.length < 180) requestAnimationFrame(tick);
          else resolve();
        }
        requestAnimationFrame(tick);
      });
      const sorted = times.slice(10).sort((a, b) => a - b);
      // After all finite zoom motion finishes, an idle board writes no attributes across ten paint frames.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      let changes = 0;
      const obs = new MutationObserver((rs) => (changes += rs.length));
      obs.observe(board, { attributes: true, subtree: true });
      await new Promise((done) => {
        let left = 10;
        const step = () => (--left <= 0 ? done() : requestAnimationFrame(step));
        requestAnimationFrame(step);
      });
      obs.disconnect();
      return {
        things: board.querySelectorAll('[data-board-key]').length,
        connections: board.querySelectorAll('[data-edge]').length,
        n: sorted.length,
        p50: sorted[85],
        p95: sorted[161],
        max: sorted.at(-1),
        idle: changes,
      };
    });
  const control = await measureFrames();
  await edit(many);
  await click('.board-fit');
  const frames = await measureFrames();
  assert.equal(control.connections, 0);
  assert.equal(frames.idle, 0);
  assert.equal(frames.things, 200);
  assert.equal(frames.connections, 150);
  return { control, frames };
}
// One sheet of pictures for a person to look at; nothing in the check reads it. The image tool that joins them is a
// desk tool: on a machine without it the single pictures stand where the sheet would, numbered.
function sheet(shots, how, out, mode) {
  try {
    execFileSync('magick', [...(mode ? [mode] : []), ...shots, ...how, out]);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    shots.forEach((file, i) => fs.copyFileSync(file, out.replace(/\.png$/, '-' + i + '.png')));
  }
}

async function scopedConnection(page, core, project, scope, read) {
  const shape = (name, x, y) => ({
    key: 'pin/' + name.toLowerCase(), x, y, scope, by_person: true, part: null,
    pin: { says: name, agent: null, body: { kind: 'shape', shape: 'box', color: '#a9c0df', weight: 2, w: 138, h: 76 } },
  });
  const a = shape('Draft', 120, 185), b = shape('Review', 510, 185), c = shape('Publish', 510, 430);
  const wire = { ...edge('scoped-wire', a.key, b.key, 'joins', 'reads'), scope };
  await core.rpc('plan.board_write', { project_id: project, if_rev: (await read()).rev, put: [a, b, c, wire], remove: [] });
  const saved = async () => (await read()).board.find(i => i.key === wire.key);
  const original = await saved();
  await page.evaluate(([project, scope]) => __board.showOnBoard(project, scope, { reading: true }), [project, scope]);
  await page.locator(selector(scope) + ' .card-near .glance-open').click();
  const board = page.locator('.project-board'), line = page.locator('[data-edge="' + wire.key + '"]');
  await line.waitFor();
  await board.press('f');
  // Select the actual stroke, away from the caption in its middle.
  const point = await line.locator('.wire-hit').evaluate(p => {
    const { x, y } = p.getPointAtLength(p.getTotalLength() * .28).matrixTransform(p.getScreenCTM());
    return { x, y };
  });
  await page.mouse.click(point.x, point.y);
  const check = async (label, pin) => {
    await page.waitForFunction(([key, label]) =>
      (document.querySelector('[data-edge="' + key + '"]')?.getAttribute('aria-label') ?? null) === label, [wire.key, label]);
    assert.deepEqual(await saved(), pin ? { ...original, pin } : undefined);
  };
  const reset = async () => {
    await board.press('Meta+z');
    await check('Draft joins Review, reads', original.pin);
  };
  await page.getByRole('button', { name: 'refers to', exact: true }).click();
  await check('Draft refers to Review, reads', { ...original.pin, body: { ...wire.pin.body, relation: 'refers-to' } });
  await reset();
  const words = page.getByRole('textbox', { name: 'Connection label' });
  await words.fill('checks');
  await words.press('Enter');
  await check('Draft joins Review, checks', { ...original.pin, says: 'checks' });
  await reset();
  const end = await page.getByLabel('Move end of connection').boundingBox(), target = await page.locator(selector(c.key)).boundingBox();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 10 });
  await page.mouse.up();
  await check('Draft joins Publish, reads', { ...original.pin, body: { ...wire.pin.body, to: c.key } });
  await reset();
  await board.press('Backspace');
  await check(null, null);
  await reset();
  await core.rpc('plan.board_write', {
    project_id: project, if_rev: (await read()).rev, put: [], remove: [a.key, b.key, c.key, wire.key],
  });
  console.log('The part connection persisted all four edits and their keyboard undos.');
}

async function main() {
  fs.mkdirSync(dest, { recursive: true });
  fs.mkdirSync(evidence, { recursive: true });
  const tmp = temporaryFolder(path.join(os.tmpdir(), 'p19-connections-')),
    folder = path.join(tmp, 'Tea card'),
    programs = path.join(tmp, 'bin');
  fs.mkdirSync(folder);
  fs.mkdirSync(programs);
  fs.writeFileSync(
    path.join(programs, 'fixture-agent'),
    '#!' + process.execPath + '\n(' + worker.toString() + ')();',
    { mode: 0o755 },
  );
  const core = await planService(tmp, programs),
    server = await serve(process.env.ALIGN52_CHECK_UI || path.join(root, 'ui/dist')),
    launcher = require('./check-browser.cjs');
  let browser, page;
  const ask = (expr) => page.evaluate(expr),
    until = (expr) => page.waitForFunction(expr, undefined, { timeout: 0 }),
    click = (sel) => ask('document.querySelector(' + JSON.stringify(sel) + ').click()');
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(dest, name + '.png') });
  };
  const controls = () =>
    page
      .locator('.project-board')
      .evaluate(
        (n) =>
          // The board's own controls at rest. Undo after an edit and the zoom control come and go with their
          // situation (y-board, section 1), so they are not counted as standing controls.
          [...n.querySelectorAll('button,[role=button]')].filter(
            (b) => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden' && !b.closest('[data-edge],.board-offer,.board-zoom'),
          ).length,
      );
  const press = async (key) => {
    await page.locator('.project-board').focus();
    await page.keyboard.press(key);
  };
  const results = {};
  try {
    browser = await launcher.launch();
    page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
    await core.rpc('put', { c: 'prefs', id: 'setup_hidden', patch: true });
    await core.rpc('put', { c: 'prefs', id: 'agent', patch: 'fixture' });
    await core.rpc('agents.detect', { agents: ['fixture'], unchecked: false });
    await connectPage(page, core, server.url);
    await page.evaluate((dir) => (window.testFolder = dir), folder);
    await page.getByRole('button', { name: 'Open a folder…' }).click();
    await page.locator('.purpose-entry').waitFor();
    const id = await ask('__ws.ui.view'),
      read = await setup(core.rpc, id, click, until);
    const edit = async (put, remove = []) => {
      const rev = (await read()).rev;
      await core.rpc('plan.board_write', { project_id: id, if_rev: rev, put, remove });
      await page.waitForFunction(
        ({ id, rev, put, remove }) => {
          const plan = window.__ws.planFor(id).page;
          if (!plan || plan.rev === rev) return false;
          // The renderer moves overlapping part cards apart. Verify the saved edit and its rendered recipients.
          const saved = new Map(plan.board.map(i => [i.key,i]));
          return put.every(i => {
            const item = saved.get(i.key);
            if (!item || item.x !== i.x || item.y !== i.y) return false;
            if (i.pin?.body.kind === 'line') return document.querySelector('[data-edge="' + i.key + '"]')?.getAttribute('data-kind') === i.pin.body.relation;
            return !!document.querySelector('[data-board-key="' + i.key + '"]');
          }) && remove.filter(k => !put.some(i => i.key === k)).every(k => !saved.has(k) &&
            !document.querySelector('[data-edge="' + k + '"],[data-board-key="' + k + '"]'));
        },
        { id, rev, put, remove },
      );
    };
    const edges = async () => (await read()).board.filter((i) => i.pin?.body.kind === 'line');
    const original = (await read()).board,
      base = parts.map(([name]) => pk(name));
    if (process.argv.includes('--frames-only')) {
      console.log(JSON.stringify(await benchmark(page, original, [], edit, click)));
      return;
    }
    const inside = await browser.newPage({ viewport: { width: 1200, height: 760 }, reducedMotion: 'reduce' });
    try {
      await connectPage(inside, core, server.url, '?project=' + id + '&tab=project');
      await inside.locator('.project-board').waitFor();
      await scopedConnection(inside, core, id, base[0], read);
    } finally {
      await inside.close();
    }
    const baseline = process.argv.includes('--before');
    const stage = baseline ? 'before' : 'after';
    const camera = async (x, y, z, fraction = 0.5) =>
      page.evaluate(
        ({ x, y, z, fraction }) => {
          const board = document.querySelector('.project-board'),
            plane = document.querySelector('.board-plane'),
            v = board.getBoundingClientRect();
          const wheel = (dx, dy, meta) =>
            board.dispatchEvent(
              new WheelEvent('wheel', {
                bubbles: true,
                cancelable: true,
                clientX: v.left,
                clientY: v.top,
                deltaX: dx,
                deltaY: dy,
                metaKey: meta,
              }),
            );
          wheel(0, -Math.log(z / Number(plane.dataset.zoom)) / 0.009, true);
          const m = new DOMMatrix(getComputedStyle(plane).transform);
          wheel(m.e + x * z - v.width * fraction, m.f + y * z - v.height / 2, false);
        },
        { x, y, z, fraction },
      );
    const tiles = [];
    const captureArrangement = async ({ n, slug, keys, wires, name }) => {
      if (slug && engine === (slug === 'agent' ? 'webkit' : 'chromium')) {
        if (slug === 'keys') {
          await page.locator('[data-edge="' + wires[4].key + '"]').dispatchEvent('click');
          await page.locator('.connection-keys').waitFor();
        }
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({
          path: path.join(pictures, 'surface', 'route-' + slug + '-' + stage + '.png'),
        });
        if (slug === 'keys') await press('Escape');
      }
      if (baseline || engine !== 'chromium') return;
      const bounds = await page.evaluate((keys) => {
        const els = keys.map((k) => document.querySelector('[data-board-key="' + k + '"]'));
        return [
          Math.min(...els.map((n) => n.offsetLeft)),
          Math.min(...els.map((n) => n.offsetTop)),
          Math.max(...els.map((n) => n.offsetLeft + n.offsetWidth)),
          Math.max(...els.map((n) => n.offsetTop + n.offsetHeight)),
        ];
      }, keys);
      const [x, y, r, b] = bounds;
      await camera((x + r) / 2, (y + b) / 2, Math.min(890 / (r - x + 75), 490 / (b - y + 100), 1.5));
      const port = await page.locator('.project-board').boundingBox(),
        file = path.join(tmp, 'case-' + n + '.png');
      await page.screenshot({
        path: file,
        clip: {
          x: Math.round(port.x + port.width / 2 - 455),
          y: Math.round(port.y + port.height / 2 - 255),
          width: 910,
          height: 510,
        },
      });
      tiles.push({ name, file });
    };

    await checkArrangements({
      original,
      edit,
      ask,
      stage,
      picture: captureArrangement,
      save: (rows) =>
        fs.writeFileSync(
          path.join(evidence, 'routes-' + engine + '-' + stage + '.json'),
          JSON.stringify(rows, null, 2) + '\n',
        ),
    });
    if (!baseline && engine === 'chromium') {
      const gallery = await browser.newPage({ viewport: { width: 1458, height: 900 }, deviceScaleFactor: 1 });
      await gallery.setContent(
        `<style>*{box-sizing:border-box}body{margin:0;padding:6px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:#201f23;color:#f2eef5;font:14px system-ui}figure{margin:0;background:#0b0b0d}img{width:100%;display:block}figcaption{padding:5px 12px 9px}</style>` +
          tiles
            .map(
              ({ name, file }) =>
                '<figure><img src="data:image/png;base64,' +
                fs.readFileSync(file).toString('base64') +
                '"><figcaption>' +
                name +
                '</figcaption></figure>',
            )
            .join(''),
      );
      await gallery.screenshot({
        path: path.join(dest, 'connections-arrangements-after.png'),
        fullPage: true,
      });
      await gallery.close();
    }
    if (baseline || process.argv.includes('--routes-only')) return;
    const [, places, pairs, keys] = teaArrangement;
    const tea = pairs.map(([a, b], i) =>
      edge('tea-' + i, keys[a], keys[b], teaKinds[i], teaWords[i], i < 5 ? 'claude' : null),
    );
    await edit([
      ...original.map((i) => {
        const [x, y] = places[keys.indexOf(i.key)];
        return { ...i, x, y };
      }),
      ...tea,
    ]);
    await click('.board-fit');
    assert.deepEqual(await page.evaluate(captionCollisions), []);
    await edit(tea.map((item, i) => ({ ...item, pin: { ...item.pin, says: teaLabels[i] } })));
    await page.waitForFunction(
      () => document.querySelector('[data-caption="pin/tea-4"] text')?.textContent === 'inherits',
    );
    await shot('connections-agent-' + stage);

    const assertKeysClear = async () => {
      const errors = await page.evaluate(() => {
        const rect = document.querySelector('.connection-keys').getBoundingClientRect();
        const board = document.querySelector('.project-board').getBoundingClientRect();
        const hit = [...document.querySelectorAll('[data-board-key]')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return rect.left < r.right && rect.right > r.left && rect.top < r.bottom && rect.bottom > r.top;
          })
          .map((el) => el.dataset.boardKey);
        if (
          rect.left < board.left ||
          rect.right > board.right ||
          rect.top < board.top ||
          rect.bottom > board.bottom
        )
          hit.push('viewport');
        return hit;
      });
      assert.deepEqual(errors, []);
    };
    const keyShots = [];
    for (const index of [4, 0]) {
      await page.locator('[data-edge="pin/tea-' + index + '"]').dispatchEvent('click');
      await page.locator('.connection-keys').waitFor();
      await assertKeysClear();
      assert.match(await page.locator('.board-task-chip').innerText(), /1 connection/);
      const distance = await page.evaluate((index) => {
        const line = document.querySelector('[data-edge="pin/tea-' + index + '"] .wire');
        const mid = line.getPointAtLength(line.getTotalLength() / 2).matrixTransform(line.getScreenCTM());
        const keys = document.querySelector('.connection-keys').getBoundingClientRect();
        return Math.hypot(
          Math.max(0, keys.left - mid.x, mid.x - keys.right),
          Math.max(0, keys.top - mid.y, mid.y - keys.bottom),
        );
      }, index);
      assert.ok(
        distance < 90,
        'Selected connection keys are ' + Math.round(distance) + ' px from its middle',
      );
      const file = path.join(tmp, 'keys-' + index + '.png');
      await page.screenshot({ path: file });
      keyShots.push(file);
    }
    sheet(keyShots, ['-append'], path.join(dest, 'connection-keys-' + stage + '.png'));
    const boardCenter = await page.locator('.project-board').boundingBox();
    await page.mouse.move(boardCenter.x + boardCenter.width / 2, boardCenter.y + boardCenter.height / 2);
    await page.mouse.wheel(93, -46);
    await assertKeysClear();
    await page.keyboard.down('Meta');
    await page.mouse.wheel(0, -25);
    await page.keyboard.up('Meta');
    await assertKeysClear();
    await press('Escape');
    // The pan above can leave the note at the board's edge now that the bare parts' cards are small: frame the board
    // again before choosing it.
    await click('.board-fit');
    await page.locator('.board-thing.note .board-card').click();
    await page.locator('[data-edge="pin/tea-0"]').dispatchEvent('click', { shiftKey: true });
    assert.match(await page.locator('.board-task-chip').innerText(), /1 pin and 1 connection/);
    await press('Escape');
    // Connecting all three things on one side to all three on the other
    // guarantees a crossing, even when the router finds alternative sides.
    const left = [base[0], note, base[3]],
      right = [base[1], base[2], base[4]];
    const verbs = ['reads', 'starts', 'opens', 'updates', 'sets', 'uses', 'shows', 'times', 'names'];
    const crossed = left.flatMap((a, row) =>
      right.map((b, col) => edge('cross-' + row + '-' + col, a, b, 'leads-to', verbs[row * 3 + col])),
    );
    await edit(
      crossed,
      tea.map((i) => i.key),
    );
    await click('.board-fit');
    assert.deepEqual(await page.evaluate(captionCollisions), []);
    await shot('connections-words-after');
    await edit(
      original,
      crossed.map((i) => i.key),
    );
    await click('.board-fit');
    results.restBefore = await controls();
    await story({ ask, until, click, shot });
    // “Hands on the board”. The final card move is one undo, followed by the
    // earlier pen conversion. The connection returns with its original ink.
    await press('Meta+z');
    const initialList = original.find(item => item.key === pk('Tea list'));
    await until('document.querySelector(\'[data-board-key="part/tea-list"]\').offsetTop === ' + initialList.y);
    await press('Meta+z');
    await page.locator('.board-thing.drawing').waitFor();
    assert.equal((await edges()).length, 1);
    await press('Delete');
    await until('!document.querySelector(".board-thing.drawing")');
    await press('Meta+z');
    await page.locator('.board-thing.drawing').waitFor();
    await press('Delete');
    const first = (await edges())[0];
    await page.locator('.board-thing.drawing').waitFor({ state: 'detached' });
    await page.locator('[data-edge]').focus();
    assert.equal(await ask('document.activeElement.hasAttribute("data-edge")'), true);
    await page.keyboard.press('Enter');
    for (const kind of ['is a kind of', 'leads to', 'joins']) {
      await page.getByRole('button', { name: kind, exact: true }).click();
      await until(
        'document.querySelector("[data-edge]").getAttribute("aria-label").includes(' +
          JSON.stringify(' ' + kind + ' ') +
          ')',
      );
      await press('Meta+z');
      await until('document.querySelector("[data-edge]").dataset.kind==="refers-to"');
    }
    await click('[title="Turn around"]');
    await until('document.querySelector("[data-edge]").getAttribute("aria-label").startsWith("Tea picker")');
    await press('Meta+z');
    await until('document.querySelector("[data-edge]").getAttribute("aria-label").startsWith("Tea list")');
    await page.getByLabel('Connection label').fill('fetches');
    await page.getByLabel('Connection label').press('Enter');
    await until('document.querySelector("[data-edge]").textContent==="fetches"');
    await press('Meta+z');
    await until('document.querySelector("[data-edge]").textContent==="reads"');
    await press('Meta+Shift+z');
    await until('document.querySelector("[data-edge]").textContent==="fetches"');
    await press('Meta+z');
    await until('document.querySelector("[data-edge]").textContent==="reads"');
    // UI rule 10: the accepted wire stays on screen from release through the save. Sample every
    // frame from before release until the saved aria-label lands + 2 frames: zero fixed wall-clock window.
    const wireFrames = async (a, b, doneSpec, movementLabel, release) => {
      const sampling = page.evaluate(
        ([a, b, spec]) =>
          new Promise((resolve) => {
            const frames = [], t0 = performance.now();
            let settledFrames = 0;
            const isDone = () => spec.count
              ? document.querySelectorAll('[data-edge]').length === spec.count
              : (document.querySelector('[data-edge="' + spec.key + '"]')?.getAttribute('aria-label') || '').includes(spec.text);
            // An arrowhead is drawn past the end of its wire, so an end counts within 16 px of its card.
            const near = (p, r) => p.x > r.left - 16 && p.x < r.right + 16 && p.y > r.top - 16 && p.y < r.bottom + 16;
            const tick = () => {
              const ra = document.querySelector(a).getBoundingClientRect(),
                rb = document.querySelector(b).getBoundingClientRect();
              frames.push(
                [...document.querySelectorAll('.board-wires path.wire')].some((p) => {
                  const m = p.getScreenCTM(),
                    n = p.getTotalLength();
                  if (!m || !n) return false;
                  const s = p.getPointAtLength(0).matrixTransform(m),
                    e = p.getPointAtLength(n).matrixTransform(m);
                  return (near(s, ra) && near(e, rb)) || (near(s, rb) && near(e, ra));
                }),
              );
              if (isDone()) settledFrames++;
              if (settledFrames >= 3) resolve({ frames, measuredMs: performance.now() - t0 });
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
        [a, b, doneSpec],
      );
      let out;
      try {
        await nextFrames(page, 2);
        await release();
        out = await sampling;
      } catch (e) {
        sampling.catch(() => {});
        throw e;
      }
      const { frames, measuredMs } = out;
      assert.ok(frames.length >= 3, 'sampled ' + frames.length + ' frames');
      assert.equal(frames.indexOf(false), -1, 'a frame without the wire: ' + frames.map(Number).join(''));
      recordTiming({ check: 'connection', engine, movement: 'wire stays attached through save (' + movementLabel + ')', states: [{ state: 'released', t: 0 }, { state: 'saved', t: measuredMs }], measuredMs, declaredMs: null, formula: 'release -> save receipt' });
    };
    for (const [end, k] of [
      ['start', base[2]],
      ['end', note],
    ]) {
      const h = await page.getByLabel('Move ' + end + ' of connection').boundingBox(),
        b = await page.locator(selector(k)).boundingBox();
      const body = (await edges()).find((e) => e.key === first.key).pin.body;
      const kept = selector(end === 'start' ? body.to : body.from) + ' .board-card';
      await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 7 });
      const wantText = k === note ? 'Use fresh water.' : 'Steep timer';
      await wireFrames(selector(k) + ' .board-card', kept, { key: first.key, text: wantText }, wantText, () => page.mouse.up());
      await page.waitForFunction(
        ([key, text]) =>
          document
            .querySelector('[data-edge="' + key + '"]')
            .getAttribute('aria-label')
            .includes(text),
        [first.key, k === note ? 'Use fresh water.' : 'Steep timer'],
      );
    }
    await press('Escape');
    // A gesture over empty paper cancels. A connected starting card remembers
    // the last kind chosen on this board, including after another part was used.
    const dragFrom = async (source, target) => {
      const a = await source.boundingBox(),
        b = await target.boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 7 });
      await page.mouse.up();
    };
    await click(selector(base[2]) + ' .board-card');
    const handle = page.locator(selector(base[2]) + ' .connection-handle.left');
    const h = await handle.boundingBox(),
      v = await page.locator('.project-board').boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(v.x + 15, v.y + 72, { steps: 6 });
    await page.mouse.up();
    assert.equal((await edges()).length, 1);
    {
      const a = await handle.boundingBox(),
        b = await page.locator(selector(base[4]) + ' .board-card').boundingBox();
      await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 7 });
      await wireFrames(selector(base[2]) + ' .board-card', selector(base[4]) + ' .board-card', { count: 2 }, 'second wire', () => page.mouse.up());
    }
    await until('document.querySelectorAll("[data-edge]").length===2');
    const remembered = (await edges()).find((e) => e.key !== first.key);
    assert.equal(remembered.pin.body.relation, 'joins');
    await click('.connection-keys [title="refers to"]');
    await until('document.querySelector("[data-edge].chosen").dataset.kind==="refers-to"');
    await click(selector(base[2]) + ' .board-card');
    await dragFrom(handle, page.locator(selector(base[1]) + ' .board-card'));
    await until('document.querySelectorAll("[data-edge]").length===3');
    assert.equal((await edges()).filter((i) => i.pin.body.relation === 'refers-to').length, 3);
    await edit(
      [],
      (await edges()).filter((i) => i.key !== first.key).map((i) => i.key),
    );
    // Attach the note through the same plan service as a drop. Drag its owner
    // with the mouse and check the wire during the move and after persistence.
    // “Board order”, D2: the person's own place keeps the note a free entry beside
    // its part (an attached note without it docks under the card), and a free
    // entry moves with its part.
    const beforeAttach = (await read()).board.find((i) => i.key === note);
    await edit([{ ...beforeAttach, part: base[0], by_person: true }]);
    const signature = () => page.locator('[data-edge] > .wire').first().getAttribute('d');
    const startPath = await signature(),
      card = await page.locator(selector(base[0])).boundingBox();
    const x = card.x + card.width / 2,
      y = card.y + card.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 28, y + 17, { steps: 6 });
    assert.notEqual(await signature(), startPath);
    await page.mouse.up();
    // The dropped card and its note stay at the drop point while the board saves, so wait for
    // the saved place rather than for the place on screen.
    await page.waitForFunction(
      ({ k, x }) => document.querySelector('[data-board-key="' + k + '"]').offsetLeft !== x,
      { k: note, x: beforeAttach.x },
    );
    while ((await read()).board.find((b) => b.key === note).x === beforeAttach.x) await nextFrames(page, 1);
    assert.notEqual((await read()).board.find((b) => b.key === note).x, beforeAttach.x, 'the note moved with its part');
    await press('Escape');
    // Draw a single arrow with a folded head between two different parts.
    await click('[data-tool=pen]');
    const from = await page.locator(selector(base[3])).boundingBox(),
      to = await page.locator(selector(base[4])).boundingBox();
    const ax = from.x + from.width / 2,
      ay = from.y + from.height / 2,
      bx = to.x + to.width / 2,
      by = to.y + to.height / 2;
    await page.mouse.move(ax, ay);
    await page.mouse.down();
    await page.mouse.move(bx, by, { steps: 15 });
    await page.mouse.move(bx - 15, by - 9);
    await page.mouse.move(bx, by);
    await page.mouse.move(bx - 15, by + 9);
    await page.mouse.up();
    await until('!!document.querySelector(\'[data-kind="leads-to"]\')');
    await press('Meta+z');
    await page.locator('.board-thing.drawing').waitFor();
    const ink = (await read()).board.find((i) => i.pin?.body.kind === 'drawing');
    assert.ok(ink.pin.body.pad.strokes[0].points.length >= 15);
    await press('Meta+Shift+z');
    await page.locator('.board-thing.drawing').waitFor({state:'detached'});
    await page.locator('[data-kind="leads-to"]').first().waitFor();
    await press('Meta+z');
    await page.locator('.board-thing.drawing').waitFor();
    await press('Delete');
    await page.locator('.board-thing.drawing').waitFor({ state: 'detached' });
    await press('Escape');
    const kinds = [
      edge('join', base[0], note),
      edge('leads', base[1], base[2], 'leads-to', 'starts'),
      edge('refers', base[0], base[1], 'refers-to', 'reads'),
      edge('inherits', base[3], base[4], 'kind-of'),
    ];
    await edit([...original, ...kinds], [first.key]);
    await click('.board-fit');
    results.restAfter = await controls();
    assert.equal(results.restBefore, results.restAfter);
    await shot('connections-kinds-after');
    assert.deepEqual((await page.evaluate(measure, kinds)).errors, []);
    const reopened = await browser.newPage({ viewport: { width: 1200, height: 760 } });
    try {
      await connectPage(reopened, core, server.url, '?project=' + id + '&tab=project');
      await reopened.locator('[data-kind="kind-of"]').waitFor();
      assert.equal(await reopened.locator('[data-edge]').count(), 4);
    } finally {
      await reopened.close();
    }
    const headShots = [];
    for (const [z, suffix] of [
      [0.5, 'out'],
      [1, 'normal'],
      [2, 'in'],
    ]) {
      await camera(410, 300, z);
      if (z !== 1) await shot('connections-zoomed-' + suffix + '-after');
      for (const k of kinds) {
        const q = await page.locator('[data-edge="' + k.key + '"] .wire').evaluate((n) => {
          const p = n.getPointAtLength(n.getTotalLength());
          return { x: p.x, y: p.y };
        });
        await camera(q.x, q.y, z);
        const clip = await page.locator('.project-board').boundingBox(),
          file = path.join(tmp, 'head-' + suffix + k.pin.body.relation + '.png');
        await page.screenshot({
          path: file,
          clip: {
            x: Math.round(clip.x + clip.width / 2 - 55),
            y: Math.round(clip.y + clip.height / 2 - 32),
            width: 110,
            height: 64,
          },
        });
        headShots.push(file);
      }
    }
    sheet(headShots, ['-tile', '4x3', '-geometry', '+2+2'], path.join(evidence, engine + '-heads.png'), 'montage');
    await edit(
      [],
      kinds.map((i) => i.key),
    );
    await click('.board-fit');
    await page.locator('.project-composer textarea').fill('Show the dependencies.');
    await page.locator('.project-composer button[type=submit]').click();
    await page.waitForFunction(() => document.querySelector('.xterm'), undefined, { timeout: 0 });
    await page.getByRole('tab', { name: 'Project', exact: true }).click();
    await until('document.querySelectorAll("[data-edge]").length===4');

    assert.equal(await page.locator('[data-caption] .amark').count(), 0);
    await page.locator('[data-edge]').first().dispatchEvent('click');
    await page.locator('.connection-author').waitFor();
    assert.match(await page.locator('[data-edge]').first().getAttribute('aria-label'), /Drawn by/);
    await press('Escape');
    // The four edge events can reach the board before the agent finishes its
    // subsequent CLI read. Wait for that receipt before inspecting the words.
    const receipt = path.join(folder,'fixture-read.txt');
    while (!fs.existsSync(receipt)) await new Promise((done) => setTimeout(done, 25));
    const words = fs.readFileSync(receipt, 'utf8');
    assert.match(words, /Tea picker refers to Tea list: reads/);
    fs.writeFileSync(path.join(evidence, 'scoped-read.txt'), words.trimEnd()+'\n');
    const previous = await edges();
    Object.assign(results, await benchmark(page, original, previous, edit, click));
    fs.writeFileSync(path.join(evidence, engine + '.json'), JSON.stringify(results, null, 2) + '\n');
    console.log(engine, results);
  } catch (e) {
    if (page) console.error((await page.locator('.project-page').allTextContents()).join('').slice(-900));
    throw e;
  } finally {
    await browser?.close();
    await core.close();
    await server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
