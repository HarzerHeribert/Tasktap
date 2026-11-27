// Rebuild the window review with fixture records and the person's three text settings.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve } = require('./motion-pages.cjs');
const { visit } = require('./state-pictures.cjs');
const { states } = require('./craft-scenes.cjs');

const screens = 'home welcome-projects welcome-agents welcome-voice earlier terminal find session reply send capture speech agent-menu move close-tab close-workspace stop preview picture pad notch result settle'.split(' ');
async function capture() {
  const server = await serve(path.resolve(process.env.TASKTAP_SURFACE_DIST || 'ui/dist'));
  const engine = process.argv.includes('--webkit') ? webkit : chromium;
  const browser = await engine.launch();
  const failures = [];
  try {
    const batch = engine === webkit ? 1 : 3;
    for (const state of states) {
      for (let i = 0; i < screens.length; i += batch) {
        const results = await Promise.allSettled(screens.slice(i, i + batch).map(async screen => {
          const dir = path.join(process.env.TASKTAP_STATE_OUT || 'output/rebuild/states', screen, 'window', engine.name());
          fs.mkdirSync(dir, {recursive: true});
          if (['small','default','large'].every(size => [360,720,1280].every(w => fs.existsSync(path.join(dir, state+'-'+size+'-'+w+'.jpg'))))) return;
          const page = await visit(browser, server.url, screen, state);
          try {
            for (const [n, size] of ['default', 'small', 'large'].entries()) {
              await page.evaluate(({size,n}) => __fake.push({t:'change',rev:500+n,sets:[{c:'prefs',put:[{id:'text_size',rev:500+n,value:size}]}]}), {size,n});
              await page.waitForFunction(size => document.documentElement.dataset.text === size, size);
              for (const width of [1280,720,360]) {
                await page.setViewportSize({width, height:760});
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                await page.screenshot({path:path.join(dir,state+'-'+size+'-'+width+'.jpg'), quality:82, animations:'disabled',caret:'hide'});
              }
            }
            assert.deepEqual(page.errors, []);
          } finally { await page.context().close(); }
        }));
        for (const result of results) if (result.status === 'rejected') failures.push(String(result.reason));
      }
      console.log(engine.name(), state, failures);
    }
  } finally { await browser.close(); await server.close(); }
  assert.deepEqual(failures, []);
}
capture().catch(error => {console.error(error); process.exitCode = 1;});
