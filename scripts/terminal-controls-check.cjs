// Close-up review of “The workspace”, “Ending running work” and the Failed sign.
// Exercise the built controls with the state inventory's disposable bridge.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {visit} = require('./state-pictures.cjs');
const {serve} = require('./motion-pages.cjs');
const engine = require('./check-browser.cjs');

const output = process.env.TASKTAP_TERMINAL_PICTURES;
const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function sample(browser, url, width, size) {
  const page = await visit(browser,url,'terminal','many',scene => {
    scene.project.name = 'Tea card';
    scene.project.folder = '/Users/example/projects/'+'rehearsal-project/'.repeat(8)+'Tea card';
    scene.records.prefs.push({id:'before_ending',value:'countdown',rev:101});
    scene.records.prefs = scene.records.prefs.filter(p=>p.id !== 'text_size' && p.id !== 'motion_ambient');
    scene.records.prefs.push({id:'text_size',value:size,rev:102},{id:'motion_ambient',value:'full',rev:103});
    scene.records.questions[0].prompt = 'Which rehearsal cue should the timer follow? '.repeat(25);
  });
  const prefix = [engine.name(),width,size].join('-');
  const photograph = async (name, area) => {
    if (!output) return;
    await frame(page);
    const box = await area.boundingBox();
    assert(box,name);
    const x = Math.max(0,Math.floor(box.x)-4), y = Math.max(0,Math.floor(box.y)-4);
    const right = Math.min(width, Math.ceil(box.x+box.width)+4), bottom = Math.min(760,Math.ceil(box.y+box.height)+4);
    await page.screenshot({path:path.join(output,prefix+'-'+name+'.png'),clip:{x,y,width:right-x,height:bottom-y},caret:'hide'});
  };
  const visible = el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  };
  try {
    await page.setViewportSize({width,height:760});
    await frame(page);
    const bar = page.locator('.bar'), pane = page.locator('.pane').first();
    await bar.locator('.project-label').hover();
    await photograph('title',bar);
    assert(await bar.locator('.crumb>b').evaluate(b=>b.scrollWidth <= b.clientWidth+1),prefix+' project title');
    assert.equal(await bar.locator('.full-path').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    await page.mouse.move(0,400);

    if (width === 1180) {
      // Sample both directions and a reversal, including the last frame at rest.
      for (const reverse of [false,true]) {
        const widths = await page.evaluate(async reverse => {
          const frames = [];
          __ws.command('sidebar');
          let reversed = false;
          for (let i=0;i<160;i++) {
            await new Promise(requestAnimationFrame);
            const edge = document.querySelector('.side')?.getBoundingClientRect().right ?? 0;
            const deck = document.querySelector('.deck').getBoundingClientRect();
            const keys = [...document.querySelectorAll('.side-top [aria-label$="sidebar"],.lead [aria-label$="sidebar"]')].filter(e=>e.getClientRects().length);
            frames.push([edge,deck.x,keys.length]);
            if (reverse && !reversed && edge>20 && edge<205) { __ws.command('sidebar'); reversed=true; }
            if (!__ws.ui.slide) break;
          }
          return frames;
        },reverse);
        assert(widths.every(([side,deck,keys])=>Math.abs(side-deck)<2 && keys===1),prefix+' sidebar edges and toggle '+JSON.stringify(widths));
      }
      if (!await page.evaluate(()=>__ws.ui.sidebar)) {
        await page.evaluate(()=>__ws.command('sidebar'));
        await page.waitForFunction(()=>!__ws.ui.slide);
      }
    }

    const focus = bar.getByRole('button',{name:'Focus pane',exact:true});
    const panesBefore = await page.locator('.pane:visible').count();
    await focus.click();
    await photograph('focused',bar);
    assert(await bar.getByRole('button',{name:'Show all panes'}).evaluate(visible));
    assert(await bar.locator('.newt').evaluate(visible),prefix+' New task while focused');
    assert.equal(await page.locator('.pane:visible').count(),1);
    await bar.getByRole('button',{name:'Show all panes'}).click();
    assert.equal(await page.locator('.pane:visible').count(),panesBefore);

    await page.evaluate(()=>{
      __fake.records.runs = Object.fromEntries([...__ws.records.terminals.keys()].map(id=>[id,{state:'running',what:['tail -f rehearsal-cue-sheet.log'],session:null}]));
    });
    const tab = pane.locator('.tabw.on');
    await tab.hover();
    await tab.locator('.x').click();
    const row = page.locator('.ending-row');
    await row.waitFor();
    await photograph('countdown',row);
    for (const item of await row.locator('.btn,[role=timer]').all()) assert(await item.evaluate(visible),prefix+' ending control');
    assert(await row.locator('.ending-what').evaluate(e=>e.clientWidth>0),prefix+' ending name');
    await row.locator('.ending-what').hover();
    await photograph('description',pane.locator('.tabs').locator('..'));
    await page.evaluate(()=>{__fake.records.faults={'thought.stop':'The running process refused to stop.','terminal.stop':'The running process refused to stop.','terminal.close':'The running process refused to stop.'};});
    await row.getByRole('button',{name:'Close now'}).click();
    await row.getByRole('button',{name:'Close again'}).waitFor();
    await photograph('retry',row);
    assert(await row.locator('.danger').evaluate(visible));
    assert(await row.getByRole('button',{name:'Dismiss'}).evaluate(visible));
    await row.getByRole('button',{name:'Dismiss'}).click();

    const question = page.locator('.strip.attn').first();
    await question.locator('.question-toggle').click();
    await question.locator('.ans').first().focus();
    await photograph('question',question);
    assert(await question.evaluate(el=>el.getBoundingClientRect().bottom<=el.closest('.pane').getBoundingClientRect().bottom+1));
    const reply = question.locator('.reply input');
    await reply.scrollIntoViewIfNeeded();
    assert(await reply.evaluate(visible),prefix+' expanded question reply');
    await question.locator('.question-toggle').click();

    const add = pane.locator('.tab-add');
    await page.keyboard.press('Alt+Tab');
    await add.evaluate(e=>e.focus({focusVisible:true}));
    await photograph('tab-add',pane.locator('.tabs'));
    assert(await add.evaluate(el=>parseFloat(getComputedStyle(el).outlineOffset)<=-1));
    await page.evaluate(()=>__ws.open({kind:'find',id:document.querySelector('.pane .tabw.on .tab').dataset.id}));
    const find = page.locator('.terminal-find');
    await find.locator('input').fill('timer');
    await photograph('find',find);
    assert((await find.locator('input').boundingBox()).height>=24);
    assert(await find.locator('button').last().evaluate(visible));
    assert.equal(await pane.locator('.surface').evaluate(el=>getComputedStyle(el).isolation),'isolate');
    await find.locator('input').press('Escape');

    await pane.locator('[data-id=project]').click();
    const composer = pane.locator('.project-composer');
    await composer.locator('textarea').fill('Check the rehearsal timer');
    await photograph('composer',composer);
    assert((await composer.locator('textarea').boundingBox()).width >= Math.min(95,(await pane.boundingBox()).width-24));
    await composer.locator('.cap-agent').click();
    const picker = composer.locator('.agent-list:popover-open');
    await picker.waitFor();
    await photograph('picker',picker);
    const menu = await picker.boundingBox(), parent = await pane.boundingBox();
    assert(menu.x>=parent.x && menu.x+menu.width<=parent.x+parent.width+1,prefix+' picker stays in pane');
    await page.keyboard.press('Escape');

    await page.evaluate(()=>{
      const project=__ws.ui.view, session=[...__ws.records.sessions.values()].find(s=>__ws.records.terminals.get(s.terminal_id)?.project_id===project);
      const thought=[...__ws.records.thoughts.values()].find(t=>t.session_id===session.id);
      const failed={...thought,status:'failed',reason:'turn_failed',workdir:null,read:false,rev:900};
      __fake.push({t:'change',rev:900,sets:[{c:'thoughts',put:[failed]},{c:'sessions',put:[{...session,activity:['Started on the prompt'],rev:900}]}]});
      __fake.emit({do:'focus',at:'report:'+thought.id});
    });
    const result=page.locator('.result-pane');
    await result.waitFor();
    await photograph('failed-result',result);
    assert.match(await result.innerText(),/The agent reported a failure/);
    await result.getByRole('button',{name:'Open terminal'}).click();
    assert(await page.locator('.pane.focus .surface').isVisible());
  } finally { await page.context().close(); }
}

async function main() {
  if (output) fs.mkdirSync(output,{recursive:true});
  const server=await serve(path.resolve(__dirname,'../ui/dist'));
  const browser=await engine.launch();
  try {
    for (const width of [360,720,1180]) for (const size of ['small','default','large']) {
      await sample(browser,server.url,width,size);
      console.log(engine.name(),width,size);
    }
  } finally { await browser.close(); await server.close(); }
}
if (require.main === module) main().catch(e=>{console.error(e);process.exitCode=1});
module.exports = {sample};
