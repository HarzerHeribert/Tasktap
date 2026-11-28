// “The workspace”. Drive the first worker announcement, the returned copy and history
// with the same records the core publishes. The role on the first row comes from z0.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium, webkit } = require('playwright');
const { temporaryFolder } = require('./test-folder.cjs');
const { open, serve } = require('./motion-pages.cjs');
const {visit} = require('./state-pictures.cjs');
const { fixture } = require('./craft-scenes.cjs');
const arrival = require('../core/proto/samples/change-worker.json').sets[0].put[0];
const conflict = require('../core/proto/samples/change-keep-conflict.json').sets[0].put[0].workdir;
const output = process.argv[2];
async function pictures(browser, url, width, folder) {
  const {records, id, fixtureCall} = fixture('many','settings-agents');
  const active = records.terminals.find(t => t.project_id === id);
  active.state = 'running';
  records.screens[arrival.id] = '$ Review rehearsal cues\r\nChecking the interval bell and the opening cue.';
  const defaults = require('../core/proto/samples/reply-settings.behaviour.json').ok.sentences;
  records.behaviour = {sentences:defaults.map(s => s.text.endsWith('fallback. Ask.')
    ? {...s,text:'Say what is missing in your terminal.'} : s)};
  records.layouts = [];
  records.terminals = [active];
  records.questions = [];
  const archive = {...records.thoughts[0],id:'archived-task',mode:'ask',status:'done',phase:'done',text:'Earlier rehearsal'};
  const result = {...records.results[0],id:'archived-result',thought_id:archive.id,summary:'Bell alignment'};
  const oldest = {...archive,id:'oldest-task',text:'Repair the foot pedal'};
  // The core can split one thought's results across pages before returning the next task.
  records.historyPages = [
    {before:null,after:null,page:{thoughts:[archive],questions:[],results:[],after:'first-turn'}},
    {before:archive.id,after:'first-turn',page:{thoughts:[],questions:[],results:[result],after:result.id}},
    {before:archive.id,after:result.id,page:{thoughts:[oldest],questions:[],results:[]}},
  ];
  const page = await open(browser, {label:'workspace',url,records,projectFixture:fixtureCall,dpr:1,
    viewport:{width,height:720},init:`localStorage.setItem('tasktap.lastProject',${JSON.stringify(id)})`});
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    if (output) await page.screenshot({path:path.join(folder,name+'-'+width+'.png'),animations:'disabled'});
  };
  const push = sets => page.evaluate(sets => __fake.push({t:'change',rev:6700,sets}),sets);
  try {
    await page.waitForFunction(id => __ws.ui.ready && __ws.ui.view === id, id);
    await page.locator('.tab[data-id="'+active.id+'"]').click();
    const worker = {...arrival, project_id:id,title:'Review rehearsal cues'};
    const session = {...records.sessions[0],id:'review-session',project_id:id,terminal_id:worker.id,
      thought_id:'review-thought',agent:'codex',state:'working',name:worker.title};
    const thought = {...records.thoughts[0],id:session.thought_id,session_id:session.id,text:worker.title,project_id:id,
      workdir:null,mode:'ask',phase:'working',status:'working',read:false};
    await push([{c:'terminals',put:[worker]},{c:'sessions',put:[session]},{c:'thoughts',put:[thought]}]);
    const tab = page.locator('.tab[data-id="'+worker.id+'"]');
    await tab.waitFor();
    const narrow = await page.evaluate(()=>__ws.ui.narrow);
    assert.equal(await tab.getAttribute('aria-selected'),'true');
    if (!narrow) assert.notEqual(await tab.locator('xpath=ancestor::section[1]').getAttribute('data-pane'),
      await page.locator('.tab[data-id="'+active.id+'"]').locator('xpath=ancestor::section[1]').getAttribute('data-pane'));
    const prompt = {id:'review-prompt',rev:2,thought_id:thought.id,session_id:session.id,turn:1,source:'agent',
      kind:'text',prompt:'Which cue starts the rehearsal?',reply_via:'terminal',state:'open',answer:null,detail:null};
    await push([{c:'questions',put:[prompt]}]);
    await page.locator('.strip.attn').waitFor();
    if (!narrow) await page.getByLabel('A terminal waits').waitFor();
    assert.equal(await page.evaluate(()=>__fake.calls.some(n=>n==='home.needs' || n==='home.numbers')),false);
    await shot('worker');
    await push([{c:'questions',del:[prompt.id]},{c:'thoughts',put:[{...thought,status:'done',phase:'done',workdir:conflict}]}]);
    await page.getByText('src/login.ts',{exact:true}).waitFor();
    await shot('conflict');
    await push([{c:'terminals',put:[{...worker,state:'exited',exit:0}]},{c:'thoughts',put:[{...thought,status:'done',phase:'done',
      workdir:{...conflict,conflict_files:[],changes:'kept'}}]}]);
    await page.getByText('Kept in main',{exact:true}).waitFor();
    await tab.waitFor();
    assert.equal(await page.getByRole('button',{name:'Keep',exact:true}).count(),0);
    await shot('kept');
    // A shell can still be alive after a clean return. Reverting the integrated
    // changes operates on the project and leaves the terminal running.
    await push([{c:'terminals',put:[worker]}]);
    await page.locator('[data-result]').getByRole('button',{name:/Discard/}).click();
    await page.locator('.sheet').getByRole('button',{name:/Discard/}).click();
    await page.getByText('Discarded',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>__fake.calls.some(n=>n==='thought.stop' || n==='terminal.stop')),false);
    assert.equal(await page.locator('[data-result]').getByRole('button',{name:/Discard/}).count(),0);
    await page.evaluate(()=>__ws.show('later'));
    const find=page.getByRole('searchbox',{name:'Find finished tasks'});
    await find.fill('rehearsal cues');
    await page.locator('[data-thought="review-thought"]').waitFor();
    await shot('later');
    await find.fill('bell alignment');
    await page.locator('[data-thought="archived-task"]').waitFor();
    await find.fill('foot pedal');
    await page.locator('[data-thought="oldest-task"]').waitFor();
    await page.evaluate(()=>__ws.open({kind:'settings',at:'agents'}));
    await page.locator('.agent-usage[title]').first().waitFor();
    await shot('usage');
    await page.evaluate(()=>__ws.open({kind:'settings',at:'behaviour'}));
    await page.getByRole('textbox',{name:'Start sentence 1',exact:true}).waitFor();
    assert.equal(await page.getByRole('radio').count(),0);
    await shot('behaviour');
    await page.evaluate(()=>{__fake.records.faults={'agents.usage':'Could not read agent usage.'};__ws.open({kind:'settings',at:'agents'});});
    const retry=page.getByRole('button',{name:'Read usage again'}).first();
    await retry.waitFor();
    assert(await retry.locator('xpath=ancestor::*[@data-agent]').count());
    await page.evaluate(()=>{delete __fake.records.faults['agents.usage'];});
    await retry.click();
    await page.locator('.agent-usage[title]').first().waitFor();
    await page.keyboard.press('Escape');
    await page.evaluate(id=>__ws.show(id),id);
    for (const [kind,title] of Object.entries({package:'Build the timer',challenge:'Check the timer',trial:'Try the pause',
      draft:'Draw the timer',read_back:'Read back the sketch',reviewer:'Review the return'})) {
      const terminal = {...arrival,id:'run-'+kind,project_id:id,worker:kind,title};
      await push([{c:'terminals',put:[terminal]}]);
      const announced = page.locator('.tab[data-id="'+terminal.id+'"]');
      await announced.getByText(title,{exact:true}).waitFor();
      assert.equal(await announced.getAttribute('aria-selected'),'true');
      await push([{c:'terminals',del:[terminal.id]}]);
      await announced.waitFor({state:'detached'});
    }
  } finally {await page.context().close();}
}
async function startup(browser,url,width,folder) {
  for (const [name,screen] of [['empty','startup'],['welcome','welcome-projects']]) {
    const page=await visit(browser,url,screen,'empty');
    try {
      await page.setViewportSize({width,height:720});
      await page.getByRole('button',{name:'Open a folder…',exact:true}).waitFor();
      if(output) await page.screenshot({path:path.join(folder,name+'-'+width+'.png'),animations:'disabled'});
    } finally {await page.context().close();}
  }
}
async function main() {
  const server=await serve(path.resolve('ui/dist')), folder=temporaryFolder(), engines=[chromium,webkit];
  if(output) fs.mkdirSync(output,{recursive:true});
  try {
    for (const [i,engine] of engines.entries()) {
      const browser=await engine.launch();
      try {for (const width of [360,720,1180]) {await pictures(browser,server.url,width,folder);await startup(browser,server.url,width,folder);}}
      finally {await browser.close();}
      if(output) for(const [n,views] of [['1',['worker','kept']],['2',['later','usage']],['3',['conflict']],['extra',['empty','welcome','behaviour']]]) {
        const rows=views.map(view=>{
          const dest=path.join(folder,view+'-row.jpg');
          execFileSync('magick',[...[360,720,1180].map(w=>path.join(folder,view+'-'+w+'.png')),'+append','-resize','1450x',dest]);
          return dest;
        });
        const file=path.join(output,'zC-sheet-'+(n==='extra'?7+i:3*i+Number(n))+'.jpg');
        execFileSync('magick',[...rows,'-append','-quality','76',file]);
        assert(fs.statSync(file).size<300000);
      }
      console.log(engine.name()+' passed at 360, 720 and 1180 px');
    }
  } finally {await server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
