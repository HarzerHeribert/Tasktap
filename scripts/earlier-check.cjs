// Check the rebuilt window on both current and earlier cores during an update.
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { serve, open, scene } = require('./motion-pages.cjs');

const failures = [];
const expect = (ok, what) => (console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`), ok || failures.push(what));
const NEWER = ['plan.read', 'settings.project', 'settings.sentences', 'settings.models','models.agents','route.guess', 'route.preview', 'placings.count', 'placings.clear', 'chatgpt.sign_in', 'chatgpt.sign_out', 'own_model.set', 'own_model.remove', 'own_model.list'];

/** Opens the workspace on the normal scene, on a core of 2.0.0 (`earlier`) or of this build. */
async function at(browser, url, earlier) {
  const page = await open(browser, { label: 'workspace', records: scene('normal'), url, dpr: 1, earlier });
  await page.waitForFunction(() => window.__ws?.ui.ready, null, { timeout: 15000 });
  return page;
}
const asked = (page) => page.evaluate((newer) => window.__fake.calls.filter((c) => newer.includes(c)), NEWER);
const said = (page) => page.evaluate(() => [...document.querySelectorAll('.err, .error, [role=alert]')].map((e) => e.textContent.trim()).filter(Boolean));
const settings = (page, at) => page.evaluate((s) => ((window.__ws.ui.sheet = { kind: 'settings', at: s }), window.__motion.redraw()), at).then(() => page.waitForTimeout(400));
const text = (page) => page.evaluate(() => document.querySelector('.settings')?.textContent ?? '');

async function run(browser, url, earlier) {
  const of = earlier ? '2.0.0' : 'this build';
  const page = await at(browser, url, earlier);
  if (earlier) {
    // The delayed loading sign belongs only to a read the connected core can make.
    await page.waitForTimeout(1200);
    expect(!(await page.getByLabel('Reading usage').count()), 'Startup leaves agent usage in Settings');
  }
  await page.getByRole('button',{name:'For later'}).click();
  await page.locator('.bar .newt').click();
  await page.locator('#capture-input').fill('fix the flaky export');
  await page.waitForTimeout(350);
  expect(!(await asked(page)).includes('route.preview'), `${of}: typing never requests model placing`);
  await settings(page, 'behaviour');
  const behaviour = await page.getByRole('tab', { name: /Behaviour/ }).count();
  const loaded = (await asked(page)).includes('settings.sentences');
  expect(earlier ? !behaviour && !loaded : behaviour && loaded, `${of}: Behaviour follows the calls the core offers`);
  await settings(page, 'projects');
  expect((await asked(page)).includes('settings.project') === !earlier, `${of}: per-project options follow the core's capabilities`);
  await settings(page, 'models');
  expect(await page.locator('#set-tab-placing').count() === 0, `${of}: Placing is gone`);
  expect((await text(page)).includes('The helper runs on') === !earlier, `${of}: models match the core's capabilities`);
  // Settings › Agents: Claude Code's details, its start command only where the core names its program.
  await settings(page, 'agents');
  await page.click('.line.ag[data-agent="claude"] .chev');
  await page.waitForTimeout(200);
  const start = (await text(page)).includes('Start command');
  expect(earlier ? !start : start, `${of}: Claude Code's details ${start ? 'have' : 'have no'} start command`);
  const all = await asked(page), shown = await said(page);
  if (earlier) expect(!all.length, `2.0.0: nothing it does not answer was asked of it (${all.join(', ') || 'none'})`);
  expect(!shown.length, `${of}: no error shown (${shown.join(' | ') || 'none'})`);
  expect(!page.errors.length, `${of}: no page error (${page.errors.join(' | ') || 'none'})`);
  await page.context().close();
}

async function main(dist) {
  const server = await serve(dist);
  const browser = await engine.launch();
  try {
    await run(browser, server.url, true);
    await run(browser, server.url, false);
    const records = scene('normal');
    records.wholeBehaviour = true;
    const page = await open(browser, {label:'workspace',records,url:server.url,dpr:1});
    await settings(page,'behaviour');
    const toggle = page.getByRole('switch').first();
    await toggle.waitFor();
    const enabled = await toggle.getAttribute('aria-checked') === 'true';
    await toggle.click();
    await page.waitForFunction(before => window.__fake.records.behaviour?.sentences[0].enabled === !before, enabled);
    expect(await page.evaluate(() => window.__fake.calls.includes('settings.sentences')),
      'A sentence toggle uses the sentence-only call');
    await page.context().close();
  } finally {
    await browser.close();
    await server.close();
  }
  console.log(failures.length ? `\n${failures.length} failed` : '\nall passed');
  process.exit(failures.length ? 1 : 0);
}

const flag = process.argv.indexOf('--dist');
main(path.resolve(flag > 0 ? process.argv[flag + 1] : path.join(__dirname, '../ui/dist'))).catch((e) => (console.error(e), process.exit(1)));
