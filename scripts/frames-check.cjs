// Package 23. Drive the controls in the built window. The host picker and
// microphone use the same disposable fixtures as the other surface checks.
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { serve, open, workspaceReady, settingsRowsReady } = require('./motion-pages.cjs');
const { fixture } = require('./craft-scenes.cjs');
const { microphone } = require('./page-microphone.cjs');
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
  page.setDefaultTimeout(5000);
  try {
    await page.locator('.new-project').click();
    assert.equal(await page.evaluate(() => __fake.picked.length),1);
    assert.equal(await page.getByRole('dialog').count(),0);
    const newTask = page.locator('.bar .newt');
    await newTask.focus();
    await newTask.press('Enter');
    const sheet = page.getByRole('dialog');
    await sheet.waitFor();
    const sample = () => page.locator('.sheet').evaluate(el => el.getAnimations().map(a => ({
      frames:a.effect.getKeyframes().map(f=>f.transform),time:a.effect.getTiming().duration
    })));
    // “Package 30”. Prism's popup arrives on the spring in --t-pane-in and leaves in --t-pane-out.
    assert((await sample()).some(a=>a.time===440 && a.frames[0].includes('scale(0.9)')), 'popup grows from its centre');
    await page.waitForTimeout(480);
    const pos = await sheet.boundingBox();
    const size = await page.evaluate(()=>({w:innerWidth,h:innerHeight}));
    assert(Math.abs(pos.x+pos.width/2-size.w/2)<1);
    assert(Math.abs(pos.y-(16+(size.h-32-pos.height)/3))<1);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.sheet[role=dialog]').count(),0, 'A dismissed popup immediately releases dialog focus.');
    assert((await sample()).some(a=>a.time===140 && a.frames[1].includes('.96')), 'popup shrinks back');
    await page.locator('.sheet').waitFor({state:'detached'});
    assert(await newTask.evaluate(el=>document.activeElement===el), 'Escape returns keyboard focus to New Task');
    if (record) {
      const clip = page.video();
      await page.close();
      await clip.saveAs(path.join(root,'output/rebuild/motion/popup.webm'));
      await clip.delete();
      return;
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('.bar .newt').click();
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
    const stages = page.getByRole('navigation',{name:'Project stages'});
    await stages.getByRole('button',{name:'Plan 0 of 1 part tested'}).waitFor();
    await page.locator('.side-stage').getByText('plan',{exact:true}).first().waitFor();
    assert.equal(await page.locator('.spark').count(),0);
    await stages.getByRole('button',{name:/Vision/}).click();
    await page.getByRole('region',{name:'Vision',exact:true}).getByText(plan.items[0].element.text).waitFor();
    await stages.getByRole('button',{name:/Build/}).click();
    await page.getByRole('region',{name:'Build',exact:true}).getByRole('button',{name:plan.items.find(i=>i.element.body.kind==='package').element.name,exact:true}).click();
    const part = plan.items[1].element;
    await page.getByRole('tab',{name:part.name,exact:true}).waitFor();
    assert.equal(await page.locator('.path-heading h1 button').count(),3);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.path-heading h1 button').count(),2);
    await page.keyboard.press('Escape');
    await page.locator('.project-board').waitFor();
    await page.locator('[data-part]').first().dblclick();
    await page.locator('.path-heading h1 button').first().click();
    const board = page.locator('.project-board');
    await board.waitFor();
    await page.setViewportSize({width:360,height:760});
    await page.waitForTimeout(120);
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
  const notch = await open(browser,{label:'notch',records,url,dpr:1});
  try {
    await notch.evaluate(()=>__fake.emit({do:'geometry',width:185,height:32,cutout:true,wing:0,corner:8}));
    await notch.evaluate(()=>__fake.emit({do:'hover-enter'}));
    const count=notch.locator('.notch-count');
    await notch.keyboard.press('Tab');
    await count.locator('.prompt-count').focus();
    assert(await count.evaluate(el=>{
      const css=getComputedStyle(el), join=getComputedStyle(el,'::before');
      return css.borderBottomLeftRadius==='0px' && el.querySelector('button').matches(':focus-visible') && join.width==='8px' && join.pointerEvents==='none';
    }),'The count joins the housing with its own focus and hit area');
    await notch.evaluate(()=>__fake.emit({do:'geometry',width:104,height:20,cutout:false,wing:0}));
    await notch.waitForFunction(()=>!document.querySelector('.notch-count').hasAttribute('data-cutout'));
    assert(await count.evaluate(el=>getComputedStyle(el).borderBottomLeftRadius===getComputedStyle(el).borderBottomRightRadius),'The free-standing count keeps both corners');
    await count.locator('.prompt-count').click();
    assert.deepEqual(await notch.evaluate(()=>__fake.shown),{surface:'workspace',at:'question:'+ids.question});
    assert.equal(await notch.locator('#sheet,[role=dialog],textarea').count(),0);
    await notch.evaluate(()=>{__fake.emit({do:'capture-down'});__fake.emit({do:'capture-up'});});
    await notch.waitForFunction(()=>__fake.shown.at==='capture:new-task');
    if (browser.browserType().name() === 'chromium') {
      await microphone(notch, {hz:440,gain:0.5});
      await notch.reload();
      await notch.locator('.notch-count').waitFor();
      await notch.evaluate(project => {
        localStorage.setItem('tasktap.lastProject', project);
        __fake.emit({do:'capture-down'});
      }, id);
      await notch.waitForFunction(() => __hears() && __speech.live(), null, {timeout:5000});
      await notch.getByRole('status').getByText(records.projects.find(p => p.id === id).name).waitFor();
      await notch.setViewportSize({width:360,height:400});
      await notch.evaluate(() => __fake.emit({do:'geometry',width:185,height:32,cutout:true,offset:0}));
      const voiceBox = await notch.getByRole('status').boundingBox();
      assert(voiceBox.x + voiceBox.width <= 360, 'The voice target stays on the display.');
      await notch.waitForTimeout(300);
      await notch.evaluate(() => __fake.emit({do:'capture-up'}));
      await notch.waitForFunction(() => !__hears());
      await notch.waitForFunction(() => __fake.records.thoughts.some(t => t.source === 'voice'), null, {timeout:5000});
      assert.equal(await notch.evaluate(() => __fake.shown?.at),undefined);
      assert.equal(await notch.evaluate(() => __fake.records.thoughts.find(t => t.source === 'voice').project_id), id);
    }
    for (const planItem of [true,false]) {
      const pending = structuredClone(records);
      pending.questions = [];
      const result = {...records.thoughts[0],workdir:null,status:'done',read:false,mode:'ask',reason:null};
      pending.thoughts = [result];
      pending.homeNeeds = planItem ? {[id]:[{kind:'picture',key:'picture/timer',title:'Timer',question:null,agent:null}]} : {};
      const next = await open(browser,{label:'notch',records:pending,url,dpr:1});
      try {
        assert.equal(await next.locator('.prompt-count').count(),0);
        await next.getByRole('button',{name:'Open result for '+result.text}).click();
        assert.equal(await next.evaluate(() => __fake.shown.at),'report:'+result.id);
        assert(!await next.evaluate(() => __fake.calls.includes('home.needs')));
      } finally {await next.context().close();}
    }
    const quiet = fixture('empty','notch');
    const idle = await open(browser,{label:'notch',records:quiet.records,url,dpr:1});
    assert.equal(await idle.locator('button,[role=status]').count(),0);
    await idle.context().close();
    assert.deepEqual(notch.errors,[]);
  } finally {await notch.context().close();}
}
(async()=>{
  const server=await serve(path.join(root,'ui/dist'));
  try {
    for(const engine of [chromium,webkit]){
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
      console.log(engine.name()+' passed the frame, navigation, scrollback, board and notch checks.');
    }
  } finally {await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
