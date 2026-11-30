// Drive the built project pane and check its saved order by reading the disposable core again.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium, webkit } = require('playwright');
const { temporaryFolder } = require('./test-folder.cjs');
const { planService } = require('./project-surface-check.cjs');
const { scene, open, serve } = require('./motion-pages.cjs');

async function check(core, temp, browser, engine, width, url, out) {
  const records = scene('busy');
  const id = records.ids.projects.cuegrid;
  const folder = path.join(temp, engine + '-' + width);
  fs.mkdirSync(folder);
  Object.assign(records.projects.find(p => p.id === id), { name:'Tea studio', folder });
  await core.rpc('project.add', {id,folder});
  const cli = (...args) => execFileSync(core.exe, ['project', ...args], {
    cwd:folder, env:{HOME:path.join(temp,'home'),PATH:process.env.PATH}, encoding:'utf8'
  });
  const part = 'part/steep-timer';
  const initial = await core.rpc('plan.read',{project_id:id});
  await core.rpc('plan.write',{project_id:id,if_rev:initial.rev,edit:{kind:'write',after:null,
    element:{key:part,name:'Steep timer',text:'Brew each tea for the time on its card.',body:{kind:'part'},pictures:[]}}});
  for (const [who,name,words] of [
    ['','Choose tea','Read the steep time from the tea card.'],
    ['codex','Start timer','Count down from the time on the selected tea card.'],
    ['claude','Pour water','Start the steep when the water reaches the leaves.'],
    ['','Ring once','Sound the bell once when the steep ends.']
  ]) cli('--as',who || 'codex', 'step',name,'--at',part,'--says',words);
  const decisions = ['Keep the selected tea when the timer stops.',
    'Pause keeps the remaining time, even when the window is closed and the current tea card is opened again.',
    'Use the same bell for every tea.'];
  for (const [i,words] of decisions.entries()) cli('--as',i === 2 ? 'claude' : 'codex','decide','--at',part,words);
  // Out-of-session CLI commands have a writer of their own. Give the first and last step and first decision to the person.
  const read = () => core.rpc('plan.read',{project_id:id});
  for (const name of ['Choose tea','Ring once',decisions[0]]) {
    const plan = await read(); const e = plan.items.find(i => i.element.name === name).element;
    await core.rpc('plan.write',{project_id:id,if_rev:plan.rev,edit:{kind:'write',element:e,after:null}});
  }
  const page = await open(browser,{url,records,label:'workspace',viewport:{width,height:820},dpr:1,
    query:'?project='+id+'&tab=project',projectFixture:await core.connect()});
  page.setDefaultTimeout(5000);
  const shot = async name => {
    if (out) await page.screenshot({path:path.join(out,engine+'-'+width+'-'+name+'.png'),scale:'css'});
  };
  const button = name => page.getByRole('button',{name,exact:true});
  const nodes = page.locator('.flow-node');
  const section = page.locator('section[data-tool=decision]');
  const draft = page.locator('.entry-editor');
  const readOrder = async kind => (await read()).items.map(i=>i.element).filter(e=>e.body.kind===kind).map(e=>e.name);
  const keepStep = async (name,words) => {
    const field = page.getByRole('textbox',{name:'Step name'});
    await field.fill(name); await field.press('Tab');
    const desc = page.getByRole('textbox',{name:'Description'});
    assert.ok(await desc.evaluate(e=>e===document.activeElement));
    await desc.press('Shift+Tab'); assert.ok(await field.evaluate(e=>e===document.activeElement));
    await field.press('Enter'); await desc.fill(words); await desc.press('Enter');
    await draft.waitFor({state:'detached'});
  };
  try {
    const board = page.locator('.project-board');
    await board.waitFor();
    const ground = board.locator('.board-lit-dots');
    const rect = await board.boundingBox();
    const x = rect.x + rect.width * .8, y = rect.y + rect.height * .75;
    await page.mouse.move(x,y);
    await ground.waitFor();
    for (let i=0;i<3;i++) {
      if (i) await board.dispatchEvent('wheel',{ctrlKey:true,deltaY:i===1?-34:80,clientX:x,clientY:y});
      const grid = await ground.evaluate(el=>{
        const g=getComputedStyle(el), b=getComputedStyle(el.parentElement);
        return [g.maskSize.split(',')[0],b.backgroundSize,g.maskPosition.split(',')[0],b.backgroundPosition,g.maskComposite];
      });
      assert.equal(grid[0],grid[1]);assert.equal(grid[2],grid[3]);assert.match(grid[4],/intersect/);
      await shot('ground-'+i);
    }
    await page.emulateMedia({reducedMotion:'reduce'});await ground.waitFor({state:'hidden'});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await board.dispatchEvent('pointermove',{pointerType:'touch',clientX:x,clientY:y});
    await ground.waitFor({state:'hidden'});
    await page.locator('[data-part="'+part+'"]').dblclick();
    await nodes.nth(3).waitFor();
    assert.equal(await nodes.count(),4);
    assert.equal(await nodes.locator('.author-mark').count(),2);
    assert.equal(await section.locator('.section-toggle .author-mark[data-new]').count(),2);
    await shot('closed');
    await nodes.nth(1).click();
    const detail=page.locator('.part-flow .plan-row');
    assert.equal(await detail.locator('.sentence').innerText(),'Count down from the time on the selected tea card.');
    assert.ok(!(await detail.innerText()).includes('Start timer'));
    await shot('detail');
    await nodes.nth(1).press('ArrowRight');
    assert.equal(await nodes.nth(2).getAttribute('aria-pressed'),'true');
    await page.keyboard.press('Escape');
    assert.equal(await detail.count(),0);
    await nodes.nth(1).click();await button('Change').click();await shot('change-step');
    await page.keyboard.press('Escape');
    const join=button('Add a step between Start timer and Pour water');
    await join.hover(); await shot('arrow'); await join.click(); await shot('insert-step');
    await keepStep('Warm cup','Warm the cup with a little water.');
    assert.deepEqual(await readOrder('step'),['Choose tea','Start timer','Warm cup','Pour water','Ring once']);
    await nodes.last().focus();await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.className),'flow-arrow');
    await page.keyboard.press('Enter');
    await keepStep('Serve','Pour the tea into the cup.');
    assert.equal((await readOrder('step')).at(-1),'Serve');
    await section.locator('.section-toggle').click();
    const rows=section.locator('.plan-line');
    await rows.nth(1).click();await button('What changed').click();await shot('selected-row');
    const starts=await page.locator('.part-body .plan-line .sentence').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().left));
    assert.ok(Math.max(...starts)-Math.min(...starts)<1, 'The mark gutter aligns every sentence');
    if (out) {
      const guide=await page.addStyleTag({content:'.part-body{position:relative}.part-body::after{content:"";position:absolute;top:0;bottom:0;left:30px;border-left:1px dashed var(--tool-flow);pointer-events:none}'});
      await shot('guide');await guide.evaluate(e=>e.remove());
    }
    const words=page.getByRole('textbox',{name:'Decision',exact:true});
    await button('Change').click(); await shot('change-row');
    assert.ok(Math.abs((await words.boundingBox()).x+8-starts[0])<1);
    await words.press('Escape');
    await button('Add a decision after '+decisions[0]).hover();
    await shot('divider');await button('Add a decision after '+decisions[0]).click();
    await words.fill('Rinse the pot.');await words.press('Enter');await draft.waitFor({state:'detached'});
    await section.locator('.section-toggle').focus();await page.keyboard.press('Tab');await page.keyboard.press('Enter');
    await words.fill('Use filtered water.');await shot('insert-row');await words.press('Enter');await draft.waitFor({state:'detached'});
    assert.deepEqual(await readOrder('decision'),['Use filtered water.',decisions[0],'Rinse the pot.',...decisions.slice(1)]);
    await section.locator('.section-toggle').click();await page.keyboard.press('4');await words.waitFor();
    await words.press('Escape');
    assert.deepEqual(page.errors,[]);
    console.log(engine,width,'flow, persisted positions, selection, fields, gutters and board grid passed');
  } finally {await page.context().close();}
}

async function main() {
  const out=process.argv[2];
  if(out) fs.mkdirSync(out,{recursive:true});
  const server=await serve(path.join(__dirname,'../ui/dist'));
  try {
    for (const [engine,type] of Object.entries({chromium,webkit})) {
      const browser=await type.launch();
      try {
        for (const width of [360,720,1180]) {
          const temp=temporaryFolder();const core=await planService(temp);
          try {await check(core,temp,browser,engine,width,server.url,out);}
          finally {await core.close();}
        }
      } finally {await browser.close();}
    }
  } finally {await server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
