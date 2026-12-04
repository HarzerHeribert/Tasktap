// “An unknown kind still shows”. Read newer files through the real core and
// the built window, then verify that looking at them preserved every byte.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {temporaryFolder} = require('./test-folder.cjs');
const {planService} = require('./project-surface-check.cjs');
const {serve,open,scene} = require('./motion-pages.cjs');
const engine = require('./check-browser.cjs');

(async () => {
  const temp = temporaryFolder(path.join(os.tmpdir(),'tasktap-newer-plan-'));
  let core,server,browser;
  try {
    const project = path.join(temp,'Orbit');
    const documents = path.join(project,'.tasktap/project');
    const files = new Map([
      ['purpose.md','# Purpose\n\nDescribe the moon.\n'],
      ['parts.md','# Parts\n\n## Orbit clock\nKey: part/orbit-clock\n\nShow the next orbit.\n'],
      ['orbits/outer/moon.md','# Orbit\nKey: orbit/moon\nBy: nova\n\nShow the lunar period.\n'],
      ['board/pins/moon.json',JSON.stringify({author:{kind:'agent',agent:'nova'},says:'Moon phase',body:{kind:'dial',period:29.5}})],
      ['board/pins/dial.json',JSON.stringify({author:{kind:'agent',agent:'nova'},says:'Next orbit',body:{kind:'dial',period:78}})],
      ['board/places.jsonl','{"key":"pin/moon","x":0,"y":0}\n{"key":"pin/dial","part":"part/orbit-clock","x":80,"y":0}\n'],
      ['record/future.jsonl','{"kind":"observation","id":"future","author":"nova","words":"The moon is full","extra":{"phase":1}}']
    ]);
    for(const [name,bytes] of files) {
      const file = path.join(documents,name);
      fs.mkdirSync(path.dirname(file),{recursive:true});
      fs.writeFileSync(file,bytes);
    }
    core=await planService(temp);
    const records=scene('busy'), row=records.projects.find(p=>p.kind==='folder');
    Object.assign(row,{name:'Orbit',folder:project});
    await core.rpc('project.add',{id:row.id,folder:project});
    server=await serve(path.resolve('ui/dist'));
    browser=await engine.launch();
    const page=await open(browser,{label:'workspace',records,url:server.url,
      query:'?project='+row.id+'&tab=project',projectFixture:await core.connect()});
    const card=page.locator('[data-board-key="orbit/moon"]');
    await card.getByText('Show the lunar period.',{exact:true}).filter({visible:true}).waitFor();
    assert.match(await card.locator('[title],[aria-label]').evaluateAll(els=>els.map(e=>(e.title||'')+' '+e.getAttribute('aria-label')).join(' ')),/nova/i);
    const pin=page.locator('[data-board-key="pin/moon"]');
    await pin.getByText('Moon phase',{exact:true}).filter({visible:true}).waitFor();
    await page.locator('[data-part="part/orbit-clock"]').press('Enter');
    await require('./part-list.cjs')(page);
    await page.getByRole('region',{name:'Pins',exact:true}).locator('.section-toggle').click();
    const scoped = page.getByRole('region',{name:'Pins',exact:true}).locator('[data-board-key="pin/dial"]');
    await scoped.getByText('Next orbit',{exact:true}).waitFor();
    assert.equal(await scoped.locator('.entry-maker .author-mark').count(),1);
    assert.match(await scoped.locator('.entry-maker').innerText(),/nova/i);
    await page.locator('.path-heading .path-up').click();
    await require('./part-list.cjs').chooseView(page, 'Record');
    const line=page.locator('.record-row').filter({hasText:'The moon is full'});
    await line.waitFor();
    assert.match(await line.innerText(),/nova/i);
    for (const [name,bytes] of files) assert.equal(fs.readFileSync(path.join(documents,name),'utf8'),bytes,name);
    console.log(engine.name()+' showed the unfamiliar document, pin and Record entry and preserved their files.');
  } finally {
    await browser?.close(); await server?.close(); await core?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
