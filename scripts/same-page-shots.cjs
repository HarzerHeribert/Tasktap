// “Same page”, the join's photographs, made again on the joined code by one script. Into output/same-page/join/:
// the five situations of the target pictures from the real service (same-page-check.cjs, target-N-<engine>.png), one
// contact sheet per target with the target left and the built window right (target-N-sheet.jpg, the built window in
// WebKit, the app's own engine), and every state the packages photographed, in both engines: the cards (glance/), the
// part canvas (canvas/), the strip and Open beside (beside/), the Rules view and the Record (rules/). All at 1440 by
// 900, device scale 2, except where a package photographs a narrow pane.
// Usage: node scripts/same-page-shots.cjs [dir] [--targets <folder of target-N-*.png>]; the targets default to
// output/plan-pictures of this checkout.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const flag = process.argv.indexOf('--targets');
const targets = path.resolve(flag > 0 ? process.argv[flag + 1] : path.join(root, 'output/plan-pictures'));
const out = path.resolve(process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--targets') || path.join(root, 'output/same-page/join'));
const env = { ...process.env, TASKTAP_FIXTURE_CORE: process.env.TASKTAP_FIXTURE_CORE || require('./fixture-core.cjs').buildFixtureCore() };
const run = (script, ...args) => {
  console.log('node scripts/' + script + ' ' + args.join(' '));
  execFileSync(process.execPath, [path.join(__dirname, script), ...args], { cwd: root, env, stdio: ['ignore', 'inherit', 'inherit'] });
};

/** The target and the built window side by side at one height, as a JPEG. */
async function sheet(browser, target, built, file) {
  const page = await browser.newPage({ viewport: { width: 2400, height: 760 }, deviceScaleFactor: 1 });
  const data = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#000;display:flex;gap:24px;padding:24px;align-items:flex-start;width:max-content">
    <figure style="margin:0"><img src="${data(target)}" style="height:700px;display:block"></figure>
    <figure style="margin:0"><img src="${data(built)}" style="height:700px;display:block"></figure></body></html>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
  const size = await page.evaluate(() => ({ width: document.body.scrollWidth, height: document.body.scrollHeight }));
  await page.setViewportSize(size);
  await page.screenshot({ path: file, type: 'jpeg', quality: 90 });
  await page.close();
  console.log(file);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  for (const engine of [[], ['--webkit']]) {
    run('same-page-check.cjs', ...engine, '--pictures', out);
    run('glance-check.cjs', ...engine, '--pictures', path.join(out, 'glance'));
    run('part-canvas-check.cjs', ...engine, '--pictures', path.join(out, 'canvas'));
    run('beside-check.cjs', path.join(out, 'beside'), ...engine);
  }
  run('rules-shots.cjs', path.join(out, 'rules'));
  const browser = await require('playwright').chromium.launch();
  try {
    for (const target of fs.readdirSync(targets).filter((f) => /^target-\d-.*\.png$/.test(f)).sort()) {
      const n = target.match(/^target-(\d)/)[1];
      await sheet(browser, path.join(targets, target), path.join(out, `target-${n}-webkit.png`), path.join(out, `target-${n}-sheet.jpg`));
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
