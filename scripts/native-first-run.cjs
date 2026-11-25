// First-run observation in the packaged Mac window. Input below represents the person.
// All project commands, proposals, pictures and pointers come from the signed-in CLI.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { execFile, execFileSync } = require('node:child_process');
const run = require('node:util').promisify(execFile);
const { launch, screens, sleep, root } = require('./app-driver.cjs');
const agent = process.argv[2];
assert.ok(['claude','codex'].includes(agent) && process.argv.includes('--signed-in'));
const model = agent === 'claude' ? 'claude-haiku-5-5' : 'gpt-5.6-luna';
const dest = path.resolve(process.argv[3]);
const bundle = path.join(root,'host/target/debug/bundle/macos/Tasktap Review.app/Contents/MacOS/tasktap-app');

async function recordWindow(number, folder) {
  let stopping = false;
  const frames = [];
  const capture = async () => {
    while (!stopping) {
      const name = String(frames.length).padStart(5,'0') + '.jpg';
      const now = Date.now();
      await run('screencapture',['-x','-o','-t','jpg','-l',String(number),path.join(folder,name)]);
      frames.push([name,now]);
      await sleep(160);
    }
  };
  const writing = capture();
  writing.catch(()=>{});
  return async () => {
    stopping = true;
    await writing;
    const end = Date.now();
    assert.ok(frames.length);
    const list = frames.map(([name,t],i) => "file '" + name + "'\nduration " + ((frames[i+1]?.[1] ?? end)-t)/1000);
    list.push("file '" + frames.at(-1)[0] + "'");
    const input = path.join(folder,'frames.txt');
    fs.writeFileSync(input,list.join('\n')+'\n');
    await run('ffmpeg',['-loglevel','error','-y','-f','concat','-safe','0','-i',input,'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-fps_mode','vfr','-c:v','libx264','-pix_fmt','yuv420p',path.join(dest,'first-run.mov')]);
    await run('ffmpeg',['-loglevel','error','-y','-i',path.join(dest,'first-run.mov'),'-vf',"scale='min(1280,iw)':-2",'-fps_mode','vfr','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',path.join(dest,'first-run.mp4')]);
  };
}

async function main() {
  fs.mkdirSync(dest,{recursive:true});
  const app = await launch({exe:bundle,active:true,width:1280,height:800,env:{DISABLE_AUTOUPDATER:'1',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1'},
    prefs:{setup_hidden:true,agent,agent_weights:['light','standard','heavy'].map(weight=>({agent,weight,model,effort:agent==='codex'?'low':''}))}});
  let stop, win;
  const ask = expr => app.ask('workspace',expr,undefined,6000);
  const click = selector => ask('document.querySelector('+JSON.stringify(selector)+').click()');
  const type = async (selector,value) => {
    await ask(`(() => {const f=document.querySelector(${JSON.stringify(selector)});f.focus();f.value=${JSON.stringify(value)};f.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
  };
  const until = async (expr, seconds, label) => {
    const end = Date.now()+seconds*1000;
    let last = '', folderTrusted = false;
    while (Date.now()<end) {
      if (await ask(expr)) return;
      const state = await ask(`({tasks:[...__ws.records.thoughts.values()].map(t=>[t.status,t.agent]), terminal:[...__ws.engines.keys()].map(id=>__ws.text(id)?.slice(-1500)).join(' '), notice:document.querySelector('[role=alert]')?.textContent})`);
      if (state.terminal !== last) {
        last = state.terminal;
        fs.writeFileSync(path.join(app.tmp,'last-terminal.txt'),last);
      }
      // Package 10's fresh-folder trust question belongs to the CLI. Restrict
      // the answer to this exact disposable folder and the CLI's named option.
      if (!folderTrusted && agent==='claude' && last.includes('Yes, I trust this folder') && last.replace(/\s+/g,'').includes(fs.realpathSync(app.project).replace(/\s+/g,''))) {
        const id = await ask(`[...__ws.engines.keys()].find(id=>__ws.text(id)?.includes('Yes, I trust this folder'))`);
        if(id) {
          const open = await ask("document.querySelector('.project-start [role=alert]')?.textContent");
          if (label === 'Parts draft') {
            if (!open?.includes('trust this folder')) { await sleep(150); continue; }
            console.log('Draft question:', open);
            await sleep(1000);
            await click('.project-start button.key');
            await sleep(600);
          }
          await ask(`__ws.engines.get(${JSON.stringify(id)}).term.input('\\x1b[A',true)`);
          await sleep(200);
          await ask(`__ws.engines.get(${JSON.stringify(id)}).term.input('\\r',true)`);
          folderTrusted = true;
          if (label === 'Parts draft') {
            await sleep(500);
            await ask(`[...document.querySelectorAll('[role=tab]')].find(b=>b.textContent.trim()==='Project')?.click()`);
          }
        }
      }
      if (/rate limit|out of extra usage|invalid model|model .*not available|not logged in|login required/i.test(last.slice(-600))) throw Error(label+' provider: '+last.slice(-500));
      await sleep(450);
    }
    throw Error(label+' timed out; '+last.slice(-750));
  };
  try {
    app.send('show');
    await until('!!window.__ws && __ws.ui.ready',10,'Window');
    const display = screens(app.pid);
    assert.ok(!display.locked && !display.asleep && (win=display.windows[0]));
    console.log('Disposable window and project',app.pid,app.project);
    await ask(`__ws.call('agents.detect',{agents:[${JSON.stringify(agent)}],unchecked:false})`);
    const folder = fs.realpathSync(app.project);
    assert.deepEqual(fs.readdirSync(folder),[]);
    const placesOnly = process.argv.includes('--places-only');

    await until('!!document.querySelector(".home-first")',10,'Home first step');
    await sleep(700);
    await click('.home-first');
    await until('!!document.querySelector(".sh-f .key")',8,'Folder chooser');
    await click('.sh-f .key');
    await until('!!document.querySelector(".purpose-entry")',10,'Empty project');
    const nativeShot = async name => {
      fs.mkdirSync(path.join(dest,'surface'),{recursive:true});
      const raw = path.join(app.tmp, name+'.png');
      await run('screencapture',['-x','-o','-l',String(win.number),raw]);
      await run('ffmpeg',['-loglevel','error','-y','-i',raw,'-vf',
        'scale=1200:760:force_original_aspect_ratio=decrease,pad=1200:760:(ow-iw)/2:(oh-ih)/2',
        '-frames:v','1',path.join(dest,'surface',name+'.png')]);
    };
    if (!placesOnly && agent==='claude') {
      stop = await recordWindow(win.number,app.tmp);
      await nativeShot('native-start-question');
    }
    if (placesOnly) {
      fs.writeFileSync(path.join(app.project,'dial.html'),'<p>Three minutes.</p>');
      const project = await ask('__ws.ui.view');
      const plan = (edit) => ask('__ws.call("plan.change",'+JSON.stringify({project_id:project,edit})+')');
      await plan({kind:'write',after:null,element:{key:'part/tea',name:'Tea',text:'Time a steep.',body:{kind:'part'},pictures:[]}});
      await plan({kind:'picture',at:'part/tea',picture:{file:'dial.html',sentence:'Three minutes.'}});
      await require('./native-pointer-check.cjs')({app,ask,until,click});
      return;
    }
    assert.deepEqual(fs.readdirSync(folder),[]);
    if (agent === 'codex') {
      const project = await ask('__ws.ui.view');
      for (const element of [
        {key:'purpose',name:'Purpose',text:'Help me choose a tea and time its steep.',body:{kind:'purpose'}},
        {key:'part/tea-card',name:'Tea card',text:'Show the tea and steep time.',body:{kind:'part'}},
      ]) await ask('__ws.call("plan.change",'+JSON.stringify({project_id:project,edit:{kind:'write',after:null,element:{...element,pictures:[]}}})+')');
    } else {
      await sleep(1500);
      await type('.purpose-entry textarea','Make a small web page with a Tea picker for choosing a tea and a steep timer for brewing it.');
      await sleep(1000);
      await click('.purpose-entry .key');
      await until(`document.querySelectorAll('.project-draft [data-proposal]').length>0 && [...__ws.records.thoughts.values()].some(t=>t.status==='done')`,120,'Parts draft');
      await sleep(1800);
      await click('.project-draft > .key');
    }
    await until('!!document.querySelector("[data-part]")',10,'Taken draft');
    await sleep(1200);
    assert.equal(path.basename(app.project),'Tea card');
    const key = await ask(`([...document.querySelectorAll('[data-part]')].find(n=>/^tea picker$/i.test(n.querySelector('strong')?.textContent||''))||(${agent==='codex'} && document.querySelector('[data-part]')))?.dataset.part`);
    assert.ok(key,'The draft has a Tea picker part');
    const part = await ask('document.querySelector('+JSON.stringify('[data-part="'+key+'"] strong')+').textContent');
    if(agent==='claude')await require('./board-story.cjs').boardStory(ask,until,key,true,()=>nativeShot('native-board'));
    const sentence = 'For '+part+', build one small tea card in index.html with a name and a three-minute steep time.';
    await type('.project-composer textarea',sentence);
    await sleep(1000);
    await click('.project-composer button[type=submit]');
    await until(`[...__ws.records.terminals.values()].some(t=>t.argv.at(-1)===${JSON.stringify(sentence)})`,20,'Task alone in the message');
    await until('!!document.querySelector(".pane .term:not([hidden])") && !document.querySelector(".project-composer")',12,'Terminal owns its pane');
    await nativeShot('native-terminal');
    await until(`[...document.querySelectorAll('button.key')].some(b=>b.offsetWidth && !b.disabled && b.textContent.includes('Agree'))`,150,'Picture before building');
    assert.ok(!fs.existsSync(path.join(app.project,'index.html')), 'The build must wait for the person');
    await sleep(1600);
    assert.ok(!fs.existsSync(path.join(app.project,'index.html')), 'Still waiting just before Agree');
    await ask(`[...document.querySelectorAll('button.key')].find(b=>b.offsetWidth && !b.disabled && b.textContent.includes('Agree')).click()`);
    if (agent === 'codex') {
      const deadline = Date.now()+120000;
      while (!fs.existsSync(path.join(app.project,'index.html')) && Date.now()<deadline) await sleep(250);
      assert.ok(fs.existsSync(path.join(app.project,'index.html')));
      console.log('Codex showed, waited, and built after Agree:',fs.statSync(path.join(app.project,'index.html')).size,'bytes.');
      return;
    }
    await until('!!document.querySelector(".project-pointer")',100,'Agent pointer');
    const pointer = await ask('[...__ws.records.sessions.values()].find(s=>s.pointer)?.pointer');
    console.log('Natural pointer',JSON.stringify(pointer));
    assert.ok(fs.existsSync(path.join(app.project,'index.html')));
    await click('.project-pointer');
    await until(`!document.querySelector('.project-pointer')`,8,'Pointer followed');
    await until('document.querySelectorAll(".pane").length >= 2',6,'Pane beside terminal');
    await until('!!document.querySelector('+JSON.stringify('[data-board-key="'+pointer.place+'"].selected')+')',10,'Board destination in pane');
    assert.ok(pointer.place.startsWith('pin/'),'Agent pointed at '+pointer.place);
    await until(`(() => {
      const port=document.querySelector('.project-board').getBoundingClientRect();
      const pin=document.querySelector('.board-thing.selected').getBoundingClientRect();
      return Math.abs(pin.x+pin.width/2-port.x-port.width/2)<12 && Math.abs(pin.y+pin.height/2-port.y-port.height/2)<15 &&
        document.querySelector('.project-composer')?.closest('.pane')===document.querySelector('.project-board').closest('.pane');
    })()`,6,'Pin centred above the board Composer');
    await sleep(5000);
    console.log('Followed pointer. Built index.html:',fs.existsSync(path.join(app.project,'index.html')));
  } catch(e) {
    console.error(String(e));
    process.exitCode=1;
  } finally {
    try {
      if(stop)await stop();
      if(agent==='claude'){
        const rows=[];
        const dir=path.join(require('node:os').homedir(),'.claude/projects',fs.realpathSync(app.project).replace(/[^a-zA-Z0-9]/g,'-'));
        if(fs.existsSync(dir))for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.jsonl'))){
          for(const line of fs.readFileSync(path.join(dir,name),'utf8').trim().split('\n')){
            const r=JSON.parse(line);
            for(const c of Array.isArray(r.message?.content)?r.message.content:[])if(c.type==='tool_use'&&c.name==='Bash'){
              const cmd=c.input?.command??'';
              if(/project (?:read|pin|point|show|wait)\b/.test(cmd))rows.push(cmd.slice(0,1000));
            }
          }
        }
        console.log('Tools used in disposable project',JSON.stringify(rows));
      }
    }
    finally {
      try {
        if (process.argv.includes('--verify-tree') && win && fs.existsSync(path.join(app.project,'.tasktap/project/parts.md'))) {
          await require('./native-tree.cjs')({app,ask,until,click,type,win,dest});
          if (process.argv.includes('--verify-places')) await require('./native-pointer-check.cjs')({app,ask,until,click});
        }
      } finally {await app.quit();}
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
