// Capture the four stage views at pane widths, and exercise the real materials on two grounds.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { matrix, visit } = require('./state-pictures.cjs');
const { serve } = require('./motion-pages.cjs');
const { specimen } = require('./craft-motion.cjs');
const { inspect } = require('./flat-check.cjs');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'output/rebuild/p31');
const dist = path.join(root, 'ui/dist');

async function capture() {
  await matrix({dist, out:path.join(out,'after'), selected:['vision','board','list','build'], variants:['many'], sizes:[1280,720,360],
    async inspect(page, {width}) {
      const header = page.locator('.stage-head');
      const bounds = await header.boundingBox();
      assert.equal(bounds.width, width);
      assert.equal(bounds.height, 28);
      const controls = header.getByRole('button');
      assert.equal(await controls.count(), 6);
      for (const button of await controls.all()) {
        const box = await button.boundingBox();
        assert(box.x >= bounds.x && box.x+box.width <= bounds.x+bounds.width+1 && box.y >= bounds.y && box.y+box.height <= bounds.y+bounds.height);
      }
      for (const button of await header.locator('.stage-line button').all()) {
        assert.equal(await button.getAttribute('title'), await button.getAttribute('aria-label'));
        assert.equal(await button.locator('span').isVisible(), width > 720);
      }
    }
  });
  const server = await serve(dist), sample = await specimen(), browser = await chromium.launch();
  try {
    const board = await visit(browser, server.url, 'board', 'many');
    // The zoom control appears while the board zooms (y-board, section 1); a Command-scroll brings it.
    const port = await board.locator('.project-board').boundingBox();
    await board.mouse.move(port.x + port.width / 2, port.y + port.height / 2);
    await board.keyboard.down('Meta'); await board.mouse.wheel(0, -20); await board.keyboard.up('Meta');
    await board.locator('.board-zoom[data-shown]').waitFor();
    const fit = board.getByRole('button',{name:'Fit board',exact:true});
    const box = await fit.boundingBox();
    await board.screenshot({path:path.join(out,'fit.png'),clip:{x:box.x-70,y:box.y-42,width:box.width+80,height:box.height+50}});
    assert.deepEqual((await board.evaluate(inspect)).nested, []);
    // A real double frame must fail the same audit that the production key passes.
    await fit.locator('kbd').evaluate(el => { el.style.border = '1px solid currentColor'; });
    assert((await board.evaluate(inspect)).nested.some(pair => pair[0].includes('board-fit') && pair[1]==='kbd'));
    await board.context().close();

    const page = await browser.newPage({viewport:{width:800,height:565},deviceScaleFactor:2});
    await page.goto(sample.url);
    await page.evaluate(() => craft('sign-surfaces'));
    await page.addStyleTag({content:`
      main{width:100%;padding:0}.sign-samples{height:auto;display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:16px}
      .sign-samples section{min-width:0;padding:16px}.sign-samples h2{font:var(--f-title);margin:0 0 8px}
      .sign-sample{display:grid;grid-template-columns:98px 1fr;align-items:center;min-height:54px;gap:8px}
      .sign-sample>b{font:var(--f-small);color:var(--fg2);text-transform:capitalize}
      .sign-sample>div{position:relative}.sign-sample p{margin:0}.sign-sample .board-transfer{position:static}
      .sign-sample svg{vertical-align:middle}.sign-sample [data-sign="loading"]{min-width:14px}
    `});
    await page.locator('.loading-spinner').first().waitFor();
    assert(await page.locator('.board-transfer, .loading-spinner').evaluateAll(els =>
      els.every(el => getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)')));
    await page.locator('.sign-samples').screenshot({path:path.join(out,'signs.png')});
    await page.close();

    const home = await visit(browser, server.url, 'home','one');
    await home.setViewportSize({width:1600,height:880});
    await home.locator('.light .band [data-style=slats] canvas').waitFor();
    await home.waitForTimeout(550);
    await home.screenshot({path:path.join(out,'home.png')});
    await home.locator('.bar .newt').click();
    await home.getByRole('dialog').waitFor();
    assert.equal(await home.locator('.band:visible').count(),0);
    await home.screenshot({path:path.join(out,'popup.png')});
    await home.context().close();
  } finally {
    await browser.close();
    await sample.close();
    await server.close();
  }
}
capture().catch(e => { console.error(e); process.exitCode = 1; });
