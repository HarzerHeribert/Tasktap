// “Routing”: exercise the shared Composer with both browser engines.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve, open, scene } = require('./motion-pages.cjs');

async function check(engine, url) {
  const browser = await engine.launch();
  try {
    const records = scene('normal');
    const project = records.projects.find(p => p.kind === 'folder' && p.open);
    const session = records.sessions.find(s => s.state === 'working');
    records.registry = [{code:{kind:'file',path:'clock.rs'},ownership:{kind:'with_part',at:'part/tide-clock',last_session:session.id,agreed_hash:null}}];
    records.hints = { [project.name]: {confidence:'clear', to:{project:project.id}, brief:'', said:null} };
    const page = await open(browser, {label:'workspace', records, url});
    const newTask = page.locator('.bar .newt');
    await newTask.press('ArrowDown');
    assert.ok(await page.locator('.home [data-nav]:focus,.home [data-question]:focus').count());
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement?.matches('.bar .newt'));
    await newTask.press('Enter');
    const input = page.locator('#capture-input');
    const send = async text => { await input.fill(text); await input.press('Enter'); };
    await send('Consider the next tide');
    await page.waitForFunction(() => window.__fake.sent?.mode === 'note');
    await send(project.name);
    await page.waitForFunction(id => window.__fake.shown?.at === 'project:' + id && window.__ws.ui.view === id, project.id);
    assert.equal(await page.evaluate(() => window.__fake.calls.filter(c => c === 'thought.capture').length), 1);
    await page.evaluate(id => {window.__ws.show(id); window.__ws.command('new-task');}, project.id);
    await send('Draw the clock');
    await page.waitForFunction(() => window.__fake.sent?.text === 'Draw the clock');
    assert.equal(await page.evaluate(() => window.__fake.sent.project_id), project.id);
    assert.equal(await page.locator('.cap-ask,.cap-hold').count(), 0);
    await page.evaluate(id => {window.__ws.show(id); window.__ws.command('new-task');}, session.project_id);
    await input.fill('Update the tide clock');
    await page.locator('.capture button').filter({hasText:/^Send to /}).click();
    await page.waitForFunction(id => window.__fake.sent?.session_id === id, session.id);
    assert.deepEqual(page.errors, []);
    console.log(engine.name() + ' passed For later, project switching and direct capture.');
    const refused = await open(browser, {label:'workspace', records:{...scene('normal'),refuse:'The project closed.'}, url});
    await refused.getByRole('button', {name: /New task/}).first().click();
    const retry = refused.locator('#capture-input');
    await retry.fill('Keep my words');
    await retry.press('Enter');
    await refused.waitForFunction(() => document.querySelector('#capture-input').value === 'Keep my words' && window.__fake.sent);
    assert.deepEqual(refused.errors, []);
  } finally { await browser.close(); }
}
(async () => {
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  try { for (const engine of [chromium,webkit]) await check(engine,server.url); }
  finally { await server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
