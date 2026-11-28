// “Home” and “The board and a task”. Time the actual first read and retry and
// measure the typing line with a named board selection at each text size.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('./check-browser.cjs');
const {open,serve} = require('./motion-pages.cjs');
const {fixture} = require('./craft-scenes.cjs');
const {visit} = require('./state-pictures.cjs');

const output = process.env.TASKTAP_JOIN_PICTURES;
async function shot(page,name) {
  if (!output) return;
  fs.mkdirSync(output,{recursive:true});
  await page.screenshot({path:path.join(output,engine.name()+'-'+name+'.png'),caret:'hide'});
}
async function startup(browser,url) {
  const {records} = fixture('one','board');
  records.lateMs = Number(process.env.SLOW_CORE) || 1200;
  // Watch from document creation, including reloads before the test driver resumes.
  const init = () => {
    window.invitation = false;
    new MutationObserver(() => {
      if (document.querySelector('.empty-window')) window.invitation=true;
    }).observe(document,{subtree:true,childList:true});
  };
  const p = await open(browser,{label:'workspace',url,records,init,viewport:{width:720,height:760}});
  try {
    for (const state of ['fresh','reload']) {
      if (state==='reload') await p.reload({waitUntil:'commit'});
      await p.locator('.bar .newt:disabled').waitFor();
      await shot(p,'home-'+state+'-waiting');
      await p.locator('.bar .newt:enabled').waitFor();
      assert.equal(await p.evaluate(()=>window.invitation),false,'Invitation during '+state);
      await shot(p,'home-'+state+'-ready');
    }
  } finally {await p.context().close();}
}
async function retry(browser,url) {
  const p = await visit(browser,url,'settings-agents','failing');
  try {
    await p.setViewportSize({width:720,height:760});
    const key = p.getByRole('button',{name:'Read usage again'}).first();
    await p.evaluate(()=>{
      __fake.records.lateMs=2800;
      delete __fake.records.faults['agents.usage'];
      __fake.records.usage=[{agent:'codex',plan:'Fixture',used:8,limit:10,unit:'tokens',resets:null}];
    });
    await key.click();
    await p.waitForFunction(()=>Array.from(document.querySelectorAll(".agent-usage button")).some(b=>b.disabled));
    await shot(p,'usage-retry');
    await p.locator('.agent-usage[title]').first().waitFor();
    assert.equal(await p.getByRole('status',{name:'Reading usage'}).count(),0);
    await shot(p,'usage-read');
  } finally {await p.context().close();}
}
async function composer(browser,url,size) {
  const name='Rehearsal timer for the orchestra’s final entrance and the conductor’s closing cue';
  const p=await visit(browser,url,'board','many',scene=>{
    scene.plan.items.find(i=>i.element.key==='part/timer').element.name=name;
    scene.records.prefs=scene.records.prefs.filter(p=>p.id!=='text_size');
    scene.records.prefs.push({id:'text_size',value:size,rev:100});
  });
  try {
    await p.setViewportSize({width:360,height:760});
    await p.locator('[data-part="part/timer"]').evaluate(b=>b.click());
    const bar=p.locator('.project-composer');
    await bar.locator('textarea').fill('Check the final entrance');
    const chip=bar.locator('.board-task-chip');
    assert((await chip.getAttribute('title')).includes(name));
    const field=await bar.locator('textarea').boundingBox(), actions=await bar.locator('.task-actions').boundingBox();
    const agent=await bar.locator('.cap-agent').boundingBox();
    assert(field.y>=Math.max(agent.y+agent.height,actions.y+actions.height)-1 && field.width>310,'Full typing line at '+size);
    assert(agent.x+agent.width<=actions.x+1 && actions.x+actions.width<=360,'Keys fit at '+size);
    assert.equal(await chip.evaluate(el=>getComputedStyle(el).textOverflow),'ellipsis');
    for(const b of await bar.locator('button:visible').all()) assert(await b.evaluate(el=>{
      const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),'Press area covered at '+size);
    await shot(p,'composer-'+size);
  } finally {await p.context().close();}
}
(async()=>{
  const server=await serve(path.resolve('ui/dist')), browser=await engine.launch();
  try {
    await startup(browser,server.url);
    await retry(browser,server.url);
    for(const size of ['small','default','large']) await composer(browser,server.url,size);
    console.log(engine.name()+': two 1200 ms starts, a delayed usage retry and three narrow Composers passed');
  } finally {await browser.close();await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
