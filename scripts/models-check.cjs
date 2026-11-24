// “Settings › Models” and “Routing”: drive the same controls on Home and in
// Settings that a person uses. The host and the configured loopback server are fixtures.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const { serve, open } = require('./motion-pages.cjs');
const { scene } = require('./instrument-fixtures.cjs');

async function check() {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await chromium.launch();
  try {
    const records = scene('normal');
    const model = 'qwen3:4b';
    const address = 'http://127.0.0.1:11434/v1';
    records.prefs = [...records.prefs.filter(p => p.id !== 'own_model'), {id:'own_model',value:{model,address},rev:1}];
    records.localAgents = ['codex', 'claude'];
    const page = await open(browser, { label:'workspace', records, url:server.url });
    await page.evaluate(() => window.__ws.open({kind:'settings', at:'models'}));
    const pane = page.locator('.settings');
    for (const name of ['ChatGPT', 'Local model', 'The helper runs on', 'The helper does', 'Agents on the local model']) {
      await pane.getByText(name,{exact:true}).first().waitFor();
    }
    assert.equal(await page.locator('#set-tab-placing').count(), 0);
    assert.equal(await pane.locator('.model-jobs').first().getByRole('switch').count(), 5);
    const job = pane.locator('.model-jobs').first().getByRole('switch').first();
    await job.click();
    await page.waitForFunction(() => window.__fake.records.prefs.find(p => p.id === 'model_choices')?.value.jobs.first_draft === false);
    await page.evaluate(() => {window.__ws.dismiss(); window.__ws.show(window.__fake.records.projects.find(p=>p.kind==='folder').id); window.__ws.command('new-task');});
    await page.locator('.cap-agent').first().click();
    await page.locator('button[data-agent="codex"][data-model]').click();
    const field = page.locator('#capture-input');
    await field.fill('Describe the tide clock');
    await field.press('Enter');
    await page.waitForFunction(() => window.__fake.sent?.text === 'Describe the tide clock');
    const sent = await page.evaluate(() => window.__fake.sent);
    assert.equal(sent.agent, 'codex');
    assert.equal(sent.model, model);
    assert.equal(sent.local_server, address);
    await page.evaluate(() => window.__ws.command('new-task'));
    await page.locator('.cap-agent').first().click();
    await page.locator('button[data-agent="codex"]:not([data-model])').first().click();
    await field.fill('Describe the next tide');
    await field.press('Enter');
    await page.waitForFunction(() => window.__fake.sent?.text === 'Describe the next tide');
    assert.equal((await page.evaluate(() => window.__fake.sent)).local_server, undefined);
    assert.deepEqual(page.errors, []);
    console.log('Models rows, job switch, local picker and ordinary picker passed.');
  } finally {
    await browser.close();
    await server.close();
  }
}
check().catch(e => { console.error(e);process.exitCode = 1; });
