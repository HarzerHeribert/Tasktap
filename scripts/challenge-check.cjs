// “Challenge and roles”. The built window uses an isolated service and two
// fixture adapter identities. Every plan report goes through the session CLI.
const { temporaryFolder } = require('./test-folder.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const { writtenEdit, changedChallenge } = require('./written-plan.cjs');
const project = '01930000-0000-7000-8000-000000000026';
const part = 'part/steep-timer';
const step = 'flow/steep-timer/ring';
const original = 'Ring once the selected steep time has elapsed.';
const updated = 'An early stop clears the timer without ringing.';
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
    } else if (material.includes('Draw the elapsed clock.')) {
      cli('challenge','unclear','--at',part,'--says','What shows the elapsed time?');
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
  } else if (args.join('\n').includes('Draw back the sketch')) {
    fs.writeFileSync('clock-reading.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>');
    cli('show','clock-reading.svg','--at',part,'--says','The face shows elapsed time.');
  } else {
    // “Realignment”, rule 3: the drawing agent's part holds at once with its mark.
    cli('part','Steep timer','--says','A steep ends with one ring.');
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
  const temp=fs.realpathSync(temporaryFolder(path.join(os.tmpdir(),'tasktap-challenge-')));
  const home=path.join(temp,'home'), bin=path.join(temp,'bin'), folder=path.join(temp,'Tea card');
  for (const dir of [home,bin,folder]) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(folder,'bell.txt'),'ring');
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
  fs.writeFileSync(path.join(bin,'fixture-agent'),'#!/bin/sh\nexec '+quote(process.execPath)+' '+quote(__filename)+' --as-agent "$@"\n',{mode:0o755});
  const env={PATH:process.env.PATH,HOME:home,TMPDIR:temp,LANG:'en_US.UTF-8',SHELL:'/bin/sh',
    XDG_CONFIG_HOME:path.join(home,'config'),XDG_CACHE_HOME:path.join(home,'cache'),XDG_DATA_HOME:path.join(home,'data')};
  let core,server,browser,context,page,observer;
  try {
    core=await planService(temp,bin,env);
    fs.symlinkSync(core.exe,path.join(bin,'tasktap'));
    const rpc=core.rpc;
    await rpc('project.add',{id:project,folder});
    await rpc('put',{c:'projects',id:project,patch:{isolate:'never'}});
    const roles={draw:'fixture-probed',challenge:'fixture',build:'fixture',check:'claude'};
    const setRoles=patch=>rpc('put',{c:'prefs',id:'agent_roles',patch});
    await assert.rejects(setRoles({...roles,challenge:roles.draw}));
    await setRoles(roles);
    const read=()=>rpc('plan.read',{project_id:project});
    const view=()=>rpc('challenge.read',{project_id:project,part});
    const act=action=>changedChallenge(rpc,project,part,action);
    const stage=async()=>(await rpc('plan.facts',{project_id:project})).parts[part];
    await rpc('thought.capture',{id:'01930000-0000-7000-8000-000000002600',agent:roles.draw,
      project_id:project,source:'generated',strokes:[],text:'Write the steep timer.'});
    const written=await until('the drawing agent to write the timer',async()=>(await read()).items.find(i=>i.element.key===part));
    assert.equal(written.element.author?.agent,roles.draw);
    const seed = process.argv.indexOf('--seed-part');
    if(seed >= 0) {
      fs.cpSync(path.join(folder,'.tasktap'),path.join(process.argv[seed+1],'.tasktap'),{recursive:true});
      return;
    }
    const capture = async name => {
      if (!process.argv.includes('--shots')) return;
      const dir=path.join(root,'output/rebuild/join-4');fs.mkdirSync(dir,{recursive:true});
      await page.screenshot({path:path.join(dir,name+'.png')});
    };
    const writeStep=async text=>writtenEdit(rpc,{project_id:project,if_rev:(await read()).rev,
      edit:{kind:'write',element:{key:step,name:'Ring',text,body:{kind:'step',part},pictures:[]}}});
    await writeStep(original);
    await setRoles({...roles,draw:roles.challenge,challenge:roles.draw});
    await assert.rejects(act({do:'start'}),/drew this part/);
    await setRoles(roles);
    server=await serve(path.join(root,'ui/dist'));
    browser=await engine.launch();
    const record=process.argv.includes('--record');
    const beat=()=>record?pause(1450):Promise.resolve();
    const viewport={width:1280,height:800};
    context=await browser.newContext({viewport,...(record?{recordVideo:{dir:temp,size:viewport}}:{})});
    page=await context.newPage();
    page.setDefaultTimeout(16000);
    await connectPage(page,core,server.url,'?project='+project+(record?'&tab=project':''));
    if (!record) await page.getByRole('tab',{name:'Project',exact:true}).click();
    const key=name=>page.getByRole('button',{name,exact:true});
    await beat();
    await page.locator('[data-tool=challenge]').click();
    await page.locator('[data-part="'+part+'"]').click();
    await beat();
    let board;
    if (record) {
      observer = await browser.newContext({viewport, recordVideo:{dir:temp,size:viewport}});
      board = await observer.newPage();
      await connectPage(board,core,server.url,'?project='+project+'&tab=project');
      await board.locator('[data-part="'+part+'"]').waitFor();
      await board.evaluate(() => {document.documentElement.dataset.effects='full';});
    }
    await key('Challenge part').click();
    if (board) {
      await board.locator('.tool-place').filter({hasText:'challenged'}).first().waitFor();
      await board.locator('.prism-sparks').waitFor();
      await board.waitForTimeout(7700);
      await board.locator('.prism-sparks').waitFor({state:'detached'});
      const video = board.video();
      await observer.close();
      observer = undefined;
      await video.saveAs(path.join(root,'output/rebuild/motion/prism-challenge.webm'));
      await video.delete();
    }
    const section=page.getByRole('region',{name:'Challenges',exact:true});
    await section.getByText('4 open',{exact:true}).waitFor();
    await until('the independent reading',async()=>(await view()).reviewed);
    assert.equal((await stage()).tested,false);
    assert.equal((await read()).challenges.length,4);
    // Rule 6: the points are a conversation at the part; the person steps in by opening a point.
    const row=kind=>section.locator('.challenge-point').filter({hasText:words[kind]});
    const open=kind=>row(kind).locator('.challenge-words').click();
    await section.locator('[data-sign=failed]').waitFor({state:'hidden'});
    await capture('challenge-open');
    await beat();
    await open('gap');
    await section.getByLabel('Answer',{exact:true}).fill('An early stop clears the timer.');
    await beat();
    await key('Save answer').click();
    await row('gap').locator('.challenge-result').getByText('An early stop clears the timer.').waitFor();
    for (const kind of ['contradiction','unclear']) {
      await open(kind);
      await key('Set aside').click();
      if(kind==='unclear') assert.equal(await key('Save reason').isDisabled(),true);
      await section.getByLabel('Reason',{exact:true}).fill(kind==='unclear'?'The system clock supplies the time.':'The flow is the agreed version.');
      await beat();
      await key('Save reason').click();
      await row(kind).getByText(/Set aside/).waitFor();
    }
    // Row 4.7: no read-back chain starts after the person steps in; the agents carry on in their terminals.
    assert.equal((await read()).items.find(i=>i.element.key===step).element.text,original);
    await beat();
    await page.evaluate(() => { document.documentElement.dataset.effects='full'; });
    await Promise.all([
      page.waitForFunction(() => {
        const bar = document.querySelector('.part-stage [aria-label*="tested yes"] rect:nth-of-type(3)');
        const canvas = document.querySelector('canvas.prism-sparks');
        if (!bar || !canvas) return false;
        const r = bar.getBoundingClientRect(), scale = canvas.width / innerWidth;
        const region = canvas.getContext('2d').getImageData(
          Math.round((r.left - 8)*scale), Math.round((r.top - 14)*scale),
          Math.ceil((r.width + 16)*scale), Math.ceil((r.height + 20)*scale));
        return region.data.some((value,index) => index % 4 === 3 && value > 0);
      }, null, {polling:'raf'}),
      open('assumption').then(()=>row('assumption').getByRole('button',{name:'Test assumption'}).click()),
    ]);
    await section.getByText(/Holds: The bell rang/).waitFor();
    await until('Tested after the last resolution',async()=>(await stage()).tested);
    assert.equal(fs.readFileSync(path.join(folder,'bell.txt'),'utf8'),'ring');
    assert.equal(fs.existsSync(path.join(folder,'trial-only.txt')),false);
    const copies=path.join(temp,'data/challenge-runs');
    await until('all trial files to be discarded',()=>!fs.readdirSync(copies).length);
    await page.locator('.part-stage').getByText('Tested',{exact:true}).waitFor();
    await beat();
    await capture('challenge-resolved');
    const history=(await rpc('plan.record',{project_id:project})).lines;
    for(const point of (await read()).challenges){
      const entries=history.filter(l=>l.place==='challenge/'+point.id);
      assert(entries.length>=2 && entries.some(l=>l.who===roles.challenge),'The point and its resolution are in Record');
    }
    const first=(await view()).reviewed;
    await act({do:'start'});
    assert.equal((await view()).reviewed,first);
    await page.locator('.path-up').click();
    // The drawing agent corrects its own step through the command; the write holds at once.
    await writeStep(updated);
    await beat();
    await page.locator('[data-tool=challenge]').click();
    assert.equal((await stage()).tested,false);
    await beat();
    await key('Challenge changes').click();
    await until('Tested after just the changed entry',async()=>(await stage()).tested);
    assert.notEqual((await view()).reviewed,first);
    await section.getByText('Steep timer has no open challenges.').waitFor();
    await beat();
    if(!record) {
      await writeStep('Draw the elapsed clock.');
      await key('Challenge changes').click();
      const question=section.locator('.challenge-point').filter({hasText:'What shows the elapsed time?'});
      await question.locator('.challenge-words').click();
      await key('Draw answer').click();
      const pad=page.getByLabel('Drawing canvas');
      const line=await pad.evaluate(el=>[[140,110],[240,160]].map(([x,y])=>{
        const at=new DOMPoint(x,y).matrixTransform(el.getScreenCTM());return [at.x,at.y];
      }));
      await page.mouse.move(...line[0]); await page.mouse.down(); await page.mouse.move(...line[1],{steps:6}); await page.mouse.up();
      await page.getByLabel('What the sketch shows').fill('The hand shows elapsed time.');
      await key('Ask for a draw-back').click();
      // The draw-back holds on the part at once, credited to the drawing agent.
      const drawn=await until('the drawing agent’s picture',async()=>(await read()).items.find(i=>i.element.key===part && i.element.pictures.some(p=>p.file.endsWith('clock-reading.svg'))));
      assert.equal(drawn.element.author?.agent,roles.draw);
      const response=(await read()).challenges.find(p=>p.words==='What shows the elapsed time?');
      assert.equal(response.resolution.state,'answered');
      const asset=response.resolution.words.match(/\(([^)]+\.svg)\)$/)[1];
      assert.ok(fs.readFileSync(path.join(folder,asset),'utf8').includes('<path'));
    }
    if(record) {
      const video=page.video();
      await context.close(); context=null;
      const output=path.join(root,'output/rebuild/challenge');
      fs.mkdirSync(output,{recursive:true});
      execFileSync('ffmpeg',['-v','error','-y','-i',await video.path(),'-an','-c:v','libx264',
        '-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path.join(output,'fixture.mp4')]);
    }
    console.log('Four point kinds, author exclusion, stepping in, reasons, disposable trial, Tested and changed-only rereading passed.');
  } catch (error) {
    if (page && !page.isClosed()) console.error((await page.locator('body').innerText()).slice(-2500));
    throw error;
  } finally {
    await observer?.close(); await context?.close(); await browser?.close(); await server?.close(); await core?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
(process.argv.includes('--as-agent')?fixture(process.argv.slice(3)):check()).catch(e=>{console.error(e);process.exitCode=1;});
