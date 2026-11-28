// Exercise the window side of the final join, including the device calls
// whose core implementation follows this worktree. Old cores keep their
// original handshake in the real-service project checks.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium, webkit} = require('playwright');
const {open, serve} = require('./motion-pages.cjs');
const {fixture} = require('./craft-scenes.cjs');
const extraCalls = ['package.summary','package.messages','plan.restore','challenge.revise'];

async function screen(browser, url, scene, view, handler, tab='project', init) {
  let watcher;
  const record = () => {
    scene.plan.rev++;
    watcher?.(structuredClone(scene.plan));
    watcher = undefined;
  };
  const page = await open(browser,{url, label:'workspace', dpr:1, records:scene.records, extraCalls, init,
    query:'?project='+scene.id+'&tab='+tab+(view?'&focus=review:'+scene.id+'/'+view:''),
    projectFixture:async (name,args)=>{
      if (name==='plan.read') {
        if (args.since===scene.plan.rev) return new Promise(resolve=>watcher=resolve);
        return scene.plan;
      }
      if (name==='package.activity') throw Error('Project conversations exceed one reply.');
      const result=await handler(name,args,record);
      if (result!==undefined) return result;
      if (name==='package.summary') return {runs:[],checks:[],message_counts:{},choose_reviewer:false,next:null};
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

async function challenge(browser,url,settled=false) {
  const scene=fixture('many','challenge');
  const point=scene.plan.challenges[1];
  point.at='pin/tide';
  if (settled) point.resolution={state:'answered',words:'Use metres.'};
  scene.plan.board.push({key:point.at,x:2,y:5,part:point.part,
    pin:{says:'The tide scale',agent:'codex',body:{kind:'note',words:'Scale in feet'}}});
  let refuse=true;
  const {page}=await screen(browser,url,scene,point.part,(name,args,record)=>{
    if (name==='challenge.act') {
      point.resolution={state:'answered',words:args.action.words};record();return {};
    }
    if (name==='challenge.revise') {
      assert.deepEqual(args.expected,point.resolution);
      assert.deepEqual([args.project_id,args.part,args.point],[scene.id,point.part,point.id]);
      if(refuse){
        refuse=false;point.resolution={state:'answered',words:'Read the tide gauge.'};record();
        throw Error('The saved answer changed in the other window.');
      }
      point.resolution=args.resolution;record();return {rev:scene.plan.rev};
    }
  });
  try {
    const row=page.locator('[data-challenge-at="pin/tide"]');
    if (!settled) {
      await btn(row,'Answer').click();
      await page.getByLabel('Answer',{exact:true}).fill('Use metres.');
      await btn(page,'Save answer').click();
      await page.waitForFunction(()=>window.__fake.sent);
      const text=await page.evaluate(()=>__fake.sent.text);
      assert(text.includes('tasktap project read --at pin/tide'));
      assert(text.includes('Use metres.') && !text.includes('propose change part/'));
    }
    await row.getByText('Answered — Use metres.').click();
    const field=page.getByLabel('Answer',{exact:true});
    assert.equal(await field.inputValue(),'Use metres.');
    await field.fill('Use centimetres.');
    await btn(page,'Save answer').click();
    await page.getByRole('alert').filter({hasText:'other window'}).waitFor();
    assert.equal(await field.inputValue(),'Use centimetres.');
    assert(await btn(page,'Save answer').isDisabled());
    await btn(page,'Read current resolution').click();
    assert.equal(await field.inputValue(),'Use centimetres.');
    await btn(page,'Save answer').click();
    await row.getByText('Answered — Use centimetres.').click();
    await btn(page,'Reopen point').click();
    await btn(row,'Answer').waitFor();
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
    if(name==='challenge.act'){answered++;point.resolution={state:'answered',words:args.action.words};record();return {};}
    if(name==='thought.capture'){
      sent.push(args);
      if(sent.length===1)throw Error('The drawing agent is temporarily unavailable.');
      return args.id;
    }
  },'draw',init);
  try {
    await btn(page,'Ask for a draw-back').click();
    await page.getByRole('alert').filter({hasText:'drawing agent is temporarily unavailable'}).waitFor();
    await btn(page,'Read answer back').click();
    await page.getByText('Waiting for the draw-back',{exact:true}).waitFor();
    assert.deepEqual([drawings,answered,sent.length],[1,1,2]);
    assert.equal(sent[0].id,sent[1].id);
    assert(sent[1].text.includes('tasktap project read --at pin/tide'));
  } finally {await page.context().close();}
}

async function vision(browser,url) {
  const scene=fixture('many','vision');
  const line=scene.plan.items.find(i=>i.element.key==='vision/for-whom');
  line.agreement='unagreed';
  const prior=structuredClone(line);
  let savedRev;
  const {page,record}=await screen(browser,url,scene,'vision',(name,args,update)=>{
    if(name==='plan.change'){
      Object.assign(line,{element:args.edit.element,agreement:'agreed'});
      update();savedRev=scene.plan.rev;return {rev:savedRev};
    }
    if(name==='plan.restore'){
      assert.deepEqual(args,{project_id:scene.id,at:line.element.key,if_rev:scene.plan.rev,change_rev:savedRev});
      Object.assign(line,structuredClone(prior));update();return {rev:scene.plan.rev};
    }
  });
  try {
    const row=page.locator('[data-vision="vision/for-whom"]');
    const save=async(text)=>{
      await btn(row,'Edit For whom').click();
      await row.getByRole('textbox').fill(text);
      await btn(row,'Save').click();
      await row.getByText(text,{exact:true}).waitFor();
    };
    await save('Harbour crews.');
    scene.plan.board[0].x+=15; record();
    await btn(row,'Go back').click();
    await row.getByText(prior.element.text,{exact:true}).waitFor();
    assert.equal(line.agreement,'unagreed');
    await save('Harbour pilots.');
    line.element.text='Pilots on duty.'; record();
    await row.getByText(line.element.text,{exact:true}).waitFor();
    assert.equal(await btn(row,'Go back').count(),0);
  } finally { await page.context().close(); }
}

async function packages(browser,url,conversationOnly=false) {
  const scene=fixture('many','build'), key='package/bell';
  scene.plan.items.find(i=>i.element.key==='part/timer').agreement='changed';
  const cursors=[], builds=[];
  // The review's seventeen legal handoffs exceed a whole control frame.
  const messages=Array.from({length:17},(_,i)=>({
    session:'s', agent:'worker', message:{package:key,kind:'handoff',text:('Handoff '+(i+1)+'. ').padEnd(63000,'a')},
  }));
  const bytes=value=>Buffer.byteLength(JSON.stringify(value));
  assert(bytes(messages)>1024*1024 && messages.every(m=>bytes(m.message.text)<65536));
  let fail=true;
  const {page}=await screen(browser,url,scene,conversationOnly?key:'build',(name,args)=>{
    if(name==='package.summary') {
      assert.equal(args.project_id,scene.id);
      if(args.cursor===null)return {runs:[],checks:[],choose_reviewer:false,message_counts:{},next:'more'};
      assert.equal(args.cursor,'more');
      return {...scene.fixtureCall('package.activity'),messages:undefined,message_counts:{[key]:messages.length},next:null};
    }
    if(name==='package.build'){builds.push(args);return args.attempt;}
    if(name==='package.messages'){
      assert.equal(args.project_id,scene.id);assert.equal(args.package,key);
      cursors.push(args.after);
      if(args.after && fail){fail=false;throw Error('Conversation temporarily unavailable.');}
      const page={messages:args.after?messages.slice(8):messages.slice(0,8), next:args.after?null:150};
      assert(bytes(page)<1024*1024);
      return page;
    }
  });
  try {
    const detail=page.locator('.package-detail');
    if (!conversationOnly) {
      const row=page.getByRole('row').filter({hasText:'Sound the interval bell'});
      await row.getByText('Changed',{exact:true}).waitFor();
      for(const width of [360,720,1280]) {
        await page.setViewportSize({width,height:760});
        assert(await btn(row,'Build').evaluate(el=>{
          const box=el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
        }),'Changed leaves the Build key reachable at '+width);
      }
      await btn(row,'Build').click();
      const waiting=page.getByRole('row').filter({hasText:'Keep late cue changes'});
      assert.equal(await btn(waiting,'Build').count(),0);
      await btn(row,'Sound the interval bell').click();
      await detail.getByText('Changed',{exact:true}).waitFor();
      await btn(detail,'Build').click();
      assert.equal(builds.length,2);
      for(const args of builds)assert.deepEqual(Object.keys(args).sort(),['attempt','package','project_id']);
    }
    assert.deepEqual(cursors,[]);
    await btn(detail,'17 messages').click();
    await detail.getByText(/^Handoff 1\. /).waitFor();
    await btn(detail,'More messages').click();
    await detail.getByRole('alert').filter({hasText:'Conversation temporarily unavailable.'}).waitFor();
    await btn(detail,'Read messages again').click();
    await detail.getByText(/^Handoff 17\. /).waitFor();
    assert.deepEqual(cursors,[null,150,150]);
    assert.deepEqual(await detail.getByRole('region',{name:'Package messages'}).locator('.plan-row p').allTextContents(),messages.map(m=>m.message.text));
  } finally { await page.context().close(); }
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
        for (const [name,check] of Object.entries({draft:(b,u)=>sketch(b,u,true),unassigned:(b,u)=>sketch(b,u,false),challenge,drawnAnswer,correction:(b,u)=>challenge(b,u,true),vision,packages,conversation:(b,u)=>packages(b,u,true),registry})) {
          try {await check(browser,server.url);console.log(engine.name(),name,'passed');}
          catch(e){console.error(engine.name(),name,e.message);process.exitCode=1;}
        }
      } finally {await browser.close();}
    }
  } finally {await server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
