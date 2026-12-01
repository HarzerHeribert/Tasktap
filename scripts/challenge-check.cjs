// “Challenge and roles”. The built window uses an isolated service and two
// fixture adapter identities. Every plan report goes through the session CLI.
// “Terminals first” (lead's decisions 5 and 8): the drawing agent writes the part, which holds at once, and starts the
// challenge itself; the challenger and the drawing agent's read-back each run in a terminal pane; the drawing agent
// answers, sets aside or tries the points; the person steps in on one point; nothing waits for the person.
const { temporaryFolder } = require('./test-folder.cjs');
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
  const prompt = args.join('\n');
  const point = /[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}/g;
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
  } else if (prompt.includes('Draw back the sketch')) {
    fs.writeFileSync('clock-reading.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>');
    cli('show','clock-reading.svg','--at',part,'--says','The face shows elapsed time.');
  } else if (point.test(prompt) && /challenge/i.test(prompt)) {
    // The drawing agent's read-back (lead's decision 5): it answers the points of the challenge itself. The gap gets an
    // answer and a corrected step, the contradiction is set aside, the assumption goes to a trial, and the unclear point
    // stays open for the person to step in on.
    const read = cli('read','--at',part).split('\n');
    const kindOf = (i) => Object.keys(words).find((kind) => read[i].includes(words[kind]));
    const done = new Set();
    read.forEach((line, i) => {
      if (!line.includes(' — Open (')) return;
      for (const id of line.match(point) ?? []) {
        const kind = kindOf(i);
        if (!kind || done.has(kind)) continue;
        done.add(kind);
        if (kind === 'gap') {
          cli('challenge','answer',id,'--says','An early stop clears the timer.');
          cli('change',step,'--says',updated);
        } else if (kind === 'contradiction') cli('challenge','aside',id,'--says','The flow is the current version.');
        else if (kind === 'assumption') cli('challenge','try',id);
      }
    });
  } else {
    // The drawing agent draws the part, its step, and asks a second agent to challenge it.
    cli('part','Steep timer','--says','A steep ends with one ring.');
    cli('step','Ring','--at',part,'--says',original);
    cli('challenge','start','--at',part);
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
    const writeStep=async text=>rpc('plan.write',{project_id:project,if_rev:(await rpc('plan.read',{project_id:project})).rev,
      edit:{kind:'write',after:null,element:{key:step,name:'Ring',text,body:{kind:'step',part},pictures:[]}}});
    const read=()=>rpc('plan.read',{project_id:project});
    const view=()=>rpc('challenge.read',{project_id:project,part});
    const act=action=>rpc('challenge.change',{project_id:project,action:{...action,part}});
    const stage=async()=>(await rpc('plan.facts',{project_id:project})).parts[part];
    const capture = async name => {
      if (!process.argv.includes('--shots')) return;
      const dir=path.join(root,'output/rebuild/join-4');fs.mkdirSync(dir,{recursive:true});
      await page.screenshot({path:path.join(dir,name+'.png')});
    };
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
    // The drawing agent draws the part and starts a challenge itself; nothing is taken and nobody is asked.
    const terminals=async()=>page.evaluate(()=>document.querySelectorAll('.xterm').length);
    const before=await terminals();
    await rpc('thought.capture',{id:'01930000-0000-7000-8000-000000002600',agent:roles.draw,
      project_id:project,source:'generated',strokes:[],text:'Write the steep timer.'});
    const drawn=await until('the drawing agent’s part',async()=>(await read()).items.find(i=>i.element.key===part));
    assert.deepEqual(drawn.element.author,{kind:'agent',agent:roles.draw});
    const seed = process.argv.indexOf('--seed-part');
    if(seed >= 0) {
      fs.cpSync(path.join(folder,'.tasktap'),path.join(process.argv[seed+1],'.tasktap'),{recursive:true});
      return;
    }
    await page.locator('[data-part="'+part+'"]').waitFor();
    await until('the independent reading',async()=>(await view()).reviewed);
    // Every agent run is in plain sight (lead's decision 8): the drawing agent, the challenger and the read-back each
    // opened a terminal pane in the window.
    await until('the workers’ terminal panes',async()=>(await terminals())>=before+2);
    assert.equal((await stage()).tested,false);
    assert.equal((await read()).challenges.length,4);
    await page.locator('[data-tool=challenge]').click();
    await page.locator('[data-part="'+part+'"]').click();
    const section=page.getByRole('region',{name:'Challenges',exact:true});
    const row=kind=>section.locator('.challenge-point').filter({hasText:words[kind]});
    await section.locator('[data-sign=failed]').waitFor({state:'hidden'});
    // The drawing agent settles three points; the challenge count is a quiet fact, never the amber sign.
    const point=async kind=>(await read()).challenges.find(p=>p.words===words[kind]);
    await until('the drawing agent’s answers',async()=>
      (await point('gap')).resolution.state==='answered' && (await point('contradiction')).resolution.state==='aside');
    for (const kind of ['gap','contradiction']) assert.deepEqual((await point(kind)).resolved_by,{kind:'agent',agent:roles.draw});
    await until('the trial finding',async()=>(await point('assumption')).resolution.state==='tried');
    // A settled point: its state at its row's end, the trial's finding under its sentence.
    const finding=row('assumption').getByRole('button',{name:/^Holds: The bell rang/});
    await finding.waitFor({state:'attached'});
    await finding.waitFor();
    assert.equal(await finding.innerText(),'The bell rang after the window closed.');
    assert.equal(await row('assumption').locator('.challenge-state').innerText(),'Holds');
    assert.equal(await section.locator('[data-sign=needs-you], [data-sign=needsyou]').count(),0,'a challenge count is no amber sign');
    await capture('challenge-open');
    await beat();
    // The person steps in on the point the drawing agent left open.
    await row('unclear').locator('.challenge-words').click();
    await key('Set aside').click();
    assert.equal(await key('Save reason').isDisabled(),true);
    await section.getByLabel('Reason',{exact:true}).fill('The system clock supplies the time.');
    await beat();
    await key('Save reason').click();
    await row('unclear').getByText(/Set aside/).waitFor();
    assert.equal((await point('unclear')).resolved_by?.kind,'person');
    assert.equal(fs.readFileSync(path.join(folder,'bell.txt'),'utf8'),'ring');
    assert.equal(fs.existsSync(path.join(folder,'trial-only.txt')),false);
    const copies=path.join(temp,'data/challenge-runs');
    await until('all trial files to be discarded',()=>!fs.readdirSync(copies).length);
    const history=(await rpc('plan.record',{project_id:project})).lines;
    for(const p of (await read()).challenges){
      const entries=history.filter(l=>l.place==='challenge/'+p.id);
      assert(entries.length>=2 && entries.some(l=>l.who===roles.challenge),'The point and its resolution are in Record');
    }
    // The drawing agent corrected the step after the reading, so the part is Tested only once a second reading has
    // read the change.
    await until('the corrected step',async()=>(await read()).items.find(i=>i.element.key===step)?.element.text===updated);
    assert.equal((await stage()).tested,false);
    const first=(await view()).reviewed;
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
      }, null, {polling:'raf', timeout:30000}),
      // The reading ends in the stage mark above the conversation. Bring the mark into view to observe its burst.
      key('Challenge changes').click().then(() => page.locator('.part-stage').scrollIntoViewIfNeeded()),
    ]);
    await until('Tested after just the changed entry',async()=>(await stage()).tested);
    const second=(await view()).reviewed;
    assert.notEqual(second,first);
    await page.locator('.part-stage').getByText('Tested',{exact:true}).waitFor();
    await section.getByText('Steep timer has no open challenges.').waitFor();
    await capture('challenge-resolved');
    await act({do:'start'});
    assert.equal((await view()).reviewed,second,'an unchanged part starts no run');
    // The challenger is never the part's drawer.
    await setRoles({...roles,draw:roles.challenge,challenge:roles.draw});
    await writeStep('Swap the clock.');
    await assert.rejects(act({do:'start'}),/drew this part|independent/);
    await setRoles(roles);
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
      // “The picture panel”. The draw-back appears on the part as soon as its agent writes it.
      const drawing=await until('the drawing agent’s picture',async()=>(await read()).items.find(i=>i.element.key===part)?.element.pictures.find(p=>p.file.endsWith('clock-reading.svg')));
      assert.equal((await read()).items.find(i=>i.element.key===part).element.author.agent,roles.draw);
      assert.equal(drawing.sentence,'The face shows elapsed time.');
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
    console.log('A part drawn and challenged without the person, four point kinds, the drawing agent’s answers, the person stepping in, a disposable trial, workers in panes, Tested after a changed-only rereading, author exclusion and a draw-back that holds passed.');
  } catch (error) {
    if (page && !page.isClosed()) console.error((await page.locator('body').innerText()).slice(-2500));
    throw error;
  } finally {
    await observer?.close(); await context?.close(); await browser?.close(); await server?.close(); await core?.close();
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
(process.argv.includes('--as-agent')?fixture(process.argv.slice(3)):check()).catch(e=>{console.error(e);process.exitCode=1;});
