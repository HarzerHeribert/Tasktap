// “Tools”. Exercise the actual window against a disposable core. Outside
// commands run in that project with a temporary home and no session token.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, execFile } = require('node:child_process');
const exec = require('node:util').promisify(execFile);
const { planService } = require('./project-surface-check.cjs');
const { serve, open } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');
const { inspect } = require('./flat-check.cjs');
const { duration, finishMotion, nextFrames, recordTiming, waitGone, waitPlaneSettled } = require('./certain.cjs');
const engineName = require('./check-browser.cjs').name();
const root = path.resolve(__dirname, '..');
const tools = [
  'select',
  'note',
  'pen',
  'picture',
  'connection',
  'flow',
  'states',
  'look',
  'decision',
  'package',
  'challenge',
];
const keys = 'vnpic123456';
const size = { width: 1280, height: 720 };

// y-board, section 3: each shape drawn with the drawing bar is a pin of its own, keeps its kind in the plan's files,
// and `align52 project read` tells it in words; it can be selected, recoloured, resized, deleted, undone and redone.
async function shapesRoundTrip(visit, read, cli, folder) {
  const page = await visit();
  page.setDefaultTimeout(0);
  const board = page.locator('.project-board');
  await board.focus();
  // Room of its own: the camera moves away from the cards, so every shape lands on empty board.
  const r = await board.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.wheel(0, 2400);
  await board.focus();
  await page.keyboard.press('p');
  await page.locator('.board-ink-tools .drawing-bar').waitFor();
  const at = (fx, fy) => ({ x: r.x + r.width * fx, y: r.y + r.height * fy });
  const pins = async () => (await read()).board.filter((i) => i.pin?.body.kind === 'shape');
  const waitCore = async (pred) => { while (!(await pred())) await nextFrames(page, 1); };
  const draw = async (name, a, z, words) => {
    const count = (await read()).board.length;
    await page.locator('.board-ink-tools [aria-label="' + name + '"]').click();
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(z.x, z.y, { steps: 8 });
    await page.mouse.up();
    if (name === 'Text') {
      await page.locator('.shape-writing').waitFor();
      await page.keyboard.type(words);
      await page.keyboard.press('Enter');
    } else if (words) {
      await page.locator('.shape-writing').waitFor();
      await page.keyboard.type(words);
      await page.keyboard.press('Enter');
    }
    await waitCore(async () => (await read()).board.length !== count);
    await nextFrames(page, 2);
  };
  await draw('Diamond', at(0.1, 0.15), at(0.3, 0.45), 'Signed in?');
  await draw('Box', at(0.55, 0.2), at(0.75, 0.4), 'Home');
  await draw('Ellipse', at(0.55, 0.6), at(0.75, 0.8), 'Guest');
  // A free arrow from the diamond that ends just short of the box: a shape, read as joining the two.
  const box = await page.locator('.board-thing.shape-box').boundingBox();
  await draw('Arrow', at(0.28, 0.3), { x: box.x - 6, y: box.y + box.height / 2 });
  // An arrow released on the ellipse becomes a connection, as a pen stroke between two cards does.
  const ellipse = await page.locator('.board-thing.shape-ellipse').boundingBox();
  const lines = (await read()).board.filter((i) => i.pin?.body.kind === 'line').length;
  await draw('Arrow', at(0.22, 0.42), { x: ellipse.x + ellipse.width / 2, y: ellipse.y + ellipse.height / 2 });
  await waitCore(async () => (await read()).board.filter((i) => i.pin?.body.kind === 'line').length !== lines);
  await draw('Straight line', at(0.82, 0.15), at(0.95, 0.15));
  await draw('Text', at(0.82, 0.3), at(0.95, 0.36), 'Leaves after sign out');
  const shapes = await pins();
  const kinds = shapes.map((i) => i.pin.body.shape).sort();
  assert.deepEqual(kinds, ['arrow', 'box', 'diamond', 'ellipse', 'line', 'text'], 'Each shape is a pin of its own: ' + kinds);
  const plan = await read();
  const diamond = shapes.find((i) => i.pin.body.shape === 'diamond'), ellipsePin = shapes.find((i) => i.pin.body.shape === 'ellipse');
  assert.ok(plan.board.some((i) => i.pin?.body.kind === 'line' && i.pin.body.from === diamond.key && i.pin.body.to === ellipsePin.key && i.pin.body.relation === 'leads-to'),
    'An arrow from the diamond to the ellipse is a connection');
  for (const item of shapes) {
    const file = JSON.parse(fs.readFileSync(path.join(folder, '.align52/project/board/pins', item.key.slice(4) + '.json'), 'utf8'));
    assert.equal(file.body.kind, 'shape');
    assert.equal(file.body.shape, item.pin.body.shape, 'The plan file keeps the kind of ' + item.pin.body.shape);
  }
  const words = cli('read');
  for (const sentence of ['a diamond "Signed in?" with an arrow to the box "Home"', 'an arrow "', 'an ellipse "Guest"', 'the words "Leaves after sign out"', ' — a line']) {
    if (sentence === 'an arrow "') continue;
    assert.ok(words.includes(sentence), 'align52 project read tells ' + sentence + ':\n' + words);
  }
  assert.ok(/an arrow from the diamond "Signed in\?" to the box "Home"/.test(words), 'The free arrow reads as joining the diamond and the box');
  assert.ok(/a diamond "Signed in\?" with [^\n]*an arrow to the ellipse "Guest"/.test(words), 'The connection reads from the diamond to the ellipse');
  assert.ok(!/\[\s*\d+\s*,\s*\d+\s*\]/.test(words.split('\n').filter((l) => /diamond|box|ellipse|arrow/.test(l)).join('\n')), 'No list of points');
  assert.ok(cli('read', '--at', diamond.key).includes('a diamond "Signed in?"'));
  // Done drawing with esc, then the shape is a thing of its own: recolour, resize, delete, undo, redo.
  await board.focus();
  await page.keyboard.press('Escape');
  await page.locator('.board-ink-tools').waitFor({ state: 'detached' });
  const boxPin = shapes.find((i) => i.pin.body.shape === 'box');
  await page.locator('[data-board-key="' + boxPin.key + '"] .board-card').click();
  await page.locator('.selection-keys button.ink[aria-label="Colour Pink"]').click();
  await waitCore(async () => (await pins()).find((p) => p.key === boxPin.key)?.pin.body.color === 'pink');
  assert.equal((await pins()).find((p) => p.key === boxPin.key).pin.body.color, 'pink', 'A selected shape is recoloured');
  const grip = await page.locator('[data-board-key="' + boxPin.key + '"] .shape-grip[data-grip=se]').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + 60, grip.y + 30, { steps: 6 });
  await page.mouse.up();
  await waitCore(async () => (await pins()).find((p) => p.key === boxPin.key)?.pin.body.w !== boxPin.pin.body.w);
  const grown = (await pins()).find((p) => p.key === boxPin.key);
  assert.ok(grown.pin.body.w > boxPin.pin.body.w && grown.pin.body.h > boxPin.pin.body.h && grown.x === boxPin.x, 'A corner grip resizes the shape');
  await page.locator('[data-board-key="' + boxPin.key + '"] .board-card').press('Backspace');
  await waitCore(async () => !(await pins()).some((p) => p.key === boxPin.key));
  assert.ok(!(await pins()).some((p) => p.key === boxPin.key), 'Backspace deletes the selected shape');
  await board.focus();
  await page.keyboard.press('Meta+z');
  await waitCore(async () => (await pins()).some((p) => p.key === boxPin.key));
  assert.ok((await pins()).some((p) => p.key === boxPin.key), 'Undo brings the shape back');
  await page.locator('.board-offer').waitFor();
  // “Keys that say their outcome”: the redo of a deletion names the shape and what the press does to it.
  assert.match(await page.locator('.board-offer').textContent(), /^Remove the shape again/, 'Redo stands at the lower left after an undo, named by its outcome');
  await page.keyboard.press('Meta+Shift+z');
  await waitCore(async () => !(await pins()).some((p) => p.key === boxPin.key));
  assert.ok(!(await pins()).some((p) => p.key === boxPin.key), 'Redo deletes the shape again');
  assert.deepEqual(page.errors, []);
  await page.context().close();
  console.log('Six shape kinds and a connection drawn with the drawing bar kept their kinds in .align52/project/board and read back in words; recolour, resize, delete, undo and redo passed.');
}

async function main() {
  const tmp = temporaryFolder(path.join(os.tmpdir(), 'align52-tools-'));
  const folder = path.join(tmp, 'Tea card');
  fs.mkdirSync(folder);
  const core = await planService(tmp);
  const server = await serve(path.join(root, 'ui/dist'));
  const browser = await require('./check-browser.cjs').launch();
  const records = scene('busy'),
    id = records.ids.projects.cuegrid;
  Object.assign(
    records.projects.find((p) => p.id === id),
    { name: 'Tea card', folder },
  );
  const picker = 'part/tea-picker',
    timer = 'part/timer';
  const args = { project_id: id };
  const cliOptions = {
    cwd: folder,
    env: { PATH: process.env.PATH, HOME: path.join(tmp, 'home'), USERPROFILE: path.join(tmp, 'home') },
    encoding: 'utf8',
  };
  const cli = (...args) => execFileSync(core.exe, ['project', ...args], cliOptions);
  records.pictureFiles = true;
  const visit = async (record = false) => {
    const rpc = await core.connect();
    return open(browser, {
      label: 'workspace',
      records,
      url: server.url,
      dpr: 1,
      viewport: size,
      query: '?project=' + id + '&tab=project',
      projectFixture: (name, args) => {
        if (name !== 'fixture.file') return rpc(name, args);
        if (path.dirname(args.path) !== path.join(folder, '.align52/project/board/files')) return null;
        return { kind: 'svg', text: fs.readFileSync(args.path, 'utf8') };
      },
      ...(record ? { video: { dir: tmp, size } } : {}),
    });
  };
  const read = () => core.rpc('plan.read', args);
  const finishVideo = async (page, name) => {
    const video = page.video();
    await page.context().close();
    if (!video) return;
    await video.saveAs(path.join(root, 'output/rebuild/motion', name + '.webm'));
    await video.delete();
  };
  try {
    await core.rpc('project.add', { id, folder });
    for (const [key, name, text] of [
      ['purpose', 'Purpose', 'Choose a tea and time its steep.'],
      [picker, 'Tea picker', 'Choose a tea and read its brewing time.'],
      [timer, 'Steep timer', 'Ring when the tea is ready.'],
    ]) {
      const element = {
        key,
        name,
        text,
        pictures: [],
        body: { kind: key === 'purpose' ? 'purpose' : 'part' },
      };
      await core.rpc('plan.write', { ...args, edit: { kind: 'write', element, after: null } });
    }
    const record = process.argv.includes('--record');
    if (record) {
      const film = await visit(true);
      for (const [index, tool] of tools.entries()) {
        await film.locator('[data-tool=' + tool + ']').hover();
        await film
          .getByRole('tooltip')
          .locator('kbd')
          .filter({ hasText: keys[index].toUpperCase() })
          .waitFor();
        await film.waitForTimeout(680);
      }
      await film.mouse.move(5, 5);
      await film.waitForTimeout(350);
      await finishVideo(film, 'tray-example');
      // “Package 30”. A card the hand lets go settles on the spring, against the real core so the move is kept.
      const drop = await visit(true);
      const moved = await drop.locator('[data-board-key="' + timer + '"] .board-card').boundingBox();
      await drop.mouse.move(moved.x + 30, moved.y + 14);
      await drop.mouse.down();
      await drop.mouse.move(moved.x + 150, moved.y - 46, { steps: 16 });
      await drop.waitForTimeout(150);
      await drop.evaluate(() => {
        window.__springDrop = false;
        const orig = Element.prototype.animate;
        Element.prototype.animate = function (frames, options) {
          const a = orig.call(this, frames, options);
          if (this instanceof Element && this.matches('[data-board-key="part/timer"] .board-card') &&
            (typeof options === 'object' ? options?.duration : options) === 560) {
            window.__springDrop = true;
            Element.prototype.animate = orig;
          }
          return a;
        };
      });
      await drop.mouse.up();
      await drop.waitForFunction(() => window.__springDrop === true);
      await drop.waitForTimeout(1300);
      await finishVideo(drop, 'prism-drop');
    }
    const page = await visit();
    page.setDefaultTimeout(0);
    const board = page.locator('.project-board');
    const tray = page.getByRole('toolbar', { name: 'Board tools' });
    const button = (tool) => tray.locator('[data-tool=' + tool + ']');
    const card = (key) => page.locator('[data-board-key="' + key + '"] .board-card');
    const back = () => page.locator('.path-heading h1 button').first().click();
    const fit = () => page.locator('.board-fit').dispatchEvent('click');
    assert.deepEqual(await tray.locator('button').evaluateAll((bs) => bs.map((b) => b.dataset.tool)), tools);
    assert.equal(await page.getByRole('button', { name: 'Add', exact: true }).count(), 0);
    await page.evaluate(() => {
      window.plays = [];
      document.addEventListener('animationstart', (e) => {
        if (e.animationName === 'tool-stroke') plays.push(e.target.closest('[data-tool]')?.dataset.tool);
      });
    });
    // Section 2 of the owner's first try: resting on a tool never moves, scrolls, pans or resizes the board. Every
    // card's place on screen, the board's frame and its camera stay the same to the pixel.
    const places = () => page.evaluate(() => ({
      board: document.querySelector('.project-board').getBoundingClientRect().toJSON(),
      camera: document.querySelector('.board-plane').style.transform,
      cards: [...document.querySelectorAll('[data-board-key]')].map((e) => [e.dataset.boardKey, e.getBoundingClientRect().toJSON()]),
    }));
    await page.mouse.move(size.width - 4, size.height / 2);
    await waitPlaneSettled(page);
    const still = await places();
    for (const [i, tool] of tools.entries()) {
      await button(tool).hover();
      await page.getByRole('tooltip').locator('kbd').filter({ hasText: keys[i].toUpperCase() }).waitFor();
      assert.equal(
        await button(tool)
          .locator('svg[data-drawing=' + tool + ']')
          .count(),
        1,
      );
      await page.waitForFunction((t) => window.plays.includes(t), tool, { timeout: 0 });
      await finishMotion(page.getByRole('tooltip'));
      const result = await page.getByRole('tooltip').boundingBox();
      const key = await button(tool).boundingBox();
      const middle = key.y + key.height / 2;
      assert.ok(result.y <= middle && result.y + result.height >= middle, tool + ' example beside its key');
      assert.equal(await page.getByRole('tooltip').locator('p').count(), 0);
      assert.deepEqual(await places(), still, 'Resting on ' + tool + ' moved the board');
      assert.equal(await page.getByRole('tooltip').evaluate((el) => getComputedStyle(el).pointerEvents), 'none', tool + ' hint takes no pointer');
      assert.equal(await page.locator('.tool-rail .prism-large, .tool-rail .tool-figure').count(), 0, tool + ' shows no large example');
      assert.deepEqual(await page.evaluate((t) => plays.filter((p) => p === t), tool), [tool]);
      await button(tool).click();
      assert.equal(await board.getAttribute('data-active-tool'), tool);
      await board.focus();
      await page.keyboard.press('Escape');
      await page.keyboard.press(keys[i]);
      assert.equal(await board.getAttribute('data-active-tool'), tool);
      await page.keyboard.press('Escape');
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await button('flow').hover();
    await page.getByRole('tooltip').waitFor();
    assert.equal(await button('flow').evaluate((b) => b.getAnimations({ subtree: true }).length), 0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await button('note').click();
    await card(picker).click();
    const field = page.getByRole('textbox', { name: 'Note', exact: true });
    await field.fill('Warm the cup.');
    await field.press('Enter');
    await card(picker).locator('[data-kind=note] b').filter({hasText: /^1$/}).waitFor({ state: 'attached' });
    await fit();
    await board.focus();
    await page.keyboard.press('i');
    const choosing = page.waitForEvent('filechooser');
    await card(timer).click();
    await (await choosing).setFiles(path.join(__dirname, 'fixtures/tea-tin.svg'));
    // A picture pinned at a part opens at that picture on its canvas.
    await card(timer).locator('[data-kind=picture]').click();
    await page.locator('.selected .canvas-board-frame img').evaluate(img => img.decode());
    await back();
    await fit();
    await button('connection').click();
    await card(picker).click();
    await card(timer).click();
    await page.locator('[data-edge]').waitFor();
    await board.focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('p');
    const rect = await board.boundingBox();
    await page.mouse.move(rect.x + rect.width - 110, rect.y + 84);
    await page.mouse.down();
    await page.mouse.move(rect.x + rect.width - 64, rect.y + 112, { steps: 6 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Done drawing' }).click();
    await page.locator('.board-thing.drawing').waitFor();
    for (const [i, tool] of tools.slice(5, 10).entries()) {
      await board.focus();
      await page.keyboard.press(String(i + 1));
      await card(picker).click();
      if (tool !== 'decision') await page.getByRole('textbox', { name: tool === 'flow' ? 'Step name' : 'Name', exact: true }).fill('Tea ' + tool);
      await page
        .getByRole('textbox', { name: ({package:'Outcome',decision:'Decision',states:'State'})[tool] ?? 'Description', exact: true })
        .fill('Keep the ' + tool + ' with the picker.');
      await page.getByRole('button', { name: 'Keep', exact: true }).click();
      // Decision 9: the entry is written where it will stand, so its section stands while the entry is written.
      // Wait for the saved entry itself.
      await page
        .locator('.part-section[aria-label="' + ({look:'Screen drawings',flow:'Steps',states:'States',decision:'Decisions',package:'Packages'}[tool]) + '"]')
        .getByText(tool === 'decision' ? 'Keep the decision with the picker.' : 'Tea ' + tool, { exact: true })
        .waitFor();
      await back();
    }
    await button('challenge').click();
    const empty = await board.evaluate(port => {
      const r = port.getBoundingClientRect();
      for (let y = 16; y < r.height; y += 24) for (let x = r.width - 16; x > 0; x -= 24) {
        if (document.elementFromPoint(r.x + x, r.y + y) === port) return { x, y };
      }
      throw Error('No empty board ground is in view');
    });
    await board.click({ position: empty });
    await page
      .getByRole('group', { name: 'Part for Challenge' })
      .getByRole('button', { name: 'Tea picker' })
      .click();
    await page.getByRole('button',{name:'Challenge part',exact:true}).waitFor();
    assert.deepEqual(
      await page
        .locator('.part-tool-heading [data-drawing]')
        .evaluateAll((ns) => ns.map((n) => n.dataset.drawing)),
      ['challenge'],
    );
    assert.equal(await page.locator('.plan-views').count(), 0);
    assert.deepEqual((await page.evaluate(inspect)).nested, []);
    await back();
    await card(timer).dblclick();
    // “Same page”: a part with boards opens as its canvas; the tools of the part view stand in its List.
    await require('./part-list.cjs')(page);
    assert.deepEqual(
      await page
        .locator('.part-tool-heading [data-drawing]')
        .evaluateAll((ns) => ns.map((n) => n.dataset.drawing)),
      ['picture'],
    );
    await back();
    const before = await read();
    assert.equal(before.board.find((i) => i.pin?.body.kind === 'note').part, picker);
    assert.equal(before.board.find((i) => i.pin?.body.kind === 'line').pin.body.to, timer);
    for (const tool of tools.slice(5, 10)) {
      const body = before.items.find((i) => i.element.name === (tool === 'decision' ? 'Keep the decision with the picker.' : 'Tea ' + tool)).element.body;
      assert.equal(body.part ?? body.at, picker);
    }
    assert.deepEqual((await page.evaluate(inspect)).nested, []);
    await page.context().close();

    // Give the film the same two-part opening frame as the tooltip example.
    await core.rpc('plan.board_write', {
      ...args,
      if_rev: before.rev,
      put: [],
      remove: before.board.filter((i) => i.pin).map((i) => i.key),
    });
    const agentPage = await visit(record);
    await agentPage.locator('[data-part="' + picker + '"]').waitFor();
    assert.equal(await agentPage.locator('.tool-place').count(), 0);
    await agentPage.locator('.project-composer textarea').focus();
    await agentPage.evaluate(() => {
      window.focusBefore = document.activeElement;
      window.lights = [];
      document.addEventListener('animationstart', (event) => {
        const tool = event.target.closest('[data-tool]')?.dataset.tool;
        if (tool && event.animationName === 'arrived') lights.push(tool);
      });
    });
    const arrivedMs = await duration(agentPage, '--t-arrived');
    const waitArrivedClear = async (tool) => {
      const res = await agentPage.evaluate(async (sel) => {
        const t0 = performance.now();
        const el = document.querySelector(sel);
        if (!el) return { ran: false, measuredMs: 0 };
        const anims = el.getAnimations({ subtree: true }).filter((a) => a.animationName === 'arrived');
        if (!anims.length) return { ran: false, measuredMs: 0 };
        await Promise.allSettled(anims.map((a) => a.finished));
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return { ran: true, measuredMs: performance.now() - t0 };
      }, '[data-tool="' + tool + '"] [data-sign=arrived]');
      if (res.ran) recordTiming({ check: 'tools', engine: engineName, movement: tool + ' arrival light finishes', states: [{ state: 'arrived', t: 0 }, { state: 'settled', t: res.measuredMs }], measuredMs: res.measuredMs, declaredMs: arrivedMs, formula: '--t-arrived' });
    };
    const action = async (tool, at, args) => {
      cli(...args);
      const place = agentPage.locator('[data-board-key="' + at + '"] > .tool-place');
      await place.waitFor();
      await agentPage.locator('[data-tool="' + tool + '"] [data-sign=arrived]').waitFor();
      // “Realignment”, decision 11: an outside agent's write is credited by name, and it holds at once.
      assert.match(await place.textContent(), /codex/i);
      assert.ok(await agentPage.evaluate(() => document.activeElement === focusBefore));
      await waitArrivedClear(tool);
      assert.equal(await place.count(), 1, 'The label remains after the light ends');
    };
    await action('flow', picker, ['--as', 'codex', 'step', 'Read the steep time', '--at', picker]);
    await action('decision', timer, ['--as', 'codex', 'decide', '--at', timer, 'The timer rings once.', '--because', '.align52/project/parts.md:1']);
    await action('connection', picker, ['--as', 'codex', 'join', picker, timer, '--as', 'leads-to', '--says', 'starts']);
    // The card counts an agent's pin and carries the agent's light.
    const pinned = cli('--as', 'codex', 'pin', 'Serve hot.', '--at', picker, '--says', 'Serve hot.').trim();
    assert.ok((await read()).board.some(i => i.key === pinned && i.part === picker && i.pin.says === 'Serve hot.'));
    await agentPage.locator('[data-board-key="' + picker + '"] [data-kind=note] b').filter({hasText: /^1$/}).waitFor({ state: 'attached' });
    await agentPage.locator('[data-board-key="' + picker + '"] > .tool-place').waitFor();
    await agentPage.locator('[data-tool=note] [data-sign=arrived]').waitFor();
    await waitArrivedClear('note');
    const picture = cli(
      '--as',
      'codex',
      'pin',
      path.join(__dirname, 'fixtures/tea-tin.svg'),
      '--at',
      timer,
      '--says',
      'Sencha tea tin.',
    ).trim();
    await agentPage.locator('[data-board-key="' + timer + '"] > .tool-place').getByText(/pinned a picture/).waitFor();
    await agentPage.locator('[data-tool=picture] [data-sign=arrived]').waitFor();
    // Opening the part unmounts this tray. Its sign can be visible one frame before animationstart is delivered.
    await agentPage.waitForFunction(() => window.lights.includes('picture'), undefined, { timeout: 0 });
    await agentPage.evaluate(([project, key]) => __board.showOnBoard(project, key), [id, picture]);
    await agentPage.locator('.selected[data-board-key="' + picture + '"] img').evaluate(img => img.decode());
    await agentPage.locator('.path-up').click();
    await waitArrivedClear('picture');
    // Decision 4: a question is plan content written by a verb that returns at once; nothing waits for an answer.
    cli('--as', 'codex', 'question', '--at', timer, 'When should the timer ring?');
    const asked = agentPage.locator('[data-board-key="' + timer + '"] > .tool-place');
    await asked.getByText(/wrote a question/).waitFor();
    await agentPage.locator('[data-tool=note] [data-sign=arrived]').waitFor();
    await waitArrivedClear('note');
    assert.deepEqual(await agentPage.evaluate(() => lights), [
      'flow',
      'decision',
      'connection',
      'note',
      'picture',
      'note',
    ]);
    assert.deepEqual(agentPage.errors, []);
    await agentPage.locator('.board-fit').dispatchEvent('click');
    assert.equal(await agentPage.locator('.tool-place').count(), 0);
    await finishVideo(agentPage, 'tray-agent');
    const fresh = await visit();
    await fresh.locator('[data-tool=flow]').click();
    await fresh.locator('.project-board').click({ position: empty });
    await fresh.getByRole('button', { name: 'New part', exact: true }).click();
    const saveForm = async (name, sentence) => {
      await fresh.getByRole('textbox', { name: name === 'Return tin' ? 'Step name' : 'Name', exact: true }).fill(name);
      await fresh.getByRole('textbox', { name: name === 'Empty shelf' ? 'State' : 'Description', exact: true }).fill(sentence);
      await fresh.getByRole('button', { name: 'Keep', exact: true }).click();
    };
    await saveForm('Tea shelf', 'Keep the tea tins in order.');
    // Decision 9: the step opens where it will stand, in the part's Flow section, not in a form elsewhere.
    await fresh.getByRole('form', { name: 'New step', exact: true }).waitFor();
    await saveForm('Return tin', 'Put the tin back on the shelf.');
    await fresh.locator('.part-section[aria-label="Steps"]').getByText('Return tin').waitFor();
    const partTray = fresh.getByRole('toolbar', { name: 'Part tools' });
    await partTray.locator('[data-tool=flow]').focus();
    await fresh.keyboard.press('2');
    await fresh.getByRole('form', { name: 'New state', exact: true }).waitFor();
    await saveForm('Empty shelf', 'Show the empty shelf.');
    await fresh
      .locator('.part-section[aria-label="States"]')
      .getByText('Empty shelf', { exact: true })
      .waitFor();
    // A press that follows the pointer's arrival at once still reaches the key while its drawing starts to play.
    await partTray.locator('[data-tool=challenge]').click();
    await fresh.getByRole('button',{name:'Challenge part',exact:true}).waitFor();
    await fresh.context().close();
    await shapesRoundTrip(visit, read, cli, folder);
    console.log(
      'Eleven click and shortcut pairs, eleven single plays, still motion, board writes, part sections, new part and step, challenge targeting and six CLI arrivals passed.',
    );
  } finally {
    await browser.close();
    await server.close();
    await core.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
