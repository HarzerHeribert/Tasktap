// Drive the built project pane and check its saved order by reading the disposable core again.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const checkEngines = require('./check-engines.cjs');
const { temporaryFolder } = require('./test-folder.cjs');
const { checkRecordHover, LINE } = require('./record-hover.cjs');
const { planService } = require('./project-surface-check.cjs');
const { scene, open, serve } = require('./motion-pages.cjs');

const historyOnly = process.argv.includes('--drawing-history');

async function photographField(page, field, base) {
  const b=await field.boundingBox(), size=page.viewportSize();
  const width=Math.min(250,size.width), height=158;
  const x=Math.max(0,Math.min(size.width-width,Math.round(b.x+b.width/2-width/2)));
  const y=Math.max(0,Math.min(size.height-height,Math.round(b.y+b.height/2-height/2)));
  await page.screenshot({path:base,clip:{x,y,width,height},scale:'css',caret:'initial'});
}
/** Draw using the actual pointer, then compare every path at each keyboard step. */
async function strokeHistory(page, pad, record, probe) {
  const selector = pad ? '.scratch-ink > path' : '.board-sketch > path';
  const surface = page.locator(pad ? '.scratch-ink' : '.project-board');
  const states = [await page.locator(selector).evaluateAll(paths => paths.map(path => path.getAttribute('d')))];
  if (!pad) {
    await surface.hover();
    await page.mouse.wheel(0, 2200);
    await page.locator('[data-tool=pen]').click();
  }
  for (let i = 0; i < 3; i++) {
    const box = await surface.boundingBox();
    const x = box.x + box.width * .55, y = box.y + box.height * .48 + i * 22;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 24, y - 9, {steps: 3});
    await page.mouse.move(x + 70 - i * 9, y + 5, {steps: 4});
    await page.mouse.up();
    await page.waitForFunction(([selector, n]) => document.querySelectorAll(selector).length === n, [selector, states[0].length + i + 1]);
    states.push(await page.locator(selector).evaluateAll(paths => paths.map(path => path.getAttribute('d'))));
  }
  if (!pad) {
    const reversals = probe.reversals;
    const ignored = await page.evaluate(async () => {
      document.activeElement.blur();
      const commands = [], exec = document.execCommand;
      document.execCommand = id => (commands.push(id), false);
      try {
        __ws.command('undo');
        const term = document.createElement('div'), helper = document.createElement('textarea');
        term.className = 'xterm'; term.append(helper); document.body.append(term);
        helper.focus(); __ws.command('redo'); term.remove();
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        return commands;
      } finally { document.execCommand = exec; }
    });
    assert.equal(probe.reversals, reversals);
    assert.deepEqual(ignored, [], 'body and terminal focus have no workspace editing command');
    await surface.focus();
  }
  for (const [key, steps, verb] of [['Meta+z', [2, 1, 0], 'undid'], ['Meta+Shift+z', [1, 2, 3], 'redid']]) {
    for (const n of steps) {
      await page.keyboard.press(key);
      await page.waitForFunction(([selector, expected]) =>
        JSON.stringify([...document.querySelectorAll(selector)].map(path => path.getAttribute('d'))) === expected,
        [selector, JSON.stringify(states[n])]);
    }
    if (record) assert.deepEqual((await record()).lines.slice(0, 3).map(line => line.action), Array(3).fill(verb));
  }
  if (!pad) {
    const drawing = page.locator('.board-thing.drawing').last();
    const identity = await drawing.getAttribute('data-board-key');
    await surface.focus();
    await page.keyboard.press('Meta+z');
    await page.waitForFunction(([selector,n]) => document.querySelectorAll(selector).length === n, [selector, states[2].length]);
    const box = await surface.boundingBox();
    probe.revisions = [];
    await page.mouse.click(box.x + box.width * .55, box.y + box.height * .53);
    await page.waitForFunction(([selector,n]) => document.querySelectorAll(selector).length === n, [selector, states[3].length]);
    assert.equal(await drawing.getAttribute('data-board-key'), identity, 'a stroke after Undo continues the same drawing');
    const revisions = probe.revisions;
    probe.revisions = undefined;
    assert.equal(revisions.length, 2);
    assert.notEqual(revisions[0], revisions[1]);
    assert.equal(revisions[1], probe.noteRevision, 'the retry uses the concurrent note’s revision');
    await page.evaluate(() => (__fake.records.faults ??= {})['plan.board_write'] = 'The drawing could not be saved.');
    await page.mouse.click(box.x + box.width * .55, box.y + box.height * .57);
    await page.locator('.board-failure').waitFor();
    assert.equal(await page.locator('.board-ink > path').count(), 1, 'refused ink stays on the board');
    await page.evaluate(() => delete __fake.records.faults['plan.board_write']);
    states[3] = await page.locator(selector).evaluateAll(paths => paths.map(path => path.getAttribute('d')));
  }
  // The next hand edit is a shape. The same key reverses it before touching any of the restored ink.
  await page.locator('[data-pen=line]').click();
  const box = await surface.boundingBox(), x = box.x + box.width * .42, y = box.y + box.height * .68;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 78, y + 19, {steps: 4});
  await page.mouse.up();
  const shape = page.locator(pad ? '.scratch-ink [data-pad-shape]' : '.board-thing.shape-line').last();
  await shape.waitFor();
  await page.keyboard.press('Meta+z');
  await shape.waitFor({state:'detached'});
  assert.deepEqual(await page.locator(selector).evaluateAll(paths => paths.map(path => path.getAttribute('d'))), states[3]);
  await page.keyboard.press('Meta+Shift+z');
  await shape.waitFor();
  if (!pad) {
    await page.keyboard.press('Escape');
    await surface.focus();
    await page.keyboard.press('f');
  }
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
  if (width === 1180) {
    const page = await require('./state-pictures.cjs').visit(browser,url,'pad','empty');
    try {
      await strokeHistory(page, true);
      const caption = page.getByLabel('What the sketch shows');
      await caption.focus();
      const before = await caption.inputValue();
      await page.keyboard.insertText('Three strokes');
      await page.keyboard.press('Meta+z');
      assert.equal(await caption.inputValue(), before);
      await page.keyboard.press('Meta+Shift+z');
      assert.equal(await caption.inputValue(), before+'Three strokes');
      await page.evaluate(() => __ws.command('undo'));
      assert.equal(await caption.inputValue(), before);
      await page.evaluate(() => __ws.command('redo'));
      assert.equal(await caption.inputValue(), before+'Three strokes');
      assert.equal(await page.locator('.scratch-ink > path').count(), 3);
    } finally { await page.context().close(); }
  }
  if (historyOnly) return;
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
  const read = () => core.rpc('plan.read',{project_id:id});
  const byPerson = async name => {
    const plan = await read(), element = plan.items.find(i => i.element.name === name).element;
    await core.rpc('plan.write',{project_id:id,if_rev:plan.rev,edit:{kind:'write',element,after:null}});
  };
  for (const name of ['Choose tea','Ring once']) await byPerson(name);
  const connection = await core.connect();
  const probe = {reversals: 0};
  const fixture = async (name, args) => {
    if (name === 'plan.board_history') probe.reversals++;
    if (name === 'plan.board_write' && probe.revisions) {
      probe.revisions.push(args.if_rev);
      if (probe.revisions.length === 1) {
        const note = {key:'pin/'+require('node:crypto').randomUUID(), x:2600, y:2000, part:null,
          pin:{says:'Concurrent note',agent:null,body:{kind:'note',words:'Concurrent note'}}};
        probe.noteRevision = (await core.rpc(name, {...args, put:[note]})).rev;
      }
    }
    return connection(name, args);
  };
  const page = await open(browser,{url,records,label:'workspace',viewport:{width,height:820},dpr:1,
    query:'?project='+id+'&tab=project',projectFixture:fixture});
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
  // Unified Part List: steps live in the Steps section (section[data-tool=flow]) as plain rows.
  const stepsSection = page.locator('section.part-section[aria-label="Steps"]');
  const nodes = stepsSection.locator('.plan-line');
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
    if (width === 1180) {
      const record = () => core.rpc('plan.record', {project_id:id, decisions:false});
      await strokeHistory(page, false, record, probe);
      const key = await page.locator('.board-thing.drawing').getAttribute('data-board-key');
      // Opening the saved drawing restores this Draw route, including in a detached window.
      const pinned = await open(browser, {url,records,label:'workspace',viewport:{width,height:820},
        query:'?project='+id+'&tab=draw',projectFixture:await core.connect(),
        init:'localStorage.setItem('+JSON.stringify('align52.draw-route.'+id)+','+
          JSON.stringify(JSON.stringify({intent:{boardPin:key}}))+')'});
      try {
        await pinned.locator('.scratch-ink > path').first().waitFor();
        await strokeHistory(pinned, true, record);
      } finally { await pinned.context().close(); }
      await page.locator('[data-part="'+part+'"]').dblclick();
      await page.locator('.board-worktable[data-scope]').waitFor();
      const previous = (await record()).lines[0].id;
      await board.focus();
      await page.keyboard.press('Meta+z');
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal((await record()).lines[0].id, previous, 'the empty part history leaves the project board alone');
      await strokeHistory(page, false, record, probe);
      await page.locator('.path-up').click();
      await board.getByRole('group', {name:'Steep timer',exact:true}).waitFor();
      assert.deepEqual(await page.evaluate(([project,part]) => {
        const histories = __ws.planFor(project).boardHistories;
        return [histories.has(part), !!histories.get('')?.undo.length];
      }, [id,part]), [false,true], 'closing the part releases its history and keeps the project board history');
      if (historyOnly) return;
    }
    // The drawing-history visit acknowledges existing writes. Create the three rules for the subsequent first reading.
    for (const [i,words] of decisions.entries()) cli('--as',i === 2 ? 'claude' : 'codex','decide','--at',part,words,'--because','.align52/project/parts.md:1');
    await byPerson(decisions[0]);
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
    await require('./part-list.cjs')(page);
    await stepsSection.locator('.section-toggle').click();
    await nodes.nth(3).waitFor();
    assert.equal(await nodes.count(),4);
    assert.equal(await nodes.locator('.author-mark').count(),4);
    assert.equal(await nodes.locator('[data-writer=you]').count(),2);
    assert.equal(await section.locator('.section-toggle .author-mark').count(),0);
    await shot('closed');
    await nodes.nth(1).click();
    const detail=stepsSection.locator('.plan-row.selected');
    assert.ok((await detail.locator('.sentence').innerText()).includes('Count down from the time on the selected tea card.'));
    await shot('detail');
    await nodes.nth(1).press('ArrowDown');
    assert.ok(await nodes.nth(2).evaluate(el => el === document.activeElement));
    await nodes.nth(2).press('ArrowUp');
    assert.ok(await nodes.nth(1).evaluate(el => el === document.activeElement));
    await page.keyboard.press('Escape');
    assert.equal(await detail.count(),0);
    await nodes.nth(1).click();await button('Change').click();await shot('change-step');
    await page.keyboard.press('Escape');
    await checkSelectedFocus(detail);
    await page.keyboard.press('Escape');
    const join=button('Add a step after Start timer');
    await join.hover(); await shot('arrow'); await join.click(); await shot('insert-step');
    await keepStep('Warm cup','Warm the cup with a little water.');
    assert.deepEqual(await readOrder('step'),['Choose tea','Start timer','Warm cup','Pour water','Ring once']);
      await nodes.nth(1).focus();await page.keyboard.press('Tab');await page.keyboard.press('Enter');
      await page.getByRole('textbox',{name:'Step name'}).press('Escape');
      await button('Add a step after Ring once').click();await page.getByRole('textbox',{name:'Step name'}).press('Escape');
    await nodes.last().focus();await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement.className),'row-insert');
    await page.keyboard.press('Enter');
    await keepStep('Serve','Pour the tea into the cup.');
    assert.equal((await readOrder('step')).at(-1),'Serve');
    await section.locator('.section-toggle').click();
    const rows=section.locator('.plan-line');
    assert.equal(await rows.locator('.author-mark[data-new]').count(),2);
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
    const starts=await page.locator('.part-body .part-section .plan-line.list-entry-plain .sentence').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().left));
    assert.ok(Math.max(...starts)-Math.min(...starts)<1, 'Plain groups align every sentence');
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
    assert.equal((await readOrder('step')).at(-1),'Read dial');
    await page.locator('.path-up').click();await page.locator('[data-part="'+part+'"]').dblclick();
    await require('./part-list.cjs')(page);
    await stepsSection.locator('.section-toggle').click();
    await nodes.nth(1).waitFor();
    assert.equal(await nodes.nth(1).locator('.entry-maker').getAttribute('title'),'Codex');
    if (width >= 720) assert.match(await nodes.nth(1).locator('.entry-maker').innerText(),/Codex/);
    const mark=nodes.nth(1).locator('.entry-maker .author-mark');
    await mark.waitFor();assert.equal(await mark.getAttribute('data-new'),null);
    await nodes.nth(1).click();assert.equal(await button('Show what changed').count(),0);
    await nodes.nth(1).press('Escape');assert.equal(await detail.count(),0);
    await boardFields(page,engine,width,out);
    assert.deepEqual(page.errors,[]);
    console.log(engine,width,'flow, persisted positions, selection, fields, gutters and board grid passed');
  } finally {await page.context().close();}
}

async function main() {
  const out=process.argv.slice(2).find(arg => !arg.startsWith('--'));
  if(out) fs.mkdirSync(out,{recursive:true});
  const server=await serve(path.join(__dirname,'../ui/dist'));
  try {
    for (const type of checkEngines()) {
      const engine = type.name();
      const browser=await type.launch();
      try {
        for (const width of historyOnly ? [1180] : [360,720,1180]) {
          const temp=temporaryFolder();const core=await planService(temp);
          try {await check(core,temp,browser,engine,width,server.url,out);}
          finally {await core.close();}
          await canvasFields(browser,server.url,engine,width,out);
          if (historyOnly) continue;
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