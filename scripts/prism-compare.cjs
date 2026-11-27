// “Package 30. Prism, the picked hand”, Done when. Put the app beside its source page, docs/design/prism-hand.html:
// the tray at 24 px, a tool's example and large drawing, the signs, the stage marks and the stage line, in Chromium
// and in WebKit. Writes output/rebuild/prism/compare-<engine>-<n>.png. Run after `npm run build` in ui.
//   node scripts/prism-compare.cjs [chromium|webkit]
const fs = require('node:fs'),
  path = require('node:path');
const pw = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { specimen } = require('./craft-motion.cjs');
const root = path.resolve(__dirname, '..'),
  out = path.join(root, 'output/rebuild/prism'),
  source = 'file://' + path.join(root, 'docs/design/prism-hand.html');
const shot = async (locator, opt) => (await locator.screenshot(opt)).toString('base64');
const img = (b, zoom = 1) =>
  `<img src="data:image/png;base64,${b}" style="display:block;zoom:${zoom};${zoom > 1 ? 'image-rendering:pixelated' : ''}">`;
const pair = (title, app, page, zoom) =>
  `<section><h2>${title}</h2><div><figure><figcaption>App</figcaption>${img(app, zoom)}</figure><figure><figcaption>Page</figcaption>${img(page, zoom)}</figure></div></section>`;
async function run(name) {
  const browser = await pw[name].launch(),
    server = await serve(path.join(root, 'ui/dist')),
    example = await specimen(),
    sheets = [];
  try {
    // The page, with motion still, so both sides rest on their last frame.
    const still = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const page = await still.newPage();
    await page.goto(source);
    await page.waitForTimeout(400);
    const pageTool = async (tool) => {
      await page.locator('#tray1 [data-tool=' + tool + ']').hover();
      await page.waitForTimeout(80);
      return { ex: await shot(page.locator('#ex')), big: await shot(page.locator('.big[data-tool=' + tool + '] .stack')) };
    };
    // The app: the board with its tray, at rest.
    const app = await visit(browser, server.url, 'board', 'many');
    await app.emulateMedia({ reducedMotion: 'reduce' });
    await app.locator('.tool-tray').waitFor();
    await app.waitForTimeout(300);
    const tray = [await shot(app.locator('.tool-tray')), await shot(page.locator('#tray1'))];
    let one = pair('Tray at 24 px', ...tray) + pair('Tray, three times enlarged', ...tray, 3);
    for (const tool of ['flow', 'states', 'decision', 'challenge', 'select', 'picture']) {
      await app.mouse.move(700, 500);
      await app.locator('.tool-tray [data-tool=' + tool + ']').hover();
      await app.getByRole('tooltip').waitFor();
      await app.waitForTimeout(120);
      const p = await pageTool(tool);
      one += pair('Example: ' + tool, await shot(app.getByRole('tooltip')), p.ex);
    }
    sheets.push(one);
    // Stage line and stage marks: the app's board head and List beside the page's stage section.
    await app.mouse.move(700, 500);
    let two = pair('Stage line', await shot(app.locator('.stage-line')), await shot(page.locator('#proj')));
    two += pair('Board with stage marks', await shot(app.locator('.project-board')), await shot(page.locator('#bd')));
    const list = await visit(browser, server.url, 'list', 'many');
    await list.emulateMedia({ reducedMotion: 'reduce' });
    await list.locator('.part-list').waitFor();
    two += pair('List with stage marks', await shot(list.locator('.part-list')), await shot(page.locator('#parts')));
    const marks = await list.locator('.part-list .part-stage').first().boundingBox();
    two += pair('A stage mark, four times enlarged', await shot(list.locator('.part-list .stage-mark').nth(1)), await shot(page.locator('#parts .stg').nth(3)), 4);
    sheets.push(two);
    // The signs: the app's parts in the craft specimen beside the page's table.
    const sample = await still.newPage();
    await sample.goto(example.url);
    await sample.waitForFunction(() => window.craft);
    let three = '';
    const rows = { working: 'work', loading: 'load', arrived: 'arrive', 'needs-you': 'asks', failed: 'fail', refused: 'refuse', done: 'done' };
    for (const [sign, row] of Object.entries(rows)) {
      await sample.evaluate((n) => craft(n), sign);
      await sample.waitForTimeout(sign === 'loading' ? 1200 : 120);
      three += pair('Sign: ' + sign, await shot(sample.locator('main')), await shot(page.locator('.sr[data-s=' + row + '] .smp')));
    }
    await sample.evaluate(() => craft('stages'));
    three += pair('Stage line and mark in the specimen', await shot(sample.locator('main')), await shot(page.locator('#proj')));
    sheets.push(three);
    const board = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    for (const [i, html] of sheets.entries()) {
      await board.setContent(
        '<body style="margin:0;background:#0a0a0b;color:#a3a4aa;font:12px system-ui"><div id="g" style="display:inline-block;padding:16px">' +
          '<style>h2{font:600 12px system-ui;color:#f2f2f3;margin:18px 0 6px}section>div{display:flex;gap:24px;align-items:flex-start}figure{margin:0}figcaption{margin-bottom:4px}</style>' +
          html +
          '</div></body>',
      );
      await board.waitForTimeout(150);
      const file = path.join(out, 'compare-' + name + '-' + (i + 1) + '.png');
      await board.locator('#g').screenshot({ path: file });
      console.log(path.relative(root, file));
    }
  } finally {
    await browser.close();
    await server.close();
    await example.close();
  }
}
fs.mkdirSync(out, { recursive: true });
(async () => {
  for (const name of process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'webkit']) await run(name);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
