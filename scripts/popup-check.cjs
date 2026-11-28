// “Frames” and “Twelve rules of craft”. Exercise the keyboard and geometry of live popups.
const assert = require('node:assert/strict');
const {visit} = require('./state-pictures.cjs');
const live = '[data-picker]:popover-open:not([inert])';
async function cycle(page, root) {
  const path = root.locator('button:visible:enabled:not([aria-disabled=true]),input:visible:enabled,textarea:visible:enabled,a[href]:visible');
  const count = await path.count();
  assert(count > 0);
  await path.first().focus();
  let index = 0;
  for (const step of [1,-1]) for (let n=0;n<count;n++) {
    index=(index+step+count)%count;
    await page.keyboard.press(step===1?'Tab':'Shift+Tab');
    assert(await path.nth(index).evaluate(el=>el===document.activeElement),
      'Expected focus on '+await path.nth(index).evaluate(el=>el.outerHTML.slice(0,180)));
  }
}

async function popupChecks(browser,url) {
  const page = await visit(browser,url,'startup','many',({records:r})=>{
    r.prefs = r.prefs.filter(p=>p.id!=='motion_ambient').concat({id:'motion_ambient',value:'breathing',rev:20});
    r.agents.find(a=>a.id==='codex').signed_in=false;
  });
  await page.evaluate(()=>__ws.show('later'));
  const dialog = page.getByRole('dialog'), opener = page.locator('.bar .newt');
  const menu = page.locator(live), agent = dialog.locator('.cap>.cap-agent');
  try {
    for (const reduced of [true,false]) {
      await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
      await opener.click();
      const field=dialog.locator('textarea'), start=dialog.locator('[type=submit]');
      await field.fill('');
      const disabledFace=await start.evaluate(el=>getComputedStyle(el).backgroundImage);
      await field.fill('Inspect the timer');
      assert.notEqual(await start.evaluate(el=>getComputedStyle(el).backgroundImage),disabledFace);
      await cycle(page,dialog);
      // Control size and position are measured after the sheet has reached its resting size.
      await dialog.evaluate(el=>el.getAnimations().forEach(a=>a.finish()));
      assert((await dialog.locator('.cap-draw').boundingBox()).height>=24);
      await field.fill('One\nTwo\nThree\nFour\nFive');
      assert(await field.evaluate(el=>el.clientHeight===3*parseFloat(getComputedStyle(el).lineHeight)),'Exactly three lines fit in the scrollport');
      await field.fill('Inspect the timer');
      const focusKey = async key => {
        await key.focus();
        await key.press('Enter');
        await menu.waitFor();
        const times=await menu.evaluate(el=>el.getAnimations().map(a=>a.effect.getTiming().duration));
        assert.deepEqual(times,reduced?[]:[220]);
        await cycle(page,menu);
        // Read the exit in the browser at insertion, even on a loaded test machine.
        await page.evaluate(() => {
          window.pickerFold = null;
          const observer = new MutationObserver(() => {
            const copy = document.querySelector('[data-folding-picker]');
            if (copy) {window.pickerFold=copy.inert && copy.getAnimations().some(a=>a.effect.getTiming().duration===140);observer.disconnect();}
          });
          window.stopFoldObserver=()=>observer.disconnect();
          observer.observe(document.body,{childList:true,subtree:true});
        });
        await page.keyboard.press('Escape');
        await menu.waitFor({state:'detached'});
        assert(await key.evaluate(el=>el===document.activeElement),'Escape restores the picker key');
        if (!reduced) {
          const fold=page.locator('[data-folding-picker]');
          assert(await page.evaluate(()=>window.pickerFold),'The inert fold lasts 140 ms');
          await fold.waitFor({state:'detached'});
        }
        await page.evaluate(()=>window.stopFoldObserver());
      };
      await focusKey(agent);
      await page.setViewportSize({width:360,height:400});
      const before=await dialog.boundingBox(),dest=dialog.locator('#dest-chip');
      await dest.click();await menu.waitFor();
      const after=await dialog.boundingBox(),box=await menu.boundingBox();
      assert.equal(after.y,before.y,'Picking a project preserves the sheet position');
      assert(box.y>=0 && box.y+box.height<=400 && box.x>=0 && box.x+box.width<=360);
      assert(await menu.evaluate(el=>{el.scrollTop=el.scrollHeight;return el.scrollHeight>el.clientHeight && el.scrollTop>0;}));
      await page.keyboard.press('Escape');
      assert(await dest.evaluate(el=>el===document.activeElement));
      await field.focus();
      const beforeCaps = await dialog.evaluate(sheet => {
        // Read the last live face and the first exit frame in the web view itself.
        // A folding picker occupies a separate top layer above the sheet.
        const caps = el => [...el.querySelectorAll('kbd.keycap')].filter(k=>!k.closest('[popover]') && k.offsetWidth)
          .map(k=>[k.textContent,k.offsetWidth]);
        window.exitCaps = null;
        const observer = new MutationObserver(() => {
          const copy = document.querySelector('.sheet[inert]');
          if (copy) {window.exitCaps=caps(copy);observer.disconnect();}
        });
        window.stopExitObserver=()=>observer.disconnect();
        observer.observe(document.body,{subtree:true,childList:true});
        return caps(sheet);
      });
      assert(beforeCaps.length);
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      if (!reduced) {
        assert.deepEqual(await page.evaluate(()=>window.exitCaps),beforeCaps,'The exit preserves every visible shortcut');
        await page.locator('.sheet[inert]').waitFor({state:'detached'});
      }
      await page.evaluate(()=>window.stopExitObserver());
      assert(await opener.evaluate(el=>el===document.activeElement));
      await page.setViewportSize({width:720,height:760});
    }
    await opener.click();
    const talk=dialog.locator('.mic[data-off]');
    await talk.hover();
    await page.mouse.down();
    await page.waitForTimeout(400);
    assert(await talk.evaluate(el=>el.matches(':active')),'A hold keeps the microphone pressed in New task before voice setup');
    await page.mouse.up();
    assert(await talk.isVisible());
    await talk.click();
    await page.locator('.settings [role=tab][aria-selected=true]').filter({hasText:'Voice'}).waitFor();
    await page.keyboard.press('Escape');
    assert(await talk.evaluate(el=>el===document.activeElement),'Leaving Voice setup returns to Talk in the draft');
    await agent.click();
    const sign=menu.locator('.sign');
    await sign.click();
    await page.locator('.settings [role=tab][aria-selected=true]').filter({hasText:'Agents'}).waitFor();
    await page.keyboard.press('Escape');
    assert(await sign.evaluate(el=>el===document.activeElement),'Leaving agent setup returns to the sign-in row');
    await page.keyboard.press('Escape');
    assert(await agent.evaluate(el=>el===document.activeElement));
    await page.keyboard.press('Escape');
    assert(await opener.evaluate(el=>el===document.activeElement));
  } finally {await page.context().close();}

  const settings = await visit(browser,url,'settings-agents','many');
  try {
    const trigger=settings.locator('.surface-chip:visible:enabled').first();
    await trigger.click();
    const choices=settings.locator(live);
    await choices.evaluate(el=>el.getAnimations().forEach(a=>a.finish()));
    const key=await trigger.boundingBox(), list=await choices.boundingBox();
    assert(Math.abs(Math.max(list.y-key.y-key.height,key.y-list.y-list.height)-4)<1,'The menu clears its key by one spacing unit');
    await cycle(settings,choices);
    await settings.keyboard.press('Escape');
    assert(await trigger.evaluate(el=>el===document.activeElement),'Escape from a Settings choice restores its key');
  } finally {await settings.context().close();}

  for (const screen of ['reply','session','move','send','speech','settle']) {
    const page = await visit(browser,url,screen,'many',({records:r})=>{
      if(screen==='reply')Object.assign(r.questions[0],{kind:'choice',choices:['Keep the rehearsal timer running through the interval. '.repeat(5),'Stop the timer']});
      if(screen==='session'){
        const turn=r.thoughts.find(t=>t.session_id===r.sessions[0].id);
        turn.workdir={...r.thoughts.find(t=>t.workdir).workdir,branch:'tasktap/rehearsal-timer',destination:'main'};
      }
    });
    try {
      await page.setViewportSize({width:360,height:760});
      const dialog=page.getByRole('dialog');
      await cycle(page,dialog);
      if(screen==='reply'){
        assert(await dialog.locator('.sh-b').evaluate(el=>el.scrollWidth===el.clientWidth));
        await dialog.locator('.reply input').focus();
      }
      if(screen==='session'){
        const stat=dialog.locator('.sx-d .diff');
        assert(await stat.evaluate(el=>el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right+1),'The entire diffstat fits at 360 px');
      }
      if(screen==='move'){
        await page.evaluate(()=>document.activeElement.blur());
        assert(await page.evaluate(()=>document.activeElement===document.body));
      }
      await page.keyboard.press('Escape');
      if(screen==='speech')await page.getByRole('tab',{name:/Voice/}).waitFor();
      else await dialog.waitFor({state:'detached'});
    } finally {await page.context().close();}
  }
  console.log('passed popup focus cycles, scroll bounds, entry, exit and shortcut faces');
}
module.exports = {popupChecks};

if (require.main === module) (async () => {
  const server = await require('./motion-pages.cjs').serve(require('node:path').resolve('ui/dist'));
  const browser = await require('./check-browser.cjs').launch();
  try {await popupChecks(browser,server.url);} finally {await browser.close();await server.close();}
})().catch(error => {console.error(error);process.exitCode=1;});
