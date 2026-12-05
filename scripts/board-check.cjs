// Two browser engines, the built workspace and a real core. The fixture below
// runs through the same command, task brief and pointer as an installed agent.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { planService } = require('./project-surface-check.cjs'),
  { connectPage } = require('./rebuild-loop.cjs'),
  { serve } = require('./motion-pages.cjs');
const { boardStory } = require('./board-story.cjs');
const { writtenDraft } = require('./written-plan.cjs');
const { finishMotion, waitPlaneSettled } = require('./certain.cjs');
const dest = process.argv[2],
  root = path.join(__dirname, '..');
function worker() {
  const { execFileSync } = require('node:child_process'),
    fs = require('node:fs'),
    args = process.argv;
  if (!args.includes('--hook')) return console.log('fixture-agent');
  const cli = args[args.indexOf('--hook') + 1],
    instructions = args[args.indexOf('--instructions') + 1];
  const project = (...args) => execFileSync(cli, ['project', ...args], { encoding: 'utf8' }).trim();
  fs.writeFileSync('task-brief.txt', instructions);
  execFileSync(cli, ['hook', 'fixture'], { input: JSON.stringify({ id: 'started', kind: 'turn_started' }) });
  const pin = instructions.match(/board\/pins\/([\w-]+)\.json/)[1];
  fs.writeFileSync('read-pins.txt', project('read', '--at', 'pin/' + pin));
  console.log('Read the selected note on the project board.');
  execFileSync(cli, [
    'fixture-agent',
    '--hook',
    cli,
    'pin:Tea picker:Steep Sencha for three minutes.',
    'point:last-pin:Keep the Sencha brewing time in view.',
  ]);
  console.log('Pinned the Sencha brewing time on Tea picker.');
  process.stdin.resume();
}
async function main() {
  const tmp = fs.realpathSync(temporaryFolder(path.join(os.tmpdir(), 'board-check-')));
  const folder = path.join(tmp, 'Tea card'),
    programs = path.join(tmp, 'bin');
  fs.mkdirSync(folder);
  fs.mkdirSync(programs);
  fs.mkdirSync(dest, { recursive: true });
  fs.writeFileSync(
    path.join(programs, 'fixture-agent'),
    '#!' + process.execPath + '\n(' + worker.toString() + ')();',
    { mode: 0o755 },
  );
  const core = await planService(tmp, programs),
    server = await serve(path.join(root, 'ui/dist'));
  const browser = await require('./check-browser.cjs').launch(),
    page = await browser.newPage({ viewport: { width: 1200, height: 760 } });
  page.setDefaultTimeout(9000);
  page.on('pageerror', (e) => console.error('Window error', e.message));
  let id;
  const read = () => core.rpc('plan.read', { project_id: id });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await require('./flat-check.cjs').checkpoint(page,name);
    await page.screenshot({ path: path.join(dest, name + '.png'), scale: 'css' });
  };
  const el = (k) => page.locator('[data-board-key="' + k + '"]');
  const press = async (key) => {
    await page.locator('.project-board').focus();
    await page.keyboard.press(key);
  };
  try {
    await core.rpc('put', { c: 'prefs', id: 'setup_hidden', patch: true });
    await core.rpc('put', { c: 'prefs', id: 'agent', patch: 'fixture' });
    await core.rpc('agents.detect', { agents: ['fixture'], unchecked: false });
    await connectPage(page, core, server.url);
    await page.evaluate((dir) => (window.testFolder = dir), folder);
    await page.getByRole('button',{name:'Open a folder…',exact:true}).click();
    await page.locator('.purpose-entry').waitFor();
    assert.deepEqual(fs.readdirSync(folder), []);
    id = await page.evaluate(() => __ws.ui.view);
    // “Realignment”: the draft holds at once and stands on the board; no Take draft key.
    await writtenDraft(core.rpc, {
      project_id: id,
      if_rev: (await read()).rev,
      draft: {
        purpose: 'Help me choose a tea and time its steep.',
        parts: [
          { name: 'Tea picker', text: 'Choose a tea by name and see its brewing time.', folders: [] },
          { name: 'Steep timer', text: 'Time the steep and let me know when the tea is ready.', folders: [] },
          { name: 'Tea list', text: 'Keep the teas and their steep times together.', folders: [] },
        ],
      },
    });
    assert.equal(await page.getByRole('button', { name: 'Take draft' }).count(), 0);
    const part = 'part/tea-picker';
    await el(part).waitFor();
    await page.waitForFunction(() => !document.querySelector('.changing'));
    const boxes = await page
      .locator('.board-thing')
      .evaluateAll((ns) => ns.map((n) => [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight]));
    assert.equal(new Set(boxes.map((b) => b.slice(0, 2).join(','))).size, 4);
    // The part's name in its card's head.
    const word = await el(part)
      .locator('.glance-name')
      .evaluate((n) => {
        const range = document.createRange();
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        return { x: r.x + 1, y: r.y + r.height / 2, end: r.right - 1 };
      });
    await page.keyboard.down('Alt');
    await page.mouse.move(word.x, word.y);
    await page.mouse.down();
    await page.mouse.move(word.end, word.y, { steps: 7 });
    await page.mouse.up();
    await page.keyboard.up('Alt');
    // “Hands on the board” assigns Option-drag to duplicating a part.
    await el('part/tea-picker-2').waitFor();
    await press('Meta+z');
    await el('part/tea-picker-2').waitFor({state:'detached'});
    await press('f');
    await shot('board-first-layout-after');
    // A part is always preserved by the board deletion key.
    await el(part).locator('.part-card').click();
    await page.waitForFunction(() => document.querySelector('[data-part="part/tea-picker"]')?.getAttribute('aria-current') === 'true');
    await press('Delete');
    assert.ok(await el(part).isVisible());
    const before = (await read()).board.find((i) => i.key === part);
    await press('ArrowRight');
    await page.waitForFunction(
      (x) => document.querySelector('[data-board-key="part/tea-picker"]').offsetLeft === x,
      before.x + 1,
    );
    await press('Escape');
    await press('f');
    await boardStory(
      (expr) => page.evaluate(expr),
      (expr, seconds) => page.waitForFunction(expr, undefined, { timeout: seconds * 1000 }),
      part,
      false,
    );
    await page.getByRole('button', { name: 'Delete 2 pins' }).waitFor();
    await shot('board-selected-after');
    const selected = page.locator('.board-task-chip');
    assert.match(await selected.innerText(), /Tea picker and 2 pins/);
    await selected.click();
    assert.equal(await selected.count(), 0);
    await page.locator('.board-thing.note .board-card').click();
    await shot('board-selected-handles');
    const handle = await page.getByRole('button', { name: 'Connect from right' }).boundingBox(),
      card = await el(part).boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(card.x + card.width * 0.8, card.y + card.height / 2, { steps: 7 });
    await page.locator('[data-connect-target]').waitFor();
    await shot('board-dragging-connection');
    await page.mouse.up();
    await page.locator('.connection-keys').waitFor();
    await shot('board-selected-connection');
    assert.match(await selected.innerText(), /1 connection/);
    await page.getByLabel('Connection label', { exact: true }).fill('Brew time');
    await page.getByLabel('Connection label', { exact: true }).press('Enter');
    await press('Escape');
    await page.locator('.board-wires text').filter({ hasText: 'Brew time' }).waitFor();
    await shot('board-pins-after');
    const zoom = async (dy) =>
      page.locator('.project-board').evaluate((port, dy) => {
        const b = port.getBoundingClientRect();
        port.dispatchEvent(
          new WheelEvent('wheel', {
            bubbles: true,
            cancelable: true,
            metaKey: true,
            clientX: b.x + b.width / 2,
            clientY: b.y + b.height / 2,
            deltaY: dy,
          }),
        );
      }, dy);
    const panToPart = async (left, top) =>
      page.locator('.project-board').evaluate(
        (port, [left, top]) => {
          const view = port.getBoundingClientRect(),
            card = port.querySelector('[data-part="part/tea-picker"]').getBoundingClientRect();
          port.dispatchEvent(
            new WheelEvent('wheel', {
              bubbles: true,
              cancelable: true,
              deltaX: card.left - view.left - left * view.width,
              deltaY: card.top - view.top - top * view.height,
            }),
          );
        },
        [left, top],
      );
    await zoom(62);
    await shot('board-zoomed-out-after');
    await zoom(-94);
    await panToPart(0.045, 0.52);
    await shot('board-zoomed-in-after');
    await press('f');
    await page.locator('.board-thing.note .board-card').click();
    await press('Delete');
    await page.locator('.board-thing.note').waitFor({ state: 'detached' });
    assert.equal(await page.locator('[data-edge]').count(), 0);
    await press('Meta+z');
    await page.locator('.board-thing.note').waitFor();
    await page.locator('[data-edge]').waitFor({ state: 'attached' });
    await press('Escape');
    const imagePin = page.locator('.board-thing.picture'),
      pictures = el(part).locator('.count-link[data-kind="picture"]'),
      notePin = page.locator('.board-thing.note');
    const dragPicture = async (from, x, y) => {
      const r = await from.boundingBox();
      await page.mouse.move(r.x + 18, r.y + 14);
      await page.mouse.down();
      await page.mouse.move(x, y, { steps: 8 });
      await page.mouse.up();
    };
    const target = await el(part).boundingBox();
    await dragPicture(imagePin, target.x + target.width * 0.8, target.y + target.height * 0.7);
    await imagePin.waitFor({state:'detached'});
    assert.equal(await pictures.locator('b').textContent(), '1', 'the dropped picture is counted on its part');
    await press('Escape');
    await el(part).locator('.board-card').click({position:{x:10,y:10}});
    const noteX = await notePin.evaluate(n => n.offsetLeft);
    const partX = await el(part).evaluate(n => n.offsetLeft);
    await press('Shift+ArrowRight');
    await page.waitForFunction(x => document.querySelector('[data-board-key="part/tea-picker"]').offsetLeft === x, partX + 10);
    assert.equal(await notePin.evaluate(n => n.offsetLeft), noteX, 'a free note stays put when its former part moves');
    await pictures.click();
    const picked = page.locator('.board-worktable[data-scope="' + part + '"] .canvas-board.selected');
    await picked.locator('img').first().evaluate(img => img.decode());
    const pictureKey = await picked.getAttribute('data-board-key');
    await shot('part-with-pins-after');
    await page.getByRole('button', {name:'Move to project board',exact:true}).click();
    await picked.waitFor({state:'detached'});
    await page.locator('.path-heading .path-up').click();
    await imagePin.waitFor();
    assert.equal(await imagePin.getAttribute('data-board-key'), pictureKey);
    assert.equal(await pictures.count(), 0, 'the moved picture left its part');
    await press('Escape');
    await press('f');
    await page.locator('.board-thing.drawing .board-card').focus();
    await page.keyboard.press('Enter');
    await page.getByLabel('Drawing canvas').waitFor();
    assert.ok(await page.locator('.project-board').isVisible());
    assert.ok(await page.locator('.scratch-ink path').count());
    await page.getByRole('button', { name: 'Close Draw', exact: true }).click();
    await press('Escape');
    await el(part)
      .locator('.board-card')
      .click({ position: { x: 17, y: 16 } });
    await page.locator('.board-thing.note .board-card').click({ modifiers: ['Shift'] });
    await page.locator('.project-composer textarea').fill('Set the steep time on the tea card.');
    await page.locator('.project-composer button[type=submit]').click();
    const pointer = page.locator('.tree .project-pointer');
    await pointer.waitFor({ timeout: 0 });
    assert.match(
      fs.readFileSync(path.join(folder, 'task-brief.txt'), 'utf8'),
      /Selected on the board[\s\S]*part\/tea-picker[\s\S]*board\/pins[\s\S]*steep time visible/,
    );
    assert.match(fs.readFileSync(path.join(folder, 'read-pins.txt'), 'utf8'), /steep time visible/);
    await pointer.click();
    const reported = page.locator('.board-worktable[data-scope="' + part + '"] .canvas-board.selected');
    await reported.getByText('Steep Sencha for three minutes.', {exact:true}).filter({visible:true}).waitFor();
    await require('./outline-check.cjs').framedAtMiddle(page, await reported.getAttribute('data-board-key'));
    const composer = page.locator('.project-composer');
    assert.ok(await composer.evaluate(n => n.closest('.pane') === document.querySelector('.project-board').closest('.pane')));
    const beforeFocus = await composer.boundingBox();
    const terminal = page.locator('.xterm-helper-textarea:visible').first();
    await terminal.focus();
    assert.ok(await terminal.evaluate(n => !n.closest('.pane').querySelector('.project-composer')));
    assert.deepEqual(await composer.boundingBox(), beforeFocus);
    assert.ok(await composer.evaluate(n => {
      const field = n.querySelector('textarea').getBoundingClientRect();
      const row = n.querySelector('.cap-row').getBoundingClientRect();
      return Math.min(field.bottom, row.bottom) > Math.max(field.top, row.top);
    }), 'Writing line and choices share one row');
    await shot('board-pointer-followed-after');
    await page.locator('.path-heading .path-up').click();
    await el(part).waitFor();
    await zoom(29);
    await panToPart(0.41, 0.47);
    await shot('board-in-pane-after');
    await page.getByRole('tab', { name: 'Project', exact: true }).click();
    await page.evaluate(() => __ws.command('focus'));
    await page.locator('.board-fit').dispatchEvent('click');
    await shot('board-agent-pin-after');
    const second = await browser.newPage({ viewport: { width: 1200, height: 760 } });
    try {
      await connectPage(second, core, server.url, '?project=' + id + '&tab=project');
      const restored = second.locator('[data-board-key="' + part + '"]');
      await restored.waitFor();
      assert.deepEqual(
        await restored.evaluate((n) => [n.offsetLeft, n.offsetTop]),
        await el(part).evaluate((n) => [n.offsetLeft, n.offsetTop]),
      );
    } finally {
      await second.close();
    }
    await press('Escape');
    await press('f');
    const view = await page.locator('.project-board').boundingBox();
    const panStart = await page
      .locator('.board-plane')
      .evaluate((n) => new DOMMatrix(getComputedStyle(n).transform).e);
    await page.keyboard.down('Space');
    await page.mouse.move(view.x + 10, view.y + 70);
    await page.mouse.down();
    await page.mouse.move(view.x + 54, view.y + 82, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.up('Space');
    const panEnd = await page
      .locator('.board-plane')
      .evaluate((n) => new DOMMatrix(getComputedStyle(n).transform).e);
    assert.ok(Math.abs(panEnd - panStart - 44) < 2);
    await press('f');
    await page.keyboard.down('Shift');
    await page.mouse.move(view.x + 7, view.y + 42);
    await page.mouse.down();
    await page.mouse.move(view.x + view.width - 8, view.y + view.height - 32, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.up('Shift');
    assert.ok((await page.locator('.board-thing.selected, .dock-row.selected').count()) >= 7);
    assert.equal(await page.locator('[data-edge].chosen').count(), 1);
    assert.match(await selected.innerText(), /pins and 1 connection/);
    await press('Escape');
    const plan = await read();
    const put = [];
    const visible = await page.locator('[data-board-key],[data-dock-key],[data-edge]').count();
    for (let n = 0; n < 200 - visible; n++)
      put.push({
        key: 'pin/perf-' + n,
        x: (n % 15) * 290,
        y: 800 + Math.floor(n / 15) * 150,
        part: null,
        pin: { agent: null, says: 'Note ' + n, body: { kind: 'note', words: 'Board frame sample ' + n } },
      });
    await core.rpc('plan.board_write', { project_id: id, if_rev: plan.rev, put, remove: [] });
    await page.waitForFunction(
      () => document.querySelectorAll('[data-board-key],[data-dock-key],[data-edge]').length === 200,
    );
    await press('f');
    const frame = await page.evaluate(async () => {
      const board = document.querySelector('.project-board'),
        rect = board.getBoundingClientRect(),
        times = [];
      return await new Promise((resolve) => {
        let previous = 0;
        function frame(t) {
          if (previous) times.push(t - previous);
          previous = t;
          board.dispatchEvent(
            new WheelEvent('wheel', {
              bubbles: true,
              cancelable: true,
              deltaX: 2,
              deltaY: times.length % 60 < 30 ? 2 : -2,
              metaKey: times.length % 2 === 0,
              clientX: rect.x + 80,
              clientY: rect.y + 80,
            }),
          );
          if (times.length < 180) requestAnimationFrame(frame);
          else {
            const sorted = times.slice(10).sort((a, b) => a - b);
            resolve({
              count: sorted.length,
              p50: sorted[Math.floor(sorted.length * 0.5)],
              p95: sorted[Math.floor(sorted.length * 0.95)],
              max: sorted.at(-1),
            });
          }
        }
        requestAnimationFrame(frame);
      });
    });
    // “Readable at every zoom”: 90 ms after the last frame of a zoom the board sets the size names and words hold on the
    // screen exactly, once (board-view.ts). From then on an idle board writes nothing. The zoom's bar, shown while the
    // board zoomed, leaves on its own first: its leaving is the bar's writing, not an idle board's.
    await page.waitForFunction(() => !document.querySelector('.project-board > .board-zoom[data-shown]'), null, { timeout: 0 });
    await waitPlaneSettled(page);
    await finishMotion(page.locator('.project-board'));
    const idle = await page.locator('.project-board').evaluate(
      (board) =>
        new Promise((resolve) => {
          const changes = [];
          // Each write is named with a failure: the attribute, the element it stands on and its new value.
          const said = (r) => r.attributeName + ' on ' + r.target.tagName.toLowerCase() + '.' + String(r.target.className?.baseVal ?? r.target.className).trim().split(/\s+/).slice(0, 3).join('.') + ' = ' + String(r.target.getAttribute(r.attributeName)).slice(0, 90);
          const observer = new MutationObserver((records) => changes.push(...records.map(said)));
          observer.observe(board, { attributes: true, subtree: true });
          let left = 10;
          const step = () => {
            if (--left <= 0) { observer.disconnect(); resolve(changes); }
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }),
    );
    assert.equal(idle.length, 0, 'an idle board writes nothing: ' + JSON.stringify(idle.slice(0, 6)));
    console.log('200 things', JSON.stringify({ ...frame, idleBoardMutations: idle.length }));
  } catch (e) {
    console.error((await page.locator('.project-page').allTextContents()).join(' ').slice(0, 1300));
    await page.screenshot({
      path: path.join(
        os.tmpdir(),
        'p17-board-failure-' + (process.argv.includes('--webkit') ? 'w' : 'c') + '.png',
      ),
    });
    throw e;
  } finally {
    await browser.close();
    await core.close();
    await server.close();
    fs.rmSync(tmp, { force: true, recursive: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
