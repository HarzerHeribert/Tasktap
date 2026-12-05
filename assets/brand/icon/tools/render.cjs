// Batch renderer: node render.cjs jobs.json
// job: {src: abs path (svg or html), out: abs png, w, h, dsf (1|2), transparent (bool), full (bool)}
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const browser = await chromium.launch();
  const ctxs = {};
  for (const j of jobs) {
    const dsf = j.dsf || 1;
    if (!ctxs[dsf]) ctxs[dsf] = await browser.newContext({ deviceScaleFactor: dsf, viewport: { width: 800, height: 600 } });
    const page = await ctxs[dsf].newPage();
    await page.setViewportSize({ width: j.w, height: j.h });
    await page.goto('file://' + j.src);
    await page.waitForTimeout(j.wait || 30);
    await page.screenshot({ path: j.out, omitBackground: !!j.transparent, fullPage: !!j.full });
    await page.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
