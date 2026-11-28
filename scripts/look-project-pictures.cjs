// The project review uses the released state fixtures and both shipped rendering engines.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { visit } = require('./state-pictures.cjs');
const { states } = require('./craft-scenes.cjs');
const { serve } = require('./motion-pages.cjs');

const screens = ['board', 'list', 'part', 'vision', 'build', 'challenge', 'look', 'package',
  'package-edit', 'package-return', 'result', 'record', 'registry', 'project-details', 'draft', 'editor', 'settle'];
const root = path.resolve(__dirname, '..');
const before = process.argv.includes('--before');
const work = path.join(root, 'output/rebuild/look-project-work');
const sizes = process.argv.includes('--text-extremes') ? ['small','large'] : ['default','small','large'];
const dir = process.env.PROJECT_PICTURES || (before ? path.join(work, 'before') : path.join(root, 'output/rebuild/states'));
// The workspace applies the saved preference on every redraw, including resize.
// Set it through the fixture core and check the computed scale at capture time.
async function chooseText(page, size) {
  if (await page.evaluate(size => document.documentElement.dataset.text === size,size)) return;
  await page.evaluate(size => __ws.call('put',{c:'prefs',id:'text_size',patch:size}),size);
  await page.waitForFunction(size => document.documentElement.dataset.text === size,size,{polling:50});
}
async function checkText(page, size) {
  const scale = await page.evaluate(() => Number(getComputedStyle(document.documentElement).getPropertyValue('--ts')));
  assert.equal(scale, {small:0.92,default:1,large:1.15}[size], 'Rendered text scale for '+size);
}
module.exports = {chooseText,checkText};

async function run(engine, url) {
  const failures = [];
  for (const state of states) {
    const browser = await engine.launch();
    try {
      for (let i = 0; i < screens.length; i += 2) {
        const results = await Promise.allSettled(screens.slice(i, i + 2).map(async screen => {
          const complete = sizes.every(size => [1280,720,360].every(width =>
            fs.existsSync(path.join(dir,screen,'review',engine.name()+'-'+size,state+'-'+width+'.jpg'))));
          if (process.argv.includes('--missing') && complete) return;
          const page = await visit(browser, url, screen, state);
          try {
            for (const size of sizes) {
              await chooseText(page,size);
              for (const width of [1280, 720, 360]) {
                await page.setViewportSize({width, height:760});
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
                await checkText(page,size);
                const folder = path.join(dir, screen, 'review', engine.name() + '-' + size);
                fs.mkdirSync(folder, {recursive:true});
                await page.screenshot({path:path.join(folder, state + '-' + width + '.jpg'), quality:88, animations:'disabled', caret:'hide'});
              }
            }
            if (page.errors.length) throw Error(page.errors.join('\n'));
          } finally { await page.context().close(); }
        }));
        for (const [n, r] of results.entries()) if (r.status === 'rejected') failures.push(screens[i+n] + ' ' + state + ': ' + r.reason);
      }
      console.log(engine.name(), state, failures);
    } finally { await browser.close(); }
  }
  if (failures.length) throw Error(failures.join('\n'));
}
if (require.main === module) (async () => {
  const server = await serve(before ? path.join(work, 'before-dist') : path.join(root, 'ui/dist'));
  try {
    const results = await Promise.allSettled([chromium, webkit].map(e => run(e, server.url)));
    for (const r of results) if (r.status === 'rejected') throw r.reason;
  } finally { await server.close(); }
})().catch(e => {console.error(e); process.exitCode = 1;});
