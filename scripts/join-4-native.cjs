// Start both kinds of folder in the Mac host and follow the agreed words into Record.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {launch, DEBUG} = require('./app-driver.cjs');
const {worker} = require('./project-start-check.cjs');
// This session waits for the person to take its proposal, then reads the decision with its own token.
function decisionWorker() {
  const {execFileSync}=require('node:child_process');
  const assert=require('node:assert/strict');
  const hook=process.argv.indexOf('--hook');
  if(hook<0) return;
  const exe=process.argv[hook+1];
  const cli=(...args)=>execFileSync(exe,['project',...args],{encoding:'utf8'});
  const records=(...args)=>cli('record',...args).trim().split('\n').filter(Boolean).map(JSON.parse);
  const words='Keep the last tide.';
  cli('note','--at','Tide clock',words);
  assert(records().some(r=>r.thing===words && r.who==='fixture' && r.action==='proposed'));
  for(const end=Date.now()+45000;Date.now()<end;Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,150)) {
    if(records('decisions').some(r=>r.thing===words && r.action==='decided')) {
      require('node:fs').writeFileSync('decision-observed',words);
      return;
    }
  }
  throw Error('The accepted decision was missing from the session’s record.');
}
async function run() {
  const app=await launch({exe:DEBUG, fixture:true, prefs:{setup_hidden:true,agent:'codex',
    agent_roles:{draw:'fixture',challenge:'codex',build:'fixture',check:'claude'}}});
  const ask=(expr,arg)=>app.ask('workspace',expr,arg,12000);
  const rpc=app.rpc;
  const wait=async expr=>{
    if(!await app.until('workspace',expr,'true',18)) throw Error(expr+' '+await ask('document.body.innerText.slice(-2200)'));
  };
  const click=async label=>{
    const key='[...document.querySelectorAll("button")].find(b=>b.offsetWidth && !b.disabled && b.textContent.trim()==='+JSON.stringify(label)+')';
    await wait('!!('+key+')');await ask('('+key+').click()');
  };
  const fill=(selector,value)=>ask(([selector,value])=>{
    const f=document.querySelector(selector);f.value=value;f.dispatchEvent(new Event('input',{bubbles:true}));return true;
  },[selector,value]);
  try {
    app.send('show');await wait('!!window.__ws?.ui.ready');
    const agent=path.join(app.tmp,'agents/fixture-agent');
    fs.unlinkSync(agent);
    fs.writeFileSync(agent,'#!'+process.execPath+'\n('+worker.toString()+')();',{mode:0o755});
    await rpc('agents.detect',{agents:['fixture'],unchecked:false});
    const settings=await rpc('settings.models',{set:null});
    await rpc('settings.models',{set:{...settings.choices,helper:{kind:'off'}}});
    for(const code of [false,true]){
      const folder=path.join(app.tmp,code?'Harbour code':'Harbour clock');
      fs.mkdirSync(folder);
      if(code)fs.writeFileSync(path.join(folder,'clock.js'),'export const now = () => Date.now();');
      const project=await rpc('project.add',{id:await ask('__ws.uuid7()'),folder});
      await ask(project=>(__ws.show(project),__ws.command('project-tab'),true),project);
      const args={project_id:project};
      if(!code) await wait("!!document.querySelector('.purpose-entry textarea')");
      if(code) await click('Draft with Fixture agent');
      else {await fill('.purpose-entry textarea','Show the next tide.');await click('Draft vision and parts');}
      await wait("document.querySelectorAll('.project-draft .plan-proposal').length>=2");
      const before=await rpc('plan.read',args);
      assert(before.proposals.some(p=>p.author.agent==='fixture'));
      if(code){
        assert(!fs.existsSync(path.join(folder,'.tasktap/project/purpose.md')));
        await ask("document.querySelector('.project-draft [aria-label=\"Edit Purpose\"]').click()");
        await fill('.vision-edit textarea','Read the harbour tide.');await click('Save');
      }
      await click('Take draft');
      await wait("(()=>{if(document.querySelector('[data-element=purpose] .board-card')) return true;document.querySelector('[role=tab][data-id=project]')?.click();return false})()");
      await ask("document.querySelector('[data-element=purpose] .board-card').click()");
      for(const [label,text] of [['Purpose','Read the harbour tide.'],['For whom','Harbour pilots.'],['Done when','The tide is visible.'],['Left out','Weather forecasts.']]){
        await ask(label=>{document.querySelector('[aria-label="Edit '+label+'"]').click();return true;},label);
        await fill('.vision-edit textarea',text);
        await click('Save');
        await wait("!document.querySelector('.vision-edit')");
      }
      const cli=execFileSync(path.join(__dirname,'../host/binaries/fixtures/tasktap'),['project','read'],{cwd:folder,encoding:'utf8',env:{PATH:process.env.PATH,HOME:app.tmp}});
      assert(cli.includes('4 of 4 lines taken') && cli.includes('Harbour pilots.'));
      const history=(await rpc('plan.record',args)).lines;
      assert(history.some(l=>l.tool==='Vision' && l.place==='vision/for-whom'));
      console.log((code?'Code folder':'Empty folder')+' used the drawing role, took the draft, edited four lines, and exposed them through the CLI and Record.');
      if(code) {
        fs.writeFileSync(agent,'#!'+process.execPath+'\n('+decisionWorker.toString()+')();');
        await rpc('put',{c:'projects',id:project,patch:{isolate:'never'}});
        await rpc('thought.capture',{...args,id:await ask('__ws.uuid7()'),agent:'fixture',source:'generated',strokes:[],text:'Propose a decision for the tide clock.'});
        let proposal;
        for(let n=0;n<100 && !proposal;n++) {
          proposal=(await rpc('plan.read',args)).proposals.find(p=>p.author.agent==='fixture');
          if(!proposal) await new Promise(resolve=>setTimeout(resolve,100));
        }
        assert(proposal);
        await ask(args=>__ws.call('host.show',args),{surface:'workspace',at:'review:'+project+'/'+proposal.id});
        await click('Take');
        await ask(args=>__ws.call('host.show',args),{surface:'workspace',at:'review:'+project+'/record'});
        await click('Decisions');
        const row="[...document.querySelectorAll('.record-row')].find(b=>b.textContent.includes('Keep the last tide.'))";
        await wait('!!('+row+')');
        await ask('('+row+').click()');
        await wait("!!document.querySelector('[data-element^=\"decided/\"]')");
        for(let n=0;n<60 && !fs.existsSync(path.join(folder,'decision-observed'));n++)
          await new Promise(resolve=>setTimeout(resolve,100));
        assert.equal(fs.readFileSync(path.join(folder,'decision-observed'),'utf8'),'Keep the last tide.');
        console.log('The native session proposed a decision, the person took it, Decisions opened its plan entry, and the agent read it through the CLI.');
      }
    }
    const part='part/steep-timer';
    const folder=path.join(app.tmp,'Second reading');
    fs.mkdirSync(folder);
    const challengeCheck=path.join(__dirname,'challenge-check.cjs');
    execFileSync(process.execPath,[challengeCheck,'--seed-part',folder]);
    fs.writeFileSync(agent,'#!'+process.execPath+'\nprocess.argv.splice(2,0,"--as-agent");require('+JSON.stringify(challengeCheck)+');');
    await rpc('put',{c:'prefs',id:'agent_roles',patch:{draw:'fixture-probed',challenge:'fixture',build:'fixture',check:'claude'}});
    const id=await rpc('project.add',{id:await ask('__ws.uuid7()'),folder});
    const args={project_id:id};
    const step=async text=>rpc('plan.change',{...args,if_rev:(await rpc('plan.read',args)).rev,
      edit:{kind:'write',element:{key:'flow/steep-timer/ring',name:'Ring',text,body:{kind:'step',part},pictures:[]}}});
    await step('Draw the elapsed clock.');
    await ask(id=>(__ws.show(id),__ws.command('project-tab'),true),id);
    await wait("!!document.querySelector('[data-part=\"part/steep-timer\"]')");
    await ask("document.querySelector('[data-tool=challenge]').click()");
    await ask("document.querySelector('[data-part=\"part/steep-timer\"]').click()");
    await click('Challenge part');
    await click('Answer');await click('Set aside');
    await fill('.challenge-detail textarea','The rehearsal clock supplies elapsed time.');await click('Save reason');
    const stage="(await __ws.call('plan.stages',"+JSON.stringify(args)+")).parts['part/steep-timer'].tested";
    await wait(stage);
    const first=(await rpc('challenge.read',{...args,part})).reviewed;
    await step('An early stop clears the timer without ringing.');
    await wait('!'+stage);
    await click('Challenge changes');
    await wait(stage);
    assert.notEqual((await rpc('challenge.read',{...args,part})).reviewed,first);
    console.log('The second native challenge saw only the changed step and restored Tested.');
    await ask("(__ws.open({kind:'settings',at:'agents'}),true)");
    await wait("document.querySelectorAll('.agent-role').length===4");
    console.log('Four role selectors in native Settings.');
  } finally {await app.quit();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
