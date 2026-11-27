// “Challenge and roles”. The built window uses an isolated service and two
// fixture adapter identities. Every plan report goes through the session CLI.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const project = '01930000-0000-7000-8000-000000000026';
const part = 'part/steep-timer';
const step = 'flow/steep-timer/ring';
const original = 'Ring once the selected steep time has elapsed.';
const updated = 'Ring once, even if the window has closed.';
const words = {
  gap:'What happens when the steep stops early?',
  contradiction:'The flow and the picture disagree on the number of presses.',
  assumption:'The bell can ring with the window closed.',
  unclear:'Which clock supplies the elapsed time?',
};

async function fixture(args) {
  const at = args.indexOf('--hook');
  if (at < 0) { console.log('probed'); return; }
  const exe = args[at+1];
  const run = (...args)=>execFileSync(exe,args,{encoding:'utf8',timeout:18000});
  const event = (...events)=>run('fixture-agent','--hook',exe,...events.map(e=>'event:'+e));
  const cli = (...args)=>run('project',...args);
  event('ready','turn_started');
  const reading = process.env.TASKTAP_CHALLENGE_READING;
  if (reading) {
    const material = cli('read');
    assert.equal(material, fs.readFileSync(reading,'utf8'));
    if (material.includes(original)) {
      assert.ok(material.includes('A steep ends with one ring.'));
      for (const [kind,text] of Object.entries(words))
        cli('challenge',kind,'--at',kind==='gap'?step:part,'--says',text);
      cli('challenge','gap','--at',step,'--says',words.gap);
      assert.throws(()=>cli('challenge','gap','--at','purpose','--says','Wrong part.'));
    } else {
      assert.ok(material.includes(updated));
      assert.ok(!material.includes('A steep ends with one ring.'),'the unchanged part is absent');
      assert.ok(!material.includes(original),'the previous version of the step is absent');
    }
    await pause(600);
    cli('challenge','finish');
  } else if (fs.existsSync('bell.txt') && path.basename(path.dirname(process.cwd()))==='challenge-runs') {
    assert.equal(fs.readFileSync('bell.txt','utf8'),'ring');
    fs.writeFileSync('bell.txt','trial edit');
    fs.writeFileSync('trial-only.txt','disposable');
    await pause(800);
    cli('challenge','finding','holds','--says','The bell rang after the window closed.');
  } else if (args.join('\n').includes('Read back the answer')) {
    cli('propose','change',part,'--says','An early stop clears the timer.');
  } else {
    cli('propose','part','Steep timer','--says','A steep ends with one ring.');
  }
  event('turn_finished:Reported to the part.');
}
async function until(message, read) {
  for (let i=0;i<200;i++) { const result=await read(); if (result) return result; await pause(100); }
  throw Error('Timed out waiting for '+message);
}
async function check() {
  const root=path.resolve(__dirname,'..');
  const {planService}=require('./project-surface-check.cjs');
  const {connectPage}=require('./rebuild-loop.cjs');
  const {serve}=require('./motion-pages.cjs');
  const engine=require('./check-browser.cjs');
  const temp=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'tasktap-challenge-')));
  const home=path.join(temp,'home'), bin=path.join(temp,'bin'), folder=path.join(temp,'Tea card');
  for (const dir of [home,bin,folder]) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(folder,'bell.txt'),'ring');
  const exe=path.join(root,'core/target/debug/tasktap');
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
  fs.writeFileSync(path.join(bin,'fixture-agent'),'#!/bin/sh\nexec '+quote(process.execPath)+' '+quote(__filename)+' --as-agent "$@"\n',{mode:0o755});
  fs.symlinkSync(exe,path.join(bin,'tasktap'));
  const env={PATH:process.env.PATH,HOME:home,TMPDIR:temp,LANG:'en_US.UTF-8',SHELL:'/bin/sh',
    XDG_CONFIG_HOME:path.join(home,'config'),XDG_CACHE_HOME:path.join(home,'cache'),XDG_DATA_HOME:path.join(home,'data')};
  let core,server,browser,context;
  try {
    core=await planService(temp,bin,env,exe);
    const rpc=core.rpc;
    await rpc('project.add',{id:project,folder});
    await rpc('put',{c:'projects',id:project,patch:{isolate:'never'}});
    const roles={draw:'fixture-probed',challenge:'fixture',build:'fixture',check:'claude'};
    const setRoles=patch=>rpc('put',{c:'prefs',id:'agent_roles',patch});
    await assert.rejects(setRoles({...roles,challenge:roles.draw}));
    await setRoles(roles);
    const read=()=>rpc('plan.read',{project_id:project});
    const view=()=>rpc('challenge.read',{project_id:project,part});
    const act=action=>rpc('challenge.act',{project_id:project,part,action});
    const stage=async()=>(await rpc('plan.stages',{project_id:project})).parts[part];
    await rpc('thought.capture',{id:'01930000-0000-7000-8000-000000002600',agent:roles.draw,
      project_id:project,source:'generated',strokes:[],text:'Propose the steep timer.'});
    const proposed=await until('the drawing agent to propose the timer',async()=>(await read()).proposals[0]);
    assert.equal(proposed.author.agent,roles.draw);
    await rpc('plan.take',{project_id:project,if_rev:(await read()).rev,proposal:proposed.id});
    const writeStep=async text=>rpc('plan.change',{project_id:project,if_rev:(await read()).rev,
      edit:{kind:'write',element:{key:step,name:'Ring',text,body:{kind:'step',part},pictures:[]}}});
    await writeStep(original);
    await setRoles({...roles,draw:roles.challenge,challenge:roles.draw});
    await assert.rejects(act({do:'start'}),/drew this part/);
    await setRoles(roles);
    server=await serve(path.join(root,'ui/dist'));
    browser=await engine.launch();
    const record=process.argv.includes('--record');
    const viewport={width:1280,height:800};
    context=await browser.newContext({viewport,...(record?{recordVideo:{dir:temp,size:viewport}}:{})});
    const page=await context.newPage();
    page.setDefaultTimeout(16000);
    await connectPage(page,core,server.url,'?project='+project+'&tab=project');
    const key=name=>page.getByRole('button',{name,exact:true});
    await page.locator('[data-tool=challenge]').click();
    await page.locator('[data-part="'+part+'"]').click();
    await key('Challenge part').click();
    const section=page.getByRole('region',{name:'Challenges',exact:true});
    await section.getByText('4 open',{exact:true}).waitFor();
    await until('the independent reading',async()=>(await view()).reviewed);
    assert.equal((await stage()).tested,false);
    assert.equal((await read()).challenges.length,4);
    const row=kind=>section.locator('.challenge-row').filter({hasText:words[kind]});
    await row('gap').getByRole('button',{name:'Answer',exact:true}).click();
    await section.getByLabel('Answer',{exact:true}).fill('An early stop clears the timer.');
    await key('Save answer').click();
    for (const kind of ['contradiction','unclear']) {
      await row(kind).getByRole('button',{name:'Answer',exact:true}).click();
      await key('Set aside').click();
      if(kind==='unclear') assert.equal(await key('Save reason').isDisabled(),true);
      await section.getByLabel('Reason',{exact:true}).fill(kind==='unclear'?'The system clock supplies the time.':'The flow is the agreed version.');
      await key('Save reason').click();
    }
    await until('the drawing agent’s readback proposal',async()=>(await read()).proposals.some(p=>p.author.agent===roles.draw));
    await row('assumption').getByRole('button',{name:'Try it'}).click();
    await section.getByText(/Holds — The bell rang/).waitFor();
    await until('Tested after the last resolution',async()=>(await stage()).tested);
    assert.equal(fs.readFileSync(path.join(folder,'bell.txt'),'utf8'),'ring');
    assert.equal(fs.existsSync(path.join(folder,'trial-only.txt')),false);
    const copies=path.join(temp,'data/challenge-runs');
    await until('all trial files to be discarded',()=>!fs.readdirSync(copies).length);
    const first=(await view()).reviewed;
    await act({do:'start'});
    assert.equal((await view()).reviewed,first);
    await writeStep(updated);
    assert.equal((await stage()).tested,false);
    await key('Challenge changes').click();
    await until('Tested after just the changed entry',async()=>(await stage()).tested);
    assert.notEqual((await view()).reviewed,first);
    await section.getByText('Steep timer has no open challenges.').waitFor();
    await pause(550);
    if(record) {
      const video=page.video();
      await context.close(); context=null;
      const output=path.join(root,'output/rebuild/challenge');
      fs.mkdirSync(output,{recursive:true});
      await video.saveAs(path.join(output,'fixture.webm'));
    }
    console.log('Four point kinds, author exclusion, text readback, reasons, disposable trial, Tested and changed-only rereading passed.');
  } finally {
    await context?.close(); await browser?.close(); await server?.close(); await core?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
(process.argv.includes('--as-agent')?fixture(process.argv.slice(3)):check()).catch(e=>{console.error(e);process.exitCode=1;});
