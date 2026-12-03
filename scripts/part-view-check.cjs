// Drive the built project pane and check its saved order by reading the disposable core again.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium, webkit } = require('playwright');
const { temporaryFolder } = require('./test-folder.cjs');
const { checkRecordHover, LINE } = require('./record-hover.cjs');
const { planService } = require('./project-surface-check.cjs');
const { scene, open, serve } = require('./motion-pages.cjs');

// Compare actual rendered pixels. Invisible ground gives the same unmoving board without the pointer ink.
async function checkDotPixels(page, ground, x, y) {
  const clip = {x:Math.floor(x-86), y:Math.floor(y-86), width:172,height:172};
  const sample = async () => (await page.screenshot({clip,scale:'css'})).toString('base64');
  const lit = await sample();
  await ground.evaluate(el => el.style.visibility='hidden');
  const base = await sample();
  await ground.evaluate(el => el.style.removeProperty('visibility'));
  const result = await page.evaluate(async ({lit,base,cx,cy}) => {
    async function pixels(encoded) {
      const img=new Image();img.src='data:image/png;base64,'+encoded; await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);return ctx.getImageData(0,0,img.width,img.height).data;
    }
    const [on,off]=await Promise.all([pixels(lit),pixels(base)]);
    let count=0,far=0,longest=0,run=0;
    for(let y=0;y<172;y++) for(let x=0;x<172;x++) {
      if(!x) run=0;
      const at=(y*172+x)*4;
      if(Math.abs(on[at]-off[at]) + Math.abs(on[at+1]-off[at+1]) + Math.abs(on[at+2]-off[at+2]) < 6) {run=0;continue;}
      count++;
      if(Math.hypot(x+.5-cx,y+.5-cy)>85) far++;
      // A bloom would fill the spaces between dots.
      longest=Math.max(longest,++run);
    }
    return {count,far,longest};
  },{lit,base,cx:x-clip.x,cy:y-clip.y});
  assert.ok(result.count>1 && result.count<1200 && !result.far && result.longest<=4,JSON.stringify(result));
}

async function photographField(page, field, base) {
  const b=await field.boundingBox(), size=page.viewportSize();
  const width=Math.min(250,size.width), height=158;
  const x=Math.max(0,Math.min(size.width-width,Math.round(b.x+b.width/2-width/2)));
  const y=Math.max(0,Math.min(size.height-height,Math.round(b.y+b.height/2-height/2)));
  await page.screenshot({path:base,clip:{x,y,width,height},scale:'css',caret:'initial'});
}
async function boardFields(page,engine,width,out) {
  await page.locator('.path-up').click();
  const board=page.locator('.project-board'), rect=await board.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.wheel(0,2400);await board.focus();await page.keyboard.press('p');
  for(const [i,pen] of ['diamond','box','ellipse','text'].entries()) {
    await page.locator('.board-ink-tools [data-pen="'+pen+'"]').click();
    const x=rect.x+rect.width*.56, y=rect.y+rect.height*.60;
    await page.mouse.move(x,y);await page.mouse.wheel(0,1200);
    await page.mouse.click(x,y);
    const field=page.locator('.shape-writing');await field.fill(['Ready','Brew','Done','Tea timer'][i]);
    const style=await field.evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).boxShadow]);
    if(pen==='text') assert.notEqual(style[0],'rgba(0, 0, 0, 0)');
    else {
      assert.deepEqual(style,['rgba(0, 0, 0, 0)','none']);
      assert.equal(await field.getAttribute('placeholder'),null);
    }
    if(out) await photographField(page,field,path.join(out,engine+'-'+width+'-board-'+pen+'.png'));
    await field.press('Enter');await field.waitFor({state:'detached'});
  }
}
async function canvasFields(browser,url,engine,width,out) {
  for (const [index,pen] of ['diamond','box','ellipse','text'].entries()) {
    const page=await require('./state-pictures.cjs').visit(browser,url,'pad','empty');
    try {
      await page.setViewportSize({width,height:820});
      const canvas=page.getByLabel('Drawing canvas');
      await page.locator('[data-pen="'+pen+'"]').click();
      const point=await canvas.evaluate(el=>{
        const pos=new DOMPoint(290,200).matrixTransform(el.getScreenCTM());
        return {x:pos.x,y:pos.y};
      });
      await page.mouse.click(point.x,point.y);
      const field=page.getByRole('textbox',{name:pen==='text'?'Drawing label':'Words in the shape'});
      await field.fill(['Ready','Brew','Done','Tea timer'][index]);
      if(pen!=='text') {
        assert.equal(await field.getAttribute('placeholder'),null);
        const tint=await field.evaluate(e=>[getComputedStyle(e).backgroundColor,getComputedStyle(e).boxShadow]);
        assert.deepEqual(tint,['rgba(0, 0, 0, 0)','none']);
      }
      if(out) {
        await page.screenshot({path:path.join(out,engine+'-'+width+'-'+pen+'.png'),scale:'css'});
        await photographField(page,field,path.join(out,engine+'-'+width+'-pad-'+pen+'.png'));
      }
      await field.press('Enter');
    } finally {await page.context().close();}
  }
}

async function checkSelectedFocus(row) {
  const line=row.locator('.plan-line');
  await line.press('Tab');
  await row.page().keyboard.press('Shift+Tab');
  const style=await line.evaluate(el=>({
    focus:el.matches(':focus-visible'),
    inner:getComputedStyle(el).outlineStyle,
    edge:getComputedStyle(el.parentElement).outlineStyle,
  }));
  assert.deepEqual(style,{focus:true,inner:'none',edge:'solid'},'Keyboard focus surrounds the sentence and its keys');
}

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
  // “Same page”: an agent's rule stands on a ground; a line of the plan's parts is evidence enough here.
  for (const [i,words] of decisions.entries()) cli('--as',i === 2 ? 'claude' : 'codex','decide','--at',part,words,'--because','.tasktap/project/parts.md:1');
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
    if (!out) return;
    const base=path.join(out,engine+'-'+width+'-'+name);
    await page.screenshot({path:base+'.png',scale:'css'});
    // Keep the connector and both adjoining boxes in the insertion photographs.
    const tool = ['arrow','insert-step'].includes(name) ? 'flow' : ['divider','insert-row'].includes(name) ? 'decision' : '';
    if (tool) {
      const group = page.locator('section[data-tool="'+tool+'"]');
      await group.scrollIntoViewIfNeeded();
      if (name === 'divider') await group.getByRole('button',{name:'Add a decision after '+decisions[0],exact:true}).hover();
      await group.screenshot({path:base+'-section.png',animations:'disabled',caret:'initial'});
    }
    if (['selected-row','guide','change-row','divider','insert-row'].includes(name)) {
      const section=await page.locator('section[data-tool=decision]').boundingBox();
      const pane=await page.locator('.project-page').boundingBox();
      const y=Math.max(Math.ceil(pane.y),Math.floor(section.y)-8), bottom=Math.min(Math.floor(pane.y+pane.height),Math.ceil(section.y+section.height)+8);
      fs.writeFileSync(base+'.crop',width+'x'+Math.max(1,bottom-y)+'+0+'+y);
    }
  };
  const button = name => page.getByRole('button',{name,exact:true});
  // The flow section's steps; a part with a canvas also shows its flow board's thumbnail in its List.
  const nodes = page.locator('.part-flow .flow-node');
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
    const x = Math.min(rect.x + rect.width * .8, width-87), y = rect.y + rect.height * .68;
    await page.mouse.move(x,y);
    await ground.waitFor();
    for (let i=0;i<3;i++) {
      if (i) await board.dispatchEvent('wheel',{ctrlKey:true,deltaY:i===1?-34:80,clientX:x,clientY:y});
      const grid = await ground.evaluate(el=>{
        const g=getComputedStyle(el), b=getComputedStyle(el.parentElement);
        return [g.maskSize.split(',')[0],b.backgroundSize,g.maskPosition.split(',')[0],b.backgroundPosition,g.maskComposite];
      });
      assert.equal(grid[0],grid[1]);assert.equal(grid[2],grid[3]);assert.match(grid[4],/intersect/);
      await checkDotPixels(page,ground,x,y);
      await shot('ground-'+i);
      if (out) await page.screenshot({path:path.join(out,engine+'-'+width+'-ink-'+i+'.png'),
        clip:{x:Math.floor(x-86),y:Math.floor(y-86),width:172,height:172},scale:'css'});
    }
    await page.emulateMedia({reducedMotion:'reduce'});await ground.waitFor({state:'hidden'});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await board.dispatchEvent('pointermove',{pointerType:'touch',clientX:x,clientY:y});
    await ground.waitFor({state:'hidden'});
    await page.locator('[data-part="'+part+'"]').dblclick();
    // “Same page”: a part with steps opens as its canvas; its List holds the part view this check edits in.
    await page.locator('.part-view-switch button',{hasText:'List'}).click();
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
    await checkSelectedFocus(detail);
    const join=button('Add a step between Start timer and Pour water');
    await join.hover(); await shot('arrow'); await join.click(); await shot('insert-step');
    await keepStep('Warm cup','Warm the cup with a little water.');
    assert.deepEqual(await readOrder('step'),['Choose tea','Start timer','Warm cup','Pour water','Ring once']);
      await nodes.nth(1).focus();await page.keyboard.press('Tab');await page.keyboard.press('Enter');
      await page.getByRole('textbox',{name:'Step name'}).press('Escape');
      await button('Add a step after Ring once').click();await page.getByRole('textbox',{name:'Step name'}).press('Escape');
    await nodes.last().focus();await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.className),'flow-arrow');
    await page.keyboard.press('Enter');
    await keepStep('Serve','Pour the tea into the cup.');
    assert.equal((await readOrder('step')).at(-1),'Serve');
    await section.locator('.section-toggle').click();
    const rows=section.locator('.plan-line');
    await rows.nth(1).click();
    // “Keys that say their outcome”: the rule an agent added is removed by its key and has nothing to compare; while
    // the key has the pointer, the row shows as about to go.
    const added=rows.nth(1).locator('..');
    assert.deepEqual(await added.locator('.row-keys .btn').evaluateAll(b=>b.map(e=>e.textContent)),['Change','Remove this rule⌥⌘Z']);
    assert.equal(await button('Show what changed').count(),0,'an added rule offers a comparison');
    await added.locator('.take-back').hover();
    assert.equal(await added.getAttribute('data-outcome'),'leaves');
    assert.equal(await added.locator('.plan-line .sentence').evaluate(e=>getComputedStyle(e).textDecorationLine),'line-through');
    await page.mouse.move(0,0);
    await shot('selected-row');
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
    await checkSelectedFocus(section.locator('.plan-row.selected'));
    const boundary = await button('Add a decision after '+decisions[0]).locator('.insert-line').boundingBox();
    const previous = await rows.first().locator('..').boundingBox(), selected = await rows.nth(1).boundingBox();
    assert.ok(Math.abs(boundary.y-previous.y-previous.height)<=1 && Math.abs(boundary.y-selected.y)<=1);
    await shot('divider');await button('Add a decision after '+decisions[0]).click();
    await words.fill('Rinse the pot.');await shot('insert-row');await words.press('Enter');await draft.waitFor({state:'detached'});
    await button('Add a decision after '+decisions[0]).focus();await page.keyboard.press('Enter');await words.press('Escape');
    await button('Add a decision at the top').click();await words.press('Escape');
    await section.locator('.section-toggle').focus();await page.keyboard.press('Tab');await page.keyboard.press('Enter');
    await words.fill('Use filtered water.');await words.press('Enter');await draft.waitFor({state:'detached'});
    assert.deepEqual(await readOrder('decision'),['Use filtered water.',decisions[0],'Rinse the pot.',...decisions.slice(1)]);
    await section.locator('.section-toggle').click();await page.keyboard.press('4');await words.waitFor();
    await words.press('Escape');
    // Save the complementary pointer and keyboard paths too, then read the files again.
    await nodes.nth(1).focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
    await keepStep('Check cup','Check the cup for tea.');
    await button('Add a step after Serve').click(); await keepStep('Clear cup','Clear the tea cup.');
    assert.deepEqual(await readOrder('step'),['Choose tea','Start timer','Check cup','Warm cup','Pour water','Ring once','Serve','Clear cup']);
    await button('Add a decision at the top').click();await words.fill('Measure the tea.');await words.press('Enter');
    await draft.waitFor({state:'detached'});
    const middle=button('Add a decision after '+decisions[0]);
    await middle.focus();await page.keyboard.press('Enter');await words.fill('Weigh the leaves.');await words.press('Enter');
    await draft.waitFor({state:'detached'});
    assert.deepEqual(await readOrder('decision'),['Measure the tea.','Use filtered water.',decisions[0],'Weigh the leaves.','Rinse the pot.',...decisions.slice(1)]);
    await nodes.nth(1).click();await page.keyboard.press('1');await keepStep('Read dial','Read the dial.');
    assert.equal((await readOrder('step'))[2],'Read dial');
    await page.locator('.path-up').click();await page.locator('[data-part="'+part+'"]').dblclick();
    await page.locator('.part-view-switch button[aria-pressed=true]').waitFor();
    await nodes.nth(1).waitFor();
    const mark=nodes.nth(1).getByRole('img',{name:'Written by Codex, seen',exact:true});
    await mark.waitFor();assert.equal(await mark.getAttribute('data-new'),null);
    await nodes.nth(1).click();assert.equal(await button('Show what changed').count(),0);
    await nodes.nth(1).press('Enter');assert.equal(await detail.count(),0);
    await boardFields(page,engine,width,out);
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
          await canvasFields(browser,server.url,engine,width,out);
          // A row with no delivery mark gives the floating key the very end of the row.
          const record = await require('./state-pictures.cjs').visit(browser,server.url,'record','normal');
          try {
            await record.setViewportSize({width,height:820});
            const row = record.locator('.record-row').filter({hasText:'drew the rehearsal sequence'});
            await row.waitFor();
            assert.equal(await row.locator('.delivery-ring').count(),0);
            if (out) await record.screenshot({path:path.join(out,engine+'-'+width+'-record.png'),scale:'css'});
            await checkRecordHover(row);
            // “Craft”: the line is a surface whose head is the line; with no ring its key takes the head's end.
            const key = row.locator(LINE).locator('.take-back');
            const head = row.locator(LINE).locator('.craft-head');
            const box = await key.boundingBox(), line = await head.boundingBox(), pad = await head.evaluate(el => parseFloat(getComputedStyle(el).paddingRight));
            assert.ok(Math.abs(box.x + box.width - (line.x + line.width - pad)) <= 1, 'Take back aligns with the row end');
            await record.mouse.move(0,0);
            await row.focus();
            assert.ok(await key.isVisible(), 'Keyboard focus on the row reveals Take back');
            // Option-Tab includes buttons in the Mac WebKit fixture’s keyboard navigation.
            await record.keyboard.press(engine === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab');
            assert.ok(await key.evaluate(el => el === document.activeElement));
          } finally {await record.context().close();}
          if (out) {
            for (const screen of ['package','challenge','vision','part']) {
              const page=await require('./state-pictures.cjs').visit(browser,server.url,screen,'one');
              try {
                await page.setViewportSize({width,height:820});
                await page.screenshot({path:path.join(out,engine+'-'+width+'-'+screen+'.png'),scale:'css'});
              } finally {await page.context().close();}
            }
          }
        }
      } finally {await browser.close();}
    }
  } finally {await server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
