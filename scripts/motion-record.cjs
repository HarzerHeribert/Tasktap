// Rule 10. Record the actual sign or tool and its resting frame, one play per
// clip. The window recordings use the same runtime as the screen pictures.
const fs = require('node:fs'),
  path = require('node:path');
const { chromium } = require('playwright');
const { specimen, tools, signs } = require('./craft-motion.cjs');
const { open, serve, scene } = require('./motion-pages.cjs');
async function run() {
  const out = path.resolve(process.argv[2] || 'output/rebuild/motion');
  fs.mkdirSync(out, { recursive: true });
  const example = await specimen(),
    server = await serve(path.resolve(__dirname, '../ui/dist')),
    browser = await chromium.launch();
  try {
    const windowMotions = ['sidebar', 'arrive', 'popup', 'prompt'];
    const motions = [...signs, ...tools, ...windowMotions];
    for (const name of motions) {
      const app = windowMotions.includes(name);
      const size = app ? { width: 1040, height: 660 } : { width: 440, height: 180 };
      const context = await browser.newContext({ viewport: size, recordVideo: { dir: out, size } });
      const page = app
        ? await open(browser, {
            inContext: context,
            label: 'workspace',
            records: scene('normal'),
            url: server.url,
            dpr: 1,
          })
        : await context.newPage();
      try {
        if (app) {
          await page.waitForFunction(() => window.__ws?.ui.ready, null, { polling: 50 });
          await page.waitForTimeout(1400);
          await page.evaluate(() => {
            window.started = [];
            document.addEventListener('animationstart', (e) => started.push(e.animationName));
          });
          if (name === 'popup' || name === 'prompt') {
            await page.evaluate(() => __fake.emit({ do: 'where', front: true, notch: false }));
            await page.locator('.bar .newt').click();
            if (name === 'prompt') {
              await page.locator('#capture-input').focus();
              await page.waitForTimeout(350);
              await page.evaluate(() => __lines.next(true));
            }
            const target = name === 'popup' ? '.sheet' : '.cap-lines textarea';
            await page.waitForFunction((s) => document.querySelector(s)?.getAnimations().length > 0, target, {
              polling: 'raf',
              timeout: 2000,
            });
          }
          if (name === 'sidebar') await page.evaluate(() => __ws.command('sidebar'));
          if (name === 'arrive')
            await page.evaluate(() => {
              __ws.show('earlier');
            });
          if (name === 'popup') {
            await page.waitForTimeout(550);
            await page.keyboard.press('Escape');
          }
        } else {
          await page.goto(example.url);
          await page.waitForFunction(() => window.craft);
          await page.waitForTimeout(150);
          await page.evaluate((n) => craft(n), name);
        }
        await page.waitForTimeout(
          name.startsWith('loading') ? 3200 : name === 'working' ? 2700 : name === 'arrived' ? 1900 : 1100,
        );
        if (['sidebar', 'arrive'].includes(name))
          require('node:assert/strict')((await page.evaluate(() => started)).includes(name), name + ' did not play');
      } finally {
        await context.close();
      }
      const video = page.video();
      await video.saveAs(path.join(out, (tools.includes(name) ? 'tool-' : '') + name + '.webm'));
      await video.delete();
    }
    console.log('Recorded ' + motions.length + ' motions in ' + out);
  } finally {
    await browser.close();
    await example.close();
    await server.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
