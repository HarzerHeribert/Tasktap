// “Terminals first”. Verify the product story against the real window captures at both widths.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium,webkit} = require('playwright');
const {serve} = require('./motion-pages.cjs');
const {story} = require('./site-story.cjs');

async function check() {
  const server = await serve(path.resolve(__dirname,'../site'));
  try {
    for (const engine of [chromium,webkit]) {
      const browser = await engine.launch();
      try {
        for (const width of [390,1180]) {
          const page = await browser.newPage({viewport:{width,height:760}});
          await page.goto(server.url);
          for (const key of ['say','place','work','ask','result']) {
            await page.locator('.story-links a[href="#'+key+'"]').click();
            const chapter = page.locator('#'+key);
            const image = chapter.locator('picture img');
            await image.evaluate(img=>img.decode());
            assert((await image.evaluate(img=>img.currentSrc)).includes('window-'+key+(width===390?'-s':'' )+'.webp'));
            assert((await image.boundingBox()).width <= width);
          }
          await page.getByLabel('Tasktap status menu').click();
          await page.locator('#open-prompt').click();
          const frame=page.frameLocator('iframe[title="Cuegrid waiting terminal"]');
          await frame.locator('.xterm:visible').first().waitFor();
          assert.equal(await frame.locator('.tab[aria-selected=true]').getAttribute('data-id'),story('ask').ids.timer.terminal);
          await frame.locator('.xterm:visible').first().evaluate(()=>window.__ws.command('project-tab'));
          await frame.locator('[data-part="part/timer"]').dblclick();
          const step = frame.locator('.flow-node[data-step="flow/timer/1"]');
          await step.click();
          assert.equal(await step.locator('.entry-end .delivery-ring').getAttribute('title'),'Claude Code has not read this change yet');
          assert.match(await frame.locator('.part-flow .sentence').innerText(),/Advance to the next cue/);
          await page.close();
        }
      } finally { await browser.close(); }
    }
  } finally { await server.close(); }
  assert.equal(story('ask').questions.length,1);
  assert.equal(story('result').thoughts[0].workdir.changes,'kept');
}
check().catch(error=>{console.error(error);process.exitCode=1;});
