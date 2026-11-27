// “Package 30. Prism, the picked hand”, Done when: every motion of the page plays in the app at its place and is
// recorded. motion-record.cjs films the signs, the tools, the popup, the sidebar and the arriving row; tools-check
// --record films the example and an agent's use of a tool. This films what Prism added beside those: a part
// reaching Built, a thing kept at the press that kept it, and the lamp with the leaning drawing. Writes output/rebuild/motion/prism-<name>.webm. Run after `npm run build` in ui.
const fs = require('node:fs'),
  path = require('node:path');
const { chromium } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { specimen } = require('./craft-motion.cjs');
const root = path.resolve(__dirname, '..'),
  out = path.join(root, 'output/rebuild/motion');
async function run() {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(),
    server = await serve(path.join(root, 'ui/dist')),
    example = await specimen();
  const save = async (page, name) => {
    const video = page.video();
    await page.context().close();
    await video.saveAs(path.join(out, 'prism-' + name + '.webm'));
    await video.delete();
    console.log('prism-' + name + '.webm');
  };
  // The picture harness opens its own context: give it one that films.
  const filming = (size) => ({
    newContext: (o) => browser.newContext({ ...o, viewport: size, recordVideo: { dir: out, size } }),
    browserType: () => browser.browserType(),
  });
  try {
    const small = { width: 440, height: 180 };
    for (const [name, first, then] of [
      ['built', 'building', (page) => page.evaluate(() => craft('built'))],
      ['kept', 'keep', (page) => page.getByRole('button', { name: 'Keep' }).click()],
    ]) {
      const context = await browser.newContext({ viewport: small, recordVideo: { dir: out, size: small } });
      const page = await context.newPage();
      await page.goto(example.url);
      await page.waitForFunction(() => window.craft);
      await page.evaluate((n) => craft(n), first);
      await page.waitForTimeout(500);
      await then(page);
      await page.waitForTimeout(1500);
      await save(page, name);
    }
    const size = { width: 1040, height: 660 };
    const board = async () => {
      const page = await visit(filming(size), server.url, 'board', 'many');
      await page.locator('.tool-tray').waitFor();
      await page.evaluate(() => (document.documentElement.dataset.effects = 'full'));
      await page.waitForTimeout(500);
      return page;
    };
    // (The dropped card is filmed by tools-check --record, against the real core: the picture fixtures keep no move.)
    // The lamp follows the pointer over the board and the tray; the large drawing leans toward the pointer.
    const page = await board();
    const b = await page.locator('.project-board').boundingBox();
    await page.mouse.move(b.x + 200, b.y + 120);
    await page.mouse.move(b.x + 520, b.y + 300, { steps: 30 });
    await page.mouse.move(b.x + 260, b.y + 380, { steps: 24 });
    const key = await page.locator('.tool-tray [data-tool=look]').boundingBox();
    await page.mouse.move(key.x + 6, key.y + 6, { steps: 16 });
    await page.getByRole('tooltip').waitFor();
    await page.waitForTimeout(700);
    await page.mouse.move(key.x + key.width - 5, key.y + key.height - 5, { steps: 14 });
    await page.waitForTimeout(500);
    await page.mouse.move(key.x + 6, key.y + key.height - 6, { steps: 10 });
    await page.waitForTimeout(900);
    await page.mouse.move(5,5);
    await page.waitForTimeout(600);
    await save(page, 'lamp');
  } finally {
    await browser.close();
    await server.close();
    await example.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
