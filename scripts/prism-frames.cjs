// “Package 30. Prism, the picked hand”, Done when. Every tool's play in the app, frozen at eight moments by the
// animation clock: the 24 px key in the tray and the large drawing in its example. Writes
// output/rebuild/prism/frames-<engine>-<n>.png. Run after `npm run build` in ui.
//   node scripts/prism-frames.cjs [chromium|webkit]
const fs = require('node:fs'),
  path = require('node:path');
const pw = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const root = path.resolve(__dirname, '..'),
  out = path.join(root, 'output/rebuild/prism'),
  times = [60, 250, 450, 650, 850, 1050, 1250, 1500];
async function run(name) {
  const browser = await pw[name].launch(),
    server = await serve(path.join(root, 'ui/dist'));
  try {
    const app = await visit(browser, server.url, 'board', 'many');
    await app.locator('.tool-tray').waitFor();
    await app.waitForTimeout(600);
    // The picture fixtures rest with effects still; the plays need them on.
    console.log('effects were', await app.evaluate(() => { const was = document.documentElement.dataset.effects; document.documentElement.dataset.effects = 'full'; return was; }));
    const tools = await app.locator('.tool-tray button').evaluateAll((b) => b.map((x) => x.dataset.tool)),
      rows = [];
    for (const tool of tools) {
      await app.mouse.move(700, 500);
      await app.waitForTimeout(200);
      await app.locator('.tool-tray [data-tool=' + tool + ']').hover();
      await app.getByRole('tooltip').waitFor();
      const cells = [];
      for (const t of times) {
        await app.evaluate((t) => document.getAnimations().forEach((a) => { try { a.pause(); a.currentTime = t; } catch {} }), t);
        const large = (await app.locator('.tool-example .prism-large').screenshot()).toString('base64'),
          key = (await app.locator('.tool-tray [data-tool=' + tool + ']').screenshot()).toString('base64');
        cells.push(`<div><img src="data:image/png;base64,${large}" width="128" style="image-rendering:auto"><img src="data:image/png;base64,${key}" style="vertical-align:top;margin-left:6px"><p>${tool} ${t}</p></div>`);
      }
      if (['flow', 'decision'].includes(tool)) {
        await app.evaluate(() => document.getAnimations().forEach((a) => { try { a.currentTime = 500; } catch {} }));
        await app.getByRole('tooltip').screenshot({ path: path.join(out, 'example-' + name + '-' + tool + '-500.png') });
      }
      rows.push('<div class="r">' + cells.join('') + '</div>');
    }
    const sheet = await browser.newPage({ viewport: { width: 8 * 190 + 20, height: 400 }, deviceScaleFactor: 1 });
    for (const [i, part] of [rows.slice(0, 4), rows.slice(4, 8), rows.slice(8)].entries()) {
      await sheet.setContent('<body style="margin:0;background:#0a0a0b;color:#a3a4aa;font:11px system-ui"><div id="g" style="display:inline-block;padding:10px"><style>.r{display:flex;gap:6px;margin-bottom:6px}.r>div{width:184px}p{margin:2px 0}</style>' + part.join('') + '</div></body>');
      await sheet.waitForTimeout(150);
      const file = path.join(out, 'frames-' + name + '-' + (i + 1) + '.png');
      await sheet.locator('#g').screenshot({ path: file });
      console.log(path.relative(root, file));
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
fs.mkdirSync(out, { recursive: true });
(async () => {
  for (const name of process.argv.slice(2).length ? process.argv.slice(2) : ['chromium', 'webkit']) await run(name);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
