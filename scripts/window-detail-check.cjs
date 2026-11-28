// Interactions that a framed, static inventory picture cannot exercise.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const { visit } = require('./state-pictures.cjs');
const { photograph } = require('./look-window.cjs');
const { serve } = require('./motion-pages.cjs');
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const old = process.argv.includes('--before');
const save = (page,screen,state) => photograph(page,screen,state,engine.name());
async function run(browser,url) {
  const errors = [];
  async function at(screen,state,act,prepare) {
    let page;
    try {
      page = await visit(browser,url,screen,state,prepare);
      await page.emulateMedia({reducedMotion:'reduce'});
      await act(page);
      assert.deepEqual(page.errors,[]);
      console.log('passed',screen,state);
    } catch (e) {errors.push(screen+' '+state+' '+e);console.error(errors.at(-1));}
    finally {await page?.context().close();}
  }
  await at('terminal','many',async p => {
    await p.setViewportSize({width:360,height:760});
    const label = p.locator('.bar .crumb').first();
    if (!old) {
      await label.focus();
      await label.locator('.full-path').waitFor();
      assert((await label.boundingBox()).width >= 24);
      await label.hover();
    }
    await save(p,'terminal','project-path');
  });
  await at('agent-menu','many',async p => {
    const field = p.locator('#capture-input'), menu = p.locator('.agent-list:popover-open');
    await menu.waitFor();
    if (!old) {
      await p.setViewportSize({width:360,height:760});
      const b = await menu.boundingBox(), a = await field.boundingBox();
      assert(b.y+b.height <= a.y,'Agent menu covers the draft');
      await p.keyboard.press('ArrowDown');
      await p.keyboard.press('Escape');
      await menu.waitFor({state:'detached'});
      assert(await p.locator('.cap>.cap-agent').evaluate(e => e === document.activeElement));
      await field.press('Meta+j');
      const other = menu.getByRole('option').filter({hasText:'Codex'}).first();
      await other.hover(); await other.click();
      assert(await p.locator('.cap>.cap-agent').innerText().then(t => t.includes('Codex')));
      await field.fill('拍子 🎼  Проба  청음');
      await field.press('Meta+j'); await menu.waitFor();
    }
    await save(p,'agent-menu','selecting');
  });
  for (const screen of ['move','send','session','speech','reply','close-tab','close-workspace','stop','settle']) {
    await at(screen,'longest',async p => {
      await p.setViewportSize({width:360,height:760});
      const dialog = p.getByRole('dialog');
      await dialog.waitFor();
      if (!old) {
        const b = await dialog.boundingBox();
        assert(b.x >= 0 && b.x + b.width <= 360.5 && Math.abs(b.y - (16 + (760-32-b.height)/3)) < 2,'Dialog outside its one-third position');
        const controls = dialog.locator('button:visible:enabled,input:visible:enabled,textarea:visible:enabled,select:visible:enabled');
        const count = await controls.count();
        for (let i=0;i<count;i++) {
          const c = controls.nth(i);
          await c.focus();
          assert(await c.evaluate(el=>el===document.activeElement));
          await c.hover();
        }
        await p.keyboard.press('Tab'); await p.keyboard.press('Shift+Tab');
        assert(await dialog.evaluate(el => el.contains(document.activeElement)));
      }
      await p.keyboard.press('Escape');
      if (screen === 'speech') {
        // Not now returns to Voice in Settings. Escape then closes Settings.
        await p.getByRole('tab',{name:/Voice/}).waitFor();
        await p.keyboard.press('Escape');
      }
      await dialog.waitFor({state:'detached'});
      if (!old) await p.waitForFunction(()=>document.activeElement!==document.body);
    });
  }
  await at('earlier','many',async p => {
    const field = p.locator('#find-thought');
    await p.locator('[data-thought]').last().scrollIntoViewIfNeeded();
    await field.fill('청음 0999'); await p.waitForFunction(()=>document.querySelectorAll('[data-thought]').length===1);
    await save(p,'earlier','filtered');
    const name = await p.locator('[data-thought]').innerText();
    assert(name.includes('0999'));
    await field.fill('No fixture has these words');
    assert.equal(await p.locator('[data-thought]').count(),0);
    await field.fill(''); assert.equal(await p.locator('[data-thought]').count(),1000);
    await field.focus();
    await p.keyboard.press('Meta+[');
    await p.waitForFunction(() => __ws.ui.view === 'home');
  }, ({records,result}) => {
    records.thoughts=Array.from({length:1000},(_,i)=>({...result,id:'turn-'+i,status:'done',mode:'ask',workdir:null,
      read:true,session_id:null,text:'拍子 🎼  Проба  청음 '+String(i).padStart(4,'0'),updated:result.updated-i}));
    records.questions=[]; records.results=[];
  });
  await at('pad','one',async p => {
    assert.equal(await p.getByRole('dialog').count(),0);
    await p.locator('.scratch-bar [data-pen=text]').click();
    await p.locator('.scratch-ink').focus();
    await p.keyboard.press('Enter');
    const input=p.getByRole('textbox',{name:'Drawing label'});
    await input.fill('拍子 🎼'); await save(p,'pad','editing');
    await input.press('Enter'); await p.locator('.scratch-ink text').filter({hasText:'拍子 🎼'}).waitFor();
    const canvas=p.locator('.scratch-ink');
    const b=await canvas.boundingBox();
    await p.locator('.scratch-bar [data-pen=free]').click();
    await p.mouse.move(b.x+b.width*.4,b.y+b.height*.4);
    await p.mouse.down();await p.mouse.move(b.x+b.width*.55,b.y+b.height*.5,{steps:6});await p.mouse.up();
    await p.locator('.scratch-offer').click();
  });
  await at('home','one',async p => {
    await p.locator('.rail-r button').last().click();
    await p.getByRole('tab',{name:/About/}).click();
    const notes='a'.repeat(399)+'🧭e\u0301 Final line 🎼';
    await p.evaluate(notes=>__fake.emit({do:'update',state:'available',version:'4.3.1',notes}),notes);
    if (!old) {
      await p.getByRole('button',{name:'Release notes for 4.3.1'}).click();
      assert.equal(await p.locator('pre.instr').innerText(), notes);
    }
    await save(p,'update','release-notes');
    await p.evaluate(()=>__fake.emit({do:'update',state:'restart_failed',operation:'restart',version:'2.2.0',details:'fixture restart failed',why:'The update was installed, but Tasktap could not restart.'}));
    if (!old) assert.equal(await p.getByRole('button',{name:'Check again'}).count(),0);
    await save(p,'update','restart-failed');
  });
  for (const kind of ['tab','stop','both','project']) {
    await at('terminal','many',async p => {
      await p.evaluate(()=>{__ws.menu.dry=true;});
      const ids=await p.evaluate(()=>[...__ws.records.sessions.values()].filter(s=>s.project_id===__ws.ui.view && s.state!=='ended' && s.terminal_id).map(s=>s.terminal_id));
      async function target(id,key) {
        await p.evaluate(id=>__ws.focusSession(id),id);
        await p.locator('.tab[data-id="'+id+'"]').click();
        await p.keyboard.press(key);
        await p.locator('[data-ending="'+id+'"]').waitFor();
      }
      if (kind==='project') {
        await p.locator('section.ws .row.w').first().click({button:'right'});
        const picked=await p.evaluate(name=>__ws.choose(name),old?'Close Project…':'Close project');
        assert(picked);
      } else {
        await target(ids[0],kind==='stop'?'Meta+Backspace':'Meta+w');
        if (kind==='both') await target(ids[1],'Meta+Backspace');
      }
      const rows=p.locator('[data-ending]');
      await rows.first().waitFor();
      const expected=kind==='both'?2:1;
      assert.equal(await rows.count(),expected);
      await save(p,kind==='project'?'close-workspace':kind==='stop'?'stop':'close-tab','countdown-'+kind);
      await rows.last().getByRole('button',{name:'Undo'}).click();
      assert.equal(await rows.count(),expected-1);
    },({records})=>{
      records.prefs.push({id:'before_ending',value:'countdown',rev:45});
    });
  }
  assert.deepEqual(errors,[]);
}
(async()=>{
  const server=await serve(path.resolve(process.env.TASKTAP_SURFACE_DIST || 'ui/dist'));
  const browser=await engine.launch();
  try {await run(browser,server.url);} finally {await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
