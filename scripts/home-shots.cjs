// “Home”, board 6: exercise both built pages against the same cross-project records.
// Usage: node scripts/home-shots.cjs <picture folder> [--engine webkit]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const playwright = require('playwright');
const { serve, open, scene } = require('./motion-pages.cjs');
const sample = require('../core/proto/samples/reply-plan.read.json').ok;

async function main() {
  const out = process.argv[2];
  if (!out) throw new Error('Choose a folder for the Home pictures.');
  const engine = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : 'chromium';
  fs.mkdirSync(out, { recursive: true });
  const records = scene('busy'), [first, second] = records.projects;
  const note = records.thoughts.find(t => t.mode === 'note');
  const picture = 'The timer drawn back';
  const proposal = { ...sample.proposals[0], edit: { kind: 'picture', at: 'part/home', picture: {
    file: 'pictures/timer.svg', sentence: picture,
  } } };
  const question = sample.items.find(i => i.element.body.kind === 'question').element;
  const needs = {
    [first.id]: [{ key: proposal.id, title: picture, kind: 'picture', agent: 'codex', question: null }],
    [second.id]: [{ key: question.key, title: question.name, kind: 'question', agent: null, question: null }],
  };
  records.homeNeeds = needs;
  records.reads = { [first.folder + '/pictures/timer.svg']: {kind:'svg', text:'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="12"/>'} };
  records.homeNumbers = { waiting_agents: 2, matched_results: 1, kept_results: 1, discarded_results: 1, usage: [
    { agent: 'codex', plan: 'Weekly', used: 0, limit: 100, unit: 'percent', resets: Date.now() + 86400000 },
    { agent: 'claude', plan: 'Last request', used: 143, limit: null, unit: 'tokens', resets: null },
  ] };
  const server = await serve(path.resolve(__dirname, '../ui/dist'));
  const browser = await playwright[engine].launch();
  const shot = async (page, name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({path: path.join(out, name + '-' + engine + '.png'), animations: 'disabled'});
  };
  try {
    const build = records.thoughts.find(t => t.workdir);
    const resultLine = 'The dial shows hours. Choose the minute hand.';
    const projectFixture = (name, args) => {
      if (name === 'package.activity') return {runs:[{thought:build.id, result:'clock-result'}], checks:[{result:'clock-result', line:resultLine}], messages:[], choose_reviewer:false};
      if (name === 'plan.read' && args.since != null) return new Promise(() => {});
      if (name === 'plan.read') return { ...sample, proposals: [proposal], project_id: args.project_id };
      if (name === 'settings.project') return { plan_in_git: true, agents_md: true };
      return null;
    };
    const page = await open(browser, { label: 'workspace', url: server.url, records, projectFixture, dpr: 1,
      init: 'localStorage.setItem("tasktap.lastProject",' + JSON.stringify(second.id) + ')',
      viewport: { width: 1200, height: 760 } });
    const home = page.locator('.dashboard');
    await home.getByText(picture, {exact:true}).waitFor();
    const qs = records.questions.filter(q => q.state === 'open' && q.source !== 'router');
    const section = home.getByRole('region', {name:'Needs you', exact:true});
    const results = await section.locator('[data-thought]').count();
    assert.ok(results > 0);
    await section.getByText(resultLine, {exact:true}).waitFor();
    const expected = qs.length + 2 + results;
    assert.equal(await section.locator('h3 > i:not(.st)').textContent(), String(expected));
    for (const q of qs) assert.ok((await section.innerText()).includes(q.prompt));
    assert.equal(await home.locator('.home-project').count(), records.projects.filter(p => p.open && p.kind === 'folder').length);
    assert.equal(await home.locator('.home-usage > div').count(), 2);
    assert.match(await home.locator('.home-usage').innerText(), /0 \/ 100%/);
    assert.match(await home.locator('.home-usage').innerText(), /143 tokens/);
    assert.equal(await home.getByRole('button', {name:/Agents waiting on you/}).locator('strong').textContent(), '2');
    assert.equal(await home.getByText('Matched their picture').locator('..').locator('strong').textContent(), '1');
    const totals = home.getByRole('region', {name:'Numbers'});
    for (const name of ['Results kept', 'Results discarded'])
      assert.deepEqual(await totals.getByRole('button', {name:new RegExp(name)}).locator('strong').allTextContents(), ['1']);
    const kept = await totals.getByRole('button', {name:/Results kept/}).boundingBox();
    const discarded = await totals.getByRole('button', {name:/Results discarded/}).boundingBox();
    assert.ok(kept.height < 70 && kept.y === discarded.y, 'both result counts have compact cells on one row');
    await page.locator('.bar .newt').click();
    assert.match(await page.locator('.sheet .cap-to').innerText(), new RegExp(second.name));
    // A project visited in another window changes the default while Home stays mounted.
    const other = await open(browser, {label:'workspace', records, url:server.url, query:'?project=' + first.id, inContext:page.context()});
    await other.waitForFunction(() => window.__ws?.ui.ready);
    await other.evaluate(id => window.__fake.emit({do:'where', front:true, window:'ws-' + id, notch:false}), first.id);
    await page.locator('.sheet .cap-to').filter({hasText:first.name}).waitFor();
    await page.keyboard.press('Escape');
    await other.close();
    await shot(page, 'home');
    await home.getByRole('region', {name:'Numbers'}).scrollIntoViewIfNeeded();
    await shot(page, 'home-numbers');
    await home.getByText(picture, {exact:true}).click();
    await page.locator('[data-proposal="' + proposal.id + '"]').getByRole('button', {name:'Agree on this picture'}).waitFor();
    await page.locator('.row.home').click();
    await home.getByText(question.name, {exact:true}).click();
    await page.locator('.project-page').getByText(question.name, {exact:true}).first().waitFor();
    await page.locator('.row.home').click();
    await page.locator('.bar .newt').click();
    assert.match(await page.locator('.sheet .cap-to').innerText(), new RegExp(second.name));
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 720, height: 550 });
    const late = home.getByRole('region', {name:'For later'});
    await late.locator('[data-thought="' + note.id + '"]').locator('.later-title').press('Enter');
    await late.locator('[data-thought="' + note.id + '"]').getByRole('button', {name:'Send to project…'}).click();
    await page.getByRole('dialog').getByRole('button', {name:new RegExp(second.name)}).click();
    await page.waitForFunction(id => window.__fake.updated?.project_id === id, second.id);
    assert.equal(await page.evaluate(() => window.__fake.updated.id), note.id);
    await shot(page, 'home-for-later');
    // A closed destination cannot silently start a task in a removed folder.
    await page.evaluate(p => window.__fake.push({t:'change', rev:501, sets:[{c:'projects',put:[{...p,open:false,rev:501}]}]}), second);
    await page.locator('.bar .newt').click();
    await page.locator('.sheet .cap-to').filter({hasText:'For later'}).waitFor();
    await page.keyboard.press('Escape');
    assert.deepEqual(page.errors, []);
    // Every saved task and folder remains reachable beyond the old display and digit limits.
    const many = scene('normal'), base = many.thoughts.find(t => t.mode === 'note');
    for (let i = 0; i < 10; i++) {
      many.projects.push({...first, id: 'folder-' + i, name: 'Workshop ' + i});
      many.thoughts.push({...base, id: 'saved-' + i, text: 'Saved task ' + i});
    }
    const large = await open(browser, {label:'workspace', records:many, url:server.url});
    const saved = large.getByRole('region', {name:'For later'});
    assert.equal(await saved.locator('[data-thought]').count(), 11);
    await saved.locator('[data-thought="saved-9"]').locator('.later-title').press('Enter');
    await saved.locator('[data-thought="saved-9"]').getByRole('button', {name:'Send to project…'}).click();
    await large.getByRole('dialog').getByRole('button', {name:'Workshop 9'}).click();
    await large.waitForFunction(() => window.__fake.updated?.project_id === 'folder-9');
    assert.equal(await large.evaluate(() => window.__fake.updated.id), 'saved-9');
    assert.deepEqual(large.errors, []);
    await large.context().close();
    const notch = await open(browser, {label:'notch', records, url:server.url, dpr:1});
    await notch.evaluate(() => {
      window.__fake.emit({do:'geometry', width:185, height:32, cutout:true, compact:false, surfaceWidth:432,
        surfaceOffset:0, span:560, pixel:1, corner:10, offset:0, available:700, collapsed:false});
      window.__fake.emit({do:'answer'});
    });
    await notch.getByRole('button', {name:'Needs you (' + expected + ')'}).click();
    const rows = notch.locator('.notch-needs');
    await rows.getByText(picture, {exact:true}).waitFor();
    for (const q of qs) assert.ok((await rows.innerText()).includes(q.prompt));
    assert.ok((await rows.innerText()).includes(question.name));
    assert.equal(await rows.locator('button').count() + await notch.locator('[data-result]').count(), expected);
    await shot(notch, 'notch-needs');
    await notch.waitForFunction(() => window.__fake.calls.includes('thought.read') || !!document.querySelector('[data-result] .status'));
    await rows.getByText(picture, {exact:true}).click();
    await notch.waitForFunction(at => window.__fake.shown?.at === at, 'review:' + first.id + '/' + proposal.id);
    assert.deepEqual(notch.errors, []);
    console.log(engine + ' passed Home and notch needs, plan review links, usage, saved thoughts and the last project.');
  } finally {
    await browser.close();
    await server.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
