// Package 23. Drive the controls in the built window. The host picker and
// microphone use the same disposable fixtures as the other surface checks.
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve, open, workspaceReady, settingsRowsReady } = require('./motion-pages.cjs');
const { fixture } = require('./craft-scenes.cjs');
const { microphone } = require('./page-microphone.cjs');
const { durations, observeSheet, waitPlaneSettled } = require('./certain.cjs');
const root = path.resolve(__dirname,'..');
async function check(browser, url, record) {
  const { records, id, ids, fixtureCall, plan, result } = fixture('one','find');
  if (!records.thoughts.some(thought => thought.id === result.id)) records.thoughts.push(result);
  records.prefs = records.prefs.filter(p => p.id !== 'motion_ambient');
  records.prefs.push({id:'motion_ambient',value:'full',rev:2});
  records.screens[ids.id] = 'cue one\r\ncue two\r\ncue three';
  const context = await browser.newContext({ viewport:{width:960,height:700},
    ...(record ? {recordVideo:{dir:require('./test-folder.cjs').temporaryFolder(),size:{width:960,height:700}}} : {}) });
  const page = await open(browser,{label:'workspace',records,url,projectFixture:fixtureCall,inContext:context,dpr:1});
  page.setDefaultTimeout(0);
  try {
    await page.locator('.new-project').click();
    assert.equal(await page.evaluate(() => __fake.picked.length),1);
    assert.equal(await page.getByRole('dialog').count(),0);
    const eng = browser.browserType().name();
    const T = await durations(page, ['--t-pane-in', '--t-pane-out']);
    const sample = () => page.locator('.sheet').evaluate(el => el.getAnimations().map(a => ({
      frames:a.effect.getKeyframes().map(f=>f.transform),time:a.effect.getTiming().duration
    })));
    const captureSheetAnims = () => page.evaluate(() => {
      window.__sheetAnims = [];
      const read = () => {
        for (const el of document.querySelectorAll('.sheet')) {
          for (const a of el.getAnimations()) {
            window.__sheetAnims.push({ frames: a.effect.getKeyframes().map((f) => f.transform), time: a.effect.getTiming().duration });
          }
        }
      };
      const obs = new MutationObserver(read);
      obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sheet-state'] });
      window.__stopSheetAnims = () => { read(); obs.disconnect(); return window.__sheetAnims; };
    });
    const settingsKey = page.getByRole('button',{name:'Settings',exact:true});
    await settingsKey.focus();
    await captureSheetAnims();
    const openRes = await observeSheet(page, '.sheet', 'opens', () => settingsKey.press('Enter'),
      { check: 'frames', engine: eng, movement: 'settings sheet opens' });
    const openAnims = await page.evaluate(() => window.__stopSheetAnims());
    const sheet = page.getByRole('dialog');
    // “Package 30”. Prism's popup arrives on the spring in --t-pane-in and leaves in --t-pane-out.
    assert.deepEqual(openRes.states.map((s) => s.state), ['closed', 'opening', 'open'], 'popup open state sequence');
    assert(openAnims.some((a) => a.time === T['--t-pane-in'] && a.frames[0]?.includes('scale(0.9)')), 'popup grows from its centre with --t-pane-in: ' + JSON.stringify(openAnims));
    const pos = await sheet.boundingBox();
    const size = await page.evaluate(()=>({w:innerWidth,h:innerHeight}));
    assert(Math.abs(pos.x+pos.width/2-size.w/2)<1);
    assert(Math.abs(pos.y-(16+(size.h-32-pos.height)/3))<1);
    // Observe the sheet closing (open -> closing -> closed) and capture its leaving animation by MutationObserver.
    await captureSheetAnims();
    const closeRes = await observeSheet(page, '.sheet', 'closes', async () => {
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.sheet[role=dialog]').count(), 0, 'A dismissed popup immediately releases dialog focus.');
    }, { check: 'frames', engine: eng, movement: 'settings sheet closes' });
    const leaveAnims = await page.evaluate(() => window.__stopSheetAnims());
    assert.deepEqual(closeRes.states.map((s) => s.state), ['open', 'closing', 'closed'], 'popup close state sequence');
    assert(leaveAnims.some((a) => a.time === T['--t-pane-out'] && a.frames[1]?.includes('.96')), 'popup shrinks back with --t-pane-out: ' + JSON.stringify(leaveAnims));
    assert(await settingsKey.evaluate(el=>document.activeElement===el), 'Escape returns keyboard focus to Settings');
    if (record) {
      const clip = page.video();
      await page.close();
      await clip.saveAs(path.join(root,'output/rebuild/motion/popup.webm'));
      await clip.delete();
      return;
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await settingsKey.click();
    assert.deepEqual(await sample(),[]);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.sheet').count(),0);
    await page.evaluate(id=>__ws.focusSession(id),ids.id);
    await page.waitForFunction(id=>__ws.text(id)?.includes('cue three'),ids.id);
    await page.evaluate(()=>__ws.command('find'));
    const field = page.getByRole('textbox',{name:'Find in terminal',exact:true});
    await field.fill('cue');
    await page.locator('.terminal-find [role=status]').getByText('1 of 3').waitFor();
    await field.press('Enter');
    assert.equal(await page.locator('.terminal-find [role=status]').textContent(),'2 of 3');
    await field.press('Shift+Enter');
    assert.equal(await page.locator('.terminal-find [role=status]').textContent(),'1 of 3');
    await field.fill('missing');
    assert.equal(await page.locator('.terminal-find [role=status]').textContent(),'No matches');
    assert.equal(await page.locator('.scrim').count(),0);
    await field.press('Escape');
    await page.waitForFunction(()=>document.activeElement.closest('.xterm'));
    await page.evaluate(()=>__ws.command('project-tab'));
    const facts = page.getByRole('group',{name:'The project'});
    await facts.getByRole('link', { name: '1 part', exact: true }).waitFor();
    assert.match(await facts.textContent(), /1 part, 0 drawn/);
    // “Same page”, 3.5: no stage word stands anywhere in the window, the sidebar included.
    assert.equal(await page.locator('.side-stage').count(),0);
    for (const word of ['Vision','Plan','Build']) assert.ok(!(await page.locator('.tree').innerText()).split(/\s+/).includes(word),'the sidebar names a stage: '+word);
    assert.equal(await page.locator('.spark').count(),0);
    await facts.getByRole('link',{name:/packages?$/}).click();
    await page.getByRole('region',{name:'Packages',exact:true}).getByRole('button',{name:'Open package',exact:true}).first().click();
    const part = plan.items[1].element;
    await page.getByRole('tab',{name:'Project',exact:true}).waitFor();
    assert.equal(await page.getByRole('tab',{name:part.name,exact:true}).count(),0, 'The plan tab keeps its own name inside a part');
    assert.equal(await page.locator('.path-heading h1 button').count(),3);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.path-heading h1 button').count(),3);
    assert.equal(await page.locator('.project-path .path-picker > button.path-step').getAttribute('aria-label'), 'View: List');
    await page.keyboard.press('Escape');
    await page.locator('.project-board').waitFor();
    await page.locator('[data-part]').first().dblclick();
    await page.locator('.path-heading h1 button').first().click();
    const board = page.locator('.project-board');
    await board.waitFor();
    await page.setViewportSize({width:360,height:760});
    await waitPlaneSettled(page);
    const pane = await board.boundingBox();
    const purpose = await page.locator('[data-board-key="purpose"]').boundingBox();
    assert(purpose.x>=pane.x && purpose.x+purpose.width<=pane.x+pane.width+1,'opening keeps the purpose readable in its pane: '+JSON.stringify({pane,purpose}));
    await page.locator('.board-fit').dispatchEvent('click');
    for (const card of await page.locator('[data-board-key]').all()) {
      const box = await card.boundingBox();
      assert(box.x>=pane.x-1 && box.x+box.width<=pane.x+pane.width+1);
    }
    await page.evaluate(id => __ws.open({kind:'review',thought:id,report:true}), ids.thought);
    const reportPane = page.locator('.pane').filter({has:page.locator('.result-pane')});
    await reportPane.locator('.result-pane').waitFor();
    assert.equal(await reportPane.locator('.strip').count(),0, 'Opening the result keeps one copy of its content.');
    assert.deepEqual(page.errors,[]);
  } finally { await context.close(); }
  records.prefs.push({id:'speech_by',value:{server:'https://service.test',model:'fixture'},rev:3});
  const background = await open(browser,{label:'workspace',records,url,dpr:1});
  try {
    await background.evaluate(()=>{__fake.emit({do:'capture-down'});__fake.emit({do:'capture-up'});});
    await background.waitForFunction(()=>__fake.shown.at==='capture:new-task');
    if (browser.browserType().name() === 'chromium') {
      await microphone(background, {hz:440,gain:0.5});
      await background.reload();
      await workspaceReady(background);
      await background.evaluate(project => {
        localStorage.setItem('align52.lastProject', project);
        __fake.emit({do:'capture-down'});
      }, id);
      await background.waitForFunction(() => __speech.live(), null, { timeout: 0 });
      await background.waitForFunction(() => { const a = __speech.audio?.(); return !!a && a.frames >= a.rate * 0.15; }, null, { timeout: 0 });
      await background.evaluate(() => __fake.emit({do:'capture-up'}));
      await background.waitForFunction(() => !__speech.live(), null, { timeout: 0 });
      await background.waitForFunction(() => __fake.records.thoughts.some(t => t.source === 'voice'), null, { timeout: 0 });
      assert.equal(await background.evaluate(() => __fake.shown?.at),undefined);
      assert.equal(await background.evaluate(() => __fake.records.thoughts.find(t => t.source === 'voice').project_id), id);
    }
    assert.deepEqual(background.errors,[]);
  } finally {await background.context().close();}
}
(async()=>{
  const server=await serve(path.join(root,'ui/dist'));
  try {
    for(const engine of require('./check-engines.cjs')(process.argv.includes('--record') ? [chromium,webkit] : [webkit])){
      const browser=await engine.launch(engine===chromium ? {args:['--autoplay-policy=no-user-gesture-required','--disable-audio-output']} : {});
      try {
        const blank = await browser.newPage();
        try {
          await assert.rejects(workspaceReady(blank, 100), /Timeout/, 'A missing snapshot must fail the check before it takes pictures.');
          await blank.evaluate(() => { window.__ws = {ui: {ready: true}}; });
          await workspaceReady(blank);
          await assert.rejects(settingsRowsReady(blank, 50), /Settings never finished/);
          await blank.setContent('<div class="set-pane"><div class="set">Saved settings</div></div>');
          await settingsRowsReady(blank);
        } finally { await blank.close(); }
        await check(browser,server.url,false);
        if(engine===chromium && process.argv.includes('--record')) await check(browser,server.url,true);
      } finally {await browser.close();}
      console.log(engine.name()+' passed the frame, navigation, scrollback, board and background capture checks.');
    }
  } finally {await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
