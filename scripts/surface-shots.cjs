// “The surface in the app's own hand”: the pictures use a disposable Git project,
// an isolated fixture worker and the built pages on a real device connection.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { chromium, webkit } = require('playwright');
const { planService } = require('./project-surface-check.cjs');
const { serve, open, scene } = require('./motion-pages.cjs');
const { connectPage } = require('./rebuild-loop.cjs');

const captureEnd = require('./surface-end.cjs');
const root = path.resolve(__dirname, '..');
const id = '01930000-0000-7000-8000-000000000011';
const size = { width: 1200, height: 760 };
const dest = process.argv[2];
assert.ok(dest, 'Choose a folder for the screen pictures');

function worker() {
  if (process.argv.at(-1).startsWith('print:')) return console.log(process.argv.at(-1).slice(6));
  const cli = process.argv[process.argv.indexOf('--hook') + 1];
  const send = (args, data) => require('node:child_process').execFileSync(cli, args, { input: JSON.stringify(data) });
  const event = (kind, more = {}) => send(['hook', 'fixture'], { id: kind, kind, ...more });
  event('ready');
  event('turn_started');
  require('node:fs').writeFileSync('contract.txt', 'Each project has its plan.\n');
  send(['package', 'report'], {
    built: ['The contract names the plan files and their calls.'],
    learned: ['The terminal and the plan share one project.'],
    turned: [{ text: 'The drawing stays beside its terminal.' }],
    waits: [],
    matches_picture: true,
  });
  event('turn_finished', { answer: 'The contract names the plan files and their calls.' });
}
async function main() {
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tasktap-surface-')));
  const folder = path.join(temp, 'Tasktap'),
    programs = path.join(temp, 'bin');
  const plan = path.join(folder, '.tasktap/project');
  const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(temp, 'gitconfig') };
  fs.writeFileSync(env.GIT_CONFIG_GLOBAL, '[user]\n name = Surface Check\n email = check@example.invalid\n');
  fs.mkdirSync(programs);
  fs.writeFileSync(path.join(programs, 'fixture-agent'), '#!' + process.execPath + '\n(' + worker.toString() + ')();', {
    mode: 0o755,
  });
  fs.cpSync(path.join(root, '.tasktap/project'), plan, { recursive: true });
  for (const f of [
    'ui/src/tokens.css',
    'site/app/shots/story-place.webp',
    'site/app/shots/story-result.webp',
    'site/app/shots/chrome-mark.webp',
  ]) {
    fs.mkdirSync(path.dirname(path.join(folder, f)), { recursive: true });
    fs.copyFileSync(path.join(root, f), path.join(folder, f));
  }
  const pkg = path.join(plan, 'packages/the-contract.md');
  fs.writeFileSync(
    pkg,
    fs
      .readFileSync(pkg, 'utf8')
      .replace('State: draft', 'State: ready')
      .replace('At: part/core', 'At: part/project-surface'),
  );
  fs.writeFileSync(path.join(folder, 'surface.ts'), 'export const panel = "tab";\n');
  const git = (...args) => execFileSync('git', args, { cwd: folder, env, stdio: 'pipe' });
  git('init', '-q');
  git('add', '.');
  git('commit', '-qm', 'Open the project');
  fs.mkdirSync(dest, { recursive: true });
  const core = await planService(temp, programs, env),
    server = await serve(process.env.TASKTAP_SURFACE_DIST || path.join(root, 'ui/dist'));
  const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
  let page;
  const shot = async (name, subject = page) => {
    await subject.locator('.project-page [aria-label="Reading picture"]:visible').first().waitFor({state: 'hidden'});
    await subject.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
    });
    await subject.screenshot({ path: path.join(dest, name + '.png'), scale: 'css', animations: 'disabled' });
    console.log(name);
  };
  try {
    await core.rpc('agents.detect', {agents: ['fixture'], unchecked: false});
    await core.rpc('project.add', { id, folder });
    const read = () => core.rpc('plan.read', { project_id: id });
    const part = 'part/project-surface';
    for (const [key, name, text, body] of [
      ['states/project-surface/waiting', 'Waiting', 'The session has a drawing to review.', { kind: 'state', part }],
      ['states/project-surface/agreed', 'Agreed', 'The worker can build to the drawing.', { kind: 'state', part }],
      [
        'look/drawing',
        'Drawing colours',
        'Each component keeps its colour through the draw-back.',
        { kind: 'look', at: part, tokens: null },
      ],
      [
        'decided/keyboard',
        'The terminal keeps the keyboard',
        'A posted drawing leaves the terminal ready for the next command.',
        { kind: 'decision', at: part },
      ],
    ])
      await core.rpc('plan.change', {
        project_id: id,
        if_rev: (await read()).rev,
        edit: { kind: 'write', after: null, element: { key, name, text, body, pictures: [] } },
      });
    await core.rpc('registry.map', { project_id: id, code: { kind: 'file', path: 'surface.ts' }, at: part });
    const element = (await read()).items.find((i) => i.element.key === part).element;
    element.pictures = [
      {
        file: '.tasktap/project/scratch/agreement.svg',
        sentence: 'The agent draws, the person points and the worker checks the result.',
      },
    ];
    await core.rpc('plan.change', {
      project_id: id,
      if_rev: (await read()).rev,
      edit: { kind: 'write', after: null, element },
    });
    await core.rpc('plan.agree', { project_id: id, if_rev: (await read()).rev, at: part });
    await core.rpc('thought.capture', {
      id: '01930000-0000-7000-8000-000000000114',
      source: 'typed',
      text: 'Compare the two drawings.',
      strokes: [],
      mode: 'note',
    });
    page = await browser.newPage({ viewport: size });
    page.setDefaultTimeout(12000);
    await connectPage(page, core, server.url);
    const btn = (name, within = page) => within.getByRole('button', { name, exact: true });
    await page.locator('[data-workspace="' + id + '"] .name').click();
    await page.locator('[data-part="' + part + '"]').waitFor();
    const scroller = page.locator('.project-page');
    await captureEnd(page, dest, 'project', scroller.locator('button:visible').last());
    await shot('project');
    await page.locator('[data-part="' + part + '"]').click();
    for (const name of ['Flow', 'States', 'Looks', 'Decisions', 'Packages']) {
      await btn(name).click();
      if (name === 'Flow') {
        const art = scroller.locator('figure[data-picture=".tasktap/project/scratch/agreement.svg"]');
        await art.locator('img').waitFor();
        assert.equal(await art.count(), 1);
        const step = scroller.locator('.step-card').first();
        assert.equal(await step.locator('button .step-copy > span').count(), 1);
      }
      if (name === 'Looks') await scroller.locator('figure img').first().evaluate(image => image.decode());
      await shot('part-' + name.toLowerCase());
      if (name === 'Flow') await captureEnd(page, dest, 'part-flow', scroller.locator('button:visible').last());
    }
    await page.getByRole('button', {name: 'Build agent'}).waitFor();
    await shot('package');
    await page.locator('.package-detail .plan-line').first().click();
    await btn('Change', page.locator('.package-detail')).click();
    await page.locator('.plan-editor').waitFor();
    await shot('package-editor');
    await captureEnd(page, dest, 'package-editor', scroller.locator('.plan-editor .plan-actions'));
    await btn('Cancel').click();
    await btn('Decisions', page.locator('.plan-views')).click();
    await btn('Show code').click();
    await btn('surface.ts').click();
    await page.locator('.registry-source pre').waitFor();
    await shot('registry');
    fs.writeFileSync(path.join(folder, 'surface.ts'), 'export const panel = "split";\n');
    await core.rpc('own_model.set', { address: 'http://127.0.0.1:1/v1', model: 'fixture', key: null });
    await btn('Reconcile').waitFor();
    await btn('Reconcile').scrollIntoViewIfNeeded();
    if ((await btn('Reconcile').getAttribute('aria-haspopup')) === 'menu') {
      await btn('Reconcile').click();
      await shot('reconcile');
      await page.keyboard.press('Escape');
    } else await shot('reconcile');
    await core.rpc('package.build', {
      project_id: id,
      package: 'package/the-contract',
      agent: 'fixture',
      attempt: '01930000-0000-7000-8000-000000000113',
    });
    await page.waitForFunction(() => [...__ws.records.thoughts.values()].some((t) => t.status === 'done'));
    await page.getByRole('tab', { name: 'Project', exact: true }).click();
    if (await page.locator('[data-part="' + part + '"]').count()) await page.locator('[data-part="' + part + '"]').click();
    await btn('Packages').click();
    await page.getByRole('region', { name: 'Package result' }).waitFor();
    await page.locator('.package-compare').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.locator('.package-picture img').waitFor();
    await shot('result');
    for (const at of ['behaviour', 'models', 'projects']) {
      await page.evaluate((at) => __ws.open({ kind: 'settings', at }), at);
      await page.locator('.set-pane .set').first().waitFor();
      await page.waitForTimeout(240);
      await shot('settings-' + at);
      await page.keyboard.press('Escape');
    }
    await page.locator('.row.home').click();
    await page.getByRole('region', { name: 'Numbers' }).waitFor();
    await shot('home');
    if (!process.env.TASKTAP_SURFACE_DIST) {
      await page.locator('.home-need').filter({ hasText: 'The contract' }).click();
      const result = page.getByRole('tabpanel', { name: 'Result', exact: true });
      await result.getByRole('region', { name: 'Package result' }).waitFor();
      await result.locator('.package-picture img').evaluate(img => img.decode());
      await shot('result');
      await result.getByRole('button', { name: 'Changes', exact: true }).click();
      await result.locator('.files').waitFor();
      assert.equal(await page.getByRole('dialog').count(), 0);
    }
    // The notch's native geometry and pointer events come from its host.
    const records = scene('busy');
    records.projects = [...records.projects, ...(await page.evaluate(() => [...__ws.records.projects.values()]))];
    records.homeNeeds = { [id]: await core.rpc('home.needs', { project_id: id }).then((v) => v.needs) };
    const notch = await open(browser, {
      label: 'notch',
      records,
      url: server.url,
      viewport: size,
      dpr: 1,
      projectFixture: await core.connect(),
    });
    await notch.evaluate(() => {
      __fake.emit({
        do: 'geometry',
        width: 185,
        height: 32,
        cutout: true,
        compact: false,
        surfaceWidth: 432,
        surfaceOffset: 0,
        span: 560,
        pixel: 1,
        corner: 10,
        offset: 0,
        available: 700,
        collapsed: false,
      });
      __fake.emit({ do: 'answer' });
    });
    await notch.getByRole('button', { name: /Needs you \(/ }).click();
    await notch.locator('.notch-needs').waitFor();
    await notch.locator('.notch-needs .row').first().waitFor();
    await notch.waitForTimeout(1100); // Let the host's opening transition reveal the content.
    await shot('notch-needs', notch);
  } catch (e) {
    if (page) console.error((await page.locator('body').innerText()).slice(-2500));
    throw e;
  } finally {
    await browser.close();
    await core.close();
    await server.close();
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
