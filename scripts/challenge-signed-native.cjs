// The opt-in signed-in acceptance run uses Tasktap's own Mac window, a fresh
// Tasktap database and a throwaway folder. Only the two agent sign-ins are shared.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { setTimeout: pause } = require('node:timers/promises');
const { DEBUG, launch, root } = require('./app-driver.cjs');

async function run() {
  assert(process.argv.includes('--signed-in'), 'Pass --signed-in to run the hosted agents');
  const app = await launch({exe:DEBUG, width:1280, height:800,
    env:{TASKTAP_CORE_EXE:path.join(root,'host/binaries/tasktap-'+process.arch.replace('arm64','aarch64')+'-apple-darwin'),DISABLE_AUTOUPDATER:'1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1'}});
  const ask = (source,arg)=>app.ask('workspace',source,arg,20000);
  const rpc = async (name,args)=>{
    const from=app.events.length;
    app.send('call '+name+' '+JSON.stringify(args));
    for (let n=0;n<300;n++) {
      const reply=app.events.slice(from).find(e=>e.event==='reply' && e.name===name);
      if (reply) { if (reply.outcome.err) throw Error(JSON.stringify(reply.outcome.err));return reply.outcome.ok; }
      await pause(50);
    }
    throw Error('No reply to '+name);
  };
  const click = async (name,scope='body')=>assert(await ask(([scope,text])=>{
    const key=[...document.querySelectorAll(scope+' button')].find(b=>b.offsetWidth && !b.disabled && b.textContent.trim()===text);
    if (key) key.click(); return !!key;
  },[scope,name]),'Missing key '+name);
  const until = async (label, read, seconds=240)=>{
    for(const end=Date.now()+seconds*1000;Date.now()<end;await pause(350)) {const value=await read();if(value) return value;}
    throw Error('Timed out waiting for '+label);
  };
  const out = path.join(root,'output/rebuild/challenge');
  const captures = [];
  async function frame(name) {
    const file=path.join(app.tmp,'challenge-'+captures.length+'.png');
    await pause(400);await app.snapshot('workspace',file);captures.push(file);
    if(name) fs.copyFileSync(file,path.join(out,name+'.png'));
  }
  try {
    app.send('show');fs.mkdirSync(out,{recursive:true});
    fs.writeFileSync(path.join(app.project,'cue.txt'),'04:32\n');
    await rpc('put',{c:'prefs',id:'setup_hidden',patch:true});
    await rpc('put',{c:'prefs',id:'agent_roles',patch:{draw:'codex',challenge:'claude',build:'codex',check:'claude'}});
    const agents=[['codex','gpt-5.6-luna','low'],['claude','claude-haiku-5-5','']];
    await rpc('put',{c:'prefs',id:'agent_weights',patch:agents.flatMap(([agent,model,effort])=>
      ['light','standard','heavy'].map(weight=>({agent,weight,model,effort})))});
    const project=await rpc('project.add',{id:'01930000-0000-7000-8000-000000002610',folder:app.project});
    await rpc('put',{c:'projects',id:project,patch:{isolate:'never'}});
    const args={project_id:project}, read=()=>rpc('plan.read',args);
    const part='part/steep-timer';
    const source='Read the cue from cue.txt. Its value is assumed to be exactly MM:SS. The plan says both to ring and stay silent at zero. It leaves pause behaviour unspecified.';
    await ask(id=>{__ws.show(id);return true;},project);
    await ask(()=>{const s=document.createElement('style');s.textContent='.xterm-screen{visibility:hidden}';document.head.append(s);return true;});
    execFileSync(process.execPath,[path.join(root,'scripts/challenge-check.cjs'),'--seed-part',app.project],{stdio:'inherit'});
    const current=await read();
    await rpc('plan.change',{...args,if_rev:current.rev,edit:{kind:'write',element:{key:'flow/steep-timer/ring',name:'Ring',text:source,body:{kind:'step',part},pictures:[]}}});
    console.log('Prepared an independently drawn part and a file-format assumption.');
    const section='.challenge-section';
    const board=async()=>{
      await ask(id=>{__ws.show(id);document.querySelector('[role=tab][data-id=project]')?.click();return true;},project);
      await until('the part on the board',()=>ask(()=>{const card=document.querySelector('[data-part="part/steep-timer"]');if(card?.offsetWidth)return true;
        const up=[...document.querySelectorAll('.path-heading h1 button,.path-up')].find(b=>b.offsetWidth);up?.click();return false;}),25);
    };
    const useTool=async()=>{
      await board();await ask("document.querySelector('[data-tool=challenge]').click()");
      await ask("document.querySelector('[data-part=\"part/steep-timer\"]').click()");
    };
    await useTool();await frame();await click('Challenge part',section);console.log('Started Haiku through Challenge.');
    const opening=()=>rpc('challenge.read',{...args,part});
    const initial=await until('Haiku to complete its reading',async()=>{
      const v=await opening();if(v.reviewed) return v;
      const running=await ask("(()=>{const t=[...__ws.records.thoughts.values()].filter(t=>t.agent==='claude').at(-1); if(t?.session_id && !document.querySelector('.xterm-rows')) __ws.focusSession(t.session_id);return !!t;})()");
      const trust=running && await ask("Array.from(document.querySelectorAll('.xterm-rows')).some(el=>/Yes, I trust this folder/i.test(el.textContent))");
      if(trust) await ask("(()=>{const id=[...__ws.records.thoughts.values()].filter(t=>t.agent==='claude').at(-1)?.session_id;const s=__ws.records.sessions.get(id);return s && (__ws.engines.get(s.terminal_id)?.term.input('\\x1b[A\\r',true),true);})()");
      return false;
    });
    assert(initial.reviewed);const points=(await read()).challenges;
    assert(points.length>=3 && points.every(p=>p.agent==='claude'));
    const trial=points.find(p=>p.kind==='assumption');assert(trial,'Haiku raised the testable file-format assumption');
    await ask("(__ws.command('project-tab'),true)");
    await board();await frame('signed-board');await useTool();await until('the open points',()=>ask("!!document.querySelector('.challenge-words')?.offsetWidth"));await frame('signed-open');
    const answer=points.find(p=>p.id!==trial.id && p.kind!=='assumption');assert(answer);
    const show=async p=>assert(await ask(words=>{const node=[...document.querySelectorAll('.challenge-words')].find(b=>b.title===words);node?.click();return !!node;},p.words));
    async function fill(value) {await ask(v=>{const field=document.querySelector('.challenge-detail textarea');field.value=v;field.dispatchEvent(new Event('input',{bubbles:true}));return true;},value);}
    const waitSaved=(id,state)=>until(state,async()=>(await read()).challenges.find(p=>p.id===id)?.resolution.state===state,90);
    await show(answer);await fill('Pause keeps the remaining time. At zero, ring once.');await click('Save answer',section);await waitSaved(answer.id,'answered');await frame();
    for(const point of points.filter(p=>p.id!==answer.id && p.id!==trial.id)){
      await show(point);await click('Set aside',section);await fill('The rehearsal operator will confirm this detail at the next rehearsal.');
      await click('Save reason',section);await waitSaved(point.id,'aside');
    }
    await until('the enabled trial key',()=>ask(words=>{
      const row=[...document.querySelectorAll('.challenge-row')].find(el=>el.querySelector('.challenge-words')?.title===words);
      const key=row?.querySelector('button.btn:not(:disabled)');if(!key)return false;key.click();return true;
    },trial.words),30);
    console.log('Requested the trial through Try it.');await frame();
    let acceptedTrust=false;
    await until('the isolated Haiku trial',async()=>{
      if((await read()).challenges.find(p=>p.id===trial.id)?.resolution.state==='tried')return true;
      if(!acceptedTrust) acceptedTrust=await ask(()=>{
        const t=[...__ws.records.thoughts.values()].find(t=>t.text.startsWith('Try the assumption'));
        const s=t && __ws.records.sessions.get(t.session_id);
        if(!s)return false;
        if(/Yes, I trust this folder/i.test(__ws.text(s.terminal_id)||'')){
          __ws.engines.get(s.terminal_id)?.term.input('\x1b[A\r',true);return true;
        }
        return false;
      });
      return false;
    });
    await until('the Tested stroke',async()=>(await rpc('plan.stages',args)).parts[part]?.tested);
    assert.equal(fs.readFileSync(path.join(app.project,'cue.txt'),'utf8'),'04:32\n');
    await board();await useTool();await until('the resolved points in the window',()=>ask("!!document.querySelector('.challenge-result')?.offsetWidth"));await frame('signed-resolved');
    const list=path.join(app.tmp,'challenge-frames.txt');
    fs.writeFileSync(list,captures.map(f=>"file '"+f+"'\nduration 1.8").join('\n')+"\nfile '"+captures.at(-1)+"'\n");
    execFileSync('ffmpeg',['-v','error','-y','-f','concat','-safe','0','-i',list,'-vf','scale=1280:-2','-pix_fmt','yuv420p','-c:v','libx264',path.join(out,'signed-haiku.mp4')]);
    console.log('Haiku challenges, answers, set-asides, trial and Tested recorded in the Mac window.');
  } catch (e) {
    console.error('Window:',await ask("document.querySelector('.challenge-section')?.innerText || document.querySelector('.project-page')?.innerText?.slice(0,500)").catch(()=>''));throw e;
  } finally {await app.quit();}
}
if(require.main===module) run().catch(e=>{console.error(e);process.exitCode=1;});
