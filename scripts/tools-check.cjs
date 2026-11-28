// “Tools”. Exercise the actual window against a disposable core. Outside
// commands run in that project with a temporary home and no session token.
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

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tasktap-tools-'));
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
        if (path.dirname(args.path) !== path.join(folder, '.tasktap/project/board/files')) return null;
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
      await core.rpc('plan.change', { ...args, edit: { kind: 'write', element, after: null } });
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
      await drop.mouse.up();
      await drop.waitForFunction(() => document.querySelector('[data-board-key="part/timer"] .board-card').getAnimations()
        .some(a => a.effect.getTiming().duration === 560));
      await drop.waitForTimeout(1300);
      await finishVideo(drop, 'prism-drop');
    }
    const page = await visit();
    page.setDefaultTimeout(6000);
    const board = page.locator('.project-board');
    const tray = page.getByRole('toolbar', { name: 'Board tools' });
    const button = (tool) => tray.locator('[data-tool=' + tool + ']');
    const card = (key) => page.locator('[data-board-key="' + key + '"] .board-card');
    const back = () => page.locator('.path-heading h1 button').first().click();
    const fit = () => page.getByRole('button', { name: 'Fit board' }).click();
    assert.deepEqual(await tray.locator('button').evaluateAll((bs) => bs.map((b) => b.dataset.tool)), tools);
    assert.equal(await page.getByRole('button', { name: 'Add', exact: true }).count(), 0);
    await page.evaluate(() => {
      window.plays = [];
      document.addEventListener('animationstart', (e) => {
        if (e.animationName === 'tool-stroke') plays.push(e.target.closest('[data-tool]')?.dataset.tool);
      });
    });
    for (const [i, tool] of tools.entries()) {
      await button(tool).hover();
      await page.getByRole('tooltip').locator('kbd').filter({ hasText: keys[i].toUpperCase() }).waitFor();
      assert.equal(
        await button(tool)
          .locator('svg[data-drawing=' + tool + ']')
          .count(),
        1,
      );
      await page.waitForTimeout(260);
      const result = await page.getByRole('tooltip').boundingBox();
      const key = await button(tool).boundingBox();
      const middle = key.y + key.height / 2;
      assert.ok(result.y <= middle && result.y + result.height >= middle, tool + ' example beside its key');
      assert.equal(await page.getByRole('tooltip').locator('p').count(), 0);
      const paper = await board.boundingBox();
      assert.ok(result.x + result.width <= paper.x, tool + ' example clears the board');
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
    await page.getByText('Warm the cup.', { exact: true }).waitFor();
    await fit();
    await board.focus();
    await page.keyboard.press('i');
    const choosing = page.waitForEvent('filechooser');
    await card(timer).click();
    await (await choosing).setFiles(path.join(__dirname, 'fixtures/tea-tin.svg'));
    await page.locator('.board-thing.picture[data-owned-by="' + timer + '"]').waitFor();
    await page.locator('.board-thing.picture img').evaluate((img) => img.decode());
    await fit();
    await button('connection').click();
    await card(picker).click();
    await card(timer).click();
    await page.locator('[data-edge]').waitFor();
    await board.focus();
    await page.keyboard.press('Escape');
    const empty = { x: 24, y: 24 };
    await page.keyboard.press('p');
    const rect = await board.boundingBox();
    await page.mouse.move(rect.x + 24, rect.y + 84);
    await page.mouse.down();
    await page.mouse.move(rect.x + 70, rect.y + 112, { steps: 6 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Done drawing' }).click();
    await page.locator('.board-thing.drawing').waitFor();
    for (const [i, tool] of tools.slice(5, 10).entries()) {
      await board.focus();
      await page.keyboard.press(String(i + 1));
      await card(picker).click();
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Tea ' + tool);
      await page
        .getByRole('textbox', { name: tool === 'package' ? 'Outcome' : 'Sentence', exact: true })
        .fill('Keep the ' + tool + ' with the picker.');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page
        .locator('.part-section[aria-label="' + (tool === 'look' ? 'Screen drawings' : tool[0].toUpperCase() + tool.slice(1)) + '"]')
        .waitFor();
      await back();
    }
    await button('challenge').click();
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
      const body = before.items.find((i) => i.element.name === 'Tea ' + tool).element.body;
      assert.equal(body.part ?? body.at, picker);
    }
    assert.deepEqual((await page.evaluate(inspect)).nested, []);
    await page.context().close();

    // Give the film the same two-part opening frame as the tooltip example.
    await core.rpc('plan.board_edit', {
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
    const action = async (tool, at, args) => {
      cli(...args);
      const place = agentPage.locator('[data-board-key="' + at + '"] > .tool-place');
      await place.waitFor();
      await agentPage.locator('[data-tool="' + tool + '"] [data-sign=arrived]').waitFor();
      assert.match(await place.textContent(), /External agent/);
      assert.ok(await agentPage.evaluate(() => document.activeElement === focusBefore));
      await agentPage.waitForTimeout(1750);
      assert.equal(await place.count(), 1, 'The label remains after the light ends');
    };
    await action('flow', picker, ['propose', 'step', 'Read the steep time', '--at', picker]);
    await action('decision', timer, ['note', '--at', timer, 'The timer rings once.']);
    await action('connection', picker, ['join', picker, timer, '--as', 'leads-to', '--says', 'starts']);
    const pinned = cli('pin', 'Serve hot.', '--at', picker, '--says', 'Serve hot.').trim();
    await agentPage.locator('[data-board-key="' + pinned + '"] > .tool-place').waitFor();
    await agentPage.locator('[data-tool=note] [data-sign=arrived]').waitFor();
    await agentPage.waitForTimeout(1750);
    const picture = cli(
      'pin',
      path.join(__dirname, 'fixtures/tea-tin.svg'),
      '--at',
      timer,
      '--says',
      'Sencha tea tin.',
    ).trim();
    await agentPage.locator('[data-board-key="' + picture + '"] > .tool-place').waitFor();
    await agentPage.locator('[data-tool=picture] [data-sign=arrived]').waitFor();
    await agentPage.locator('[data-board-key="' + picture + '"] img').evaluate((img) => img.decode());
    await agentPage.waitForTimeout(1750);
    const waiting = exec(core.exe, ['project', 'ask', '--at', timer, 'When should the timer ring?'], {
      ...cliOptions,
      timeout: 15000,
    }).catch((error) => ({ error }));
    const asked = agentPage.locator('[data-board-key="' + timer + '"] > .tool-place');
    await asked.getByText('External agent asked a question', { exact: true }).waitFor({ timeout: 6000 });
    await agentPage.locator('[data-tool=note] [data-sign=arrived]').waitFor();
    await agentPage.waitForTimeout(1750);
    const withQuestion = await read();
    const question = withQuestion.items.find((i) => i.element.name === 'When should the timer ring?').element;
    await core.rpc('plan.change', {
      ...args,
      if_rev: withQuestion.rev,
      edit: { kind: 'write', element: { ...question, text: 'After three minutes.' }, after: null },
    });
    const reply = await waiting;
    if (reply.error) throw reply.error;
    assert.match(reply.stdout, /After three minutes/);
    assert.deepEqual(await agentPage.evaluate(() => lights), [
      'flow',
      'decision',
      'connection',
      'note',
      'picture',
      'note',
    ]);
    assert.deepEqual(agentPage.errors, []);
    await agentPage.getByRole('button', { name: 'Fit board' }).click();
    assert.equal(await agentPage.locator('.tool-place').count(), 0);
    await finishVideo(agentPage, 'tray-agent');
    const fresh = await visit();
    await fresh.locator('[data-tool=flow]').click();
    await fresh.locator('.project-board').click({ position: empty });
    await fresh.getByRole('button', { name: 'New part', exact: true }).click();
    const saveForm = async (name, sentence) => {
      await fresh.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
      await fresh.getByRole('textbox', { name: 'Sentence', exact: true }).fill(sentence);
      await fresh.getByRole('button', { name: 'Save', exact: true }).click({ timeout: 6000 });
    };
    await saveForm('Tea shelf', 'Keep the tea tins in order.');
    await fresh.getByRole('heading', { name: 'Add step', exact: true }).waitFor({ timeout: 6000 });
    await saveForm('Return tin', 'Put the tin back on the shelf.');
    await fresh.locator('.part-section[aria-label="Flow"]').getByText('Return tin').waitFor();
    const partTray = fresh.getByRole('toolbar', { name: 'Part tools' });
    await partTray.locator('[data-tool=flow]').focus();
    await fresh.keyboard.press('2');
    await fresh.getByRole('heading', { name: 'Add state', exact: true }).waitFor();
    await saveForm('Empty shelf', 'Show the empty shelf.');
    await fresh
      .locator('.part-section[aria-label="States"]')
      .getByText('Empty shelf', { exact: true })
      .waitFor();
    await partTray.locator('[data-tool=challenge]').click();
    await fresh.getByRole('button',{name:'Challenge part',exact:true}).waitFor();
    await fresh.context().close();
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
