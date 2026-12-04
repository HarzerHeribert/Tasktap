// “Package 28. Record”. Use the project's real navigation in both engines,
// including an older page, a removed item, and a decision opened by keyboard.
const assert = require('node:assert/strict');
const path = require('node:path');
const checkEngines = require('./check-engines.cjs');
const { serve, open } = require('./motion-pages.cjs');
const { fixture, now } = require('./craft-scenes.cjs');

async function check(browser, url) {
  const { records, id, plan, fixtureCall } = fixture('many','record');
  const decision = { key:'decided/tempo', name:'Cue tempo', text:'Keep the tempo between cues',
    body:{kind:'decision', at:'part/timer'}, pictures:[] };
  plan.items.push({element:decision, agreement:'agreed'});
  const calls = [];
  const fake = (name, args) => {
    if (name !== 'plan.record') return fixtureCall(name,args);
    calls.push(args);
    const result = fixtureCall(name,args);
    const lines = result.lines;
    if (args.decisions) return result;
    if (!args.before) return {lines:lines.slice(0,3),next:lines[2].id};
    return {lines:lines.slice(3).concat({...lines[0],id:'gone',when:now-2*86400000,action:'removed',thing:'A former part',place:'part/gone'}), next:null};
  };
  const page = await open(browser, { label:'workspace',url,records,projectFixture:fake,
    query:'?project='+id+'&tab=project', fixed:new Date(now), dpr:1 });
  const openRecord = () => require('./part-list.cjs').chooseView(page, 'Record');
  try {
    await openRecord();
    await page.getByRole('region',{name:'Project record'}).waitFor();
    const lines = page.locator('.record-row');
    await lines.nth(2).waitFor();
    assert.equal(await lines.count(),3);
    // “Craft”: a single line is a surface whose head is the line: the writer's mark, what it did, its day and time.
    const row = lines.first(), surface = page.locator('.record-run').first();
    assert(!((await surface.locator('.craft-facts time').textContent()).endsWith('.')), 'Time ends at its clock reading');
    assert.equal(await row.getAttribute('aria-label'),await row.getAttribute('title'));
    const said = (await row.getAttribute('aria-label')).replace(/\s+/g,' ');
    assert.ok(said.startsWith((await row.innerText()).replace(/\s+/g,' ').trim() + ' at ' + (await surface.locator('.craft-facts time').textContent())),
      'The line is named as it reads, with its time: ' + said);
    await page.setViewportSize({width:360,height:760});
    assert.deepEqual(await page.locator('.record-run .craft-statement').evaluateAll(els => els.filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth).map(el => el.textContent)), [],
      'A line\'s words fit at 360 pixels');
    await page.setViewportSize({width:1280,height:760});
    await page.getByRole('button',{name:'Earlier entries'}).click();
    await lines.nth(5).waitFor();
    assert.equal(await page.locator('.record-day').count(),3);
    assert.equal(calls.at(-1).before,'record-2');
    const removedTime = await page.locator('.record-run').last().locator('.craft-facts time').getAttribute('datetime');
    await lines.last().click();
    await page.getByRole('heading',{name:/A former part/}).waitFor();
    for (const width of [360,720,1180]) {
      await page.setViewportSize({width,height:760});
      const time = page.locator('.record-entry time');
      assert(await time.isVisible(), 'An opened historical entry gives its full date at '+width);
      assert.equal(await time.getAttribute('datetime'),removedTime);
    }
    await page.getByRole('button',{name:'Back to record'}).click();
    await page.getByRole('button',{name:'Rules',exact:true}).click();
    await page.waitForFunction(()=>document.querySelectorAll('.record-row').length===1);
    assert.equal(calls.at(-1).decisions,true);
    assert.match(await lines.first().getAttribute('title'),/Replaces “Reset each cue/);
    await lines.first().focus();
    await page.keyboard.press('Enter');
    await page.locator('.board-worktable[data-scope="part/timer"] .canvas-entry').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.path-up').click();
    await openRecord();
    await page.locator('.record-row').first().click();
    await page.locator('.package-brief').waitFor();
    assert.deepEqual(page.errors,[]);
  } finally { await page.context().close(); }
}
(async () => {
  const server = await serve(path.resolve(__dirname,'../ui/dist'));
  try {
    for (const engine of checkEngines()) {
      const browser = await engine.launch();
      try { await check(browser,server.url); } finally { await browser.close(); }
      console.log(engine.name()+' passed Record navigation, day groups, paging and rule filtering.');
    }
  } finally { await server.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
