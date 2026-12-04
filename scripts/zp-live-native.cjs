// “Terminals first”. Both agents use their own authenticated command. The files
// in the private fixture folder let the camera follow a real, still-running turn.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {launch,sleep}=require('./app-driver.cjs');
const {temporaryFolder}=require('./test-folder.cjs');
const {filmed,options}=require('./z-join-native.cjs');
const sample=path.resolve(__dirname,'../core/tests/fixtures/project-plan');

async function until(test,label,ms=25000){
  const end=Date.now()+ms;
  do{if(await test())return;await sleep(50);}while(Date.now()<end);
  throw Error('Timed out waiting for '+label);
}
async function agent(sync,argv){
  const hook=argv.indexOf('--hook');
  if(hook<0)return console.log(argv.find(word=>word.startsWith('print:'))?.slice(6) ?? 'probed');
  const exe=argv[hook+1], words=argv.join('\n');
  const cli=(...args)=>execFileSync(exe,['project',...args],{encoding:'utf8',timeout:15000});
  const event=s=>execFileSync(exe,['fixture-agent','--hook',exe,'event:'+s]);
  const flag=k=>fs.writeFileSync(path.join(sync,k),'');
  const wait=k=>until(()=>fs.existsSync(path.join(sync,k)),k,90000);
  event('ready');event('turn_started');
  if(process.env.ALIGN52_CHALLENGE_READING){
    flag('testing');
    await wait('check');
    cli('challenge','unclear','--at','part/speech','--says','Which voice cue ends the line?');
    flag('point');
    await wait('finish');
    cli('challenge','finish');
  }else if(words.includes('Follow two parts')){
    cli('change','part/speech','--says','Speech transcribes the rehearsal cues.');
    cli('challenge','start','--at','part/speech');
    flag('reader');
    await wait('read');
    fs.writeFileSync(path.join(sync,'sent'),String(Date.now()));
    cli('read','--at','part/core');
    cli('read','--at','part/site');
    flag('read-done');
    await wait('write');
    cli('note','--at','part/core','The service owns the cue clock.');
    const receipt=cli('note','--at','part/site','The guide names the cue clock.');
    const key=receipt.match(/\((decided\/[^)]+)\)/)?.[1];
    assert.ok(key,receipt);
    fs.writeFileSync(path.join(sync,'entry-key'),key);
    try{cli('show','missing-fixture.svg','--at','part/site','--says','Show the guide.');throw Error('Expected missing file');}
    catch(e){assert(e.status && e.stderr.length);fs.writeFileSync(path.join(sync,'refusal'),e.stderr);}
    flag('written');
    await wait('entry');
    cli('read','--at',key);
    try{cli('show','missing-guide.svg','--at',key,'--says','Show the guide.');}
    catch(error){assert(error.status);}
    await wait('finish');
  }else if(words.includes('Read back the challenge')){
    cli('read','--at','part/speech');
  }else{
    flag('building');
    console.log('Building the contract in this terminal.');
    await wait('terminal-visible');
    console.log('The contract worker is still running in this pane.');
    await wait('finish');
    fs.writeFileSync('contract-built.txt','The contract is built.\n');
    execFileSync(exe,['package','report'],{input:JSON.stringify({built:['Built the contract.']})});
  }
  event('turn_finished:Fixture complete.');
}
async function run(){
  const sync=temporaryFolder();
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
  const program='#!/bin/sh\nexec '+[process.execPath,__filename,'--agent',sync].map(quote).join(' ')+' "$@"\n';
  const launchOptions={...options,fixturePrograms:{'fixture-agent':program}};
  const app=await launch(launchOptions);
  let other,win=app;
  const ask=s=>win.ask('workspace',s);
  const q=selector=>'document.querySelector('+JSON.stringify(selector)+')';
  const check=(expr,label,ms)=>until(()=>ask(expr),label||expr,ms);
  const wait=k=>until(()=>fs.existsSync(path.join(sync,k)),k);
  const cue=k=>fs.writeFileSync(path.join(sync,k),'');
  const rpc=(name,args)=>win.rpc(name,args);
  const board=async()=>{
    await check('!!'+q('.tab[data-id="project"]'),'Project tab');
    await ask(q('.tab[data-id="project"]')+'.click()');
    await check('!!'+q('[data-part="part/core"]'),'Core card');
  };
  const frame=async()=>{
    await ask(q('button[aria-label="Focus pane"]')+'?.click()');
    await check("document.querySelector('.project-board')?.clientWidth>810",'wide project pane');
    await sleep(250);
    await ask(`(()=>{const p=document.querySelector('.project-board'),r=p.getBoundingClientRect(),c=document.querySelector('[data-part="part/core"]').getBoundingClientRect();p.dispatchEvent(new WheelEvent('wheel',{deltaX:c.left-r.left-54,deltaY:c.top-r.top-102,cancelable:true}));return true})()`);
  };
  const live=(at,word)=>'[data-live-at="board:'+at+'"] button[aria-label*=" '+word+' since "]';
  const film=(name,i,action)=>filmed(win,name,i,action,'zP');
  try{
    fs.cpSync(sample,path.join(app.project,'.align52/project'),{recursive:true});
    await app.prepare();
    const project=await ask('__ws.ui.view'), args={project_id:project};
    await rpc('put',{c:'prefs',id:'agent_roles',patch:{draw:'fixture-probed',challenge:'fixture',build:'fixture',check:'claude'}});
    const cli=(...a)=>execFileSync(path.resolve(__dirname,'../host/binaries/fixtures/align52'),['project','--as','Nova',...a],{cwd:app.project,env:{HOME:path.join(app.tmp,'home'),ALIGN52_DATA:path.join(app.tmp,'data'),PATH:'/usr/bin:/bin'},encoding:'utf8'});
    cli('ready','package/the-contract');
    const page=await rpc('plan.read',args);
    // Lay out the disposable copy with all three parts in the camera's first row.
    const top=['part/core','part/site','part/speech'];
    const cards=[...top,'purpose',...page.items.map(i=>i.element).filter(e=>e.body.kind==='part'&&!top.includes(e.key)).map(e=>e.key)];
    const put=cards.map((key,i)=>({key,x:40+(i%3)*280,y:80+Math.floor(i/3)*275,part:null,pin:null}));
    fs.writeFileSync(path.join(app.project,'camera.json'),JSON.stringify({...args,if_rev:page.rev,put,remove:[]}));
    cli('board','camera.json');
    execFileSync('git',['-C',app.project,'add','.align52/project']);
    execFileSync('git',['-C',app.project,'-c','user.name=Fixture','-c','user.email=fixture@invalid','-c','commit.gpgsign=false','commit','-qm','Fixture plan']);
    await board();
    await ask(q('[data-part="part/site"]')+'.click()');
    await until(()=>cli('where').includes('Selected: part/site'),'where reads the card');
    await rpc('thought.capture',{...args,id:await ask('__ws.uuid7()'),source:'typed',agent:'fixture-probed',work_at:{at:'part/project-surface',word:'reading'},strokes:[],text:'Follow two parts'});
    await wait('reader');await wait('testing');
    const task=await rpc('package.launch',{...args,package:'package/the-contract',attempt:await ask('__ws.uuid7()')});
    await wait('building');
    await board();
    const buildMark=live('part/core','building');
    try{await check('!!'+q(buildMark),'standing package',3000);}
    catch(error){
      console.error('Core snapshot',await rpc('project.live',{...args,since:null}),'Window marks',await ask('[...document.querySelectorAll(".live-marks")].map(el=>[el.dataset.liveAt,el.textContent])'));
      throw error;
    }
    const terminal=await ask(`[...__ws.records.sessions.values()].find(s=>s.thought_id===${JSON.stringify(task)})?.terminal_id`);
    assert(terminal);
    const box=()=>ask(`JSON.stringify([...document.querySelectorAll('[data-part]')].map(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}))`);
    // Let the outside agent's camera-layout command leave before recording the run.
    await check("!document.querySelector('.live-outside[aria-label^=Nova],.live-outside[aria-label^=nova]')",'setup marks leave');
    await frame();
    const before=await box();
    const positions=raw=>JSON.parse(raw).map(([x,y])=>[x,y]);
    await film('board',1,async()=>{
      cue('read');await wait('sent');const start=Number(fs.readFileSync(path.join(sync,'sent'),'utf8'));
      await check('!!'+q(live('part/core','reading')),'read reaches the board',1000);
      const latency=Date.now()-start;
      assert(latency<1000);
      await wait('read-done');
      await check('!!'+q(live('part/site','reading')),'second read');
      assert.equal(await box(),before);
      await check('!!'+q(live('part/speech','testing')),'challenger');
      await sleep(850);
      cue('check');await wait('point');cue('write');await wait('written');
      await check('!!'+q('[data-live-at="board:part/site"] .live-refusal'),'refused picture');
      const refused=await ask(q('[data-live-at="board:part/site"] .live-refusal')+'.textContent');
      assert.ok(refused && fs.readFileSync(path.join(sync,'refusal'),'utf8').includes(refused),refused);
      console.log('Native read visible in '+latency+' ms. '+refused);
      const withRefusal=await box();
      await sleep(1000);
      await check('!'+q('[data-live-at="board:part/site"]'),'command marks leave',4000);
      assert.deepEqual(positions(await box()),positions(before));
      assert.equal(await box(),withRefusal);
    });
    await check('!!'+q(live('part/project-surface','reading')),'announced scope of the drawer');
    await ask(q('[data-part="part/speech"]')+'.dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
    await check('!!'+q('.challenge-section [data-live-at="challenge:part/speech"] button'),'challenger at the Challenges section');
    await ask(q('.part-heading h1 button')+'.click()');
    await film('part',2,async()=>{
      await ask(q('[data-part="part/site"]')+'.dispatchEvent(new MouseEvent("dblclick",{bubbles:true}))');
      const key=fs.readFileSync(path.join(sync,'entry-key'),'utf8');
      const entry='[data-element="'+key+'"]';
      await check('!!'+q(entry+' .plan-line'),'written entry');
      await ask(q(entry+' .plan-line')+'.click()');
      await until(()=>cli('where').includes('Selected: '+key),'selected entry round trip');
      cue('entry');
      await check('!!'+q(entry+' .live-refusal'),'refusal at the selected entry');
      await sleep(900);
      await ask(q('.part-heading h1 button')+'.click()');
    });
    await app.closeHost();
    other=await launch({...launchOptions,env:{ALIGN52_DATA:path.join(app.tmp,'data')}});
    win=other;
    await board();
    await frame();
    await film('reopen-terminal',3,async()=>{
      await check('!!'+q(buildMark),'standing marks after reopening');
      await check('!!'+q(live('part/speech','testing')),'standing challenge after reopening');
      await sleep(600);
      await ask(q(buildMark)+'.click()');
      await check(`document.querySelector('.pane.focus .tab[aria-selected=true]')?.dataset.id===${JSON.stringify(terminal)}`,'worker tab');
      await check(`__ws.engines.get(${JSON.stringify(terminal)})?.attached`,'worker terminal attaches');
      await until(()=>cli('where').trim()==='nothing selected','hidden board releases the selection');
      cue('terminal-visible');
      await check(`(()=>{const b=__ws.engines.get(${JSON.stringify(terminal)}).term.buffer.active;return Array.from({length:b.length},(_,i)=>b.getLine(i)?.translateToString(true)).join(' ').includes('still running in this pane')})()`,'fresh worker output');
      await sleep(1700);
      await board();
      await frame();
      await check('!!'+q(buildMark),'worker still stands before its report');
      cue('finish');
      await check('!'+q(buildMark),'worker mark leaves',18000);
    });
    console.log('PASS — two agents, a package, selection, refusal, card positions, expiry, reopen and terminal focus.');
  }finally{cue('terminal-visible');cue('finish');if(other)await other.quit();await app.quit();}
}
(process.argv[2]==='--agent'?agent(process.argv[3],process.argv.slice(4)):run()).catch(e=>{console.error(e);process.exitCode=1;});
