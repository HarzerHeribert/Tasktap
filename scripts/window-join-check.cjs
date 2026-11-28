// Final window join. Exercise the controls that a static state picture cannot prove.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const { open, serve } = require('./motion-pages.cjs');
const { fixture } = require('./craft-scenes.cjs');
const { visit } = require('./state-pictures.cjs');
const viewport = {width:360,height:760};
const button = (page, name) => page.getByRole('button',{name,exact:true});
async function picture(page, name) {
  const dir = process.env.TASKTAP_JOIN_PICTURES;
  if (!dir) return;
  fs.mkdirSync(dir,{recursive:true});
  await page.screenshot({path:path.join(dir,engine.name()+'-'+name+'.jpg'),animations:'disabled'});
}
async function insideWindow(locator) {
  const box = await locator.boundingBox();
  assert(box && box.width >= 24 && box.x >= 0 && box.x + box.width <= viewport.width + 1, 'Control fits in the window');
  return box;
}
async function run(browser, url) {
  async function screen(name, state, exercise, prepare) {
    const page = await visit(browser,url,name,state,prepare);
    try {
      await page.setViewportSize(viewport);
      await page.emulateMedia({reducedMotion:'reduce'});
      // The deck lays out its panes on the frame following the observed window resize.
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      await exercise(page);
      assert.deepEqual(page.errors,[]);
      console.log('passed',name,state);
    } finally {await page.context().close();}
  }
  await require('./plan-control-check.cjs')(browser,url);
  await require('./popup-check.cjs').popupChecks(browser,url);
  const records = fixture('many','home').records;
  const ground = async page => assert(await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const token = document.createElement('span');
    token.style.backgroundColor = 'var(--bg)';
    document.body.append(token);
    const expected = getComputedStyle(token).backgroundColor;
    token.remove();
    return expected !== 'rgba(0, 0, 0, 0)' && style.backgroundColor === expected;
  }), 'The workspace paints the token ground while waiting and connected');
  const boot = async options => {
    const page = await open(browser,{url, label:'workspace',dpr:1, viewport, ...options});
    await ground(page);
    return page;
  };
  let p = await boot({records:{...records,protocolVersion:0,coreStatus:{v:[0,0],build:'earlier build',terminals:2}}});
  try {
    await p.getByText('Running core earlier build',{exact:true}).waitFor();
    const build = await p.getByText('Running core earlier build',{exact:true}).boundingBox();
    const count = await p.getByText('2 live sessions',{exact:true}).boundingBox();
    assert(count.y >= build.y+build.height,'The core build and session count occupy separate lines');
    const banner=await p.locator('.core-update').boundingBox();
    const inset=await p.locator('.waiting-core').evaluate(el=>parseFloat(getComputedStyle(el).paddingTop));
    assert(Math.abs(banner.y-inset-(viewport.height-2*inset-banner.height)/3)<1);
    const end=button(p,'Restart now (ends 2 sessions)'), wait=button(p,'Wait for sessions to end');
    const restartBox=await end.boundingBox();
    const color=key=>key.evaluate(el=>getComputedStyle(el).color);
    const fill=key=>key.evaluate(el=>getComputedStyle(el).backgroundColor);
    const red=await color(end);
    assert.notEqual(red,await color(wait));
    assert.equal(Math.round((await end.boundingBox()).y),Math.round((await wait.boundingBox()).y));
    await end.hover();
    assert.equal(await color(end),red);
    const hover=await fill(end);
    await p.mouse.down();
    assert.equal(await color(end),red);
    assert.notEqual(await fill(end),hover,'Press deepens the destructive key');
    await p.mouse.move(0,0);
    await p.mouse.up();
    assert.deepEqual(await p.evaluate(()=>__fake.retirements ?? []),[]);
    assert(!await p.evaluate(()=>__fake.calls.includes('sub')));
    await button(p,'Wait for sessions to end').click();
    await p.getByText('Waiting for sessions to end').waitFor();
    const after=await p.locator('.core-update').boundingBox();
    assert.deepEqual(after,banner,'Waiting leaves the restart panel in place');
    assert.deepEqual(await end.boundingBox(),restartBox,'Waiting leaves the restart key in place');
    await p.evaluate(()=>__fake.records.coreStatus.terminals=1);
    await button(p,'Restart now (ends 2 sessions)').click();
    assert.deepEqual(await p.evaluate(()=>__fake.retirements),['idle']);
    await button(p,'Restart now (ends 1 session)').click();
    await p.getByText('Restarting the core…').waitFor();
    assert.equal(await color(button(p,'Restart now (ends 1 session)')),red);
    assert.deepEqual(await p.evaluate(()=>__fake.retirements),['idle','now']);
    console.log('passed incompatible welcome, wait, changed count and explicit restart');
  } finally {await p.context().close();}
  p=await boot({records:{...records,glance:{...records.glance,retiring:true},coreStatus:{v:[1,1],build:'compatible build',terminals:2}}});
  try {
    await p.getByText('Running core compatible build',{exact:true}).waitFor();
    assert((await p.locator('.dashboard').boundingBox()).height>400);
    assert.deepEqual(await p.evaluate(()=>__fake.retirements ?? []),[]);
  } finally {await p.context().close();}
  p=await boot({records:{...records,protocolVersion:0,coreStatus:{v:[4,5],build:'newer build',terminals:2}}});
  try {
    await p.getByText('The running core needs a newer version of Tasktap').waitFor();
    assert.equal(await p.locator('.core-update button').count(),0);
  } finally {await p.context().close();}
  p=await boot({records,init:() => {
    const add=window.setInterval, clear=window.clearInterval;
    window.homeTimers=new Set();
    window.setInterval=function(fn,ms,...rest){const id=add(fn,ms,...rest); if(ms===30000) homeTimers.add(id); return id;};
    window.clearInterval=function(id){homeTimers.delete(id); clear(id);};
    window.hideHome=value=>{Object.defineProperty(document,'hidden',{configurable:true,value});document.dispatchEvent(new Event('visibilitychange'));};
  }});
  try {
    await p.evaluate(()=>__ws.show('home'));
    await p.waitForFunction(()=>homeTimers.size===1);
    await p.evaluate(()=>hideHome(true));
    assert.equal(await p.evaluate(()=>homeTimers.size),0);
    await p.evaluate(()=>hideHome(false));
    await p.waitForFunction(()=>homeTimers.size===1);
    await p.evaluate(()=>__ws.command('settings'));
    await p.waitForFunction(()=>homeTimers.size===0);
    console.log('passed hidden, visible and covered Home clock');
  } finally {await p.context().close();}
  await screen('home','many',async p=>{
    await p.setViewportSize({width:1100,height:760});
    const scratch=p.locator('.tree > :last-child .name .lbl');
    assert.equal(await scratch.innerText(),'My loose sessions');
  },({records})=>{records.projects.find(r=>r.kind==='scratch').name='My loose sessions';});
  await screen('part','many',async p=>{
    const heading=p.locator('.path-heading h1');
    for (const [value,size] of [['small',18],['default',20],['large',23]]) {
      await p.evaluate(value=>__ws.call('put',{c:'prefs',id:'text_size',patch:value}),value);
      await p.waitForFunction(size=>getComputedStyle(document.querySelector('.path-heading h1')).fontSize===size+'px',size);
      assert(await heading.isVisible());
    }
  });
  await screen('earlier','many',async p=>{
    assert.equal(await p.locator('.light,.band').count(),0);
    await p.setViewportSize({width:720,height:760});
    for (const [size,scale] of [['small',.92],['default',1],['large',1.15]]) {
      await p.evaluate(value=>__ws.call('put',{c:'prefs',id:'text_size',patch:value}),size);
      await p.waitForFunction(scale=>Number(getComputedStyle(document.documentElement).getPropertyValue('--ts'))===scale,scale);
      const columns = await p.locator('.hr.task:has(time)').evaluateAll(rows=>rows.map((row,i)=>{
        const time=row.querySelector('time'), original=time.textContent;
        time.textContent=i%2 ? '23:59' : '12:14 AM';
        const range=document.createRange(); range.selectNodeContents(time);
        const track=time.getBoundingClientRect(), text=range.getBoundingClientRect();
        const project=row.querySelector('.hr-p').getBoundingClientRect();
        time.textContent=original;
        return {fits:text.left>=track.left-1 && text.right<=track.right+1,width:track.width, projectEnd:row.getBoundingClientRect().right-project.right};
      }));
      assert(columns.length>=2 && columns.every(c=>c.fits && Math.abs(c.width-columns[0].width)<1 && Math.abs(c.projectEnd-columns[0].projectEnd)<1),size+' Earlier clock and project columns');
    }
    await p.locator('#find-thought').focus();
    await p.keyboard.press('Meta+[');
    await p.getByRole('status').filter({hasText:'working'}).first().waitFor();
    const status = await p.locator('.rail-l').innerText();
    assert(status.includes('need you') && status.includes('new result'));
  });
  for (const [route,state,selector] of [['vision','longest','.vision-line'],['package','failing','.brief-line']]) {
    await screen(route,state,async page=>{
      const rows=page.locator(selector);
      assert.equal(await rows.count(),4);
      for (const row of await rows.all()) {
        assert(await row.evaluate(el=>{
          const style=getComputedStyle(el), value=el.querySelector('button').getBoundingClientRect();
          const top=el.getBoundingClientRect().top+parseFloat(style.borderTopWidth)+parseFloat(style.paddingTop);
          return Math.abs(top-value.top)<1;
        }), 'A multiline control starts at its row’s inset');
      }
    });
  }
  await screen('terminal','longest',async page=>{
    const question=page.locator('.question-toggle').first();
    const collapsed=await question.evaluate(el=>el.offsetHeight/parseFloat(getComputedStyle(el).lineHeight));
    assert.equal(collapsed,3,'A long terminal question occupies three lines until opened');
    await question.press('Enter');
    assert(await question.evaluate(el=>el.offsetHeight>3*parseFloat(getComputedStyle(el).lineHeight)));
    await question.press('Enter');
    const answer=page.locator('.ask-pane .ans').first();
    const fits=()=>answer.evaluate(el=>el.lastElementChild.getBoundingClientRect().right<=el.getBoundingClientRect().right);
    assert(await fits(),'The short answer label stays inside the pane');
    await answer.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowUp');
    assert(await fits(),'The focused answer wraps inside its pane');
    assert(await answer.locator('span').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  });
  await screen('result','one',async page=>{
    const image=page.getByRole('region',{name:'Package result'}).locator('.package-picture img');
    assert(await image.evaluate(el=>el.complete && el.naturalWidth>0),'A delayed picture stream follows its open reply');
  },({records})=>{records.lateMs=75;});
  for (const [route,state,selector] of [['session','longest','.tn-t'],['reply','one','.sheet .qp']]) {
    await screen(route,state,async page=>{
      const paragraphs=page.locator(selector);
      await paragraphs.first().waitFor();
      for (const paragraph of await paragraphs.all()) {
        assert(await paragraph.evaluate(el=>{
          const height=el.offsetHeight;
          el.style.textWrapStyle='auto';
          const wrapped=el.offsetHeight;
          el.style.removeProperty('text-wrap-style');
          return height===wrapped;
        }),'Long dialog prose fits the usual number of lines at large text');
      }
    },({records})=>{
      records.prefs=records.prefs.filter(p=>p.id!=='text_size').concat({id:'text_size',value:'large',rev:100});
    });
  }
  await screen('send','many',async p=>{
    const dest=p.locator('.choices button').first();
    await dest.click();
    await p.getByText(/Tasktap could not send the task. Folder unavailable/).waitFor();
    await p.evaluate(()=>delete __fake.records.faults['thought.update']);
    await dest.click();
    await p.getByRole('dialog').waitFor({state:'detached'});
  },({records})=>{records.faults={'thought.update':'Folder unavailable'};});
  await screen('settings-about','one',async p=>{
    await p.getByText('Tasktap could not check for updates.').waitFor();
    await p.evaluate(()=>{delete __fake.records.faults['host.update'];__fake.records.checked={state:'current',version:'4.1'};});
    await button(p,'Check again').click();
    await p.getByText('Up to date').waitFor();
    // The host finished checking but the page missed its completion event.
    await p.evaluate(()=>{
      __fake.emit({do:'update',state:'looking'});
      __fake.records.update={state:'current',version:'4.2'};
    });
    await p.getByText('Checking…').waitFor();
    await p.getByText('Up to date').waitFor();
    await p.evaluate(()=>{
      __fake.records.faults['host.restart']='This host has no restart operation';
      __fake.emit({do:'update',state:'restart_failed',operation:'restart',version:'4.2',details:'Could not start the installed app.',why:'The update was installed, but Tasktap could not restart.'});
    });
    await button(p,'Restart Tasktap').click();
    await p.getByText('Quit Tasktap and open Tasktap again to finish the update.').waitFor();
    assert.equal(await p.evaluate(()=>__fake.updates.filter(a=>a.install).length),0);
  },({records})=>{records.faults={'host.update':'Update service unavailable'};});
  await screen('capture','empty',async p=>{
    const field=p.locator('#capture-input');
    assert.equal(await field.getAttribute('placeholder'),'Describe a task');
    assert.equal(await p.locator('.cap>.cap-agent').count(),0);
    const a=await field.boundingBox(), b=await p.locator('.task-actions').boundingBox();
    assert(b.y>=a.y+a.height-1);
    await picture(p,'composer');
  });
  await screen('preview','longest',async p=>{
    await p.evaluate(()=>__ws.menu.dry=true);
    await p.locator('.tab[data-id="cue-preview"]').click();
    const more=button(p,'Preview actions');
    await insideWindow(more);
    const header=await p.locator('.pv-h').boundingBox(), trigger=await more.boundingBox();
    assert(trigger.x+trigger.width<=header.x+header.width+1,'Preview actions fit their own header');
    await more.click();
    if (!await p.evaluate(()=>__ws.choose('Reload preview'))) {
      await p.keyboard.press('Escape');
      await p.getByRole('button',{name:/Reload preview/}).first().click();
    }
    await picture(p,'preview');
  });
  await screen('speech','longest',async p=>{
    await p.getByRole('radio',{name:'Another server'}).click();
    const field = p.getByRole('textbox',{name:'Address',exact:true});
    await field.fill('https://speech.example.test');
    const address=await insideWindow(field);
    assert(address.width>=160);
    await p.getByRole('textbox',{name:'Model',exact:true}).fill('rehearsal');
    await picture(p,'speech');
  });
  await screen('agent-menu','many',async p=>{
    const option=p.locator('.agent-options [data-agent="codex"]').first();
    await insideWindow(option);
    await option.focus();
    assert((await option.getAttribute('title')).includes('Codex'));
    assert.equal(await option.locator('.agent-name').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    for (const reading of await p.locator('.agent-options em').all())
      assert(await reading.evaluate(el=>el.closest('button').offsetHeight===28 && el.closest('button').title.includes(el.textContent)),
        'An agent reading keeps one row and its full text is available on hover');
    await picture(p,'agents');
    await option.press('Enter');
    await p.locator('.cap>.cap-agent').filter({hasText:'Codex'}).waitFor();
  });
  await screen('settle','empty',async p=>{
    await p.getByText('No changes to settle').waitFor();
    await picture(p,'settle');
    await p.getByRole('button',{name:/Close/}).last().click();
    await p.getByRole('dialog').waitFor({state:'detached'});
  });
  p=await boot({records:{...records,holdWelcome:true}});
  try {
    const key=p.locator('.bar .newt');
    await key.waitFor();
    await picture(p,'startup');
    assert(await key.isDisabled());
    assert.equal(await p.locator('.empty-home,.side .new-project').count(),0);
    await p.keyboard.press('Meta+n');
    assert.equal(await p.locator('#capture-input').count(),0);
    await p.evaluate(()=>__fake.welcome());
    await p.waitForFunction(()=>__ws.ui.ready);
    await ground(p);
    await key.click();
    await p.locator('#capture-input').fill('Write a task after startup');
    console.log('passed delayed startup and first connected task');

  } finally {await p.context().close();}
  await screen('welcome-projects','empty',async p=>{
    await button(p,'Open a folder…').click();
    await p.getByRole('heading',{name:'Open a project'}).waitFor();
    assert.equal(await p.evaluate(()=>__fake.picked.length),1);
  });
  await screen('welcome-agents','many',async p=>{
    const name=p.locator('.wc-r .t').first();
    await name.click();
    assert.equal(await p.locator('.wc-agent-detail').innerText(),await name.getAttribute('title'));
  });
  // A refused Stop must retain both the terminal and its original place.
  for (const background of [false,true]) await screen('terminal','many',async p=>{
    await p.setViewportSize({width:1100,height:760});
    const id=await p.evaluate(()=>{
      __ws.menu.dry=true;
      return [...__ws.records.sessions.values()].find(s=>s.project_id===__ws.ui.view && s.state==='working' && s.terminal_id).terminal_id;
    });
    await p.evaluate(id=>__ws.focusSession(id),id);
    const tab=p.locator('.tab[data-id="'+id+'"]');
    const side=p.locator('.srow[data-id="'+id+'"] .row');
    await tab.click();
    if (background) {
      await tab.click({button:'right'}); assert(await p.evaluate(()=>__ws.choose('Move to sidebar')));
      await tab.waitFor({state:'detached'});
      await side.click({button:'right'}); assert(await p.evaluate(()=>__ws.choose('Stop session')));
    } else await tab.locator('..').locator('.x').click();
    const row=p.locator('[data-ending="'+id+'"]');
    const readOrder=()=>p.locator(background?'.srow':'.tab').evaluateAll(all=>all.map(el=>el.dataset.id));
    const order=await readOrder();
    for (const key of await row.locator('[role=timer],button').all()) {
      assert(await key.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),'The split leaves the timer and both ending keys uncovered');
    }
    await p.evaluate(()=>__fake.records.faults={'terminal.stop':'Stop refused','thought.stop':'Stop refused'});
    await row.getByRole('button',{name:background?'Stop now':'Close now'}).click();
    await row.getByText(/Stop refused/).waitFor();
    assert.deepEqual(await readOrder(),order);
    assert.equal(await p.getByRole('dialog').count(),0);
    const retry=row.getByRole('button',{name:background?'Stop again':'Close again'});
    assert(await retry.evaluate(el=>el===document.activeElement),'Retry should keep focus; active element: '+await p.evaluate(()=>document.activeElement?.outerHTML.slice(0,160)));
    if (!background) assert(await retry.evaluate((el,id)=>{
      document.querySelector('.tab[data-id="'+id+'"]').click();
      el.focus();
      return new Promise(done=>requestAnimationFrame(()=>done(el===document.activeElement)));
    },id),'A pending tab activation respects the newly focused retry key');
    await p.evaluate(()=>__fake.records.faults={});
    await retry.click(); await row.waitFor({state:'detached'});
    if (!background) await tab.waitFor({state:'detached'});
  },({records})=>records.prefs.push({id:'before_ending',value:'countdown',rev:50}));
}
(async()=>{
  const site=await serve(path.resolve('ui/dist'));
  const browser=await engine.launch();
  // Home went with the realignment of 2026-11-28 (docs/rebuild-plan.md, "Terminals first"), and its layout check with it.
  try {await run(browser,site.url);} finally {await browser.close();await site.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
