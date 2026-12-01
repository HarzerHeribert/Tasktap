// “Same page”, 3.4: photograph the Rules view and the grouped Record in both engines at 1440 by 900 (device scale 2) and
// at 560 wide. Usage: node scripts/rules-shots.cjs [directory]; the default is output/same-page/rules.
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve, open } = require('./motion-pages.cjs');
const { now } = require('./craft-scenes.cjs');
const { rulesScene } = require('./rules-fixtures.cjs');

const out = path.resolve(process.argv[2] || path.join(__dirname, '../output/same-page/rules'));

async function scene(browser, url, width, height, view) {
  const s = rulesScene();
  const page = await open(browser, { label: 'workspace', records: s.records, url, projectFixture: s.fixtureCall,
    query: '?project=' + s.id + '&tab=project', fixed: new Date(now), dpr: 2, viewport: { width, height } });
  page.setDefaultTimeout(10000);
  await page.getByRole('navigation', { name: 'Plan view' }).getByRole('button', { name: view, exact: true }).click();
  await page.getByRole('region', { name: view === 'Rules' ? 'Rules' : 'Project record', exact: true }).waitFor();
  return { page, s };
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  try {
    for (const engine of [chromium, webkit]) {
      const browser = await engine.launch();
      const name = engine.name();
      const shot = async (page, state) => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(out, name + '-' + state + '.png'), animations: 'disabled', caret: 'initial' });
      };
      try {
        let { page, s } = await scene(browser, server.url, 1440, 900, 'Rules');
        const view = page.getByRole('region', { name: 'Rules', exact: true });
        await shot(page, 'rules-all');
        for (const label of ['Yours', 'Proven', 'Assumptions']) {
          await view.locator('.plan-view-switch button', { hasText: label }).click();
          await shot(page, 'rules-' + label.toLowerCase());
        }
        await view.locator('.plan-view-switch button', { hasText: 'All' }).click();
        await view.locator('.rule-row[data-key="' + s.RULES.proof + '"] .rule-select').click();
        await shot(page, 'rules-selected');
        await view.locator('.rule-row[data-key="' + s.RULES.long + '"] .rule-quote').click();
        await shot(page, 'rules-quote-open');
        await page.context().close();

        ({ page, s } = await scene(browser, server.url, 1440, 900, 'Record'));
        const record = page.getByRole('region', { name: 'Project record' });
        await record.locator('.record-run').first().waitFor();
        await shot(page, 'record-grouped');
        await record.locator('.record-run-head .record-row').nth(1).click();
        await record.locator('.record-run[data-count="9"] .record-line').first().hover();
        await shot(page, 'record-run-opened');
        await record.locator('.record-run[data-count="9"] .record-more .record-row').click();
        await shot(page, 'record-run-all');
        await page.context().close();

        ({ page, s } = await scene(browser, server.url, 560, 900, 'Rules'));
        await page.getByRole('region', { name: 'Rules', exact: true }).locator('.rule-row[data-key="' + s.RULES.long + '"] .rule-select').click();
        await shot(page, 'rules-560');
        await page.context().close();
        ({ page } = await scene(browser, server.url, 560, 900, 'Record'));
        await page.getByRole('region', { name: 'Project record' }).locator('.record-run-head .record-row').nth(1).click();
        await shot(page, 'record-560');
        await page.context().close();
      } finally { await browser.close(); }
      console.log(name + ' photographed into ' + out);
    }
  } finally { await server.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
