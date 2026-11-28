// Exercise the failures and narrow layouts that used to pass the row-height check.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium,webkit} = require('playwright');
const {serve} = require('./motion-pages.cjs');
const {visit} = require('./state-pictures.cjs');
const {special,usage} = require('./look-settings-states.cjs');
const {closeUp} = require('./look-settings-closeup.cjs');

async function check(browser,url) {
  const checkPage = async (make,section,state,test) => {
    const page=await make(browser,url,'settings-'+section,state);
    try {await test(page);} finally {await page.context().close();}
  };
  for(const section of ['thoughts','about','models','behaviour']) await checkPage(visit,section,'failing',async page=>{
    const retry=page.getByRole('button',{name:/Read settings? again/,exact:true});
    await retry.first().waitFor();
    const n=await retry.count();
    assert.equal(n,section==='thoughts'?3:1,section);
    await page.evaluate(()=>__fake.records.faults={});
    for(let i=0;i<n;i++) await retry.first().click();
    await retry.first().waitFor({state:'detached'});
    if(section==='models') await page.getByRole('switch',{name:'First draft of a project'}).waitFor();
    if(section==='thoughts') await page.getByRole('switch',{name:'Open Tasktap when the computer starts'}).waitFor();
  });
  await checkPage(special,'thoughts','windows-failure',async page=>{
    await page.getByText('Tasktap could not read the Windows display.').waitFor();
  });
  await checkPage(special,'about','release-notes',async page=>{
    assert.ok((await page.locator('.set-pane pre.instr').innerText()).length>400);
  });
  await checkPage(special,'about','restart-failed',async page=>{
    await page.getByText('The update was installed, but Tasktap could not restart.').waitFor();
    await page.getByRole('button',{name:'Restart Tasktap',exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Check again',exact:true}).count(),0);
  });
  await checkPage(visit,'agents','failing',async page=>{
    await page.setViewportSize({width:360,height:760});
    const trigger=page.getByRole('button',{name:'Claude Code, details'});
    const inside=el=>{
      const p=el.closest('.set-pane').getBoundingClientRect(),r=el.getBoundingClientRect();
      return r.left>=p.left && r.right<=p.right+1 && r.width>=24 && r.height>=24;
    };
    assert.ok(await trigger.evaluate(inside),'Agent details must fit its pane');
    await trigger.focus();await page.keyboard.press('Enter');
    await page.locator('.ag-d').getByText('Claude Code 2.1.326',{exact:true}).waitFor();
  });
  await checkPage(special,'agents','command-failure',async page=>{
    await page.getByRole('button',{name:'Edit start command'}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.id),'command-claude');
  });
  await checkPage(visit,'projects','many',async page=>{
    const project=page.getByRole('button',{name:'Project',exact:true});await project.click();
    await page.setViewportSize({width:360,height:760});
    const menu=page.getByRole('menu',{name:'Project'});await menu.waitFor();
    await page.waitForFunction(()=>{const r=document.querySelector('.surface-menu:popover-open')?.getBoundingClientRect();return r&&r.left>=0&&r.right<=innerWidth+1;});
    await page.keyboard.press('End');await page.keyboard.press('Enter');
    assert.ok(await project.evaluate(el=>el===document.activeElement),'Project menu returns focus');
    assert.equal(await page.locator('.set-pane input[aria-label$="other names"]').count(),1);
    await page.locator('.project-folder').focus();
    assert.equal(await page.locator('.project-folder').evaluate(el=>getComputedStyle(el).whiteSpace),'normal');
  });
  await checkPage(visit,'behaviour','longest',async page=>{
    await page.setViewportSize({width:360,height:760});
    await page.evaluate(()=>__fake.push({t:'change',rev:812,sets:[{c:'prefs',put:[{id:'text_size',value:'large',rev:812}]}]}));
    const sentence=page.locator('.sentence-text>span').first();
    await sentence.waitFor();
    assert.ok(await sentence.evaluate(el=>el.scrollWidth>el.clientWidth && getComputedStyle(el).textOverflow==='ellipsis'));
    const remove=page.getByRole('button',{name:'Remove start sentence 1',exact:true});
    assert.ok(await remove.evaluate(el=>el.getBoundingClientRect().right<=el.closest('.set-pane').getBoundingClientRect().right));
    await remove.focus();await page.keyboard.press('Space');
    const next=page.getByRole('textbox',{name:'Start sentence 1',exact:true});
    assert.ok(await next.evaluate(el=>el===document.activeElement),'Focus follows the removed sentence');
    const add=page.getByRole('button',{name:'Add a sentence',exact:true});
    await add.click();await page.keyboard.press('Escape');
    assert.ok(await add.evaluate(el=>el===document.activeElement),'Escape restores Add');
  });
  await checkPage(visit,'appearance','many',async page=>{
    const hue=page.getByRole('slider',{name:'Hue'});
    const reading=Number(await hue.inputValue());
    await hue.press('ArrowRight');
    assert.equal(Number(await hue.inputValue()),reading+1);
    const frame=(await hue.screenshot()).toString('base64');
    const chroma=await page.evaluate(async data=>{
      const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
      return [.25,.95].map(at=>{
        const [r,g,b]=ctx.getImageData(Math.floor(at*img.width),Math.floor(img.height/2),1,1).data;
        return Math.max(r,g,b)-Math.min(r,g,b);
      });
    },frame);
    assert(chroma[0]>60 && chroma[1]<20,'Hue paints the selected part of the rail in its colour');
    const size=page.getByRole('radiogroup',{name:'Text size'});await size.getByRole('radio',{checked:true}).focus();
    await page.keyboard.press('End');await size.getByRole('radio',{name:'Large',checked:true}).waitFor();
    await page.keyboard.press('Home');await size.getByRole('radio',{name:'Small',checked:true}).waitFor();
    for(const ctrl of await page.locator('.set-pane [role=switch]').all()){
      const box=await ctrl.boundingBox();assert.ok(box.height>=24 && box.width>=24,'Switch hit area');
    }
  });
  await checkPage(visit,'models','many',async page=>{
    await page.getByRole('button',{name:'Change',exact:true}).click();
    assert.equal(await page.locator('#own-address').evaluate(el=>el===document.activeElement),true);
    await page.getByRole('button',{name:'Cancel',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Change');
  });
  const home=await usage(browser,url,'usage','longest');
  try {
    await home.setViewportSize({width:360,height:760});
    const value=home.locator('.agent-usage[title*="京都"]').first();await value.waitFor();
    assert.match(await value.getAttribute('title'),/9.007.199.254.740.991 tokens/);
    assert.ok(await value.evaluate(el=>el.getBoundingClientRect().right <= innerWidth),'Usage stays in its row');
  } finally {await home.context().close();}
  console.log(browser.browserType().name()+': failed reads and retry, release notes, restart failure, full agent version, menu positioning, hit areas, focus and long usage passed');
  await closeUp(browser,url);
}
(async()=>{
  const server=await serve(path.resolve('ui/dist'));
  try {for(const engine of [chromium,webkit]) {
    const browser=await engine.launch();try{await check(browser,server.url);}finally{await browser.close();}
  }} finally {await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
