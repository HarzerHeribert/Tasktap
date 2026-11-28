// Foundry rules 1, 3, 7 and 10. Drive the same project controls as the
// close-up photographer. Measure their geometry and the data behind each sign.
// “Terminals first”: a package whose brief changed since agreement shows that quietly, and Build is its one key; no
// "Agree to" key stands before Build (lead's decisions 3 and 10).
const assert = require('node:assert/strict');
const {visit} = require('./state-pictures.cjs');
const button = (page,name) => page.getByRole('button',{name,exact:true});

async function ring(page, key) {
  await key.scrollIntoViewIfNeeded();
  await page.keyboard.press('Tab');
  await key.focus();
  assert(await key.evaluate(el => {
    if (!el.matches(':focus-visible')) return false;
    const style = getComputedStyle(el), box = el.getBoundingClientRect();
    const reach = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
    if (style.outlineStyle === 'none') return false;
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const r = parent.getBoundingClientRect(), clip = getComputedStyle(parent);
      if (clip.overflowX !== 'visible' && (box.left-reach < r.left-.5 || box.right+reach > r.right+.5)) return false;
      if (clip.overflowY !== 'visible' && (box.top-reach < r.top-.5 || box.bottom+reach > r.bottom+.5)) return false;
    }
    return true;
  }), 'Keyboard focus fits inside the clipping ancestors of '+await key.textContent());
}

async function pointer(page,key) {
  await key.scrollIntoViewIfNeeded();
  await key.evaluate(el=>el.blur());
  await page.mouse.move(0,0);
  const face = () => key.evaluate(el=>getComputedStyle(el).backgroundColor);
  const rest = await face();
  await key.hover();
  const hover = await face();
  await page.mouse.down();
  const press = await face();
  await page.mouse.move(0,0);
  await page.mouse.up();
  assert.notEqual(hover,rest,'Hover on '+await key.textContent());
  assert.notEqual(press,hover,'Press on '+await key.textContent());
}

async function toolbar(page) {
  const stages = page.locator('.stage-line button');
  for (const key of await stages.all()) await ring(page,key);
  for (const key of await page.locator('.stage-head button, .part-list th button:visible').all()) await pointer(page,key);
  const chip = page.locator('.compact-sort .surface-chip');
  const menu = page.locator('.compact-sort .surface-menu');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>__ws.call('put',{c:'prefs',id:'motion_ambient',patch:'breathing'}));
  // Sample the animation on the input event, independently of how fast the
  // test driver can take a screenshot. Keyboard input already has a target.
  async function motion(enter) {
    const reading = await chip.evaluate(async (key,enter)=>{
      if (enter) key.click();
      else document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      // Preact mounts the live menu on open and keeps an inert face during exit.
      await new Promise(queueMicrotask);
      const menu = key.parentElement.querySelector(enter ? '[data-picker]' : '[data-folding-picker]');
      const animation = menu?.getAnimations()[0];
      if (!animation) return null;
      const time = animation.effect.getTiming().duration;
      animation.pause();
      const opacity = value => {animation.currentTime=value;return +getComputedStyle(menu).opacity;};
      const start = opacity(time*.15), end = opacity(time*.85);
      return {time,start,end,focused: enter ? menu.contains(document.activeElement) : document.activeElement===key,
        inert:menu.inert, hidden:menu.getAttribute('aria-hidden') === 'true'};
    }, enter);
    assert(reading,'Menu moves on '+(enter?'open':'dismiss'));
    assert.equal(reading.time,enter?220:140);
    assert.equal(reading.focused,true);
    assert.equal(reading.inert,!enter);
    assert.equal(reading.hidden,!enter);
    assert(enter?reading.end>reading.start:reading.end<reading.start);
  }
  await motion(true); await motion(false);
  const reversed = await chip.evaluate(async key=>{
    const opacity = getComputedStyle(key.parentElement.querySelector('[data-folding-picker]')).opacity;
    key.click();
    await new Promise(queueMicrotask);
    const menu = key.parentElement.querySelector('[data-picker]');
    return {opacity,start:menu.getAnimations()[0].effect.getKeyframes()[0].opacity,focused:menu.contains(document.activeElement)};
  });
  assert.equal(Number(reversed.start),Number(reversed.opacity),'Reopening starts from the interrupted exit frame');
  assert(reversed.focused);
  await page.keyboard.press('End');
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Changed');
  await page.keyboard.press('Enter');
  await menu.waitFor({state:'hidden'});
  await chip.click();
  await menu.getByRole('menuitemradio',{name:'Stage',exact:true}).click();
  assert.match(await chip.innerText(),/Stage/);
  await page.emulateMedia({reducedMotion:'reduce'});
  await chip.press('ArrowDown');
  assert.equal(await menu.evaluate(el=>el.getAnimations().length),0);
  assert(await menu.locator('[aria-checked=true]').evaluate(el=>el.matches(':focus-visible')));
  await page.keyboard.press('Escape');
  assert(!await menu.isVisible());
}

function watchPlan(scene) {
  const {plan,fixtureCall} = scene;
  let notify;
  scene.fixtureCall = (name,args) => {
    if (name !== 'plan.read') return fixtureCall(name,args);
    return args.since === plan.rev ? new Promise(resolve=>{notify=resolve;}) : structuredClone(plan);
  };
  return () => {plan.rev++;notify?.(structuredClone(plan));};
}

async function challenge(browser,url) {
  let point, changed;
  const page = await visit(browser,url,'challenge','many',scene=>{
    point=scene.plan.challenges[2]; changed=watchPlan(scene);
  });
  try {
    await page.locator('.challenge-point').nth(2).locator('.challenge-result').click();
    point.resolution={state:'aside',reason:'Wait for the next rehearsal.'}; changed();
    await button(page,'Read current resolution').click();
    const reason=page.getByRole('textbox',{name:'Reason'});
    assert.equal(await reason.inputValue(),point.resolution.reason);
    assert(await button(page,'Save reason').isEnabled());
    await reason.fill('Check with the conductor.');
    point.resolution={state:'answered',words:'The conductor starts the clock.'}; changed();
    await button(page,'Compare edits').waitFor();
    assert(await button(page,'Save reason').isDisabled());
    await button(page,'Compare edits').click();
    assert.equal(await reason.inputValue(),'Check with the conductor.');
    assert((await page.getByLabel('Current wording').innerText()).includes(point.resolution.words));
    assert(await button(page,'Save reason').isEnabled());
  } finally {await page.context().close();}
}

async function packages(browser,url) {
  let rejectStart, finishRead, built=false, attempt=0;
  const page=await visit(browser,url,'package','many',s=>{
    const publish=watchPlan(s), read=s.fixtureCall;
    const brief=s.plan.items.find(i=>i.element.key==='package/timer');
    brief.agreement='changed';
    const worker=s.records.thoughts.find(t=>t.status==='working');
    s.fixtureCall=Object.assign((name,args)=>{
      if(name==='package.summary') return {runs:built?[{package:brief.element.key,thought:worker.id,agent:worker.agent,state:'building',result:null,picture_path:null}]:[],
        checks:[],next:null,message_counts:{[brief.element.key]:2},choose_reviewer:false};
      if(name==='package.messages') return args.after ? new Promise(resolve=>{finishRead=()=>resolve({messages:[],next:null});}) : {messages:[],next:1};
      if(name==='package.launch'){
        if(!attempt++)return new Promise((_,reject)=>{rejectStart=()=>reject(Error('The worker could not start.'));});
        built=true;return {thought:worker.id};
      }
      return read(name,args);
    },{calls:['plan.read','plan.facts','package.launch','package.summary','package.messages','sub','put']});
  });
  try {
    await page.setViewportSize({width:360,height:760});
    await page.evaluate(()=>__ws.call('put',{c:'prefs',id:'text_size',patch:'large'}));
    for (const key of await page.locator('.path-heading h1 button').all()) await ring(page,key);
    assert(await page.locator('.brief-line > span').evaluateAll(labels=>labels.every(label=>{
      const r=document.createRange();r.selectNodeContents(label);
      return r.getClientRects().length===1 && r.getBoundingClientRect().width<=label.clientWidth+1;
    })), 'Each brief label fits its column on one line');
    await pointer(page,button(page,'Edit Left out'));
    const primary=page.locator('.package-detail button.key:enabled');
    // “Realignment”, row 2.15: a changed brief is a quiet fact; no Agree key stands before Build.
    assert.equal(await page.locator('.package-detail button').filter({hasText:/Agree to/}).count(),0);
    await primary.filter({hasText:'Build'}).waitFor();
    assert.equal(await primary.count(),1);
    assert.equal(await page.locator('.package-detail button').filter({hasText:/Agree to/}).count(),0,'No agreement key stands before Build');
    await primary.click();
    const build=page.locator('.package-detail button').filter({hasText:/^Build$/});
    const spinner=build.locator('[data-sign=loading]');
    assert.equal(await spinner.count(),0);
    await spinner.waitFor();
    assert(await build.isDisabled());
    rejectStart();
    const alert=page.locator('.package-browser > [role=alert]');
    await alert.waitFor();
    assert.equal((await alert.innerText()).trim(),'The worker could not start.');
    await build.click();
    const working=page.locator('.package-working');
    await working.locator('[data-sign=working]').waitFor();
    assert.match(await working.innerText(),/Building,/);
    await button(page,'2 messages').click();
    const more=button(page,'More messages');
    await more.click();
    await page.locator('[aria-label="Package messages"] button:last-child [data-sign=loading]').waitFor();
    finishRead();
    await more.waitFor({state:'detached'});
  } finally {await page.context().close();}
}

async function settled(browser,url,state,reversible) {
  const page=await visit(browser,url,'package-return','many',s=>{
    const read=s.fixtureCall;
    s.result.workdir.changes=state;
    const item=s.plan.items.find(i=>i.element.key==='package/timer');
    item.element.body.package.state=state;
    s.fixtureCall=(name,args)=>{
      const result=read(name,args);
      if(name==='package.activity')return {...result,runs:result.runs.map(run=>({...run,state}))};
      if(name==='package.read_result' && reversible){
        result.plan_changes=[{kind:'write',element:item.element,after:null}];
        result.turned[0].undo={kind:'remove',at:item.element.key};
      }
      return result;
    };
  });
  try {
    const report=page.getByRole('region',{name:'Package result'});
    assert(await report.locator('dl').isVisible());
    const key=report.getByRole('button',{name:'Result',exact:true});
    assert.equal(await key.count(), Number(reversible));
    assert.equal(await report.getByRole('button',{name:'Discard',exact:true}).count(), Number(state === 'kept'));
    if(reversible){await key.click();assert(await button(page,'Undo this change').isVisible());}
  } finally {await page.context().close();}
}

module.exports=async function checkPlanControls(browser,url){
  const list=await visit(browser,url,'list','longest');
  try {
    await list.setViewportSize({width:360,height:760});
    await toolbar(list);
    // “Frames”. A project can take half of a 360 px window beside a terminal.
    await list.setViewportSize({width:180,height:760});
    const header=list.locator('.stage-head');
    assert(await header.evaluate(el=>[...el.querySelectorAll('button')].every(key=>{
      const r=key.getBoundingClientRect(), text=key.querySelector('b')?.getBoundingClientRect();
      return (!text || (text.left>=r.left && text.right<=r.right+0.5))
        && key.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    })), 'Each stage name fits its own key beside a narrow List');
  } finally {await list.context().close();}
  const settings=await visit(browser,url,'settings-agents','many');
  try {
    for(const width of [360,720,1180]){
      await settings.setViewportSize({width,height:760});
      await ring(settings,settings.locator('.agent-role .surface-chip:enabled').first());
    }
  } finally {await settings.context().close();}
  await challenge(browser,url);
  await packages(browser,url);
  for (const state of ['kept','discarded']) await settled(browser,url,state,false);
  await settled(browser,url,'kept',true);
  console.log('passed plan focus, pointer states, menu timing, challenge conflicts and package actions');
};
