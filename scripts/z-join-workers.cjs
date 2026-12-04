// “Challenge and roles” and “Packages, send-off and results”. Both fixture agents
// use the ordinary authenticated terminal CLI and run only in disposable projects.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {launch,sleep} = require('./app-driver.cjs');
const {filmed,options} = require('./z-join-native.cjs');
const part='part/tide-clock';
async function agent(argv) {
  const hook = argv.indexOf('--hook');
  if (hook<0) return console.log(argv.find(arg=>arg.startsWith('print:'))?.slice(6) ?? 'probed');
  const exe=argv[hook+1], prompt=argv.join('\n');
  const run=(...args)=>execFileSync(exe,args,{encoding:'utf8',timeout:20000});
  const event=(...steps)=>run('fixture-agent','--hook',exe,...steps.map(s=>'event:'+s));
  const cli=(...args)=>run('project',...args);
  event('ready','turn_started');
  await sleep(650);
  if(process.env.ALIGN52_CHALLENGE_READING) {
    console.log('Checking the tide clock.');
    cli('challenge','gap','--at',part,'--says','What does the clock show at noon?');
    cli('challenge','unclear','--at',part,'--says','Which time zone does the clock use?');
    cli('challenge','finish');
  } else if(prompt.includes('Read back the challenge')) {
    console.log('Answering the two points on the clock.');
    const lines=cli('read','--at',part).split('\n');
    for (const line of lines.filter(l=>l.includes(' — Open ('))) {
      const id=line.match(/\(([a-f0-9-]{36})\)$/)?.[1];
      assert.ok(id,line);
      cli('challenge','answer',id,'--says',line.includes('noon')?'The clock shows 12.':'The clock uses local time.');
      await sleep(450);
    }
  } else if(prompt.includes('Draw the tide clock')) {
    cli('part','Tide clock','--says','Show the local tide.');
    cli('step','Read the dial','--at',part,'--says','Read the tide at noon.');
    cli('challenge','start','--at',part);
  } else {
    const name=/Build Chime/i.test(prompt)?'chime':'dial';
    fs.writeFileSync(name+'.txt',name+' working\n');
    console.log('Built '+name);
    execFileSync(exe,['package','report'],{input:JSON.stringify({built:['Built '+name],learned:[],turned:[],open:[],plan_changes:[],matches_picture:null}),encoding:'utf8'});
  }
  event('turn_finished:Work complete.');
  await sleep(1400);
}
async function native() {
  const quote=s=>"'"+s.replaceAll("'","'\\''")+"'";
  const program='#!/bin/sh\nexec '+quote(process.execPath)+' '+quote(__filename)+' --as-agent "$@"\n';
  const app=await launch({...options,fixturePrograms:{'fixture-agent':program}});
  const check=async src=>assert.ok(await app.until('workspace',src,'true',25),src);
  const ask=src=>app.ask('workspace',src);
  const wait=async(label,predicate)=>{for(let i=0;i<120;i++){if(await predicate())return;await sleep(200)}throw Error(label)};
  try {
    await app.prepare();
    const project=await ask('__ws.ui.view');
    const args={project_id:project};
    const roles={draw:'fixture-probed',challenge:'fixture',build:'fixture',check:'claude'};
    await app.rpc('put',{c:'prefs',id:'agent_roles',patch:roles});
    const cli=(...args)=>execFileSync(path.resolve(__dirname,'../host/binaries/fixtures/align52'),['project','--as','fixture-probed',...args],{cwd:app.project,env:{HOME:path.join(app.tmp,'home'),PATH:'/usr/bin:/bin'},encoding:'utf8'});
    const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@invalid','-c','commit.gpgsign=false',...args],{cwd:app.project,env:{HOME:path.join(app.tmp,'home'),PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1'},encoding:'utf8'});
    const activity=()=>app.rpc('package.activity',project);
    const expectPane=async (kind,thought=null)=>{
      await check(`[...__ws.records.terminals.values()].some(t=>{
        const engine=__ws.engines.get(t.id);
        const area=engine?.term.element?.getBoundingClientRect();
        return t.worker===${JSON.stringify(kind)} && t.state==='running' && engine?.attached &&
          area?.width>0 && area?.height>0 && (!${JSON.stringify(thought)} ||
            [...__ws.records.sessions.values()].some(s=>s.terminal_id===t.id && s.thought_id===${JSON.stringify(thought)}));
      })`);
    };
    await filmed(app,'challenge',3,async()=>{
      await app.rpc('thought.capture',{id:await ask('__ws.uuid7()'),...args,agent:roles.draw,source:'generated',text:'Draw the tide clock.',strokes:[]});
      await expectPane('draft'); await expectPane('challenge'); await expectPane('read_back');
      await wait('the first agent answers both points',async()=>{
        const page=await app.rpc('plan.read',args);
        return page.challenges?.length===2 && page.challenges.every(p=>p.resolution.state==='answered' && p.resolved_by?.agent===roles.draw);
      });
      assert.ok((await app.rpc('plan.facts',args)).parts[part].tested);
      // “Challenge and roles”. Open the completed reading only after both agents have finished.
      await ask(`document.querySelector('.tab[data-id="project"]').click()`);
      await check(`!!document.querySelector('[data-part="${part}"]')`);
      await ask(`document.querySelector('[data-part="${part}"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
      await check(`document.querySelectorAll('.challenge-point[data-state="answered"]').length === 2`);
      await check(`document.querySelector('.part-body')?.textContent.includes('The clock uses local time.') === true`);

    });
    await filmed(app,'build-and-discard',4,async()=>{
      for(const name of ['Dial','Chime']) {
        cli('package',name,'--at',part,'--says','Build '+name+'.',...(name==='Chime'?['--depends','package/dial']:[]));
        cli('ready','package/'+name.toLowerCase());
      }
      git('add','.align52');git('commit','-qm','Draw the tide clock packages.');
      const build=async name=>{
        const thought=await app.rpc('package.launch',{...args,package:'package/'+name,attempt:await ask('__ws.uuid7()')});
        await expectPane('package',thought);
        await wait(name+' keeps when the turn ends',async()=>(await activity()).runs.some(r=>r.thought===thought && r.state==='kept'));
        assert.ok(fs.existsSync(path.join(app.project,name+'.txt')));
        return thought;
      };
      const returned=await build('dial');await build('chime');
      await app.ask('workspace',id=>(__ws.open({kind:'review',thought:id,report:false}),true),returned);
      await check("document.querySelector('.result-pane .files')?.textContent.includes('dial.txt') === true");
      assert.equal(await ask("document.querySelector('.result-pane .files').textContent.includes('chime.txt')"),false);
      await app.ask('workspace',id=>(__ws.open({kind:'settle',thought:id}),true),returned);
      await check("!!document.querySelector('.sheet .danger')");
      await ask("(document.querySelector('.sheet .danger').click(),true)");
      await wait('Discard reverses the first package', async()=>!fs.existsSync(path.join(app.project,'dial.txt')));
      assert.ok(fs.existsSync(path.join(app.project,'chime.txt')));
    });
    console.log('PASS — independently Tested, two visible package workers, automatic keeps and Discard');
  } finally {await app.quit();}
}
(process.argv.includes('--as-agent')?agent(process.argv.slice(2)):native()).catch(e=>{console.error(e);process.exitCode=1;});
