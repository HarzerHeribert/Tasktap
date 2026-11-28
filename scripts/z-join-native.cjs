// “Terminals first” and “Reattaching”. Only the disposable host receives commands.
// The old plan is copied before a core, a command or a window opens it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {launch, DEBUG, sleep} = require('./app-driver.cjs');
const {temporaryFolder} = require('./test-folder.cjs');
const root = path.resolve(__dirname, '..');
const exe = path.join(root, 'host/binaries/fixtures/tasktap');
const out = path.join(root, 'output/rebuild');
const options = {exe: DEBUG, fixture:true, fixtureWindowOnly:true, firstWindow:true};
const films = process.argv.includes('--film');

async function filmed(app, name, number, action, prefix = 'zJ') {
  if (!films) return action();
  const dir = temporaryFolder();
  const frames = [];
  let stop = false;
  const recorder = (async () => {
    while (!stop) {
      const file = String(frames.length).padStart(5,'0')+'.png';
      const time = Date.now();
      if (name === 'waiting-terminal') {
        // Both native views are needed to see a terminal prompt reach the notch.
        const workspace = path.join(dir,'workspace.png'), notch = path.join(dir,'notch.png');
        await app.snapshot('workspace',workspace);
        await app.snapshot('notch',notch);
        execFileSync('magick',[notch,workspace,'-gravity','center','-background','#101014','-append',path.join(dir,file)]);
      } else await app.snapshot('workspace',path.join(dir,file));
      frames.push({file,time});
      await sleep(90);
    }
  })();
  recorder.catch(()=>{});
  try { await sleep(350); await action(); await sleep(650); }
  finally {stop=true; await recorder;}
  assert.ok(frames.length > 1);
  const end = Date.now(), count = frames.length;
  const seq = frames.flatMap(({file,time},i)=>["file '"+file+"'","duration "+((frames[i+1]?.time??end)-time)/1000]);
  seq.push("file '"+frames[count-1].file+"'");
  fs.writeFileSync(path.join(dir,'frames.txt'),seq.join('\n'));
  fs.mkdirSync(path.join(out,'motion'),{recursive:true});
  const movie = path.join(out,'motion',prefix+'-'+name+'.webm');
  const encode = args => execFileSync('ffmpeg',['-v','error','-y',...args],{cwd:dir});
  encode(['-f','concat','-safe','0','-i','frames.txt','-vf','scale=trunc(min(1280\\,iw)/2)*2:-2','-r','12','-pix_fmt','yuv420p','-c:v','libvpx-vp9','-row-mt','1','-crf','32','-b:v','0',movie]);
  const sheet=path.join(out,prefix+'-sheet-'+number+'.jpg');
  if (prefix==='zP') {
    const count=Number(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames','-of','csv=p=0',movie]));
    const picks=Array.from({length:6},(_,i)=>'eq(n\\,'+Math.round((count-1)*i/5)+')').join('+');
    encode(['-i',movie,'-vf','select='+picks+',scale=600:-2,tile=3x2','-frames:v','1',sheet]);
  } else {
    encode(['-i',movie,'-vf','fps='+Math.min(4,7000/(end-frames[0].time))+',scale=460:-2,tile=3x3','-frames:v','1',sheet]);
  }
}
async function run() {
  const app = await launch(options);
  let reopened;
  const ask = (a,src) => a.ask('workspace',src,undefined,10000);
  const check = async (a,src) => assert.ok(await a.until('workspace',src,'true',18),src);
  const cli = (...args) => execFileSync(exe,['project','--as','nova',...args],{cwd:app.project,
    env:{HOME:path.join(app.tmp,'home'),PATH:'/usr/bin:/bin',TMPDIR:app.tmp},encoding:'utf8'});
  try {
    const source = process.env.TASKTAP_TEST_LEGACY_PLAN;
    if (source) fs.cpSync(source,path.join(app.project,'.tasktap/project'),{recursive:true});
    let id;
    const read = () => app.rpc('plan.read',{project_id:id});
    const getBoard = async () => {
      const sel = '.tab[data-id="project"]';
      await ask(app,`document.querySelector('${sel}')?.click()`);
      await check(app,'!!document.querySelector(".project-page")');
    };
    await filmed(app,'open',1,async()=>{
      await app.prepare();
      id = await ask(app,'__ws.ui.view');
      await getBoard();
      assert.equal(await ask(app,'document.querySelectorAll(".home,.home-needs").length'),0);
      if (source) {
        const page = await read();
        assert.ok(page.unseen.length >= 12);
        assert.ok(page.items.filter(i=>i.element.author?.agent==='external').length >= 12);
        assert.ok(page.items.filter(i=>i.element.body.kind==='question').length >= 5);
        assert.ok(!fs.existsSync(path.join(app.project,'.tasktap/project/proposals')));
      }
    });
    if (!process.argv.includes('--reattach-only')) await filmed(app,'write-and-take-back',2,async()=>{
      cli('part','Moon clock','--says','Show the hour of moonrise.');
      cli('decide','--at','part/moon-clock','Use local time.');
      let page = await read();
      const shape = {key:'pin/moon',part:'part/moon-clock',x:36,y:36,pin:{agent:'nova',says:'Moonrise',body:{kind:'shape',shape:'box',w:96,h:48,color:'violet',weight:1}}};
      fs.writeFileSync(path.join(app.project,'moon.json'),JSON.stringify({project_id:id,if_rev:page.rev,put:[shape],remove:[]}));
      cli('board','moon.json');
      page = await read();
      assert.equal(page.board.find(i=>i.key===shape.key).pin.author.agent,'nova');
      assert.ok(page.items.some(i=>i.element.body.kind==='decision' && i.element.author?.agent==='nova'));
      const part='[data-board-key="part/moon-clock"]';
      await check(app,`!!document.querySelector('${part} [aria-label="New"]')`);
      await ask(app,`document.querySelector('${part} [data-part]').click()`);
      await check(app,`!document.querySelector('${part} [aria-label="New"]')`);
      await ask(app,`document.querySelector('${part} [data-part]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
      await check(app,`document.querySelector('.part-body [data-board-key="pin/moon"] .board-sketch')?.getAttribute("aria-label") === "Moonrise"`);
      await check(app,`!!document.querySelector('.part-body [data-board-key="pin/moon"] [aria-label="Written by nova" i]')`);
      await check(app,'document.querySelector(".part-body")?.textContent.includes("Use local time.") === true');
      const receipt=page.unseen.find(w=>w.at===shape.key);
      assert.ok(receipt);
      cli('take-back',receipt.record);
      await check(app,'!document.querySelector(\'[data-board-key="pin/moon"]\')');
      await ask(app,'document.querySelector(".part-heading h1 button").click()');
      await check(app,'!!document.querySelector(".board-plane")');
      // A selected part can have other entries attached. Use its own new receipt for the window check.
      cli('part','Horizon','--says','Show the local horizon.');
      await check(app,'!!document.querySelector(\'[data-part="part/horizon"]\')');
      await ask(app,'document.querySelector(\'[data-part="part/horizon"]\').click()');
      await check(app,'!!document.querySelector(".take-back")');
      await ask(app,'document.querySelector(".take-back").click()');
      await check(app,'!document.querySelector(\'[data-part="part/horizon"]\')');
    });
    const task=await ask(app,'__ws.uuid7()');
    const steps = 'event:ready\nevent:turn_started\nprint:Before reopening the drawer\nwait\nprint:After reopening the drawer\nask:Which cue starts the clock?\n';
    fs.writeFileSync(path.join(app.project,'reopen.steps'),steps);
    await app.rpc('thought.capture',{id:task,project_id:id,source:'generated',agent:'fixture',strokes:[],text:'script:reopen.steps'});
    const worker= `[...__ws.records.terminals.values()].find(t=>t.worker==='draft' && t.state==='running')`;
    await check(app,`!!${worker}`);
    const terminal=await ask(app,worker+'.id');
    const attached=`!!__ws.engines.get('${terminal}')?.attached`;
    await check(app,attached);
    if(films) await filmed(app,'worker-before-quit',6,()=>check(app,attached));
    await app.closeHost();
    reopened=await launch({...options,env:{TASKTAP_DATA:path.join(app.tmp,'data')}});
    await filmed(reopened,'worker-reattached',7,async()=>{
      await check(reopened,attached);
      assert.equal(await ask(reopened,worker+'.id'),terminal);
      await ask(reopened,`__ws.focusSession('${terminal}')`);
      await ask(reopened,"__ws.type('Resume the check')");
      await check(reopened,`__ws.text('${terminal}').includes('After reopening the drawer')`);
    });
    await filmed(reopened,'waiting-terminal',5,async()=>{
      await check(reopened,'!!document.querySelector(\'.side [aria-label="A terminal waits"]\')');
      assert.ok(await reopened.until('notch','!!document.querySelector("[data-sign=needs-you], .prompt-count, .needs-you")','true',12));
    });
    console.log('PASS — project writes, live worker reattachment and terminal prompt');
  } finally { if(reopened) await reopened.quit(); await app.quit(); }
}
// “Keeping work”. Drive the device calls to completion before launching the
// turn. The state assertions distinguish a working copy from a direct write.
async function ordinary() {
  const app=await launch(options);
  try {
    await app.prepare();
    const ask=expr=>app.ask('workspace',expr);
    const check=async expr=>assert(await app.until('workspace',expr,'true',25),expr);
    const project=await ask('__ws.ui.view');
    await app.rpc('put',{c:'projects',id:project,patch:{isolate:'always'}});
    await check(`__ws.records.projects.get(${JSON.stringify(project)})?.git && __ws.records.projects.get(${JSON.stringify(project)}).isolate==='always'`);
    const id=await ask('__ws.uuid7()');
    await app.rpc('thought.capture',{id,project_id:project,agent:'fixture-silent',source:'typed',strokes:[],text:'write:kept.txt:hello'});
    const thought=`__ws.records.thoughts.get(${JSON.stringify(id)})`;
    await check(thought+"?.workdir?.changes==='kept'");
    assert.equal(fs.readFileSync(path.join(app.project,'kept.txt'),'utf8'),'hello');
    await app.ask('workspace',id=>(__ws.open({kind:'settle',thought:id}),true),id);
    await check("!!document.querySelector('.sheet .danger')");
    await ask("(document.querySelector('.sheet .danger').click(),true)");
    await check(thought+"?.workdir?.changes==='discarded'");
    assert(!fs.existsSync(path.join(app.project,'kept.txt')));
    console.log('PASS — an ordinary idle working copy was kept and the window reversed it.');
  } finally {await app.quit();}
}
module.exports = {filmed, options};
if (require.main === module) (process.argv.includes('--ordinary-only') ? ordinary() : run()).catch(e=>{console.error(e);process.exitCode=1;});
