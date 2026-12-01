// Final join. Drive saved plan changes through the running core. Provider failures use fixtures.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium, webkit} = require('playwright');
const {open, serve} = require('./motion-pages.cjs');
const {fixture} = require('./craft-scenes.cjs');
const {planService} = require('./project-surface-check.cjs');
const {connectPage} = require('./rebuild-loop.cjs');
const fs = require('node:fs');
const os = require('node:os');

async function screen(browser, url, scene, view, handler, tab='project', init) {
  let watcher;
  const record = () => {
    scene.plan.rev++;
    watcher?.(structuredClone(scene.plan));
    watcher = undefined;
  };
  const page = await open(browser,{url, label:'workspace', dpr:1, records:scene.records, init,
    query:'?project='+scene.id+'&tab='+tab+(view?'&focus=review:'+scene.id+'/'+view:''),
    projectFixture:async (name,args)=>{
      if (name==='plan.read') {
        if (args.since===scene.plan.rev) return new Promise(resolve=>watcher=resolve);
        return scene.plan;
      }
      const result=await handler(name,args,record);
      if (result!==undefined) return result;
      return scene.fixtureCall(name,args);
    }});
  page.setDefaultTimeout(4000);
  return {page,record};
}
const btn=(page,name)=>page.getByRole('button',{name,exact:true});

async function sketch(browser,url,empty) {
  const scene=fixture('many','pad');
  if (empty) { scene.plan.items=[];scene.plan.board=[]; }
  const caption='A harbour clock with a tide scale.';
  const pad={...scene.fixtureCall('picture.pad'),part:'',caption,
    strokes:[{color:0,points:Array.from({length:9600},(_,i)=>[i%600, i%340])}]};
  const chunks=[];
  const {page}=await screen(browser,url,scene,null,(name,args)=>{
    if (name==='picture.pad') return pad;
    if (name==='plan.board_upload') {
      assert.equal(args.offset,chunks.reduce((n,b)=>n+b.length,0));
      chunks.push(Buffer.from(args.bytes)); return args.last ? '.tasktap/project/board/files/tide.svg':'';
    }
  },'draw');
  try {
    await btn(page,empty?'Draft project from sketch':'Ask for a draw-back').click();
    await page.waitForFunction(()=>window.__fake.sent);
    const text=await page.evaluate(()=>__fake.sent.text);
    const bytes=Buffer.concat(chunks);
    assert(bytes.length>65536 && chunks.length>1,'the saved sketch spans upload frames');
    assert(bytes.toString().includes(caption));
    assert(text.includes(caption) && text.includes(scene.project.folder+'/.tasktap/project/board/files/tide.svg'));
    assert(!text.includes('<svg') && Buffer.byteLength(text)<65536);
  } finally { await page.context().close(); }
}

async function challenge(browser,url) {
  const scene=fixture('many','challenge');
  const point=scene.plan.challenges[1];
  point.at='pin/tide';
  scene.plan.board.push({key:point.at,x:2,y:5,part:point.part,
    pin:{says:'The tide scale',agent:'codex',body:{kind:'note',words:'Scale in feet'}}});
  const {page}=await screen(browser,url,scene,point.part,(name,args,record)=>{
    if (name==='challenge.change') {
      point.resolution={state:'answered',words:args.action.words};record();return {};
    }
  });
  try {
    await page.locator('section[data-tool=challenge] .section-toggle').click();
    const row=page.locator('[data-challenge-at="pin/tide"]');
    await row.locator('.challenge-words').click();
    await page.getByLabel('Answer',{exact:true}).fill('Use metres.');
    await btn(page,'Save answer').click();
    await page.locator('.challenge-result').filter({hasText:'Use metres.'}).waitFor();
    assert.equal(point.resolution.words,'Use metres.');
  } finally { await page.context().close(); }
}

async function drawnAnswer(browser,url) {
  const scene=fixture('many','challenge'), point=scene.plan.challenges[1];
  point.at='pin/tide';
  const pad={...scene.fixtureCall('picture.pad'),part:point.part,caption:'Draw the new tide scale.'};
  const route={intent:{draft:'',face:{part:point.part},question:point.words,challengePoint:point.id}};
  const init='localStorage.setItem('+JSON.stringify('tasktap.draw-route.'+scene.id)+','+JSON.stringify(JSON.stringify(route))+')';
  scene.records.pictureFiles ??= {};
  const sent=[];
  let answered=0, drawings=0;
  const {page}=await screen(browser,url,scene,null,(name,args,record)=>{
    if(name==='picture.pad') return pad;
    if(name==='picture.draw'){drawings++;return {file:'scale.svg',sentence:pad.caption};}
    if(name==='challenge.change'){answered++;point.resolution={state:'answered',words:args.action.words};record();return {};}
    if(name==='thought.capture'){
      sent.push(args);
      if(sent.length===1)throw Error('The drawing agent is temporarily unavailable.');
      return args.id;
    }
  },'draw',init);
  try {
    await btn(page,'Ask for a draw-back').click();
    await page.getByRole('alert').filter({hasText:'drawing agent is temporarily unavailable'}).waitFor();
    assert.equal(await btn(page,'Read answer back').count(),0);
    await btn(page,'Ask for a draw-back').click();
    await page.getByText('Waiting for the draw-back',{exact:true}).waitFor();
    assert.deepEqual([drawings,answered,sent.length],[1,1,2]);
    assert.equal(sent[0].id,sent[1].id);
    assert(sent[1].text.includes('tasktap project read --at pin/tide'));
  } finally {await page.context().close();}
}

// The real socket supplies the welcome, revision watches, action results and
// message cursors. Only the project files and past messages are seeded.
async function joined(browser,url) {
  const tmp=temporaryFolder(path.join(os.tmpdir(),'tasktap-joined-'));
  const folder=path.join(tmp,'Tide clock'), plan=path.join(folder,'.tasktap/project');
  const id=fixture('many','board').id, key='package/the-contract', part='part/core';
  const uuid=n=>'01930000-0000-7000-8000-'+String(n).padStart(12,'0');
  const aside=reason=>({state:'aside',reason});
  const point={id:uuid(2),run:uuid(3),part,at:part,kind:'gap',words:'Which scale?',agent:'fixture',resolution:aside('Original scale')};
  let core, context;
  try {
    fs.cpSync(path.resolve('core/tests/fixtures/project-plan'),plan,{recursive:true});
    fs.writeFileSync(path.join(plan,'challenges.json'),JSON.stringify({parts:{[part]:{snapshot:{},points:[point]}}}));
    core=await planService(tmp);
    await core.rpc('project.add',{id,folder});
    const read=()=>core.rpc('plan.read',{project_id:id});
    const before=(await read()).items.find(i=>i.element.key==='purpose');
    const messages=Array.from({length:17},(_,i)=>({session:uuid(4),agent:'fixture',
      message:{package:key,kind:'handoff',text:('Handoff '+(i+1)+'. ').padEnd(63000,'a')}}));
    const db=new (require('node:sqlite').DatabaseSync)(path.join(tmp,'data/core.db'));
    try {
      const post=db.prepare('INSERT INTO package_messages(project,data) VALUES (?,?)');
      for(const message of messages) post.run(id,JSON.stringify(message));
    } finally {db.close();}
    context=await browser.newContext();
    const openView=async view=>{
      const p=await context.newPage();
      await connectPage(p,core,url,'?project='+id+'&tab=project&focus=review:'+id+'/'+view);
      return p;
    };
    const p=await openView('vision'), row=p.locator('[data-vision="purpose"]');
    await btn(row,'Edit Purpose').click();
    await row.getByRole('textbox').fill('Read the tide clock.');
    await btn(row,'Save').click();
    await row.getByText('Read the tide clock.',{exact:true}).waitFor();
    const other=(await read()).items.find(i=>i.element.key===part).element;
    await core.rpc('plan.write',{project_id:id,if_rev:(await read()).rev,edit:{kind:'write',element:{...other,text:'Read the tide gauge.'}}});
    await p.locator('[data-vision="purpose"] button[title="Restore Purpose"]').waitFor();
    await btn(row,'Go back').click();
    await row.getByText(before.element.text,{exact:true}).waitFor();
    assert.deepEqual((await read()).items.find(i=>i.element.key==='purpose'),before);
    await p.close();
    const c=await openView(part);
    await c.locator('section[data-tool=challenge] .section-toggle').click();
    await c.getByRole('button',{name:/Set aside.*Original scale/}).click();
    const reason=c.getByLabel('Reason',{exact:true});
    await reason.fill('Use metres.');
    await core.rpc('challenge.change',{project_id:id,action:{do:'revise',point:point.id,expected:point.resolution,resolution:aside('Other reading')}});
    await btn(c,'Compare edits').waitFor();
    assert(await btn(c,'Save reason').isDisabled());
    await btn(c,'Compare edits').click();
    assert.match(await c.getByLabel('Current wording').innerText(),/Other reading/);
    assert.equal(await reason.inputValue(),'Use metres.');
    await btn(c,'Save reason').click();
    await c.getByRole('button',{name:/Set aside.*Use metres/}).click();
    await btn(c,'Reopen point').click();
    // Open again, the point has no state word and no answer under it.
    await c.locator('.challenge-point').first().locator('.challenge-reply').waitFor({state:'detached'});
    assert.equal(await c.locator('.challenge-point').first().locator('.challenge-state').count(),0);
    assert.equal((await read()).challenges[0].resolution.state,'open');
    await c.close();
    const conversation=await openView(key);
    await btn(conversation,'17 messages').click();
    await btn(conversation,'More messages').click();
    const rows=conversation.getByRole('region',{name:'Package messages'}).locator('.plan-row p');
    await rows.nth(16).waitFor();
    assert.deepEqual(await rows.allTextContents(),messages.map(m=>m.message.text));
  } finally {
    await context?.close();
    await core?.close();
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}

async function registry(browser,url) {
  const scene=fixture('many','registry'),prefs=scene.records.prefs;
  scene.records.prefs=prefs.filter(p=>!['chatgpt','own_model','model_choices'].includes(p.id));
  scene.records.prefs.push({id:'chatgpt',rev:1,value:{state:'waiting'}});
  let asked=0;
  const {page}=await screen(browser,url,scene,'registry',(name,args)=>{
    if(name==='helper.part'){if(!asked++) throw Error('The provider refused this request.');
      return args.pieces.map(code=>({code,part:'part/timer'}));}
  });
  try {
    await btn(page,'Hide code').click();await btn(page,'Map code').click();
    assert.equal(asked,0);
    await page.evaluate(()=>__fake.push({t:'change',rev:100,sets:[{c:'prefs',put:[{id:'chatgpt',rev:100,value:{state:'signed_in'}}]}]}));
    await page.getByRole('alert').filter({hasText:'The provider refused this request.'}).waitFor();
    await btn(page,'Ask for a suggestion').click();
    await btn(page,'Use Rehearsal timer').waitFor();
    assert.equal(asked,2);
  } finally {await page.context().close();}
}
(async()=>{
  const server=await serve(process.env.SURFACE_DIST || path.resolve(__dirname,'../ui/dist'));
  try{
    for(const engine of [chromium,webkit]){
      const browser=await engine.launch();
      try {
        for (const [name,check] of Object.entries({draft:(b,u)=>sketch(b,u,true),unassigned:(b,u)=>sketch(b,u,false),challenge,drawnAnswer,joined,registry})) {
          try {await check(browser,server.url);console.log(engine.name(),name,'passed');}
          catch(e){console.error(engine.name(),name,e.message);process.exitCode=1;}
        }
      } finally {await browser.close();}
    }
  } finally {await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
